import "dotenv/config";

import { spawn } from "node:child_process";
import { generateKeyPairSync } from "node:crypto";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const root = path.resolve(__dirname, "..");

//
// examples/tutorials/09-rest-api is intentionally excluded: it
// POSTs to a live Parmana API server at PARMANA_API_URL /
// http://localhost:3000, which this runner does not start. Run it individually with a server already up — see
// examples/tutorials/09-rest-api/README.md.
//
const examples = [
  "examples/tutorials/01-hello-world/run.ts",
  "examples/tutorials/02-policy-evaluation/run.ts",
  "examples/tutorials/03-runtime-execution/run.ts",
  "examples/tutorials/04-policy-router/run.ts",
  "examples/tutorials/05-verification/run.ts",
  "examples/tutorials/06-replay/run.ts",
  "examples/tutorials/07-receipt-generation/run.ts",
  "examples/tutorials/08-human-approval/run.ts",
  "examples/tutorials/10-end-to-end/run.ts",
  "examples/tutorials/11-execution-authorization/run.ts",
  "examples/tutorials/12-envelope-verification/run.ts",
  "examples/tutorials/13-post-quantum-signatures/run.ts",
  "examples/tutorials/14-custom-policy/run.ts",
  "examples/tutorials/15-custom-runtime-component/run.ts",
  "examples/tutorials/16-runtime-pipeline/run.ts",
  "examples/tutorials/17-multi-policy-routing/run.ts",
  "examples/tutorials/18-runtime-hooks/run.ts",
  "examples/tutorials/19-runtime-composition/run.ts",
  "examples/tutorials/20-batch-execution/run.ts",
  "examples/tutorials/21-partial-failure-handling/run.ts",
  "examples/tutorials/22-idempotent-execution/run.ts",
  "examples/tutorials/23-production-deployment/run.ts",
  "examples/tutorials/24-sdk-integration-patterns/run.ts",
  "examples/tutorials/25-execution-permit-generation/run.ts",
  "examples/tutorials/26-execution-authorization-verification/run.ts",
  "examples/tutorials/27-authorization-expiration/run.ts",
  "examples/tutorials/28-envelope-replay-detection/run.ts",
  "examples/tutorials/29-authorization-tampering/run.ts",
  "examples/tutorials/30-policy-version-pinning/run.ts",
  "examples/tutorials/31-authorization-binding/run.ts",
  "examples/tutorials/32-execution-pipeline/run.ts",
  "examples/tutorials/33-execution-boundary/run.ts",
  "examples/tutorials/34-execution-gateway/run.ts",
  "examples/tutorials/35-replay-attack/run.ts",
  "examples/tutorials/36-parameter-tampering/run.ts",
  "examples/tutorials/37-action-substitution/run.ts",
  "examples/tutorials/38-target-substitution/run.ts",
  "examples/tutorials/39-policy-substitution/run.ts",
  "examples/tutorials/40-signature-forgery/run.ts",
  "examples/tutorials/41-expired-authorization/run.ts",
  "examples/tutorials/42-nonce-reuse/run.ts",
  "examples/tutorials/43-stolen-authorization/run.ts",
  "examples/tutorials/44-direct-api-bypass/run.ts",
  "examples/tutorials/45-connector-bypass/run.ts",
  "examples/tutorials/46-toctou-protection/run.ts",
  "examples/tutorials/47-canonical-json/run.ts",
  "examples/tutorials/48-deterministic-hashing/run.ts",
  "examples/tutorials/49-detached-signatures/run.ts",
  "examples/tutorials/50-ed25519/run.ts",

  "examples/tutorials/53-execution-permit/run.ts",
  "examples/tutorials/54-execution-receipt/run.ts",
  "examples/tutorials/55-execution-receipt-verification/run.ts",
  "examples/tutorials/56-complete-execution-flow/run.ts",
  "examples/tutorials/51-dilithium3/run.ts",
  "examples/tutorials/52-hybrid-signatures/run.ts",
  "examples/tutorials/57-credential-isolation/run.ts",
  "examples/tutorials/58-session-credentials/run.ts",
  "examples/tutorials/59-secure-connectors/run.ts",
  "examples/tutorials/60-end-to-end-enterprise-execution/run.ts",
  "examples/tutorials/62-signal-intent-binding/run.ts",
  "examples/tutorials/73-refusal-records/run.ts",
  "examples/tutorials/74-refusal-record-fail-open/run.ts",
  "examples/tutorials/75-signed-audit-events/run.ts",
  "examples/tutorials/76-caller-principal-scoping/run.ts",
  "examples/tutorials/77-caller-ownership-scoping/run.ts",
  "examples/tutorials/78-duplicate-transaction-race/run.ts",
  "examples/tutorials/79-storage-backend-selection/run.ts",
  "examples/tutorials/80-fail-closed-config-validation/run.ts",
  "examples/tutorials/81-connector-execution-gateway/run.ts",
  "examples/tutorials/84-caller-authentication/run.ts",
  "examples/tutorials/86-gateway-attestation/run.ts",
  "examples/tutorials/87-key-provider-path-traversal/run.ts",
  "examples/tutorials/88-malformed-request-handling/run.ts",
  "examples/tutorials/89-readiness-probe/run.ts",
  "examples/tutorials/90-openapi-self-description/run.ts",
  "examples/tutorials/91-graceful-shutdown/run.ts",
  "examples/tutorials/92-public-api-boundary/run.ts",
  "examples/tutorials/93-trust-record-ordering/run.ts",
  "examples/tutorials/94-sdk-http-transport/run.ts",
  "examples/tutorials/95-approval-verifier-generic/run.ts",
  "examples/tutorials/97-execution-chain-integrity/run.ts",
  "examples/tutorials/98-signal-freshness-enforcement/run.ts",
  "examples/tutorials/99-key-algorithm-binding-guard/run.ts",
  "examples/tutorials/100-authorization-caller-type-agnostic/run.ts",
  "examples/tutorials/101-fail-closed-caller-audit-writes/run.ts",
  "examples/tutorials/102-distinguishable-http-status/run.ts",
  "examples/tutorials/103-policy-governance-maker-checker/run.ts",
  "examples/tutorials/104-policy-governance-execution-verification/run.ts",
  "examples/tutorials/105-tenant-key-isolation/run.ts",
  "examples/tutorials/106-api-key-issuance/run.ts",
  "examples/tutorials/107-offline-verification/run.ts",
  "examples/tutorials/108-public-key-discovery/run.ts",
  "examples/tutorials/109-durable-evidence-key-rotation/run.ts",
  "examples/tutorials/110-hybrid-signature-downgrade-protection/run.ts",
  "examples/tutorials/112-policy-freshness-at-execution/run.ts",
  "examples/tutorials/113-kms-key-id-resolution/run.ts",
  "examples/tutorials/114-signing-verification-key-agreement/run.ts",
  "examples/tutorials/115-per-limiter-rate-limit-stores/run.ts",
  "examples/tutorials/116-supabase-policy-repository/run.ts",
  "examples/tutorials/117-maker-checker-one-shot-scripts/run.ts",
  "examples/tutorials/119-human-approval-for-one-action/run.ts",
  "examples/tutorials/120-no-action-without-approval/run.ts",
  "examples/tutorials/123-external-connector/run.ts",
  "examples/tutorials/124-kill-switch-trip-and-refuse/run.ts",
  "examples/tutorials/125-kill-switch-two-person-reset/run.ts",
  "examples/tutorials/126-kill-switch-probe/run.ts",
  "examples/tutorials/127-checker-scope/run.ts",
  "examples/tutorials/128-nbfc-loan-disbursement/run.ts",
  "examples/tutorials/129-payment-refund-stand-in-source/run.ts",
  "examples/tutorials/130-rate-limiting/run.ts",
  "examples/tutorials/131-configuration-and-bootstrapping/run.ts",
  "examples/scenarios/expense-approval/run.ts",
  "examples/scenarios/purchase-order/run.ts",
  "examples/04-verified-execution/run.ts",
  "examples/05-inbound-decision/run.ts",
  "examples/06-inbound-outcome/run.ts",
  "examples/07-inbound-refund-flow/run.ts",
  "examples/08-execution-intent/run.ts",
  "examples/09-per-agent-authority/run.ts",
];

