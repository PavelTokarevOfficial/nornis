import {
  MAX_SLUG_LENGTH,
  isValidManualSlug,
  slugify,
  transliterate,
} from './slug.js';

describe('slug utilities', () => {
  it('transliterates Russian letters to latin', () => {
    expect(transliterate('Привет, мир! Ёжик')).toBe('Privet, mir! Ezhik');
  });

  it('builds a lowercase ascii slug from a Russian title', () => {
    expect(slugify('  Мой Первый Мир!  ')).toBe('moy-pervyy-mir');
    expect(slugify('Hello   World')).toBe('hello-world');
  });

  it('collapses punctuation and repeated hyphens and trims hyphens', () => {
    expect(slugify('---Hello___World!!! 2026---')).toBe('hello-world-2026');
  });

  it('falls back to an empty string for titles without letters or digits', () => {
    expect(slugify('!!! ???')).toBe('');
  });

  it('limits generated slug length', () => {
    expect(slugify('a'.repeat(MAX_SLUG_LENGTH + 20))).toHaveLength(
      MAX_SLUG_LENGTH,
    );
  });

  it('validates manual slugs strictly', () => {
    expect(isValidManualSlug('my-project-2')).toBe(true);
    expect(isValidManualSlug('a')).toBe(true);
    expect(isValidManualSlug('')).toBe(false);
    expect(isValidManualSlug('My-Project')).toBe(false);
    expect(isValidManualSlug('my--project')).toBe(false);
    expect(isValidManualSlug('-my-project')).toBe(false);
    expect(isValidManualSlug('my-project-')).toBe(false);
    expect(isValidManualSlug('my_project')).toBe(false);
    expect(isValidManualSlug('my project')).toBe(false);
    expect(isValidManualSlug('a'.repeat(MAX_SLUG_LENGTH + 1))).toBe(false);
  });
});
