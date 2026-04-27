"use client";
import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogClose } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PlusIcon } from "@radix-ui/react-icons";
import type { ProcessConfig, KernelConfig } from "@/hooks/useKernel";

interface Props { config: KernelConfig; onAdd: (p: ProcessConfig) => void; }

function randomPages(burst: number) {
  return Array.from({ length: burst }, () => Math.floor(Math.random() * 20) + 10).join(",");
}

export function AddProcess({ config, onAdd }: Props) {
  const [open, setOpen] = useState(false);
  const nextPid = Math.max(0, ...config.processes.map((p) => p.pid)) + 1;
  const [pid, setPid] = useState(nextPid);
  const [burst, setBurst] = useState(3);
  const [pages, setPages] = useState(() => randomPages(3));
  const [ioOps, setIoOps] = useState("");
  const [mutexOps, setMutexOps] = useState("");
  const [workloadType, setWorkloadType] = useState("CPU");
  const [error, setError] = useState("");

  function handleOpen(v: boolean) {
    if (v) {
      const next = Math.max(0, ...config.processes.map((p) => p.pid)) + 1;
      setPid(next); setBurst(3); setPages(randomPages(3));
      setIoOps(""); setMutexOps(""); setWorkloadType("CPU"); setError("");
    }
    setOpen(v);
  }

  function handleBurstChange(val: number) {
    const b = Math.max(1, val); setBurst(b); setPages(randomPages(b));
  }

  function validate() {
    if (config.processes.some((p) => p.pid === pid)) { setError(`PID ${pid} already exists.`); return false; }
    if (burst < 1 || burst > 20) { setError("Burst must be 1–20."); return false; }
    return true;
  }

  function submit() {
    setError("");
    if (!validate()) return;
    onAdd({ pid, arrival: 0, burst, pages, ioOps: ioOps.trim() || undefined, mutexOps: mutexOps.trim() || undefined, workloadType });
    setOpen(false);
  }

  return (
    <Dialog open={open} onOpenChange={handleOpen}>
      <DialogTrigger render={<Button size="sm" variant="outline" className="h-7 px-2 text-xs gap-1"><PlusIcon />Add</Button>} />
      <DialogContent className="sm:max-w-sm">
        <DialogHeader><DialogTitle>Add New Process</DialogTitle></DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label htmlFor="pid">PID</Label>
            <Input id="pid" type="number" min={1} value={pid} onChange={(e) => setPid(Number(e.target.value))} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="burst">Burst Time (ticks)</Label>
            <Input id="burst" type="number" min={1} max={20} value={burst} onChange={(e) => handleBurstChange(Number(e.target.value))} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pages">Memory Pages</Label>
            <Input id="pages" value={pages} onChange={(e) => setPages(e.target.value)} placeholder="10,11,12" />
          </div>
          {/* Workload type */}
          <div className="space-y-1.5">
            <Label>Workload Type</Label>
            <div className="flex gap-2">
              {["CPU", "I/O", "Mixed"].map((t) => (
                <button key={t} type="button" onClick={() => setWorkloadType(t)}
                  className={`flex-1 rounded-md border px-2 py-1 text-xs font-semibold transition-colors ${workloadType === t ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:bg-muted"}`}>
                  {t}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="io">I/O Operations (optional)</Label>
            <Input id="io" value={ioOps} onChange={(e) => setIoOps(e.target.value)} placeholder="3,2" />
            <p className="text-xs text-muted-foreground">Duration per tick e.g. <code>3</code> = block for 3 ticks on tick 1.</p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="mutex">Mutex Operations (optional)</Label>
            <Input id="mutex" value={mutexOps} onChange={(e) => setMutexOps(e.target.value)} placeholder="1:A,1:R" />
            <p className="text-xs text-muted-foreground"><code>1:A</code> = acquire M1, <code>1:R</code> = release M1.</p>
          </div>
          {error && <p className="text-xs text-destructive font-medium">{error}</p>}
        </div>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
          <Button onClick={submit}><PlusIcon className="mr-1.5" />Add</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
