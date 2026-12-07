import { ACTIVITY_CATEGORIES, ADULT_PARTICIPATION, AGE_RANGES, DURATIONS, EDITORIAL_STATUSES, MATERIALS, PLACES, SITUATIONS, type Activity, type Material } from './types';
export type ValidationResult = { ok: boolean; errors: string[] };
const isPlainObject = (value: unknown): value is Record<string, unknown> => {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
};
const oneOf = <T extends string>(value: unknown, values: readonly T[]): value is T => typeof value === 'string' && values.includes(value as T);
const nonEmptyString = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;
const stringArray = (value: unknown): value is string[] => Array.isArray(value) && value.every(nonEmptyString);
const enumArray = <T extends string>(value: unknown, values: readonly T[]): value is T[] => Array.isArray(value) && value.length > 0 && value.every((item) => oneOf(item, values)) && new Set(value).size === value.length;
const ACTIVITY_KEYS = new Set(['id', 'title', 'shortDescription', 'category', 'imageUrl', 'simplerVariant', 'harderVariant', 'ageRanges', 'durationMinutes', 'places', 'requiredMaterials', 'optionalMaterials', 'situations', 'adultParticipation', 'supervisionRequired', 'constantAttentionRequired', 'hasSmallParts', 'chokingHazard', 'active', 'preparation', 'steps', 'safetyNotes', 'editorialStatus']);
export function validateActivity(raw: unknown): ValidationResult {
  const errors: string[] = [];
  if (!isPlainObject(raw)) return { ok: false, errors: ['activity must be a plain object'] };
  const a = raw;
  for (const key of Object.keys(a)) if (!ACTIVITY_KEYS.has(key)) errors.push(`unknown field: ${key}`);
  const requiredKeys = ['id', 'title', 'shortDescription', 'category', 'imageUrl', 'simplerVariant', 'harderVariant', 'ageRanges', 'durationMinutes', 'places', 'requiredMaterials', 'optionalMaterials', 'situations', 'adultParticipation', 'supervisionRequired', 'constantAttentionRequired', 'hasSmallParts', 'chokingHazard', 'active', 'preparation', 'steps', 'safetyNotes', 'editorialStatus'];
  for (const key of requiredKeys) if (!(key in a)) errors.push(`${key} is required`);
  if (!nonEmptyString(a.id)) errors.push('id must be a non-empty string');
  if (!nonEmptyString(a.title)) errors.push('title must be a non-empty string');
  if (!nonEmptyString(a.shortDescription)) errors.push('shortDescription must be a non-empty string');
  if (!oneOf(a.category, ACTIVITY_CATEGORIES)) errors.push('category is invalid');
  if (a.imageUrl !== null && (typeof a.imageUrl !== 'string' || !(/^\/(?!\/)[^\\\s]*$/.test(a.imageUrl) || /^https:\/\/[^\s]+$/i.test(a.imageUrl)))) errors.push('imageUrl must be null, a root-relative path, or an https URL');
  if (!nonEmptyString(a.simplerVariant)) errors.push('simplerVariant must be a non-empty string');
  if (!nonEmptyString(a.harderVariant)) errors.push('harderVariant must be a non-empty string');
  if (!enumArray(a.ageRanges, AGE_RANGES)) errors.push('ageRanges must contain unique valid age ranges');
  if (a.durationMinutes !== null && !(typeof a.durationMinutes === 'number' && (DURATIONS as readonly number[]).includes(a.durationMinutes))) errors.push('durationMinutes is invalid');
  if (!enumArray(a.places, PLACES)) errors.push('places must contain unique valid places');
  if (!Array.isArray(a.requiredMaterials) || a.requiredMaterials.length === 0 || !a.requiredMaterials.every((m) => oneOf(m, MATERIALS))) errors.push('requiredMaterials must be a non-empty array of valid materials');
  else {
    const req = a.requiredMaterials as Material[];
    if (new Set(req).size !== req.length) errors.push('requiredMaterials contains duplicates');
    if (req.includes('none') && req.length !== 1) errors.push("requiredMaterials: 'none' must be the only item");
  }
  if (!Array.isArray(a.optionalMaterials) || !a.optionalMaterials.every((m) => oneOf(m, MATERIALS))) errors.push('optionalMaterials must be an array of valid materials');
  else {
    const opt = a.optionalMaterials as Material[];
    if (new Set(opt).size !== opt.length) errors.push('optionalMaterials contains duplicates');
    if (opt.includes('none')) errors.push("optionalMaterials must not contain 'none'");
    if (Array.isArray(a.requiredMaterials) && opt.some((m) => (a.requiredMaterials as unknown[]).includes(m))) errors.push('requiredMaterials and optionalMaterials overlap');
  }
  if (!enumArray(a.situations, SITUATIONS)) errors.push('situations must contain unique valid situations');
  if (!oneOf(a.adultParticipation, ADULT_PARTICIPATION)) errors.push('adultParticipation is invalid');
  for (const key of ['supervisionRequired', 'constantAttentionRequired', 'hasSmallParts', 'chokingHazard', 'active']) if (typeof a[key] !== 'boolean') errors.push(`${key} must be boolean`);
  if (a.constantAttentionRequired === true && a.supervisionRequired !== true) errors.push('constantAttentionRequired requires supervisionRequired');
  if (!nonEmptyString(a.preparation)) errors.push('preparation must be a non-empty string');
  if (!stringArray(a.steps) || a.steps.length === 0) errors.push('steps must be a non-empty array of strings');
  if (!stringArray(a.safetyNotes)) errors.push('safetyNotes must be an array of non-empty strings');
  const hasRisk = a.supervisionRequired === true || a.constantAttentionRequired === true || a.hasSmallParts === true || a.chokingHazard === true || a.active === true;
  if (hasRisk && Array.isArray(a.safetyNotes) && a.safetyNotes.length === 0) errors.push('safetyNotes are required when risk flags are set');
  if (!oneOf(a.editorialStatus, EDITORIAL_STATUSES)) errors.push('editorialStatus is invalid');
  return { ok: errors.length === 0, errors };
}
export function validateActivityCollection(items: unknown[]): { valid: Activity[]; errors: { index: number; errors: string[] }[]; duplicateIds: string[] } {
  const valid: Activity[] = []; const errors: { index: number; errors: string[] }[] = []; const duplicateIds: string[] = []; const seen = new Set<string>();
  items.forEach((item, index) => {
    const result = validateActivity(item);
    if (!result.ok) { errors.push({ index, errors: result.errors }); return; }
    const activity = item as Activity;
    if (seen.has(activity.id)) { duplicateIds.push(activity.id); errors.push({ index, errors: [`duplicate id: ${activity.id}`] }); return; }
    seen.add(activity.id); valid.push(activity);
  });
  return { valid, errors, duplicateIds };
}
