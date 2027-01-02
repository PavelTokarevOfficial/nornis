#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/3aae7a790d985903f0f25ee5d1a6b8f940c36b25275bdf693f0e662047a1086f/contract';
import endContract from '../../snapshots/3aae7a790d985903f0f25ee5d1a6b8f940c36b25275bdf693f0e662047a1086f/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/d458eccf2fe0029dd0cf4d2ec2101030f8c486856a45d836f7352a0f9426b4e1/contract';
import startContract from '../../snapshots/d458eccf2fe0029dd0cf4d2ec2101030f8c486856a45d836f7352a0f9426b4e1/contract.json' with { type: 'json' };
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
import postgres from '@prisma/orm-postgres/runtime';
import { contractFromJson } from '@prisma/orm-postgres/static';

const { raw } = postgres({ contract: contractFromJson<End>(endContract) });

// MVP data-loss migration: legacy SECTION rows, their child documents and
// images are discarded instead of being migrated. Only remaining top-level
// documents are attached to PROJECT_DESCRIPTION. The SQL query builder cannot
// express DELETE by predicate, so the data transform uses raw SQL.
const pendingMigrationCheck = () =>
  raw.sql`
    SELECT 1 AS pending
    FROM "Document"
    WHERE "type" = 'SECTION'
       OR ("parentId" IS NULL AND "type" <> 'SECTION' AND "sectionKey" IS NULL)
    LIMIT 1
  `
    .returnsRow({ pending: { codecId: 'pg/int4@1', nullable: false } })
    .build();

const deleteLegacySections = () =>
  raw.sql`
    DELETE FROM "Document"
    WHERE "type" = 'SECTION'
  `
    .affectedCount()
    .build();

const attachRootDocuments = () =>
  raw.sql`
    UPDATE "Document"
    SET "sectionKey" = 'PROJECT_DESCRIPTION'
    WHERE "parentId" IS NULL
      AND "type" <> 'SECTION'
      AND "sectionKey" IS NULL
  `
    .affectedCount()
    .build();

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'public',
        table: 'ProjectSection',
        columns: [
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
          col('key', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('projectId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'ProjectSection_key_check_d6aab579',
            sql`"key" IN ('PROJECT_DESCRIPTION', 'ENVIRONMENT', 'PLOT')`,
          ),
        ],
      }),
      this.addColumn({
        schema: 'public',
        table: 'Document',
        column: col('sectionKey', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'DocumentImage',
        column: col('sectionId', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
      }),
      this.dropNotNull({ schema: 'public', table: 'DocumentImage', column: 'documentId' }),
      this.dataTransform(this.endContract, 'migrate-document-system-sections', {
        check: pendingMigrationCheck,
        run: [deleteLegacySections, attachRootDocuments],
      }),
      this.dropConstraint({
        schema: 'public',
        table: 'Document',
        constraint: 'Document_projectId_systemKey_key',
      }),
      this.dropCheckConstraint({
        schema: 'public',
        table: 'Document',
        constraint: 'Document_systemKey_check_1914d236',
      }),
      this.dropColumn({ schema: 'public', table: 'Document', column: 'systemKey' }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'Document',
        constraint: 'Document_sectionKey_check_9f0152ed',
        expression: sql`"sectionKey" IN ('PROJECT_DESCRIPTION', 'ENVIRONMENT', 'PLOT')`,
      }),
      this.addUnique({
        schema: 'public',
        table: 'ProjectSection',
        constraint: 'ProjectSection_projectId_key_key',
        columns: ['projectId', 'key'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Document',
        index: 'Document_projectId_sectionKey_idx_5edeae5a',
        columns: ['projectId', 'sectionKey'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'DocumentImage',
        index: 'DocumentImage_sectionId_idx_5d1ea56b',
        columns: ['sectionId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'ProjectSection',
        index: 'ProjectSection_projectId_idx_a96e4d92',
        columns: ['projectId'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'ProjectSection',
        foreignKey: {
          name: 'ProjectSection_projectId_fkey',
          columns: ['projectId'],
          references: { schema: 'public', table: 'Project', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'DocumentImage',
        foreignKey: {
          name: 'DocumentImage_sectionId_fkey',
          columns: ['sectionId'],
          references: { schema: 'public', table: 'ProjectSection', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
