import {
  Body, Controller, Delete, Get, Param, ParseBoolPipe, Patch, Post, Query, UseGuards, UseInterceptors,
} from '@nestjs/common';
import { Roles } from '../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../common/guards/roles.guard.js';
import { LoggingInterceptor } from '../common/interceptors/logging.interceptor.js';
import { ParseIdPipe } from '../common/pipes/parse-id.pipe.js';
import { CreateMedicalServiceDto } from './dto/create-medical-service.dto.js';
import { UpdateMedicalServiceDto } from './dto/update-medical-service.dto.js';
import { MedicalServicesService } from './medical-services.service.js';

@Controller('medical-services')
@UseInterceptors(LoggingInterceptor)
export class MedicalServicesController {
  constructor(private readonly services: MedicalServicesService) {}

  @Get()
  findAll(
    @Query('category') category?: string,
    // Built-in pipe: "?all=true" also returns inactive services (admin page).
    @Query('all', new ParseBoolPipe({ optional: true })) all?: boolean,
  ) {
    return this.services.findAll(category, all ?? false);
  }

  @Get('categories')
  categories() {
    return this.services.categories();
  }

  @Get(':id')
  findOne(@Param('id', ParseIdPipe) id: number) {
    return this.services.findOne(id);
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  create(@Body() dto: CreateMedicalServiceDto) {
    return this.services.create(dto);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  update(@Param('id', ParseIdPipe) id: number, @Body() dto: UpdateMedicalServiceDto) {
    return this.services.update(id, dto);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  remove(@Param('id', ParseIdPipe) id: number) {
    return this.services.remove(id);
  }
}
