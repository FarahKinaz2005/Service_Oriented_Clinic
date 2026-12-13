import {
  BadRequestException, ConflictException, Injectable, NotFoundException, OnModuleDestroy, OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Subject } from 'rxjs';
import { DatabaseService } from '../database.js';
import { type DoctorInfo, type Slot, WEEK_DAYS } from './slot.types.js';

// Every change to a slot (lock, unlock, book, release, lock expired) is pushed here.
// SlotsGateway subscribes and broadcasts it to everyone looking at that doctor + date.
export type SlotChange = { slot: Slot };

@Injectable()
export class SlotsService implements OnModuleInit, OnModuleDestroy {
  readonly changes$ = new Subject<SlotChange>();
  private sweeper?: NodeJS.Timeout;

  constructor(
    private readonly db: DatabaseService,
    private readonly config: ConfigService,
  ) {}

  private get slots() {
    return this.db.collection<Slot>('slots');
  }

  private get lockMs() {
    return Number(this.config.get('SLOT_LOCK_MS')) || 120_000;
  }

  private get slotMinutes() {
    return Number(this.config.get('SLOT_MINUTES')) || 30;
  }

  // Locks that were never confirmed are released automatically.
  onModuleInit() {
    this.sweeper = setInterval(() => void this.releaseExpiredLocks().catch(err => console.error(err)), 10_000);
  }

  onModuleDestroy() {
    if (this.sweeper) clearInterval(this.sweeper);
  }

  // ---------- Reads ----------

  // Slots of one doctor on one date. The day is generated from M1's working hours the first time it is asked for.
  async forDay(doctorId: number, date: string) {
    if (date < todayInCairo()) throw new BadRequestException('date is in the past');
    await this.ensureDay(doctorId, date);
    return this.slots.find({ doctorId, date }, { projection: { _id: 0 } }).sort({ start: 1 }).toArray();
  }

  // Summary of the next N days (used by the ISR page /doctors/[id]/schedule).
  async schedule(doctorId: number, days: number) {
    const doctor = await this.fetchDoctor(doctorId);
    const out = [];
    for (const date of nextDates(days)) {
      const day = weekDayOf(date);
      const working = doctor.availableDays.includes(day);
      if (working) await this.ensureDay(doctorId, date, doctor);
      const slots = working ? await this.slots.find({ doctorId, date }).toArray() : [];
      const nowIso = new Date().toISOString();
      out.push({
        date, day, working,
        total: slots.length,
        // free = not booked/held AND not already started (today's past slots don't count)
        free: slots.filter(s => (s.status === 'free' || isExpiredLock(s)) && s.startsAt > nowIso).length,
        booked: slots.filter(s => s.status === 'booked').length,
      });
    }
    return { doctorId, doctorName: doctor.name, workingHours: doctor.workingHours, slotMinutes: this.slotMinutes, days: out };
  }

  async findOne(id: string) {
    const slot = await this.slots.findOne({ id }, { projection: { _id: 0 } });
    if (!slot) throw new NotFoundException(`Slot ${id} not found`);
    return slot;
  }

  // ---------- Real-time locking (called by SlotsGateway) ----------

  // A patient selects a slot: it becomes "locked" for everyone else for SLOT_LOCK_MS.
  // The update is ONE atomic findOneAndUpdate, so if two patients click at the same moment only one wins.
  async lock(id: string, patientId: number) {
    const now = new Date();
    // A patient holds at most one slot at a time: free the previous one first.
    await this.unlockAllOf(patientId, id);

    const slot = await this.slots.findOneAndUpdate(
      {
        id,
        $or: [
          { status: 'free' },
          { status: 'locked', lockedBy: patientId },
          { status: 'locked', lockExpiresAt: { $lt: now.toISOString() } },
        ],
      },
      {
        $set: {
          status: 'locked', lockedBy: patientId,
          lockExpiresAt: new Date(now.getTime() + this.lockMs).toISOString(),
          updatedAt: now.toISOString(),
        },
      },
      { returnDocument: 'after', projection: { _id: 0 } },
    );
    if (!slot) {
      const current = await this.findOne(id);
      throw new ConflictException(current.status === 'booked' ? 'Slot is already booked' : 'Slot is being booked by someone else');
    }
    this.changes$.next({ slot });
    return slot;
  }

  async unlock(id: string, patientId: number) {
    const slot = await this.slots.findOneAndUpdate(
      { id, status: 'locked', lockedBy: patientId },
      { $set: freeFields() },
      { returnDocument: 'after', projection: { _id: 0 } },
    );
    if (slot) this.changes$.next({ slot });
    return slot;
  }

  // Called when a patient's socket disconnects (tab closed) or picks another slot.
  async unlockAllOf(patientId: number, exceptId?: string) {
    const held = await this.slots
      .find({ status: 'locked', lockedBy: patientId, ...(exceptId ? { id: { $ne: exceptId } } : {}) }, { projection: { _id: 0 } })
      .toArray();
    for (const s of held) await this.unlock(s.id, patientId);
  }

  private async releaseExpiredLocks() {
    const expired = await this.slots
      .find({ status: 'locked', lockExpiresAt: { $lt: new Date().toISOString() } }, { projection: { _id: 0 } })
      .toArray();
    for (const s of expired) {
      const slot = await this.slots.findOneAndUpdate(
        { id: s.id, status: 'locked', lockExpiresAt: s.lockExpiresAt },
        { $set: freeFields() },
        { returnDocument: 'after', projection: { _id: 0 } },
      );
      if (slot) this.changes$.next({ slot });
    }
  }

