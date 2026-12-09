import { AGE_RANGES, ADULT_PARTICIPATION, DURATIONS, MATERIALS, PLACES, SITUATIONS, type Activity, type AdultParticipation, type AgeRange, type Material, type RecommendationInput, type RecommendationResult, type SafetyRulesResult, type ScoredActivity } from './types';
import { validateActivity, validateActivityCollection } from './validate';
const participationRank: Record<AdultParticipation, number> = { minimal: 0, medium: 1, high: 2 };
const inputKeys = new Set(['ageRange', 'situation', 'place', 'timeMinutes', 'materials', 'adultParticipation']);
const plainObject = (v: unknown): v is Record<string, unknown> => {
  if (v === null || typeof v !== 'object' || Array.isArray(v)) return false;
  const p = Object.getPrototypeOf(v); return p === Object.prototype || p === null;
};
export function validateRecommendationInput(raw: unknown): RecommendationInput {
  if (raw === undefined || raw === null) return {};
  if (!plainObject(raw)) throw new Error('RecommendationInput must be a plain object');
  for (const key of Object.keys(raw)) if (!inputKeys.has(key)) throw new Error(`unknown field: ${key}`);
  const i = raw;
  if (i.situation !== undefined && !SITUATIONS.includes(i.situation as (typeof SITUATIONS)[number])) throw new Error('invalid situation');
  if (i.place !== undefined && !PLACES.includes(i.place as (typeof PLACES)[number])) throw new Error('invalid place');
  if (i.ageRange !== undefined && !AGE_RANGES.includes(i.ageRange as AgeRange)) throw new Error('invalid ageRange');
  if (i.adultParticipation !== undefined && !ADULT_PARTICIPATION.includes(i.adultParticipation as AdultParticipation)) throw new Error('invalid adultParticipation');
  if (i.timeMinutes !== undefined && i.timeMinutes !== null && !(typeof i.timeMinutes === 'number' && (DURATIONS as readonly number[]).includes(i.timeMinutes))) throw new Error('invalid timeMinutes');
  if (i.materials !== undefined) {
    if (!Array.isArray(i.materials)) throw new Error('materials must be an array');
    for (const m of i.materials) if (!MATERIALS.includes(m as Material)) throw new Error(`invalid material: ${String(m)}`);
    if (new Set(i.materials).size !== i.materials.length) throw new Error('materials contains duplicates');
    if (i.materials.includes('none') && i.materials.length > 1) throw new Error("materials: 'none' must be the only item");
  }
  return raw as RecommendationInput;
}
export function passesAutomatedSafetyRules(a: Activity): SafetyRulesResult {
  const reasons: string[] = [];
  if (a.hasSmallParts) {
    if (a.ageRanges.includes('0-1')) reasons.push('small parts: not allowed for age 0-1');
    if (a.ageRanges.includes('1-3')) reasons.push('small parts: not allowed for age 1-3');
    if (!a.supervisionRequired) reasons.push('small parts: supervision required');
    if (!a.constantAttentionRequired) reasons.push('small parts: constant attention required');
  }
  if (a.chokingHazard) {
    // Known choking hazards are never eligible for publication or recommendations.
    reasons.push('choking hazard: blocked from publication and recommendations');
    if (a.ageRanges.includes('0-1')) reasons.push('choking hazard: not allowed for age 0-1');
    if (a.ageRanges.includes('1-3')) reasons.push('choking hazard: not allowed for age 1-3');
    if (!a.supervisionRequired) reasons.push('choking hazard: supervision required');
    if (!a.constantAttentionRequired) reasons.push('choking hazard: constant attention required');
    if (participationRank[a.adultParticipation] < participationRank.medium) reasons.push('choking hazard: at least medium adult participation required');
  }
  if (a.active) {
    if (!a.supervisionRequired) reasons.push('active: supervision required');
    if (!a.constantAttentionRequired) reasons.push('active: constant attention required');
  }
  return { rulesPassed: reasons.length === 0, reasons };
}
function matchesSituation(a: Activity, situation?: RecommendationInput['situation']): boolean {
  if (!situation) return true;
  if (!a.situations.includes(situation)) return false;
  if (situation === 'mom-busy' && (
    !a.supervisionRequired ||
    a.constantAttentionRequired ||
    a.hasSmallParts ||
    a.chokingHazard ||
    a.active ||
    a.adultParticipation !== 'minimal'
  )) return false;
  return true;
}
function matchesMaterials(a: Activity, available?: Material[]): boolean {
  if (!available?.length) return true;
  const noMaterials = a.requiredMaterials.length === 1 && a.requiredMaterials[0] === 'none';
  if (noMaterials) return true;
  if (available.length === 1 && available[0] === 'none') return false;
  const set = new Set(available); return a.requiredMaterials.every((m) => set.has(m));
}
function score(a: Activity, input: RecommendationInput): ScoredActivity {
  let value = 0; const reasons: string[] = [];
  if (input.situation && a.situations.includes(input.situation)) { value += 10; reasons.push('совпадает ситуация'); }
  if (input.timeMinutes !== undefined && input.timeMinutes !== null && a.durationMinutes === input.timeMinutes) { value += 5; reasons.push('точное совпадение по времени'); }
  return { activity: a, score: value, reasons };
}
function isSuitableWhenChildAgeIsUnknown(a: Activity): boolean {
  return AGE_RANGES.every((range) => a.ageRanges.includes(range));
}

