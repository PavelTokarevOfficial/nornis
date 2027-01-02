#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/3ea59c58be6147d4f3b77ef3d3a5981f7d86e4d1a38d0bc12f144a597c398010/contract';
import endContract from '../../snapshots/3ea59c58be6147d4f3b77ef3d3a5981f7d86e4d1a38d0bc12f144a597c398010/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/979d80ea9762b592aa0f56e6d85cba5ee70fdc36550f98c1ced0af92a8dcaee6/contract';
import startContract from '../../snapshots/979d80ea9762b592aa0f56e6d85cba5ee70fdc36550f98c1ced0af92a8dcaee6/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  checkExpression,
  col,
  fn,
  lit,
  primaryKey,
  sql,
} from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'public',
        table: 'AiChat',
        columns: [
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('projectId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('title', 'text', {
            notNull: true,
            default: lit(''),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('userId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'AiMessage',
        columns: [
          col('chatId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('content', 'text', {
            notNull: true,
            default: lit(''),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('role', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('steps', 'jsonb', { codecRef: { codecId: 'pg/jsonb@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression('AiMessage_role_check_e8086ca8', sql`"role" IN ('USER', 'ASSISTANT')`),
        ],
      }),
      this.createIndex({
        schema: 'public',
        table: 'AiChat',
        index: 'AiChat_projectId_idx_a96e4d92',
        columns: ['projectId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'AiChat',
        index: 'AiChat_projectId_userId_idx_1af13cd1',
        columns: ['projectId', 'userId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'AiChat',
        index: 'AiChat_userId_idx_a489d58a',
        columns: ['userId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'AiMessage',
        index: 'AiMessage_chatId_idx_53965835',
        columns: ['chatId'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'AiChat',
        foreignKey: {
          name: 'AiChat_projectId_fkey',
          columns: ['projectId'],
          references: { schema: 'public', table: 'Project', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'AiChat',
        foreignKey: {
          name: 'AiChat_userId_fkey',
          columns: ['userId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'AiMessage',
        foreignKey: {
          name: 'AiMessage_chatId_fkey',
          columns: ['chatId'],
          references: { schema: 'public', table: 'AiChat', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
