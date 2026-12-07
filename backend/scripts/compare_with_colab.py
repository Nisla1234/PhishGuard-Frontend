"""Compare backend predictions with probabilities exported from the Colab notebook.

Usage (PowerShell, from the backend folder):
    python scripts\\compare_with_colab.py path\\to\\colab_predictions.csv

The CSV needs the columns: url, R2_prob and optionally R1_prob. Produce it in Colab with the
export cell in docs/api-documentation.md ("Parity check with Colab"). Exit code 0 means every
probability matches to within the tolerance.
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.inference_engine import Engine  # noqa: E402


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("csv")
    ap.add_argument("--tol", type=float, default=1e-6)
    args = ap.parse_args()
    df = pd.read_csv(args.csv)
    engine = Engine()
    worst, failures = 0.0, 0
    for row in df.itertuples(index=False):
        for rep in ("R2", "R1"):
            col = f"{rep}_prob"
            if col not in df.columns or pd.isna(getattr(row, col)):
                continue
            got = engine.score(row.url, rep)["phishing_probability"]
            diff = abs(got - getattr(row, col))
            worst = max(worst, diff)
            if diff > args.tol:
                failures += 1
                print(f"MISMATCH {rep} {row.url}: backend={got:.6f} colab={getattr(row, col):.6f}")
    print(f"Checked {len(df)} URLs. Largest difference {worst:.2e}. Mismatches: {failures}.")
    return 1 if failures else 0


if __name__ == "__main__":
    raise SystemExit(main())
