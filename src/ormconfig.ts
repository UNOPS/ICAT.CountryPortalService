import { ConnectionOptions } from 'typeorm';
import { databaseConnection } from './config/database.config';

const config: ConnectionOptions = {
  type: 'mysql',
  ...databaseConnection(),
  username: process.env.DATABASE_USER,
  password: process.env.DATABASE_PASSWORD,
  database: process.env.DATABASE_NAME,
  // Bind object values as strings instead of expanding them into SQL
  // (CVE-2025-60542, fixed upstream only in TypeORM 0.3.26). Remove once this
  // service moves off TypeORM 0.2.
  extra: { stringifyObjects: true },

  
  entities: [__dirname + '/**/*.entity{.ts,.js}'],
  synchronize: false,
  migrationsRun: true,
  logging: true,
  logger: 'file',

  migrations: [__dirname + '/migrations/**/*{.ts,.js}'],
  cli: {
    migrationsDir: 'src/migrations',
  },
};

export = config;
