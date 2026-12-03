import { MysqlConnectionOptions } from 'typeorm/driver/mysql/MysqlConnectionOptions';

type DatabaseConnection = Pick<MysqlConnectionOptions, 'socketPath' | 'host' | 'port' | 'ssl'>;

/**
 * How the service reaches MySQL.
 *
 * - SOCKET_PATH set: Cloud Run's built-in Cloud SQL socket (/cloudsql/...).
 * - otherwise: TCP to DATABASE_HOST:DATABASE_PORT, such as the instance's
 *   private IP over the VPC. Set DATABASE_SSL_CA to the instance's server CA
 *   (PEM) to encrypt the connection and verify the server; Cloud SQL rejects
 *   unencrypted connections. Leave it unset for a local MySQL.
 *
 * Only the CA chain is verified, not the hostname: the server certificate
 * names the instance (project:instance), not the IP being dialled.
 */
export function databaseConnection(): DatabaseConnection {
  const socketPath = process.env.SOCKET_PATH;
  if (socketPath) {
    return { socketPath };
  }

  const ca = process.env.DATABASE_SSL_CA?.replace(/\\n/g, '\n');
  return {
    host: process.env.DATABASE_HOST,
    port: Number(process.env.DATABASE_PORT) || 3306,
    ssl: ca ? { ca, rejectUnauthorized: true } : undefined,
  };
}
