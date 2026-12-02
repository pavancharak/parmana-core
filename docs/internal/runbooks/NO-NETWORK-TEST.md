# Runbook: the no-network test

This test shows that the API answers from its own process, with no outbound network. It runs in a Linux network namespace that has no route out. It is the evidence behind the self-hosted claim in `docs/internal/designs/SELF-HOSTED-DEPLOYMENT.md`, section 5.

## What it covers

Two test files run with no outbound route:

- `packages/api/tests/unit/no-network-records.test.ts` executes a transaction, and checks that its signed Execution Trust Record is stored and reads back with a SHA-256 hash.
- `packages/api/tests/unit/no-network-server.test.ts` checks three things:

- the health check answers 200;
- the API document is served by this server;
- the reference page is served, loads its script from this server, and does not point at a third-party host.

## Requirements

- Linux, with `unshare` available (it is part of `util-linux`).
- Python 3, to bring up the loopback interface. The tools `ip` and `ifconfig` are not needed.
- Node 24, and the repository's dependencies installed (`npm ci`).
- Test keys in a folder outside the repository. Generate them with Node, as the test setup expects.

It does not run on Windows. Run it on a Linux machine or in CI.

## Steps

1. Create a loopback helper outside the repository, for example `/tmp/lo-up.py`:

```python
import socket, fcntl, struct
SIOCGIFFLAGS, SIOCSIFFLAGS, IFF_UP = 0x8913, 0x8914, 0x1
s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
flags = struct.unpack("16sh", fcntl.ioctl(s.fileno(), SIOCGIFFLAGS, struct.pack("16sh", b"lo", 0)))[1]
fcntl.ioctl(s.fileno(), SIOCSIFFLAGS, struct.pack("16sh", b"lo", flags | IFF_UP))
```

2. From `packages/api`, run the test inside a namespace with no network:

```bash
PARMANA_SKIP_DOTENV=1 PARMANA_LOCAL_MODE=true PARMANA_STORAGE=memory \
PARMANA_POLICY_DIR=../../fixtures/policies PARMANA_KEY_DIR=/path/to/test-keys NODE_ENV=test \
unshare -n sh -c 'python3 /tmp/lo-up.py && npx vitest run tests/unit/no-network-server.test.ts'
```

## What a pass looks like

- The test file reports all three checks passing.
- Before the test, confirm outbound access is blocked inside the namespace, for example with `curl -sS https://example.com`, which should fail. If it succeeds, the namespace is not isolated and the result proves nothing.

## Limits

- The namespace blocks the network, but the test runs in the same process as the code it checks. It shows what the server needs at run time, not what it might try later. Keep the test in the suite, and rerun it whenever a route is added.
- The records test needs the root test setup, which registers the test approver. That setup generates ML-DSA keys, which need Node 24. On Node 22 the setup fails before any test runs. For a local Node 22 run only, a stand-in key can replace the ML-DSA key in `vitest.setup.ts`. Never commit that change. The preflight on Node 24 runs the real setup.
- Run the records test from the repository root, so the root setup loads: `npx vitest run packages/api/tests/unit/no-network-records.test.ts`. Running it from `packages/api` skips the setup, and the execute request is then refused.
