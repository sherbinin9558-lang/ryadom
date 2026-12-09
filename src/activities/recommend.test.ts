import { describe, expect, it } from 'vitest';
import { AGE_RANGES } from './types';
import { recommendActivities, passesAutomatedSafetyRules, passesAutomatedPublicationChecks, checkEditorialConsistency, validateRecommendationInput } from './recommend';
import { ACTIVITY_CATALOG } from '../data/activities';
import type { Activity } from './types';
const base = ACTIVITY_CATALOG[0];
let testCardCounter = 0;
const makeCard = (overrides: Partial<Activity> = {}): Activity => ({ ...base, ...overrides, ageRanges: overrides.ageRanges ?? [...AGE_RANGES], id: `test-${++testCardCounter}`, editorialStatus: 'published' });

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
  it('keeps narrow-age cards out when no age is selected without rejecting their editorially approved ranges', () => {
    const narrow = makeCard({ ageRanges: ['1-3', '3-6'] });
    expect(recommendActivities([narrow], {}).items).toHaveLength(0);
    expect(passesAutomatedPublicationChecks(narrow)).toBe(true);
    expect(checkEditorialConsistency([narrow]).errors).toEqual([]);
  });
  it('filters a published card by the selected age range and keeps the unknown-age fallback strict', () => {
    const narrow = makeCard({ ageRanges: ['1-3', '3-6'] });
    expect(recommendActivities([narrow], { ageRange: '1-3' }).items).toHaveLength(1);
    expect(recommendActivities([narrow], { ageRange: '3-6' }).items).toHaveLength(1);
    expect(recommendActivities([narrow], { ageRange: '0-1' }).items).toHaveLength(0);
    expect(recommendActivities([narrow], {}).items).toHaveLength(0);
  });
  it('explains when no published card is approved for the selected age range', () => {
    const result = recommendActivities(ACTIVITY_CATALOG, { ageRange: '0-1' });
    expect(result.items).toEqual([]);
    expect(result.reasonIfEmpty).toContain('возрастной группы 0–1 год');
  });
  it('allows a published card verified for all supported age ranges', () => {
    const broad = makeCard({ ageRanges: [...AGE_RANGES] });
    expect(recommendActivities([broad], {}).items.map(({ activity }) => activity.id)).toEqual([broad.id]);
  });
  it('rejects active activities without constant attention', () => { const result = passesAutomatedSafetyRules(makeCard({ active: true, supervisionRequired: true, constantAttentionRequired: false })); expect(result.rulesPassed).toBe(false); });
});

describe('input validation', () => {
  it('accepts a plain empty object', () => expect(validateRecommendationInput({})).toEqual({}));
  it('rejects arrays', () => expect(() => validateRecommendationInput([])).toThrow(/plain object/));
  it('rejects Date instances', () => expect(() => validateRecommendationInput(new Date())).toThrow(/plain object/));
  it('rejects unknown keys', () => expect(() => validateRecommendationInput({ foo: 'bar' })).toThrow(/unknown field/));
  it('accepts a supported age band as a temporary recommendation filter', () => expect(validateRecommendationInput({ ageRange: '1-3' })).toEqual({ ageRange: '1-3' }));
  it('rejects unsupported age bands and personal birth-date fields', () => {
    expect(() => validateRecommendationInput({ ageRange: '0-3' })).toThrow(/invalid ageRange/);
    expect(() => validateRecommendationInput({ dateOfBirth: '2024-01-01' })).toThrow(/unknown field/);
  });
  it('rejects none mixed with another material', () => expect(() => validateRecommendationInput({ materials: ['none', 'paper'] })).toThrow(/none/));
  it('accepts null as an unlimited time filter', () => expect(validateRecommendationInput({ timeMinutes: null })).toEqual({ timeMinutes: null }));
});

