import { useTheme } from "../theme/themeContext";
import type { ThemeMode } from "../theme/themeContext";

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
const ICON: Record<ThemeMode, string> = {
  system: "🖥️",
  light: "☀️",
  dark: "🌙",
};

export function ThemeToggle() {
  const { mode, setMode } = useTheme();

  return (
    <button
      type="button"
      onClick={() => setMode(NEXT[mode])}
      aria-label={`ธีม: ${LABEL[mode]} (กดเพื่อเปลี่ยน)`}
      title={`ธีม: ${LABEL[mode]}`}
      className="rounded-lg px-2.5 py-1.5 text-lg hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-teal-600 dark:hover:bg-slate-800"
    >
      <span aria-hidden="true">{ICON[mode]}</span>
    </button>
  );
}
