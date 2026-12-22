import { LoggingInterceptor } from './common/interceptors/logging.interceptor.js';
import { UseInterceptors } from '@nestjs/common';
import { Body, Controller, Get, Param, ParseIntPipe, Post, UseGuards } from '@nestjs/common';
import { IsNumber, IsString, Min } from 'class-validator';
import { Roles } from './common/decorators/roles.decorator.js';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard.js';
import { RolesGuard } from './common/guards/roles.guard.js';
import { ProductsService } from './products.service.js';

class CreateProductDto {
  @IsString() name: string;
  @IsNumber() @Min(1) price: number;
}

@Controller()
@UseInterceptors(LoggingInterceptor)
export class ProductsController {
  constructor(private readonly products: ProductsService) {}
  @Get('health') health() { return { status: 'up' }; }
  @Get('products') list() { return this.products.list(); }
  @Get('products/:id') one(@Param('id', ParseIntPipe) id: number) { return this.products.one(id); }
  @Post('products') @UseGuards(JwtAuthGuard, RolesGuard) @Roles('admin')
  create(@Body() dto: CreateProductDto) { return this.products.create(dto); }
}
