use crate::process::{ProcessControlBlock, ProcessState};
use crate::scheduler::Scheduler;
use crate::memory::MemoryManager;
use crate::mutex::MutexManager;

pub struct Kernel {
    pub clock: u32,
    pub scheduler: Scheduler,
    pub running_process: Option<ProcessControlBlock>,
    pub terminated_processes: Vec<ProcessControlBlock>,
    pub time_quantum: Option<u32>,
    pub current_slice_time: u32,
    pub memory: MemoryManager,
    pub mutexes: MutexManager,
}

impl Kernel {
    pub fn new(time_quantum: Option<u32>, total_frames: usize) -> Self {
        Kernel {
            clock: 0,
            scheduler: Scheduler::new(),
            running_process: None,
            time_quantum,
            current_slice_time: 0,
            terminated_processes: Vec::new(),
            memory: MemoryManager::new(total_frames),
            mutexes: MutexManager::new(),
        }
    }

    pub fn tick(&mut self) {
        // 1. Tick down I/O timers — processes that finish I/O re-enter the ready queue
        self.scheduler.tick_io();

        // 2. Dispatch a process if the CPU is idle
        if self.running_process.is_none() {
            self.running_process = self.scheduler.dispatch();
        }

        // 3. Increment waiting time for ready processes
        for process in self.scheduler.ready_queue.iter_mut() {
            process.wait_tick();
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

            // 4b. I/O request this tick?
            if let Some(io_duration) = process.io_requests.pop_front() {
                // Pull the process off the CPU and send it to the I/O queue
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

            } else if let Some(quantum) = self.time_quantum {
                if self.current_slice_time >= quantum {
                    process.state = ProcessState::Ready;
                    self.scheduler.add_process(process);
                    self.running_process = None;
                    self.current_slice_time = 0;
                } else {
                    self.running_process = Some(process);
                }
            } else {
                self.running_process = Some(process);
            }
        }

        // 6. Advance clock
        self.clock += 1;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_full_fcfs_simulation() {
        let mut kernel = Kernel::new(None, 2);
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
        // P1 has 3 burst ticks but requests I/O after tick 1 (duration 2).
        // So: tick 1 runs, tick 2 I/O starts (2 ticks), ticks 3-4 I/O, tick 5 P1 resumes.
        let mut kernel = Kernel::new(None, 4);
        let p1 = ProcessControlBlock::new(1, 0, 3, vec![10, 11, 12])
            .with_io_requests(vec![2]); // I/O fires on first CPU tick, lasts 2 ticks
        kernel.scheduler.add_process(p1);

        while kernel.terminated_processes.len() < 1 {
            kernel.tick();
            if kernel.clock > 20 { panic!("Timeout!"); }
        }
        assert_eq!(kernel.terminated_processes.len(), 1);
    }

    #[test]
    fn test_mutex_blocks_and_unblocks() {
        let mut kernel = Kernel::new(None, 4);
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
}
