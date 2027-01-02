#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/3aae7a790d985903f0f25ee5d1a6b8f940c36b25275bdf693f0e662047a1086f/contract';
import startContract from '../../snapshots/3aae7a790d985903f0f25ee5d1a6b8f940c36b25275bdf693f0e662047a1086f/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/72f54d967f004055e7f475db15b1cc2dd535493fe80d422f282c36fe04e0d575/contract';
import endContract from '../../snapshots/72f54d967f004055e7f475db15b1cc2dd535493fe80d422f282c36fe04e0d575/contract.json' with { type: 'json' };
import { Migration, MigrationCLI } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [this.dropColumn({ schema: 'public', table: 'Document', column: 'icon' })];
  }
}

MigrationCLI.run(import.meta.url, M);
