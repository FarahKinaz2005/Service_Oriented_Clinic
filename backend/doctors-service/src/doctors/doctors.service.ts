import {
  BadRequestException, ForbiddenException, Injectable, NotFoundException, ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DatabaseService } from '../database.js';
import type { JwtUser } from '../common/guards/jwt-auth.guard.js';
import type { Doctor, DoctorStatus } from './doctor.types.js';
import { CreateDoctorDto } from './dto/create-doctor.dto.js';
import { UpdateDoctorDto } from './dto/update-doctor.dto.js';

type MedicalService = { id: number; name: string; price: number; durationMinutes: number; category: string };

@Injectable()
export class DoctorsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly config: ConfigService,
  ) {}

  private get doctors() {
    return this.db.collection<Doctor>('doctors');
  }

  async findAll(specialty?: string) {
    const filter = specialty ? { specialty: { $regex: `^${escapeRegex(specialty)}$`, $options: 'i' } } : {};
    return this.doctors.find(filter, { projection: { _id: 0 } }).sort({ id: 1 }).toArray();
  }

  async specialties() {
    return (await this.doctors.distinct('specialty')).sort();
  }

  async findOne(id: number) {
    const doctor = await this.doctors.findOne({ id }, { projection: { _id: 0 } });
    if (!doctor) throw new NotFoundException(`Doctor ${id} not found`);
    return doctor;
  }

  // REAL-TIME (short polling): small payload the browser asks for every few seconds.
  // "since" lets the client ask only for doctors that changed after its last poll.
  async statusBoard(since?: string) {
    const filter = since && !Number.isNaN(Date.parse(since)) ? { statusUpdatedAt: { $gt: since } } : {};
    const items = await this.doctors
      .find(filter, { projection: { _id: 0, id: 1, name: 1, specialty: 1, status: 1, statusUpdatedAt: 1 } })
      .sort({ id: 1 })
      .toArray();
    return { serverTime: new Date().toISOString(), changed: items.length, items };
  }

  async create(dto: CreateDoctorDto) {
    await this.assertServicesExist(dto.serviceIds);
    const now = new Date().toISOString();
    const doctor: Doctor = {
      id: await this.db.nextId('doctors'),
      name: dto.name.trim(),
      specialty: dto.specialty.trim(),
      experienceYears: dto.experienceYears,
      bio: dto.bio?.trim() ?? '',
      photoUrl: dto.photoUrl ?? '',
      serviceIds: dto.serviceIds,
      availableDays: dto.availableDays,
      workingHours: { start: dto.workingHours.start, end: dto.workingHours.end },
      status: 'offline',
      statusUpdatedAt: now,
      createdAt: now,
    };
    await this.doctors.insertOne({ ...doctor });
    return this.findOne(doctor.id);
  }

  async update(id: number, dto: UpdateDoctorDto) {
    await this.findOne(id);
    if (dto.serviceIds) await this.assertServicesExist(dto.serviceIds);
    const changes = Object.fromEntries(Object.entries(dto).filter(([, v]) => v !== undefined));
    if (!Object.keys(changes).length) throw new BadRequestException('Nothing to update');
    await this.doctors.updateOne({ id }, { $set: changes });
    return this.findOne(id);
  }

  // A doctor can change only their own status; an admin can change anyone's.
  async updateStatus(id: number, status: DoctorStatus, user: JwtUser) {
    if (user.role === 'doctor' && user.doctorId !== id) {
      throw new ForbiddenException('Doctors can only change their own status');
    }
    await this.findOne(id);
    await this.doctors.updateOne({ id }, { $set: { status, statusUpdatedAt: new Date().toISOString() } });
    return this.findOne(id);
  }

  async remove(id: number) {
    await this.findOne(id);
    await this.doctors.deleteOne({ id });
    return { message: `Doctor ${id} deleted` };
  }

  // INTEGRATION endpoint for the Booking service (M2):
  // "Does doctor X offer service Y?" plus the data M2 needs to create the appointment.
  async offers(doctorId: number, serviceId: number) {
    const doctor = await this.findOne(doctorId);
    const offers = doctor.serviceIds.includes(serviceId);
    const service = offers ? await this.fetchService(serviceId) : null;
    return {
      offers,
      doctor: {
        id: doctor.id, name: doctor.name, specialty: doctor.specialty,
        availableDays: doctor.availableDays, workingHours: doctor.workingHours, status: doctor.status,
      },
      service,
    };
  }

  // INTEGRATION with my second service: doctors-service -> medical-services-service over HTTP.
  private async assertServicesExist(ids: number[]) {
    for (const id of ids) await this.fetchService(id);
  }

   private async fetchService(id: number): Promise<MedicalService> {
    const base = this.config.get<string>('MEDICAL_SERVICES_URL');
    if (!base) throw new ServiceUnavailableException('MEDICAL_SERVICES_URL is not set');

    const url = `${base.trim().replace(/\/$/, '')}/medical-services/${id}`;
    let res: Response;
    try {
      res = await fetch(url, { signal: AbortSignal.timeout(10000) });
    } catch (err) {
      const e = err as Error & { cause?: unknown };
      console.error(`[doctors-service] fetch ${url} failed:`, e.name, e.message, e.cause);
      throw new ServiceUnavailableException(`medical-services-service is unavailable (${e.name}: ${e.message})`);
    }
    if (res.status === 404) throw new BadRequestException(`Medical service ${id} does not exist`);
    if (!res.ok) throw new ServiceUnavailableException(`medical-services-service returned ${res.status}`);
    return (await res.json()) as MedicalService;
  }
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
