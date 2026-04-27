use wasm_bindgen::prelude::*;
use serde::Serialize;
use crate::kernel::Kernel;
use crate::memory::{MemoryEvent, ReplacementPolicy};
use crate::process::ProcessControlBlock;
use crate::mutex::MutexState;

#[derive(Serialize)]
pub struct ProcessSnapshot {
    pub pid: u32,
    pub state: String,
    pub total_burst_time: u32,
    pub remaining_burst_time: u32,
    pub waiting_time: u32,
    pub held_mutexes: Vec<u32>,
    pub workload_type: String,
    pub mlfq_level: u8,
}

#[derive(Serialize)]
pub struct IoQueueSnapshot {
    pub pid: u32,
    pub state: String,
    pub remaining_io_ticks: u32,
    pub workload_type: String,
    pub mlfq_level: u8,
}

#[derive(Serialize)]
pub struct FrameSnapshot {
    pub frame_index: usize,
    pub pid: Option<u32>,
    pub page: Option<u32>,
}

#[derive(Serialize)]
pub struct MutexSnapshot {
    pub id: u32,
    pub state: String,
    pub held_by: Option<u32>,
    pub wait_queue: Vec<u32>,
}

#[derive(Serialize)]
pub struct KernelState {
    pub clock: u32,
    pub algorithm: String,
    pub time_quantum: Option<u32>,
    pub replacement_policy: String,
    pub running: Option<ProcessSnapshot>,
    pub ready_queue: Vec<ProcessSnapshot>,
    pub mlfq_queues: [Vec<ProcessSnapshot>; 3],
    pub io_queue: Vec<IoQueueSnapshot>,
    pub blocked: Vec<ProcessSnapshot>,
    pub terminated: Vec<ProcessSnapshot>,
    pub frames: Vec<FrameSnapshot>,
    pub total_page_faults: u32,
    pub last_memory_event: Option<MemoryEvent>,
    pub mutexes: Vec<MutexSnapshot>,
}

fn pcb_to_snapshot(p: &ProcessControlBlock) -> ProcessSnapshot {
    ProcessSnapshot {
        pid: p.pid,
        state: p.state_label(),
        total_burst_time: p.total_burst_time,
        remaining_burst_time: p.remaining_burst_time,
        waiting_time: p.waiting_time,
        held_mutexes: p.held_mutexes.clone(),
        workload_type: p.workload_type.clone(),
        mlfq_level: p.mlfq_level,
    }
}

#[wasm_bindgen]
pub struct KernelHandle {
    kernel: Kernel,
    algorithm: String,
}

#[wasm_bindgen]
impl KernelHandle {
    #[wasm_bindgen(constructor)]
    pub fn new(algorithm: &str, time_quantum: u32, total_frames: usize) -> KernelHandle {
        let mlfq_mode = algorithm == "MLFQ";
        let quantum = if algorithm == "RR" || algorithm == "MLFQ" { Some(time_quantum) } else { None };
        KernelHandle {
            kernel: Kernel::new(quantum, total_frames, mlfq_mode),
            algorithm: algorithm.to_string(),
        }
    }

    /// Swap the replacement policy mid-simulation (resets memory state).
    pub fn set_replacement_policy(&mut self, policy: &str) {
        let p = if policy == "LRU" { ReplacementPolicy::LRU } else { ReplacementPolicy::FIFO };
        let total_frames = self.kernel.memory.total_frames;
        self.kernel.memory = crate::memory::MemoryManager::with_policy(total_frames, p);
    }

    pub fn add_process(&mut self, pid: u32, arrival_time: u32, burst_time: u32, memory_pages: &str) {
        let pages: Vec<u32> = memory_pages.split(',')
            .filter_map(|s| s.trim().parse().ok()).collect();
        let pcb = ProcessControlBlock::new(pid, arrival_time, burst_time, pages);
        self.kernel.scheduler.add_process(pcb);
    }

    pub fn add_process_full(
        &mut self,
        pid: u32,
        arrival_time: u32,
        burst_time: u32,
        memory_pages: &str,
        io_ops: &str,
        mutex_ops: &str,
        workload_type: &str,
    ) {
        let pages: Vec<u32> = memory_pages.split(',')
            .filter_map(|s| s.trim().parse().ok()).collect();

        let io_durations: Vec<u32> = io_ops.split(',')
            .filter_map(|s| { let s = s.trim(); if s.is_empty() { None } else { s.parse().ok() } })
            .collect();

        let mutex_requests: Vec<(u32, bool)> = mutex_ops.split(',')
            .filter_map(|s| {
                let s = s.trim();
                if s.is_empty() { return None; }
                let mut parts = s.splitn(2, ':');
                let id: u32 = parts.next()?.trim().parse().ok()?;
                let op = parts.next()?.trim();
                Some((id, op.eq_ignore_ascii_case("A")))
            })
            .collect();

        for (id, _) in &mutex_requests {
            self.kernel.mutexes.register(*id);
        }

        let pcb = ProcessControlBlock::new(pid, arrival_time, burst_time, pages)
            .with_io_requests(io_durations)
            .with_mutex_requests(mutex_requests)
            .with_workload_type(workload_type);

        self.kernel.scheduler.add_process(pcb);
    }

