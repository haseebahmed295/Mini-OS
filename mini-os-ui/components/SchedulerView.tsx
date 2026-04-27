"use client";
import { Card, CardContent, CardHeader, CardTitle, CardAction } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { LightningBoltIcon, ArrowRightIcon, LockClosedIcon, ArrowDownIcon } from "@radix-ui/react-icons";
import type { ProcessSnapshot, IoQueueSnapshot } from "@/types/kernel";

interface Props {
  running: ProcessSnapshot | null;
  readyQueue: ProcessSnapshot[];
  mlfqQueues: [ProcessSnapshot[], ProcessSnapshot[], ProcessSnapshot[]];
  ioQueue: IoQueueSnapshot[];
  blocked: ProcessSnapshot[];
  algorithm: string;
  timeQuantum: number | null;
}

const WORKLOAD_STYLE: Record<string, string> = {
  "CPU":   "bg-blue-500/15 text-blue-400 border-blue-500/30",
  "I/O":   "bg-orange-500/15 text-orange-400 border-orange-500/30",
  "Mixed": "bg-violet-500/15 text-violet-400 border-violet-500/30",
};

function WorkloadBadge({ type }: { type: string }) {
  return <span className={`text-[9px] font-semibold rounded px-1 border ${WORKLOAD_STYLE[type] ?? WORKLOAD_STYLE["CPU"]}`}>{type}</span>;
}

function ProcessChip({ p, active }: { p: ProcessSnapshot; active?: boolean }) {
  return (
    <Tooltip>
      <TooltipTrigger render={<span className="block" />}>
        <div className={`relative flex flex-col items-center justify-center rounded-lg border px-3 py-2 min-w-[68px] transition-all duration-300 ${active ? "border-primary bg-primary/10 shadow-md scale-105" : "border-border bg-muted/40"}`}>
          <span className={`font-mono font-bold text-sm ${active ? "text-primary" : "text-foreground"}`}>P{p.pid}</span>
          <span className="text-[10px] text-muted-foreground">{p.remaining_burst_time}t</span>
          <div className="mt-1"><WorkloadBadge type={p.workload_type} /></div>
          {p.held_mutexes.length > 0 && <LockClosedIcon className="absolute top-1 right-1 text-orange-400 size-2.5" />}
        </div>
      </TooltipTrigger>
      <TooltipContent>P{p.pid} · {p.workload_type} · {p.remaining_burst_time}t left · wait {p.waiting_time}t</TooltipContent>
    </Tooltip>
  );
}

function IoChip({ e }: { e: IoQueueSnapshot }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-orange-500/40 bg-orange-500/10 px-3 py-2 min-w-[68px]">
      <span className="font-mono font-bold text-sm text-orange-400">P{e.pid}</span>
      <span className="text-[10px] text-muted-foreground">{e.remaining_io_ticks}t I/O</span>
      <div className="mt-1"><WorkloadBadge type={e.workload_type} /></div>
    </div>
  );
}

function BlockedChip({ p }: { p: ProcessSnapshot }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 min-w-[68px]">
      <span className="font-mono font-bold text-sm text-destructive">P{p.pid}</span>
      <span className="text-[10px] text-muted-foreground truncate max-w-[60px] text-center">{p.state}</span>
      <div className="mt-1"><WorkloadBadge type={p.workload_type} /></div>
    </div>
  );
}

function Lane({ label, count, color, empty, children }: { label: string; count: number; color: string; empty: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="flex items-center gap-2 mb-2">
        <p className={`text-xs font-semibold uppercase tracking-wider ${color}`}>{label}</p>
        <span className="text-xs text-muted-foreground">({count})</span>
      </div>
      <div className="flex flex-wrap gap-2 min-h-[64px] rounded-lg border border-dashed border-border p-2">
        {count === 0
          ? <div className="flex items-center justify-center w-full text-muted-foreground text-sm">{empty}</div>
          : children}
      </div>
    </div>
  );
}

// ── MLFQ-specific queue level card ──────────────────────────────────────────

const MLFQ_LEVEL_META = [
  { label: "Q1 — High Priority",   policy: "RR",   quantumFn: (q: number) => q,     color: "text-blue-400",   border: "border-blue-500/30",   bg: "bg-blue-500/5"   },
  { label: "Q2 — Medium Priority", policy: "RR",   quantumFn: (q: number) => q * 2, color: "text-violet-400", border: "border-violet-500/30", bg: "bg-violet-500/5" },
  { label: "Q3 — Low Priority",    policy: "FCFS", quantumFn: () => null,            color: "text-muted-foreground", border: "border-border", bg: "bg-muted/20"     },
];

