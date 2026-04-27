"use client";
import { useState } from "react";
import { useKernel } from "@/hooks/useKernel";
import type { Algorithm, KernelConfig, PresetName, ProcessConfig } from "@/hooks/useKernel";
import ControlPanel from "@/components/ControlPanel";
import PCBTable from "@/components/PCBTable";
import SchedulerView from "@/components/SchedulerView";
import MemoryGrid from "@/components/MemoryGrid";
import LockPanel from "@/components/LockPanel";
import PerformancePanel from "@/components/PerformancePanel";
import GanttChart from "@/components/GanttChart";
import { ThemeToggle } from "@/components/ThemeToggle";
import { EditProcess } from "@/components/EditProcess";

const EMPTY_STATE = {
  clock: 0, algorithm: "RR", time_quantum: 2, replacement_policy: "FIFO",
  running: null, ready_queue: [], mlfq_queues: [[], [], []] as [never[], never[], never[]],
  io_queue: [], blocked: [], terminated: [],
  frames: Array.from({ length: 8 }, (_, i) => ({ frame_index: i, pid: null, page: null })),
  total_page_faults: 0, last_memory_event: null, mutexes: [],
};

export default function Dashboard() {
  const { state, config, isRunning, isFinished, wasmReady, tick, stepBack, canStepBack, toggleAutoRun, setAlgorithm, applyConfig, addProcess, editProcess, loadPreset, ganttHistory, speedMs, setSpeedMs } = useKernel();
  const s = state ?? EMPTY_STATE;

  // Edit dialog state — holds the ProcessConfig being edited, or null when closed
  const [editingProcess, setEditingProcess] = useState<ProcessConfig | null>(null);

  function handleEditClick(pid: number) {
    const proc = config.processes.find(p => p.pid === pid);
    if (proc) setEditingProcess(proc);
  }

  const allPids = Array.from(new Set([
    ...config.processes.map(p => p.pid),
    ...s.terminated.map(p => p.pid),
  ])).sort((a, b) => a - b);

  return (
    <main className="min-h-screen bg-background p-2 md:p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-base font-semibold tracking-tight">Mini OS Kernel</h1>
          <p className="text-xs text-muted-foreground">CS-330 · Real-time CPU &amp; memory simulation</p>
        </div>
        <ThemeToggle />
      </div>

      <ControlPanel
        clock={s.clock} config={config} isRunning={isRunning} isFinished={isFinished}
        wasmReady={wasmReady} canStepBack={canStepBack} speedMs={speedMs}
        onTick={tick} onStepBack={stepBack} onToggleAutoRun={toggleAutoRun}
        onSetSpeed={setSpeedMs}
        onAlgorithmChange={(algo: Algorithm) => setAlgorithm(algo)}
        onApplyConfig={(cfg: KernelConfig) => applyConfig(cfg)}
        onAddProcess={(p: ProcessConfig) => addProcess(p)}
        onLoadPreset={(name: PresetName) => loadPreset(name)}
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div className="flex flex-col gap-3">
          <SchedulerView
            running={s.running} readyQueue={s.ready_queue} mlfqQueues={s.mlfq_queues}
            ioQueue={s.io_queue} blocked={s.blocked} algorithm={s.algorithm}
            timeQuantum={s.time_quantum} onEditProcess={handleEditClick}
          />
          <PCBTable running={s.running} readyQueue={s.ready_queue} blocked={s.blocked} terminated={s.terminated} />
        </div>
        <div className="flex flex-col gap-3">
          <MemoryGrid frames={s.frames} totalPageFaults={s.total_page_faults} lastEvent={s.last_memory_event ?? null} replacementPolicy={s.replacement_policy} />
          <LockPanel mutexes={s.mutexes} />
          <PerformancePanel state={s as any} ganttHistory={ganttHistory} />
        </div>
      </div>

      <GanttChart history={ganttHistory} allPids={allPids} />

      {/* Edit process dialog — rendered at root so it floats above everything */}
      <EditProcess
        process={editingProcess}
        onClose={() => setEditingProcess(null)}
        onSave={(updated) => { editProcess(updated); setEditingProcess(null); }}
      />
    </main>
  );
}
