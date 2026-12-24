/**
 * Local server for the AC-15 refund demo.
 *
 *   GET  /          the page
 *   POST /api/run   runs the flow for { amountInr, paymentId }
 *   GET  /healthz   liveness
 *
 * The same POST /api/run is served by demo/refund/api/run.ts on Vercel.
 */
import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { runRefundFlow, validateInput } from "./flow.js";

const here = dirname(fileURLToPath(import.meta.url));

/** Reads a JSON body of at most 1 KB. Returns undefined when the body is not valid JSON. */
export function readJsonBody(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > 1024) {
        reject(new Error("body_too_large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        resolve(
          chunks.length === 0
            ? {}
            : JSON.parse(Buffer.concat(chunks).toString("utf8")),
        );
      } catch {
        resolve(undefined);
      }
    });
    req.on("error", reject);
  });
}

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
