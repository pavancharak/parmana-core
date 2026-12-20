# Decision: Alignment fixture marked as expected failures until re-capture (GOV-4)

- Status: Accepted by the owner, Pavan Charak, in this session.
- Date: 2026-12-18

## Context

The server-signed Execution Intent fixture (`python/tests/fixtures/execution-intent-server-signed.json`) was signed before the vocabulary rename in commit `7de49bb`. The rename changed signed field names, so the fixture no longer verifies. The rename commit itself says the fixtures need re-capture "from a server running this code". That needs the owner's signing key and a real server run, which were not available when this decision was made.

## Decision

Four tests in `typescript/test/Alignment.test.ts` are marked `it.fails`, so their assertions still run. They are expected to fail until the fixture is re-captured:

- verifies a real server signed Execution Intent with only the public key
- reports a missing public key instead of throwing
- rejects a key of the wrong kind with a readable error
- reads the policy in effect and what a request must carry

`it.fails` reports a failure when the test passes. A real re-capture will therefore make these tests fail, and the `it.fails` markers must then be removed.

The same fixture is read by four Python tests. They are marked `@pytest.mark.xfail(strict=True)` with the reason `GOV-4`, in:

- `python/tests/test_offline_intent_verifier.py`: a real server signed intent verifies with only the public key; unsigned fields are not part of what is signed; a different public key fails the signature but not the hash
- `python/tests/test_sdk_alignment.py`: the offline verifier accepts the SDK model as well as raw JSON

`strict=True` makes a pass an error, the same effect as `it.fails`. This was added on the owner's "fix" reply to the proposal to extend the decision to Python, on the PR that ports the Docker example.

## Not decided here

- The fixture is not re-signed and the pinned public key is unchanged.
- The rest of the Alignment and SDK suites still run as before.

## Re-capture

Re-capture from a server running this code, with the owner's key. Remove the four `it.fails` markers in TypeScript and the four `xfail` markers in Python in the same change. Record the re-capture in the open items and the assurance results.
