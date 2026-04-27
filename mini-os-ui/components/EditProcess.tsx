"use client";
import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogClose } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Pencil1Icon } from "@radix-ui/react-icons";
import type { ProcessConfig } from "@/hooks/useKernel";

interface Props {
  process: ProcessConfig | null;   // null = closed
  onClose: () => void;
  onSave: (updated: ProcessConfig) => void;
}

export function EditProcess({ process, onClose, onSave }: Props) {
  const [burst,       setBurst]       = useState(process?.burst       ?? 1);
  const [pages,       setPages]       = useState(process?.pages       ?? "");
  const [ioOps,       setIoOps]       = useState(process?.ioOps       ?? "");
  const [mutexOps,    setMutexOps]    = useState(process?.mutexOps    ?? "");
  const [workloadType,setWorkloadType]= useState(process?.workloadType ?? "CPU");
  const [error,       setError]       = useState("");

  // Re-sync local state whenever the target process changes
  // (dialog is re-mounted each open because process goes null→value)
  function handleSave() {
    setError("");
    if (burst < 1 || burst > 50) { setError("Burst must be 1–50."); return; }
    if (!pages.trim())            { setError("Pages cannot be empty."); return; }
    onSave({
      pid:          process!.pid,
      arrival:      process!.arrival,
      burst,
      pages:        pages.trim(),
      ioOps:        ioOps.trim()    || undefined,
      mutexOps:     mutexOps.trim() || undefined,
      workloadType,
    });
  }

  return (
    <Dialog open={process !== null} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Pencil1Icon />Edit Process P{process?.pid}
          </DialogTitle>
          <p className="text-xs text-muted-foreground">
            Changes rebuild the kernel from scratch — simulation resets.
          </p>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {/* PID — read-only */}
          <div className="flex items-center justify-between rounded border bg-muted/30 px-3 py-2">
            <span className="text-xs text-muted-foreground">PID</span>
            <span className="font-mono font-bold text-sm">P{process?.pid}</span>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ep-burst">Burst Time (ticks)</Label>
            <Input
              id="ep-burst" type="number" min={1} max={50}
              value={burst}
              onChange={(e) => setBurst(Number(e.target.value))}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ep-pages">Memory Pages</Label>
            <Input
              id="ep-pages"
              value={pages}
              onChange={(e) => setPages(e.target.value)}
              placeholder="10,11,12"
            />
            <p className="text-xs text-muted-foreground">Comma-separated page numbers, one per burst tick.</p>
          </div>

          <div className="space-y-1.5">
            <Label>Workload Type</Label>
            <div className="flex gap-2">
              {["CPU", "I/O", "Mixed"].map((t) => (
                <button
                  key={t} type="button"
                  onClick={() => setWorkloadType(t)}
                  className={`flex-1 rounded-md border px-2 py-1 text-xs font-semibold transition-colors
                    ${workloadType === t
                      ? "bg-primary text-primary-foreground border-primary"
                      : "border-border text-muted-foreground hover:bg-muted"}`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ep-io">I/O Operations (optional)</Label>
            <Input
              id="ep-io"
              value={ioOps}
              onChange={(e) => setIoOps(e.target.value)}
              placeholder="3,2"
            />
            <p className="text-xs text-muted-foreground">Duration per tick, e.g. <code>3</code> = block for 3 ticks.</p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ep-mutex">Mutex Operations (optional)</Label>
            <Input
              id="ep-mutex"
              value={mutexOps}
              onChange={(e) => setMutexOps(e.target.value)}
              placeholder="1:A,1:R"
            />
            <p className="text-xs text-muted-foreground"><code>1:A</code> = acquire M1, <code>1:R</code> = release M1.</p>
          </div>

          {error && <p className="text-xs text-destructive font-medium">{error}</p>}
        </div>

        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
          <Button onClick={handleSave}>
            <Pencil1Icon className="mr-1.5" />Save &amp; Reset
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