//
// A fresh clone has no .env and no keys/, and most examples refuse to
// start without a policy directory, a storage mode and signing keys.
// So the runner fills in local, offline defaults for anything that is
// not already set. Values from the environment or from .env (loaded
// above, before these defaults) always win, so an existing setup runs
// exactly as before.
//
const LOCAL_DEFAULTS: Record<string, string> = {
  PARMANA_POLICY_DIR: "./policies",
  PARMANA_STORAGE: "memory",
  KEY_PROVIDER: "local",
  PRIMARY_SIGNATURE_PROVIDER: "ed25519",
  // The examples run in local mode (localMode.ts): they set NODE_ENV=test
  // themselves and rely on the test-fixture connector, which is registered
  // only in local mode.
  PARMANA_LOCAL_MODE: "true",
};

// Examples that approve a fixture policy start with its folder, not the live one.
const EXAMPLE_POLICY_DIR: Record<string, string> = {
  "examples/tutorials/77-caller-ownership-scoping/run.ts":
    "./fixtures/policies",
};

const appliedDefaults: string[] = [];

for (const [name, value] of Object.entries(LOCAL_DEFAULTS)) {
  if (!process.env[name]) {
    process.env[name] = value;
    appliedDefaults.push(`${name}=${value}`);
  }
}

//
// Every key id an example may sign with by default. "signal-verifier" signs
// the read-only fetches (see .env.example).
//
const EXAMPLE_KEY_IDS = ["default", "gateway", "signal-verifier"];

//
// Sign with throwaway Ed25519 keys in a temp directory that is deleted
// afterwards, unless PARMANA_KEY_DIR already holds every example key. If any
// one of them is missing (for example signal-verifier), the whole set is
// generated throwaway, so no example runs with a half-complete key directory.
// A key directory named by .env but empty (or missing) is replaced, never
// written into. Never writes into ./keys.
//
let throwawayKeyDir: string | undefined;

