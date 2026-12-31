#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/312fdcdb7e6bfdda992af6b923532d4d2aa797c2af31862ead3caa7e17f015fd/contract';
import endContract from '../../snapshots/312fdcdb7e6bfdda992af6b923532d4d2aa797c2af31862ead3caa7e17f015fd/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/51317d63c45ea4070129109253b4fba6cb7abbbb0957706361ff4f07f5f1b28e/contract';
import startContract from '../../snapshots/51317d63c45ea4070129109253b4fba6cb7abbbb0957706361ff4f07f5f1b28e/contract.json' with { type: 'json' };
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

const { sql: db } = postgres({ contract: contractFromJson<End>(endContract) });

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'public',
        table: 'Project',
        columns: [
          col('coverImageKey', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('coverImageMime', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('description', 'text', {
            notNull: true,
            default: lit(''),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('ownerId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('slug', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('title', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('visibility', 'text', {
            notNull: true,
            default: lit('PUBLIC'),
            codecRef: { codecId: 'pg/text@1' },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'Project_visibility_check_60a8f38d',
            sql`"visibility" IN ('PUBLIC', 'PRIVATE')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'ProjectMember',
        columns: [
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('permission', 'text', {
            notNull: true,
            default: lit('READ'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('projectId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('userId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'ProjectMember_permission_check_d29e8ddb',
            sql`"permission" IN ('READ', 'EDIT')`,
          ),
        ],
      }),
      this.addColumn({
        schema: 'public',
        table: 'User',
        column: col('nickname', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.dataTransform(this.endContract, 'backfill-User-nickname', {
        backfillsColumn: { schema: 'public', table: 'User', column: 'nickname' },
        check: () =>
          db.public.User.select('id')
            .where((f, fns) => fns.eq(f.nickname, null))
            .limit(1),
        run: () =>
          db.public.User.update((f, fns) => ({
            nickname: fns
              .raw`lower(split_part(${f.email}, '@', 1)) || CASE WHEN (SELECT count(*) FROM "User" u2 WHERE lower(split_part(u2."email", '@', 1)) = lower(split_part(${f.email}, '@', 1)) AND u2."id" < ${f.id}) = 0 THEN '' ELSE '-' || (SELECT count(*) FROM "User" u2 WHERE lower(split_part(u2."email", '@', 1)) = lower(split_part(${f.email}, '@', 1)) AND u2."id" < ${f.id})::text END`.returns(
                'pg/text@1',
              ),
          })).where((f, fns) => fns.eq(f.nickname, null)),
      }),
      this.setNotNull({ schema: 'public', table: 'User', column: 'nickname' }),
      this.addUnique({
        schema: 'public',
        table: 'Project',
        constraint: 'Project_slug_key',
        columns: ['slug'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'ProjectMember',
        constraint: 'ProjectMember_projectId_userId_key',
        columns: ['projectId', 'userId'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'User',
        constraint: 'User_nickname_key',
        columns: ['nickname'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Project',
        index: 'Project_ownerId_idx_e2d0c1ef',
        columns: ['ownerId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'ProjectMember',
        index: 'ProjectMember_projectId_idx_a96e4d92',
        columns: ['projectId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'ProjectMember',
        index: 'ProjectMember_userId_idx_a489d58a',
        columns: ['userId'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Project',
        foreignKey: {
          name: 'Project_ownerId_fkey',
          columns: ['ownerId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'ProjectMember',
        foreignKey: {
          name: 'ProjectMember_projectId_fkey',
          columns: ['projectId'],
          references: { schema: 'public', table: 'Project', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'ProjectMember',
        foreignKey: {
          name: 'ProjectMember_userId_fkey',
          columns: ['userId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
