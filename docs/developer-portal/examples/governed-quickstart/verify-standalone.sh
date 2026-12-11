#!/usr/bin/env bash
# Governed quickstart, step 3: verify the saved Execution Trust Record with the
# standalone, dependency-free verifier (@parmana/verifier 6.0.0, published on npm),
# without the Parmana SDK and without contacting the server.
#
# It pins the deployment's public key by its SHA-256 fingerprint, writes a trust
# file, signs it with a trust anchor (decision D30), verifies the record, then
# verifies a copy that has been changed.
#
# Requires the record written by typescript/governed-flow.ts (or python/governed_flow.py).
# Node.js 24 or later. Test configuration only: the trust anchor is generated here,
# on this machine. In production, the operator's signing key is held elsewhere and
# only its public half is given to the verifier.
set -euo pipefail

CONFIG_DIR="${GOVERNED_CONFIG_DIR:-$HOME/.parmana/governed-quickstart}"
VERIFIER="@parmana/verifier@6.0.0"
PEM="$CONFIG_DIR/keys/default.public.pem"
RECORD="$CONFIG_DIR/governed-record.json"
TRUST="$CONFIG_DIR/trust-standalone.json"
ANCHOR_PRIVATE="$CONFIG_DIR/keys/trust-signing.private.pem"
ANCHOR_PUBLIC="$CONFIG_DIR/keys/trust-signing.public.pem"
TAMPERED="$CONFIG_DIR/governed-record-tampered.json"

if [[ ! -f "$RECORD" ]]; then
  echo "No record at $RECORD. Run the governed flow first." >&2
  exit 2
fi

# 1. Pin the key. In production, compare this fingerprint with one you got from
#    the operator through a second channel before you trust the key.
FINGERPRINT="$(npx --yes "$VERIFIER" key-fingerprint "$PEM")"
echo "pinned key fingerprint: $FINGERPRINT"

# 2. Write the trust file, then sign it. The verifier trusts a trust file only with
#    trust.json.sig next to it, made by the key that --trust-anchor names (D30).
#    The trust file sets no legacy flags: schema 3 records need none (D24).
node -e '
  const fs = require("fs");
  const c = require("crypto");
  const [pem, fingerprint, out, anchorPrivate, anchorPublic] = process.argv.slice(1);

  // Test anchor: created once, then reused.
  if (!fs.existsSync(anchorPrivate)) {
    const { privateKey, publicKey } = c.generateKeyPairSync("ed25519");
    fs.writeFileSync(anchorPrivate, privateKey.export({ type: "pkcs8", format: "pem" }), { mode: 0o600 });
    fs.writeFileSync(anchorPublic, publicKey.export({ type: "spki", format: "pem" }));
  }

  const trust = {
    keys: [{
      keyId: "default",
      algorithm: "ed25519",
      publicKeyPem: fs.readFileSync(pem, "utf8"),
      fingerprint,
      validFrom: "2026-01-01T00:00:00.000Z",
      validUntil: null,
      compromised: false,
    }],
  };
  const bytes = Buffer.from(JSON.stringify(trust, null, 2));
  fs.writeFileSync(out, bytes);
  const key = c.createPrivateKey(fs.readFileSync(anchorPrivate));
  fs.writeFileSync(out + ".sig", c.sign(null, bytes, key));
' "$PEM" "$FINGERPRINT" "$TRUST" "$ANCHOR_PRIVATE" "$ANCHOR_PUBLIC"

# 3. Verify the record as written.
echo ""
echo "== record as written (expect valid: true, exit 0)"
npx --yes "$VERIFIER" "$RECORD" "$TRUST" --trust-anchor "$ANCHOR_PUBLIC" && echo "exit 0"

# 4. Change one covered field and verify again (expect valid: false, exit 1).
node -e '
  const fs = require("fs");
  const [src, out] = process.argv.slice(1);
  const r = JSON.parse(fs.readFileSync(src, "utf8"));
  r.transaction.status = "tampered";
  fs.writeFileSync(out, JSON.stringify(r, null, 2));
' "$RECORD" "$TAMPERED"
echo ""
echo "== record with a covered field changed (expect valid: false, exit 1)"
if npx --yes "$VERIFIER" "$TAMPERED" "$TRUST" --trust-anchor "$ANCHOR_PUBLIC"; then
  echo "UNEXPECTED: the changed record verified" >&2
  exit 1
else
  echo "exit $? (rejected, as expected)"
fi
