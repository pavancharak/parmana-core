import { describe, expect, it } from "vitest";
import request from "supertest";

import app from "../test-app.js";

/**
 * GET /reference serves a read-only ReDoc page against this server's own
 * GET /openapi.yaml, exempt from caller authentication for the same
 * reason GET /documentation is, see packages/api/src/routes/reference.ts.
 */
describe("GET /reference", () => {
  it("returns 200 with an HTML page that points ReDoc at /openapi.yaml", async () => {
    const response = await request(app).get("/reference");

    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toMatch(/text\/html/);
    expect(response.text).toContain('spec-url="/openapi.yaml"');
  });
});

describe("GET /reference, vendored ReDoc", () => {
  it("does not load ReDoc from a third-party CDN", async () => {
    const response = await request(app).get("/reference");

    expect(response.text).not.toContain("cdn.redoc.ly");
    expect(response.text).toContain(
      'src="/reference/redoc.standalone.2.5.4.js"',
    );
  });

  it("serves the pinned ReDoc bundle from this server, with its hash intact", async () => {
    const { createHash } = await import("node:crypto");
    const response = await request(app)
      .get("/reference/redoc.standalone.2.5.4.js")
      .buffer(true)
      .parse((res, callback) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("end", () => callback(null, Buffer.concat(chunks)));
      });

    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toMatch(/javascript/);
    const digest = createHash("sha256")
      .update(response.body as Buffer)
      .digest("hex");
    expect(digest).toBe(
      "dcaf76612bc4a3fbcc923a8966dee2f6146a5f32e5ce1b6f02dd60cbbf89500b",
    );
  });
});
