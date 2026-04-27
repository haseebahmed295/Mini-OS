"use client";
import { Card, CardContent, CardHeader, CardTitle, CardAction } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { LightningBoltIcon, ArrowRightIcon, LockClosedIcon, ArrowDownIcon, Pencil1Icon } from "@radix-ui/react-icons";
import type { ProcessSnapshot, IoQueueSnapshot } from "@/types/kernel";

interface Props {
  running: ProcessSnapshot | null;
  readyQueue: ProcessSnapshot[];
  mlfqQueues: [ProcessSnapshot[], ProcessSnapshot[], ProcessSnapshot[]];
  ioQueue: IoQueueSnapshot[];
  blocked: ProcessSnapshot[];
  algorithm: string;
  timeQuantum: number | null;
  onEditProcess?: (pid: number) => void;
}

const WORKLOAD_STYLE: Record<string, string> = {
  "CPU":   "bg-blue-500/15 text-blue-400 border-blue-500/30",
  "I/O":   "bg-orange-500/15 text-orange-400 border-orange-500/30",
  "Mixed": "bg-violet-500/15 text-violet-400 border-violet-500/30",
};

function WorkloadBadge({ type }: { type: string }) {
  return <span className={`text-[8px] font-semibold rounded px-0.5 border ${WORKLOAD_STYLE[type] ?? WORKLOAD_STYLE["CPU"]}`}>{type}</span>;
}

function ProcessChip({ p, active, onEdit }: { p: ProcessSnapshot; active?: boolean; onEdit?: (pid: number) => void }) {
  return (
    <Tooltip>
      <TooltipTrigger render={<span className="block" />}>
        <div
          onClick={() => onEdit?.(p.pid)}
          className={`relative flex flex-col items-center justify-center rounded border px-2 py-1 min-w-[48px] transition-all duration-300
            ${active ? "border-primary bg-primary/10 shadow-sm scale-105" : "border-border bg-muted/40"}
            ${onEdit ? "cursor-pointer hover:border-primary/60 hover:bg-primary/5" : ""}`}
        >
          <span className={`font-mono font-bold text-xs ${active ? "text-primary" : "text-foreground"}`}>P{p.pid}</span>
          <span className="text-[9px] text-muted-foreground leading-tight">{p.remaining_burst_time}t</span>
          <div className="mt-0.5"><WorkloadBadge type={p.workload_type} /></div>
          {p.held_mutexes.length > 0 && <LockClosedIcon className="absolute top-0.5 right-0.5 text-orange-400 size-2" />}
          {onEdit && <Pencil1Icon className="absolute bottom-0.5 right-0.5 text-muted-foreground/40 size-2" />}
        </div>
      </TooltipTrigger>
      <TooltipContent>P{p.pid} · {p.workload_type} · {p.remaining_burst_time}t left · wait {p.waiting_time}t{onEdit ? " · click to edit" : ""}</TooltipContent>
    </Tooltip>
  );
}

function IoChip({ e }: { e: IoQueueSnapshot }) {
  return (
    <div className="flex flex-col items-center justify-center rounded border border-orange-500/40 bg-orange-500/10 px-2 py-1 min-w-[48px]">
      <span className="font-mono font-bold text-xs text-orange-400">P{e.pid}</span>
      <span className="text-[9px] text-muted-foreground leading-tight">{e.remaining_io_ticks}t I/O</span>
      <div className="mt-0.5"><WorkloadBadge type={e.workload_type} /></div>
    </div>
  );
}

function BlockedChip({ p }: { p: ProcessSnapshot }) {
  return (
    <div className="flex flex-col items-center justify-center rounded border border-destructive/40 bg-destructive/10 px-2 py-1 min-w-[48px]">
      <span className="font-mono font-bold text-xs text-destructive">P{p.pid}</span>
      <span className="text-[9px] text-muted-foreground truncate max-w-[44px] text-center leading-tight">{p.state}</span>
      <div className="mt-0.5"><WorkloadBadge type={p.workload_type} /></div>
    </div>
  );
}

function Lane({ label, count, color, empty, children }: { label: string; count: number; color: string; empty: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="flex items-center gap-1.5 mb-1">
        <p className={`text-[10px] font-semibold uppercase tracking-wider ${color}`}>{label}</p>
        <span className="text-[10px] text-muted-foreground">({count})</span>
      </div>
      <div className="flex flex-wrap gap-1.5 min-h-[44px] rounded border border-dashed border-border p-1.5">
        {count === 0
          ? <div className="flex items-center justify-center w-full text-muted-foreground text-xs">{empty}</div>
          : children}
      </div>
    </div>
  );
}

