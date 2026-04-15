use std::collections::VecDeque;
use crate::process::{ProcessControlBlock, ProcessState};

/// A process sitting in the I/O queue with a countdown timer.
pub struct IoEntry {
    pub process: ProcessControlBlock,
    pub remaining_io_ticks: u32,
}

pub struct Scheduler {
    pub ready_queue: VecDeque<ProcessControlBlock>,
    /// Processes blocked on a mutex
    pub blocked_queue: Vec<ProcessControlBlock>,
    /// Processes waiting for I/O to complete
    pub io_queue: Vec<IoEntry>,
}

impl Scheduler {
    pub fn new() -> Self {
        Scheduler {
            ready_queue: VecDeque::new(),
            blocked_queue: Vec::new(),
            io_queue: Vec::new(),
        }
    }

    pub fn add_process(&mut self, mut process: ProcessControlBlock) {
        process.state = ProcessState::Ready;
        self.ready_queue.push_back(process);
    }

    /// Send a process to the I/O queue for `duration` ticks.
    pub fn send_to_io(&mut self, mut process: ProcessControlBlock, duration: u32) {
        process.state = ProcessState::Waiting;
        self.io_queue.push(IoEntry {
            process,
            remaining_io_ticks: duration,
        });
    }

    /// Tick down all I/O timers. Returns PIDs that finished I/O (now re-queued as Ready).
    pub fn tick_io(&mut self) -> Vec<u32> {
        let mut finished = Vec::new();
        for entry in self.io_queue.iter_mut() {
            if entry.remaining_io_ticks > 0 {
                entry.remaining_io_ticks -= 1;
            }
        }
        // Drain finished entries back to ready queue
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
            self.ready_queue.push_back(process);
            true
        } else {
            false
        }
    }

    pub fn dispatch(&mut self) -> Option<ProcessControlBlock> {
        if let Some(mut process) = self.ready_queue.pop_front() {
            process.state = ProcessState::Running;
            Some(process)
        } else {
            None
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::process::ProcessControlBlock;

    #[test]
    fn test_io_queue_countdown() {
        let mut scheduler = Scheduler::new();
        let p = ProcessControlBlock::new(1, 0, 3, vec![]);
        scheduler.send_to_io(p, 2);
        assert_eq!(scheduler.io_queue.len(), 1);
        let done = scheduler.tick_io(); // tick 1 → 1 remaining
        assert!(done.is_empty());
        let done = scheduler.tick_io(); // tick 2 → 0 remaining → re-queued
        assert_eq!(done, vec![1]);
        assert_eq!(scheduler.ready_queue.len(), 1);
        assert_eq!(scheduler.io_queue.len(), 0);
    }
}
