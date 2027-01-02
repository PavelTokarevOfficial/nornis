#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/3ea59c58be6147d4f3b77ef3d3a5981f7d86e4d1a38d0bc12f144a597c398010/contract';
import startContract from '../../snapshots/3ea59c58be6147d4f3b77ef3d3a5981f7d86e4d1a38d0bc12f144a597c398010/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/ec45e07d4c699773cd6be95a70cc9074599b8a1810618204166042eaad4d091a/contract';
import endContract from '../../snapshots/ec45e07d4c699773cd6be95a70cc9074599b8a1810618204166042eaad4d091a/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, lit } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'AiMessage',
        column: col('reasoning', 'text', {
          notNull: true,
          default: lit(''),
          codecRef: { codecId: 'pg/text@1' },
        }),
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
