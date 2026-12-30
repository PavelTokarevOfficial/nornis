import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { db } from './db.js';

@Injectable()
export class PrismaService implements OnModuleDestroy {
  readonly client = db;

  async ping(): Promise<void> {
    await db.orm.public.User.select('id').limit(1).all();
  }

  async onModuleDestroy(): Promise<void> {
    await db.close();
  }
}
