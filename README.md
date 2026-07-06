# WeatherWeb

Клієнтський SPA для перегляду поточної погоди та прогнозу для населених пунктів України. Власного бекенду немає, дані отримуються напряму з браузера через два зовнішні REST API: OpenStreetMap Nominatim (геокодування) та Open-Meteo (прогноз).

## Технологічний стек

| Компонент             | Технологія                         | Версія  |
|-----------------------|-------------------------------------|---------|
| UI                    | React                              | ^19.2.7 |
| DOM-рендерінг         | React DOM                          | ^19.2.7 |
| Складальник           | Vite                                | ^8.1.1  |
| Vite-плагін для React | @vitejs/plugin-react                | ^6.0.3  |
| Лінтер                | Oxlint                              | ^1.71.0 |
| Стилізація            | Vanilla CSS (CSS Custom Properties) | —       |
| Зберігання            | Web Storage API (localStorage)      | —       |
| Геокодування          | OpenStreetMap Nominatim API         | —       |
| Прогноз погоди        | Open-Meteo API                      | —       |
| Геолокація            | Geolocation API                     | —       |
| CI/CD, хостинг        | GitHub Actions, GitHub Pages        | —       |

## Архітектура

### Структура репозиторію

```
WeatherWeb/
├── .github/workflows/deploy.yml   — збірка та деплой на GitHub Pages
├── frontend/
│   ├── public/favicon.svg
│   ├── src/
│   │   ├── App.jsx                — увесь застосунок: стан, запити, розмітка
│   │   ├── App.css                — дизайн-токени, теми, стилі компонентів
│   │   ├── index.css              — CSS reset
│   │   └── main.jsx               — точка входу
│   ├── index.html
│   ├── vite.config.js
│   └── package.json
```

### Компонентна структура

Директорій `components/` чи `services/` немає. Уся логіка — стан, звернення до трьох зовнішніх джерел даних, рендерінг — розміщена в одному файлі `App.jsx` (526 рядків). Функціонального розділення на presentation / business logic / data access на рівні файлів немає, воно існує лише в межах хуків усередині компонента:

- **Стан локації**: `homeLocation` (persist у localStorage), `activeCoords`, `activeCityName`, `isHomeLocation` — прапорець, чи поточний перегляд збігається зі збереженим домашнім містом (порівняння координат з допуском 0.01°).
- **Стан погоди**: `weatherData`, `loadingWeather`, `weatherError`, `selectedDayIndex` — індекс дня, для якого показується погодинна деталізація.
- **Стан пошуку**: `searchQuery`, `suggestions`, `showSuggestions`, з debounce на 400 мс через `setTimeout` в `useEffect` із залежністю від `searchQuery`.

Визначення міста з відповіді Nominatim — ланцюжок фолбеків: `addr.city || addr.town || addr.village || addr.hamlet || addr.municipality || display_name.split(',')[0]`. Той самий ланцюжок продубльований у трьох місцях: `reverseGeocode`, автодоповненні пошуку та `handleSearchSubmit`.

Визначення локації при першому завантаженні: якщо є збережений `homeLocation` — використовується він; інакше викликається `navigator.geolocation.getCurrentPosition`, при відмові чи відсутності підтримки — жорстко заданий фолбек на Київ (50.45, 30.52).

Коди погоди Open-Meteo (WMO weather codes) мапляться на текст і емодзі через `switch` у функції `getWeatherDescription`, визначену на рівні модуля поза компонентом.

### Взаємодія із зовнішніми API

```
Завантаження застосунку
├── homeLocation є в localStorage → використати збережені координати
└── homeLocation немає → navigator.geolocation
    ├── success → GET nominatim.openstreetmap.org/reverse → назва міста → зберегти в localStorage
    └── error/unsupported → фолбек (Київ, 50.45, 30.52)

activeCoords змінився
└── GET api.open-meteo.com/v1/forecast (current + hourly + daily) → weatherData

searchQuery змінився (debounce 400 мс)
└── GET nominatim.openstreetmap.org/search?countrycodes=ua → suggestions[]

Сабміт форми пошуку
└── GET nominatim.openstreetmap.org/search?limit=1&countrycodes=ua → activeCoords
```

Пошук через Nominatim жорстко обмежений параметром `countrycodes=ua` — застосунок не призначений для роботи з локаціями поза Україною.

### Тема оформлення

Світла/темна тема реалізована через клас на `document.body` (`light-theme` / `dark-theme`), який перемикає CSS Custom Properties у `:root` та `body.dark-theme`. Вибір теми зберігається в localStorage. Значення в `App.css` — суцільні кольори з тінями (`--panel-bg: #ffffff`, `box-shadow` без `backdrop-filter` чи прозорості), glassmorphism-ефектів у стилях немає.

## Функціонал

- Визначення поточної локації через Geolocation API з автоматичним зворотним геокодуванням і фолбеком на Київ при відмові в доступі.
- Пошук міст, сіл, селищ і хуторів України з автодоповненням (debounce 400 мс, мінімум 2 символи запиту).
- Збереження довільної знайденої локації як "домашньої" (`localStorage`), кнопка повернення до неї.
- Бейдж, що відрізняє перегляд домашньої локації від перегляду результату пошуку.
- Поточна погода: температура, відчувається як, вологість, швидкість вітру, опади.
- Прогноз на 5 днів з мін./макс. температурою та кодом погоди для кожного дня.
- Клік на день у 5-денному прогнозі підвантажує погодинну деталізацію (24 значення) саме для цього дня з масиву `hourly`, без додаткового запиту до API.
- Перемикач світлої/темної теми з persist у localStorage.
- Ручне оновлення погоди кнопкою без перезавантаження сторінки.

## Встановлення та запуск

Node.js >= 20 (в CI використовується Node 24).

```
cd frontend
npm install
npm run dev       # http://localhost:3000
```

Збірка:

```
npm run build     # артефакти в ./frontend/dist, base '/WeatherWeb/'
```

Лінт:

```
npm run lint      # oxlint
```

Деплой автоматизований через GitHub Actions (`.github/workflows/deploy.yml`): тригер — push у `main` або ручний запуск, збірка на Node 24, публікація через `actions/deploy-pages` в оточення `github-pages`. Окремої гілки `gh-pages` чи пакета `gh-pages` конфігурація не використовує.

## Тестування

Тестів немає. Присутній лише lint-скрипт (`oxlint`), у CI-пайплайн він не інтегрований — workflow виконує тільки build і deploy.

## Обмеження

Уся логіка зосереджена в одному компоненті на 526 рядків без поділу на під-компоненти чи сервісний шар — зміна формату відповіді будь-якого з трьох зовнішніх API вимагає правок безпосередньо в `App.jsx`. Запити автодоповнення не скасовують попередні (немає `AbortController`), при повільній мережі можлива ситуація, коли застаріла відповідь прийде пізніше за свіжу і перезапише список підказок. Відмова в доступі до геолокації обробляється лише логуванням у консоль (`console.log`), користувачу в інтерфейсі про причину фолбеку на Київ не повідомляється. Визначення назви населеного пункту — ланцюжок з п'яти полів адреси, продубльований у трьох місцях коду; зміна структури відповіді Nominatim ламає всі три без єдиної точки виправлення. Мемоізації (`useMemo`, `useCallback`, `React.memo`) нет — `getHourlyDataForSelectedDay` перераховується на кожен рендер. Домашня локація та тема зберігаються в localStorage без версіонування формату.
