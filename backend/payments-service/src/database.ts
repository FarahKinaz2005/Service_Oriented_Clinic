import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Collection, Db, Document, MongoClient } from 'mongodb';

// One MongoClient for this service, connected to its OWN database (payments_db).
@Injectable()
export class DatabaseService implements OnModuleInit, OnModuleDestroy {
  private client?: MongoClient;
  private database?: Db;

  constructor(private readonly config: ConfigService) {}

  async onModuleInit() {
    const uri = this.config.get<string>('MONGODB_URI');
    const dbName = this.config.get<string>('MONGODB_DB_NAME');
    if (!uri || !dbName || uri.includes('<db_password>')) {
      throw new Error('Set MONGODB_URI (with real credentials) and MONGODB_DB_NAME in payments-service .env');
    }

    this.client = new MongoClient(uri, { serverSelectionTimeoutMS: 10000 });
    try {
      await this.client.connect();
      this.database = this.client.db(dbName);
      await this.database.command({ ping: 1 });

      const payments = this.collection('payments');
      await payments.createIndex({ id: 1 }, { unique: true });
      await payments.createIndex({ appointmentId: 1 });
      await payments.createIndex({ patientId: 1 });
      // Every webhook event is stored once: a repeated event (provider retry) is detected and ignored.
      await this.collection('webhook_events').createIndex({ eventId: 1 }, { unique: true });
      await this.collection('webhook_events').createIndex({ paymentId: 1 }); // GET /payments/:id/events

      const last = await payments.findOne({}, { sort: { id: -1 } });
      await this.collection<{ _id: string; value: number }>('counters').updateOne(
        { _id: 'payments' },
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
