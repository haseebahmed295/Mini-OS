"use client";
import { useRef, useState, useLayoutEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardAction } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { LayersIcon, ExclamationTriangleIcon } from "@radix-ui/react-icons";
import type { FrameSnapshot } from "@/types/kernel";

const FRAME_COLORS = [
  "bg-blue-600   border-blue-400   text-white",
  "bg-violet-600 border-violet-400 text-white",
  "bg-orange-500 border-orange-400 text-white",
  "bg-pink-600   border-pink-400   text-white",
  "bg-teal-600   border-teal-400   text-white",
];
const BAR_BG = ["bg-blue-600","bg-violet-600","bg-orange-500","bg-pink-600","bg-teal-600"];

function frameColor(pid: number) { return FRAME_COLORS[(pid - 1) % FRAME_COLORS.length]; }
function barBg(idx: number) { return BAR_BG[idx % BAR_BG.length]; }

interface BarEntry { pid: number; count: number; colorIdx: number; }

const MIN_LABEL_PX = 36;
const MIN_SEG_PX   = 12;

function MemoryPartitionBar({ entries, free, total }: { entries: BarEntry[]; free: number; total: number }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [segWidth, setSegWidth] = useState(999);

  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => {
      const n = entries.length + (free > 0 ? 1 : 0);
      setSegWidth(n > 0 ? el.clientWidth / n : 999);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [entries.length, free]);

  const showLabels = segWidth >= MIN_LABEL_PX;
  const totalSegs  = entries.length + (free > 0 ? 1 : 0);
  const allSegs = [
    ...entries.map((e, i) => ({ label: `P${e.pid}`, count: e.count, bg: barBg(i), muted: false })),
    ...(free > 0 ? [{ label: "Free", count: free, bg: "bg-muted", muted: true }] : []),
  ];

  return (
    <div ref={containerRef} className="overflow-x-auto">
      <div className="flex gap-1" style={{ minWidth: totalSegs * MIN_SEG_PX }}>
        {allSegs.map((seg) => (
          <div key={seg.label} className="flex flex-col min-w-0" style={{ flexBasis: `${(seg.count / total) * 100}%`, flexShrink: 1, flexGrow: 0 }}>
            <div className={`h-2 rounded-full w-full ${seg.bg}`} />
            {showLabels && (
              <div className={`mt-1.5 flex flex-col items-center text-[10px] font-semibold leading-tight truncate ${seg.muted ? "text-muted-foreground" : "text-foreground"}`}>
                <span>{seg.label}</span>
                <span className="text-muted-foreground font-normal">{seg.count}f</span>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

interface Props { frames: FrameSnapshot[]; totalPageFaults: number; }

export default function MemoryGrid({ frames, totalPageFaults }: Props) {
  const occupied = frames.filter((f) => f.pid !== null).length;
  const free = frames.length - occupied;
  const pidCounts = frames.reduce<Record<number, number>>((acc, f) => {
    if (f.pid !== null) acc[f.pid] = (acc[f.pid] ?? 0) + 1;
    return acc;
  }, {});
  const pidEntries: BarEntry[] = Object.entries(pidCounts).map(([pid, count], i) => ({ pid: Number(pid), count, colorIdx: i }));

  return (
    <Card>
      <CardHeader className="border-b py-2 px-3">
        <CardTitle className="flex items-center gap-1.5 text-sm"><LayersIcon className="text-primary size-3.5" />Physical Memory</CardTitle>
        <CardAction className="flex items-center gap-1.5">
          <Badge variant="outline" className="text-xs py-0">{occupied}/{frames.length} frames</Badge>
          <Badge variant={totalPageFaults > 0 ? "destructive" : "outline"} className="gap-1 text-xs py-0">
            {totalPageFaults > 0 && <ExclamationTriangleIcon className="size-3" />}{totalPageFaults} faults
          </Badge>
        </CardAction>
      </CardHeader>
      <CardContent className="pt-2 pb-3 px-3 space-y-3">
        {pidEntries.length > 0 && <MemoryPartitionBar entries={pidEntries} free={free} total={frames.length} />}
        <div className="overflow-y-auto max-h-52">
          <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-8">
            {frames.map((frame) => (
              <Tooltip key={frame.frame_index}>
                <TooltipTrigger render={<span className="block" />}>
                  <div className={`relative flex flex-col items-center justify-center rounded border p-1 min-h-[44px] cursor-default transition-all duration-300 ${frame.pid !== null ? frameColor(frame.pid) : "border-border bg-muted/30 text-muted-foreground"}`}>
                    <span className="absolute top-0.5 left-1 text-[8px] opacity-50 font-mono">F{frame.frame_index}</span>
                    {frame.pid !== null ? (
                      <><span className="font-mono font-bold text-xs">P{frame.pid}</span><span className="text-[9px] opacity-75">pg {frame.page}</span></>
                    ) : <span className="text-[10px]">—</span>}
                  </div>
                </TooltipTrigger>
                <TooltipContent>Frame {frame.frame_index}: {frame.pid !== null ? `P${frame.pid} · page ${frame.page}` : "empty"}</TooltipContent>
              </Tooltip>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