describe('recommendation pipeline', () => {
  it('filters by situation, place, and the optional selected age band', () => {
    const card = makeCard({ situations: ['calm'], places: ['home'], ageRanges: [...AGE_RANGES], hasSmallParts: false, chokingHazard: false, active: false, supervisionRequired: false, constantAttentionRequired: false });
    expect(recommendActivities([card], { situation: 'bored' }).items).toHaveLength(0);
    expect(recommendActivities([card], { place: 'outdoor' }).items).toHaveLength(0);
    expect(recommendActivities([card], { situation: 'calm', place: 'home' }).items).toHaveLength(1);
  });
  it('treats the selected time as a maximum duration', () => {
    const card = makeCard({ durationMinutes: 20, hasSmallParts: false, chokingHazard: false, active: false, supervisionRequired: false, constantAttentionRequired: false });
    expect(recommendActivities([card], { timeMinutes: 10 }).items).toHaveLength(0);
    expect(recommendActivities([card], { timeMinutes: 20 }).items).toHaveLength(1);
    expect(recommendActivities([card], { timeMinutes: null }).items).toHaveLength(1);
  });
  it('does not return activities requiring more adult participation than selected', () => {
    const card = makeCard({ adultParticipation: 'high', hasSmallParts: false, chokingHazard: false, active: false, supervisionRequired: false, constantAttentionRequired: false });
    expect(recommendActivities([card], { adultParticipation: 'medium' }).items).toHaveLength(0);
    expect(recommendActivities([card], { adultParticipation: 'high' }).items).toHaveLength(1);
  });
  it('allows only low-participation activities that still require an adult nearby for the adult-busy situation', () => {
    const suitable = makeCard({
      situations: ['mom-busy'],
      supervisionRequired: true,
      constantAttentionRequired: false,
      adultParticipation: 'minimal',
      hasSmallParts: false,
      chokingHazard: false,
      active: false,
    });
    expect(recommendActivities([suitable], { situation: 'mom-busy' }).items).toHaveLength(1);
  });

  it.each([
    ['no adult supervision', { supervisionRequired: false }],
    ['continuous attention', { constantAttentionRequired: true }],
    ['small parts', { hasSmallParts: true }],
    ['choking hazard', { chokingHazard: true }],
    ['active movement', { active: true }],
    ['medium adult participation', { adultParticipation: 'medium' as const }],
    ['high adult participation', { adultParticipation: 'high' as const }],
  ])('rejects mom-busy activities with %s', (_label, overrides) => {
    const card = makeCard({
      situations: ['mom-busy'],
      supervisionRequired: true,
      constantAttentionRequired: false,
      adultParticipation: 'minimal',
      hasSmallParts: false,
      chokingHazard: false,
      active: false,
      ...overrides,
    });
    expect(recommendActivities([card], { situation: 'mom-busy' }).items).toHaveLength(0);
  });

  it('does not expose drafts or cards without broad age suitability', () => {
    const result = recommendActivities(ACTIVITY_CATALOG, {});
    expect(result.items).toEqual([]);
    expect(result.reasonIfEmpty).toMatch(/проверенных для всех возрастных групп/i);
  });
  it('returns a user-readable empty state with translated filter values', () => {
    const result = recommendActivities([makeCard()], { situation: 'move', place: 'outdoor', timeMinutes: 5 });
    expect(result.items).toEqual([]);
    expect(result.reasonIfEmpty).toContain('Нет занятий, подходящих под выбранные условия');
    expect(result.reasonIfEmpty).toContain('хочется двигаться');
    expect(result.reasonIfEmpty).toContain('на улице');
    expect(result.reasonIfEmpty).toContain('до 5 минут');
    expect(result.reasonIfEmpty).not.toContain('situation:');
  });
  it('matches an activity requiring multiple materials only when all are selected', () => {
    const card = makeCard({ id: 'two-materials', editorialStatus: 'published', ageRanges: [...AGE_RANGES], requiredMaterials: ['paper', 'pencils'], optionalMaterials: [], supervisionRequired: false, constantAttentionRequired: false, hasSmallParts: false, chokingHazard: false, active: false });
    expect(recommendActivities([card], { materials: ['paper'] }).items).toHaveLength(0);
    expect(recommendActivities([card], { materials: ['paper', 'pencils'] }).items).toHaveLength(1);
  });
  it('does not return duplicates for duplicate IDs', () => { const published = makeCard({ id: 'duplicate', editorialStatus: 'published', hasSmallParts: false, chokingHazard: false, active: false, supervisionRequired: false, constantAttentionRequired: false }); const result = recommendActivities([published, published], {}); expect(result.items).toHaveLength(1); });
  it('includes activities with unspecified duration when no time limit is selected', () => { const card = makeCard({ durationMinutes: null, hasSmallParts: false, chokingHazard: false, active: false, supervisionRequired: false, constantAttentionRequired: false }); expect(recommendActivities([card], { timeMinutes: null }).items).toHaveLength(1); });
});
