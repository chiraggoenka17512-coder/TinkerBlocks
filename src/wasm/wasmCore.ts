/**
 * TypeScript bridge for the `wasm-core` Rust/WASM crate.
 * Build with: `wasm-pack build wasm-core --target web --out-dir ../src/wasm/pkg`
 */
export interface WasmCoreApi {
  wasm_core_version: () => string;
  solve_mna_dense: (n: number, gFlat: Float64Array, iVec: Float64Array) => Float64Array;
  resolve_netlist_union_find: (nodeCount: number, edgesFlat: Uint32Array) => Uint32Array;
  detect_power_short: (
    netRoots: Uint32Array,
    powerNodes: Uint32Array,
    gndNodes: Uint32Array,
  ) => boolean;
  route_manhattan_waypoints_flat: (
    sx: number,
    sy: number,
    sz: number,
    ex: number,
    ey: number,
    ez: number,
    liftY: number,
  ) => Float64Array;
}

let cachedCore: WasmCoreApi | null = null;
let loadAttempted = false;

export async function initWasmCore(): Promise<WasmCoreApi | null> {
  if (cachedCore) return cachedCore;
  if (loadAttempted) return null;
  loadAttempted = true;
  try {
    const pkgPath = './pkg/wasm_core.js';
    const mod = (await import(/* @vite-ignore */ pkgPath)) as {
      default?: () => Promise<void>;
    } & WasmCoreApi;
    if (typeof mod.default === 'function') {
      await mod.default();
    }
    cachedCore = mod;
    return cachedCore;
  } catch {
    // wasm-core/pkg not compiled yet; TypeScript solvers remain active.
    return null;
  }
}

export function getWasmCore(): WasmCoreApi | null {
  return cachedCore;
}
