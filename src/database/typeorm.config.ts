import { TypeOrmModuleOptions } from '@nestjs/typeorm';
import { join } from 'path';
import { DataSourceOptions } from 'typeorm';
import { EnvironmentVariables } from '../config/config.types';

type TypeOrmConfigContext = Pick<EnvironmentVariables, 'app' | 'database'>;

export const buildDataSourceOptions = ({
  app,
  database,
}: TypeOrmConfigContext): DataSourceOptions => ({
  type: 'postgres',
  host: database.host,
  port: database.port,
  username: database.username,
  password: database.password,
  database: database.name,
  synchronize: false,
  migrationsRun: false,
  installExtensions: false,
  logging: app.nodeEnv === 'development',
  entities: [join(__dirname, '..', '**', '*.entity.{ts,js}')],
  migrations: [join(__dirname, 'migrations', '*.{ts,js}')],
  migrationsTableName: 'typeorm_migrations',
});

export const buildTypeOrmModuleOptions = (
  config: TypeOrmConfigContext,
): TypeOrmModuleOptions => ({
  ...buildDataSourceOptions(config),
  autoLoadEntities: true,
});