const MLFQ_LEVEL_META = [
  { label: "Q1 — High",   policy: "RR",   quantumFn: (q: number) => q,     color: "text-blue-400",         border: "border-blue-500/30",   bg: "bg-blue-500/5"   },
  { label: "Q2 — Medium", policy: "RR",   quantumFn: (q: number) => q * 2, color: "text-violet-400",       border: "border-violet-500/30", bg: "bg-violet-500/5" },
  { label: "Q3 — Low",    policy: "FCFS", quantumFn: () => null,            color: "text-muted-foreground", border: "border-border",        bg: "bg-muted/20"     },
];

function MlfqLevelLane({ level, processes, baseQuantum, isRunningLevel, onEdit }: {
  level: number; processes: ProcessSnapshot[]; baseQuantum: number; isRunningLevel: boolean;
  onEdit?: (pid: number) => void;
}) {
  const meta = MLFQ_LEVEL_META[level];
  const quantum = meta.quantumFn(baseQuantum);
  const policyLabel = quantum !== null ? `${meta.policy} Q=${quantum}` : meta.policy;

  return (
    <div className={`rounded border p-2 space-y-1.5 transition-colors ${isRunningLevel ? meta.border + " " + meta.bg : "border-border"}`}>
      <div className="flex items-center justify-between">
        <p className={`text-[10px] font-semibold uppercase tracking-wider ${meta.color}`}>{meta.label}</p>
        <Badge variant="outline" className={`text-[9px] font-mono py-0 px-1 h-4 ${meta.color}`}>{policyLabel}</Badge>
      </div>
      <div className="flex flex-wrap gap-1.5 min-h-[40px]">
        {processes.length === 0
          ? <div className="flex items-center justify-center w-full text-muted-foreground text-[10px]">Empty</div>
          : processes.map((p) => <ProcessChip key={p.pid} p={p} onEdit={onEdit} />)}
      </div>
    </div>
  );
}

export default function SchedulerView({ running, readyQueue, mlfqQueues, ioQueue, blocked, algorithm, timeQuantum, onEditProcess }: Props) {
  const isMlfq = algorithm === "MLFQ";
  const baseQuantum = timeQuantum ?? 2;
  const runningLevel = running?.mlfq_level ?? -1;

  return (
    <Card>
      <CardHeader className="border-b py-2 px-3">
        <CardTitle className="flex items-center gap-1.5 text-sm"><LightningBoltIcon className="text-primary size-3.5" />Scheduler</CardTitle>
        <CardAction>
          <Badge variant="outline" className="text-xs py-0">
            {isMlfq ? "MLFQ · 3 levels" : `${algorithm}${timeQuantum ? ` · Q=${timeQuantum}` : ""}`}
          </Badge>
        </CardAction>
      </CardHeader>
      <CardContent className="pt-2 pb-3 px-3 space-y-2">

        {/* CPU — Running */}
        <div>
          <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-1">CPU — Running</p>
          <div className="min-h-[48px] flex items-center gap-2">
            {running
              ? (
                <div className="flex items-center gap-2">
                  <ProcessChip p={running} active onEdit={onEditProcess} />
                  {isMlfq && (
                    <Badge variant="outline" className={`text-[9px] py-0 px-1 h-4 ${MLFQ_LEVEL_META[runningLevel]?.color ?? ""}`}>
                      {MLFQ_LEVEL_META[runningLevel]?.label ?? `Q${runningLevel + 1}`}
                    </Badge>
                  )}
                </div>
              )
              : <div className="flex items-center justify-center rounded border border-dashed border-border w-full py-2 text-muted-foreground text-xs">Idle</div>}
          </div>
        </div>

        <div className="flex items-center gap-1"><Separator className="flex-1" /><ArrowRightIcon className="text-muted-foreground shrink-0 size-3" /><Separator className="flex-1" /></div>

        {isMlfq ? (
          <div className="space-y-1">
            {([0, 1, 2] as const).map((lvl) => (
              <div key={lvl}>
                <MlfqLevelLane level={lvl} processes={mlfqQueues[lvl]} baseQuantum={baseQuantum} isRunningLevel={runningLevel === lvl} onEdit={onEditProcess} />
                {lvl < 2 && (
                  <div className="flex justify-center my-0.5">
                    <Tooltip>
                      <TooltipTrigger render={<span />}>
                        <ArrowDownIcon className="text-muted-foreground size-3" />
                      </TooltipTrigger>
                      <TooltipContent>CPU hogs demoted here after quantum expires</TooltipContent>
                    </Tooltip>
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          <Lane label="Ready Queue" count={readyQueue.length} color="text-blue-400" empty="Empty">
            {readyQueue.map((p) => <ProcessChip key={p.pid} p={p} onEdit={onEditProcess} />)}
          </Lane>
        )}

        <Separator />

        <Lane label="I/O Wait" count={ioQueue.length} color="text-orange-400" empty="No I/O">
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
