/**
 * Refuses to start production with a database connection that is encrypted but not verified.
 *
 * With NODE_ENV=production and durable Postgres storage, the process must verify the database
 * certificate against a CA (PARMANA_DATABASE_CA_FILE or PARMANA_DATABASE_CA). Without one, a
 * `sslmode=require` URL encrypts the connection but accepts any certificate, so a man-in-the-middle
 * can impersonate the database.
 *
 * The Doctor reports the same condition, but the Doctor is a manual script and does not run at
 * boot. This check is what stops the process, before the port is bound.
 */
export function assertDatabaseTlsConfigured(env: NodeJS.ProcessEnv): void {
  if (env.NODE_ENV !== "production") return;

  const hasCa = [env.PARMANA_DATABASE_CA_FILE, env.PARMANA_DATABASE_CA].some(
    (value) => value !== undefined && value.trim() !== "",
  );
  if (hasCa) return;

  throw new Error(
    "NODE_ENV=production with Postgres storage requires the database certificate to be verified. " +
      "Set PARMANA_DATABASE_CA_FILE to the database's CA bundle (for RDS, see docker/rds/README.md). " +
      "Without a CA the connection is encrypted but the server is not authenticated.",
  );
}
