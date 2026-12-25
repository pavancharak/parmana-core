import type { IncomingMessage } from "node:http";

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
