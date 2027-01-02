#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/d458eccf2fe0029dd0cf4d2ec2101030f8c486856a45d836f7352a0f9426b4e1/contract';
import endContract from '../../snapshots/d458eccf2fe0029dd0cf4d2ec2101030f8c486856a45d836f7352a0f9426b4e1/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/ec45e07d4c699773cd6be95a70cc9074599b8a1810618204166042eaad4d091a/contract';
import startContract from '../../snapshots/ec45e07d4c699773cd6be95a70cc9074599b8a1810618204166042eaad4d091a/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, primaryKey } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'public',
        table: 'AiModel',
        columns: [
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('key', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('name', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.addColumn({
        schema: 'public',
        table: 'AiChat',
        column: col('modelId', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
      }),
      this.addUnique({
        schema: 'public',
        table: 'AiModel',
        constraint: 'AiModel_key_key',
        columns: ['key'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'AiChat',
        index: 'AiChat_modelId_idx_a8222b0e',
        columns: ['modelId'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'AiChat',
        foreignKey: {
          name: 'AiChat_modelId_fkey',
          columns: ['modelId'],
          references: { schema: 'public', table: 'AiModel', columns: ['id'] },
          onDelete: 'setNull',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
