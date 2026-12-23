const StorageConfig = {
  projectId: process.env.PROJECT_ID,
  private_key: process.env.PRIVATE_KEY,
  client_email: process.env.CLIENT_EMAIL,
  mediaBucket: process.env.STORAGE_MEDIA_BUCKET,
};

/**
 * True only when a usable service-account key is configured. Without one the
 * Storage client uses Application Default Credentials (the Cloud Run runtime
 * service account), which is the preferred setup: no long-lived key to leak.
 * Values starting with '<' are template placeholders, not real credentials.
 */
export function hasExplicitGcsCredentials(
  config: Pick<typeof StorageConfig, 'private_key' | 'client_email'> = StorageConfig,
): boolean {
  return Boolean(
    config.private_key &&
      config.client_email &&
      !config.private_key.startsWith('<') &&
      !config.client_email.startsWith('<'),
  );
}

export default StorageConfig;
