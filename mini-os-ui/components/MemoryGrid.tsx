"use client";
import { useRef, useLayoutEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardAction } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { LayersIcon, ExclamationTriangleIcon, CheckCircledIcon } from "@radix-ui/react-icons";
import type { FrameSnapshot, MemoryEvent } from "@/types/kernel";

// ── Colours ─────────────────────────────────────────────────────────────────

const FRAME_COLORS = [
  "bg-blue-600   border-blue-500   text-white",
  "bg-violet-600 border-violet-500 text-white",
  "bg-orange-500 border-orange-400 text-white",
  "bg-pink-600   border-pink-500   text-white",
  "bg-teal-600   border-teal-500   text-white",
  "bg-green-600  border-green-500  text-white",
];
const BAR_COLORS = [
  "bg-blue-600", "bg-violet-600", "bg-orange-500",
  "bg-pink-600", "bg-teal-600",   "bg-green-600",
];

function frameColor(pid: number) { return FRAME_COLORS[(pid - 1) % FRAME_COLORS.length]; }
function barColor(idx: number)   { return BAR_COLORS[idx % BAR_COLORS.length]; }

// ── Partition bar ────────────────────────────────────────────────────────────

interface BarEntry { pid: number; count: number; }

function PartitionBar({ entries, free, total }: { entries: BarEntry[]; free: number; total: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [wide, setWide] = useState(true);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const check = () => setWide(el.clientWidth / (entries.length + (free > 0 ? 1 : 0)) >= 32);
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [entries.length, free]);

  const segs = [
    ...entries.map((e, i) => ({ label: `P${e.pid}`, pct: (e.count / total) * 100, bg: barColor(i), muted: false })),
    ...(free > 0 ? [{ label: "Free", pct: (free / total) * 100, bg: "bg-muted/60", muted: true }] : []),
  ];

  return (
    <div ref={ref} className="flex gap-0.5 h-4 rounded overflow-hidden">
      {segs.map(s => (
        <Tooltip key={s.label}>
          <TooltipTrigger render={<span className="block h-full" style={{ width: `${s.pct}%` }} />}>
            <div className={`h-full w-full flex items-center justify-center ${s.bg}`}>
              {wide && <span className={`text-[9px] font-bold truncate px-0.5 ${s.muted ? "text-muted-foreground" : "text-white"}`}>{s.label}</span>}
            </div>
          </TooltipTrigger>
          <TooltipContent className="text-[10px]">{s.label} · {s.pct.toFixed(0)}% ({s.muted ? free : entries.find(e=>`P${e.pid}`===s.label)?.count ?? 0} frames)</TooltipContent>
        </Tooltip>
      ))}
    </div>
  );
}

// ── Last event banner ────────────────────────────────────────────────────────

function EventBanner({ event }: { event: MemoryEvent }) {
  const isHit = event.kind === "Hit";
  return (
    <div className={`flex items-center gap-2 rounded border px-2 py-1 text-[10px] ${isHit ? "border-green-500/40 bg-green-500/10 text-green-600" : "border-red-500/40 bg-red-500/10 text-red-500"}`}>
      {isHit
        ? <CheckCircledIcon className="size-3 shrink-0" />
        : <ExclamationTriangleIcon className="size-3 shrink-0" />}
      <span className="font-semibold">{isHit ? "Hit" : "Fault"}</span>
      <span className="text-muted-foreground">·</span>
      <span>addr <span className="font-mono">{event.logical_address}</span></span>
      <span className="text-muted-foreground">→</span>
      <span>pg <span className="font-mono">{event.page_number}</span> + off <span className="font-mono">{event.offset}</span></span>
      <span className="text-muted-foreground">→</span>
      <span>frame <span className="font-mono">{event.frame_index}</span></span>
      {!isHit && event.evicted_pid != null && (
        <>
          <span className="text-muted-foreground">·</span>
          <span className="font-semibold text-red-500">evicted P{event.evicted_pid} pg{event.evicted_page}</span>
        </>
      )}
    </div>
  );
}

// ── Main component ───────────────────────────────────────────────────────────

interface Props {
  frames: FrameSnapshot[];
  totalPageFaults: number;
  lastEvent: MemoryEvent | null;
  replacementPolicy: string;
}

export default function MemoryGrid({ frames, totalPageFaults, lastEvent, replacementPolicy }: Props) {
  const occupied = frames.filter(f => f.pid !== null).length;
  const free = frames.length - occupied;

  const pidCounts = frames.reduce<Record<number, number>>((acc, f) => {
    if (f.pid !== null) acc[f.pid] = (acc[f.pid] ?? 0) + 1;
    return acc;
  }, {});
  const entries: BarEntry[] = Object.entries(pidCounts).map(([pid, count]) => ({ pid: Number(pid), count }));

  return (
    <Card>
      <CardHeader className="border-b py-2 px-3">
        <CardTitle className="flex items-center gap-1.5 text-sm">
          <LayersIcon className="text-primary size-3.5" />Physical Memory
        </CardTitle>
        <CardAction className="flex items-center gap-1.5">
          <Badge variant="outline" className="text-[10px] py-0 font-mono">{replacementPolicy}</Badge>
          <Badge variant="outline" className="text-xs py-0">{occupied}/{frames.length} frames</Badge>
          <Badge
            variant={totalPageFaults > 0 ? "destructive" : "outline"}
            className="gap-1 text-xs py-0"
          >
            {totalPageFaults > 0 && <ExclamationTriangleIcon className="size-3" />}
            {totalPageFaults} fault{totalPageFaults !== 1 ? "s" : ""}
          </Badge>
        </CardAction>
      </CardHeader>

      <CardContent className="pt-2 pb-3 px-3 space-y-2">

        {/* Partition bar — always shown */}
        <PartitionBar entries={entries} free={free} total={frames.length} />

        {/* Last memory event */}
        {lastEvent && <EventBanner event={lastEvent} />}

        {/* Frame grid — always shown */}
        <div className="overflow-y-auto max-h-48">
          <div className="grid grid-cols-4 gap-1 sm:grid-cols-8">
            {frames.map((frame) => (
              <Tooltip key={frame.frame_index}>
                <TooltipTrigger render={<span className="block" />}>
                  <div className={`relative flex flex-col items-center justify-center rounded border p-1 min-h-[40px] cursor-default transition-all duration-200 ${frame.pid !== null ? frameColor(frame.pid) : "border-border bg-muted/20 text-muted-foreground"}`}>
                    <span className="absolute top-0.5 left-1 text-[8px] opacity-40 font-mono leading-none">F{frame.frame_index}</span>
                    {frame.pid !== null ? (
                      <>
                        <span className="font-mono font-bold text-xs leading-tight">P{frame.pid}</span>
                        <span className="text-[9px] opacity-80 leading-tight">pg{frame.page}</span>
                      </>
                    ) : (
                      <span className="text-[10px] opacity-40">—</span>
                    )}
                  </div>
                </TooltipTrigger>
                <TooltipContent className="text-[10px]">
                  Frame {frame.frame_index}:{" "}
                  {frame.pid !== null
                    ? `P${frame.pid} · page ${frame.page} · addr ${(frame.page ?? 0) * 100}–${(frame.page ?? 0) * 100 + 99}`
                    : "empty"}
                </TooltipContent>
              </Tooltip>
            ))}
          </div>
        </div>

      </CardContent>
    </Card>
  );
}
