import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // PIPE (global): validates every incoming DTO with class-validator.
  // whitelist removes unknown fields, transform turns plain JSON into DTO class instances.
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));

  // Called by the API Gateway and by payments-service, not the browser, but CORS is harmless for local testing.
  app.enableCors();

  const port = Number(process.env.PORT) || 4302;
  await app.listen(port, '0.0.0.0');
  console.log('invoices-service running at http://localhost:' + port);
}
bootstrap();
