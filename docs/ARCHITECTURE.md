# Архитектура MVP

## Стек
- React + TypeScript + Vite.
- Vitest для unit-тестов.
- Локальный JSON/TS-каталог.
- localStorage только для избранного по ID карточек.
- PWA manifest и базовый service worker/offline cache.

## Поток данных
UI filters → validateRecommendationInput → validateActivityCollection → editorial gate (\`published\`) → automated safety rules → filters → ranking → UI.

## Принципы
- UI не содержит собственных safety-решений; они централизованы в \`src/activities/recommend.ts\`.
- Каталог отделён от UI.
- Непроверенные карточки не могут попасть в выдачу.
- Избранное хранит только ID, не персональные данные.
- Фильтры существуют только в памяти текущей сессии и не отправляются на сервер.
- При ошибке localStorage приложение продолжает работать без сохранения избранного.

## Будущие границы
Если понадобится сервер, сначала спроектировать модель угроз, минимизацию данных, правила хранения и контроль доступа. Не добавлять БД или аккаунты «на всякий случай».
