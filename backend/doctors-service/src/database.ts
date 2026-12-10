import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Collection, Db, Document, MongoClient } from 'mongodb';

// Same pattern as the Week 6/7 labs: one MongoClient per service, its OWN database (doctors_db).
@Injectable()
export class DatabaseService implements OnModuleInit, OnModuleDestroy {
  private client?: MongoClient;
  private database?: Db;

  constructor(private readonly config: ConfigService) {}

  async onModuleInit() {
    const uri = this.config.get<string>('MONGODB_URI');
    const dbName = this.config.get<string>('MONGODB_DB_NAME');
    if (!uri || !dbName || uri.includes('<db_password>')) {
      throw new Error('Set MONGODB_URI (with real credentials) and MONGODB_DB_NAME in doctors-service .env');
    }

    this.client = new MongoClient(uri, { serverSelectionTimeoutMS: 10000 });
    try {
      await this.client.connect();
      this.database = this.client.db(dbName);
      await this.database.command({ ping: 1 });

      const doctors = this.collection('doctors');
      await doctors.createIndex({ id: 1 }, { unique: true });
      await doctors.createIndex({ specialty: 1 });

      if (await doctors.countDocuments() === 0) {
        const now = new Date().toISOString();
        await doctors.insertMany([
          {
            id: 1, name: 'Dr. Mona Hassan', specialty: 'Dentistry', experienceYears: 9,
            bio: 'General and cosmetic dentistry.', photoUrl: '', serviceIds: [1, 2],
            availableDays: ['Sun', 'Mon', 'Wed'], workingHours: { start: '10:00', end: '16:00' },
            status: 'available', statusUpdatedAt: now, createdAt: now,
          },
          {
            id: 2, name: 'Dr. Karim Adel', specialty: 'Cardiology', experienceYears: 14,
            bio: 'Heart health check-ups and ECG.', photoUrl: '', serviceIds: [3],
            availableDays: ['Tue', 'Thu'], workingHours: { start: '12:00', end: '20:00' },
            status: 'busy', statusUpdatedAt: now, createdAt: now,
          },
          {
            id: 3, name: 'Dr. Salma Youssef', specialty: 'Dermatology', experienceYears: 6,
            bio: 'Skin care and dermatology consultations.', photoUrl: '', serviceIds: [4],
            availableDays: ['Sat', 'Mon'], workingHours: { start: '09:00', end: '14:00' },
            status: 'offline', statusUpdatedAt: now, createdAt: now,
          },
        ]);
      }

      const last = await doctors.findOne({}, { sort: { id: -1 } });
      await this.collection<{ _id: string; value: number }>('counters').updateOne(
        { _id: 'doctors' },
        { $max: { value: typeof last?.id === 'number' ? last.id : 0 } },
        { upsert: true },
      );
      console.log(`Connected to MongoDB Atlas database: ${dbName}`);
    } catch (error) {
      await this.client.close();
      throw error;
    }
  }

  collection<T extends Document = Document>(name: string): Collection<T> {
    if (!this.database) throw new Error('MongoDB connection is not ready');
    return this.database.collection<T>(name);
  }

  async nextId(name: string): Promise<number> {
    const counter = await this.collection<{ _id: string; value: number }>('counters').findOneAndUpdate(
      { _id: name },
      { $inc: { value: 1 } },
      { upsert: true, returnDocument: 'after' },
    );
    if (!counter) throw new Error('Could not generate ID');
    return counter.value;
  }

  async onModuleDestroy() {
    await this.client?.close();
  }
}
