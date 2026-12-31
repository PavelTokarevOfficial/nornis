#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/38bb87e1059510abcdf7aaf5b0c6a4f503d3fd07cb516fa41a1d796dc542dd0a/contract';
import startContract from '../../snapshots/38bb87e1059510abcdf7aaf5b0c6a4f503d3fd07cb516fa41a1d796dc542dd0a/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/979d80ea9762b592aa0f56e6d85cba5ee70fdc36550f98c1ced0af92a8dcaee6/contract';
import endContract from '../../snapshots/979d80ea9762b592aa0f56e6d85cba5ee70fdc36550f98c1ced0af92a8dcaee6/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, sql } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.dropCheckConstraint({
        schema: 'public',
        table: 'Document',
        constraint: 'Document_type_check_d8319e7e',
      }),
      this.addColumn({
        schema: 'public',
        table: 'Document',
        column: col('endDate', 'date', { codecRef: { codecId: 'pg/date-string@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'Document',
        column: col('startDate', 'date', { codecRef: { codecId: 'pg/date-string@1' } }),
      }),
      this.removeStoredValue({
        schema: 'public',
        table: 'Document',
        column: 'type',
        value: 'RULE',
        codecRef: { codecId: 'pg/text@1' },
        enumValue: { namespaceId: 'public', enum: 'DocumentType', member: 'RULE' },
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'Document',
        constraint: 'Document_type_check_e10f1161',
        expression: sql`"type" IN ('NOTE', 'SECTION', 'CHARACTER', 'LOCATION', 'PLANET', 'RACE', 'FACTION', 'ITEM', 'EVENT', 'STORY', 'TIMELINE')`,
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
