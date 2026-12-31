#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/38bb87e1059510abcdf7aaf5b0c6a4f503d3fd07cb516fa41a1d796dc542dd0a/contract';
import endContract from '../../snapshots/38bb87e1059510abcdf7aaf5b0c6a4f503d3fd07cb516fa41a1d796dc542dd0a/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/7337f3b19a6aae44630c752da1e0aa9bfb7c4859a271908e1580e3e844d2ddf0/contract';
import startContract from '../../snapshots/7337f3b19a6aae44630c752da1e0aa9bfb7c4859a271908e1580e3e844d2ddf0/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, sql } from '@prisma/orm-postgres/migration';
import postgres from '@prisma/orm-postgres/runtime';
import { contractFromJson } from '@prisma/orm-postgres/static';

const { raw } = postgres({ contract: contractFromJson<End>(endContract) });

const updateMatchingRoots = () =>
  raw.sql`
    WITH sections("systemKey", "title", "position") AS (
      VALUES
        ('PROJECT_DESCRIPTION', 'Описание проекта', 0),
        ('ENVIRONMENT', 'Окружение', 1),
        ('PLOT', 'Сюжет', 2)
    ), selected AS (
      SELECT
        p."id" AS "projectId",
        s."systemKey" AS "systemKey",
        s."position" AS "position",
        (
          SELECT d."id"
          FROM "Document" d
          WHERE d."projectId" = p."id"
            AND d."parentId" IS NULL
            AND d."systemKey" IS NULL
            AND d."title" = s."title"
          ORDER BY d."id" ASC
          LIMIT 1
        ) AS "documentId"
      FROM "Project" p
      CROSS JOIN sections s
    )
    UPDATE "Document" d
    SET
      "systemKey" = selected."systemKey",
      "type" = 'SECTION',
      "position" = selected."position"
    FROM selected
    WHERE d."id" = selected."documentId"
  `.affectedCount().build();

const insertMissingSections = () =>
  raw.sql`
    INSERT INTO "Document" (
      "projectId",
      "parentId",
      "position",
      "type",
      "systemKey",
      "icon",
      "title",
      "content",
      "createdAt",
      "updatedAt"
    )
    SELECT
      p."id",
      NULL,
      s."position",
      'SECTION',
      s."systemKey",
      NULL,
      s."title",
      '',
      now(),
      now()
    FROM "Project" p
    CROSS JOIN (
      VALUES
        ('PROJECT_DESCRIPTION', 'Описание проекта', 0),
        ('ENVIRONMENT', 'Окружение', 1),
        ('PLOT', 'Сюжет', 2)
    ) AS s("systemKey", "title", "position")
    WHERE NOT EXISTS (
      SELECT 1
      FROM "Document" d
      WHERE d."projectId" = p."id"
        AND d."systemKey" = s."systemKey"
    )
  `.affectedCount().build();

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'Document',
        column: col('systemKey', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.dataTransform(
        this.endContract,
        'add-system-sections-to-existing-projects',
        {
          run: [updateMatchingRoots, insertMissingSections],
        },
      ),
      this.addCheckConstraint({
        schema: 'public',
        table: 'Document',
        constraint: 'Document_systemKey_check_1914d236',
        expression: sql`"systemKey" IN ('PROJECT_DESCRIPTION', 'ENVIRONMENT', 'PLOT')`,
      }),
      this.addUnique({
        schema: 'public',
        table: 'Document',
        constraint: 'Document_projectId_systemKey_key',
        columns: ['projectId', 'systemKey'],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
