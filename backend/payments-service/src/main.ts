import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

async function bootstrap() {
  // rawBody: true keeps the exact request bytes, needed to check the webhook signature (Lab 7, Part 5).
  const app = await NestFactory.create(AppModule, { rawBody: true });

  // PIPE (global): validates every incoming DTO with class-validator.
  // whitelist removes unknown fields, transform turns plain JSON into DTO class instances.
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));

  // Called by the API Gateway and by the payment provider (server to server), not the browser.
  app.enableCors();

  const port = Number(process.env.PORT) || 4301;
  await app.listen(port, '0.0.0.0');
  console.log('payments-service running at http://localhost:' + port);
}
bootstrap();
