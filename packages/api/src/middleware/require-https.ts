import type { NextFunction, Request, Response } from "express";

/**
 * Refuses plain-HTTP requests, so API keys and records never travel in
 * clear text.
 *
 * The app trusts exactly one proxy hop (app.set("trust proxy", 1)), so
 * req.secure reflects the original client's scheme, not the proxy's
 * connection to this process. Health and readiness probes are exempt:
 * an orchestrator on a private network may call them over plain HTTP.
 *
 * Enabled by default when the server starts (PARMANA_REQUIRE_HTTPS, see
 * startServer.ts). Local development sets PARMANA_REQUIRE_HTTPS=false.
 */

const PROBE_PATHS = new Set(["/health", "/ready"]);

export function createRequireHttpsMiddleware() {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (req.secure || PROBE_PATHS.has(req.path)) {
      next();
      return;
    }

    res.status(403).json({ error: "https required" });
  };
}
