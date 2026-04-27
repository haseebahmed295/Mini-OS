"use client";
import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogClose } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Separator } from "@/components/ui/separator";
import { GearIcon } from "@radix-ui/react-icons";
import type { Algorithm, KernelConfig } from "@/hooks/useKernel";

interface Props { config: KernelConfig; onApply: (cfg: KernelConfig) => void; }

const ALGORITHMS: { value: Algorithm; label: string; description: string }[] = [
  { value: "FCFS", label: "FCFS",        description: "First-Come, First-Served — non-preemptive" },
  { value: "RR",   label: "Round Robin", description: "Preemptive time-slicing with a fixed quantum" },
  { value: "MLFQ", label: "MLFQ",        description: "3-level feedback queue — demotes CPU hogs automatically" },
];

const REPLACEMENT_POLICIES: { value: "FIFO" | "LRU"; label: string; description: string }[] = [
  { value: "FIFO", label: "FIFO", description: "Evicts the oldest loaded page — can suffer Bélády's anomaly" },
  { value: "LRU",  label: "LRU",  description: "Evicts the least recently used page — better locality" },
];

export function SimSettings({ config, onApply }: Props) {
  const [open, setOpen] = useState(false);
  const [algorithm,          setAlgorithm]          = useState<Algorithm>(config.algorithm);
  const [frames,             setFrames]             = useState(config.frames);
  const [quantum,            setQuantum]            = useState(config.quantum);
  const [replacementPolicy,  setReplacementPolicy]  = useState<"FIFO" | "LRU">(config.replacementPolicy);

  function handleOpen(v: boolean) {
    if (v) {
      setAlgorithm(config.algorithm);
      setFrames(config.frames);
      setQuantum(config.quantum);
      setReplacementPolicy(config.replacementPolicy);
    }
    setOpen(v);
  }

  function apply() {
    onApply({ ...config, algorithm, frames, quantum, replacementPolicy });
    setOpen(false);
  }

  return (
    <Dialog open={open} onOpenChange={handleOpen}>
      <DialogTrigger render={<Button size="sm" variant="outline" className="h-7 px-2 text-xs gap-1"><GearIcon />Configure</Button>} />
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Pre-Flight Configuration</DialogTitle>
          <p className="text-sm text-muted-foreground">Set up the simulation parameters before running.</p>
        </DialogHeader>

        <div className="space-y-6 py-2">
          {/* CPU Settings */}
          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">CPU Settings</p>
            <div className="grid grid-cols-3 gap-2">
              {ALGORITHMS.map((a) => (
                <button
                  key={a.value}
                  type="button"
                  onClick={() => setAlgorithm(a.value)}
                  className={`rounded-lg border p-3 text-left transition-colors ${algorithm === a.value ? "border-primary bg-primary/10" : "border-border hover:bg-muted"}`}
                >
                  <p className={`text-sm font-semibold ${algorithm === a.value ? "text-primary" : ""}`}>{a.label}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{a.description}</p>
                </button>
              ))}
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>
                  Time Quantum
                  {algorithm === "FCFS" && <span className="ml-2 text-xs text-muted-foreground">(unused for FCFS)</span>}
                  {algorithm === "MLFQ" && <span className="ml-2 text-xs text-muted-foreground">(Q1 base — Q2 doubles)</span>}
                </Label>
                <span className="font-mono text-sm font-semibold text-primary">{quantum}</span>
              </div>
              <Slider min={1} max={10} step={1} value={[quantum]} onValueChange={(v) => setQuantum(Array.isArray(v) ? v[0] : v)} disabled={algorithm === "FCFS"} />
              <p className="text-xs text-muted-foreground">Range: 1 – 10 ticks.</p>
            </div>
          </div>

          <Separator />

          {/* Memory Settings */}
          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Memory Settings</p>

            {/* Replacement Policy */}
            <div className="space-y-2">
              <Label>Page Replacement Policy</Label>
              <div className="grid grid-cols-2 gap-2">
                {REPLACEMENT_POLICIES.map((p) => (
                  <button
                    key={p.value}
                    type="button"
                    onClick={() => setReplacementPolicy(p.value)}
                    className={`rounded-lg border p-3 text-left transition-colors ${replacementPolicy === p.value ? "border-primary bg-primary/10" : "border-border hover:bg-muted"}`}
                  >
                    <p className={`text-sm font-semibold ${replacementPolicy === p.value ? "text-primary" : ""}`}>{p.label}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">{p.description}</p>
                  </button>
                ))}
              </div>
            </div>

            {/* Frame count */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Physical Memory Frames</Label>
                <span className="font-mono text-sm font-semibold text-primary">{frames}</span>
              </div>
              <Slider min={2} max={32} step={2} value={[frames]} onValueChange={(v) => setFrames(Array.isArray(v) ? v[0] : v)} />
              <p className="text-xs text-muted-foreground">Range: 2 – 32 frames. Lower = more page faults.</p>
            </div>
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
