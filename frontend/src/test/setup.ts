import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach, vi } from "vitest";
import { setEra } from "../lib/format/era";
import { configure } from "@testing-library/react";

configure({ asyncUtilTimeout: 5000 });

// jsdom has neither of these; the theme provider and Recharts need them.
class ResizeObserverStub {
  observe(): void {
    // not needed: jsdom has no layout
  }
  unobserve(): void {
    // not needed
  }
  disconnect(): void {
    // not needed
  }
}

beforeEach(() => {
  setEra("BE");
  vi.stubGlobal("ResizeObserver", ResizeObserverStub);
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    configurable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(() => false),
    }),
  });
});

afterEach(() => {
  localStorage.clear();
  document.documentElement.classList.remove("dark");
  vi.unstubAllGlobals();
});
