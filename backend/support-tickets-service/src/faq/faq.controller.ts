import { Controller, Get, UseInterceptors } from '@nestjs/common';
import { LoggingInterceptor } from '../common/interceptors/logging.interceptor.js';
import { FaqService } from './faq.service.js';

// Public, read-only. The /faq page is SSG, so it calls this once at build time.
@Controller('faq')
@UseInterceptors(LoggingInterceptor)
export class FaqController {
  constructor(private readonly faq: FaqService) {}

  @Get()
  findAll() {
    return this.faq.findAll();
  }
}
