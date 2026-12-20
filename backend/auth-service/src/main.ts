import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // PIPE (global): validates every incoming DTO with class-validator.
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));

  // The browser talks to the API Gateway, which forwards here. CORS stays on for local tests.
  app.enableCors();

  const port = Number(process.env.PORT) || 4001;
  await app.listen(port, '0.0.0.0');
  console.log('auth-service running at http://localhost:' + port);
}
bootstrap();
