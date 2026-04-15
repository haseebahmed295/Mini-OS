export interface ProcessSnapshot {
  pid: number;
  state: string;
  total_burst_time: number;
  remaining_burst_time: number;
  waiting_time: number;
  held_mutexes: number[];
  workload_type: string;
}

export interface IoQueueSnapshot {
  pid: number;
  state: string;
  remaining_io_ticks: number;
  workload_type: string;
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

export interface KernelState {
  clock: number;
  algorithm: string;
  time_quantum: number | null;
  running: ProcessSnapshot | null;
  ready_queue: ProcessSnapshot[];
  io_queue: IoQueueSnapshot[];
  blocked: ProcessSnapshot[];
  terminated: ProcessSnapshot[];
  frames: FrameSnapshot[];
  total_page_faults: number;
  mutexes: MutexSnapshot[];
}
