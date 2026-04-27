"use client";
import { useKernel } from "@/hooks/useKernel";
import type { Algorithm, KernelConfig, PresetName, ProcessConfig } from "@/hooks/useKernel";
import ControlPanel from "@/components/ControlPanel";
import PCBTable from "@/components/PCBTable";
import SchedulerView from "@/components/SchedulerView";
import MemoryGrid from "@/components/MemoryGrid";
import LockPanel from "@/components/LockPanel";
import { ThemeToggle } from "@/components/ThemeToggle";

const EMPTY_STATE = {
  clock: 0, algorithm: "RR", time_quantum: 2,
  running: null, ready_queue: [], mlfq_queues: [[], [], []] as [never[], never[], never[]],
  io_queue: [], blocked: [], terminated: [],
  frames: Array.from({ length: 8 }, (_, i) => ({ frame_index: i, pid: null, page: null })),
  total_page_faults: 0, mutexes: [],
};

export default function Dashboard() {
  const { state, config, isRunning, isFinished, wasmReady, tick, toggleAutoRun, setAlgorithm, applyConfig, addProcess, loadPreset } = useKernel();
  const s = state ?? EMPTY_STATE;

  return (
    <main className="min-h-screen bg-background p-4 md:p-6 space-y-6">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Mini OS Kernel</h1>
          <p className="text-sm text-muted-foreground">CS-330 · Real-time CPU &amp; memory simulation</p>
        </div>
        <ThemeToggle />
      </div>

      <ControlPanel
        clock={s.clock} config={config} isRunning={isRunning} isFinished={isFinished} wasmReady={wasmReady}
        onTick={tick} onToggleAutoRun={toggleAutoRun}
        onAlgorithmChange={(algo: Algorithm) => setAlgorithm(algo)}
        onApplyConfig={(cfg: KernelConfig) => applyConfig(cfg)}
        onAddProcess={(p: ProcessConfig) => addProcess(p)}
        onLoadPreset={(name: PresetName) => loadPreset(name)}
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="flex flex-col gap-6">
          <SchedulerView running={s.running} readyQueue={s.ready_queue} mlfqQueues={s.mlfq_queues} ioQueue={s.io_queue} blocked={s.blocked} algorithm={s.algorithm} timeQuantum={s.time_quantum} />
          <PCBTable running={s.running} readyQueue={s.ready_queue} blocked={s.blocked} terminated={s.terminated} />
        </div>
        <div className="flex flex-col gap-6">
          <MemoryGrid frames={s.frames} totalPageFaults={s.total_page_faults} />
          <LockPanel mutexes={s.mutexes} />
        </div>
      </div>
    </main>
  );
}
