import { JwtService } from '@nestjs/jwt';
import { ConnectedSocket, MessageBody, OnGatewayInit, SubscribeMessage, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import type { JwtUser } from './common/guards/jwt-auth.guard.js';
import { OrdersService } from './orders.service.js';

@WebSocketGateway({ namespace: '/orders', cors: { origin: true } })
export class OrdersGateway implements OnGatewayInit {
  @WebSocketServer() server: Server;
  constructor(private readonly orders: OrdersService, private readonly jwt: JwtService) {}

  afterInit() {
    this.orders.changes$.subscribe(o => this.server.to(`order:${o.id}`).emit('order:updated', o));
  }

  @SubscribeMessage('join')
  async join(@ConnectedSocket() client: Socket, @MessageBody() body: { orderId: number }) {
    try {
      const user = await this.jwt.verifyAsync<JwtUser>(client.handshake.auth?.token);
      const order = await this.orders.one(Number(body.orderId), user);
      await client.join(`order:${order.id}`);
      client.emit('order:updated', order);
    } catch {
      client.emit('order:error', 'You cannot watch this order');
    }
  }
}
