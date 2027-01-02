import { randomUUID } from 'node:crypto';
import { db } from './db.js';
import { SEED_MODELS, seedModels } from './seed-models.js';

describe('seedModels', () => {
  const keys: string[] = [];

  function uniqueKey(): string {
    const key = `seed-test/model-${randomUUID()}`;
    keys.push(key);
    return key;
  }

  afterAll(async () => {
    for (const key of keys) {
      await db.orm.public.AiModel.where({ key }).deleteAll();
    }
    await db.close();
  });

  it('defines text and image ProxyAPI models with descriptions in code', () => {
    expect(SEED_MODELS.map((model) => ({
      name: model.name,
      key: model.key,
      type: model.type,
    }))).toEqual([
      {
        name: 'DeepSeek V4.1 Flash 1214',
        key: 'deepseek/deepseek-v4.1-flash-1214',
        type: 'TEXT',
      },
      {
        name: 'DeepSeek V4 Flash',
        key: 'deepseek/deepseek-v4-flash',
        type: 'TEXT',
      },
      {
        name: 'Qwen Image 2.1 Turbo',
        key: 'qwen/qwen-image-2.1-turbo',
        type: 'IMAGE',
      },
      {
        name: 'Qwen Image 2.1 Pro',
        key: 'qwen/qwen-image-2.1-pro',
        type: 'IMAGE',
      },
      {
        name: 'Qwen Image 3',
        key: 'qwen/qwen-image-3',
        type: 'IMAGE',
      },
      {
        name: 'Qwen Image 3 Pro',
        key: 'qwen/qwen-image-3-pro',
        type: 'IMAGE',
      },
    ]);
    for (const model of SEED_MODELS) {
      expect(model.description.length).toBeGreaterThan(0);
    }
    expect(SEED_MODELS.find((model) => model.key === 'qwen/qwen-image-2.1-turbo')?.description)
      .toContain('600 ₽');
  });

  it('creates missing models once and skips existing keys', async () => {
    const firstKey = uniqueKey();
    const secondKey = uniqueKey();
    const models = [
      {
        name: 'First model',
        key: `  ${firstKey}  `,
        type: 'IMAGE' as const,
        description: '  First description  ',
      },
      {
        name: 'Second model',
        key: secondKey,
        type: 'TEXT' as const,
        description: 'Second description',
      },
    ];

    const first = await seedModels(db, models);
    expect(first).toEqual({
      created: [firstKey, secondKey],
      skipped: [],
    });

    const created = await db.orm.public.AiModel.where({ key: firstKey }).first();
    expect(created).not.toBeNull();
    expect(created!.name).toBe('First model');
    expect(created!.key).toBe(firstKey);
    expect(created!.type).toBe('IMAGE');
    expect(created!.description).toBe('First description');

    const second = await seedModels(db, models);
    expect(second).toEqual({
      created: [],
      skipped: [firstKey, secondKey],
    });

    const rows = await db.orm.public.AiModel.where((model) =>
      model.key.in([firstKey, secondKey]),
    ).all();
    expect(rows).toHaveLength(2);
  });

  it('does not modify an existing model with the same key', async () => {
    const key = uniqueKey();
    const existing = await db.orm.public.AiModel.create({
      name: 'Existing custom name',
      key,
    });

    const result = await seedModels(db, [
      {
        name: 'Replacement name',
        key,
        type: 'IMAGE',
        description: 'Replacement description',
      },
    ]);
    expect(result).toEqual({ created: [], skipped: [key] });

    const row = await db.orm.public.AiModel.where({ id: existing.id }).first();
    expect(row).toEqual(existing);
  });
});
