import type { SeedClient } from './seed-users.js';

export type SeedModelType = 'TEXT' | 'IMAGE';

export interface SeedModel {
  name: string;
  key: string;
  type: SeedModelType;
  description: string;
}

export interface SeedModelResult {
  created: string[];
  skipped: string[];
}

export const SEED_MODELS: readonly SeedModel[] = [
  {
    name: 'DeepSeek V4.1 Flash 1214',
    key: 'deepseek/deepseek-v4.1-flash-1214',
    type: 'TEXT',
    description:
      'Fast reasoning text model for everyday chat, worldbuilding and document edits; strong quality with a lower output price. ProxyAPI pricing: 26 ₽ per 1M input tokens and 100 ₽ per 1M output tokens, cache reads at 1.30 ₽ per 1M tokens (VAT included).',
  },
  {
    name: 'DeepSeek V4 Flash',
    key: 'deepseek/deepseek-v4-flash',
    type: 'TEXT',
    description:
      'Economical text model for simpler chat and editing tasks. ProxyAPI pricing: 20 ₽ per 1M input tokens and 40 ₽ per 1M output tokens, cache reads at 4 ₽ per 1M tokens (VAT included).',
  },
  {
    name: 'Qwen Image 2.1 Turbo',
    key: 'qwen/qwen-image-2.1-turbo',
    type: 'IMAGE',
    description:
      'Fast and affordable text-to-image and image editing model with refined portraits, textures and clear text rendering. ProxyAPI pricing: 600 ₽ per 1M input tokens and 600 ₽ per 1M output tokens (VAT included).',
  },
  {
    name: 'Qwen Image 2.1 Pro',
    key: 'qwen/qwen-image-2.1-pro',
    type: 'IMAGE',
    description:
      'Higher-fidelity text-to-image and image editing model for detailed textures, motion, portraits and print-style illustration with stronger prompt adherence than Turbo. ProxyAPI pricing: 1,578.95 ₽ per 1M input tokens and 1,578.95 ₽ per 1M output tokens (VAT included).',
  },
  {
    name: 'Qwen Image 3',
    key: 'qwen/qwen-image-3',
    type: 'IMAGE',
    description:
      'Balanced text-to-image and image editing model with accurate prompt adherence and image editing support. ProxyAPI pricing: 968.42 ₽ per 1M input tokens and 968.42 ₽ per 1M output tokens plus 0.41 ₽ per input image (VAT included).',
  },
  {
    name: 'Qwen Image 3 Pro',
    key: 'qwen/qwen-image-3-pro',
    type: 'IMAGE',
    description:
      'Flagship text-to-image and image editing model for complex scenes, fine details and typography. ProxyAPI pricing: 1,368.42 ₽ per 1M input tokens and 1,368.42 ₽ per 1M output tokens plus 0.41 ₽ per input image (VAT included).',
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
    const type = model.type;
    const description = model.description.trim();
    const existing = await client.orm.public.AiModel.where({ key })
      .select('id')
      .first();

    if (existing) {
      result.skipped.push(key);
      continue;
    }

    await client.orm.public.AiModel.create({ name, key, type, description });
    result.created.push(key);
  }

  return result;
}
