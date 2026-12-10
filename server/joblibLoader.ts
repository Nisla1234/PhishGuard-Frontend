import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

export type R2Node = [number, number, number, number, number, number, number];
export type R1Node = [number, number, number, number, number];

export interface R2Bundle {
  features: string[];
  t_low: number;
  t_high: number;
  decision_threshold: number;
  positive_class: number;
  score_kind: string;
  calibration_method: string;
  trained_on: string;
  model_params: Record<string, unknown>;
  versions: Record<string, string>;
  baseline: number;
  calibrator: { coef: number; intercept: number };
  trees: R2Node[][];
}

export interface R1Bundle {
  features: string[];
  t_low: number;
  t_high: number;
  decision_threshold: number;
  positive_class: number;
  score_kind: string;
  calibration_method: string;
  trained_on: string;
  model_params: Record<string, unknown>;
  calibrator: { x: number[]; y: number[] };
  trees: R1Node[][];
}

interface GlobalRef {
  __global: true;
  module: string;
  name: string;
}

class DtypeObj {
  kind: string;
  itemsize: number;

  constructor(spec: unknown) {
    this.itemsize = 8;
    if (spec === "O" || spec === "O8") {
      this.kind = "O";
    } else if (typeof spec === "string" && spec.length > 0) {
      const hasEndian = "|<>=!".includes(spec[0]);
      this.kind = hasEndian ? spec[1] ?? "V" : spec[0];
      const rest = hasEndian ? spec.slice(1) : spec;
      const sizeStr = rest.slice(1);
      this.itemsize = sizeStr.length > 0 && /^\d+$/.test(sizeStr) ? Number(sizeStr) : 1;
    } else {
      this.kind = "V";
    }
  }

  setState(state: unknown) {
    if (Array.isArray(state) && state.length >= 6 && typeof state[5] === "number" && state[5] > 0) {
      this.itemsize = state[5];
    }
  }
}

class GenericObj {
  cls: string;
  args: unknown[];
  state: unknown = null;

  constructor(cls: string, args: unknown[]) {
    this.cls = cls;
    this.args = args;
  }

  setState(st: unknown) {
    this.state = st;
  }
}

class NumpyArrayWrapper {
  dtype!: DtypeObj;
  shape!: number[];
  raw: Buffer = Buffer.alloc(0);
  data: unknown = null;
}

