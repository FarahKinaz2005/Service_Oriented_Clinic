import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Subject } from 'rxjs';
import type { JwtUser } from './common/guards/jwt-auth.guard.js';
import { Database } from './db.js';

export type Status = 'pending_payment' | 'preparing' | 'out_for_delivery' | 'delivered';
export type Order = { id: number; patientId: number; productName: string; quantity: number; total: number; address: string; status: Status; createdAt: string };

@Injectable()
export class OrdersService {
  readonly changes$ = new Subject<Order>();
  constructor(private readonly database: Database, private readonly config: ConfigService) {}
  private get orders() { return this.database.db.collection<Order>('orders'); }

  async create(dto: { productId: number; quantity: number; address: string }, user: JwtUser) {
    const res = await fetch(`${this.config.get('PRODUCTS_SERVICE_URL')}/products/${dto.productId}`);
    if (!res.ok) throw new BadRequestException('Product not found');
    const product = (await res.json()) as { name: string; price: number };
    const order: Order = {
      id: await this.database.nextId('orders'), patientId: user.sub, productName: product.name, quantity: dto.quantity,
      total: product.price * dto.quantity, address: dto.address, status: 'pending_payment', createdAt: new Date().toISOString(),
    };
    await this.orders.insertOne({ ...order });
    return order;
  }
  list(user: JwtUser) {
    return this.orders.find(user.role === 'admin' ? {} : { patientId: user.sub }, { projection: { _id: 0 } }).sort({ id: -1 }).toArray();
  }
  async one(id: number, user: JwtUser) {
    const order = await this.orders.findOne({ id }, { projection: { _id: 0 } });
    if (!order) throw new NotFoundException('Order not found');
    if (user.role === 'patient' && order.patientId !== user.sub) throw new ForbiddenException();
    return order;
  }
  // Moves only one step forward: from -> to
  async move(id: number, from: Status, to: Status) {
    const order = await this.orders.findOneAndUpdate({ id, status: from }, { $set: { status: to } },
      { returnDocument: 'after', projection: { _id: 0 } });
    if (!order) throw new BadRequestException(`Order is not ${from}`);
    this.changes$.next(order);
    this.notify(order);
    return order;
  }
  private notify(order: Order) {
    const base = this.config.get<string>('NOTIFICATIONS_SERVICE_URL');
    if (!base) return;
    void fetch(`${base}/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Internal-Secret': this.config.get<string>('INTERNAL_SECRET') ?? '' },
      body: JSON.stringify({ type: 'order.updated', occurredAt: new Date().toISOString(), source: 'orders-service', data: order }),
    }).catch(() => {});
  }
}
