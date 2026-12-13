import { HttpException, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket, MessageBody, OnGatewayConnection, OnGatewayDisconnect, OnGatewayInit,
  SubscribeMessage, WebSocketGateway, WebSocketServer,
} from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import type { JwtUser } from '../common/guards/jwt-auth.guard.js';
import { SlotsService } from './slots.service.js';

// Read at connection time (not import time) so the value from .env is used.
function allowedOrigin(origin: string | undefined, cb: (err: Error | null, allow?: boolean) => void) {
  const list = (process.env.FRONTEND_ORIGIN ?? 'http://localhost:3000').split(',').map(o => o.trim()).filter(Boolean);
  cb(null, !origin || list.includes(origin));
}

// REAL-TIME FEATURE (WebSockets, socket.io, namespace /slots): live slot locking.
//   client -> server  "join"   { doctorId, date }  => gets the current slots, joins room "doctor:1:2026-12-15"
//   client -> server  "lock"   { slotId }          => slot becomes "locked" for everyone else
//   client -> server  "unlock" { slotId }
//   server -> clients "slot:updated" <slot>        => pushed to everyone in the room the moment anything changes
// The token is sent in the handshake (io(url, { auth: { token } })). Without one you can watch but not lock.
@WebSocketGateway({ namespace: '/slots', cors: { origin: allowedOrigin } })
export class SlotsGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer() server: Server;
  private readonly logger = new Logger('SlotsGateway');

  constructor(private readonly slots: SlotsService, private readonly jwt: JwtService) {}

  afterInit() {
    // Every change (from a socket OR from an HTTP book/release OR an expired lock) is broadcast here.
    this.slots.changes$.subscribe(({ slot }) => {
      this.server.to(room(slot.doctorId, slot.date)).emit('slot:updated', slot);
    });
  }

  async handleConnection(client: Socket) {
    const token = client.handshake.auth?.token as string | undefined;
    if (token) {
      try {
        client.data.user = await this.jwt.verifyAsync<JwtUser>(token);
      } catch {
        client.emit('auth:error', 'Invalid or expired token: you can watch but not lock slots');
      }
    }
    this.logger.log(`connected ${client.id} user=${client.data.user?.sub ?? 'guest'}`);
  }

  // Tab closed: free whatever this patient was holding (unless another tab of theirs is still open).
  async handleDisconnect(client: Socket) {
    const user = client.data.user as JwtUser | undefined;
    this.logger.log(`disconnected ${client.id}`);
    if (!user) return;
    const others = (await this.server.fetchSockets()).some(s => s.id !== client.id && s.data.user?.sub === user.sub);
    if (!others) await this.slots.unlockAllOf(user.sub);
  }

  @SubscribeMessage('join')
  async join(@ConnectedSocket() client: Socket, @MessageBody() body: { doctorId: number; date: string }) {
    return this.safe(async () => {
      const doctorId = Number(body?.doctorId);
      const date = String(body?.date ?? '');
      if (!Number.isInteger(doctorId) || doctorId < 1 || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        throw new Error('join needs { doctorId, date: "YYYY-MM-DD" }');
      }
      for (const r of client.rooms) if (r.startsWith('doctor:')) await client.leave(r);
      await client.join(room(doctorId, date));
      return { slots: await this.slots.forDay(doctorId, date) };
    });
  }

  @SubscribeMessage('lock')
  async lock(@ConnectedSocket() client: Socket, @MessageBody() body: { slotId: string }) {
    return this.safe(async () => {
      const user = this.patient(client);
      return { slot: await this.slots.lock(String(body?.slotId), user.sub) };
    });
  }

  @SubscribeMessage('unlock')
  async unlock(@ConnectedSocket() client: Socket, @MessageBody() body: { slotId: string }) {
    return this.safe(async () => {
      const user = this.patient(client);
      return { slot: await this.slots.unlock(String(body?.slotId), user.sub) };
    });
  }

  private patient(client: Socket): JwtUser {
    const user = client.data.user as JwtUser | undefined;
    if (!user) throw new Error('Log in first: only a patient with a token can lock a slot');
    if (user.role !== 'patient') throw new Error('Only patients can book slots');
    return user;
  }

  // The acknowledgement the client receives: { ok: true, ...data } or { ok: false, error }.
  private async safe<T extends object>(fn: () => Promise<T>) {
    try {
      return { ok: true, ...(await fn()) };
    } catch (err) {
      const message = err instanceof HttpException ? err.message : (err as Error).message;
      return { ok: false, error: message };
    }
  }
}

function room(doctorId: number, date: string) {
  return `doctor:${doctorId}:${date}`;
}
