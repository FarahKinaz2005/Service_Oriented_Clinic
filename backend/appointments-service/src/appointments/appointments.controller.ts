import {
  Body, Controller, DefaultValuePipe, Get, Param, ParseEnumPipe, ParseIntPipe, Patch, Post, Query, Req,
  UseGuards, UseInterceptors,
} from '@nestjs/common';
import { Roles } from '../common/decorators/roles.decorator.js';
import { JwtAuthGuard, type JwtUser } from '../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../common/guards/roles.guard.js';
import { LoggingInterceptor } from '../common/interceptors/logging.interceptor.js';
import { ParseDatePipe } from '../common/pipes/parse-date.pipe.js';
import { ParseIdPipe } from '../common/pipes/parse-id.pipe.js';
import { AppointmentsService } from './appointments.service.js';
import { APPOINTMENT_STATUSES, type AppointmentStatus } from './appointment.types.js';
import { CancelAppointmentDto } from './dto/cancel-appointment.dto.js';
import { CreateAppointmentDto } from './dto/create-appointment.dto.js';

const STATUS_ENUM = Object.fromEntries(APPOINTMENT_STATUSES.map(s => [s, s]));

// CONTROLLER: routes only, logic in AppointmentsService. Every route needs a token (or the internal secret).
@Controller('appointments')
@UseGuards(JwtAuthGuard, RolesGuard)
@UseInterceptors(LoggingInterceptor)
export class AppointmentsController {
  constructor(private readonly appointments: AppointmentsService) {}

  @Post()
  @Roles('patient')
  create(@Body() dto: CreateAppointmentDto, @Req() req: { user: JwtUser }) {
    return this.appointments.create(dto, req.user);
  }

  // GET /appointments?status=confirmed&date=2026-12-15  (patient: mine, doctor: mine, admin: all)
  @Get()
  @Roles('patient', 'doctor', 'admin')
  list(
    @Req() req: { user: JwtUser },
    @Query('status', new ParseEnumPipe(STATUS_ENUM, { optional: true })) status?: AppointmentStatus,
    @Query('date', new ParseDatePipe({ optional: true })) date?: string,
  ) {
    return this.appointments.list(req.user, status, date);
  }

  // Integration for M4 reminders (cron): GET /appointments/upcoming?hours=24. Declared BEFORE ':id'.
  @Get('upcoming')
  @Roles('service', 'admin')
  upcoming(@Query('hours', new DefaultValuePipe(24), ParseIntPipe) hours: number) {
    return this.appointments.upcoming(Math.min(Math.max(hours, 1), 168));
  }

  // Also used by M3's checkout page (patient token) and payments-service (internal secret).
  @Get(':id')
  @Roles('patient', 'doctor', 'admin', 'service')
  findOne(@Param('id', ParseIdPipe) id: number, @Req() req: { user: JwtUser }) {
    return this.appointments.findOne(id, req.user);
  }

  @Patch(':id/cancel')
  @Roles('patient', 'admin')
  cancel(@Param('id', ParseIdPipe) id: number, @Body() dto: CancelAppointmentDto, @Req() req: { user: JwtUser }) {
    return this.appointments.cancel(id, req.user, dto.reason);
  }
}
