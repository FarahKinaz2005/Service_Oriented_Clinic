import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../database.js';
import { CreateMedicalServiceDto } from './dto/create-medical-service.dto.js';
import { UpdateMedicalServiceDto } from './dto/update-medical-service.dto.js';
import type { MedicalService } from './medical-service.types.js';

@Injectable()
export class MedicalServicesService {
  constructor(private readonly db: DatabaseService) {}

  private get services() {
    return this.db.collection<MedicalService>('services');
  }

  async findAll(category?: string, includeInactive = false) {
    const filter: Record<string, unknown> = includeInactive ? {} : { active: true };
    if (category) filter.category = { $regex: `^${escapeRegex(category)}$`, $options: 'i' };
    return this.services.find(filter, { projection: { _id: 0 } }).sort({ category: 1, id: 1 }).toArray();
  }

  async categories() {
    return (await this.services.distinct('category', { active: true })).sort();
  }

  async findOne(id: number) {
    const service = await this.services.findOne({ id }, { projection: { _id: 0 } });
    if (!service) throw new NotFoundException(`Medical service ${id} not found`);
    return service;
  }

  async create(dto: CreateMedicalServiceDto) {
    const service: MedicalService = {
      id: await this.db.nextId('services'),
      name: dto.name.trim(),
      category: dto.category.trim(),
      price: dto.price,
      durationMinutes: dto.durationMinutes,
      description: dto.description?.trim() ?? '',
      imageUrl: dto.imageUrl ?? '',
      active: dto.active ?? true,
      createdAt: new Date().toISOString(),
    };
    await this.services.insertOne({ ...service });
    return this.findOne(service.id);
  }

  async update(id: number, dto: UpdateMedicalServiceDto) {
    await this.findOne(id);
    const changes = Object.fromEntries(Object.entries(dto).filter(([, v]) => v !== undefined));
    if (!Object.keys(changes).length) throw new BadRequestException('Nothing to update');
    await this.services.updateOne({ id }, { $set: changes });
    return this.findOne(id);
  }

  async remove(id: number) {
    await this.findOne(id);
    await this.services.deleteOne({ id });
    return { message: `Medical service ${id} deleted` };
  }
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
