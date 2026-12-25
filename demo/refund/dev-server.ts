/**
 * Local development server for the AC-15 refund demo. Not deployed: Vercel uses api/run.ts.
 *
 *   GET  /          the page
 *   POST /api/run   runs the flow for { amountInr, paymentId }
 *   GET  /healthz   liveness
 *
 * The same POST /api/run is served by demo/refund/api/run.ts on Vercel.
 */
import {
  createServer,
  type ServerResponse,
} from "node:http";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { runRefundFlow, validateInput } from "./flow.js";
import { readJsonBody } from "./body.js";

const here = dirname(fileURLToPath(import.meta.url));

function send(
  res: ServerResponse,
  status: number,
  type: string,
  body: string,
): void {
  res.writeHead(status, { "content-type": type, "cache-control": "no-store" });
  res.end(body);
}

export function createDemoServer() {
  const page = readFileSync(join(here, "index.html"), "utf8");

  return createServer(async (req, res) => {
    try {
      if (req.method === "GET" && req.url === "/") {
        return send(res, 200, "text/html; charset=utf-8", page);
      }
      if (req.method === "GET" && req.url === "/healthz") {
        return send(res, 200, "application/json", JSON.stringify({ ok: true }));
      }
      if (req.method === "POST" && req.url === "/api/run") {
        const input = await readJsonBody(req);
        const problem =
          input === undefined ? "body must be JSON" : validateInput(input);
        if (problem !== undefined) {
          return send(
            res,
            400,
            "application/json",
            JSON.stringify({ error: problem }),
          );
        }
        const result = await runRefundFlow(
          input as { amountInr: number; paymentId: string },
        );
        return send(res, 200, "application/json", JSON.stringify(result));
      }
      return send(
        res,
        404,
        "application/json",
        JSON.stringify({ error: "not_found" }),
      );
    } catch (error) {
      console.error("demo run failed", error);
      return send(
        res,
        500,
        "application/json",
        JSON.stringify({ error: "demo_run_failed" }),
      );
    }
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT ?? 3000);
  createDemoServer().listen(port, () => {
    console.log(`Refund demo listening on http://localhost:${port}`);
  });
}