function unpickleStream(buf: Buffer, cursor: { pos: number }): unknown {
  const stack: unknown[] = [];
  const meta: number[] = [];
  const memo: unknown[] = [];

  const popMark = (): unknown[] => {
    const idx = meta.pop();
    if (idx === undefined) throw new Error("Pickle mark underflow");
    return stack.splice(idx);
  };

  while (cursor.pos < buf.length) {
    const op = buf[cursor.pos++];
    switch (op) {
      case 0x80: // PROTO
        cursor.pos += 1;
        break;
      case 0x95: // FRAME (8-byte LE frame length; buffer is already in memory)
        cursor.pos += 8;
        break;
      case 0x2e: // STOP
        return stack.pop();
      case 0x28: // MARK
        meta.push(stack.length);
        break;
      case 0x4e: // NONE
        stack.push(null);
        break;
      case 0x88: // NEWTRUE
        stack.push(true);
        break;
      case 0x89: // NEWFALSE
        stack.push(false);
        break;
      case 0x4a: {
        // BININT
        const v = buf.readInt32LE(cursor.pos);
        cursor.pos += 4;
        stack.push(v);
        break;
      }
      case 0x4b: // BININT1
        stack.push(buf[cursor.pos++]);
        break;
      case 0x4d: {
        // BININT2
        const v = buf.readUInt16LE(cursor.pos);
        cursor.pos += 2;
        stack.push(v);
        break;
      }
      case 0x8a: {
        // LONG1 (1-byte length + signed little-endian integer)
        const n = buf[cursor.pos++];
        let val = 0n;
        for (let i = 0; i < n; i++) {
          val |= BigInt(buf[cursor.pos + i]) << BigInt(8 * i);
        }
        if (n > 0 && (buf[cursor.pos + n - 1] & 0x80) !== 0) {
          val -= 1n << BigInt(8 * n);
        }
        cursor.pos += n;
        stack.push(Number(val));
        break;
      }
      case 0x8b: {
        // LONG4 (4-byte length + signed little-endian integer)
        const n = buf.readInt32LE(cursor.pos);
        cursor.pos += 4;
        let val = 0n;
        for (let i = 0; i < n; i++) {
          val |= BigInt(buf[cursor.pos + i]) << BigInt(8 * i);
        }
        if (n > 0 && (buf[cursor.pos + n - 1] & 0x80) !== 0) {
          val -= 1n << BigInt(8 * n);
        }
        cursor.pos += n;
        stack.push(Number(val));
        break;
      }
      case 0x47: {
        // BINFLOAT (IEEE 754 big-endian double)
        const v = buf.readDoubleBE(cursor.pos);
        cursor.pos += 8;
        stack.push(v);
        break;
      }
      case 0x43: {
        // SHORT_BINBYTES
        const len = buf[cursor.pos++];
        const slice = buf.subarray(cursor.pos, cursor.pos + len);
        cursor.pos += len;
        stack.push(slice);
        break;
      }
      case 0x42: {
        // BINBYTES
        const len = buf.readUInt32LE(cursor.pos);
        cursor.pos += 4;
        const slice = buf.subarray(cursor.pos, cursor.pos + len);
        cursor.pos += len;
        stack.push(slice);
        break;
      }
      case 0x8c: {
        // SHORT_BINUNICODE
        const len = buf[cursor.pos++];
        const s = buf.toString("utf-8", cursor.pos, cursor.pos + len);
        cursor.pos += len;
        stack.push(s);
        break;
      }
      case 0x58: {
        // BINUNICODE
        const len = buf.readUInt32LE(cursor.pos);
        cursor.pos += 4;
        const s = buf.toString("utf-8", cursor.pos, cursor.pos + len);
        cursor.pos += len;
        stack.push(s);
        break;
      }
      case 0x7d: // EMPTY_DICT
        stack.push({});
        break;
      case 0x5d: // EMPTY_LIST
        stack.push([]);
        break;
      case 0x29: // EMPTY_TUPLE
        stack.push([]);
        break;
      case 0x74: // TUPLE
        stack.push(popMark());
        break;
      case 0x85: // TUPLE1
        stack.push([stack.pop()]);
        break;
      case 0x86: {
        // TUPLE2
        const b = stack.pop();
        const a = stack.pop();
        stack.push([a, b]);
        break;
      }
      case 0x87: {
        // TUPLE3
        const c = stack.pop();
        const b = stack.pop();
        const a = stack.pop();
        stack.push([a, b, c]);
        break;
      }
      case 0x61: {
        // APPEND
        const v = stack.pop();
        (stack[stack.length - 1] as unknown[]).push(v);
        break;
      }
      case 0x65: {
        // APPENDS
        const items = popMark();
        const list = stack[stack.length - 1] as unknown[];
        for (const item of items) list.push(item);
        break;
      }
      case 0x73: {
        // SETITEM
        const val = stack.pop();
        const key = String(stack.pop());
        (stack[stack.length - 1] as Record<string, unknown>)[key] = val;
        break;
      }
      case 0x75: {
        // SETITEMS
        const items = popMark();
        const dict = stack[stack.length - 1] as Record<string, unknown>;
        for (let i = 0; i < items.length; i += 2) {
          dict[String(items[i])] = items[i + 1];
        }
        break;
      }
      case 0x94: // MEMOIZE
        memo.push(stack[stack.length - 1]);
        break;
      case 0x68: {
        // BINGET
        const idx = buf[cursor.pos++];
        stack.push(memo[idx]);
        break;
      }
      case 0x6a: {
        // LONG_BINGET
        const idx = buf.readUInt32LE(cursor.pos);
        cursor.pos += 4;
        stack.push(memo[idx]);
        break;
      }
      case 0x93: {
        // STACK_GLOBAL
        const name = String(stack.pop());
        const module = String(stack.pop());
        const g: GlobalRef = { __global: true, module, name };
        stack.push(g);
        break;
      }
      case 0x81: {
        // NEWOBJ
        const args = stack.pop() as unknown[];
        const cls = stack.pop() as GlobalRef;
        if (cls.module === "joblib.numpy_pickle" && cls.name === "NumpyArrayWrapper") {
          stack.push(new NumpyArrayWrapper());
        } else if (cls.module === "numpy" && cls.name === "dtype") {
          stack.push(new DtypeObj(args[0]));
        } else {
          stack.push(new GenericObj(`${cls.module}.${cls.name}`, args));
        }
        break;
      }
      case 0x52: {
        // REDUCE
        const args = stack.pop() as unknown[];
        const fn = stack.pop() as GlobalRef;
        if (fn.module === "numpy" && fn.name === "dtype") {
          stack.push(new DtypeObj(args[0]));
        } else {
          stack.push(new GenericObj(`${fn.module}.${fn.name}`, args));
        }
        break;
      }
      case 0x62: {
        // BUILD
        const state = stack.pop();
        const obj = stack[stack.length - 1];
        if (obj instanceof DtypeObj) {
          obj.setState(state);
        } else if (obj instanceof NumpyArrayWrapper) {
          const st = state as {
            dtype: DtypeObj;
            shape: number[];
            numpy_array_alignment_bytes?: number | null;
          };
          obj.dtype = st.dtype;
          obj.shape = st.shape;
          const align = st.numpy_array_alignment_bytes || 0;
          if (obj.dtype.kind === "O") {
            obj.data = unpickleStream(buf, cursor);
          } else {
            if (align) {
              const padLen = buf[cursor.pos++];
              if (padLen) cursor.pos += padLen;
            }
            let nbytes = obj.dtype.itemsize;
            for (const d of obj.shape) nbytes *= d;
            obj.raw = buf.subarray(cursor.pos, cursor.pos + nbytes);
            cursor.pos += nbytes;
          }
        } else if (obj instanceof GenericObj) {
          obj.setState(state);
        }
        break;
      }
      default:
        throw new Error(`Unsupported pickle opcode 0x${op.toString(16)} at offset ${cursor.pos - 1}`);
    }
  }
  throw new Error("Unexpected end of pickle stream before STOP opcode");
}

