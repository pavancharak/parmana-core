import request from "supertest";
import { describe, expect, it } from "vitest";

import app from "../test-app.js";

/**
 * The whole server, with no outbound network. Run inside a network namespace that has no
 * outbound route (see docs/internal/designs/SELF-HOSTED-DEPLOYMENT.md, section 5). The
 * health check, the API document and the reference page must all answer from this process
 * alone, and the reference page must not point at a third-party host.
 */
describe("the server answers with no outbound network", () => {
  it("answers the health check", async () => {
    const response = await request(app).get("/health");
    expect(response.status).toBe(200);
  });

  it("serves the API document from this server", async () => {
    const response = await request(app).get("/openapi.yaml");
    expect(response.status).toBe(200);
  });

  it("serves the reference page with its script from this server", async () => {
    const response = await request(app).get("/reference");
    expect(response.status).toBe(200);
    expect(response.text).not.toContain("cdn.redoc.ly");
    expect(response.text).toContain(
      'src="/reference/redoc.standalone.2.5.4.js"',
    );
  });
});
