import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme, type ThemeMode } from "../theme/themeContext";

const NEXT: Record<ThemeMode, ThemeMode> = {
  system: "light",
  light: "dark",
  dark: "system",
};
const LABEL: Record<ThemeMode, string> = {
  system: "ตามระบบ",
  light: "สว่าง",
  dark: "มืด",
};
const ICON = { system: Monitor, light: Sun, dark: Moon } as const;

export function ThemeToggle() {
  const { mode, setMode } = useTheme();
  const Icon = ICON[mode];

  return (
    <button
      type="button"
      onClick={() => setMode(NEXT[mode])}
      aria-label={`ธีม: ${LABEL[mode]} (กดเพื่อเปลี่ยน)`}
      title={`ธีม: ${LABEL[mode]}`}
      className="rounded-lg p-2 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-teal-600 dark:hover:bg-slate-800"
    >
      <Icon className="h-5 w-5" aria-hidden="true" />
    </button>
  );
}
