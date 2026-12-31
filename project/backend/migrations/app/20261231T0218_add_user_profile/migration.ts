#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/312fdcdb7e6bfdda992af6b923532d4d2aa797c2af31862ead3caa7e17f015fd/contract';
import startContract from '../../snapshots/312fdcdb7e6bfdda992af6b923532d4d2aa797c2af31862ead3caa7e17f015fd/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/a28d835c8181e3d2eb4c0860760905c74661dc0820ceb5e6f8a34d74fe51a839/contract';
import endContract from '../../snapshots/a28d835c8181e3d2eb4c0860760905c74661dc0820ceb5e6f8a34d74fe51a839/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'User',
        column: col('avatarKey', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'User',
        column: col('avatarMime', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
