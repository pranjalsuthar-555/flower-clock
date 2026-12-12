import React from "react";
import ReactDOM from "react-dom/client";
import { getCurrentWindow } from "@tauri-apps/api/window";
import App from "./App";
import Setup from "./Setup";
import Vase from "./Vase";
import Herbarium from "./Herbarium";
import "./fonts.css";
import "./index.css";

// The same page runs in four windows: the little flower ("main"), the Setup window, the vase and the herbarium.
const label = getCurrentWindow().label;
const Screen = label === "setup" ? Setup : label === "vase" ? Vase : label === "herbarium" ? Herbarium : App;

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <Screen />
  </React.StrictMode>
);
