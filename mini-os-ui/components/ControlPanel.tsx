"use client";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  PlayIcon, PauseIcon, TrackNextIcon, ReloadIcon,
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
  onTick: () => void;
  onToggleAutoRun: () => void;
  onAlgorithmChange: (algo: Algorithm) => void;
  onApplyConfig: (cfg: KernelConfig) => void;
  onAddProcess: (p: ProcessConfig) => void;
  onLoadPreset: (name: PresetName) => void;
}

export default function ControlPanel({
  clock, config, isRunning, isFinished, wasmReady,
  onTick, onToggleAutoRun, onAlgorithmChange, onApplyConfig, onAddProcess, onLoadPreset,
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

      {/* Algorithm badge (read-only — change via Configure) */}
      <div className="flex items-center gap-2">
        <span className="text-xs text-muted-foreground uppercase tracking-wider">Algorithm</span>
        <Badge variant="outline" className="font-mono">
          {config.algorithm}{config.algorithm === "RR" ? ` · Q=${config.quantum}` : ""}
        </Badge>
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

      {/* Load Scenario dropdown */}
      <div className="relative" ref={dropdownRef}>
        <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setScenarioOpen((v) => !v)}>
          <MixerHorizontalIcon />Load Scenario<ChevronDownIcon className="ml-0.5 opacity-60" />
        </Button>
        {scenarioOpen && (
          <div className="absolute left-0 top-full mt-1 z-50 w-72 rounded-xl border bg-popover shadow-lg overflow-hidden">
            {(Object.entries(PRESETS) as [PresetName, typeof PRESETS[PresetName]][]).map(([key, preset]) => (
              <button
                key={key}
                type="button"
                className="w-full text-left px-4 py-3 hover:bg-muted transition-colors border-b last:border-b-0"
                onClick={() => { onLoadPreset(key); setScenarioOpen(false); }}
              >
                <p className="text-sm font-semibold">{preset.label}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{preset.description}</p>
              </button>
            ))}
          </div>
        )}
      </div>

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
