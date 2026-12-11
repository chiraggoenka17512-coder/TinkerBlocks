use wasm_bindgen::prelude::*;

pub mod continuity;
pub mod mna;
pub mod net_solver;
pub mod router;

#[wasm_bindgen]
pub fn wasm_core_version() -> String {
    "0.1.0".to_string()
}
