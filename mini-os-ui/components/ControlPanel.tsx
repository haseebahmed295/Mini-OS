"use client";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { PlayIcon, PauseIcon, TrackNextIcon, ReloadIcon, CheckCircledIcon, ExclamationTriangleIcon, GearIcon, PlusIcon } from "@radix-ui/react-icons";
import type { Algorithm, KernelConfig, ProcessConfig } from "@/hooks/useKernel";
import { SimSettings } from "@/components/SimSettings";
import { AddProcess } from "@/components/AddProcess";

interface Props {
  clock: number;
  config: KernelConfig;
  isRunning: boolean;
  isFinished: boolean;
  wasmReady: boolean;
  onTick: () => void;
  onToggleAutoRun: () => void;
  onAlgorithmChange: (algo: Algorithm) => void;
  onApplyConfig: (cfg: KernelConfig) => void;
  onAddProcess: (p: ProcessConfig) => void;
}

export default function ControlPanel({ clock, config, isRunning, isFinished, wasmReady, onTick, onToggleAutoRun, onAlgorithmChange, onApplyConfig, onAddProcess }: Props) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const disabled = mounted && (!wasmReady || isFinished);
  const digits = String(clock).padStart(4, "0").split("");

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-card px-5 py-3 shadow-sm">
      {/* Cycle counter */}
      <div className="flex items-center gap-2">
        <span className="text-xs text-muted-foreground uppercase tracking-wider">Cycle</span>
        <div className="flex gap-1">
          {digits.map((d, i) => (
            <div key={i} className="flex h-9 w-7 items-center justify-center rounded-md bg-primary font-mono text-lg font-bold text-primary-foreground tabular-nums shadow-sm shadow-primary/40 transition-all duration-200">{d}</div>
          ))}
        </div>
      </div>

      <Separator orientation="vertical" className="h-8" />

      {/* Algorithm */}
      <div className="flex items-center gap-2">
        <span className="text-xs text-muted-foreground uppercase tracking-wider">Algorithm</span>
        {(["FCFS", "RR"] as Algorithm[]).map((algo) => (
          <Button key={algo} size="sm" variant={config.algorithm === algo ? "default" : "outline"} onClick={() => onAlgorithmChange(algo)}>
            {algo === "RR" ? "Round Robin" : "FCFS"}
          </Button>
        ))}
      </div>

      <Separator orientation="vertical" className="h-8" />

      {/* Playback */}
      <Tooltip>
        <TooltipTrigger render={<span />}>
          <Button size="sm" variant="outline" onClick={onTick} disabled={disabled}>
            <TrackNextIcon className="mr-1.5" />Step
          </Button>
        </TooltipTrigger>
        <TooltipContent>Advance one CPU tick</TooltipContent>
      </Tooltip>

      <Button size="sm" variant={isRunning ? "destructive" : "default"} onClick={onToggleAutoRun} disabled={disabled}>
        {isRunning ? <><PauseIcon className="mr-1.5" />Pause</> : <><PlayIcon className="mr-1.5" />Auto-Run</>}
      </Button>

      <Separator orientation="vertical" className="h-8" />

      <SimSettings config={config} onApply={onApplyConfig} />
      <AddProcess config={config} onAdd={onAddProcess} />

      {isFinished && (
        <>
          <Separator orientation="vertical" className="h-8" />
          <Badge variant="outline" className="gap-1 text-green-600 border-green-600">
            <CheckCircledIcon />Complete
          </Badge>
          <Tooltip>
            <TooltipTrigger render={<span />}>
              <Button size="sm" variant="ghost" onClick={() => onApplyConfig(config)}>
                <ReloadIcon className="mr-1.5" />Reset
              </Button>
            </TooltipTrigger>
            <TooltipContent>Restart with current settings</TooltipContent>
          </Tooltip>
        </>
      )}

      {!wasmReady && (
        <Badge variant="outline" className="ml-auto gap-1 text-yellow-600 border-yellow-600">
          <ExclamationTriangleIcon />Run wasm-pack build first
        </Badge>
      )}
    </div>
  );
}
