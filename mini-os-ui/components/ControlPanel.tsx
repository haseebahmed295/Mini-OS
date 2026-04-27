"use client";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  PlayIcon, PauseIcon, TrackNextIcon, ReloadIcon, TrackPreviousIcon,
  CheckCircledIcon, ExclamationTriangleIcon, MixerHorizontalIcon, ChevronDownIcon,
} from "@radix-ui/react-icons";
import type { Algorithm, KernelConfig, PresetName, ProcessConfig } from "@/hooks/useKernel";
import { PRESETS } from "@/hooks/useKernel";
import { SimSettings } from "@/components/SimSettings";
import { AddProcess } from "@/components/AddProcess";

interface Props {
  clock: number;
  config: KernelConfig;
  isRunning: boolean;
  isFinished: boolean;
  wasmReady: boolean;
  canStepBack: boolean;
  speedMs: number;
  onTick: () => void;
  onStepBack: () => void;
  onToggleAutoRun: () => void;
  onSetSpeed: (ms: number) => void;
  onAlgorithmChange: (algo: Algorithm) => void;
  onApplyConfig: (cfg: KernelConfig) => void;
  onAddProcess: (p: ProcessConfig) => void;
  onLoadPreset: (name: PresetName) => void;
}

const SPEEDS: { label: string; ms: number }[] = [
  { label: "0.5×", ms: 1200 },
  { label: "1×",   ms: 600  },
  { label: "2×",   ms: 300  },
  { label: "5×",   ms: 120  },
];

export default function ControlPanel({
  clock, config, isRunning, isFinished, wasmReady, canStepBack, speedMs,
  onTick, onStepBack, onToggleAutoRun, onSetSpeed, onAlgorithmChange, onApplyConfig, onAddProcess, onLoadPreset,
}: Props) {
  const [mounted, setMounted] = useState(false);
  const [scenarioOpen, setScenarioOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  useEffect(() => setMounted(true), []);

  // Close dropdown on outside click
  useEffect(() => {
    if (!scenarioOpen) return;
    function handler(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setScenarioOpen(false);
      }
    }
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [scenarioOpen]);

  const disabled    = mounted && (!wasmReady || isFinished);
  const backDisabled = mounted && (!canStepBack || isRunning);
  const digits = String(clock).padStart(4, "0").split("");

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-card px-3 py-2 shadow-sm">
      {/* Cycle counter */}
      <div className="flex items-center gap-1.5">
        <span className="text-[10px] text-muted-foreground uppercase tracking-wider">Cycle</span>
        <div className="flex gap-0.5">
          {digits.map((d, i) => (
            <div key={i} className="flex h-7 w-5 items-center justify-center rounded bg-primary font-mono text-sm font-bold text-primary-foreground tabular-nums shadow-sm shadow-primary/40 transition-all duration-200">{d}</div>
          ))}
        </div>
      </div>

      <Separator orientation="vertical" className="h-6" />

      {/* Algorithm badge */}
      <div className="flex items-center gap-1.5">
        <span className="text-[10px] text-muted-foreground uppercase tracking-wider">Algo</span>
        <Badge variant="outline" className="font-mono text-xs py-0">
          {config.algorithm}{config.algorithm === "RR" ? ` Q=${config.quantum}` : ""}
        </Badge>
      </div>

      <Separator orientation="vertical" className="h-6" />

      {/* Playback */}
      <Tooltip>
        <TooltipTrigger render={<span />}>
          <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={onStepBack} disabled={backDisabled}>
            <TrackPreviousIcon className="mr-1" />Back
          </Button>
        </TooltipTrigger>
        <TooltipContent>Rewind one tick</TooltipContent>
      </Tooltip>

      <Tooltip>
        <TooltipTrigger render={<span />}>
          <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={onTick} disabled={disabled}>
            <TrackNextIcon className="mr-1" />Step
          </Button>
        </TooltipTrigger>
        <TooltipContent>Advance one CPU tick</TooltipContent>
      </Tooltip>

      <Button size="sm" variant={isRunning ? "destructive" : "default"} className="h-7 px-2 text-xs" onClick={onToggleAutoRun} disabled={disabled}>
        {isRunning ? <><PauseIcon className="mr-1" />Pause</> : <><PlayIcon className="mr-1" />Run</>}
      </Button>

      {/* Speed selector */}
      <div className="flex items-center gap-0.5 rounded border bg-muted/30 p-0.5">
        {SPEEDS.map(s => (
          <button
            key={s.ms}
            type="button"
            onClick={() => onSetSpeed(s.ms)}
            className={`h-6 px-1.5 rounded text-[10px] font-semibold transition-colors ${speedMs === s.ms ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
          >
            {s.label}
          </button>
        ))}
      </div>

      <Separator orientation="vertical" className="h-6" />

      {/* Load Scenario dropdown */}
      <div className="relative" ref={dropdownRef}>
        <Button size="sm" variant="outline" className="h-7 px-2 text-xs gap-1" onClick={() => setScenarioOpen((v) => !v)}>
          <MixerHorizontalIcon />Scenario<ChevronDownIcon className="opacity-60" />
        </Button>
        {scenarioOpen && (
          <div className="absolute left-0 top-full mt-1 z-50 w-64 rounded-lg border bg-popover shadow-lg overflow-hidden">
            {(Object.entries(PRESETS) as [PresetName, typeof PRESETS[PresetName]][]).map(([key, preset]) => (
              <button
                key={key}
                type="button"
                className="w-full text-left px-3 py-2 hover:bg-muted transition-colors border-b last:border-b-0"
                onClick={() => { onLoadPreset(key); setScenarioOpen(false); }}
              >
                <p className="text-xs font-semibold">{preset.label}</p>
                <p className="text-[10px] text-muted-foreground mt-0.5 leading-tight">{preset.description}</p>
              </button>
            ))}
          </div>
        )}
      </div>

      <SimSettings config={config} onApply={onApplyConfig} />
      <AddProcess config={config} onAdd={onAddProcess} />

      <Separator orientation="vertical" className="h-6" />

      {/* Reset — always available */}
      <Tooltip>
        <TooltipTrigger render={<span />}>
          <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => onApplyConfig(config)} disabled={isRunning}>
            <ReloadIcon className="mr-1" />Reset
          </Button>
        </TooltipTrigger>
        <TooltipContent>Restart with current settings</TooltipContent>
      </Tooltip>

      {isFinished && (
        <Badge variant="outline" className="gap-1 text-xs text-green-600 border-green-600 py-0">
          <CheckCircledIcon />Done
        </Badge>
      )}

      {!wasmReady && (
        <Badge variant="outline" className="ml-auto gap-1 text-xs text-yellow-600 border-yellow-600 py-0">
          <ExclamationTriangleIcon />wasm-pack build first
        </Badge>
      )}
    </div>
  );
}
