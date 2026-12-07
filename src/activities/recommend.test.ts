import { describe, expect, it } from 'vitest';
import { recommendActivities, passesAutomatedSafetyRules, passesAutomatedPublicationChecks, checkEditorialConsistency, validateRecommendationInput } from './recommend';
import { ACTIVITY_CATALOG } from '../data/activities';
import type { Activity } from './types';
const base = ACTIVITY_CATALOG[0];
let testCardCounter = 0;
const makeCard = (overrides: Partial<Activity> = {}): Activity => ({ ...base, ...overrides, id: `test-${++testCardCounter}`, editorialStatus: 'published' });

describe('automated publication checks', () => {
  it('requires both a valid card structure and passing safety rules', () => {
    const safePublished = makeCard({ hasSmallParts: false, chokingHazard: false, active: false, supervisionRequired: false, constantAttentionRequired: false });
    expect(passesAutomatedPublicationChecks(safePublished)).toBe(true);
    expect(passesAutomatedPublicationChecks(makeCard({ title: '' }))).toBe(false);
    expect(passesAutomatedPublicationChecks(makeCard({ chokingHazard: true, ageRanges: ['3-6'], supervisionRequired: true, constantAttentionRequired: false, adultParticipation: 'medium' }))).toBe(false);
  });
  it('reports structural and safety errors for published cards but ignores drafts', () => {
    const invalidPublished = makeCard({ title: '' });
    const unsafePublished = makeCard({ chokingHazard: true, ageRanges: ['3-6'], supervisionRequired: true, constantAttentionRequired: false, adultParticipation: 'medium' });
    const draft = { ...base };
    const result = checkEditorialConsistency([invalidPublished, unsafePublished, draft]);
    expect(result.errors).toHaveLength(2);
    expect(result.errors[0].reasons).toContain('title must be a non-empty string');
    expect(result.errors[1].reasons).toContain('choking hazard: constant attention required');
  });
});

describe('automated safety rules', () => {
  it('rejects small parts for ages below 3', () => { const result = passesAutomatedSafetyRules(makeCard({ hasSmallParts: true, ageRanges: ['1-3'], supervisionRequired: true, constantAttentionRequired: true })); expect(result.rulesPassed).toBe(false); expect(result.reasons).toContain('small parts: not allowed for age 1-3'); });
  it('requires continuous attention for choking hazard', () => { const result = passesAutomatedSafetyRules(makeCard({ chokingHazard: true, ageRanges: ['3-6'], supervisionRequired: true, constantAttentionRequired: false, adultParticipation: 'medium' })); expect(result.rulesPassed).toBe(false); });
  it('blocks known choking hazards for every age, including 3-6, from publication and recommendations', () => {
    const card = makeCard({ chokingHazard: true, ageRanges: ['3-6'], supervisionRequired: true, constantAttentionRequired: true, adultParticipation: 'high' });
    const result = passesAutomatedSafetyRules(card);
    expect(result.rulesPassed).toBe(false);
    expect(result.reasons).toContain('choking hazard: blocked from publication and recommendations');
    expect(passesAutomatedPublicationChecks(card)).toBe(false);
    expect(recommendActivities([card], {}).items).toHaveLength(0);
  });
  it('does not equate passing automated rules with editorial publication', () => { const result = recommendActivities([base], {}); expect(result.items).toHaveLength(0); });
  it('rejects active activities without constant attention', () => { const result = passesAutomatedSafetyRules(makeCard({ active: true, supervisionRequired: true, constantAttentionRequired: false })); expect(result.rulesPassed).toBe(false); });
});

describe('input validation', () => {
  it('accepts a plain empty object', () => expect(validateRecommendationInput({})).toEqual({}));
  it('rejects arrays', () => expect(() => validateRecommendationInput([])).toThrow(/plain object/));
  it('rejects Date instances', () => expect(() => validateRecommendationInput(new Date())).toThrow(/plain object/));
  it('rejects unknown keys', () => expect(() => validateRecommendationInput({ foo: 'bar' })).toThrow(/unknown field/));
  it('rejects child age as a recommendation input', () => expect(() => validateRecommendationInput({ ageRange: '1-3' })).toThrow(/unknown field/));
  it('rejects none mixed with another material', () => expect(() => validateRecommendationInput({ materials: ['none', 'paper'] })).toThrow(/none/));
  it('accepts null as an unlimited time filter', () => expect(validateRecommendationInput({ timeMinutes: null })).toEqual({ timeMinutes: null }));
});

describe('recommendation pipeline', () => {
  it('does not expose needs-review drafts', () => expect(recommendActivities(ACTIVITY_CATALOG, {}).items).toHaveLength(0));
  it('returns an explanatory empty state while the editorial catalog is unpublished', () => { const result = recommendActivities(ACTIVITY_CATALOG, {}); expect(result.items).toEqual([]); expect(result.reasonIfEmpty).toMatch(/нет опубликованных занятий/i); });
  it('matches an activity requiring multiple materials only when all are selected', () => {
    const card = makeCard({ id: 'two-materials', editorialStatus: 'published', ageRanges: ['3-6'], requiredMaterials: ['paper', 'pencils'], optionalMaterials: [], supervisionRequired: false, constantAttentionRequired: false, hasSmallParts: false, chokingHazard: false, active: false });
    expect(recommendActivities([card], { materials: ['paper'] }).items).toHaveLength(0);
    expect(recommendActivities([card], { materials: ['paper', 'pencils'] }).items).toHaveLength(1);
  });
  it('does not return duplicates for duplicate IDs', () => { const published = makeCard({ id: 'duplicate', editorialStatus: 'published', hasSmallParts: false, chokingHazard: false, active: false, supervisionRequired: false, constantAttentionRequired: false }); const result = recommendActivities([published, published], {}); expect(result.items).toHaveLength(1); });
  it('includes activities with unspecified duration when no time limit is selected', () => { const card = makeCard({ durationMinutes: null, hasSmallParts: false, chokingHazard: false, active: false, supervisionRequired: false, constantAttentionRequired: false }); expect(recommendActivities([card], { timeMinutes: null }).items).toHaveLength(1); });
});