export function recommendActivities(rawActivities: unknown[], rawInput: unknown): RecommendationResult {
  if (!Array.isArray(rawActivities)) throw new Error('activities must be an array');
  const input = validateRecommendationInput(rawInput);
  const { valid } = validateActivityCollection(rawActivities);
  const published = valid.filter((a) => a.editorialStatus === 'published');
  const safetyEligible = published.filter((a) => passesAutomatedSafetyRules(a).rulesPassed);
  // The selected age band is an ephemeral filter. Without a selection, keep the
  // conservative rule and require suitability across every supported age range.
  const selectedAgeRange = input.ageRange;
  const safe = selectedAgeRange
    ? safetyEligible.filter((a) => a.ageRanges.includes(selectedAgeRange))
    : safetyEligible.filter(isSuitableWhenChildAgeIsUnknown);
  const filtered = safe.filter((a) => matchesSituation(a, input.situation) && (!input.place || a.places.includes(input.place)) && (input.timeMinutes === undefined || input.timeMinutes === null || (a.durationMinutes !== null && a.durationMinutes <= input.timeMinutes)) && matchesMaterials(a, input.materials) && (!input.adultParticipation || participationRank[a.adultParticipation] <= participationRank[input.adultParticipation]));
  if (!filtered.length) {
    const situationLabels: Record<NonNullable<RecommendationInput['situation']>, string> = {
      bored: 'ребёнку скучно', move: 'хочется двигаться', calm: 'хочется спокойствия',
      'mom-busy': 'взрослый ненадолго занят', 'travel-wait': 'ожидание в дороге',
      'bad-weather': 'плохая погода', together: 'занятие вместе',
    };
    const placeLabels: Record<NonNullable<RecommendationInput['place']>, string> = {
      home: 'дома', outdoor: 'на улице', travel: 'в дороге',
    };
    const materialLabels: Record<Material, string> = {
      none: 'ничего не нужно', paper: 'бумага', pencils: 'мелки / карандаши',
      blocks: 'кубики', toys: 'игрушки', clay: 'пластилин', books: 'книги', other: 'другое',
    };
    const participationLabels: Record<AdultParticipation, string> = {
      minimal: 'минимальное', medium: 'среднее', high: 'активное',
    };
    const ageRangeLabels: Record<AgeRange, string> = {
      '0-1': '0–1 год', '1-3': '1–3 года', '3-6': '3–6 лет',
    };
    const filters = [
      input.ageRange ? `возраст: ${ageRangeLabels[input.ageRange]}` : null,
      input.situation ? `ситуация: ${situationLabels[input.situation]}` : null,
      input.place ? `место: ${placeLabels[input.place]}` : null,
      input.timeMinutes !== undefined && input.timeMinutes !== null ? `время: до ${input.timeMinutes} минут` : null,
      input.materials?.length ? `материалы: ${input.materials.map((m) => materialLabels[m]).join(', ')}` : null,
      input.adultParticipation ? `участие взрослого: ${participationLabels[input.adultParticipation]}` : null,
    ].filter((value): value is string => value !== null);
    const reasonIfEmpty = published.length === 0
      ? 'Пока нет опубликованных занятий.'
      : safetyEligible.length === 0
        ? 'Пока нет занятий, прошедших автоматические проверки безопасности.'
        : safe.length === 0
          ? input.ageRange
            ? `Пока нет занятий, проверенных для возрастной группы ${ageRangeLabels[input.ageRange]}.`
            : 'Пока нет занятий, проверенных для всех возрастных групп 0–6 лет.'
          : `Нет занятий, подходящих под выбранные условия${filters.length ? `: ${filters.join('; ')}` : ''}. Измените параметры или сбросьте фильтры.`;
    return { items: [], reasonIfEmpty };
  }
  const items = filtered.map((a) => score(a, input));
  items.sort((x, y) => y.score - x.score || (x.activity.durationMinutes ?? Infinity) - (y.activity.durationMinutes ?? Infinity) || x.activity.id.localeCompare(y.activity.id));
  return { items };
}
export function isPublished(a: Activity): boolean { return a.editorialStatus === 'published'; }
export function passesAutomatedPublicationChecks(a: Activity): boolean {
  const validation = validateActivity(a);
  return validation.ok && passesAutomatedSafetyRules(a).rulesPassed;
}
export function checkEditorialConsistency(items: Activity[]): { errors: { id: string; reasons: string[] }[] } {
  const errors: { id: string; reasons: string[] }[] = [];
  for (const activity of items) {
    if (activity.editorialStatus !== 'published') continue;
    const validation = validateActivity(activity);
    const reasons = [...validation.errors];
    if (validation.ok) {
      // Age suitability is checked per selected band at recommendation time.
      // Unknown-age recommendations still require full coverage in recommendActivities.
      reasons.push(...passesAutomatedSafetyRules(activity).reasons);
    }
    if (reasons.length > 0) errors.push({ id: typeof activity.id === 'string' ? activity.id : '<unknown>', reasons });
  }
  return { errors };
}
