import React from "react";
import ReactDOM from "react-dom/client";
import { getCurrentWindow } from "@tauri-apps/api/window";
import App from "./App";
import Setup from "./Setup";
import Vase from "./Vase";
import Herbarium from "./Herbarium";
import FlowerClock from "./FlowerClock";
import Convert from "./Convert";
import "./colours.css";
import "./fonts.css";
import "./index.css";

// The same page runs in six windows: the little flower ("main"), the Setup window, the vase, the herbarium,
// the flower clock ("flowers") and the converter ("convert").
const label = getCurrentWindow().label;
const SCREENS: Record<string, () => React.JSX.Element> = {
  setup: Setup,
  vase: Vase,
  herbarium: Herbarium,
  flowers: FlowerClock,
  convert: Convert,
};
const Screen = SCREENS[label] ?? App;

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <Screen />
  </React.StrictMode>
);
