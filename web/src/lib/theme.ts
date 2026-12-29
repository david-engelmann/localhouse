import { useEffect, useState } from "react";

export type ThemeMode = "light" | "dark";

export function useTheme(): [ThemeMode, () => void] {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    if (typeof document === "undefined") return "light";
    return document.documentElement.getAttribute("data-theme") === "dark"
      ? "dark"
      : "light";
  });

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    try {
      localStorage.setItem("lh-theme", theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  const toggle = () => setTheme((prev) => (prev === "light" ? "dark" : "light"));
  return [theme, toggle];
}

export interface ChartPalette {
  bg: string;
  surface: string;
  ink: string;
  secondary: string;
  muted: string;
  line: string;
  accent: string;
  teal: string;
  cobalt: string;
  amber: string;
  crimson: string;
  neutralBar: string;
  tooltipBg: string;
  tooltipBorder: string;
}

export function getChartPalette(theme: ThemeMode): ChartPalette {
  if (theme === "dark") {
    return {
      bg: "transparent",
      surface: "#13151a",
      ink: "#f3f2ee",
      secondary: "#b4b7c0",
      muted: "#7c818d",
      line: "#242730",
      accent: "#f06529",
      teal: "#2dd4bf",
      cobalt: "#60a5fa",
      amber: "#f59e0b",
      crimson: "#f87171",
      neutralBar: "#3a3f4d",
      tooltipBg: "#191c23",
      tooltipBorder: "#353946",
    };
  }
  return {
    bg: "transparent",
    surface: "#ffffff",
    ink: "#111214",
    secondary: "#434752",
    muted: "#70747f",
    line: "#dcd9cf",
    accent: "#d9480f",
    teal: "#0f766e",
    cobalt: "#1d4ed8",
    amber: "#b45309",
    crimson: "#b91c1c",
    neutralBar: "#c8c4b8",
    tooltipBg: "#111214",
    tooltipBorder: "#27292e",
  };
}
