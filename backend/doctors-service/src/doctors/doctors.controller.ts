import {
  Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards, UseInterceptors,
} from '@nestjs/common';
import { Roles } from '../common/decorators/roles.decorator.js';
import { JwtAuthGuard, type JwtUser } from '../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../common/guards/roles.guard.js';
import { LoggingInterceptor } from '../common/interceptors/logging.interceptor.js';
import { ParseIdPipe } from '../common/pipes/parse-id.pipe.js';
import { DoctorsService } from './doctors.service.js';
import { CreateDoctorDto } from './dto/create-doctor.dto.js';
import { UpdateDoctorDto } from './dto/update-doctor.dto.js';
import { UpdateStatusDto } from './dto/update-status.dto.js';

// CONTROLLER: routes only. All logic lives in DoctorsService.
@Controller('doctors')
@UseInterceptors(LoggingInterceptor)
export class DoctorsController {
  constructor(private readonly doctors: DoctorsService) {}

  // Public reads (used by SSG / ISR / SSR pages)
  @Get()
  findAll(@Query('specialty') specialty?: string) {
    return this.doctors.findAll(specialty);
  }

  @Get('specialties')
  specialties() {
    return this.doctors.specialties();
  }

  // Short-polling endpoint. Must be declared BEFORE ':id'.
  @Get('status')
  statusBoard(@Query('since') since?: string) {
    return this.doctors.statusBoard(since);
  }

  @Get(':id')
  findOne(@Param('id', ParseIdPipe) id: number) {
    return this.doctors.findOne(id);
  }

  // Integration endpoint for M2 (Booking)
  @Get(':id/offers/:serviceId')
  offers(@Param('id', ParseIdPipe) id: number, @Param('serviceId', ParseIdPipe) serviceId: number) {
    return this.doctors.offers(id, serviceId);
  }

  // Protected writes
  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  create(@Body() dto: CreateDoctorDto) {
    return this.doctors.create(dto);
  }

  @Patch(':id/status')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin', 'doctor')
  updateStatus(
    @Param('id', ParseIdPipe) id: number,
    @Body() dto: UpdateStatusDto,
    @Req() req: { user: JwtUser },
  ) {
    return this.doctors.updateStatus(id, dto.status, req.user);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  update(@Param('id', ParseIdPipe) id: number, @Body() dto: UpdateDoctorDto) {
    return this.doctors.update(id, dto);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  remove(@Param('id', ParseIdPipe) id: number) {
    return this.doctors.remove(id);
  }
}
