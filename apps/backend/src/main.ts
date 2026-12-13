import 'reflect-metadata';
import { existsSync } from 'node:fs';
import { AppModule } from './app.module.js';
import { createApp } from './bootstrap/create-app.js';
import { loadConfig } from './config/env.schema.js';

async function bootstrap(): Promise<void> {
  // En local se admite un fichero .env; en producción las variables llegan del entorno.
  if (process.env['NODE_ENV'] !== 'production' && existsSync('.env')) {
    process.loadEnvFile('.env');
  }
  const config = loadConfig(process.env);
  const app = await createApp(AppModule.forRoot(config), config);
  await app.listen({ port: config.PORT, host: config.HOST });
}

await bootstrap();
