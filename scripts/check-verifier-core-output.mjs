#!/usr/bin/env node
// Checks that parmana-verifier accepts the records this repository signs today.
//
// Usage: node scripts/check-verifier-core-output.mjs <parmana-verifier checkout> <core-out-dir>
//
// <core-out-dir> is written by scripts/generate-verifier-vectors.ts (record.json and trust.json).
// The script:
//   1. makes an ephemeral Ed25519 trust anchor and signs trust.json with it (decision D30),
//      so the signed trust path is what gets tested;
//   2. runs the verifier's bin/parmana-verify.mjs on record.json: exit 0 and valid: true;
//   3. runs it on a copy of record.json with one character changed: exit 1 and valid: false.
// Nothing is written into either repository. Temporary files are removed.

import { spawnSync } from "node:child_process";
import { generateKeyPairSync, sign } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const [verifierDir, coreOutDir] = process.argv
  .slice(2)
  .map((p) => resolve(p ?? ""));
if (!process.argv[2] || !process.argv[3]) {
  console.error(
    "usage: check-verifier-core-output.mjs <parmana-verifier checkout> <core-out-dir>",
  );
  process.exit(2);
}

const cli = join(verifierDir, "bin", "parmana-verify.mjs");
if (!existsSync(cli)) {
  console.error(
    `no verifier CLI at ${cli}. Pass the root of a parmana-verifier checkout.`,
  );
  process.exit(2);
}
const work = mkdtempSync(join(tmpdir(), "verifier-core-output-"));
let failures = 0;

function run(args) {
  return spawnSync(process.execPath, [cli, ...args], { encoding: "utf8" });
}

function expect(label, result, wantExit, wantValid) {
  const lines = (result.stdout || "").trim().split("\n");
  let valid;
  try {
    valid = JSON.parse(lines.at(-1)).valid;
  } catch {
    valid = undefined;
  }
  const ok = result.status === wantExit && valid === wantValid;
  console.log(
    `${ok ? "ok  " : "FAIL"} ${label}: exit ${result.status}, valid ${valid}`,
  );
  if (!ok) {
    failures += 1;
    console.log(result.stderr || result.stdout);
  }
}

try {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const anchor = join(work, "anchor.pub.pem");
  const trust = join(work, "trust.json");
  const record = join(work, "record.json");
  const tampered = join(work, "record-tampered.json");

  writeFileSync(anchor, publicKey.export({ type: "spki", format: "pem" }));
  copyFileSync(join(coreOutDir, "trust.json"), trust);
  copyFileSync(join(coreOutDir, "record.json"), record);
  writeFileSync(`${trust}.sig`, sign(null, readFileSync(trust), privateKey));

  expect(
    "core record verifies with a signed trust file",
    run([record, trust, "--trust-anchor", anchor]),
    0,
    true,
  );

  const body = readFileSync(record, "utf8");
  const changed = body.replace(/"([a-zA-Z]{3,})"/, (_m, s) => `"${s}x"`);
  if (changed === body) {
    throw new Error("no string found to tamper with in record.json");
  }
  writeFileSync(tampered, changed);
  expect(
    "tampered core record is refused",
    run([tampered, trust, "--trust-anchor", anchor]),
    1,
    false,
  );
} finally {
  rmSync(work, { recursive: true, force: true });
}

if (failures > 0) {
  console.error(`${failures} check(s) failed`);
  process.exit(1);
}
console.log("verifier accepts core output");
