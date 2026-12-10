import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import type { NextFunction, Request, Response } from "express";
import { EXAMPLES, PhishGuardEngine } from "./server/engine.ts";
import { InvalidURL, MAX_URL_LENGTH } from "./server/features.ts";

const ROOT_DIR = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND_DIR = path.resolve(ROOT_DIR, "frontend");
const DIST_DIR = path.resolve(FRONTEND_DIR, "dist");
const NGINX_PORT = process.env.NGINX_PORT;
const ENV_PORT = process.env.PORT;
const PORT = Number(
  NGINX_PORT && ENV_PORT === NGINX_PORT
    ? process.env.DEFAULT_APP_PORT || "3000"
    : ENV_PORT || process.env.DEFAULT_APP_PORT || "3000",
);
const HAS_DIST = fs.existsSync(path.join(DIST_DIR, "index.html"));
const IS_PROD =
  process.env.NODE_ENV === "production" ||
  process.env.npm_lifecycle_event === "start" ||
  (!process.argv.some((arg) => arg.includes("tsx")) && HAS_DIST);

async function start() {
  const app = express();

  let engine: PhishGuardEngine | null = null;
  let loadError: string | null = null;
  try {
    engine = new PhishGuardEngine();
    console.log(
      `PhishGuard models loaded (R2: ${engine.r2.trees.length} trees, R1: ${engine.r1.trees.length} trees, integrity_verified=${engine.integrityVerified})`,
    );
  } catch (err) {
    loadError = err instanceof Error ? err.message : String(err);
    console.error("Model failed to load:", loadError);
  }

  app.use(express.json({ limit: "8kb" }));

  // Security & CORS headers matching FastAPI middleware
  app.use((req: Request, res: Response, next: NextFunction) => {
    const origin = req.headers.origin;
    if (origin) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type");
      res.setHeader("Access-Control-Max-Age", "600");
    }
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }
    next();
  });

  // Malformed JSON or oversized payload error handler
  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (err && typeof err === "object" && "status" in err && (err as { status: number }).status === 413) {
      res.status(413).json({ detail: "Request body is too large." });
      return;
    }
    if (err instanceof SyntaxError) {
      res.status(422).json({
        detail: 'The request is not in the expected format: {"url": "https://example.com"}.',
      });
      return;
    }
    next(err);
  });

  const requireEngine = (): PhishGuardEngine | null => engine;

  const apiRouter = express.Router();
  apiRouter.use((_req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    next();
  });

  apiRouter.get("/health", (_req, res) => {
    const e = requireEngine();
    if (!e) {
      res.json({
        status: "degraded",
        model_loaded: false,
        model_name: "unavailable",
        model_version: "1.0.0",
        feature_count: 0,
        comparison_model_loaded: false,
        integrity_verified: false,
        explanations_available: false,
        error: loadError ?? undefined,
      });
      return;
    }
    res.json(e.health());
  });

  apiRouter.get("/examples", (_req, res) => {
    res.json(EXAMPLES);
  });

  apiRouter.get("/research-summary", (_req, res) => {
    const e = requireEngine();
    if (!e) {
      res.status(503).json({ detail: "The model is not available. Check /health." });
      return;
    }
    res.json(e.researchSummary);
  });

  apiRouter.get("/model-info", (_req, res) => {
    const e = requireEngine();
    if (!e) {
      res.status(503).json({ detail: "The model is not available. Check /health." });
      return;
    }
    res.json(e.modelInfo());
  });

  apiRouter.post("/predict", (req, res) => {
    const e = requireEngine();
    if (!e) {
      res.status(503).json({ detail: "The model is not available. Check /health." });
      return;
    }
    const body = req.body as Record<string, unknown> | undefined;
    if (!body || typeof body !== "object" || !("url" in body)) {
      res.status(422).json({
        detail: 'The request is not in the expected format: {"url": "https://example.com"}.',
      });
      return;
    }
    const rawUrl = body.url;
    if (typeof rawUrl !== "string") {
      res.status(422).json({ detail: "Send the URL as text in the 'url' field." });
      return;
    }
    if (rawUrl.length === 0) {
      res.status(422).json({ detail: "Enter a URL to analyse." });
      return;
    }
    if (rawUrl.length > MAX_URL_LENGTH) {
      res.status(422).json({
        detail: `This URL is longer than ${MAX_URL_LENGTH} characters, the maximum PhishGuard accepts.`,
      });
      return;
    }
    const includeComparison = body.include_comparison !== false;
    const includeExplanation = body.include_explanation !== false;
    try {
      const out = e.predict(rawUrl, includeComparison, includeExplanation);
      res.json(out);
    } catch (exc) {
      if (exc instanceof InvalidURL) {
        res.status(422).json({ detail: exc.message });
        return;
      }
      console.error("Prediction failed", exc);
      res
        .status(500)
        .json({ detail: "The model could not analyse this URL. Try a different URL." });
    }
  });

  app.use("/api", apiRouter);
  // Direct endpoints mirrored for compatibility with direct API callers
  app.get("/health", (req, res, next) => {
    req.url = "/health";
    apiRouter(req, res, next);
  });
  app.get("/examples", (req, res, next) => {
    req.url = "/examples";
    apiRouter(req, res, next);
  });
  app.get("/research-summary", (req, res, next) => {
    req.url = "/research-summary";
    apiRouter(req, res, next);
  });
  app.get("/model-info", (req, res, next) => {
    req.url = "/model-info";
    apiRouter(req, res, next);
  });
  app.post("/predict", (req, res, next) => {
    req.url = "/predict";
    apiRouter(req, res, next);
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      configFile: path.resolve(FRONTEND_DIR, "vite.config.ts"),
      root: FRONTEND_DIR,
      server: { middlewareMode: true, hmr: false },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(DIST_DIR));
    app.get("/{*splat}", (_req, res) => {
      const indexHtml = path.join(DIST_DIR, "index.html");
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send("Build not found. Run npm run build first.");
      }
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`PhishGuard server listening on http://0.0.0.0:${PORT}`);
  });
}

start().catch((err) => {
  console.error("Failed to start PhishGuard server:", err);
  process.exit(1);
});
