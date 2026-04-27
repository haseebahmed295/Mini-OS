"use client";
import { useRef, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ActivityLogIcon } from "@radix-ui/react-icons";
import type { GanttEntry } from "@/hooks/useKernel";

interface Props {
  history: GanttEntry[];
  allPids: number[];
}

const PID_COLORS: Record<number, { bg: string; border: string; text: string }> = {
  1: { bg: "bg-blue-600",   border: "border-blue-500",   text: "text-white" },
  2: { bg: "bg-violet-600", border: "border-violet-500", text: "text-white" },
  3: { bg: "bg-orange-500", border: "border-orange-400", text: "text-white" },
  4: { bg: "bg-pink-600",   border: "border-pink-500",   text: "text-white" },
  5: { bg: "bg-teal-600",   border: "border-teal-500",   text: "text-white" },
  6: { bg: "bg-green-600",  border: "border-green-500",  text: "text-white" },
};
function pidColor(pid: number) {
  return PID_COLORS[pid] ?? { bg: "bg-slate-500", border: "border-slate-400", text: "text-white" };
}

// MLFQ level dims the cell so Q2/Q3 are visually distinct from Q1
const MLFQ_OPACITY: Record<number, string> = { 0: "", 1: "opacity-70", 2: "opacity-45" };

export default function GanttChart({ history, allPids }: Props) {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [history.length]);

  return (
    <Card>
      <CardHeader className="border-b py-2 px-3">
        <CardTitle className="flex items-center gap-1.5 text-sm">
          <ActivityLogIcon className="text-primary size-3.5" />CPU Gantt Chart
        </CardTitle>
        {/* Legend */}
        <div className="flex items-center gap-3 ml-auto flex-wrap">
          {allPids.map((pid) => {
            const c = pidColor(pid);
            return (
              <div key={pid} className="flex items-center gap-1">
                <div className={`w-3 h-3 rounded-sm border ${c.bg} ${c.border}`} />
                <span className="text-[10px] text-muted-foreground">P{pid}</span>
              </div>
            );
          })}
          <div className="flex items-center gap-1">
            <div className="w-3 h-3 rounded-sm border border-red-400 bg-red-500/80" />
            <span className="text-[10px] text-muted-foreground">Page Fault</span>
          </div>
          <div className="flex items-center gap-1">
            <div className="w-3 h-3 rounded-sm border border-border bg-muted/40" />
            <span className="text-[10px] text-muted-foreground">Idle</span>
          </div>
        </div>
      </CardHeader>
      <CardContent className="pt-3 pb-3 px-3">
        {history.length === 0 ? (
          <p className="text-center text-xs text-muted-foreground py-3">
            Step or run the simulation to see the execution timeline.
          </p>
        ) : (
          <div ref={scrollRef} className="overflow-x-auto">
            <div style={{ minWidth: Math.max(history.length * 28, 300) }}>

              {/* Single CPU row */}
              <div className="flex gap-0.5">
                {history.map((entry, i) => {
                  const isRunning = entry.state === "running" && entry.pid !== null;
                  const isFault   = entry.state === "fault";
                  const c = isRunning ? pidColor(entry.pid!) : null;
                  const opacity = isRunning && entry.mlfq_level !== undefined
                    ? (MLFQ_OPACITY[entry.mlfq_level] ?? "")
                    : "";
                  const label = isRunning
                    ? `t${entry.tick}: P${entry.pid}${entry.mlfq_level !== undefined ? ` (Q${entry.mlfq_level + 1})` : ""}`
                    : isFault
                      ? `t${entry.tick}: P${entry.pid} — page fault stall`
                      : `t${entry.tick}: idle`;

                  return (
                    <Tooltip key={i}>
                      <TooltipTrigger render={<span className="block" />}>
                        <div className={`h-9 w-6 rounded border flex items-center justify-center transition-colors ${
                          isRunning
                            ? `${c!.bg} ${c!.border} ${opacity}`
                            : isFault
                              ? "bg-red-500/80 border-red-400"
                              : "bg-muted/30 border-border/50"
                        }`}>
                          <span className={`text-[10px] font-bold font-mono leading-none ${
                            isRunning ? c!.text : isFault ? "text-white" : "text-muted-foreground"
                          }`}>
                            {isRunning ? `P${entry.pid}` : isFault ? "PF" : "—"}
                          </span>
                        </div>
                      </TooltipTrigger>
                      <TooltipContent side="top" className="text-[10px]">{label}</TooltipContent>
                    </Tooltip>
                  );
                })}
              </div>

              {/* Tick ruler */}
              <div className="flex gap-0.5 mt-1">
                {history.map((_, t) => (
                  <div key={t} className="w-6 shrink-0 text-center">
                    {t % 5 === 0 && (
                      <span className="text-[9px] text-muted-foreground font-mono">{t}</span>
                    )}
                  </div>
                ))}
              </div>

            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
