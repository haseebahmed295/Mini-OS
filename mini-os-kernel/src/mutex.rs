use std::collections::{HashMap, VecDeque};
use serde::Serialize;

#[derive(Debug, Clone, PartialEq, Serialize)]
pub enum MutexState {
    Available,
    Locked,
}

#[derive(Debug, Clone, Serialize)]
pub struct Mutex {
    pub id: u32,
    pub state: MutexState,
    /// PID of the process currently holding the lock
    pub held_by: Option<u32>,
    /// PIDs waiting to acquire this mutex, in FIFO order
    pub wait_queue: VecDeque<u32>,
}

impl Mutex {
    pub fn new(id: u32) -> Self {
        Mutex {
            id,
            state: MutexState::Available,
            held_by: None,
            wait_queue: VecDeque::new(),
        }
    }

    pub fn is_available(&self) -> bool {
        self.state == MutexState::Available
    }
}

pub struct MutexManager {
    pub mutexes: HashMap<u32, Mutex>,
}

impl MutexManager {
    pub fn new() -> Self {
        MutexManager {
            mutexes: HashMap::new(),
        }
    }

    /// Register a mutex with the given ID (idempotent).
    pub fn register(&mut self, id: u32) {
        self.mutexes.entry(id).or_insert_with(|| Mutex::new(id));
    }

    /// Try to acquire mutex `id` for process `pid`.
    /// Returns `true` if the lock was granted, `false` if the process must block.
    pub fn try_acquire(&mut self, mutex_id: u32, pid: u32) -> bool {
        self.register(mutex_id);
        let mutex = self.mutexes.get_mut(&mutex_id).unwrap();

        if mutex.is_available() {
            mutex.state = MutexState::Locked;
            mutex.held_by = Some(pid);
            true
        } else {
            // Already held — add to wait queue if not already there
            if !mutex.wait_queue.contains(&pid) {
                mutex.wait_queue.push_back(pid);
            }
            false
        }
    }

    /// Release mutex `id` held by `pid`.
    /// Returns the next PID that should be unblocked (if any).
    pub fn release(&mut self, mutex_id: u32, pid: u32) -> Option<u32> {
        let mutex = self.mutexes.get_mut(&mutex_id)?;

        // Only the holder can release
        if mutex.held_by != Some(pid) {
            return None;
        }

        // Hand off to the next waiter, or mark available
        if let Some(next_pid) = mutex.wait_queue.pop_front() {
            mutex.held_by = Some(next_pid);
            // state stays Locked — new owner takes over
            Some(next_pid)
        } else {
            mutex.state = MutexState::Available;
            mutex.held_by = None;
            None
        }
    }

    /// Returns the mutex IDs held by a given PID.
    pub fn held_by_pid(&self, pid: u32) -> Vec<u32> {
        self.mutexes
            .values()
            .filter(|m| m.held_by == Some(pid))
            .map(|m| m.id)
            .collect()
    }
}
