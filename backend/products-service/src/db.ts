import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Db, MongoClient } from 'mongodb';

@Injectable()
export class Database implements OnModuleInit {
  db: Db;
  constructor(private readonly config: ConfigService) {}
  async onModuleInit() {
    const client = new MongoClient(this.config.getOrThrow<string>('MONGODB_URI'));
    await client.connect();
    this.db = client.db(this.config.getOrThrow<string>('MONGODB_DB_NAME'));
  }
  async nextId(name: string): Promise<number> {
    const c = await this.db.collection<{ _id: string; n: number }>('counters')
      .findOneAndUpdate({ _id: name }, { $inc: { n: 1 } }, { upsert: true, returnDocument: 'after' });
    return c!.n;
  }
}
