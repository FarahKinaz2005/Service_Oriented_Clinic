import { Global, Module } from '@nestjs/common';
import { DatabaseService } from './database.js';

// MODULE (global): one DatabaseService (one MongoClient) shared by TicketsModule and FaqModule.
@Global()
@Module({
  providers: [DatabaseService],
  exports: [DatabaseService],
})
export class DatabaseModule {}