    pub fn add_process_with_mutexes(
        &mut self,
        pid: u32,
        arrival_time: u32,
        burst_time: u32,
        memory_pages: &str,
        mutex_ops: &str,
    ) {
        let pages: Vec<u32> = memory_pages.split(',')
            .filter_map(|s| s.trim().parse().ok()).collect();

        let mutex_requests: Vec<(u32, bool)> = mutex_ops.split(',')
            .filter_map(|s| {
                let s = s.trim();
                if s.is_empty() { return None; }
                let mut parts = s.splitn(2, ':');
                let id: u32 = parts.next()?.trim().parse().ok()?;
                let op = parts.next()?.trim();
                Some((id, op.eq_ignore_ascii_case("A")))
            })
            .collect();

        for (id, _) in &mutex_requests {
            self.kernel.mutexes.register(*id);
        }

        let pcb = ProcessControlBlock::new(pid, arrival_time, burst_time, pages)
            .with_mutex_requests(mutex_requests);
        self.kernel.scheduler.add_process(pcb);
    }

    pub fn tick(&mut self) {
        self.kernel.tick();
    }

    pub fn get_state(&self) -> String {
        let running = self.kernel.running_process.as_ref().map(pcb_to_snapshot);

        let mlfq_queues: [Vec<ProcessSnapshot>; 3] = [
            self.kernel.scheduler.queues[0].iter().map(pcb_to_snapshot).collect(),
            self.kernel.scheduler.queues[1].iter().map(pcb_to_snapshot).collect(),
            self.kernel.scheduler.queues[2].iter().map(pcb_to_snapshot).collect(),
        ];

        // Flat ready_queue for backward compat (non-MLFQ) — just Q0
        let ready_queue: Vec<ProcessSnapshot> = self.kernel.scheduler.queues[0]
            .iter().map(pcb_to_snapshot).collect();

        let blocked = self.kernel.scheduler.blocked_queue.iter().map(pcb_to_snapshot).collect();
        let terminated = self.kernel.terminated_processes.iter().map(pcb_to_snapshot).collect();

        let io_queue: Vec<IoQueueSnapshot> = self.kernel.scheduler.io_queue.iter()
            .map(|e| IoQueueSnapshot {
                pid: e.process.pid,
                state: "Waiting".into(),
                remaining_io_ticks: e.remaining_io_ticks,
                workload_type: e.process.workload_type.clone(),
                mlfq_level: e.process.mlfq_level,
            })
            .collect();

        let frames = self.kernel.memory.frames.iter().enumerate()
            .map(|(i, f)| FrameSnapshot {
                frame_index: i,
                pid: f.map(|(pid, _)| pid),
                page: f.map(|(_, page)| page),
            })
            .collect();

        let mut mutexes: Vec<MutexSnapshot> = self.kernel.mutexes.mutexes.values()
            .map(|m| MutexSnapshot {
                id: m.id,
                state: match m.state { MutexState::Available => "Available".into(), MutexState::Locked => "Locked".into() },
                held_by: m.held_by,
                wait_queue: m.wait_queue.iter().cloned().collect(),
            })
            .collect();
        mutexes.sort_by_key(|m| m.id);

        let state = KernelState {
            clock: self.kernel.clock,
            algorithm: self.algorithm.clone(),
            time_quantum: self.kernel.time_quantum,
            replacement_policy: match self.kernel.memory.policy {
                ReplacementPolicy::FIFO => "FIFO".into(),
                ReplacementPolicy::LRU  => "LRU".into(),
            },
            running,
            ready_queue,
            mlfq_queues,
            io_queue,
            blocked,
            terminated,
            frames,
            total_page_faults: self.kernel.memory.total_page_faults,
            last_memory_event: self.kernel.last_memory_event.clone(),
            mutexes,
        };

        serde_json::to_string(&state).unwrap_or_else(|_| "{}".to_string())
    }

    pub fn is_finished(&self) -> bool {
        self.kernel.running_process.is_none()
            && self.kernel.scheduler.is_empty()
    }
}
