use wasm_bindgen::prelude::*;

/// Solves a dense linear system G * v = i via Gaussian elimination with partial pivoting.
/// `g_flat` is row-major n x n conductance matrix; `i_vec` is length n current vector.
#[wasm_bindgen]
pub fn solve_mna_dense(n: usize, g_flat: &[f64], i_vec: &[f64]) -> Vec<f64> {
    if n == 0 || g_flat.len() != n * n || i_vec.len() != n {
        return vec![];
    }
    let mut a = g_flat.to_vec();
    let mut b = i_vec.to_vec();

    for col in 0..n {
        let mut pivot_row = col;
        let mut max_val = a[col * n + col].abs();
        for row in (col + 1)..n {
            let v = a[row * n + col].abs();
            if v > max_val {
                max_val = v;
                pivot_row = row;
            }
        }
        if max_val < 1e-15 {
            continue;
        }
        if pivot_row != col {
            for k in col..n {
                a.swap(col * n + k, pivot_row * n + k);
            }
            b.swap(col, pivot_row);
        }
        let diag = a[col * n + col];
        for row in (col + 1)..n {
            let factor = a[row * n + col] / diag;
            if factor == 0.0 {
                continue;
            }
            for k in col..n {
                a[row * n + k] -= factor * a[col * n + k];
            }
            b[row] -= factor * b[col];
        }
    }

    let mut x = vec![0.0; n];
    for row in (0..n).rev() {
        let mut sum = b[row];
        for col in (row + 1)..n {
            sum -= a[row * n + col] * x[col];
        }
        let diag = a[row * n + row];
        x[row] = if diag.abs() > 1e-15 { sum / diag } else { 0.0 };
    }
    x
}
