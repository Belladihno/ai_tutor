import 'dotenv/config';
import { DataSource } from 'typeorm';
import configuration from '../config/configuration';
import { configValidationSchema } from '../config/config.schema';
import { buildDataSourceOptions } from './typeorm.config';

const { error } = configValidationSchema.validate(process.env, {
  abortEarly: false,
  allowUnknown: true,
  stripUnknown: true,
});

if (error) {
  throw new Error(`Invalid environment configuration: ${error.message}`);
}

const environment = configuration();

const appDataSource = new DataSource(
  buildDataSourceOptions({
    app: environment.app,
    database: environment.database,
  }),
);

export default appDataSource;
