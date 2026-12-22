import { LoggingInterceptor } from './common/interceptors/logging.interceptor.js';
import { UseInterceptors } from '@nestjs/common';
import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Req, UseGuards, ServiceUnavailableException } from '@nestjs/common';
import { IsIn, IsInt, IsString, Min, MinLength } from 'class-validator';
import { Roles } from './common/decorators/roles.decorator.js';
import { JwtAuthGuard, type JwtUser } from './common/guards/jwt-auth.guard.js';
import { RolesGuard } from './common/guards/roles.guard.js';
import { OrdersService } from './orders.service.js';

class CreateOrderDto {
  @IsInt() @Min(1) productId: number;
  @IsInt() @Min(1) quantity: number;
  @IsString() @MinLength(5) address: string;
}
class StatusDto {
  @IsIn(['out_for_delivery', 'delivered']) status: 'out_for_delivery' | 'delivered';
}
type Req_ = { user: JwtUser };

@Controller()
@UseInterceptors(LoggingInterceptor)
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}
  @Get('health') health() { return { status: 'up' }; }

  @Post('orders') @UseGuards(JwtAuthGuard, RolesGuard) @Roles('patient')
  create(@Body() dto: CreateOrderDto, @Req() req: Req_) { return this.orders.create(dto, req.user); }

  @Get('orders') @UseGuards(JwtAuthGuard)
  list(@Req() req: Req_) { return this.orders.list(req.user); }

  @Get('orders/:id') @UseGuards(JwtAuthGuard)
  one(@Param('id', ParseIntPipe) id: number, @Req() req: Req_) { return this.orders.one(id, req.user); }

  @Patch('orders/:id/status') @UseGuards(JwtAuthGuard, RolesGuard) @Roles('admin')
  status(@Param('id', ParseIntPipe) id: number, @Body() dto: StatusDto) {
    return this.orders.move(id, dto.status === 'delivered' ? 'out_for_delivery' : 'preparing', dto.status);
  }

  // INTEGRATION with M5: opens a support ticket about this order.
  @Post('orders/:id/support') @UseGuards(JwtAuthGuard, RolesGuard) @Roles('patient')
  async support(@Param('id', ParseIntPipe) id: number, @Req() req: Req_ & { headers: { authorization?: string } }) {
    const order = await this.orders.one(id, req.user);
    const res = await fetch(`${process.env.SUPPORT_SERVICE_URL}/tickets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: req.headers.authorization ?? '' },
      body: JSON.stringify({ subject: `Problem with order #${order.id}`, category: 'Pharmacy', message: `${order.quantity} x ${order.productName}, status: ${order.status}` }),
    }).catch(() => null);
    if (!res?.ok) throw new ServiceUnavailableException('Support service is unavailable');
    return res.json();
  }

  // TEMPORARY demo payment from the website, until M3 supports pharmacy orders.
  @Post('orders/:id/demo-pay') @UseGuards(JwtAuthGuard, RolesGuard) @Roles('patient')
  async demoPay(@Param('id', ParseIntPipe) id: number, @Req() req: Req_) {
    await this.orders.one(id, req.user); // only the owner
    return this.orders.move(id, 'pending_payment', 'preparing');
  }

  // Called by payments (M3) after a successful payment (X-Internal-Secret).
  @Post('webhooks/payment/:id') @UseGuards(JwtAuthGuard, RolesGuard) @Roles('service')
  paid(@Param('id', ParseIntPipe) id: number) { return this.orders.move(id, 'pending_payment', 'preparing'); }
}
