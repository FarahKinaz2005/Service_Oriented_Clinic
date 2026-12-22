import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { Database } from './db.js';
import { ProductsController } from './products.controller.js';
import { ProductsService } from './products.service.js';


@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true }),
    JwtModule.registerAsync({ inject: [ConfigService], useFactory: (c: ConfigService) => ({ secret: c.getOrThrow<string>('JWT_SECRET') }) })],
  controllers: [ProductsController],
  providers: [Database, ProductsService],
})
export class AppModule {}
