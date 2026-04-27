"use client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { LockClosedIcon, LockOpen1Icon } from "@radix-ui/react-icons";
import type { MutexSnapshot } from "@/types/kernel";

export default function LockPanel({ mutexes }: { mutexes: MutexSnapshot[] }) {
  if (mutexes.length === 0) {
    return (
      <Card>
        <CardHeader className="border-b py-2 px-3">
          <CardTitle className="flex items-center gap-1.5 text-sm"><LockClosedIcon className="text-primary size-3.5" />System Locks</CardTitle>
        </CardHeader>
        <CardContent className="py-4 text-center text-xs text-muted-foreground px-3">
          No mutexes registered.
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="border-b py-2 px-3">
        <CardTitle className="flex items-center gap-1.5 text-sm"><LockClosedIcon className="text-primary size-3.5" />System Locks</CardTitle>
      </CardHeader>
      <CardContent className="pt-2 pb-3 px-3 space-y-1.5">
        {mutexes.map((m) => (
          <div key={m.id} className={`flex items-center justify-between rounded border px-2 py-1.5 transition-colors ${m.state === "Locked" ? "border-destructive/40 bg-destructive/5" : "border-border bg-muted/20"}`}>
            <div className="flex items-center gap-2">
              {m.state === "Locked" ? <LockClosedIcon className="text-destructive size-3 shrink-0" /> : <LockOpen1Icon className="text-green-500 size-3 shrink-0" />}
              <div>
                <p className="text-xs font-semibold leading-tight">Mutex {m.id}</p>
                {m.state === "Locked" && m.held_by !== null && (
                  <p className="text-[10px] text-muted-foreground">Held by <span className="font-mono font-bold text-foreground">P{m.held_by}</span></p>
                )}
                {m.wait_queue.length > 0 && (
                  <p className="text-[10px] text-muted-foreground">
                    Waiting: {m.wait_queue.map((pid) => <span key={pid} className="font-mono font-bold text-foreground mr-1">P{pid}</span>)}
                  </p>
                )}
              </div>
            </div>
            <Badge variant={m.state === "Locked" ? "destructive" : "outline"} className={`shrink-0 gap-0.5 text-[10px] py-0 px-1 h-4 ${m.state === "Available" ? "text-green-600 border-green-600" : ""}`}>
              {m.state === "Locked" ? <><LockClosedIcon className="size-2.5" />Locked</> : <><LockOpen1Icon className="size-2.5" />Free</>}
            </Badge>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
