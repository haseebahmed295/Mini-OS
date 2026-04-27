use crate::process::{ProcessControlBlock, ProcessState};
use crate::scheduler::Scheduler;
use crate::memory::MemoryManager;
use crate::mutex::MutexManager;

pub struct Kernel {
    pub clock: u32,
    pub scheduler: Scheduler,
    pub running_process: Option<ProcessControlBlock>,
    pub terminated_processes: Vec<ProcessControlBlock>,
    /// Used for RR/FCFS mode. In MLFQ mode the scheduler provides per-level quantums.
    pub time_quantum: Option<u32>,
    pub current_slice_time: u32,
    pub memory: MemoryManager,
    pub mutexes: MutexManager,
}

impl Kernel {
    pub fn new(time_quantum: Option<u32>, total_frames: usize, mlfq_mode: bool) -> Self {
        Kernel {
            clock: 0,
            scheduler: Scheduler::new(mlfq_mode),
            running_process: None,
            time_quantum,
            current_slice_time: 0,
            terminated_processes: Vec::new(),
            memory: MemoryManager::new(total_frames),
            mutexes: MutexManager::new(),
        }
    }

    /// Effective quantum for the currently running process.
    fn effective_quantum(&self) -> Option<u32> {
        if self.scheduler.mlfq_mode {
            if let Some(p) = &self.running_process {
                return self.scheduler.quantum_for_level(p.mlfq_level);
            }
            None
        } else {
            self.time_quantum
        }
    }

