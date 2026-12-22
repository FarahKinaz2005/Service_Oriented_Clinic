import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AuthController } from './auth.controller.js';
import { BookingController } from './booking.controller.js';
import { CatalogController } from './catalog.controller.js';
import { GatewayService } from './gateway.service.js';
import { HealthController } from './health.controller.js';
import { PaymentsController } from './payments.controller.js';
import { SupportQuizController } from './support-quiz.controller.js';
import { PharmacyController } from './pharmacy.controller.js';

// Team API Gateway (owned by M2). Each member adds one controller for their routes
// and their service URLs in GatewayService.SERVICES.
//   Auth: AuthController  (/auth)
//   M1: CatalogController  (/doctors, /medical-services)
//   M2: BookingController  (/appointments, /slots)
//   M3: PaymentsController  (/payments, /invoices)
//   M5: SupportQuizController  (/tickets, /faq, /quiz)
//   M6: PharmacyController  (/products, /orders)
@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true })],
  controllers: [HealthController, AuthController, CatalogController, BookingController, PaymentsController, SupportQuizController, PharmacyController],
  providers: [GatewayService],
})
export class AppModule {}
