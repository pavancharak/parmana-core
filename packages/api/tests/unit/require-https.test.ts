import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createRequireHttpsMiddleware } from "../../src/middleware/require-https.js";

function buildApp() {
  const app = express();
  app.set("trust proxy", 1);
  app.use(createRequireHttpsMiddleware());
  app.get("/health", (_req, res) => res.json({ ok: true }));
  app.get("/api/thing", (_req, res) => res.json({ ok: true }));
  return app;
}

describe("require https", () => {
  it("refuses a plain HTTP request", async () => {
    const res = await request(buildApp()).get("/api/thing");
    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: "https required" });
  });

  it("accepts a request the proxy reports as HTTPS", async () => {
    const res = await request(buildApp())
      .get("/api/thing")
      .set("X-Forwarded-Proto", "https");
    expect(res.status).toBe(200);
  });

  it("keeps the health probe open over plain HTTP", async () => {
    const res = await request(buildApp()).get("/health");
    expect(res.status).toBe(200);
  });
});