    pub fn tick(&mut self) {
        // 1. Tick down I/O timers
        self.scheduler.tick_io();

        // 2. Dispatch if CPU is idle
        if self.running_process.is_none() {
            self.running_process = self.scheduler.dispatch();
            self.current_slice_time = 0;
        }

        // 3. Increment waiting time for all ready processes
        for q in self.scheduler.queues.iter_mut() {
            for process in q.iter_mut() {
                process.wait_tick();
            }
        }

        // 4. Execute the running process
        if let Some(mut process) = self.running_process.take() {

            // 4a. Mutex operation this tick?
            if let Some((mutex_id, acquire)) = process.mutex_requests.pop_front() {
                if acquire {
                    let granted = self.mutexes.try_acquire(mutex_id, process.pid);
                    if granted {
                        process.held_mutexes.push(mutex_id);
                        // fall through to execute
                    } else {
                        process.mutex_requests.push_front((mutex_id, true));
                        self.scheduler.block_process(process, mutex_id);
                        self.running_process = None;
                        self.current_slice_time = 0;
                        self.clock += 1;
                        return;
                    }
                } else {
                    let next_pid = self.mutexes.release(mutex_id, process.pid);
                    process.held_mutexes.retain(|&m| m != mutex_id);
                    if let Some(pid) = next_pid {
                        self.scheduler.unblock_process(pid);
                    }
                }
            }

            // 4b. I/O request this tick? — process yields CPU voluntarily (stays at same MLFQ level)
            if let Some(io_duration) = process.io_requests.pop_front() {
                self.scheduler.send_to_io(process, io_duration);
                self.running_process = None;
                self.current_slice_time = 0;
                self.clock += 1;
                return;
            }

            // 4c. Memory access
            if let Some(page_number) = process.memory_requests.pop_front() {
                let _is_hit = self.memory.access_page(process.pid, page_number);
            }

            // 4d. CPU tick
            process.execute_tick();
            self.current_slice_time += 1;

            // 5. State evaluation
            if process.state == ProcessState::Terminated {
                let held: Vec<u32> = process.held_mutexes.clone();
                for mutex_id in held {
                    if let Some(next_pid) = self.mutexes.release(mutex_id, process.pid) {
                        self.scheduler.unblock_process(next_pid);
                    }
                }
                self.terminated_processes.push(process);
                self.running_process = None;
                self.current_slice_time = 0;

            } else {
                let quantum = self.effective_quantum();
                if let Some(q) = quantum {
                    if self.current_slice_time >= q {
                        // Quantum expired — CPU hog detected
                        if self.scheduler.mlfq_mode {
                            // Demote to next level
                            self.scheduler.demote_process(process);
                        } else {
                            process.state = ProcessState::Ready;
                            self.scheduler.add_process(process);
                        }
                        self.running_process = None;
                        self.current_slice_time = 0;
                    } else {
                        self.running_process = Some(process);
                    }
                } else {
                    // FCFS — run to completion
                    self.running_process = Some(process);
                }
            }
        }

        // 6. Advance clock
        self.clock += 1;
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::process::ProcessControlBlock;

    #[test]
    fn test_full_fcfs_simulation() {
        let mut kernel = Kernel::new(None, 2, false);
        let p1 = ProcessControlBlock::new(1, 0, 3, vec![10, 11, 12]);
        let p2 = ProcessControlBlock::new(2, 0, 2, vec![20, 21]);
        kernel.scheduler.add_process(p1);
        kernel.scheduler.add_process(p2);
        while kernel.terminated_processes.len() < 2 {
            kernel.tick();
            if kernel.clock > 10 { panic!("Timeout!"); }
        }
        assert_eq!(kernel.terminated_processes[0].pid, 1);
        assert_eq!(kernel.terminated_processes[1].pid, 2);
    }

    #[test]
    fn test_io_preempts_cpu() {
        let mut kernel = Kernel::new(None, 4, false);
        let p1 = ProcessControlBlock::new(1, 0, 3, vec![10, 11, 12])
            .with_io_requests(vec![2]);
        kernel.scheduler.add_process(p1);
        while kernel.terminated_processes.len() < 1 {
            kernel.tick();
            if kernel.clock > 20 { panic!("Timeout!"); }
        }
        assert_eq!(kernel.terminated_processes.len(), 1);
    }

    #[test]
    fn test_mutex_blocks_and_unblocks() {
        let mut kernel = Kernel::new(None, 4, false);
        let p1 = ProcessControlBlock::new(1, 0, 3, vec![10, 11, 12])
            .with_mutex_requests(vec![(1, true), (1, false)]);
        let p2 = ProcessControlBlock::new(2, 0, 2, vec![20, 21])
            .with_mutex_requests(vec![(1, true), (1, false)]);
        kernel.scheduler.add_process(p1);
        kernel.scheduler.add_process(p2);
        while kernel.terminated_processes.len() < 2 {
            kernel.tick();
            if kernel.clock > 20 { panic!("Timeout!"); }
        }
        assert_eq!(kernel.terminated_processes.len(), 2);
        assert_eq!(kernel.terminated_processes[0].pid, 1);
    }

    #[test]
    fn test_mlfq_demotes_cpu_hog() {
        let mut kernel = Kernel::new(None, 4, true);
        // P1 has 6 burst ticks — should exhaust Q0 quantum (2) and drop to Q1
        let p1 = ProcessControlBlock::new(1, 0, 6, vec![10, 11, 12, 13, 14, 15]);
        kernel.scheduler.add_process(p1);

        // Run for 3 ticks (quantum=2 → should demote after tick 2)
        kernel.tick(); kernel.tick(); kernel.tick();

        // After quantum expiry the process should be in Q1
        let in_q1 = kernel.scheduler.queues[1].iter().any(|p| p.pid == 1);
        let in_q0 = kernel.scheduler.queues[0].iter().any(|p| p.pid == 1);
        assert!(in_q1 || kernel.running_process.as_ref().map(|p| p.mlfq_level).unwrap_or(0) >= 1,
            "P1 should have been demoted: q0={} q1={}", in_q0, in_q1);
    }

    #[test]
    fn test_mlfq_io_yield_stays_same_level() {
        let mut kernel = Kernel::new(None, 4, true);
        // P1 yields after 1 tick for I/O — should stay at level 0
        let p1 = ProcessControlBlock::new(1, 0, 3, vec![10, 11, 12])
            .with_io_requests(vec![2]);
        kernel.scheduler.add_process(p1);

        kernel.tick(); // P1 runs 1 tick, then hits I/O → goes to io_queue at level 0
        // P1 should be in io_queue, not demoted
        assert_eq!(kernel.scheduler.io_queue.len(), 1);
        assert_eq!(kernel.scheduler.io_queue[0].process.mlfq_level, 0);
    }
}
