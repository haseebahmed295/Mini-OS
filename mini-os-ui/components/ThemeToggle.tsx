"use client";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { SunIcon, MoonIcon, DesktopIcon } from "@radix-ui/react-icons";

const THEMES = [
  { value: "light",  label: "Light",  icon: <SunIcon /> },
  { value: "dark",   label: "Dark",   icon: <MoonIcon /> },
  { value: "system", label: "System", icon: <DesktopIcon /> },
] as const;

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;

  return (
    <div className="flex items-center rounded-lg border bg-muted/40 p-0.5 gap-0.5">
      {THEMES.map(({ value, label, icon }) => (
        <Button key={value} size="sm" variant={theme === value ? "default" : "ghost"}
          className="h-7 px-2 gap-1.5 text-xs" onClick={() => setTheme(value)} aria-label={`${label} theme`}>
          {icon}<span className="hidden sm:inline">{label}</span>
        </Button>
      ))}
    </div>
  );
}
