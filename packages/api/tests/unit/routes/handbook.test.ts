import request from "supertest";
import { describe, expect, it } from "vitest";

import { createApplication } from "../../../src/application.js";
import { createApp } from "../../../src/app.js";
import { createExecutionSystem } from "../../../src/bootstrap/createExecutionSystem.js";
import { createTrustedFacts } from "../../helpers/trusted-facts.js";

const trustedFacts = createTrustedFacts();

const PDF_URL = "https://parmana-api-real.vercel.app/parmana-handbook.pdf";

async function buildApp() {
  const executionSystem = await createExecutionSystem();
  const application = createApplication(
    executionSystem,
    undefined,
    undefined,
    undefined,
    trustedFacts.registry,
  );
  return createApp(application, { callerAuth: "disabled" });
}

describe("GET /handbook/download-leads", () => {
  it("redirects straight to the PDF with no email and no client JavaScript", async () => {
    const app = await buildApp();

    const response = await request(app).get("/handbook/download-leads");

    expect(response.status).toBe(302);
    expect(response.headers.location).toBe(PDF_URL);
  });

  it("still redirects when an email is passed, because nothing is recorded", async () => {
    const app = await buildApp();

    const response = await request(app).get(
      "/handbook/download-leads?email=reader@example.com",
    );

    expect(response.status).toBe(302);
    expect(response.headers.location).toBe(PDF_URL);
  });
});

describe("POST /handbook/download-leads", () => {
  it("returns the download URL with no body and no credential", async () => {
    const app = await buildApp();

    const response = await request(app).post("/handbook/download-leads");

    expect(response.status).toBe(201);
    expect(response.body.downloadUrl).toBe(PDF_URL);
  });
});
