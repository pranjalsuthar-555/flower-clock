import React from "react";
import ReactDOM from "react-dom/client";
import { getCurrentWindow } from "@tauri-apps/api/window";
import App from "./App";
import Setup from "./Setup";
import "./fonts.css";
import "./index.css";

// The same page runs in two windows: the little flower ("main") and the Setup window.
const Screen = getCurrentWindow().label === "setup" ? Setup : App;

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <Screen />
  </React.StrictMode>
);
