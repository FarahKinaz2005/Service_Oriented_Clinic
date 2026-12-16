import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database.js';

export type FaqItem = { id: number; category: string; question: string; answer: string; order: number; createdAt: string };

@Injectable()
export class FaqService {
  constructor(private readonly db: DatabaseService) {}

  findAll() {
    return this.db.collection<FaqItem>('faq').find({}, { projection: { _id: 0 } }).sort({ order: 1, id: 1 }).toArray();
  }
}