  // ---------- Internal endpoints (called by appointments-service) ----------

  // Books the slot if it is free, or locked by THIS patient (or the lock has expired).
  async book(id: string, patientId: number, appointmentId: number) {
    const now = new Date().toISOString();
    const slot = await this.slots.findOneAndUpdate(
      {
        id,
        $or: [
          { status: 'free' },
          { status: 'locked', lockedBy: patientId },
          { status: 'locked', lockExpiresAt: { $lt: now } },
        ],
      },
      { $set: { status: 'booked', lockedBy: patientId, lockExpiresAt: null, appointmentId, updatedAt: now } },
      { returnDocument: 'after', projection: { _id: 0 } },
    );
    if (!slot) {
      const current = await this.findOne(id);
      throw new ConflictException(current.status === 'booked' ? 'Slot is already booked' : 'Slot is locked by another patient');
    }
    this.changes$.next({ slot });
    return slot;
  }

  // The appointment was cancelled: the slot is free again for everyone.
  async release(id: string, appointmentId: number) {
    const slot = await this.slots.findOneAndUpdate(
      { id, status: 'booked', appointmentId },
      { $set: freeFields() },
      { returnDocument: 'after', projection: { _id: 0 } },
    );
    if (!slot) throw new NotFoundException(`Slot ${id} is not booked by appointment ${appointmentId}`);
    this.changes$.next({ slot });
    return slot;
  }

  // ---------- Generating a day from M1 data ----------

  private async ensureDay(doctorId: number, date: string, known?: DoctorInfo) {
    if (await this.slots.countDocuments({ doctorId, date }, { limit: 1 })) return;

    const doctor = known ?? await this.fetchDoctor(doctorId);
    if (!doctor.availableDays.includes(weekDayOf(date))) return; // the doctor does not work that day

    const now = new Date().toISOString();
    const docs: Slot[] = [];
    const step = this.slotMinutes;
    const end = toMinutes(doctor.workingHours.end);
    for (let t = toMinutes(doctor.workingHours.start); t + step <= end; t += step) {
      const start = toHHmm(t);
      docs.push({
        id: `${doctorId}-${date.replaceAll('-', '')}-${start.replace(':', '')}`,
        doctorId, date, start, end: toHHmm(t + step),
        startsAt: cairoIso(date, start),
        status: 'free', lockedBy: null, lockExpiresAt: null, appointmentId: null, updatedAt: now,
      });
    }
    if (!docs.length) return;
    try {
      await this.slots.insertMany(docs, { ordered: false });
    } catch (err) {
      // Another request generated the same day at the same moment: the unique index rejected duplicates. Fine.
      if ((err as { code?: number }).code !== 11000) throw err;
    }
  }

  // INTEGRATION with M1 (doctors-service): working days and hours.
  private async fetchDoctor(id: number): Promise<DoctorInfo> {
    const base = this.config.get<string>('DOCTORS_SERVICE_URL');
    if (!base) throw new ServiceUnavailableException('DOCTORS_SERVICE_URL is not set');
    let res: Response;
    try {
      res = await fetch(`${base.trim().replace(/\/$/, '')}/doctors/${id}`, { signal: AbortSignal.timeout(10000) });
    } catch (err) {
      console.error('[schedule-slots-service] doctors-service unreachable:', (err as Error).message);
      throw new ServiceUnavailableException('doctors-service is unavailable');
    }
    if (res.status === 404) throw new NotFoundException(`Doctor ${id} not found`);
    if (!res.ok) throw new ServiceUnavailableException(`doctors-service returned ${res.status}`);
    return (await res.json()) as DoctorInfo;
  }
}

// ---------- helpers ----------

function freeFields() {
  return { status: 'free' as const, lockedBy: null, lockExpiresAt: null, appointmentId: null, updatedAt: new Date().toISOString() };
}

function isExpiredLock(s: Slot) {
  return s.status === 'locked' && !!s.lockExpiresAt && s.lockExpiresAt < new Date().toISOString();
}

function toMinutes(hhmm: string) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

function toHHmm(min: number) {
  return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
}

export function weekDayOf(date: string) {
  return WEEK_DAYS[new Date(`${date}T00:00:00Z`).getUTCDay()];
}

export function todayInCairo() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date());
}

function nextDates(days: number) {
  const first = new Date(`${todayInCairo()}T00:00:00Z`);
  return Array.from({ length: days }, (_, i) => new Date(first.getTime() + i * 86_400_000).toISOString().slice(0, 10));
}

// "2026-12-15" + "10:00" in Cairo -> ISO instant. Egypt uses +02:00 in winter and +03:00 in summer.
function cairoIso(date: string, hhmm: string) {
  const [y, mo, d] = date.split('-').map(Number);
  const [h, mi] = hhmm.split(':').map(Number);
  const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  for (const offset of [2, 3]) {
    const candidate = new Date(Date.UTC(y, mo - 1, d, h - offset, mi));
    if (fmt.format(candidate) === hhmm) return candidate.toISOString();
  }
  return new Date(Date.UTC(y, mo - 1, d, h - 2, mi)).toISOString();
}
