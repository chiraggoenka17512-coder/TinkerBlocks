use wasm_bindgen::prelude::*;

/// Checks whether any power net (5V/3.3V) is shorted directly to GND.
#[wasm_bindgen]
pub fn detect_power_short(net_roots: &[usize], power_nodes: &[usize], gnd_nodes: &[usize]) -> bool {
    for &p in power_nodes {
        if let Some(&pr) = net_roots.get(p) {
            for &g in gnd_nodes {
                if let Some(&gr) = net_roots.get(g) {
                    if pr == gr {
                        return true;
                    }
                }
            }
        }
    }
    false
}
