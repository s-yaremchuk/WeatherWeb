import React, { useState, useEffect } from 'react';
import './App.css';

const BACKEND_URL = 'http://localhost:5000/api';

const getWeatherDescription = (code) => {
  switch (code) {
    case 0: return { text: 'Ясно', icon: '☀️' };
    case 1: return { text: 'Переважно ясно', icon: '🌤️' };
    case 2: return { text: 'Мінлива хмарність', icon: '⛅' };
    case 3: return { text: 'Пасмурно', icon: '☁️' };
    case 45: case 48: return { text: 'Туман', icon: '🌫️' };
    case 51: case 53: case 55: return { text: 'Мряка', icon: '🌦️' };
    case 56: case 57: return { text: 'Крижана мряка', icon: '🌧️' };
    case 61: case 63: case 65: return { text: 'Дощ', icon: '🌧️' };
    case 66: case 67: return { text: 'Крижаний дощ', icon: '🌧️' };
    case 71: case 73: case 75: return { text: 'Снігопад', icon: '❄️' };
    case 77: return { text: 'Сніжна крупа', icon: '🌨️' };
    case 80: case 81: case 82: return { text: 'Злива', icon: '🌧️' };
    case 85: case 86: return { text: 'Снігові зливи', icon: '🌨️' };
    case 95: return { text: 'Гроза', icon: '⛈️' };
    case 96: case 99: return { text: 'Гроза з градом', icon: '⛈️' };
    default: return { text: 'Невідомо', icon: '🌡️' };
  }
};

