import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DatabaseService } from '../database.js';
import type { JwtUser } from '../common/guards/jwt-auth.guard.js';
import { CreateTicketDto } from './dto/create-ticket.dto.js';
import { TICKET_STATUSES, type Ticket, type TicketMessage, type TicketStatus } from './ticket.types.js';

const CHECK_EVERY_MS = 1000;   // how often a waiting request re-reads the ticket
const MAX_WAIT_MS = 25000;     // below the gateway's 30 s timeout for this route

@Injectable()
export class TicketsService {
  private readonly waitMs: number;

  constructor(
    private readonly db: DatabaseService,
    config: ConfigService,
  ) {
    const configured = Number(config.get<string>('LONG_POLL_TIMEOUT_MS'));
    this.waitMs = Number.isFinite(configured) && configured > 0 ? Math.min(configured, MAX_WAIT_MS) : MAX_WAIT_MS;
  }

  private get tickets() {
    return this.db.collection<Ticket>('tickets');
  }

  async create(dto: CreateTicketDto, user: JwtUser) {
    const now = new Date().toISOString();
    const authorName = user.name?.trim() || `Patient ${user.sub}`;
    const ticket: Ticket = {
      id: await this.db.nextId('tickets'),
      patientId: user.sub,
      patientName: authorName,
      subject: dto.subject.trim(),
      category: dto.category,
      status: 'open',
      messages: [{ id: 1, from: 'patient', authorName, text: dto.message.trim(), createdAt: now }],
      lastMessageId: 1,
      lastMessageAt: now,
      updatedAt: now,
      createdAt: now,
    };
    await this.tickets.insertOne({ ...ticket });
    return this.findOne(ticket.id);
  }

  // List view: no message bodies, just what the table needs.
  async findAll(user: JwtUser, status?: string) {
    const filter: Record<string, unknown> = user.role === 'admin' ? {} : { patientId: user.sub };
    if (status) {
      if (!(TICKET_STATUSES as readonly string[]).includes(status)) throw new BadRequestException(`status must be one of ${TICKET_STATUSES.join(', ')}`);
      filter.status = status;
    }
    return this.tickets
      .find(filter, { projection: { _id: 0, messages: 0 } })
      .sort({ lastMessageAt: -1 })
      .toArray();
  }

  private async findOne(id: number) {
    const ticket = await this.tickets.findOne({ id }, { projection: { _id: 0 } });
    if (!ticket) throw new NotFoundException(`Ticket ${id} not found`);
    return ticket;
  }

  async findOneFor(id: number, user: JwtUser) {
    const ticket = await this.findOne(id);
    this.assertCanSee(ticket, user);
    return ticket;
  }

  // REAL-TIME (long polling).
  // The client sends the id of the last message it has (?after=) and the status it knows (?status=).
  // We re-read the ticket every second. As soon as something is new we answer; after ~25 s we answer
  // { changed: false } and the client immediately asks again.
  // The loop reads MongoDB instead of waiting on an in-memory event, so it still works when the reply
  // is saved by a different server instance (Vercel runs many).
  async waitForChanges(id: number, after: number, knownStatus: string | undefined, user: JwtUser, isClientGone: () => boolean) {
    const first = await this.findOneFor(id, user);
    const deadline = Date.now() + this.waitMs;

    let ticket: Ticket | null = first;
    while (ticket) {
      const newMessages = ticket.messages.filter(m => m.id > after);
      const statusChanged = knownStatus !== undefined && ticket.status !== knownStatus;
      if (newMessages.length || statusChanged) {
        return { changed: true, serverTime: new Date().toISOString(), status: ticket.status, messages: newMessages };
      }
      if (Date.now() >= deadline || isClientGone()) break;

      await sleep(CHECK_EVERY_MS);
      // Cheap check first: only load the messages when lastMessageId or status moved.
      const probe = await this.tickets.findOne({ id }, { projection: { _id: 0, lastMessageId: 1, status: 1 } });
      if (!probe) throw new NotFoundException(`Ticket ${id} not found`);
      const moved: boolean = probe.lastMessageId > after || (knownStatus !== undefined && probe.status !== knownStatus);
      ticket = moved ? await this.findOne(id) : { ...ticket, status: probe.status };
    }
    return { changed: false, serverTime: new Date().toISOString(), status: ticket?.status ?? first.status, messages: [] as TicketMessage[] };
  }

  async addMessage(id: number, text: string, user: JwtUser) {
    // Atomic append: only succeeds if nobody else added a message in between (compare-and-set on lastMessageId).
    for (let attempt = 0; attempt < 3; attempt++) {
      const ticket = await this.findOneFor(id, user);
      if (ticket.status === 'closed') throw new BadRequestException('This ticket is closed');

      const now = new Date().toISOString();
      const message: TicketMessage = {
        id: ticket.lastMessageId + 1,
        from: user.role === 'admin' ? 'admin' : 'patient',
        authorName: user.role === 'admin' ? (user.name?.trim() || 'Clinic support') : ticket.patientName,
        text: text.trim(),
        createdAt: now,
      };
      // Admin reply -> "answered". Patient follow-up -> back to "open" (waiting for admin).
      const status: TicketStatus = user.role === 'admin' ? 'answered' : 'open';

      const result = await this.tickets.updateOne(
        { id, lastMessageId: ticket.lastMessageId },
        { $push: { messages: message }, $set: { lastMessageId: message.id, lastMessageAt: now, updatedAt: now, status } },
      );
      if (result.modifiedCount === 1) return this.findOne(id);
    }
    throw new ConflictException('Ticket changed while saving, please retry');
  }

  async updateStatus(id: number, status: TicketStatus, user: JwtUser) {
    const ticket = await this.findOneFor(id, user);
    if (user.role !== 'admin' && status !== 'closed') {
      throw new ForbiddenException('Patients can only close their own ticket');
    }
    if (ticket.status === status) return ticket;
    await this.tickets.updateOne({ id }, { $set: { status, updatedAt: new Date().toISOString() } });
    return this.findOne(id);
  }

  private assertCanSee(ticket: Ticket, user: JwtUser) {
    if (user.role !== 'admin' && ticket.patientId !== user.sub) {
      throw new ForbiddenException('You can only open your own tickets');
    }
  }
}

function sleep(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms));
}
