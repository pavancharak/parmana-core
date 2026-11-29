import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createSecurityHeadersMiddleware } from "../../src/middleware/security-headers.js";

function buildApp() {
  const app = express();
  app.disable("x-powered-by");
  app.use(createSecurityHeadersMiddleware());
  app.get("/api/thing", (_req, res) => res.json({ ok: true }));
  app.get("/documentation", (_req, res) =>
    res.type("html").send("<html></html>"),
  );
  app.get("/documentation/guide", (_req, res) =>
    res.type("html").send("<html></html>"),
  );
  return app;
}

describe("security headers", () => {
  it("sets the standard headers on JSON responses", async () => {
    const res = await request(buildApp()).get("/api/thing");
    expect(res.status).toBe(200);
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["x-frame-options"]).toBe("DENY");
    expect(res.headers["referrer-policy"]).toBe("no-referrer");
    expect(res.headers["strict-transport-security"]).toContain(
      "max-age=31536000",
    );
    expect(res.headers["content-security-policy"]).toBe(
      "default-src 'none'; frame-ancestors 'none'",
    );
    expect(res.headers["x-powered-by"]).toBeUndefined();
  });

  it("does not apply the strict policy to the HTML reference pages", async () => {
    const res = await request(buildApp()).get("/documentation/guide");
    expect(res.headers["x-frame-options"]).toBe("DENY");
    expect(res.headers["content-security-policy"]).toBeUndefined();
  });
});
