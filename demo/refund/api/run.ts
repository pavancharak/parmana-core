/**
 * Vercel serverless function for the refund demo: POST /api/run.
 * Runs the same flow as server.ts (runRefundFlow) and returns the steps as JSON.
 */
import type { IncomingMessage, ServerResponse } from "node:http";

import { runRefundFlow } from "../server.js";

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  if (req.method !== "POST") {
    res.writeHead(405, { "content-type": "application/json", allow: "POST" });
    res.end(JSON.stringify({ error: "method_not_allowed" }));
    return;
  }

  try {
    const result = await runRefundFlow();
    res.writeHead(200, {
      "content-type": "application/json",
      "cache-control": "no-store",
    });
    res.end(JSON.stringify(result, null, 2));
  } catch (error) {
    console.error("demo run failed", error);
    res.writeHead(500, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: "demo_run_failed" }));
  }
}
