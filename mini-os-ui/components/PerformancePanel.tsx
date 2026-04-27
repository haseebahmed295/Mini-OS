"use client";
import { useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { BarChartIcon, InfoCircledIcon, ExclamationTriangleIcon } from "@radix-ui/react-icons";
import type { ProcessSnapshot, KernelState } from "@/types/kernel";
import type { GanttEntry } from "@/hooks/useKernel";

interface Props {
  state: KernelState;
  ganttHistory: GanttEntry[];
}

interface Metric {
  label: string;
  value: string;
  sub?: string;
  color: string;
  tip: string;
}

function MetricCard({ m }: { m: Metric }) {
  return (
    <div className="flex flex-col gap-0.5 rounded border bg-muted/20 px-3 py-2 min-w-0">
      <div className="flex items-center gap-1">
        <span className="text-[10px] text-muted-foreground uppercase tracking-wider truncate">{m.label}</span>
        <Tooltip>
          <TooltipTrigger render={<span className="block" />}>
            <InfoCircledIcon className="size-3 text-muted-foreground/60 shrink-0" />
          </TooltipTrigger>
          <TooltipContent className="max-w-48 text-[10px]">{m.tip}</TooltipContent>
        </Tooltip>
      </div>
      <span className={`font-mono font-bold text-base leading-tight ${m.color}`}>{m.value}</span>
      {m.sub && <span className="text-[10px] text-muted-foreground">{m.sub}</span>}
    </div>
  );
}

function avg(nums: number[]): number {
  return nums.length === 0 ? 0 : nums.reduce((a, b) => a + b, 0) / nums.length;
}

export default function PerformancePanel({ state, ganttHistory }: Props) {
  const { metrics, isThrashing, recentFaultRate } = useMemo(() => {
    const clock = state.clock;
    const terminated = state.terminated;
    const allProcesses: ProcessSnapshot[] = [
      ...(state.running ? [state.running] : []),
      ...state.ready_queue,
      ...state.blocked,
      ...state.io_queue.map(e => ({
        pid: e.pid, state: e.state, total_burst_time: 0,
        remaining_burst_time: 0, waiting_time: 0,
        held_mutexes: [], workload_type: e.workload_type, mlfq_level: e.mlfq_level,
      })),
      ...terminated,
    ];

    // CPU Utilization — ticks where a process was running (not fault, not idle)
    const runningTicks = ganttHistory.filter(e => e.state === "running").length;
    const faultTicks   = ganttHistory.filter(e => e.state === "fault").length;
    const totalTicks   = ganttHistory.length;
    const cpuUtil      = totalTicks > 0 ? (runningTicks / totalTicks) * 100 : 0;

    // Avg Waiting Time — all processes we know about
    const waitTimes = allProcesses.map(p => p.waiting_time);
    const avgWait   = avg(waitTimes);

    // Avg Turnaround Time — terminated only: burst_time + waiting_time (arrival=0 assumed)
    const avgTurnaround = avg(terminated.map(p => p.total_burst_time + p.waiting_time));

    // Avg Response Time — first tick each PID appeared in ganttHistory as "running"
    const firstSeen: Record<number, number> = {};
    for (const e of ganttHistory) {
      if (e.state === "running" && e.pid !== null && !(e.pid in firstSeen)) {
        firstSeen[e.pid] = e.tick;
      }
    }
    const responseTimes = Object.values(firstSeen);
    const avgResponse   = avg(responseTimes);

    // Throughput — completed processes per 10 ticks (scaled for readability)
    const throughput = clock > 0 ? (terminated.length / clock) * 10 : 0;

    // Page fault rate — faults per total memory ticks
    const memTicks    = ganttHistory.filter(e => e.state === "running" || e.state === "fault").length;
    const faultRate   = memTicks > 0 ? (faultTicks / memTicks) * 100 : 0;

    // Thrashing detection — fault rate over last 10 ticks ≥ 80%
    const window10 = ganttHistory.slice(-10);
    const windowFaults  = window10.filter(e => e.state === "fault").length;
    const windowMemTicks = window10.filter(e => e.state === "running" || e.state === "fault").length;
    const recentFaultRate = windowMemTicks > 0 ? (windowFaults / windowMemTicks) * 100 : 0;
    const isThrashing = window10.length >= 10 && recentFaultRate >= 80;

    return {
      metrics: [
      {
        label: "CPU Utilization",
        value: `${cpuUtil.toFixed(1)}%`,
        sub: `${runningTicks}/${totalTicks} ticks`,
        color: cpuUtil >= 70 ? "text-green-500" : cpuUtil >= 40 ? "text-yellow-500" : "text-red-500",
        tip: "Percentage of ticks where a process was actively executing on the CPU.",
      },
      {
        label: "Avg Wait Time",
        value: `${avgWait.toFixed(1)}t`,
        sub: `${allProcesses.length} processes`,
        color: avgWait <= 3 ? "text-green-500" : avgWait <= 8 ? "text-yellow-500" : "text-red-500",
        tip: "Average number of ticks each process spent in the ready queue waiting for the CPU.",
      },
      {
        label: "Avg Turnaround",
        value: terminated.length > 0 ? `${avgTurnaround.toFixed(1)}t` : "—",
        sub: `${terminated.length} completed`,
        color: "text-blue-400",
        tip: "Average time from process arrival to completion (burst time + waiting time).",
      },
      {
        label: "Avg Response",
        value: responseTimes.length > 0 ? `${avgResponse.toFixed(1)}t` : "—",
        sub: "first CPU access",
        color: avgResponse <= 2 ? "text-green-500" : avgResponse <= 6 ? "text-yellow-500" : "text-red-500",
        tip: "Average tick at which each process first received the CPU.",
      },
      {
        label: "Throughput",
        value: `${throughput.toFixed(2)}`,
        sub: "proc / 10 ticks",
        color: "text-violet-400",
        tip: "Number of processes completed per 10 clock ticks.",
      },
      {
        label: "Page Fault Rate",
        value: `${faultRate.toFixed(1)}%`,
        sub: `${faultTicks} faults`,
        color: faultRate <= 10 ? "text-green-500" : faultRate <= 30 ? "text-yellow-500" : "text-red-500",
        tip: "Percentage of memory accesses that resulted in a page fault (page not in RAM).",
      },
      ],
      isThrashing,
      recentFaultRate,
    };
  }, [state, ganttHistory]);

  return (
    <Card>
      <CardHeader className="border-b py-2 px-3">
        <CardTitle className="flex items-center gap-1.5 text-sm">
          <BarChartIcon className="text-primary size-3.5" />Performance Metrics
        </CardTitle>
        <div className="ml-auto flex items-center gap-2">
          {isThrashing && (
            <div className="flex items-center gap-1 rounded border border-red-500/60 bg-red-500/10 px-2 py-0.5 animate-pulse">
              <ExclamationTriangleIcon className="text-red-500 size-3" />
              <span className="text-[10px] font-semibold text-red-500">Thrashing! {recentFaultRate.toFixed(0)}% faults/10t</span>
            </div>
          )}
          <span className="text-[10px] text-muted-foreground">t={state.clock}</span>
        </div>
      </CardHeader>
      <CardContent className="pt-2 pb-3 px-3">
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {metrics.map((m) => <MetricCard key={m.label} m={m} />)}
        </div>
      </CardContent>
    </Card>
  );
}
