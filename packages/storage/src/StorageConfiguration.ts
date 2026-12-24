/**
 * Supported storage providers.
 */
/**
 * Storage providers this build can construct. A provider that is named here
 * must have a case in StorageFactory.create. "sqlite" is not listed: it was
 * declared before it was built, and a configuration naming it passed the type
 * check and then failed at startup (#989).
 */
export type StorageProviderType = "memory" | "supabase" | "postgres";

/**
 * Storage configuration.
 */
export interface StorageConfiguration {
  /**
   * Selected storage provider.
   */
  readonly provider: StorageProviderType;
}
