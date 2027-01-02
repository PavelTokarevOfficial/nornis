import type { SeedClient } from './seed-users.js';

export interface SeedModel {
  name: string;
  key: string;
}

export interface SeedModelResult {
  created: string[];
  skipped: string[];
}

export const SEED_MODELS: readonly SeedModel[] = [
  {
    name: 'DeepSeek V4.1 Flash 1214',
    key: 'deepseek/deepseek-v4.1-flash-1214',
  },
  {
    name: 'DeepSeek V4 Flash',
    key: 'deepseek/deepseek-v4-flash',
  },
];

/**
 * Creates missing AI models and leaves existing rows with the same key
 * untouched.
 */
export async function seedModels(
  client: SeedClient,
  models: readonly SeedModel[],
): Promise<SeedModelResult> {
  const result: SeedModelResult = { created: [], skipped: [] };

  for (const model of models) {
    const key = model.key.trim();
    const name = model.name.trim();
    const existing = await client.orm.public.AiModel.where({ key })
      .select('id')
      .first();

    if (existing) {
      result.skipped.push(key);
      continue;
    }

    await client.orm.public.AiModel.create({ name, key });
    result.created.push(key);
  }

  return result;
}
