import { describe, expect, it } from "vitest";

import { assertDatabaseTlsConfigured } from "../../../src/bootstrap/assertDatabaseTlsConfigured.js";

describe("assertDatabaseTlsConfigured", () => {
  it("refuses production with no CA, whatever the URL's sslmode", () => {
    expect(() =>
      assertDatabaseTlsConfigured({
        NODE_ENV: "production",
        DATABASE_URL: "postgresql://u:p@db/x?sslmode=require",
      }),
    ).toThrow(/requires the database certificate to be verified/);
  });

  it("refuses production with a blank CA path", () => {
    expect(() =>
      assertDatabaseTlsConfigured({
        NODE_ENV: "production",
        PARMANA_DATABASE_CA_FILE: "   ",
      }),
    ).toThrow(/PARMANA_DATABASE_CA_FILE/);
  });

  it("accepts production with a CA file", () => {
    expect(() =>
      assertDatabaseTlsConfigured({
        NODE_ENV: "production",
        PARMANA_DATABASE_CA_FILE: "/etc/parmana/rds-ca.pem",
      }),
    ).not.toThrow();
  });

  it("accepts production with a CA value", () => {
    expect(() =>
      assertDatabaseTlsConfigured({
        NODE_ENV: "production",
        PARMANA_DATABASE_CA: "-----BEGIN CERTIFICATE-----",
      }),
    ).not.toThrow();
  });

  it("does not apply outside production", () => {
    expect(() =>
      assertDatabaseTlsConfigured({ NODE_ENV: "development" }),
    ).not.toThrow();
    expect(() => assertDatabaseTlsConfigured({})).not.toThrow();
  });
});
