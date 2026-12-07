export const AGE_RANGES = ['0-1', '1-3', '3-6'] as const;
export type AgeRange = (typeof AGE_RANGES)[number];
export const ACTIVITY_CATEGORIES = ['creativity', 'building', 'movement', 'logic', 'books-stories', 'music', 'world', 'role-play', 'sensory', 'everyday'] as const;
export type ActivityCategory = (typeof ACTIVITY_CATEGORIES)[number];
export const ACTIVITY_CATEGORY_LABELS: Record<ActivityCategory, string> = {
  creativity: 'Творчество',
  building: 'Конструирование',
  movement: 'Движение',
  logic: 'Логика',
  'books-stories': 'Книги и истории',
  music: 'Музыка',
  world: 'Окружающий мир',
  'role-play': 'Сюжетные игры',
  sensory: 'Сенсорные занятия',
  everyday: 'Повседневные занятия',
};
export const PLACES = ['home', 'outdoor', 'travel'] as const;
export type Place = (typeof PLACES)[number];
export const MATERIALS = ['none', 'paper', 'pencils', 'blocks', 'toys', 'clay', 'books', 'other'] as const;
export type Material = (typeof MATERIALS)[number];
export const SITUATIONS = ['bored', 'move', 'calm', 'mom-busy', 'travel-wait', 'bad-weather', 'together'] as const;
export type Situation = (typeof SITUATIONS)[number];
export const ADULT_PARTICIPATION = ['minimal', 'medium', 'high'] as const;
export type AdultParticipation = (typeof ADULT_PARTICIPATION)[number];
export const EDITORIAL_STATUSES = ['draft', 'needs-review', 'published', 'rejected'] as const;
export type EditorialStatus = (typeof EDITORIAL_STATUSES)[number];
export const DURATIONS = [5, 10, 20, 40] as const;
export type DurationMinutes = (typeof DURATIONS)[number] | null;
export type Activity = {
  id: string; title: string; shortDescription: string; category: ActivityCategory; imageUrl: string | null; simplerVariant: string; harderVariant: string; ageRanges: AgeRange[]; durationMinutes: DurationMinutes;
  places: Place[]; requiredMaterials: Material[]; optionalMaterials: Material[]; situations: Situation[];
  adultParticipation: AdultParticipation; supervisionRequired: boolean; constantAttentionRequired: boolean;
  hasSmallParts: boolean; chokingHazard: boolean; active: boolean; preparation: string; steps: string[];
  safetyNotes: string[]; editorialStatus: EditorialStatus;
};
export type RecommendationInput = {
  ageRange?: AgeRange; situation?: Situation; place?: Place; timeMinutes?: 5 | 10 | 20 | 40 | null;
  materials?: Material[]; adultParticipation?: AdultParticipation;
};
export type SafetyRulesResult = { rulesPassed: boolean; reasons: string[] };
export type ScoredActivity = { activity: Activity; score: number; reasons: string[] };
export type RecommendationResult = { items: ScoredActivity[]; reasonIfEmpty?: string };
