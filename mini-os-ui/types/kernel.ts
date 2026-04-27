export interface ProcessSnapshot {
  pid: number;
  state: string;
  total_burst_time: number;
  remaining_burst_time: number;
  waiting_time: number;
  held_mutexes: number[];
  workload_type: string;
  mlfq_level: number;
}

export interface IoQueueSnapshot {
  pid: number;
  state: string;
  remaining_io_ticks: number;
  workload_type: string;
  mlfq_level: number;
}

export interface FrameSnapshot {
  frame_index: number;
  pid: number | null;
  page: number | null;
}

export interface MutexSnapshot {
  id: number;
  state: "Available" | "Locked";
  held_by: number | null;
  wait_queue: number[];
}

export interface MemoryEvent {
  kind: "Hit" | "Fault";
  frame_index: number;
  page_number: number;
  logical_address: number;
  offset: number;
  // Fault only
  evicted_pid?: number | null;
  evicted_page?: number | null;
}

export interface KernelState {
  clock: number;
  algorithm: string;
  time_quantum: number | null;
  replacement_policy: string;
  running: ProcessSnapshot | null;
  ready_queue: ProcessSnapshot[];
  mlfq_queues: [ProcessSnapshot[], ProcessSnapshot[], ProcessSnapshot[]];
  io_queue: IoQueueSnapshot[];
  blocked: ProcessSnapshot[];
  terminated: ProcessSnapshot[];
  frames: FrameSnapshot[];
  total_page_faults: number;
  last_memory_event: MemoryEvent | null;
  mutexes: MutexSnapshot[];
}

