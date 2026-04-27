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

/**
 * Build a page-access string for a process.
 * The working set pages are listed first (one fault each on first access),
 * then repeated in round-robin order to fill exactly `burst` entries.
 * This means every process loads ALL its pages at startup, then only hits.
 *
 * Example: pages([10,11,12], 8) → "10,11,12,10,11,12,10,11"
 */
function pages(workingSet: number[], burst: number): string {
  const result: number[] = [];
  for (let i = 0; i < burst; i++) {
    result.push(workingSet[i % workingSet.length]);
  }
  return result.join(",");
}

export const DEFAULT_CONFIG: KernelConfig = {
  algorithm: "FCFS",
  quantum: 2,
  frames: 8,
  replacementPolicy: "FIFO",
  processes: [],
};

export type PresetName =
  | "convoy"
  | "thrashing_trap"
  | "deadlock_mutex"
  | "mlfq_interactive"
  | "cold_start"
  | "stress_test";

export const PRESETS: Record<PresetName, { label: string; description: string; config: KernelConfig }> = {
  // ── Scenario 1: Convoy Effect ──────────────────────────────────────────────
  convoy: {
    label: "Scenario 1 — Convoy Effect (FCFS)",
    description: "P1 (burst=12) blocks P2 & P3 (burst=2) for 12 ticks under FCFS. Avg wait time will be huge. Switch to RR Q=2 in Configure to see P2 & P3 finish early.",
    config: {
      algorithm: "FCFS",
      quantum: 2,
      frames: 8,
      replacementPolicy: "FIFO",
      processes: [
        { pid: 1, arrival: 0, burst: 12, pages: pages([10], 12), workloadType: "CPU" },
        { pid: 2, arrival: 1, burst: 2,  pages: pages([20], 2),  workloadType: "CPU" },
        { pid: 3, arrival: 1, burst: 2,  pages: pages([30], 2),  workloadType: "CPU" },
      ],
    },
  },

  // ── Scenario 2: Thrashing Trap ────────────────────────────────────────────
  thrashing_trap: {
    label: "Scenario 2 — Thrashing Trap (FIFO vs LRU)",
    description: "3 frames, access pattern [1,2,3,4,1,2,5,1,2,3]. FIFO evicts pages still needed → many faults. Switch replacement to LRU in Configure to see fewer faults.",
    config: {
      algorithm: "FCFS",
      quantum: 2,
      frames: 3,
      replacementPolicy: "FIFO",
      processes: [
        {
          pid: 1,
          arrival: 0,
          burst: 10,
          // Exact pattern from the spec — each entry is one tick's page access
          pages: "1,2,3,4,1,2,5,1,2,3",
          workloadType: "CPU",
        },
      ],
    },
  },

  // ── Scenario 3: Deadlock / Priority Inversion ─────────────────────────────
  deadlock_mutex: {
    label: "Scenario 3 — Deadlock Danger (Mutex)",
    description: "P2 grabs M1 first at tick 0. P1 requests M1 at tick 1 and goes Blocked. Watch the Locks panel: M1 owned by P2, P1 stuck in Blocked queue.",
    config: {
      algorithm: "RR",
      quantum: 3,
      frames: 8,
      replacementPolicy: "FIFO",
      processes: [
        // P2 acquires M1 immediately — holds it for most of its burst
        { pid: 2, arrival: 0, burst: 8,  pages: pages([20], 8),  mutexOps: "1:A,1:R", workloadType: "CPU" },
        // P1 arrives same time but requests M1 one tick in — will block
        { pid: 1, arrival: 0, burst: 6,  pages: pages([10], 6),  mutexOps: "1:A,1:R", workloadType: "CPU" },
        // P3 competes for M1 too, creating a wait chain
        { pid: 3, arrival: 0, burst: 4,  pages: pages([30], 4),  mutexOps: "1:A,1:R", workloadType: "CPU" },
      ],
    },
  },

  // ── Scenario 4: Interactive vs Batch (MLFQ) ───────────────────────────────
  mlfq_interactive: {
    label: "Scenario 4 — Interactive vs Batch (MLFQ)",
    description: "Batch jobs (P1, P4, P5) sink to Q2/Q3. Interactive processes (P2, P3, P6) stay in Q1 by yielding for I/O. P7 uses a mutex. Watch all three queue levels fill up simultaneously.",
    config: {
      algorithm: "MLFQ",
      quantum: 2,
      frames: 16,
      replacementPolicy: "FIFO",
      processes: [
        // ── Batch CPU hogs — never yield, demote all the way to Q3
        { pid: 1, arrival: 0, burst: 20, pages: pages([10], 20), workloadType: "CPU" },
        { pid: 4, arrival: 0, burst: 16, pages: pages([40], 16), workloadType: "CPU" },
        { pid: 5, arrival: 2, burst: 18, pages: pages([50], 18), workloadType: "CPU" },

        // ── Interactive / I/O-bound — yield frequently, stay pinned at Q1
        { pid: 2, arrival: 0, burst: 10, pages: pages([20], 10), ioOps: "1,1,1,1,1",   workloadType: "I/O" },
        { pid: 3, arrival: 1, burst: 8,  pages: pages([30], 8),  ioOps: "1,1,1",        workloadType: "I/O" },
        { pid: 6, arrival: 3, burst: 12, pages: pages([60], 12), ioOps: "2,1,2,1",      workloadType: "Mixed" },

        // ── Mixed — some CPU, some mutex contention, lands in Q2
        { pid: 7, arrival: 2, burst: 10, pages: pages([70], 10), mutexOps: "1:A,1:R",   workloadType: "Mixed" },
      ],
    },
  },

  // ── Scenario 5: Cold Start vs Steady State ────────────────────────────────
  cold_start: {
    label: "Scenario 5 — Cold Start → Steady State (Large RAM)",
    description: "16 frames, access pattern [10,10,10,10,11,11,11,11,10,10,10]. Two faults at ticks 1 & 5 (cold start), then pure hits forever. Proves large memory = 0% repeat faults.",
    config: {
      algorithm: "FCFS",
      quantum: 2,
      frames: 16,
      replacementPolicy: "FIFO",
      processes: [
        {
          pid: 1,
          arrival: 0,
          burst: 11,
          // Exact pattern from the spec
          pages: "10,10,10,10,11,11,11,11,10,10,10",
          workloadType: "CPU",
        },
      ],
    },
  },

  // ── Scenario 6: System Stress Test ───────────────────────────────────────
  stress_test: {
    label: "Scenario 6 — System Stress Test (Boss Level)",
    description: "MLFQ, 4 frames, 2 mutexes, 4 mixed processes. Expect simultaneous page faults, mutex blocking, I/O waits, and MLFQ demotion all at once.",
    config: {
      algorithm: "MLFQ",
      quantum: 2,
      frames: 4,
      replacementPolicy: "FIFO",
      processes: [
        // Heavy CPU hog — gets demoted, competes for M1
        { pid: 1, arrival: 0, burst: 16, pages: pages([10,11,12,13], 16), mutexOps: "1:A,1:R",       workloadType: "CPU" },
        // I/O-heavy — stays high in MLFQ, competes for M2
        { pid: 2, arrival: 0, burst: 10, pages: pages([20,21,22,23], 10), ioOps: "1,1,1",  mutexOps: "2:A,2:R", workloadType: "I/O" },
        // Mixed — competes for both mutexes
        { pid: 3, arrival: 0, burst: 12, pages: pages([10,20,30,40], 12), mutexOps: "1:A,2:A,1:R,2:R", workloadType: "Mixed" },
        // Short burst — gets starved by the others
        { pid: 4, arrival: 2, burst: 8,  pages: pages([50,51,52,53], 8),  mutexOps: "2:A,2:R",       workloadType: "CPU" },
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
        // The wasm-bindgen glue exports an async init function as the default
        // export. It must be called before any KernelHandle methods are used.
        await wasm.default();
        if (cancelled) return;
        wasmRef.current  = wasm;
        handleRef.current = buildKernel(wasm, DEFAULT_CONFIG);
        setState(JSON.parse(handleRef.current.get_state()));
        setWasmReady(true);
      } catch (err) {
        console.error("Failed to load WASM module:", err);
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

  const editProcess = useCallback((updated: ProcessConfig) => {
    setConfig(prev => {
      const next = { ...prev, processes: prev.processes.map(p => p.pid === updated.pid ? updated : p) };
      applyConfig(next);
      return next;
    });
  }, [applyConfig]);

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

  return { state, config, isRunning, isFinished, wasmReady, tick, stepBack, canStepBack, toggleAutoRun, setAlgorithm, applyConfig, addProcess, editProcess, loadPreset, ganttHistory, speedMs, setSpeedMs };
}
