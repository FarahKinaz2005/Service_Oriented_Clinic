import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Collection, Db, Document, MongoClient } from 'mongodb';

// One MongoClient for this service, connected to its OWN database (medical_services_db).
@Injectable()
export class DatabaseService implements OnModuleInit, OnModuleDestroy {
  private client?: MongoClient;
  private database?: Db;

  constructor(private readonly config: ConfigService) {}

  async onModuleInit() {
    const uri = this.config.get<string>('MONGODB_URI');
    const dbName = this.config.get<string>('MONGODB_DB_NAME');
    if (!uri || !dbName || uri.includes('<db_password>')) {
      throw new Error('Set MONGODB_URI (with real credentials) and MONGODB_DB_NAME in medical-services-service .env');
    }

    this.client = new MongoClient(uri, { serverSelectionTimeoutMS: 10000 });
    try {
      await this.client.connect();
      this.database = this.client.db(dbName);
      await this.database.command({ ping: 1 });

      const services = this.collection('services');
      await services.createIndex({ id: 1 }, { unique: true });
      await services.createIndex({ category: 1 });

      if (await services.countDocuments() === 0) {
        const now = new Date().toISOString();
        await services.insertMany([
          { id: 1, name: 'Teeth Cleaning', category: 'Dental', price: 600, durationMinutes: 30, description: 'Scaling and polishing.', imageUrl: '', active: true, createdAt: now },
          { id: 2, name: 'Teeth Whitening', category: 'Dental', price: 2500, durationMinutes: 60, description: 'In-clinic whitening session.', imageUrl: '', active: true, createdAt: now },
          { id: 3, name: 'ECG Check-up', category: 'Cardiology', price: 900, durationMinutes: 30, description: 'Resting ECG with doctor review.', imageUrl: '', active: true, createdAt: now },
          { id: 4, name: 'Skin Consultation', category: 'Dermatology', price: 700, durationMinutes: 20, description: 'First visit dermatology consultation.', imageUrl: '', active: true, createdAt: now },
        ]);
      }

      const last = await services.findOne({}, { sort: { id: -1 } });
      await this.collection<{ _id: string; value: number }>('counters').updateOne(
        { _id: 'services' },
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
