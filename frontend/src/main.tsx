import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import "./index.css";
import App from "./App";
import { captureInstallPrompt } from "./features/pwa/useInstallPrompt";
import { initServiceWorker } from "./features/pwa/useServiceWorker";

// Both listen for browser events that can fire before React is ready, so they start first.
captureInstallPrompt(window);
initServiceWorker(registerSW);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
