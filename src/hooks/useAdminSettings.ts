import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export interface AdminSettings {
  id: string;
  primary_color: string;
  accent_color: string;
  secondary_color?: string;
  button_color?: string;
  gradient_from?: string;
  gradient_to?: string;
  registration_open_global: boolean;
  theme_mode?: "light" | "dark";
}

export const THEME_MODE_KEY = "ieprn-theme-mode";

export const getSavedThemeMode = (): "light" | "dark" => {
  try {
    return localStorage.getItem(THEME_MODE_KEY) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
};

/** Applies light or dark mode across the entire application and persists the choice. */
export const applyThemeMode = (mode: "light" | "dark" = "light") => {
  const root = document.documentElement;
  root.classList.remove("light", "dark");
  root.classList.add(mode);
  try {
    localStorage.setItem(THEME_MODE_KEY, mode);
  } catch {
    // ignore storage errors
  }
};

const hexToHsl = (hex: string): string => {
  const m = hex.replace("#", "");
  if (m.length < 6) return "152 54% 31%";
  const r = parseInt(m.substring(0, 2), 16) / 255;
  const g = parseInt(m.substring(2, 4), 16) / 255;
  const b = parseInt(m.substring(4, 6), 16) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = ((g - b) / d + (g < b ? 6 : 0)); break;
      case g: h = ((b - r) / d + 2); break;
      case b: h = ((r - g) / d + 4); break;
    }
    h *= 60;
  }
  return `${Math.round(h)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%`;
};

export const applyTheme = (
  primaryHex: string,
  accentHex: string,
  extras?: { secondary?: string; button?: string; gradientFrom?: string; gradientTo?: string },
) => {
  const root = document.documentElement;
  if (primaryHex) {
    root.style.setProperty("--primary", hexToHsl(primaryHex));
    root.style.setProperty("--ring", hexToHsl(primaryHex));
  }
  if (accentHex) {
    root.style.setProperty("--gold", hexToHsl(accentHex));
  }
  if (extras?.button) root.style.setProperty("--button-bg", hexToHsl(extras.button));
  if (extras?.gradientFrom) root.style.setProperty("--gradient-from", extras.gradientFrom);
  if (extras?.gradientTo) root.style.setProperty("--gradient-to", extras.gradientTo);
};

export const THEME_PRESETS = {
  evergreen: { primary: "#247a4d", accent: "#c47d12", label: "Evergreen" },
  navy:      { primary: "#1d4ed8", accent: "#c47d12", label: "Academic Blue" },
  teal:      { primary: "#0f766e", accent: "#d97706", label: "Emerald Teal" },
} as const;
export type ThemePresetKey = keyof typeof THEME_PRESETS;

export const applyGlass = (alpha: number, blurPx: number) => {
  const root = document.documentElement;
  root.style.setProperty("--glass-alpha", String(alpha));
  root.style.setProperty("--glass-blur", `${blurPx}px`);
};

export const loadGlassPrefs = () => {
  const a = parseFloat(localStorage.getItem("glassAlpha") || "0.9");
  const b = parseInt(localStorage.getItem("glassBlur") || "14", 10);
  return { alpha: isNaN(a) ? 0.9 : a, blur: isNaN(b) ? 14 : b };
};

export const saveGlassPrefs = (alpha: number, blur: number) => {
  localStorage.setItem("glassAlpha", String(alpha));
  localStorage.setItem("glassBlur", String(blur));
  applyGlass(alpha, blur);
};

export function useAdminSettings() {
  const [settings, setSettings] = useState<AdminSettings | null>(null);

  const load = async () => {
    const initialMode = getSavedThemeMode();
    applyThemeMode(initialMode);
    const { alpha, blur } = loadGlassPrefs();
    applyGlass(alpha, blur);
    const { data } = await supabase.from("admin_settings").select("*").limit(1).maybeSingle();
    if (data) {
      setSettings(data as AdminSettings);
      applyTheme(data.primary_color, data.accent_color, {
        secondary: (data as any).secondary_color,
        button: (data as any).button_color,
        gradientFrom: (data as any).gradient_from,
        gradientTo: (data as any).gradient_to,
      });
    }
    applyThemeMode(getSavedThemeMode());
  };

  useEffect(() => { load(); }, []);

  return { settings, reload: load };
}
