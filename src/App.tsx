import { useEffect, useMemo, useRef, useState } from 'react';
import { recommendActivities } from './activities/recommend';
import { ACTIVITY_CATEGORY_LABELS, type AdultParticipation, type AgeRange, type Material, type Place, type RecommendationInput, type Situation } from './activities/types';
import { ACTIVITY_CATALOG } from './data/activities';

const FAVORITES_KEY = 'ryadom:favorites:v1';
function readFavorites(): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(FAVORITES_KEY) ?? '[]');
    return Array.isArray(value) && value.every((x) => typeof x === 'string') ? value : [];
  } catch { return []; }
}

const TIME_OPTIONS: { value: 5 | 10 | 20 | 40 | null; label: string }[] = [
  { value: 5, label: '5 минут' }, { value: 10, label: '10 минут' },
  { value: 20, label: '20 минут' }, { value: 40, label: '40 минут' },
  { value: null, label: 'Без ограничения' },
];

export default function App() {
  const [ageRange, setAgeRange] = useState<AgeRange | 'any'>('any');
  const [situation, setSituation] = useState<Situation>('calm');
  const [place, setPlace] = useState<Place>('home');
  const [timeMinutes, setTimeMinutes] = useState<5 | 10 | 20 | 40 | null>(20);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [adultParticipation, setAdultParticipation] = useState<'any' | AdultParticipation>('any');
  const [activeActivityId, setActiveActivityId] = useState<string | null>(null);
  const [favorites, setFavorites] = useState<string[]>(readFavorites);
  const [showFavorites, setShowFavorites] = useState(false);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const detailsTriggerRef = useRef<HTMLButtonElement>(null);

  const input: RecommendationInput = { ...(ageRange === 'any' ? {} : { ageRange }), situation, place, timeMinutes, ...(materials.length === 0 ? {} : { materials }), ...(adultParticipation === 'any' ? {} : { adultParticipation }) };
  const result = useMemo(() => recommendActivities(ACTIVITY_CATALOG, input), [ageRange, situation, place, timeMinutes, materials, adultParticipation]);
  const allEligible = useMemo(() => recommendActivities(ACTIVITY_CATALOG, ageRange === 'any' ? {} : { ageRange }), [ageRange]);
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
  const resetFilters = () => {
    setAgeRange('any');
    setSituation('calm');
    setPlace('home');
    setTimeMinutes(20);
    setMaterials([]);
    setAdultParticipation('any');
  };
  const visibleFavoriteIds = new Set(allEligible.items.filter(({ activity }) => favorites.includes(activity.id)).map(({ activity }) => activity.id));
  const hiddenFavoriteIds = favorites.filter((id) => !visibleFavoriteIds.has(id));
  const hiddenFavoriteCount = hiddenFavoriteIds.length;
  const clearHiddenFavorites = () => {
    const next = favorites.filter((id) => !hiddenFavoriteIds.includes(id));
    setFavorites(next);
    try { localStorage.setItem(FAVORITES_KEY, JSON.stringify(next)); } catch { /* Storage may be unavailable; app remains usable. */ }
  };
  const visibleItems = showFavorites ? allEligible.items.filter((x) => favorites.includes(x.activity.id)) : result.items;

  useEffect(() => {
    if (!activeActivity) {
      detailsTriggerRef.current?.focus();
      return;
    }
    closeButtonRef.current?.focus();
    const handleDialogKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setActiveActivityId(null);
      } else if (event.key === 'Tab') {
        event.preventDefault();
        closeButtonRef.current?.focus();
      }
    };
    document.addEventListener('keydown', handleDialogKeyDown);
    return () => document.removeEventListener('keydown', handleDialogKeyDown);
  }, [activeActivity]);

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand-block">
          <p className="eyebrow">МАЛЕНЬКИЕ МОМЕНТЫ · БОЛЬШИЕ ОТКРЫТИЯ</p>
          <h1>Рядом<span className="brand-dot">.</span></h1>
          <p className="subtitle">Идеи для тёплого времени вместе с ребёнком</p>
        </div>
        <button className="favorite-tab" onClick={() => setShowFavorites((v) => !v)} aria-pressed={showFavorites}>
          <span aria-hidden="true">♡</span> Избранное <span className="favorite-number">{favorites.length}</span>
        </button>
      </header>

      <section className="welcome-strip" aria-label="О приложении">
        <div className="welcome-mark" aria-hidden="true"><span>✳</span></div>
        <div><strong>Время быть рядом</strong><p>Подберите простое занятие под настроение и то, что есть под рукой.</p></div>
      </section>

      <section className="safety-banner" role="note">
        <span className="safety-icon" aria-hidden="true">♥</span>
        <div><strong>Взрослый всегда рядом</strong>
          <span>Не оставляйте ребёнка одного. Даже если карточка не требует постоянного внимания, взрослый должен быть рядом и иметь возможность сразу вмешаться.</span>
        </div>
      </section>

      <section className="filters" aria-label="Подбор занятий">
        <div className="filters-heading"><div><p className="eyebrow">ПЕРСОНАЛЬНЫЙ ПОДБОР</p><h2>Что подойдёт сегодня?</h2></div><span className="filters-spark" aria-hidden="true">✦</span></div>

        <div className="filter-grid">
          <label>Ситуация
            <select value={situation} onChange={(e) => setSituation(e.target.value as Situation)}>
              <option value="calm">Хочется спокойствия</option><option value="bored">Ребёнку скучно</option><option value="move">Хочется двигаться</option><option value="mom-busy">Взрослый ненадолго занят</option><option value="travel-wait">Ожидание в дороге</option><option value="bad-weather">Плохая погода</option><option value="together">Занятие вместе</option>
            </select>
          </label>
          <label>Где вы сейчас?
            <select value={place} onChange={(e) => setPlace(e.target.value as Place)}><option value="home">Дома</option><option value="outdoor">На улице</option><option value="travel">В дороге</option></select>
          </label>
          <label className="age-filter">Возраст ребёнка
            <select name="ageRange" value={ageRange} onChange={(e) => setAgeRange(e.target.value as AgeRange | 'any')} aria-describedby="age-filter-hint">
              <option value="any">Не выбран — строгий подбор 0–6</option>
              <option value="0-1">0–1 год</option>
              <option value="1-3">1–3 года</option>
              <option value="3-6">3–6 лет</option>
            </select>
            <span className="age-filter-hint" id="age-filter-hint">Если возраст не выбран, показываются только занятия, проверенные для всех возрастных групп.</span>
          </label>
        </div>

        <fieldset className="choice-group">
          <legend>Сколько есть времени?</legend>
          <div className="choice-grid time-choices">
            {TIME_OPTIONS.map((option) => <button type="button" key={option.value ?? 'unlimited'} className={timeMinutes === option.value ? 'time-chip is-selected' : 'time-chip'} aria-pressed={timeMinutes === option.value} onClick={() => setTimeMinutes(option.value)}>{option.label}</button>)}
          </div>
        </fieldset>

        <fieldset className="material-filter">
          <legend>Что есть под рукой?</legend>
          <p>Можно выбрать несколько вариантов. Если ничего не отмечено — ограничений нет.</p>
          <div className="material-options">
            {([['none', 'Ничего не нужно', '✧'], ['paper', 'Бумага', '▤'], ['pencils', 'Мелки / карандаши', '✎'], ['blocks', 'Кубики', '▦'], ['toys', 'Игрушки', '♧'], ['clay', 'Пластилин', '◉'], ['books', 'Книги', '▤'], ['other', 'Другое', '＋']] as [Material, string, string][]).map(([value, label, symbol]) => (
              <label className={materials.includes(value) ? 'material-option is-selected' : 'material-option'} key={value}>
                <input type="checkbox" checked={materials.includes(value)} onChange={() => toggleMaterial(value)} />
                <span className="material-symbol" aria-hidden="true">{symbol}</span><span>{label}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <label className="adult-filter">Участие взрослого
          <select value={adultParticipation} onChange={(e) => setAdultParticipation(e.target.value as 'any' | AdultParticipation)}><option value="any">Любой уровень участия</option><option value="minimal">Минимальное</option><option value="medium">Среднее</option><option value="high">Активное</option></select>
        </label>
      </section>

      <section className="results" aria-live="polite">
        <div className="section-heading"><div><p className="eyebrow">{showFavorites ? 'СОХРАНЁННОЕ' : 'ВАШ ВЫБОР'}</p><h2>{showFavorites ? 'Избранное' : 'Идеи для вас'}</h2></div><span className="count">{visibleItems.length}</span></div>
        {showFavorites && hiddenFavoriteCount > 0 && (
          <p role="status" className="empty-note">
            Скрыто сохранённых занятий: {hiddenFavoriteCount}. Они не прошли проверку для выбранной возрастной группы или больше не опубликованы.{' '}
            <button className="text-button" onClick={clearHiddenFavorites}>Удалить скрытые из избранного</button>
          </p>
        )}
        {visibleItems.length === 0 ? (
          <div className="empty-state"><div className="empty-illustration" aria-hidden="true"><span className="empty-sun">✳</span><span className="empty-orbit">♡</span></div>
            <p className="empty-kicker">{showFavorites ? 'ВАША КОЛЛЕКЦИЯ' : allEligible.items.length === 0 ? 'СОВСЕМ СКОРО' : 'ПОДБОР ПО ПАРАМЕТРАМ'}</p>
            <h3>{showFavorites ? (hiddenFavoriteCount > 0 ? 'Сохранённые занятия пока скрыты' : 'Пока нечего добавить в избранное') : allEligible.items.length === 0 ? 'Готовим для вас хорошие идеи' : 'По этим параметрам пока нет занятий'}</h3>
            <p>{showFavorites
              ? hiddenFavoriteCount > 0
                ? 'Проверьте выбранную возрастную группу или удалите скрытые сохранения кнопкой выше. Названия занятий до подтверждения пригодности не показываются.'
                : (allEligible.items.length === 0 ? 'Пока нет проверенных и опубликованных занятий. Когда карточки появятся, вы сможете сохранять понравившиеся здесь.' : 'Чтобы добавить занятие, откройте его карточку и нажмите «В избранное». Сохранённые занятия появятся здесь.')
              : allEligible.items.length === 0
                ? result.reasonIfEmpty ?? 'Пока нет проверенных и опубликованных занятий. Мы не показываем занятия, которые ещё не прошли проверку безопасности.'
                : result.reasonIfEmpty ?? 'Измените параметры подбора и попробуйте снова.'}</p>
            {!showFavorites && allEligible.items.length > 0 && <button className="text-button" onClick={resetFilters}>Сбросить параметры</button>}
            <span className="empty-note">Безопасность важнее количества идей</span>
          </div>
        ) : visibleItems.map(({ activity }) => (
          <article className="activity-card" key={activity.id}><div><p className="card-meta">{ACTIVITY_CATEGORY_LABELS[activity.category]} · {activity.durationMinutes === null ? 'Время не указано' : `${activity.durationMinutes} мин`}</p><h3>{activity.title}</h3><p>{activity.shortDescription}</p><ul className="card-safety" aria-label="Ограничения и безопасность">{activity.safetyNotes.map((note) => <li key={note}>{note}</li>)}</ul><button className="text-button" onClick={(event) => { detailsTriggerRef.current = event.currentTarget; setActiveActivityId(activity.id); }}>Подробнее</button><button className="text-button secondary-action" onClick={() => toggleFavorite(activity.id)}>{favorites.includes(activity.id) ? 'Убрать из избранного' : 'В избранное'}</button></div></article>
        ))}
        {activeActivity && <div className="details-backdrop" role="presentation" onClick={() => setActiveActivityId(null)}><section className="details-panel" role="dialog" aria-modal="true" aria-labelledby="activity-title" onClick={(e) => e.stopPropagation()}><button ref={closeButtonRef} className="close-button" onClick={() => setActiveActivityId(null)} aria-label="Закрыть">×</button><p className="eyebrow">ИНСТРУКЦИЯ</p><h2 id="activity-title">{activeActivity.title}</h2><p>{activeActivity.shortDescription}</p><h3>Подготовка</h3><p>{activeActivity.preparation}</p><h3>Шаги</h3><ol>{activeActivity.steps.map((step) => <li key={step}>{step}</li>)}</ol><h3>Проще</h3><p>{activeActivity.simplerVariant}</p><h3>Сложнее</h3><p>{activeActivity.harderVariant}</p><h3>Важно</h3><ul>{activeActivity.safetyNotes.map((note) => <li key={note}>{note}</li>)}</ul></section></div>}
      </section>
      <footer><span>«Рядом» · идеи для совместного времени</span><span>Без регистрации · данные ребёнка не сохраняются</span></footer>
    </main>
  );
}