function loadJoblib(filePath: string): Record<string, unknown> {
  const compressed = fs.readFileSync(filePath);
  const raw = zlib.inflateSync(compressed);
  const res = unpickleStream(raw, { pos: 0 });
  return res as Record<string, unknown>;
}

function unpackFloats(naw: NumpyArrayWrapper): number[] {
  const n = Math.floor(naw.raw.length / 8);
  const out = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    out[i] = naw.raw.readDoubleLE(i * 8);
  }
  return out;
}

function extractR2(filePath: string): R2Bundle {
  const bundle = loadJoblib(filePath);
  const model = (bundle.model as GenericObj).state as Record<string, unknown>;
  const cal = (bundle.calibrator as GenericObj).state as Record<string, unknown>;
  const predictors = model._predictors as GenericObj[][];
  const trees: R2Node[][] = [];
  for (const predList of predictors) {
    const treeState = predList[0].state as Record<string, unknown>;
    const nodesRaw = (treeState.nodes as NumpyArrayWrapper).raw;
    const nNodes = Math.floor(nodesRaw.length / 56);
    const nodes: R2Node[] = new Array(nNodes);
    for (let i = 0; i < nNodes; i++) {
      const off = i * 56;
      // "<dIQdBIIdIBBBI" -> val(f64@0), cnt(u32@8), feat(u64@12), num_thr(f64@20), _ml(u8@28), l(u32@29), r(u32@33), _g(f64@37), _d(u32@45), is_leaf(u8@49)
      const val = nodesRaw.readDoubleLE(off);
      const cnt = nodesRaw.readUInt32LE(off + 8);
      const feat = Number(nodesRaw.readBigUInt64LE(off + 12));
      const numThr = nodesRaw.readDoubleLE(off + 20);
      const l = nodesRaw.readUInt32LE(off + 29);
      const r = nodesRaw.readUInt32LE(off + 33);
      const isLeaf = nodesRaw[off + 49];
      nodes[i] = [val, cnt, feat, numThr, l, r, isLeaf];
    }
    trees.push(nodes);
  }
  return {
    features: bundle.features as string[],
    t_low: Number(bundle.t_low),
    t_high: Number(bundle.t_high),
    decision_threshold: Number(bundle.decision_threshold),
    positive_class: Number(bundle.positive_class),
    score_kind: String(bundle.score_kind),
    calibration_method: String(bundle.calibration_method),
    trained_on: String(bundle.trained_on),
    model_params: bundle.model_params as Record<string, unknown>,
    versions: bundle.versions as Record<string, string>,
    baseline: (model._baseline_prediction as NumpyArrayWrapper).raw.readDoubleLE(0),
    calibrator: {
      coef: (cal.coef_ as NumpyArrayWrapper).raw.readDoubleLE(0),
      intercept: (cal.intercept_ as NumpyArrayWrapper).raw.readDoubleLE(0),
    },
    trees,
  };
}

