import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // PIPE (global): validates every incoming DTO with class-validator.
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  app.enableCors();

  // The socket.io server (SlotsGateway, namespace /slots) runs on the SAME port as the HTTP API.
  const port = Number(process.env.PORT) || 4202;
  await app.listen(port, '0.0.0.0');
  console.log('schedule-slots-service running at http://localhost:' + port + '  (WebSocket namespace /slots)');
}
bootstrap();
