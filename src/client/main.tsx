import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import { watchFaults } from "./shell/numbers.ts";
import { keepUpToDate } from "./shell/update.ts";
import "./app.css";

keepUpToDate();
watchFaults();

const root = document.getElementById("root");
if (root) {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
