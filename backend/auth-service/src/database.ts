import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Collection, Db, Document, MongoClient } from 'mongodb';

// First user id handed out. Starts at 1000 so a real account never collides with the
// dev tokens from scripts/make-dev-token.mjs (patient 5, admin 999, ...).
const FIRST_USER_ID = 1000;

// One MongoClient for this service, connected to its OWN database (auth_db).
@Injectable()
export class DatabaseService implements OnModuleInit, OnModuleDestroy {
  private client?: MongoClient;
  private database?: Db;

  constructor(private readonly config: ConfigService) {}

  async onModuleInit() {
    const uri = this.config.get<string>('MONGODB_URI');
    const dbName = this.config.get<string>('MONGODB_DB_NAME');
    if (!uri || !dbName || uri.includes('<db_password>')) {
      throw new Error('Set MONGODB_URI (with real credentials) and MONGODB_DB_NAME in auth-service .env');
    }

    this.client = new MongoClient(uri, { serverSelectionTimeoutMS: 10000 });
    try {
      await this.client.connect();
      this.database = this.client.db(dbName);
      await this.database.command({ ping: 1 });

      const users = this.collection('users');
      await users.createIndex({ id: 1 }, { unique: true });
      // One account per e-mail (stored lower-case).
      await users.createIndex({ email: 1 }, { unique: true });

      const last = await users.findOne({}, { sort: { id: -1 } });
      await this.collection<{ _id: string; value: number }>('counters').updateOne(
        { _id: 'users' },
        { $max: { value: Math.max(FIRST_USER_ID - 1, typeof last?.id === 'number' ? last.id : 0) } },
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
