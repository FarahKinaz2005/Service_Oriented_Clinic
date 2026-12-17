import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Collection, Db, Document, MongoClient } from 'mongodb';

// Same pattern as M1 and the labs: one MongoClient per service, its OWN database (quiz_db).
@Injectable()
export class DatabaseService implements OnModuleInit, OnModuleDestroy {
  private client?: MongoClient;
  private database?: Db;

  constructor(private readonly config: ConfigService) {}

  async onModuleInit() {
    const uri = this.config.get<string>('MONGODB_URI');
    const dbName = this.config.get<string>('MONGODB_DB_NAME');
    if (!uri || !dbName || uri.includes('<db_password>')) {
      throw new Error('Set MONGODB_URI (with real credentials) and MONGODB_DB_NAME in health-quiz-service .env');
    }

    this.client = new MongoClient(uri, { serverSelectionTimeoutMS: 10000 });
    try {
      await this.client.connect();
      this.database = this.client.db(dbName);
      await this.database.command({ ping: 1 });

      const questions = this.collection('questions');
      await questions.createIndex({ id: 1 }, { unique: true });
      await this.collection('results').createIndex({ id: 1 }, { unique: true });

      if (await questions.countDocuments() === 0) {
        const now = new Date().toISOString();
        const none = (label: string) => ({ label, category: 'General', points: 0 });
        await questions.insertMany([
          {
            id: 1, order: 1, active: true, createdAt: now, text: 'What is bothering you most right now?',
            options: [
              { label: 'Tooth pain or gum problems', category: 'Dental', points: 3 },
              { label: 'Chest pain or a racing heartbeat', category: 'Cardiology', points: 3 },
              { label: 'A rash, acne or itchy skin', category: 'Dermatology', points: 3 },
              { label: 'Nothing, I just want a routine check-up', category: 'General', points: 1 },
            ],
          },
          {
            id: 2, order: 2, active: true, createdAt: now, text: 'Do you get short of breath or very tired after light activity, like climbing stairs?',
            options: [
              { label: 'Often', category: 'Cardiology', points: 2 },
              { label: 'Sometimes', category: 'Cardiology', points: 1 },
              none('Rarely or never'),
            ],
          },
          {
            id: 3, order: 3, active: true, createdAt: now, text: 'Do your gums bleed when you brush, or are your teeth sensitive to hot or cold?',
            options: [
              { label: 'Yes, often', category: 'Dental', points: 2 },
              { label: 'Sometimes', category: 'Dental', points: 1 },
              none('No'),
            ],
          },
          {
            id: 4, order: 4, active: true, createdAt: now, text: 'Have you noticed changes in your skin, such as new moles, lasting dryness or breakouts?',
            options: [
              { label: 'Yes', category: 'Dermatology', points: 2 },
              { label: 'A little', category: 'Dermatology', points: 1 },
              none('No'),
            ],
          },
          {
            id: 5, order: 5, active: true, createdAt: now, text: 'When was your last dental check-up?',
            options: [
              { label: 'More than a year ago, or never', category: 'Dental', points: 1 },
              none('Within the last year'),
            ],
          },
        ]);
      }

      const last = await questions.findOne({}, { sort: { id: -1 } });
      await this.collection<{ _id: string; value: number }>('counters').updateOne(
        { _id: 'questions' },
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
