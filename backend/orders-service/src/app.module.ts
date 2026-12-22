import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { Database } from './db.js';
import { OrdersController } from './orders.controller.js';
import { OrdersService } from './orders.service.js';
import { OrdersGateway } from './orders.gateway.js';

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true }),
    JwtModule.registerAsync({ inject: [ConfigService], useFactory: (c: ConfigService) => ({ secret: c.getOrThrow<string>('JWT_SECRET') }) })],
  controllers: [OrdersController],
  providers: [Database, OrdersService, OrdersGateway],
})
export class AppModule {}