function App() {
  const [token, setToken] = useState(localStorage.getItem('token') || '');
  const [user, setUser] = useState(null);
  
  // Auth state
  const [authMode, setAuthMode] = useState('login'); // 'login' or 'register'
  const [usernameInput, setUsernameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [gpsLocation, setGpsLocation] = useState(null);
  const [gpsStatus, setGpsStatus] = useState('idle'); // 'idle', 'detecting', 'success', 'failed'
  
  // Weather state
  const [userWeather, setUserWeather] = useState(null);
  const [userCityName, setUserCityName] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResultWeather, setSearchResultWeather] = useState(null);
  const [searchCityInfo, setSearchCityInfo] = useState('');
  
  // UI States
  const [loadingWeather, setLoadingWeather] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const [weatherError, setWeatherError] = useState('');
  const [searchError, setSearchError] = useState('');

  // 1. Get User Profile and Location on Load or Token Change
  useEffect(() => {
    if (token) {
      fetchUserProfile();
    } else {
      setUser(null);
      setUserWeather(null);
    }
  }, [token]);

  // 2. Fetch User Weather once User Profile (and GPS location) is loaded
  useEffect(() => {
    if (user) {
      if (user.location && user.location.lat !== undefined) {
        fetchWeatherForUser(user.location.lat, user.location.lon);
      } else {
        // Fallback if no GPS coordinates are registered
        fetchWeatherForUser(50.45, 30.52, 'Київ (за замовчуванням)');
      }
    }
  }, [user]);

  // Request GPS during registration selection
  const detectGpsLocation = () => {
    if (!navigator.geolocation) {
      setGpsStatus('failed');
      setAuthError('Геолокація не підтримується цим браузером.');
      return;
    }
    
    setGpsStatus('detecting');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude } = position.coords;
        setGpsLocation({ lat: latitude, lon: longitude });
        setGpsStatus('success');
      },
      (error) => {
        console.error('GPS detection error:', error);
        setGpsStatus('failed');
        setAuthError('Не вдалося отримати GPS-координати. Перевірте дозволи.');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const fetchUserProfile = async () => {
    try {
      const response = await fetch(`${BACKEND_URL}/auth/me`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      if (response.ok) {
        const data = await response.json();
        setUser(data);
      } else {
        // Token expired or invalid
        handleLogout();
      }
    } catch (err) {
      console.error('Fetch profile error:', err);
    }
  };

  const handleAuth = async (e) => {
    e.preventDefault();
    setAuthError('');
    
    if (!usernameInput || !passwordInput) {
      setAuthError('Будь ласка, заповніть всі поля.');
      return;
    }

    const endpoint = authMode === 'login' ? 'login' : 'register';
    const payload = {
      username: usernameInput,
      password: passwordInput
    };

    if (authMode === 'register' && gpsLocation) {
      payload.location = gpsLocation;
    }

    try {
      const response = await fetch(`${BACKEND_URL}/auth/${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await response.json();

      if (response.ok) {
        localStorage.setItem('token', data.token);
        setToken(data.token);
        setUsernameInput('');
        setPasswordInput('');
        setGpsLocation(null);
        setGpsStatus('idle');
      } else {
        setAuthError(data.message || 'Помилка авторизації.');
      }
    } catch (err) {
      console.error('Auth request error:', err);
      setAuthError('Не вдалося з\'єднатися із сервером бекенду.');
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    setToken('');
    setUser(null);
    setUserWeather(null);
    setSearchResultWeather(null);
    setSearchQuery('');
  };

  // Fetch weather data from Open-Meteo
  const fetchWeatherForUser = async (lat, lon, label = '') => {
    setLoadingWeather(true);
    setWeatherError('');
    try {
      // 1. Resolve city name using reverse geocoding (Open-Meteo Geocoding is search only,
      // so we use a free reverse geocoding API or simple message)
      if (label) {
        setUserCityName(label);
      } else {
        // Try to get a city name from open bigdatacloud or similar free API
        try {
          const geoRes = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=uk`);
          if (geoRes.ok) {
            const geoData = await geoRes.json();
            setUserCityName(`${geoData.city || geoData.locality || 'Ваша локація'}, ${geoData.countryName || ''}`);
          } else {
            setUserCityName(`Координати: ${lat.toFixed(2)}, ${lon.toFixed(2)}`);
          }
        } catch {
          setUserCityName(`Координати: ${lat.toFixed(2)}, ${lon.toFixed(2)}`);
        }
      }

      // 2. Fetch Weather
      const weatherRes = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,wind_speed_10m&hourly=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto`);
      if (weatherRes.ok) {
        const weatherData = await weatherRes.json();
        setUserWeather(weatherData);
      } else {
        setWeatherError('Не вдалося отримати дані про погоду.');
      }
    } catch (err) {
      console.error('Weather fetch error:', err);
      setWeatherError('Помилка з\'єднання з сервером погоди.');
    } finally {
      setLoadingWeather(false);
    }
  };

  // Search weather for any city
  const handleSearch = async (e) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;

    setSearchLoading(true);
    setSearchError('');
    setSearchResultWeather(null);

    try {
      // 1. Geocode city name
      const geoRes = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(searchQuery)}&count=1&language=uk&format=json`);
      if (!geoRes.ok) {
        setSearchError('Помилка пошуку локації.');
        setSearchLoading(false);
        return;
      }
      
      const geoData = await geoRes.json();
      if (!geoData.results || geoData.results.length === 0) {
        setSearchError('Місто не знайдено.');
        setSearchLoading(false);
        return;
      }

      const city = geoData.results[0];
      setSearchCityInfo(`${city.name}, ${city.country || ''}`);

      // 2. Fetch weather for searched coordinates
      const weatherRes = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${city.latitude}&longitude=${city.longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,wind_speed_10m&hourly=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto`);
      if (weatherRes.ok) {
        const data = await weatherRes.json();
        setSearchResultWeather(data);
      } else {
        setSearchError('Не вдалося отримати погоду для знайденого міста.');
      }
    } catch (err) {
      console.error('Search error:', err);
      setSearchError('Помилка при пошуку.');
    } finally {
      setSearchLoading(false);
    }
  };

  return (
    <div className="app-container">
      <div className="background-glow"></div>
      
      <header className="app-header">
        <div className="logo">
          <span className="logo-icon">🌤️</span>
          <h1>Weather<span className="accent">Web</span></h1>
        </div>
        {token && user && (
          <div className="user-profile">
            <span className="user-name">Привіт, <strong>{user.username}</strong></span>
            <button onClick={handleLogout} className="btn-logout">Вийти</button>
          </div>
        )}
      </header>

      <main className="main-content">
        {!token ? (
          /* Authentication Card */
          <div className="auth-card glass-panel">
            <h2>{authMode === 'login' ? 'Вхід у систему' : 'Реєстрація'}</h2>
            <p className="auth-subtitle">
              {authMode === 'login' ? 'Увійдіть, щоб переглянути погоду за вашою локацією' : 'Створіть акаунт та поділіться GPS координатами'}
            </p>

            <form onSubmit={handleAuth} className="auth-form">
              <div className="form-group">
                <label htmlFor="username">Логін</label>
                <input
                  type="text"
                  id="username"
                  value={usernameInput}
                  onChange={(e) => setUsernameInput(e.target.value)}
                  placeholder="Введіть ваш логін"
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="password">Пароль</label>
                <input
                  type="password"
                  id="password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="Введіть ваш пароль"
                  required
                />
              </div>

              {authMode === 'register' && (
                <div className="gps-section">
                  <button
                    type="button"
                    onClick={detectGpsLocation}
                    className={`btn-gps ${gpsStatus}`}
                  >
                    {gpsStatus === 'idle' && '📍 Додати мою GPS локацію'}
                    {gpsStatus === 'detecting' && '🔄 Визначення координат...'}
                    {gpsStatus === 'success' && '✅ Локацію зафіксовано'}
                    {gpsStatus === 'failed' && '❌ Не вдалося отримати GPS'}
                  </button>
                  {gpsLocation && (
                    <div className="gps-details">
                      Шир: {gpsLocation.lat.toFixed(4)}, Довг: {gpsLocation.lon.toFixed(4)}
                    </div>
                  )}
                </div>
              )}

              {authError && <div className="error-message">{authError}</div>}

              <button type="submit" className="btn-submit">
                {authMode === 'login' ? 'Увійти' : 'Зареєструватися'}
              </button>
            </form>

            <div className="auth-toggle">
              <span>{authMode === 'login' ? 'Немає акаунту?' : 'Вже маєте акаунт?'}</span>
              <button
                type="button"
                onClick={() => {
                  setAuthMode(authMode === 'login' ? 'register' : 'login');
                  setAuthError('');
                }}
                className="btn-toggle"
              >
                {authMode === 'login' ? 'Створити акаунт' : 'Увійти'}
              </button>
            </div>
          </div>
        ) : (
          /* Main Dashboard */
          <div className="dashboard-grid">
            
            {/* Left/Top: Primary Weather Card (User's GPS location) */}
            <section className="weather-section glass-panel">
              <div className="section-header">
                <h2>📍 Погода за вашим місцезнаходженням</h2>
                <button 
                  onClick={() => fetchWeatherForUser(user.location?.lat || 50.45, user.location?.lon || 30.52, user.location ? '' : 'Київ')}
                  className="btn-refresh"
                  disabled={loadingWeather}
                >
                  {loadingWeather ? '🔄' : '🔁'}
                </button>
              </div>

              {loadingWeather && <div className="spinner">Завантаження даних погоди...</div>}
              {weatherError && <div className="error-message">{weatherError}</div>}

              {userWeather && !loadingWeather && (
                <div className="weather-display">
                  <div className="city-info">
                    <h3>{userCityName}</h3>
                    <span className="gps-tag">
                      {user.location ? 'GPS Локація активована' : 'Використовується Київ за замовчуванням'}
                    </span>
                  </div>

                  <div className="weather-main">
                    <span className="weather-big-icon">
                      {getWeatherDescription(userWeather.current.weather_code).icon}
                    </span>
                    <div className="temperature-container">
                      <span className="temp-val">{Math.round(userWeather.current.temperature_2m)}°C</span>
                      <span className="weather-desc">
                        {getWeatherDescription(userWeather.current.weather_code).text}
                      </span>
                    </div>
                  </div>

                  <div className="weather-details-grid">
                    <div className="detail-item">
                      <span className="detail-label">Відчувається як</span>
                      <span className="detail-value">{Math.round(userWeather.current.apparent_temperature)}°C</span>
                    </div>
                    <div className="detail-item">
                      <span className="detail-label">Вологість</span>
                      <span className="detail-value">{userWeather.current.relative_humidity_2m}%</span>
                    </div>
                    <div className="detail-item">
                      <span className="detail-label">Вітер</span>
                      <span className="detail-value">{userWeather.current.wind_speed_10m} км/год</span>
                    </div>
                    <div className="detail-item">
                      <span className="detail-label">Опади</span>
                      <span className="detail-value">{userWeather.current.precipitation} мм</span>
                    </div>
                  </div>

                  {/* Hourly Forecast */}
                  <div className="forecast-container">
                    <h4>Погодинний прогноз (наступні 6 годин)</h4>
                    <div className="hourly-list">
                      {userWeather.hourly.time.slice(0, 6).map((time, idx) => {
                        const date = new Date(time);
                        const hour = date.getHours().toString().padStart(2, '0') + ':00';
                        const code = userWeather.hourly.weather_code[idx];
                        const temp = Math.round(userWeather.hourly.temperature_2m[idx]);
                        return (
                          <div key={idx} className="hourly-item">
                            <span className="hour">{hour}</span>
                            <span className="hour-icon">{getWeatherDescription(code).icon}</span>
                            <span className="hour-temp">{temp}°C</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Daily Forecast */}
                  <div className="forecast-container">
                    <h4>Прогноз на 5 днів</h4>
                    <div className="daily-list">
                      {userWeather.daily.time.slice(0, 5).map((day, idx) => {
                        const date = new Date(day);
                        const weekday = date.toLocaleDateString('uk-UA', { weekday: 'short' });
                        const dateString = date.toLocaleDateString('uk-UA', { day: 'numeric', month: 'short' });
                        const code = userWeather.daily.weather_code[idx];
                        const min = Math.round(userWeather.daily.temperature_2m_min[idx]);
                        const max = Math.round(userWeather.daily.temperature_2m_max[idx]);
                        return (
                          <div key={idx} className="daily-item">
                            <div className="daily-date">
                              <span className="day-name">{weekday}</span>
                              <span className="day-date">{dateString}</span>
                            </div>
                            <span className="daily-icon">{getWeatherDescription(code).icon}</span>
                            <span className="daily-desc">{getWeatherDescription(code).text}</span>
                            <div className="daily-temps">
                              <span className="min">{min}°</span>
                              <span className="temp-bar"></span>
                              <span className="max">{max}°</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                </div>
              )}
            </section>

            {/* Right/Bottom: Manual City Search */}
            <section className="search-section glass-panel">
              <h2>🔍 Пошук погоди в інших містах</h2>
              <form onSubmit={handleSearch} className="search-form">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Введіть назву міста (наприклад: Лондон)"
                  required
                />
                <button type="submit" className="btn-search" disabled={searchLoading}>
                  {searchLoading ? 'Пошук...' : 'Шукати'}
                </button>
              </form>

              {searchError && <div className="error-message search-err">{searchError}</div>}
              {searchLoading && <div className="spinner">Отримання координат та погоди...</div>}

              {searchResultWeather && !searchLoading && (
                <div className="search-result">
                  <div className="city-info">
                    <h3>{searchCityInfo}</h3>
                  </div>

                  <div className="weather-main-search">
                    <span className="weather-big-icon">
                      {getWeatherDescription(searchResultWeather.current.weather_code).icon}
                    </span>
                    <div className="temp-search-info">
                      <span className="temp-val">{Math.round(searchResultWeather.current.temperature_2m)}°C</span>
                      <span className="weather-desc">
                        {getWeatherDescription(searchResultWeather.current.weather_code).text}
                      </span>
                    </div>
                  </div>

                  <div className="weather-details-grid compact">
                    <div className="detail-item">
                      <span className="detail-label">Відчувається як</span>
                      <span className="detail-value">{Math.round(searchResultWeather.current.apparent_temperature)}°C</span>
                    </div>
                    <div className="detail-item">
                      <span className="detail-label">Вологість</span>
                      <span className="detail-value">{searchResultWeather.current.relative_humidity_2m}%</span>
                    </div>
                    <div className="detail-item">
                      <span className="detail-label">Вітер</span>
                      <span className="detail-value">{searchResultWeather.current.wind_speed_10m} км/год</span>
                    </div>
                  </div>
                  
                  {/* Daily forecast for searched city */}
                  <div className="forecast-container compact">
                    <h4>Прогноз на 3 дні</h4>
                    <div className="daily-list">
                      {searchResultWeather.daily.time.slice(0, 3).map((day, idx) => {
                        const date = new Date(day);
                        const weekday = date.toLocaleDateString('uk-UA', { weekday: 'short' });
                        const code = searchResultWeather.daily.weather_code[idx];
                        const min = Math.round(searchResultWeather.daily.temperature_2m_min[idx]);
                        const max = Math.round(searchResultWeather.daily.temperature_2m_max[idx]);
                        return (
                          <div key={idx} className="daily-item">
                            <span className="day-name">{weekday}</span>
                            <span className="daily-icon">{getWeatherDescription(code).icon}</span>
                            <span className="daily-temps">
                              {min}° / {max}°
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </section>

          </div>
        )}
      </main>

      <footer className="app-footer">
        <p>© 2026 WeatherWeb Pet Project. Побудовано на MERN стаку з шифруванням GPS даних.</p>
      </footer>
    </div>
  );
}

export default App;