function MlfqLevelLane({
  level, processes, baseQuantum, isRunningLevel,
}: {
  level: number;
  processes: ProcessSnapshot[];
  baseQuantum: number;
  isRunningLevel: boolean;
}) {
  const meta = MLFQ_LEVEL_META[level];
  const quantum = meta.quantumFn(baseQuantum);
  const policyLabel = quantum !== null ? `${meta.policy} · Q=${quantum}` : meta.policy;

  return (
    <div className={`rounded-lg border p-3 space-y-2 transition-colors ${isRunningLevel ? meta.border + " " + meta.bg : "border-border"}`}>
      <div className="flex items-center justify-between">
        <p className={`text-xs font-semibold uppercase tracking-wider ${meta.color}`}>{meta.label}</p>
        <Badge variant="outline" className={`text-[10px] font-mono ${meta.color}`}>{policyLabel}</Badge>
      </div>
      <div className="flex flex-wrap gap-2 min-h-[56px]">
        {processes.length === 0
          ? <div className="flex items-center justify-center w-full text-muted-foreground text-xs">Empty</div>
          : processes.map((p) => <ProcessChip key={p.pid} p={p} />)}
      </div>
    </div>
  );
}

// ── Main component ───────────────────────────────────────────────────────────

export default function SchedulerView({ running, readyQueue, mlfqQueues, ioQueue, blocked, algorithm, timeQuantum }: Props) {
  const isMlfq = algorithm === "MLFQ";
  const baseQuantum = timeQuantum ?? 2;
  const runningLevel = running?.mlfq_level ?? -1;

  return (
    <Card>
      <CardHeader className="border-b">
        <CardTitle className="flex items-center gap-2"><LightningBoltIcon className="text-primary" />Scheduler</CardTitle>
        <CardAction>
          <Badge variant="outline">
            {isMlfq ? "MLFQ · 3 levels" : `${algorithm}${timeQuantum ? ` · Q=${timeQuantum}` : ""}`}
          </Badge>
        </CardAction>
      </CardHeader>
      <CardContent className="pt-4 space-y-4">

        {/* CPU — Running */}
        <div>
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">CPU — Running</p>
          <div className="min-h-[72px] flex items-center gap-3">
            {running
              ? (
                <div className="flex items-center gap-3">
                  <ProcessChip p={running} active />
                  {isMlfq && (
                    <Badge variant="outline" className={`text-[10px] ${MLFQ_LEVEL_META[runningLevel]?.color ?? ""}`}>
                      {MLFQ_LEVEL_META[runningLevel]?.label ?? `Q${runningLevel + 1}`}
                    </Badge>
                  )}
                </div>
              )
              : <div className="flex items-center justify-center rounded-lg border border-dashed border-border w-full py-3 text-muted-foreground text-sm">Idle</div>}
          </div>
        </div>

        <div className="flex items-center gap-2"><Separator className="flex-1" /><ArrowRightIcon className="text-muted-foreground shrink-0" /><Separator className="flex-1" /></div>

        {/* MLFQ: three stacked level lanes */}
        {isMlfq ? (
          <div className="space-y-2">
            {([0, 1, 2] as const).map((lvl) => (
              <div key={lvl}>
                <MlfqLevelLane
                  level={lvl}
                  processes={mlfqQueues[lvl]}
                  baseQuantum={baseQuantum}
                  isRunningLevel={runningLevel === lvl}
                />
                {lvl < 2 && (
                  <div className="flex justify-center my-1">
                    <Tooltip>
                      <TooltipTrigger render={<span />}>
                        <ArrowDownIcon className="text-muted-foreground size-3.5" />
                      </TooltipTrigger>
                      <TooltipContent>CPU hogs demoted here after quantum expires</TooltipContent>
                    </Tooltip>
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          /* Normal RR / FCFS single ready queue */
          <Lane label="Ready Queue" count={readyQueue.length} color="text-blue-400" empty="Empty — CPU is free">
            {readyQueue.map((p) => <ProcessChip key={p.pid} p={p} />)}
          </Lane>
        )}

        <Separator />

        <Lane label="I/O Wait" count={ioQueue.length} color="text-orange-400" empty="No I/O in progress">
          {ioQueue.map((e) => <IoChip key={e.pid} e={e} />)}
        </Lane>

        {blocked.length > 0 && (
          <>
            <Separator />
            <Lane label="Blocked (Mutex)" count={blocked.length} color="text-destructive" empty="">
              {blocked.map((p) => <BlockedChip key={p.pid} p={p} />)}
            </Lane>
          </>
        )}

      </CardContent>
    </Card>
  );
}