const configuredKeyDir = process.env.PARMANA_KEY_DIR;
const missingExampleKeys =
  configuredKeyDir === undefined
    ? EXAMPLE_KEY_IDS
    : EXAMPLE_KEY_IDS.filter(
        (keyId) =>
          !existsSync(path.join(configuredKeyDir, `${keyId}.private.pem`)) ||
          !existsSync(path.join(configuredKeyDir, `${keyId}.public.pem`)),
      );

if (missingExampleKeys.length > 0) {
  throwawayKeyDir = mkdtempSync(path.join(tmpdir(), "parmana-example-keys-"));

  for (const keyId of EXAMPLE_KEY_IDS) {
    const { privateKey, publicKey } = generateKeyPairSync("ed25519");

    writeFileSync(
      path.join(throwawayKeyDir, `${keyId}.private.pem`),
      privateKey.export({ format: "pem", type: "pkcs8" }),
    );
    writeFileSync(
      path.join(throwawayKeyDir, `${keyId}.public.pem`),
      publicKey.export({ format: "pem", type: "spki" }),
    );
  }

  process.env.PARMANA_KEY_DIR = throwawayKeyDir;
  appliedDefaults.push(
    configuredKeyDir === undefined
      ? `PARMANA_KEY_DIR=<throwaway keys in ${throwawayKeyDir}>`
      : `PARMANA_KEY_DIR=<throwaway keys in ${throwawayKeyDir}; ${configuredKeyDir} is missing ${missingExampleKeys.join(", ")}>`,
  );
}

//
// Policy approvals verify against the reviewed registry. The examples sign their approvals
// with the default key in PARMANA_KEY_DIR, so the test-only override points at that key.
// The override is honoured only with NODE_ENV=test, which the examples set in local mode.
// Both branches above leave default.public.pem in the key directory.
//
const approvalKeyDir = process.env.PARMANA_KEY_DIR;
if (approvalKeyDir !== undefined) {
  const approvalDir = mkdtempSync(
    path.join(tmpdir(), "parmana-example-approval-keys-"),
  );
  const approvalFile = path.join(approvalDir, "policy-approval-keys.json");
  writeFileSync(
    approvalFile,
    JSON.stringify({
      default: [
        readFileSync(path.join(approvalKeyDir, "default.public.pem"), "utf8"),
      ],
    }),
  );
  // Each example runs with NODE_ENV=test (see run() below), which the override requires.
  process.env.PARMANA_POLICY_APPROVAL_KEYS_FILE = approvalFile;
  process.on("exit", () =>
    rmSync(approvalDir, { recursive: true, force: true }),
  );
}

async function run(example: string): Promise<void> {
  console.log();
  console.log("============================================================");
  console.log(`Running ${example}`);
  console.log("============================================================");
  console.log();

  await new Promise<void>((resolve, reject) => {
    // The runner owns each example's NODE_ENV. Local mode (LOCAL_DEFAULTS) and the
    // approval-key override both need NODE_ENV=test, so a developer's shell value
    // (for example development or production) must not reach the examples.
    // An example that approves a fixture policy starts with its policy folder set.
    const exampleEnv: NodeJS.ProcessEnv = {
      ...process.env,
      NODE_ENV: "test",
      ...(EXAMPLE_POLICY_DIR[example]
        ? { PARMANA_POLICY_DIR: EXAMPLE_POLICY_DIR[example] }
        : {}),
    };
    const child = spawn(
      process.execPath,
      ["./node_modules/tsx/dist/cli.mjs", path.join(root, example)],
      {
        cwd: root,
        env: exampleEnv,
        stdio: "inherit",
      },
    );

    child.on("error", reject);

    child.on("exit", (code) => {
      if (code === 0) {
        console.log(`✓ ${example} completed.`);
        resolve();
      } else {
        reject(new Error(`${example} failed with exit code ${code}.`));
      }
    });
  });
}

async function main(): Promise<void> {
  console.log();
  console.log("============================================================");
  console.log("Parmana Example Runner");
  console.log("============================================================");

  if (appliedDefaults.length > 0) {
    console.log();
    console.log("Not set in the environment or .env, so using local defaults:");
    for (const entry of appliedDefaults) console.log(`  ${entry}`);
  }

  // Names given on the command line select examples whose path contains them, so
  // `npm run examples -- expense-approval` runs only that example. No names runs all of them.
  const requested = process.argv.slice(2);
  const selected =
    requested.length === 0
      ? examples
      : examples.filter((example) =>
          requested.some((name) => example.includes(name)),
        );
  if (requested.length > 0 && selected.length === 0) {
    console.error(`No example matches: ${requested.join(", ")}`);
    process.exit(1);
  }

  for (const example of selected) {
    await run(example);
  }

  console.log();
  console.log("============================================================");
  console.log("✓ All Parmana examples completed successfully.");
  console.log("============================================================");
}

main()
  .catch((error) => {
    console.error();
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => {
    if (throwawayKeyDir) {
      rmSync(throwawayKeyDir, { recursive: true, force: true });
    }
  });
