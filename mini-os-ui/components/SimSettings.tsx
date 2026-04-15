"use client";
import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogClose } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Separator } from "@/components/ui/separator";
import { GearIcon } from "@radix-ui/react-icons";
import type { KernelConfig } from "@/hooks/useKernel";

interface Props { config: KernelConfig; onApply: (cfg: KernelConfig) => void; }

export function SimSettings({ config, onApply }: Props) {
  const [open, setOpen] = useState(false);
  const [frames, setFrames] = useState(config.frames);
  const [quantum, setQuantum] = useState(config.quantum);

  function handleOpen(v: boolean) {
    if (v) { setFrames(config.frames); setQuantum(config.quantum); }
    setOpen(v);
  }

  function apply() { onApply({ ...config, frames, quantum }); setOpen(false); }

  return (
    <Dialog open={open} onOpenChange={handleOpen}>
      <DialogTrigger render={<Button size="sm" variant="outline" className="gap-1.5"><GearIcon />Settings</Button>} />
      <DialogContent className="sm:max-w-sm">
        <DialogHeader><DialogTitle>Simulation Settings</DialogTitle></DialogHeader>
        <div className="space-y-6 py-2">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label>Physical Memory Frames</Label>
              <span className="font-mono text-sm font-semibold text-primary">{frames}</span>
            </div>
            <Slider min={2} max={32} step={2} value={[frames]} onValueChange={(v) => setFrames(Array.isArray(v) ? v[0] : v)} />
            <p className="text-xs text-muted-foreground">Range: 2 – 32 frames.</p>
          </div>
          <Separator />
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label>Round Robin Quantum {config.algorithm !== "RR" && <span className="ml-2 text-xs text-muted-foreground">(inactive)</span>}</Label>
              <span className="font-mono text-sm font-semibold text-primary">{quantum}</span>
            </div>
            <Slider min={1} max={10} step={1} value={[quantum]} onValueChange={(v) => setQuantum(Array.isArray(v) ? v[0] : v)} disabled={config.algorithm !== "RR"} />
            <p className="text-xs text-muted-foreground">Range: 1 – 10 ticks.</p>
          </div>
        </div>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
          <Button onClick={apply}>Apply &amp; Reset</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
