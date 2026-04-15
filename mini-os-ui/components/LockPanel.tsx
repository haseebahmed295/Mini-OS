"use client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { LockClosedIcon, LockOpen1Icon } from "@radix-ui/react-icons";
import type { MutexSnapshot } from "@/types/kernel";

export default function LockPanel({ mutexes }: { mutexes: MutexSnapshot[] }) {
  if (mutexes.length === 0) {
    return (
      <Card>
        <CardHeader className="border-b">
          <CardTitle className="flex items-center gap-2"><LockClosedIcon className="text-primary" />System Locks</CardTitle>
        </CardHeader>
        <CardContent className="py-6 text-center text-sm text-muted-foreground">
          No mutexes registered. Add processes with mutex operations to see locks here.
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="border-b">
        <CardTitle className="flex items-center gap-2"><LockClosedIcon className="text-primary" />System Locks</CardTitle>
      </CardHeader>
      <CardContent className="pt-4 space-y-2">
        {mutexes.map((m) => (
          <div key={m.id} className={`flex items-start justify-between rounded-lg border px-3 py-2.5 transition-colors ${m.state === "Locked" ? "border-destructive/40 bg-destructive/5" : "border-border bg-muted/20"}`}>
            <div className="flex items-center gap-2.5">
              {m.state === "Locked" ? <LockClosedIcon className="text-destructive shrink-0" /> : <LockOpen1Icon className="text-green-500 shrink-0" />}
              <div>
                <p className="text-sm font-semibold">Mutex {m.id}</p>
                {m.state === "Locked" && m.held_by !== null && (
                  <p className="text-xs text-muted-foreground">Held by <span className="font-mono font-bold text-foreground">P{m.held_by}</span></p>
                )}
                {m.wait_queue.length > 0 && (
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Waiting: {m.wait_queue.map((pid) => <span key={pid} className="font-mono font-bold text-foreground mr-1">P{pid}</span>)}
                  </p>
                )}
              </div>
            </div>
            <Badge variant={m.state === "Locked" ? "destructive" : "outline"} className={`shrink-0 gap-1 ${m.state === "Available" ? "text-green-600 border-green-600" : ""}`}>
              {m.state === "Locked" ? <><LockClosedIcon />Locked</> : <><LockOpen1Icon />Available</>}
            </Badge>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
