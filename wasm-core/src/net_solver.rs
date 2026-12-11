use wasm_bindgen::prelude::*;

/// Union-Find netlist resolver for breadboard tie-points and jumper wires.
/// Returns root net index for each node `0..node_count`.
#[wasm_bindgen]
pub fn resolve_netlist_union_find(node_count: usize, edges_flat: &[usize]) -> Vec<usize> {
    let mut parent: Vec<usize> = (0..node_count).collect();

    fn find(parent: &mut [usize], mut x: usize) -> usize {
        while parent[x] != x {
            parent[x] = parent[parent[x]];
            x = parent[x];
        }
        x
    }

    for pair in edges_flat.chunks_exact(2) {
        let u = pair[0];
        let v = pair[1];
        if u < node_count && v < node_count {
            let ru = find(&mut parent, u);
            let rv = find(&mut parent, v);
            if ru != rv {
                parent[rv] = ru;
            }
        }
    }

    (0..node_count).map(|i| find(&mut parent, i)).collect()
}
