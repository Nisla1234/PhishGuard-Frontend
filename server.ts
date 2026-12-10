import fs from "node:fs";
import path from "node:path";
import express, { type NextFunction, type Request, type Response } from "express";
import { EXAMPLES, PhishGuardEngine } from "./server/engine";
import { InvalidURL, MAX_URL_LENGTH } from "./server/features";

const PORT = Number(process.env.PORT || "3000");
const IS_PROD = process.env.NODE_ENV === "production";
const ROOT_DIR = process.cwd();
const FRONTEND_DIR = path.resolve(ROOT_DIR, "frontend");
const DIST_DIR = path.resolve(FRONTEND_DIR, "dist");

async function start() {
  const app = express();
  const engine = new PhishGuardEngine();

  app.use(express.json({ limit: "8kb" }));

  // Security headers matching FastAPI middleware
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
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

  // Register API router under /api and also direct endpoints
  const apiRouter = express.Router();
  apiRouter.use((_req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    next();
  });

  apiRouter.get("/health", (_req, res) => {
    res.json(engine.health());
  });

  apiRouter.get("/examples", (_req, res) => {
    res.json(EXAMPLES);
  });

  apiRouter.get("/research-summary", (_req, res) => {
    res.json(engine.researchSummary);
  });

  apiRouter.get("/model-info", (_req, res) => {
    res.json(engine.modelInfo());
  });

  apiRouter.post("/predict", (req, res) => {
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
      const out = engine.predict(rawUrl, includeComparison, includeExplanation);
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
  // Also expose direct backend endpoints without colliding with frontend SPA routes
  app.get("/health", (_req, res) => res.json(engine.health()));
  app.get("/examples", (_req, res) => res.json(EXAMPLES));
  app.get("/research-summary", (_req, res) => res.json(engine.researchSummary));
  app.get("/model-info", (_req, res) => res.json(engine.modelInfo()));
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
