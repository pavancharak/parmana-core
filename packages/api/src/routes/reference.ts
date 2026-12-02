import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { Router } from "express";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Read-only, single-page API reference for third parties who want the
 * complete spec at a glance (auditors, regulators, integration partners)
 * without an interactive "Try it out" surface -- that's GET
 * /documentation. Renders ReDoc against this same server's own
 * GET /openapi.yaml, so it is never out of sync with what /documentation
 * or the SDKs describe: one spec, three views.
 *
 * ReDoc is vendored, not loaded from a CDN. The file is pinned by name and
 * SHA-256, and the server refuses to send any other bytes. A deployment with
 * no outbound network access, or a browser that must not contact a third
 * party, can still render the page. See docs/site/vendor/redoc/README.md.
 */

const REDOC_FILE = "redoc.standalone.2.5.4.js";
const REDOC_SHA256 =
  "dcaf76612bc4a3fbcc923a8966dee2f6146a5f32e5ce1b6f02dd60cbbf89500b";
const REDOC_PATH = `/reference/${REDOC_FILE}`;

let cachedRedoc: Buffer | undefined;

function findRedocBundle(startDir: string): string {
  let current = startDir;

  while (true) {
    const candidate = join(
      current,
      "docs",
      "site",
      "vendor",
      "redoc",
      REDOC_FILE,
    );

    if (existsSync(candidate)) {
      return candidate;
    }

    const parent = dirname(current);

    if (parent === current) {
      throw new Error(
        `docs/site/vendor/redoc/${REDOC_FILE} not found in any parent directory.`,
      );
    }

    current = parent;
  }
}

/** The vendored bundle, or an error if its bytes are not the pinned ones. */
function redocBundle(): Buffer {
  if (cachedRedoc !== undefined) {
    return cachedRedoc;
  }

  const here = dirname(fileURLToPath(import.meta.url));
  const bytes = readFileSync(findRedocBundle(here));
  const digest = createHash("sha256").update(bytes).digest("hex");

  if (digest !== REDOC_SHA256) {
    throw new Error(
      `ReDoc bundle hash mismatch: expected ${REDOC_SHA256}, got ${digest}.`,
    );
  }

  cachedRedoc = bytes;
  return bytes;
}

const router = Router();

router.get("/", (_req, res) => {
  res.set({
    "Cache-Control": "public, max-age=3600",
    "X-Content-Type-Options": "nosniff",
  });

  res.type("html").send(`<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Parmana API Reference</title>
    <style>
      body {
        margin: 0;
        padding: 0;
      }
    </style>
  </head>
  <body>
    <redoc spec-url="/openapi.yaml"></redoc>
    <script src="${REDOC_PATH}"></script>
  </body>
</html>
`);
});

router.get(`/${REDOC_FILE}`, (_req, res, next) => {
  try {
    res.set({
      "Cache-Control": "public, max-age=31536000, immutable",
      "Content-Type": "application/javascript; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
    });
    res.send(redocBundle());
  } catch (error) {
    next(error);
  }
});

export default router;
