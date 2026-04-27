"use client";
import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  LightningBoltIcon, ClockIcon, CheckCircledIcon, TimerIcon,
  DotFilledIcon, LockClosedIcon, ChevronRightIcon, ChevronDownIcon,
} from "@radix-ui/react-icons";
import type { ProcessSnapshot } from "@/types/kernel";

interface Props {
  running: ProcessSnapshot | null;
  readyQueue: ProcessSnapshot[];
  blocked: ProcessSnapshot[];
  terminated: ProcessSnapshot[];
}

type StateStyle = { variant: "default" | "secondary" | "destructive" | "outline"; icon: React.ReactNode };
const STATE_MAP: Record<string, StateStyle> = {
  Running:    { variant: "default",     icon: <LightningBoltIcon /> },
  Ready:      { variant: "secondary",   icon: <ClockIcon /> },
  Terminated: { variant: "outline",     icon: <CheckCircledIcon /> },
  Waiting:    { variant: "destructive", icon: <TimerIcon /> },
  New:        { variant: "outline",     icon: <DotFilledIcon /> },
};

function StateBadge({ state }: { state: string }) {
  if (state.startsWith("Blocked")) return (
    <Badge variant="destructive" className="gap-0.5 text-[10px] py-0 px-1 h-4"><LockClosedIcon className="size-2.5" />{state}</Badge>
  );
  const s = STATE_MAP[state] ?? STATE_MAP["New"];
  return <Badge variant={s.variant} className="gap-0.5 text-[10px] py-0 px-1 h-4">{s.icon}{state}</Badge>;
}

function BurstBar({ remaining, total }: { remaining: number; total: number }) {
  const pct = total > 0 ? ((total - remaining) / total) * 100 : 100;
  return (
    <div className="flex items-center gap-1.5">
      <div className="h-1 w-16 rounded-full bg-muted overflow-hidden">
        <div className="h-full rounded-full bg-primary transition-all duration-300" style={{ width: `${pct}%` }} />
      </div>
      <span className="text-[10px] text-muted-foreground tabular-nums">{remaining}t</span>
    </div>
  );
}

function ExpandedDetails({ p }: { p: ProcessSnapshot }) {
  return (
    <TableRow className="hover:bg-transparent">
      <TableCell colSpan={6} className="pt-0 pb-2 pl-8">
        <div className="rounded border bg-muted/30 px-3 py-2 grid grid-cols-4 gap-2 text-[10px]">
          <div><p className="text-muted-foreground uppercase tracking-wider mb-0.5">Total</p><p className="font-mono font-semibold">{p.total_burst_time}t</p></div>
          <div><p className="text-muted-foreground uppercase tracking-wider mb-0.5">Remaining</p><p className="font-mono font-semibold">{p.remaining_burst_time}t</p></div>
          <div><p className="text-muted-foreground uppercase tracking-wider mb-0.5">Wait</p><p className="font-mono font-semibold">{p.waiting_time}t</p></div>
          <div><p className="text-muted-foreground uppercase tracking-wider mb-0.5">Mutexes</p><p className="font-mono font-semibold">{p.held_mutexes.length > 0 ? p.held_mutexes.map((m) => `M${m}`).join(", ") : "—"}</p></div>
        </div>
      </TableCell>
    </TableRow>
  );
}

function ProcessRow({ p }: { p: ProcessSnapshot }) {
  const [expanded, setExpanded] = useState(false);
  const isBlocked = p.state.startsWith("Blocked");

  return (
    <>
      <TableRow
        className={`cursor-pointer select-none h-8 ${p.state === "Running" ? "bg-primary/5" : isBlocked ? "bg-destructive/5" : ""}`}
        onClick={() => setExpanded((v) => !v)}
      >
        <TableCell className="font-mono font-bold py-1 text-xs">
          <div className="flex items-center gap-1">
            {expanded ? <ChevronDownIcon className="text-muted-foreground size-3" /> : <ChevronRightIcon className="text-muted-foreground size-3" />}
            P{p.pid}
          </div>
        </TableCell>
        <TableCell className="py-1"><StateBadge state={p.state} /></TableCell>
        <TableCell className="py-1"><span className="text-[10px] text-muted-foreground">{p.workload_type}</span></TableCell>
        <TableCell className="py-1"><BurstBar remaining={p.remaining_burst_time} total={p.total_burst_time} /></TableCell>
        <TableCell className="py-1 font-mono text-[10px] text-muted-foreground">{p.waiting_time}t</TableCell>
        <TableCell className="py-1">
          {p.held_mutexes.length > 0
            ? <div className="flex gap-0.5">{p.held_mutexes.map((m) => <Badge key={m} variant="outline" className="gap-0.5 text-[9px] py-0 px-1 h-4 text-orange-500 border-orange-500"><LockClosedIcon className="size-2" />M{m}</Badge>)}</div>
            : <span className="text-muted-foreground text-[10px]">—</span>}
        </TableCell>
      </TableRow>
      {expanded && <ExpandedDetails p={p} />}
    </>
  );
}

export default function PCBTable({ running, readyQueue, blocked, terminated }: Props) {
  const all = [...(running ? [running] : []), ...readyQueue, ...blocked, ...terminated];
  return (
    <Card>
      <CardHeader className="border-b py-2 px-3">
        <CardTitle className="text-sm">Process Control Board</CardTitle>
        <p className="text-[10px] text-muted-foreground">Click row to expand</p>
      </CardHeader>
      <CardContent className="p-0">
        <Table>
          <TableHeader>
            <TableRow className="h-7">
              <TableHead className="py-1 text-[10px] h-7">PID</TableHead>
              <TableHead className="py-1 text-[10px] h-7">State</TableHead>
              <TableHead className="py-1 text-[10px] h-7">Type</TableHead>
              <TableHead className="py-1 text-[10px] h-7">Burst</TableHead>
              <TableHead className="py-1 text-[10px] h-7">Wait</TableHead>
              <TableHead className="py-1 text-[10px] h-7">Locks</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {all.length === 0 ? (
              <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground py-4 text-xs">No processes</TableCell></TableRow>
            ) : all.map((p) => <ProcessRow key={p.pid} p={p} />)}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
