use std::collections::HashMap;
use serde::Serialize;

/// Page size in bytes. A logical address is split as:
///   page_number = logical_address / PAGE_SIZE
///   offset      = logical_address % PAGE_SIZE
pub const PAGE_SIZE: u32 = 100;

#[derive(Debug, Clone, Serialize, PartialEq)]
pub enum ReplacementPolicy {
    FIFO,
    LRU,
}

/// Rich result returned from every memory access so the UI can animate evictions.
#[derive(Debug, Clone, Serialize)]
#[serde(tag = "kind")]
pub enum MemoryEvent {
    /// Page was already in RAM — no eviction needed.
    Hit {
        frame_index: usize,
        page_number: u32,
        logical_address: u32,
        offset: u32,
    },
    /// Page was not in RAM — had to load it, possibly evicting another page.
    Fault {
        frame_index: usize,
        page_number: u32,
        logical_address: u32,
        offset: u32,
        evicted_pid: Option<u32>,
        evicted_page: Option<u32>,
    },
}

pub struct MemoryManager {
    pub total_frames: usize,
    pub policy: ReplacementPolicy,
    /// Maps (pid, page_number) → physical frame index.
    pub page_table: HashMap<(u32, u32), usize>,
    /// Physical RAM: None = empty, Some((pid, page)) = occupied.
    pub frames: Vec<Option<(u32, u32)>>,
    /// Ordered list of frame indices for FIFO/LRU eviction.
    /// FIFO: front = oldest loaded.
    /// LRU:  front = least recently used (moved to back on every hit).
    pub order_queue: Vec<usize>,
    pub total_page_faults: u32,
}

impl MemoryManager {
    pub fn new(total_frames: usize) -> Self {
        MemoryManager::with_policy(total_frames, ReplacementPolicy::FIFO)
    }

    pub fn with_policy(total_frames: usize, policy: ReplacementPolicy) -> Self {
        MemoryManager {
            total_frames,
            policy,
            page_table: HashMap::new(),
            frames: vec![None; total_frames],
            order_queue: Vec::new(),
            total_page_faults: 0,
        }
    }

    /// Translate a logical address to (page_number, offset).
    pub fn translate(logical_address: u32) -> (u32, u32) {
        (logical_address / PAGE_SIZE, logical_address % PAGE_SIZE)
    }

    /// Access memory by logical address. Returns a MemoryEvent describing what happened.
    pub fn access(&mut self, pid: u32, logical_address: u32) -> MemoryEvent {
        let (page_number, offset) = Self::translate(logical_address);
        self.access_page_internal(pid, page_number, logical_address, offset)
    }

    /// Access memory by raw page number (legacy path — wraps with address = page * PAGE_SIZE).
    pub fn access_page(&mut self, pid: u32, page_number: u32) -> MemoryEvent {
        let logical_address = page_number * PAGE_SIZE;
        self.access_page_internal(pid, page_number, logical_address, 0)
    }

    fn access_page_internal(
        &mut self,
        pid: u32,
        page_number: u32,
        logical_address: u32,
        offset: u32,
    ) -> MemoryEvent {
        // ── Page Hit ────────────────────────────────────────────────────────
        if let Some(&frame_index) = self.page_table.get(&(pid, page_number)) {
            // LRU: move this frame to the back (most recently used)
            if self.policy == ReplacementPolicy::LRU {
                self.order_queue.retain(|&f| f != frame_index);
                self.order_queue.push(frame_index);
            }
            return MemoryEvent::Hit { frame_index, page_number, logical_address, offset };
        }

        // ── Page Fault ──────────────────────────────────────────────────────
        self.total_page_faults += 1;

        // Find a free frame first
        let free_frame = self.frames.iter().position(|f| f.is_none());

        let (frame_index, evicted_pid, evicted_page) = match free_frame {
            Some(idx) => (idx, None, None),
            None => {
                // Evict the frame at the front of the order queue (oldest / LRU)
                let victim_frame = self.order_queue.remove(0);
                let (ep, eg) = match self.frames[victim_frame] {
                    Some((vp, vg)) => {
                        self.page_table.remove(&(vp, vg));
                        (Some(vp), Some(vg))
                    }
                    None => (None, None),
                };
                (victim_frame, ep, eg)
            }
        };

        // Load new page into chosen frame
        self.frames[frame_index] = Some((pid, page_number));
        self.page_table.insert((pid, page_number), frame_index);
        self.order_queue.push(frame_index);

        MemoryEvent::Fault {
            frame_index,
            page_number,
            logical_address,
            offset,
            evicted_pid,
            evicted_page,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_fifo_page_replacement() {
        let mut mem = MemoryManager::with_policy(3, ReplacementPolicy::FIFO);
        assert!(matches!(mem.access_page(1, 101), MemoryEvent::Fault { .. }));
        assert!(matches!(mem.access_page(1, 102), MemoryEvent::Fault { .. }));
        assert!(matches!(mem.access_page(1, 103), MemoryEvent::Fault { .. }));
        assert_eq!(mem.total_page_faults, 3);

        // Hit — FIFO does NOT move anything
        assert!(matches!(mem.access_page(1, 101), MemoryEvent::Hit { .. }));
        assert_eq!(mem.total_page_faults, 3);

        // Fault — FIFO evicts page 101 (oldest loaded)
        let ev = mem.access_page(2, 201);
        assert!(matches!(ev, MemoryEvent::Fault { evicted_page: Some(101), .. }));
        assert_eq!(mem.total_page_faults, 4);

        // 101 is gone — fault again
        assert!(matches!(mem.access_page(1, 101), MemoryEvent::Fault { .. }));
        assert_eq!(mem.total_page_faults, 5);
    }

    #[test]
    fn test_lru_page_replacement() {
        let mut mem = MemoryManager::with_policy(3, ReplacementPolicy::LRU);
        mem.access_page(1, 1); // load 1  → order: [1]
        mem.access_page(1, 2); // load 2  → order: [1,2]
        mem.access_page(1, 3); // load 3  → order: [1,2,3]
        // Hit on page 1 — moves to back → order: [2,3,1]
        assert!(matches!(mem.access_page(1, 1), MemoryEvent::Hit { .. }));
        // Fault — LRU evicts page 2 (front), not page 1
        let ev = mem.access_page(1, 4);
        assert!(matches!(ev, MemoryEvent::Fault { evicted_page: Some(2), .. }));
    }

    #[test]
    fn test_address_translation() {
        assert_eq!(MemoryManager::translate(250), (2, 50));
        assert_eq!(MemoryManager::translate(0),   (0, 0));
        assert_eq!(MemoryManager::translate(100), (1, 0));
        assert_eq!(MemoryManager::translate(199), (1, 99));
    }

    #[test]
    fn test_eviction_event_carries_data() {
        let mut mem = MemoryManager::with_policy(1, ReplacementPolicy::FIFO);
        mem.access_page(1, 10);
        let ev = mem.access_page(2, 20);
        match ev {
            MemoryEvent::Fault { evicted_pid, evicted_page, .. } => {
                assert_eq!(evicted_pid, Some(1));
                assert_eq!(evicted_page, Some(10));
            }
            _ => panic!("Expected Fault"),
        }
    }
}
