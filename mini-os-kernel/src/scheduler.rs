use std::collections::VecDeque;
use crate::process::{ProcessControlBlock, ProcessState};

/// MLFQ queue quantums: Q0=2, Q1=4, Q2=FCFS (None)
pub const MLFQ_QUANTUMS: [Option<u32>; 3] = [Some(2), Some(4), None];

/// A process sitting in the I/O queue with a countdown timer.
pub struct IoEntry {
    pub process: ProcessControlBlock,
    pub remaining_io_ticks: u32,
}

pub struct Scheduler {
    /// MLFQ queues: index 0 = highest priority (RR Q=2), 1 = medium (RR Q=4), 2 = lowest (FCFS)
    /// Also used as the single ready_queue when not in MLFQ mode (everything goes to index 0).
    pub queues: [VecDeque<ProcessControlBlock>; 3],
    /// Processes blocked on a mutex
    pub blocked_queue: Vec<ProcessControlBlock>,
    /// Processes waiting for I/O to complete
    pub io_queue: Vec<IoEntry>,
    pub mlfq_mode: bool,
}

impl Scheduler {
    pub fn new(mlfq_mode: bool) -> Self {
        Scheduler {
            queues: [VecDeque::new(), VecDeque::new(), VecDeque::new()],
            blocked_queue: Vec::new(),
            io_queue: Vec::new(),
            mlfq_mode,
        }
    }

    /// Flat view of all ready processes across all queues (for waiting-time ticks).
    pub fn ready_queue_flat(&self) -> impl Iterator<Item = &ProcessControlBlock> {
        self.queues[0].iter()
            .chain(self.queues[1].iter())
            .chain(self.queues[2].iter())
    }

    /// Mutable flat view — used to tick waiting time.
    pub fn ready_queue_flat_mut(&mut self) -> impl Iterator<Item = &mut ProcessControlBlock> {
        // Can't chain mutable iterators over array elements directly, so iterate manually.
        // We'll do it in tick() by iterating each queue separately.
        self.queues[0].iter_mut()
    }

    pub fn add_process(&mut self, mut process: ProcessControlBlock) {
        process.state = ProcessState::Ready;
        let level = if self.mlfq_mode { process.mlfq_level as usize } else { 0 };
        self.queues[level].push_back(process);
    }

    /// Demote a process to the next MLFQ level (called after quantum expiry).
    pub fn demote_process(&mut self, mut process: ProcessControlBlock) {
        process.state = ProcessState::Ready;
        if process.mlfq_level < 2 {
            process.mlfq_level += 1;
        }
        let level = process.mlfq_level as usize;
        self.queues[level].push_back(process);
    }

    /// Send a process to the I/O queue for `duration` ticks.
    pub fn send_to_io(&mut self, mut process: ProcessControlBlock, duration: u32) {
        process.state = ProcessState::Waiting;
        self.io_queue.push(IoEntry {
            process,
            remaining_io_ticks: duration,
        });
    }

    /// Tick down all I/O timers. Finished processes re-enter their current queue level.
    pub fn tick_io(&mut self) -> Vec<u32> {
        let mut finished = Vec::new();
        for entry in self.io_queue.iter_mut() {
            if entry.remaining_io_ticks > 0 {
                entry.remaining_io_ticks -= 1;
            }
        }
        let mut i = 0;
        while i < self.io_queue.len() {
            if self.io_queue[i].remaining_io_ticks == 0 {
                let entry = self.io_queue.remove(i);
                let pid = entry.process.pid;
                self.add_process(entry.process);
                finished.push(pid);
            } else {
                i += 1;
            }
        }
        finished
    }

    pub fn block_process(&mut self, mut process: ProcessControlBlock, mutex_id: u32) {
        process.state = ProcessState::Blocked(mutex_id);
        self.blocked_queue.push(process);
    }

    pub fn unblock_process(&mut self, pid: u32) -> bool {
        if let Some(pos) = self.blocked_queue.iter().position(|p| p.pid == pid) {
            let mut process = self.blocked_queue.remove(pos);
            process.state = ProcessState::Ready;
            let level = if self.mlfq_mode { process.mlfq_level as usize } else { 0 };
            self.queues[level].push_back(process);
            true
        } else {
            false
        }
    }

    /// Dispatch the highest-priority ready process.
    pub fn dispatch(&mut self) -> Option<ProcessControlBlock> {
        for q in self.queues.iter_mut() {
            if let Some(mut process) = q.pop_front() {
                process.state = ProcessState::Running;
                return Some(process);
            }
        }
        None
    }

    /// Returns the effective quantum for the currently dispatched process level.
    pub fn quantum_for_level(&self, level: u8) -> Option<u32> {
        if self.mlfq_mode {
            MLFQ_QUANTUMS[level.min(2) as usize]
        } else {
            None // caller uses the kernel's own time_quantum
        }
    }

    pub fn is_empty(&self) -> bool {
        self.queues.iter().all(|q| q.is_empty())
            && self.blocked_queue.is_empty()
            && self.io_queue.is_empty()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::process::ProcessControlBlock;

    #[test]
    fn test_io_queue_countdown() {
        let mut scheduler = Scheduler::new(false);
        let p = ProcessControlBlock::new(1, 0, 3, vec![]);
        scheduler.send_to_io(p, 2);
        assert_eq!(scheduler.io_queue.len(), 1);
        let done = scheduler.tick_io();
        assert!(done.is_empty());
        let done = scheduler.tick_io();
        assert_eq!(done, vec![1]);
        assert_eq!(scheduler.queues[0].len(), 1);
        assert_eq!(scheduler.io_queue.len(), 0);
    }

    #[test]
    fn test_mlfq_demotion() {
        let mut scheduler = Scheduler::new(true);
        let p = ProcessControlBlock::new(1, 0, 6, vec![]);
        scheduler.add_process(p);
        assert_eq!(scheduler.queues[0].len(), 1);

        let mut running = scheduler.dispatch().unwrap();
        assert_eq!(running.mlfq_level, 0);

        // Simulate quantum expiry → demote
        scheduler.demote_process(running.clone());
        assert_eq!(scheduler.queues[1].len(), 1);
        assert_eq!(scheduler.queues[1][0].mlfq_level, 1);
    }
}
