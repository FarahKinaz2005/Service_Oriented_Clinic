import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { CatalogController } from './catalog.controller.js';
import { GatewayService } from './gateway.service.js';
import { HealthController } from './health.controller.js';

// Starter gateway with M1's routes. M2 owns the team gateway: copy
// CatalogController + the two entries in GatewayService.services into it.
@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true })],
  controllers: [HealthController, CatalogController],
  providers: [GatewayService],
})
export class AppModule {}
