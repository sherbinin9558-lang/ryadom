import { describe, expect, it } from 'vitest';
import { validateActivity, validateActivityCollection } from './validate';
import { recommendActivities } from './recommend';
import { ACTIVITY_CATALOG } from '../data/activities';
import { ACTIVITY_CATEGORIES, ACTIVITY_CATEGORY_LABELS } from './types';

describe('activity category labels', () => {
  it('provides a Russian label for every supported category', () => {
    expect(Object.keys(ACTIVITY_CATEGORY_LABELS).sort()).toEqual([...ACTIVITY_CATEGORIES].sort());
    for (const category of ACTIVITY_CATEGORIES) expect(ACTIVITY_CATEGORY_LABELS[category].trim().length).toBeGreaterThan(0);
  });
});

describe('catalog safety metadata', () => {
  it('requires continuous adult attention for infant and toddler activities', () => {
    for (const id of ['finger-games', 'book-travel']) {
      const activity = ACTIVITY_CATALOG.find((item) => item.id === id);
      expect(activity).toBeDefined();
      expect(activity?.supervisionRequired).toBe(true);
      expect(activity?.constantAttentionRequired).toBe(true);
    }
  });
  it('keeps the movement activity equipment-free and continuously supervised', () => {
    const activity = ACTIVITY_CATALOG.find((item) => item.id === 'pillow-obstacle');
    expect(activity?.requiredMaterials).toEqual(['none']);
    expect(activity?.supervisionRequired).toBe(true);
    expect(activity?.constantAttentionRequired).toBe(true);
    expect(activity?.active).toBe(true);
  });
  it('keeps the drawing draft explicitly flagged for choking risk', () => {
    const activity = ACTIVITY_CATALOG.find((item) => item.id === 'drawing-wax');
    expect(activity?.chokingHazard).toBe(true);
    expect(activity?.editorialStatus).toBe('needs-review');
  });
});

describe('validateActivity', () => {
  it('accepts structurally valid editorial drafts', () => { for (const card of ACTIVITY_CATALOG) expect(validateActivity(card).ok).toBe(true); });
  it('rejects missing editorial metadata and variants', () => { const { category: _category, imageUrl: _imageUrl, simplerVariant: _simple, harderVariant: _hard, ...incomplete } = ACTIVITY_CATALOG[0]; const result = validateActivity(incomplete); expect(result.ok).toBe(false); expect(result.errors).toContain('category is required'); expect(result.errors).toContain('imageUrl is required'); expect(result.errors).toContain('simplerVariant is required'); expect(result.errors).toContain('harderVariant is required'); });
  it('rejects unsafe image URL schemes', () => { const result = validateActivity({ ...ACTIVITY_CATALOG[0], imageUrl: 'javascript:alert(1)' }); expect(result.ok).toBe(false); expect(result.errors).toContain('imageUrl must be null, a root-relative path, or an https URL'); });
  it('rejects null and arrays', () => { expect(validateActivity(null).ok).toBe(false); expect(validateActivity([]).ok).toBe(false); });
  it('rejects unknown activity fields', () => { const result = validateActivity({ ...ACTIVITY_CATALOG[0], unexpected: true }); expect(result.ok).toBe(false); expect(result.errors).toContain('unknown field: unexpected'); });
  it('rejects constant attention without supervision', () => { const result = validateActivity({ ...ACTIVITY_CATALOG[0], constantAttentionRequired: true, supervisionRequired: false }); expect(result.ok).toBe(false); expect(result.errors).toContain('constantAttentionRequired requires supervisionRequired'); });
  it('does not infer small-parts from choking hazard', () => { const result = validateActivity({ ...ACTIVITY_CATALOG[0], hasSmallParts: false, chokingHazard: true }); expect(result.ok).toBe(true); });
  it('rejects overlapping required and optional materials', () => { const result = validateActivity({ ...ACTIVITY_CATALOG[0], requiredMaterials: ['paper'], optionalMaterials: ['paper'] }); expect(result.ok).toBe(false); expect(result.errors).toContain('requiredMaterials and optionalMaterials overlap'); });
});
describe('validateActivityCollection', () => {
  it('validates catalog entries and preserves their editorial status without auto-publishing', () => {
    const result = validateActivityCollection(ACTIVITY_CATALOG);
    expect(result.valid).toHaveLength(ACTIVITY_CATALOG.length);
    expect(result.errors).toHaveLength(0);
    expect(result.valid.find((item) => item.id === 'book-travel')?.editorialStatus).toBe('published');
    expect(result.valid.filter((item) => item.editorialStatus === 'needs-review').map((item) => item.id)).toEqual(['finger-games', 'drawing-wax', 'pillow-obstacle']);
  });
  it('rejects a non-array collection at the recommendation boundary', () => { expect(() => recommendActivities({} as never, {})).toThrow(/activities must be an array/); });
  it('removes duplicate IDs from valid output', () => { const result = validateActivityCollection([ACTIVITY_CATALOG[0], ACTIVITY_CATALOG[0]]); expect(result.valid).toHaveLength(1); expect(result.duplicateIds).toEqual([ACTIVITY_CATALOG[0].id]); });
});
