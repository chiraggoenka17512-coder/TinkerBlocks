use wasm_bindgen::prelude::*;

/// Computes 3D Manhattan waypoints [x0, y0, z0, x1, y1, z1, ...] between two sockets,
/// lifting the wire to `lift_y` above the breadboard plane.
#[wasm_bindgen]
pub fn route_manhattan_waypoints_flat(
    sx: f64,
    sy: f64,
    sz: f64,
    ex: f64,
    ey: f64,
    ez: f64,
    lift_y: f64,
) -> Vec<f64> {
    let top_y = sy.max(ey) + lift_y;
    vec![
        sx, sy, sz,
        sx, top_y, sz,
        ex, top_y, sz,
        ex, top_y, ez,
        ex, ey, ez,
    ]
}
