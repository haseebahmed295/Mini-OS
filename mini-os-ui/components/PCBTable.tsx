"use client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { LightningBoltIcon, ClockIcon, CheckCircledIcon, TimerIcon, DotFilledIcon, LockClosedIcon } from "@radix-ui/react-icons";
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
  if (state.startsWith("Blocked")) return <Badge variant="destructive" className="gap-1"><LockClosedIcon />{state}</Badge>;
  const s = STATE_MAP[state] ?? STATE_MAP["New"];
  return <Badge variant={s.variant} className="gap-1">{s.icon}{state}</Badge>;
}

function BurstBar({ remaining, total }: { remaining: number; total: number }) {
  const pct = total > 0 ? ((total - remaining) / total) * 100 : 100;
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-24 rounded-full bg-muted overflow-hidden">
        <div className="h-full rounded-full bg-primary transition-all duration-300" style={{ width: `${pct}%` }} />
      </div>
      <span className="text-xs text-muted-foreground tabular-nums">{remaining}t</span>
    </div>
  );
}

export default function PCBTable({ running, readyQueue, blocked, terminated }: Props) {
  const all = [...(running ? [running] : []), ...readyQueue, ...blocked, ...terminated];
  return (
    <Card>
      <CardHeader className="border-b"><CardTitle>Process Control Board</CardTitle></CardHeader>
      <CardContent className="p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>PID</TableHead>
              <TableHead>State</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Burst</TableHead>
              <TableHead>Wait</TableHead>
              <TableHead>Locks</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {all.length === 0 ? (
              <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground py-8">No processes</TableCell></TableRow>
            ) : all.map((p) => {
              const isBlocked = p.state.startsWith("Blocked");
              return (
                <TableRow key={p.pid} className={p.state === "Running" ? "bg-primary/5" : isBlocked ? "bg-destructive/5" : ""}>
                  <TableCell className="font-mono font-bold">P{p.pid}</TableCell>
                  <TableCell><StateBadge state={p.state} /></TableCell>
                  <TableCell><span className="text-xs text-muted-foreground">{p.workload_type}</span></TableCell>
                  <TableCell><BurstBar remaining={p.remaining_burst_time} total={p.total_burst_time} /></TableCell>
                  <TableCell className="font-mono text-muted-foreground">{p.waiting_time}t</TableCell>
                  <TableCell>
                    {p.held_mutexes.length > 0
                      ? <div className="flex gap-1">{p.held_mutexes.map((m) => <Badge key={m} variant="outline" className="gap-1 text-xs text-orange-500 border-orange-500"><LockClosedIcon />M{m}</Badge>)}</div>
                      : <span className="text-muted-foreground text-xs">—</span>}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
