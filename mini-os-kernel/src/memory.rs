use std::collections::{HashMap, VecDeque};

pub struct MemoryManager {
    pub total_frames: usize,
    // Maps (Process ID, Logical Page Number) -> Physical Frame Index
    pub page_table: HashMap<(u32, u32), usize>,
    // Represents physical RAM. `None` means empty. `Some` holds the (PID, Page Number) currently in that frame.
    pub frames: Vec<Option<(u32, u32)>>,
    // Tracks the order physical frames were filled so we know who to kick out (FIFO)
    pub fifo_queue: VecDeque<usize>,
    // A crucial metric for your project report
    pub total_page_faults: u32, 
}

impl MemoryManager {
    // Constructor: Initialize RAM with a specific number of frames
    pub fn new(total_frames: usize) -> Self {
        MemoryManager {
            total_frames,
            page_table: HashMap::new(),
            frames: vec![None; total_frames], // Create a vector of empty frames
            fifo_queue: VecDeque::new(),
            total_page_faults: 0,
        }
    }

    // Simulates a process trying to access a specific memory page
    // Returns `true` if the page was already in RAM (Page Hit)
    // Returns `false` if the page had to be loaded (Page Fault)
    pub fn access_page(&mut self, pid: u32, page_number: u32) -> bool {
        // 1. Check if the page is already in physical memory (Page Hit)
        if self.page_table.contains_key(&(pid, page_number)) {
            return true; // Page hit!
        }

        // 2. Page Fault occurred! We need to load it into memory.
        self.total_page_faults += 1;

        // Try to find an empty frame
        let mut target_frame: Option<usize> = None;
        for (i, frame) in self.frames.iter().enumerate() {
            if frame.is_none() {
                target_frame = Some(i);
                break;
            }
        }

        // 3. If no empty frame exists, we must evict an old page using FIFO
        let frame_index = match target_frame {
            Some(idx) => idx,
            None => {
                // Pop the oldest frame index from our FIFO queue
                let victim_frame = self.fifo_queue.pop_front().unwrap();
                
                // Find out who was living in that frame so we can remove them from the page table
                if let Some((victim_pid, victim_page)) = self.frames[victim_frame] {
                    self.page_table.remove(&(victim_pid, victim_page));
                }
                
                victim_frame
            }
        };

        // 4. Load the new page into the chosen frame
        self.frames[frame_index] = Some((pid, page_number));
        self.page_table.insert((pid, page_number), frame_index);
        
        // 5. Push this frame to the back of the FIFO queue
        self.fifo_queue.push_back(frame_index);

        false // Return false to indicate a Page Fault happened
    }
}


#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_fifo_page_replacement() {
        // Create a tiny memory manager with only 3 physical frames
        let mut mem = MemoryManager::new(3);

        // Process 1 loads 3 pages. These should all be Page Faults (return false)
        assert_eq!(mem.access_page(1, 101), false); 
        assert_eq!(mem.access_page(1, 102), false);
        assert_eq!(mem.access_page(1, 103), false);

        // Memory is now full. Total faults should be 3.
        assert_eq!(mem.total_page_faults, 3);

        // Accessing page 101 again should be a HIT (return true)
        assert_eq!(mem.access_page(1, 101), true);
        assert_eq!(mem.total_page_faults, 3); // Faults do not increase

        // Process 2 tries to load a page. RAM is full, so a page must be evicted!
        // Because we use FIFO, the first page loaded (Process 1, Page 101) gets kicked out.
        assert_eq!(mem.access_page(2, 201), false);
        assert_eq!(mem.total_page_faults, 4);

        // Verify that Process 1, Page 101 is gone by trying to access it again.
        // It should result in a new Page Fault!
        assert_eq!(mem.access_page(1, 101), false);
        assert_eq!(mem.total_page_faults, 5);
    }
}