import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

function corsOrigins(): string[] {
  return (process.env.FRONTEND_ORIGIN ?? 'http://localhost:3000')
    .split(',').map(o => o.trim()).filter(Boolean);
}

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  // Only the gateway enables CORS, because only the gateway is called by the browser.
  app.enableCors({ origin: corsOrigins() });
  const port = Number(process.env.PORT) || 4000;
  await app.listen(port, '0.0.0.0');
  console.log('api-gateway running at http://localhost:' + port);
}
bootstrap();
