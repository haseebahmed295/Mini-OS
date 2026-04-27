"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { KernelState } from "@/types/kernel";

export type Algorithm = "FCFS" | "RR" | "MLFQ";

export interface ProcessConfig {
  pid: number;
  arrival: number;
  burst: number;
  pages: string;
  ioOps?: string;
  mutexOps?: string;
  workloadType?: string;
}

export interface KernelConfig {
  algorithm: Algorithm;
  quantum: number;
  frames: number;
  replacementPolicy: "FIFO" | "LRU";
  processes: ProcessConfig[];
}

export const DEFAULT_CONFIG: KernelConfig = {
  algorithm: "RR",
  quantum: 2,
  frames: 8,
  replacementPolicy: "FIFO",
  processes: [
    { pid: 1, arrival: 0, burst: 5, pages: "10,11,12,10,13", workloadType: "CPU" },
    { pid: 2, arrival: 0, burst: 4, pages: "20,21,22,20",    ioOps: "2,3",  workloadType: "I/O" },
    { pid: 3, arrival: 0, burst: 5, pages: "30,31,30,32,33", ioOps: "2",    workloadType: "Mixed" },
  ],
};

export type PresetName = "default" | "cpu_bound" | "memory_thrash" | "deadlock_danger" | "mlfq_demo" | "mlfq_full";

export const PRESETS: Record<PresetName, { label: string; description: string; config: KernelConfig }> = {
  default: {
    label: "Default",
    description: "Balanced mix of CPU, I/O, and Mixed workloads.",
    config: DEFAULT_CONFIG,
  },
  cpu_bound: {
    label: "CPU Bound (Round Robin)",
    description: "Three CPU-heavy processes competing for the CPU under RR scheduling.",
    config: {
      algorithm: "RR",
      quantum: 2,
      frames: 16,
      processes: [
        { pid: 1, arrival: 0, burst: 8,  pages: "10,11,12,13,14,15,16,17", workloadType: "CPU" },
        { pid: 2, arrival: 0, burst: 6,  pages: "20,21,22,23,24,25",       workloadType: "CPU" },
        { pid: 3, arrival: 0, burst: 10, pages: "30,31,32,33,34,35,36,37,38,39", workloadType: "CPU" },
      ],
    },
  },
  memory_thrash: {
    label: "Memory Thrashing",
    description: "Only 4 frames — processes constantly evict each other's pages (FIFO replacement).",
    config: {
      algorithm: "RR",
      quantum: 2,
      frames: 4,
      processes: [
        { pid: 1, arrival: 0, burst: 6, pages: "10,20,30,40,10,20", workloadType: "CPU" },
        { pid: 2, arrival: 0, burst: 6, pages: "50,60,70,80,50,60", workloadType: "CPU" },
      ],
    },
  },
  deadlock_danger: {
    label: "Deadlock Danger",
    description: "Processes aggressively acquire and hold mutexes — watch for blocking chains.",
    config: {
      algorithm: "RR",
      quantum: 3,
      frames: 8,
      processes: [
        { pid: 1, arrival: 0, burst: 6, pages: "10,11,12,13,14,15", mutexOps: "1:A,2:A,1:R,2:R", workloadType: "CPU" },
        { pid: 2, arrival: 0, burst: 6, pages: "20,21,22,23,24,25", mutexOps: "2:A,1:A,2:R,1:R", workloadType: "CPU" },
        { pid: 3, arrival: 0, burst: 4, pages: "30,31,32,33",       mutexOps: "1:A,1:R",          workloadType: "CPU" },
      ],
    },
  },
  mlfq_demo: {
    label: "MLFQ — Demotion Race",
    description: "Two CPU hogs race down Q1→Q2→Q3 while two I/O-bound processes stay pinned at Q1.",
    config: {
      algorithm: "MLFQ",
      quantum: 2,
      frames: 12,
      processes: [
        // CPU hogs — will exhaust every quantum and sink to Q3
        { pid: 1, arrival: 0, burst: 12, pages: "10,11,12,13,14,15,16,17,18,19,10,11", workloadType: "CPU" },
        { pid: 2, arrival: 0, burst: 10, pages: "20,21,22,23,24,25,26,27,28,29",       workloadType: "CPU" },
        // I/O-bound — yield before quantum expires, stay in Q1
        { pid: 3, arrival: 0, burst: 6,  pages: "30,31,32,33,34,35", ioOps: "2,2,2",   workloadType: "I/O" },
        { pid: 4, arrival: 0, burst: 5,  pages: "40,41,42,43,44",    ioOps: "1,1",     workloadType: "I/O" },
      ],
    },
  },
  mlfq_full: {
    label: "MLFQ — Full Showcase",
    description: "All three queue levels active simultaneously: interactive I/O in Q1, mutex contention in Q2, batch CPU job grinding through Q3.",
    config: {
      algorithm: "MLFQ",
      quantum: 2,
      frames: 16,
      processes: [
        // P1 — interactive shell: short bursts + frequent I/O → stays in Q1 the whole run
        { pid: 1, arrival: 0, burst: 8,  pages: "10,11,12,13,14,15,16,17", ioOps: "1,1,1,1",   workloadType: "I/O" },
        // P2 — mixed app: some CPU, some I/O → drifts to Q2 then recovers via I/O yields
        { pid: 2, arrival: 0, burst: 9,  pages: "20,21,22,23,24,25,26,27,28", ioOps: "2,2",    workloadType: "Mixed" },
        // P3 — CPU hog with mutex: burns through Q1→Q2, acquires a lock in Q2, blocks P5
        { pid: 3, arrival: 0, burst: 10, pages: "30,31,32,33,34,35,36,37,38,39", mutexOps: "1:A,1:R", workloadType: "CPU" },
        // P4 — another CPU hog: sinks all the way to Q3 (FCFS batch territory)
        { pid: 4, arrival: 0, burst: 14, pages: "40,41,42,43,44,45,46,47,48,49,40,41,42,43",   workloadType: "CPU" },
        // P5 — tries to grab the same mutex as P3 → blocks in Q1, unblocks later
        { pid: 5, arrival: 0, burst: 6,  pages: "50,51,52,53,54,55", mutexOps: "1:A,1:R",      workloadType: "Mixed" },
        // P6 — pure batch job, long burst, no I/O → ends up in Q3 alongside P4
        { pid: 6, arrival: 0, burst: 16, pages: "60,61,62,63,64,65,66,67,68,69,60,61,62,63,64,65", workloadType: "CPU" },
      ],
    },
  },
};

