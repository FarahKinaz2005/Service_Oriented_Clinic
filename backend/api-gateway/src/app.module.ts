import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { BookingController } from './booking.controller.js';
import { CatalogController } from './catalog.controller.js';
import { GatewayService } from './gateway.service.js';
import { HealthController } from './health.controller.js';

// Team API Gateway (owned by M2). Each member adds one controller for their routes
// and their service URLs in GatewayService.SERVICES.
//   M1: CatalogController  (/doctors, /medical-services)
//   M2: BookingController  (/appointments, /slots)
@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true })],
  controllers: [HealthController, CatalogController, BookingController],
  providers: [GatewayService],
})
export class AppModule {}