function extractR1(filePath: string): R1Bundle {
  const bundle = loadJoblib(filePath);
  const model = (bundle.model as GenericObj).state as Record<string, unknown>;
  const cal = (bundle.calibrator as GenericObj).state as Record<string, unknown>;
  const estimators = model.estimators_ as GenericObj[];
  const trees: R1Node[][] = [];
  for (const est of estimators) {
    const estState = est.state as Record<string, unknown>;
    const tr = (estState.tree_ as GenericObj).state as Record<string, unknown>;
    const nodesRaw = (tr.nodes as NumpyArrayWrapper).raw;
    const valsRaw = (tr.values as NumpyArrayWrapper).raw;
    const nNodes = Math.floor(nodesRaw.length / 64);
    const nodes: R1Node[] = new Array(nNodes);
    for (let i = 0; i < nNodes; i++) {
      const off = i * 64;
      // "<qqqdqqdB7x" -> l(i64@0), r(i64@8), feat(i64@16), thr(f64@24)
      const l = Number(nodesRaw.readBigInt64LE(off));
      const r = Number(nodesRaw.readBigInt64LE(off + 8));
      const feat = Number(nodesRaw.readBigInt64LE(off + 16));
      const thr = nodesRaw.readDoubleLE(off + 24);
      const v1 = valsRaw.readDoubleLE(i * 16 + 8);
      nodes[i] = [l, r, feat, thr, v1];
    }
    trees.push(nodes);
  }
  return {
    features: bundle.features as string[],
    t_low: Number(bundle.t_low),
    t_high: Number(bundle.t_high),
    decision_threshold: Number(bundle.decision_threshold),
    positive_class: Number(bundle.positive_class),
    score_kind: String(bundle.score_kind),
    calibration_method: String(bundle.calibration_method),
    trained_on: String(bundle.trained_on),
    model_params: bundle.model_params as Record<string, unknown>,
    calibrator: {
      x: unpackFloats(cal.X_thresholds_ as NumpyArrayWrapper),
      y: unpackFloats(cal.y_thresholds_ as NumpyArrayWrapper),
    },
    trees,
  };
}

export function loadBundlesNative(modelDir: string): { R2: R2Bundle; R1: R1Bundle } {
  return {
    R2: extractR2(path.join(modelDir, "phishguard_R2_bundle.joblib")),
    R1: extractR1(path.join(modelDir, "phishguard_R1_bundle.joblib")),
  };
}
