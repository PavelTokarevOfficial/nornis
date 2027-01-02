#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/72f54d967f004055e7f475db15b1cc2dd535493fe80d422f282c36fe04e0d575/contract';
import startContract from '../../snapshots/72f54d967f004055e7f475db15b1cc2dd535493fe80d422f282c36fe04e0d575/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/b505d3e90edfa9b6b48915a8342bea91a0b17c4573416a51b5884d4a7085a64f/contract';
import endContract from '../../snapshots/b505d3e90edfa9b6b48915a8342bea91a0b17c4573416a51b5884d4a7085a64f/contract.json' with { type: 'json' };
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
        table: 'AiImageGeneration',
        columns: [
          col('alt', 'text', {
            notNull: true,
            default: lit(''),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('chatId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('documentId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('errorCode', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('imageId', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
          col('imageModelId', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
          col('messageId', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
          col('prompt', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('status', 'text', {
            notNull: true,
            default: lit('PENDING'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('stepId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'AiImageGeneration_status_check_eb210604',
            sql`"status" IN ('PENDING', 'PROCESSING', 'APPROVED', 'REJECTED', 'FAILED')`,
          ),
        ],
      }),
      this.addColumn({
        schema: 'public',
        table: 'AiChat',
        column: col('imageModelId', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'AiModel',
        column: col('description', 'text', {
          notNull: true,
          default: lit(''),
          codecRef: { codecId: 'pg/text@1' },
        }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'AiModel',
        column: col('type', 'text', {
          notNull: true,
          default: lit('TEXT'),
          codecRef: { codecId: 'pg/text@1' },
        }),
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'AiModel',
        constraint: 'AiModel_type_check_c9a41325',
        expression: sql`"type" IN ('TEXT', 'IMAGE')`,
      }),
      this.createIndex({
        schema: 'public',
        table: 'AiChat',
        index: 'AiChat_imageModelId_idx_338e5df1',
        columns: ['imageModelId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'AiImageGeneration',
        index: 'AiImageGeneration_chatId_idx_53965835',
        columns: ['chatId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'AiImageGeneration',
        index: 'AiImageGeneration_imageModelId_idx_338e5df1',
        columns: ['imageModelId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'AiImageGeneration',
        index: 'AiImageGeneration_messageId_idx_3cdded8d',
        columns: ['messageId'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'AiChat',
        foreignKey: {
          name: 'AiChat_imageModelId_fkey',
          columns: ['imageModelId'],
          references: { schema: 'public', table: 'AiModel', columns: ['id'] },
          onDelete: 'setNull',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'AiImageGeneration',
        foreignKey: {
          name: 'AiImageGeneration_chatId_fkey',
          columns: ['chatId'],
          references: { schema: 'public', table: 'AiChat', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'AiImageGeneration',
        foreignKey: {
          name: 'AiImageGeneration_imageModelId_fkey',
          columns: ['imageModelId'],
          references: { schema: 'public', table: 'AiModel', columns: ['id'] },
          onDelete: 'setNull',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'AiImageGeneration',
        foreignKey: {
          name: 'AiImageGeneration_messageId_fkey',
          columns: ['messageId'],
          references: { schema: 'public', table: 'AiMessage', columns: ['id'] },
          onDelete: 'setNull',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
