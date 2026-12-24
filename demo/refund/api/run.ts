/**
 * Vercel serverless function for the refund demo: POST /api/run with { amountInr, paymentId }.
 */
import type { IncomingMessage, ServerResponse } from "node:http";

import { runRefundFlow, validateInput } from "../flow.js";
import { readJsonBody } from "../server.js";

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  const json = (status: number, body: unknown) => {
    res.writeHead(status, {
      "content-type": "application/json",
      "cache-control": "no-store",
    });
    res.end(JSON.stringify(body));
  };

  if (req.method !== "POST") {
    res.setHeader("allow", "POST");
    return json(405, { error: "method_not_allowed" });
  }

  try {
    const input = await readJsonBody(req);
    const problem =
      input === undefined ? "body must be JSON" : validateInput(input);
    if (problem !== undefined) {
      return json(400, { error: problem });
    }
    return json(
      200,
      await runRefundFlow(input as { amountInr: number; paymentId: string }),
    );
  } catch (error) {
    console.error("demo run failed", error);
    return json(500, { error: "demo_run_failed" });
  }
}
