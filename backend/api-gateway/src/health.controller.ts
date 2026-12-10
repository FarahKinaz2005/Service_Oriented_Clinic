import { Controller, Get } from '@nestjs/common';
import { GatewayService } from './gateway.service.js';

@Controller('health')
export class HealthController {
  constructor(private readonly gateway: GatewayService) {}

  @Get()
  check() {
    return this.gateway.healthAll();
  }
}
