import React from "react";
import ReactDOM from "react-dom/client";
import { getCurrentWindow } from "@tauri-apps/api/window";
import App from "./App";
import Setup from "./Setup";
import Vase from "./Vase";
import "./fonts.css";
import "./index.css";

// The same page runs in three windows: the little flower ("main"), the Setup window and the vase.
const label = getCurrentWindow().label;
const Screen = label === "setup" ? Setup : label === "vase" ? Vase : App;

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <Screen />
  </React.StrictMode>
);
