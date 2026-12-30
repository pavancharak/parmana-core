import { currentSigningKeyId, SignerBootstrap } from "@parmana/crypto";

/**
 * The public key of the local test signer, pinned under the keyId the tests sign with.
 *
 * Production verifies against the reviewed registry (governance/policy-approval-keys.json).
 * Tests pass these pins in explicitly, so they verify what they sign without touching the
 * production registry.
 */
async function readLocalApprovalKeyPins(): Promise<
  Readonly<Record<string, string>>
> {
  const keyId = currentSigningKeyId();
  const signer = await SignerBootstrap.create();
  const key = await signer.getPublicKey(keyId);
  return { [keyId]: key.export({ type: "spki", format: "pem" }).toString() };
}

export const LOCAL_APPROVAL_KEY_PINS = await readLocalApprovalKeyPins();
