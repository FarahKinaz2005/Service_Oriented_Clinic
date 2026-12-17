import {
  Body, Controller, DefaultValuePipe, Get, Param, ParseIntPipe, Post, Query, Req, UseGuards, UseInterceptors,
} from '@nestjs/common';
import { Roles } from '../common/decorators/roles.decorator.js';
import type { Request } from 'express';
import { JwtAuthGuard, type JwtUser } from '../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../common/guards/roles.guard.js';
import { LoggingInterceptor } from '../common/interceptors/logging.interceptor.js';
import { ParseDatePipe } from '../common/pipes/parse-date.pipe.js';
import { ParseIdPipe } from '../common/pipes/parse-id.pipe.js';
import { BookSlotDto } from './dto/book-slot.dto.js';
import { ReleaseSlotDto } from './dto/release-slot.dto.js';
import { SlotsService } from './slots.service.js';

// CONTROLLER: HTTP routes. Locking/unlocking happens over the WebSocket (slots.gateway.ts).
@Controller('slots')
@UseInterceptors(LoggingInterceptor)
export class SlotsController {
  constructor(private readonly slots: SlotsService) {}

  // GET /slots?doctorId=1&date=2026-12-15   (public)
  @Get()
  forDay(
    @Query('doctorId', ParseIdPipe) doctorId: number,
    @Query('date', new ParseDatePipe()) date: string,
  ) {
    return this.slots.forDay(doctorId, date);
  }

  // GET /slots/schedule/1?days=7   (public, used by the ISR page). Must be declared BEFORE ':id'.
  @Get('schedule/:doctorId')
  schedule(
    @Param('doctorId', ParseIdPipe) doctorId: number,
    @Query('days', new DefaultValuePipe(7), ParseIntPipe) days: number,
  ) {
    return this.slots.schedule(doctorId, Math.min(Math.max(days, 1), 14));
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.slots.findOne(id);
  }

  // REST fallback for hosts without WebSockets (e.g. Vercel): same locking, over plain HTTP.
  // Locks are atomic in MongoDB, so two patients can never hold the same slot.
  @Post(':id/lock')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('patient')
  lock(@Param('id') id: string, @Req() req: Request & { user: JwtUser }) {
    return this.slots.lock(id, req.user.sub);
  }

  @Post(':id/unlock')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('patient')
  unlock(@Param('id') id: string, @Req() req: Request & { user: JwtUser }) {
    return this.slots.unlock(id, req.user.sub);
  }

  // Internal only (X-Internal-Secret): appointments-service books / releases.
  @Post(':id/book')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('service')
  book(@Param('id') id: string, @Body() dto: BookSlotDto) {
    return this.slots.book(id, dto.patientId, dto.appointmentId);
  }

  @Post(':id/release')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('service')
  release(@Param('id') id: string, @Body() dto: ReleaseSlotDto) {
    return this.slots.release(id, dto.appointmentId);
  }
}
