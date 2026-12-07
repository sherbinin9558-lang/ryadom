import { useMemo, useState } from 'react';
import { recommendActivities } from './activities/recommend';
import type { AgeRange, AdultParticipation, Material, Place, RecommendationInput, Situation } from './activities/types';
import { ACTIVITY_CATALOG } from './data/activities';

const FAVORITES_KEY = 'ryadom:favorites:v1';
function readFavorites(): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(FAVORITES_KEY) ?? '[]');
    return Array.isArray(value) && value.every((x) => typeof x === 'string') ? value : [];
  } catch { return []; }
}

export default function App() {
  const [ageRange, setAgeRange] = useState<AgeRange>('3-6');
  const [situation, setSituation] = useState<Situation>('calm');
  const [place, setPlace] = useState<Place>('home');
  const [timeMinutes, setTimeMinutes] = useState<5 | 10 | 20 | 40>(20);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [adultParticipation, setAdultParticipation] = useState<'any' | AdultParticipation>('any');
  const [activeActivityId, setActiveActivityId] = useState<string | null>(null);
  const [favorites, setFavorites] = useState<string[]>(readFavorites);
  const [showFavorites, setShowFavorites] = useState(false);

  const input: RecommendationInput = { ageRange, situation, place, timeMinutes, ...(materials.length === 0 ? {} : { materials }), ...(adultParticipation === 'any' ? {} : { adultParticipation }) };
  const result = useMemo(() => recommendActivities(ACTIVITY_CATALOG, input), [ageRange, situation, place, timeMinutes, materials, adultParticipation]);
  const allEligible = useMemo(() => recommendActivities(ACTIVITY_CATALOG, {}), []);
  const activeActivity = ACTIVITY_CATALOG.find((item) => item.id === activeActivityId) ?? null;
  const toggleMaterial = (value: Material) => {
    setMaterials((current) => {
      if (value === 'none') return current.includes('none') ? [] : ['none'];
      const withoutNone = current.filter((item) => item !== 'none');
      return withoutNone.includes(value) ? withoutNone.filter((item) => item !== value) : [...withoutNone, value];
    });
  };
  const toggleFavorite = (id: string) => {
    const next = favorites.includes(id) ? favorites.filter((x) => x !== id) : [...favorites, id];
    setFavorites(next);
    try { localStorage.setItem(FAVORITES_KEY, JSON.stringify(next)); } catch { /* Storage may be unavailable; app remains usable. */ }
  };
  const visibleItems = showFavorites ? allEligible.items.filter((x) => favorites.includes(x.activity.id)) : result.items;

  return (
    <main className="app-shell">
      <header className="topbar">
        <div><p className="eyebrow">МИНИ-ПРИЛОЖЕНИЕ ДЛЯ СЕМЬИ</p><h1>Рядом</h1><p className="subtitle">Идеи для совместного времени с ребёнком</p></div>
        <button className="favorite-tab" onClick={() => setShowFavorites((v) => !v)} aria-pressed={showFavorites}>Избранное · {favorites.length}</button>
      </header>

      <section className="safety-banner" role="note">
        <strong>Важно: взрослый всегда остаётся рядом.</strong>
        <span>Не оставляйте ребёнка одного. Даже если карточка не требует постоянного внимания, взрослый должен быть рядом и иметь возможность сразу вмешаться.</span>
      </section>

      <section className="filters" aria-label="Подбор занятий">
        <label>Возрастная группа ребёнка
          <select value={ageRange} onChange={(e) => setAgeRange(e.target.value as AgeRange)}><option value="0-1">0–1 год</option><option value="1-3">1–3 года</option><option value="3-6">3–6 лет</option></select>
        </label>
        <label>Ситуация
          <select value={situation} onChange={(e) => setSituation(e.target.value as Situation)}>
            <option value="calm">Спокойное занятие</option><option value="bored">Ребёнку скучно</option><option value="move">Хочется двигаться</option><option value="mom-busy">Взрослый ненадолго занят</option><option value="travel-wait">Ожидание в дороге</option><option value="bad-weather">Плохая погода</option><option value="together">Занятие вместе</option>
          </select>
        </label>
        <label>Место
          <select value={place} onChange={(e) => setPlace(e.target.value as Place)}><option value="home">Дома</option><option value="outdoor">На улице</option><option value="travel">В дороге</option></select>
        </label>
        <label>Сколько есть времени
          <select value={timeMinutes} onChange={(e) => setTimeMinutes(Number(e.target.value) as 5 | 10 | 20 | 40)}><option value={5}>До 5 минут</option><option value={10}>До 10 минут</option><option value={20}>До 20 минут</option><option value={40}>До 40 минут</option></select>
        </label>
        <fieldset className="material-filter">
          <legend>Материалы</legend>
          <p>Можно выбрать несколько. Если ничего не отмечено — ограничений нет.</p>
          {([['none', 'Ничего не нужно'], ['paper', 'Бумага'], ['pencils', 'Мелки / карандаши'], ['blocks', 'Кубики'], ['toys', 'Игрушки'], ['clay', 'Пластилин'], ['books', 'Книги'], ['other', 'Другое']] as [Material, string][]).map(([value, label]) => (
            <label className="material-option" key={value}>
              <input type="checkbox" checked={materials.includes(value)} onChange={() => toggleMaterial(value)} />
              <span>{label}</span>
            </label>
          ))}
        </fieldset>
        <label>Участие взрослого
          <select value={adultParticipation} onChange={(e) => setAdultParticipation(e.target.value as 'any' | AdultParticipation)}><option value="any">Любое</option><option value="minimal">Минимальное</option><option value="medium">Среднее</option><option value="high">Активное</option></select>
        </label>
      </section>

      <section className="results" aria-live="polite">
        <div className="section-heading"><div><p className="eyebrow">ПОДБОР</p><h2>{showFavorites ? 'Избранное' : 'Подходящие занятия'}</h2></div><span className="count">{visibleItems.length}</span></div>
        {visibleItems.length === 0 ? (
          <div className="empty-state"><div className="empty-mark">✳</div><h3>{showFavorites ? 'Пока нет избранных занятий' : 'Каталог готовится к проверке'}</h3><p>{showFavorites ? 'Сохраняйте понравившиеся занятия, когда они появятся в каталоге.' : 'Карточки сейчас находятся на редакционной проверке и не выдаются детям. Это сделано намеренно: сначала проверяем возраст, материалы и безопасность.'}</p><small>{result.reasonIfEmpty}</small></div>
        ) : visibleItems.map(({ activity }) => (
          <article className="activity-card" key={activity.id}><div><p className="card-meta">{activity.durationMinutes ?? '—'} мин · {activity.ageRanges.join(', ')}</p><h3>{activity.title}</h3><p>{activity.shortDescription}</p><button className="text-button" onClick={() => setActiveActivityId(activity.id)}>Подробнее</button><button className="text-button secondary-action" onClick={() => toggleFavorite(activity.id)}>{favorites.includes(activity.id) ? 'Убрать из избранного' : 'В избранное'}</button></div></article>
        ))}
        {activeActivity && <div className="details-backdrop" role="presentation" onClick={() => setActiveActivityId(null)}><section className="details-panel" role="dialog" aria-modal="true" aria-labelledby="activity-title" onClick={(e) => e.stopPropagation()}><button className="close-button" onClick={() => setActiveActivityId(null)} aria-label="Закрыть">×</button><p className="eyebrow">ИНСТРУКЦИЯ</p><h2 id="activity-title">{activeActivity.title}</h2><p>{activeActivity.shortDescription}</p><h3>Подготовка</h3><p>{activeActivity.preparation}</p><h3>Шаги</h3><ol>{activeActivity.steps.map((step) => <li key={step}>{step}</li>)}</ol><h3>Важно</h3><ul>{activeActivity.safetyNotes.map((note) => <li key={note}>{note}</li>)}</ul></section></div>}
      </section>
      <footer><span>Версия прототипа 0.1</span><span>Без регистрации · без передачи данных ребёнка</span></footer>
    </main>
  );
}
