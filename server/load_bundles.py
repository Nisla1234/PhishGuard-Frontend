"""Stdlib-only loader for PhishGuard joblib model bundles (no third-party Python packages required)."""
from __future__ import annotations

import io
import json
import pickle
import struct
import sys
import zlib
from pathlib import Path


class _Dtype:
    def __init__(self, spec, align=False, copy=False):
        self.spec = spec
        self.names = None
        self.fields = None
        self.itemsize = 8
        self.kind = (
            "O"
            if spec in ("O", "O8")
            else (
                spec[1]
                if isinstance(spec, str) and spec[0] in "|<>=!"
                else (spec[0] if isinstance(spec, str) else "V")
            )
        )
        if isinstance(spec, str) and spec not in ("O", "O8"):
            s = spec[1:] if spec[0] in "|<>=!" else spec
            self.itemsize = int(s[1:]) if len(s) > 1 and s[1:].isdigit() else 1

    def __setstate__(self, state):
        if isinstance(state, tuple) and len(state) >= 6:
            self.names = state[3]
            self.fields = state[4]
            if isinstance(state[5], int) and state[5] > 0:
                self.itemsize = state[5]


class _Obj:
    def __init__(self, cls_name, *args):
        self._cls = cls_name
        self._args = args
        self._state = None

    def __setstate__(self, st):
        self._state = st


def _load_joblib_stream(bio: io.BytesIO):
    unpickler_ref = [None]

    class _NumpyArrayWrapper:
        def __setstate__(self, state):
            u = unpickler_ref[0]
            dt = state["dtype"]
            shape = state["shape"]
            align = state.get("numpy_array_alignment_bytes", 0) or 0
            if u._unframer.current_frame is not None:
                rem = u._unframer.current_frame.read()
                if rem:
                    bio.seek(bio.tell() - len(rem))
                u._unframer.current_frame = None
            if dt.kind == "O":
                self.data = _load_joblib_stream(bio)
            else:
                if align:
                    pad_len = bio.read(1)[0]
                    if pad_len:
                        bio.read(pad_len)
                nbytes = 1
                for d in shape:
                    nbytes *= d
                nbytes *= dt.itemsize
                self.shape = shape
                self.dtype = dt
                self.raw = bio.read(nbytes)

    class _Unpickler(pickle._Unpickler):
        def find_class(self, mod, name):
            if mod == "joblib.numpy_pickle" and name == "NumpyArrayWrapper":
                return _NumpyArrayWrapper
            if mod == "numpy" and name == "dtype":
                return _Dtype
            if mod == "numpy._core.multiarray" and name == "_reconstruct":
                return lambda *a: _Obj("reconstruct", *a)
            return type(
                f"{mod}.{name}",
                (_Obj,),
                {"__new__": lambda cls, *a, **kw: _Obj(f"{mod}.{name}", *a)},
            )

    u = _Unpickler(bio)
    unpickler_ref[0] = u
    return u.load()


def _unpack_floats(naw) -> list[float]:
    n = len(naw.raw) // 8
    return list(struct.unpack(f"<{n}d", naw.raw))


def _load_joblib(path: Path) -> dict:
    raw = zlib.decompress(path.read_bytes())
    return _load_joblib_stream(io.BytesIO(raw))


def extract_r2(path: Path) -> dict:
    bundle = _load_joblib(path)
    model = bundle["model"]._state
    cal = bundle["calibrator"]._state
    trees = []
    for pred_list in model["_predictors"]:
        nodes_raw = pred_list[0]._state["nodes"].raw
        n_nodes = len(nodes_raw) // 56
        nodes = []
        for i in range(n_nodes):
            val, cnt, feat, num_thr, _ml, l, r, _g, _d, is_leaf, _bt, _ic, _bi = struct.unpack_from(
                "<dIQdBIIdIBBBI", nodes_raw, i * 56
            )
            nodes.append([val, cnt, feat, num_thr, l, r, is_leaf])
        trees.append(nodes)
    return {
        "features": bundle["features"],
        "t_low": float(bundle["t_low"]),
        "t_high": float(bundle["t_high"]),
        "decision_threshold": float(bundle["decision_threshold"]),
        "positive_class": int(bundle["positive_class"]),
        "score_kind": bundle["score_kind"],
        "calibration_method": bundle["calibration_method"],
        "trained_on": bundle["trained_on"],
        "model_params": bundle["model_params"],
        "versions": bundle["versions"],
        "baseline": struct.unpack("<d", model["_baseline_prediction"].raw)[0],
        "calibrator": {
            "coef": struct.unpack("<d", cal["coef_"].raw)[0],
            "intercept": struct.unpack("<d", cal["intercept_"].raw)[0],
        },
        "trees": trees,
    }


def extract_r1(path: Path) -> dict:
    bundle = _load_joblib(path)
    model = bundle["model"]._state
    cal = bundle["calibrator"]._state
    trees = []
    for est in model["estimators_"]:
        tr = est._state["tree_"]._state
        nodes_raw = tr["nodes"].raw
        vals_raw = tr["values"].raw
        n_nodes = len(nodes_raw) // 64
        nodes = []
        for i in range(n_nodes):
            l, r, feat, thr, _imp, _ns, _wns, _ml = struct.unpack_from("<qqqdqqdB7x", nodes_raw, i * 64)
            _v0, v1 = struct.unpack_from("<2d", vals_raw, i * 16)
            nodes.append([l, r, feat, thr, v1])
        trees.append(nodes)
    return {
        "features": bundle["features"],
        "t_low": float(bundle["t_low"]),
        "t_high": float(bundle["t_high"]),
        "decision_threshold": float(bundle["decision_threshold"]),
        "positive_class": int(bundle["positive_class"]),
        "score_kind": bundle["score_kind"],
        "calibration_method": bundle["calibration_method"],
        "trained_on": bundle["trained_on"],
        "model_params": bundle["model_params"],
        "calibrator": {
            "x": _unpack_floats(cal["X_thresholds_"]),
            "y": _unpack_floats(cal["y_thresholds_"]),
        },
        "trees": trees,
    }


def main():
    model_dir = Path(sys.argv[1])
    out = {
        "R2": extract_r2(model_dir / "phishguard_R2_bundle.joblib"),
        "R1": extract_r1(model_dir / "phishguard_R1_bundle.joblib"),
    }
    sys.stdout.write(json.dumps(out))


if __name__ == "__main__":
    main()
