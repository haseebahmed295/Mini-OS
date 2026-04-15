"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { KernelState } from "@/types/kernel";

export type Algorithm = "FCFS" | "RR";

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
  processes: ProcessConfig[];
}

export const DEFAULT_CONFIG: KernelConfig = {
  algorithm: "RR",
  quantum: 2,
  frames: 8,
  processes: [
    { pid: 1, arrival: 0, burst: 5, pages: "10,11,12,10,13", workloadType: "CPU" },
    { pid: 2, arrival: 0, burst: 4, pages: "20,21,22,20",    ioOps: "2,3",  workloadType: "I/O" },
    { pid: 3, arrival: 0, burst: 5, pages: "30,31,30,32,33", ioOps: "2",    workloadType: "Mixed" },
  ],
};

export function useKernel() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const handleRef = useRef<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const wasmRef  = useRef<any>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const [config,     setConfig]     = useState<KernelConfig>(DEFAULT_CONFIG);
  const [state,      setState]      = useState<KernelState | null>(null);
  const [isRunning,  setIsRunning]  = useState(false);
  const [isFinished, setIsFinished] = useState(false);
  const [wasmReady,  setWasmReady]  = useState(false);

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
    setIsFinished(false);
  }, []);

  const tick = useCallback(() => {
    if (!handleRef.current) return;
    handleRef.current.tick();
    setState(JSON.parse(handleRef.current.get_state()));
    if (handleRef.current.is_finished()) {
      setIsFinished(true);
      setIsRunning(false);
      if (timerRef.current) clearInterval(timerRef.current);
    }
  }, []);

  const toggleAutoRun = useCallback(() => {
    if (isRunning) {
      if (timerRef.current) clearInterval(timerRef.current);
      setIsRunning(false);
    } else {
      setIsRunning(true);
      timerRef.current = setInterval(tick, 600);
    }
  }, [isRunning, tick]);

  useEffect(() => () => { if (timerRef.current) clearInterval(timerRef.current); }, []);

  return { state, config, isRunning, isFinished, wasmReady, tick, toggleAutoRun, setAlgorithm, applyConfig, addProcess };
}
