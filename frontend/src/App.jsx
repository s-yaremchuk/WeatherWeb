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

const reverseGeocode = async (lat, lon) => {
  try {
    const res = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=uk`);
    if (res.ok) {
      const data = await res.json();
      const city = data.city || data.locality || '';
      const country = data.countryName || '';
      if (city && country) return `${city}, ${country}`;
      if (city) return city;
      return 'Київ, Україна';
    }
  } catch (e) {
    console.error('Reverse geocode error:', e);
  }
  return 'Київ, Україна';
};

function App() {
  const [token, setToken] = useState(localStorage.getItem('token') || '');
  const [user, setUser] = useState(null);
  
  // Theme state
  const [theme, setTheme] = useState(localStorage.getItem('theme') || 'light');
  
  // Auth Modal State
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authMode, setAuthMode] = useState('login'); // 'login' or 'register'
  const [usernameInput, setUsernameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [gpsLocation, setGpsLocation] = useState(null);
  const [gpsStatus, setGpsStatus] = useState('idle'); // 'idle', 'detecting', 'success', 'failed'
  const [authError, setAuthError] = useState('');
  
  // Active weather view coordinates (currently loaded)
  const [activeCoords, setActiveCoords] = useState(null);
  const [activeCityName, setActiveCityName] = useState('Завантаження...');
  const [isHomeLocation, setIsHomeLocation] = useState(true);

  // Weather data
  const [weatherData, setWeatherData] = useState(null);
  const [loadingWeather, setLoadingWeather] = useState(false);
  const [weatherError, setWeatherError] = useState('');
  const [selectedDayIndex, setSelectedDayIndex] = useState(0); // 0 (Today) to 4 (in a 5-day forecast)
  
  // Search bar & Autocomplete suggestions
  const [searchQuery, setSearchQuery] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState('');

  // 1. Theme application
  useEffect(() => {
    document.body.className = theme === 'dark' ? 'dark-theme' : 'light-theme';
    localStorage.setItem('theme', theme);
  }, [theme]);

  // 2. Initial Setup: Check profile or load guest weather
  useEffect(() => {
    if (token) {
      fetchUserProfile();
    } else {
      setUser(null);
      loadGuestWeather();
    }
  }, [token]);

  // 3. Load weather once active coordinates are updated
  useEffect(() => {
    if (activeCoords) {
      fetchWeather(activeCoords.lat, activeCoords.lon);
      setSelectedDayIndex(0); // reset selected forecast day to today
    }
  }, [activeCoords]);

  // 4. Autocomplete search logic with debouncing
  useEffect(() => {
    if (searchQuery.trim().length < 2) {
      setSuggestions([]);
      setShowSuggestions(false);
      return;
    }

    const delayDebounceFn = setTimeout(async () => {
      try {
        const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(searchQuery)}&count=5&language=uk&format=json`);
        if (res.ok) {
          const data = await res.json();
          if (data.results) {
            setSuggestions(data.results);
            setShowSuggestions(true);
          } else {
            setSuggestions([]);
            setShowSuggestions(false);
          }
        }
      } catch (err) {
        console.error('Autocomplete fetch error:', err);
      }
    }, 300);

    return () => clearTimeout(delayDebounceFn);
  }, [searchQuery]);

  // 5. Close suggestions dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (!e.target.closest('.top-search-section')) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  }, []);

  const loadGuestWeather = () => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        async (position) => {
          const lat = position.coords.latitude;
          const lon = position.coords.longitude;
          const name = await reverseGeocode(lat, lon);
          setActiveCityName(name);
          setActiveCoords({ lat, lon });
          setIsHomeLocation(true);
        },
        async (err) => {
          console.log('Guest GPS permission denied/failed, falling back to Kyiv.');
          setActiveCityName('Київ, Україна');
          setActiveCoords({ lat: 50.45, lon: 30.52 });
          setIsHomeLocation(true);
        }
      );
    } else {
      setActiveCityName('Київ, Україна');
      setActiveCoords({ lat: 50.45, lon: 30.52 });
      setIsHomeLocation(true);
    }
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
        
        if (data.location && data.location.lat !== undefined) {
          let cityName = data.location.name;
          if (!cityName) {
            cityName = await reverseGeocode(data.location.lat, data.location.lon);
            // Auto update database with the resolved name so we heal old records
            fetch(`${BACKEND_URL}/auth/location`, {
              method: 'PUT',
              headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
              },
              body: JSON.stringify({
                location: {
                  lat: data.location.lat,
                  lon: data.location.lon,
                  name: cityName
                }
              })
            }).catch(err => console.error("Auto update location name failed", err));
            
            data.location.name = cityName;
          }
          
          setUser(data);
          setActiveCityName(cityName);
          setActiveCoords({ lat: data.location.lat, lon: data.location.lon });
          setIsHomeLocation(true);
        } else {
          setUser(data);
          loadGuestWeather();
        }
      } else {
        handleLogout();
      }
    } catch (err) {
      console.error('Fetch profile error:', err);
      handleLogout();
    }
  };

  const fetchWeather = async (lat, lon) => {
    setLoadingWeather(true);
    setWeatherError('');
    try {
      const weatherRes = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,wind_speed_10m&hourly=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto`);
      if (weatherRes.ok) {
        const data = await weatherRes.json();
        setWeatherData(data);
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
        setShowAuthModal(false);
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
    setSearchQuery('');
    setSuggestions([]);
    setShowSuggestions(false);
    loadGuestWeather();
  };

  const toggleTheme = () => {
    setTheme(theme === 'light' ? 'dark' : 'light');
  };

  // Trigger search on manual form submit
  const handleSearchSubmit = async (e) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;

    setSearchLoading(true);
    setSearchError('');

    try {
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
      handleSelectSuggestion(city);
    } catch (err) {
      console.error('Search error:', err);
      setSearchError('Помилка при пошуку.');
      setSearchLoading(false);
    }
  };

  const handleSelectSuggestion = (city) => {
    const cityNameResolved = `${city.name}, ${city.country || ''}`;
    
    setActiveCityName(cityNameResolved);
    setActiveCoords({ lat: city.latitude, lon: city.longitude });
    
    if (user && user.location) {
      const isLatClose = Math.abs(user.location.lat - city.latitude) < 0.01;
      const isLonClose = Math.abs(user.location.lon - city.longitude) < 0.01;
      setIsHomeLocation(isLatClose && isLonClose);
    } else {
      setIsHomeLocation(false);
    }
    
    setSearchQuery('');
    setSuggestions([]);
    setShowSuggestions(false);
  };

  // Update user's saved location coordinates in backend
  const handleSaveAsHome = async () => {
    if (!token || !user || !activeCoords) return;
    
    try {
      const response = await fetch(`${BACKEND_URL}/auth/location`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          location: {
            lat: activeCoords.lat,
            lon: activeCoords.lon,
            name: activeCityName
          }
        })
      });
      
      if (response.ok) {
        setUser(prev => ({
          ...prev,
          location: {
            lat: activeCoords.lat,
            lon: activeCoords.lon,
            name: activeCityName
          }
        }));
        setIsHomeLocation(true);
      } else {
        const errData = await response.json();
        alert(errData.message || 'Не вдалося оновити основну локацію.');
      }
    } catch (err) {
      console.error('Update location error:', err);
      alert('Помилка зв\'язку з сервером.');
    }
  };

  const handleGoToHomeLocation = () => {
    if (user && user.location) {
      setActiveCityName(user.location.name || 'Ваша основна локація');
      setActiveCoords({ lat: user.location.lat, lon: user.location.lon });
      setIsHomeLocation(true);
    } else {
      loadGuestWeather();
    }
  };

  const detectGpsLocation = () => {
    if (!navigator.geolocation) {
      setGpsStatus('failed');
      setAuthError('Геолокація не підтримується цим браузером.');
      return;
    }
    
    setGpsStatus('detecting');
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { latitude, longitude } = position.coords;
        const name = await reverseGeocode(latitude, longitude);
        setGpsLocation({ lat: latitude, lon: longitude, name });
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

  // Helper: Slice hourly array into 24 items representing the selected day index
  const getHourlyDataForSelectedDay = () => {
    if (!weatherData || !weatherData.hourly) return [];
    
    const startIndex = selectedDayIndex * 24;
    const endIndex = startIndex + 24;
    
    const times = weatherData.hourly.time.slice(startIndex, endIndex);
    const temps = weatherData.hourly.temperature_2m.slice(startIndex, endIndex);
    const codes = weatherData.hourly.weather_code.slice(startIndex, endIndex);
    
    return times.map((time, idx) => ({
      time,
      temp: temps[idx],
      code: codes[idx]
    }));
  };

  const getSelectedDayLabel = () => {
    if (!weatherData || !weatherData.daily) return '';
    const day = weatherData.daily.time[selectedDayIndex];
    const date = new Date(day);
    const weekday = date.toLocaleDateString('uk-UA', { weekday: 'long' });
    const dateString = date.toLocaleDateString('uk-UA', { day: 'numeric', month: 'long' });
    return `${weekday}, ${dateString}`;
  };

  // Extract clean city name from user location (e.g. "Київ, Україна" -> "Київ")
  const getCleanHomeCityName = () => {
    if (!user || !user.location) return 'Київ';
    if (!user.location.name) return 'Моє місто';
    return user.location.name.split(',')[0].trim();
  };

  return (
    <div className="app-container">
      {/* Header */}
      <header className="app-header">
        <div className="logo" onClick={handleGoToHomeLocation} style={{ cursor: 'pointer' }}>
          <span className="logo-icon">🌤️</span>
          <h1>Weather<span className="accent">Web</span></h1>
        </div>
        
        <div className="header-actions">
          <button onClick={toggleTheme} className="btn-theme-toggle" title="Перемкнути тему">
            {theme === 'light' ? '🌙' : '☀️'}
          </button>
          
          {token && user ? (
            <div className="user-profile">
              <span className="user-name">
                Користувач: <strong>{user.username}</strong> | 🏠 <strong>{getCleanHomeCityName()}</strong>
              </span>
              <button onClick={handleLogout} className="btn-logout">Вийти</button>
            </div>
          ) : (
            <button onClick={() => { setShowAuthModal(true); setAuthError(''); }} className="btn-login-open">
              🔑 Увійти
            </button>
          )}
        </div>
      </header>

      {/* Center Search Bar with Autocomplete Suggestions */}
      <section className="top-search-section border-panel">
        <form onSubmit={handleSearchSubmit} className="search-form">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Введіть назву міста (наприклад: Львів)..."
            autoComplete="off"
            required
          />
          <button type="submit" className="btn-search" disabled={searchLoading}>
            {searchLoading ? 'Пошук...' : 'Пошук'}
          </button>
        </form>
        
        {/* Dropdown Auto-suggestions */}
        {showSuggestions && suggestions.length > 0 && (
          <ul className="suggestions-dropdown border-panel">
            {suggestions.map((city, idx) => (
              <li 
                key={idx} 
                onClick={() => handleSelectSuggestion(city)}
                className="suggestion-item"
              >
                📍 {city.name}, {city.country || ''} <span className="admin-sub">{city.admin1 ? `(${city.admin1})` : ''}</span>
              </li>
            ))}
          </ul>
        )}
        
        {searchError && <div className="error-message search-err">{searchError}</div>}
      </section>

      {/* Main Content Area */}
      <main className="main-content">
        <div className="dashboard-grid single-card-layout">
          
          {/* Central Weather Card */}
          <section className="weather-section border-panel">
            <div className="section-header">
              <div className="title-area">
                <h2>📍 {activeCityName}</h2>
                <div className="location-badges">
                  {user && user.location && (
                    <span className={`badge ${isHomeLocation ? 'home-active' : 'home-inactive'}`}>
                      {isHomeLocation ? `🏠 Основне місто: ${getCleanHomeCityName()}` : '🔍 Перегляд пошуку'}
                    </span>
                  )}
                </div>
              </div>
              
              <div className="header-buttons">
                {/* Save Location Button (visible to logged-in users looking at a searched city) */}
                {user && !isHomeLocation && (
                  <button 
                    onClick={handleSaveAsHome}
                    className="btn-save-location"
                    title="Зберегти це місто як основне"
                  >
                    📌 Зберегти як основне
                  </button>
                )}
                
                {/* Back to Home Button (visible when not looking at home coordinates) */}
                {!isHomeLocation && (
                  <button 
                    onClick={handleGoToHomeLocation} 
                    className="btn-go-home"
                    title="Повернутися до моєї локації"
                  >
                    🏠 Додому
                  </button>
                )}
                
                <button 
                  onClick={() => fetchWeather(activeCoords.lat, activeCoords.lon)}
                  className="btn-refresh"
                  disabled={loadingWeather || !activeCoords}
                  title="Оновити погоду"
                >
                  {loadingWeather ? '🔄' : '🔁'}
                </button>
              </div>
            </div>

            {loadingWeather && <div className="spinner">Отримання свіжих даних про погоду...</div>}
            {weatherError && <div className="error-message">{weatherError}</div>}

            {weatherData && !loadingWeather && (
              <div className="weather-display">
                <div className="weather-main">
                  <span className="weather-big-icon">
                    {getWeatherDescription(weatherData.current.weather_code).icon}
                  </span>
                  <div className="temperature-container">
                    <span className="temp-val">{Math.round(weatherData.current.temperature_2m)}°C</span>
                    <span className="weather-desc">
                      {getWeatherDescription(weatherData.current.weather_code).text}
                    </span>
                  </div>
                </div>

                <div className="weather-details-grid">
                  <div className="detail-item">
                    <span className="detail-label">Відчувається як</span>
                    <span className="detail-value">{Math.round(weatherData.current.apparent_temperature)}°C</span>
                  </div>
                  <div className="detail-item">
                    <span className="detail-label">Вологість</span>
                    <span className="detail-value">{weatherData.current.relative_humidity_2m}%</span>
                  </div>
                  <div className="detail-item">
                    <span className="detail-label">Вітер</span>
                    <span className="detail-value">{weatherData.current.wind_speed_10m} км/год</span>
                  </div>
                  <div className="detail-item">
                    <span className="detail-label">Опади</span>
                    <span className="detail-value">{weatherData.current.precipitation} мм</span>
                  </div>
                </div>

                {/* Daily Forecast - Clickable items */}
                <div className="forecast-container">
                  <h4>Прогноз на 5 днів (натисніть на день для перегляду погодинно)</h4>
                  <div className="daily-list">
                    {weatherData.daily.time.slice(0, 5).map((day, idx) => {
                      const date = new Date(day);
                      const weekday = date.toLocaleDateString('uk-UA', { weekday: 'short' });
                      const dateString = date.toLocaleDateString('uk-UA', { day: 'numeric', month: 'short' });
                      const code = weatherData.daily.weather_code[idx];
                      const min = Math.round(weatherData.daily.temperature_2m_min[idx]);
                      const max = Math.round(weatherData.daily.temperature_2m_max[idx]);
                      const isSelected = selectedDayIndex === idx;
                      
                      return (
                        <div 
                          key={idx} 
                          className={`daily-item clickable ${isSelected ? 'active' : ''}`}
                          onClick={() => setSelectedDayIndex(idx)}
                        >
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

                {/* Dynamic 24-Hour Forecast for the Selected Day */}
                <div className="forecast-container selected-day-forecast">
                  <h4>Погодинний прогноз на {getSelectedDayLabel()}</h4>
                  <div className="hourly-list">
                    {getHourlyDataForSelectedDay().map((hourInfo, idx) => {
                      const date = new Date(hourInfo.time);
                      const hourLabel = date.getHours().toString().padStart(2, '0') + ':00';
                      return (
                        <div key={idx} className="hourly-item">
                          <span className="hour">{hourLabel}</span>
                          <span className="hour-icon">{getWeatherDescription(hourInfo.code).icon}</span>
                          <span className="hour-temp">{Math.round(hourInfo.temp)}°C</span>
                        </div>
                      );
                    })}
                  </div>
                </div>

              </div>
            )}
          </section>

        </div>
      </main>

      {/* Auth Modal overlay */}
      {showAuthModal && (
        <div className="modal-overlay" onClick={() => setShowAuthModal(false)}>
          <div className="auth-modal border-panel" onClick={(e) => e.stopPropagation()}>
            <button className="btn-modal-close" onClick={() => setShowAuthModal(false)}>✕</button>
            <h2>{authMode === 'login' ? 'Вхід у систему' : 'Реєстрація'}</h2>
            <p className="auth-subtitle">
              {authMode === 'login' ? 'Увійдіть, щоб переглянути погоду у вашому місті' : 'Створіть акаунт, щоб зберегти ваше місто'}
            </p>

            <form onSubmit={handleAuth} className="auth-form">
              <div className="form-group">
                <label htmlFor="username">Логін</label>
                <input
                  type="text"
                  id="username"
                  value={usernameInput}
                  onChange={(e) => setUsernameInput(e.target.value)}
                  placeholder="Введіть логін"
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
                  placeholder="Введіть пароль"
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
                    {gpsStatus === 'idle' && '📍 Визначити моє місто'}
                    {gpsStatus === 'detecting' && '🔄 Пошук міста...'}
                    {gpsStatus === 'success' && '✅ Місто визначено'}
                    {gpsStatus === 'failed' && '❌ Не вдалося знайти місто'}
                  </button>
                  {gpsLocation && (
                    <div className="gps-details">
                      🌍 {gpsLocation.name}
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
                {authMode === 'login' ? 'Зареєструватися' : 'Увійти'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Footer */}
      <footer className="app-footer">
        <p>© 2026 WeatherWeb Pet Project. Безкоштовний прогноз без реєстрації з MERN синхронізацією.</p>
      </footer>
    </div>
  );
}

export default App;
