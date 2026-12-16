import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Collection, Db, Document, MongoClient } from 'mongodb';

// Same pattern as M1 and the labs: one MongoClient per service, its OWN database (support_db).
@Injectable()
export class DatabaseService implements OnModuleInit, OnModuleDestroy {
  private client?: MongoClient;
  private database?: Db;

  constructor(private readonly config: ConfigService) {}

  async onModuleInit() {
    const uri = this.config.get<string>('MONGODB_URI');
    const dbName = this.config.get<string>('MONGODB_DB_NAME');
    if (!uri || !dbName || uri.includes('<db_password>')) {
      throw new Error('Set MONGODB_URI (with real credentials) and MONGODB_DB_NAME in support-tickets-service .env');
    }

    this.client = new MongoClient(uri, { serverSelectionTimeoutMS: 10000 });
    try {
      await this.client.connect();
      this.database = this.client.db(dbName);
      await this.database.command({ ping: 1 });

      const tickets = this.collection('tickets');
      await tickets.createIndex({ id: 1 }, { unique: true });
      await tickets.createIndex({ patientId: 1, lastMessageAt: -1 });
      await tickets.createIndex({ status: 1 });

      const faq = this.collection('faq');
      await faq.createIndex({ id: 1 }, { unique: true });
      if (await faq.countDocuments() === 0) {
        const now = new Date().toISOString();
        await faq.insertMany([
          { id: 1, category: 'Booking', question: 'How do I book an appointment?', answer: 'Open a doctor profile, choose a service and pick a free slot on the Book page. You get a confirmation once payment goes through.', order: 1, createdAt: now },
          { id: 2, category: 'Booking', question: 'Can I cancel or reschedule?', answer: 'Yes. You can cancel up to 24 hours before the appointment from My appointments. See the booking policy for details.', order: 2, createdAt: now },
          { id: 3, category: 'Payments', question: 'Which payment methods do you accept?', answer: 'Card payments online. Prices are shown in EGP on the Services page.', order: 3, createdAt: now },
          { id: 4, category: 'Support', question: 'How fast does support reply?', answer: 'Usually within a few hours during working hours. Your ticket page updates by itself as soon as an admin replies.', order: 4, createdAt: now },
          { id: 5, category: 'Health quiz', question: 'Is the health quiz a diagnosis?', answer: 'No. It only suggests which of our services may be relevant. Always talk to a doctor about your symptoms.', order: 5, createdAt: now },
        ]);
      }

      const last = await tickets.findOne({}, { sort: { id: -1 } });
      await this.collection<{ _id: string; value: number }>('counters').updateOne(
        { _id: 'tickets' },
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
