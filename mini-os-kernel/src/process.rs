use std::collections::VecDeque;
use serde::Serialize;

#[derive(Debug, Clone, PartialEq, Serialize)]
pub enum ProcessState {
    New,
    Ready,
    Running,
    /// Waiting for an I/O operation to complete.
    Waiting,
    /// Blocked waiting to acquire a mutex. Stores the mutex ID.
    Blocked(u32),
    /// Stalled for one tick while a page fault is being serviced (loading from disk).
    PageFaultStall,
    Terminated,
}

/// A single scheduled event that fires on a specific CPU burst tick.
/// tick_at: which remaining_burst_time value triggers this event (counts down).
#[derive(Debug, Clone, Serialize)]
pub struct IoRequest {
    /// How many ticks of I/O this operation takes.
    pub duration: u32,
}

#[derive(Debug, Clone, Serialize)]
pub struct ProcessControlBlock {
    pub pid: u32,
    pub state: ProcessState,
    pub arrival_time: u32,
    pub total_burst_time: u32,
    pub remaining_burst_time: u32,
    pub waiting_time: u32,
    pub memory_requests: VecDeque<u32>,
    /// I/O requests: each entry is a duration (ticks). One fires per CPU tick consumed.
    pub io_requests: VecDeque<u32>,
    /// Mutex operations per tick: (mutex_id, acquire=true / release=false)
    pub mutex_requests: VecDeque<(u32, bool)>,
    /// Mutex IDs currently held by this process
    pub held_mutexes: Vec<u32>,
    /// Workload classification for display
    pub workload_type: String,
    /// MLFQ priority level: 0 = highest (Q1), 1 = medium (Q2), 2 = lowest (Q3)
    pub mlfq_level: u8,
}

impl ProcessControlBlock {
    pub fn new(
        pid: u32,
        arrival_time: u32,
        total_burst_time: u32,
        memory_requests: Vec<u32>,
    ) -> Self {
        ProcessControlBlock {
            pid,
            state: ProcessState::New,
            arrival_time,
            total_burst_time,
            remaining_burst_time: total_burst_time,
            waiting_time: 0,
            memory_requests: VecDeque::from(memory_requests),
            io_requests: VecDeque::new(),
            mutex_requests: VecDeque::new(),
            held_mutexes: Vec::new(),
            workload_type: "CPU".into(),
            mlfq_level: 0,
        }
    }

    pub fn with_mutex_requests(mut self, reqs: Vec<(u32, bool)>) -> Self {
        self.mutex_requests = VecDeque::from(reqs);
        self
    }

    /// Attach I/O requests (one duration per CPU tick — fires when that tick executes).
    /// Also sets workload_type automatically.
    pub fn with_io_requests(mut self, durations: Vec<u32>) -> Self {
        self.io_requests = VecDeque::from(durations);
        let io_count = self.io_requests.len() as u32;
        self.workload_type = if io_count == 0 {
            "CPU".into()
        } else if io_count >= self.total_burst_time / 2 {
            "I/O".into()
        } else {
            "Mixed".into()
        };
        self
    }

    pub fn with_workload_type(mut self, wt: &str) -> Self {
        self.workload_type = wt.to_string();
        self
    }

    pub fn execute_tick(&mut self) {
        if self.state == ProcessState::Running && self.remaining_burst_time > 0 {
            self.remaining_burst_time -= 1;
            if self.remaining_burst_time == 0 {
                self.state = ProcessState::Terminated;
            }
        }
    }

    pub fn wait_tick(&mut self) {
        if self.state == ProcessState::Ready {
            self.waiting_time += 1;
        }
    }

    pub fn state_label(&self) -> String {
        match &self.state {
            ProcessState::New            => "New".into(),
            ProcessState::Ready          => "Ready".into(),
            ProcessState::Running        => "Running".into(),
            ProcessState::Waiting        => "Waiting".into(),
            ProcessState::Blocked(m)     => format!("Blocked(M{})", m),
            ProcessState::PageFaultStall => "PageFault".into(),
            ProcessState::Terminated     => "Terminated".into(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_process_execution() {
        let mut p = ProcessControlBlock::new(1, 0, 2, vec![101, 102]);
        p.state = ProcessState::Running;
        p.execute_tick();
        assert_eq!(p.remaining_burst_time, 1);
        assert_eq!(p.state, ProcessState::Running);
        p.execute_tick();
        assert_eq!(p.remaining_burst_time, 0);
        assert_eq!(p.state, ProcessState::Terminated);
    }
}
