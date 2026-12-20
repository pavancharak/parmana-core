import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

const PEM =
  "-----BEGIN CERTIFICATE-----\nMIIBszCCAVmgAwIBAgIUTESTCA\n-----END CERTIFICATE-----\n";

function createPoolMock() {
  class PoolMock {
    options: unknown;
    connect = () => Promise.resolve({ release: () => {} });

    constructor(options: unknown) {
      this.options = options;
    }

    on() {
      return this;
    }
  }

  return vi.fn(PoolMock);
}

describe("PostgresPoolFactory TLS on a loopback database", () => {
  const originalEnv = {
    DATABASE_URL: process.env.DATABASE_URL,
    PARMANA_DATABASE_CA_FILE: process.env.PARMANA_DATABASE_CA_FILE,
  };
  let dir: string | undefined;

  afterEach(() => {
    for (const [key, value] of Object.entries(originalEnv)) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
    if (dir !== undefined) rmSync(dir, { recursive: true, force: true });
    dir = undefined;
    vi.doUnmock("pg");
    vi.resetModules();
  });

  async function loadFactory(url: string, caFile: string | undefined) {
    process.env.DATABASE_URL = url;
    if (caFile === undefined) {
      delete process.env.PARMANA_DATABASE_CA_FILE;
    } else {
      process.env.PARMANA_DATABASE_CA_FILE = caFile;
    }
    const PoolMock = createPoolMock();
    vi.doMock("pg", () => ({ Pool: PoolMock }));
    vi.resetModules();
    const { PostgresPoolFactory } =
      await import("../../src/postgres/PostgresPoolFactory.js");
    return { PoolMock, PostgresPoolFactory };
  }

  it("verifies against the configured CA when the database is on 127.0.0.1", async () => {
    dir = mkdtempSync(join(tmpdir(), "pool-tls-"));
    const caFile = join(dir, "ca.pem");
    writeFileSync(caFile, PEM);
    const { PoolMock, PostgresPoolFactory } = await loadFactory(
      "postgresql://u:p@127.0.0.1:5432/db?sslmode=verify-full",
      caFile,
    );

    PostgresPoolFactory.create();

    expect(PoolMock).toHaveBeenCalledWith(
      expect.objectContaining({
        ssl: { ca: PEM, rejectUnauthorized: true },
        connectionString: "postgresql://u:p@127.0.0.1:5432/db",
      }),
    );
  });

  it("adds no TLS options on a loopback database when no CA is configured", async () => {
    const { PoolMock, PostgresPoolFactory } = await loadFactory(
      "postgresql://u:p@127.0.0.1:5432/db",
      undefined,
    );

    PostgresPoolFactory.create();

    const options = PoolMock.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(options).not.toHaveProperty("ssl");
  });
});
