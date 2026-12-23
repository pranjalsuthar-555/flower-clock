// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    #[cfg(feature = "notebook")]
    flower_clock_lib::run_notebook();
    #[cfg(not(feature = "notebook"))]
    flower_clock_lib::run()
}