export interface GanttEntry {
  pid: number | null; // null = idle
  tick: number;
  state: "running" | "io" | "fault" | "idle";
  mlfq_level?: number;
}

export function useKernel() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const handleRef = useRef<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const wasmRef  = useRef<any>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const [config,       setConfig]       = useState<KernelConfig>(DEFAULT_CONFIG);
  const [state,        setState]        = useState<KernelState | null>(null);
  const [isRunning,    setIsRunning]    = useState(false);
  const [isFinished,   setIsFinished]   = useState(false);
  const [wasmReady,    setWasmReady]    = useState(false);
  const [ganttHistory, setGanttHistory] = useState<GanttEntry[]>([]);
  const [speedMs,      setSpeedMs]      = useState(600);
  const [historyStack, setHistoryStack] = useState<Array<{ state: KernelState; gantt: GanttEntry[]; terminatedCount: number }>>([]);

  const prevTerminatedCount = useRef(0);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const buildKernel = useCallback((wasm: any, cfg: KernelConfig) => {
    const handle = new wasm.KernelHandle(cfg.algorithm, cfg.quantum, cfg.frames);
    for (const p of cfg.processes) {
      handle.add_process_full(
        p.pid, p.arrival, p.burst, p.pages,
        p.ioOps       ?? "",
        p.mutexOps    ?? "",
        p.workloadType ?? "CPU",
      );
    }
    return handle;
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const wasm = await import("mini-os-kernel");
        if (cancelled) return;
        wasmRef.current  = wasm;
        handleRef.current = buildKernel(wasm, DEFAULT_CONFIG);
        setState(JSON.parse(handleRef.current.get_state()));
        setWasmReady(true);
      } catch {
        setWasmReady(false);
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const applyConfig = useCallback((cfg: KernelConfig) => {
    if (timerRef.current) clearInterval(timerRef.current);
    setIsRunning(false);
    setIsFinished(false);
    setConfig(cfg);
    setGanttHistory([]);
    setHistoryStack([]);
    prevTerminatedCount.current = 0;
    if (!wasmRef.current) return;
    handleRef.current = buildKernel(wasmRef.current, cfg);
    setState(JSON.parse(handleRef.current.get_state()));
  }, [buildKernel]);

  const setAlgorithm = useCallback((algo: Algorithm) => {
    applyConfig({ ...config, algorithm: algo });
  }, [config, applyConfig]);

  const addProcess = useCallback((p: ProcessConfig) => {
    if (!handleRef.current) return;
    handleRef.current.add_process_full(
      p.pid, p.arrival, p.burst, p.pages,
      p.ioOps       ?? "",
      p.mutexOps    ?? "",
      p.workloadType ?? "CPU",
    );
    setConfig(prev => ({ ...prev, processes: [...prev.processes, p] }));
    setState(JSON.parse(handleRef.current.get_state()));
    setGanttHistory([]);
    setHistoryStack([]);
    prevTerminatedCount.current = 0;
    setIsFinished(false);
  }, []);

  const tick = useCallback(() => {
    if (!handleRef.current) return;

    // Snapshot current state BEFORE advancing (for rewind)
    const preState: KernelState = JSON.parse(handleRef.current.get_state());
    const preGantt = ganttHistory;
    const preTermCount = prevTerminatedCount.current;

    // Advance the kernel
    handleRef.current.tick();
    const next: KernelState = JSON.parse(handleRef.current.get_state());

    // Build Gantt entry for this tick
    const wasFault = next.last_memory_event?.kind === "Fault";
    let entry: GanttEntry;
    if (next.running) {
      entry = { pid: next.running.pid, tick: preState.clock, state: "running", mlfq_level: next.running.mlfq_level };
    } else if (next.terminated.length > preTermCount) {
      const justDone = next.terminated[next.terminated.length - 1];
      entry = { pid: justDone.pid, tick: preState.clock, state: "running", mlfq_level: justDone.mlfq_level };
    } else if (wasFault && preState.running) {
      entry = { pid: preState.running.pid, tick: preState.clock, state: "fault", mlfq_level: preState.running.mlfq_level };
    } else if (preState.running) {
      entry = { pid: preState.running.pid, tick: preState.clock, state: "running", mlfq_level: preState.running.mlfq_level };
    } else {
      entry = { pid: null, tick: preState.clock, state: "idle" };
    }

    prevTerminatedCount.current = next.terminated.length;

    // Commit all state at once
    setState(next);
    setGanttHistory(prev => [...prev, entry]);
    setHistoryStack(prev => [...prev, { state: preState, gantt: preGantt, terminatedCount: preTermCount }]);

    if (handleRef.current.is_finished()) {
      setIsFinished(true);
      setIsRunning(false);
      if (timerRef.current) clearInterval(timerRef.current);
    }
  }, [ganttHistory]);

  const stepBack = useCallback(() => {
    setHistoryStack(prev => {
      if (prev.length === 0) return prev;
      const snapshot = prev[prev.length - 1];
      setState(snapshot.state);
      setGanttHistory(snapshot.gantt);
      prevTerminatedCount.current = snapshot.terminatedCount;
      setIsFinished(false);
      return prev.slice(0, -1);
    });
  }, []);

  // Keep a ref to the latest tick so the interval always calls the current closure
  const tickRef = useRef(tick);
  useEffect(() => { tickRef.current = tick; }, [tick]);

  const toggleAutoRun = useCallback(() => {
    if (isRunning) {
      if (timerRef.current) clearInterval(timerRef.current);
      setIsRunning(false);
    } else {
      setIsRunning(true);
      timerRef.current = setInterval(() => tickRef.current(), speedMs);
    }
  }, [isRunning, speedMs]);

  // When speedMs changes while running, restart the interval at the new rate
  useEffect(() => {
    if (!isRunning) return;
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => tickRef.current(), speedMs);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [speedMs]);

  useEffect(() => () => { if (timerRef.current) clearInterval(timerRef.current); }, []);

  const loadPreset = useCallback((name: PresetName) => {
    applyConfig(PRESETS[name].config);
  }, [applyConfig]);

  const canStepBack = historyStack.length > 0;

  return { state, config, isRunning, isFinished, wasmReady, tick, stepBack, canStepBack, toggleAutoRun, setAlgorithm, applyConfig, addProcess, loadPreset, ganttHistory, speedMs, setSpeedMs };
}
