import React, { useState, useEffect } from 'react';
import './App.css';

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
    const res = await fetch(`https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=json&addressdetails=1&accept-language=uk`);
    if (res.ok) {
      const data = await res.json();
      const addr = data.address || {};
      const name = addr.city || addr.town || addr.village || addr.hamlet || addr.municipality || data.display_name.split(',')[0];
      const country = addr.country || '';
      if (name && country) return `${name}, ${country}`;
      if (name) return name;
    }
  } catch (e) {
    console.error('Reverse geocode error:', e);
  }
  return 'Київ, Україна';
};

function App() {
  const [theme, setTheme] = useState(localStorage.getItem('theme') || 'light');
  
  const [homeLocation, setHomeLocation] = useState(() => {
    const saved = localStorage.getItem('homeLocation');
    return saved ? JSON.parse(saved) : null;
  });
  
  const [activeCoords, setActiveCoords] = useState(null);
  const [activeCityName, setActiveCityName] = useState('Завантаження...');
  const [isHomeLocation, setIsHomeLocation] = useState(true);

  const [weatherData, setWeatherData] = useState(null);
  const [loadingWeather, setLoadingWeather] = useState(false);
  const [weatherError, setWeatherError] = useState('');
  const [selectedDayIndex, setSelectedDayIndex] = useState(0);
  
  const [searchQuery, setSearchQuery] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState('');

  useEffect(() => {
    document.body.className = theme === 'dark' ? 'dark-theme' : 'light-theme';
    localStorage.setItem('theme', theme);
  }, [theme]);

  useEffect(() => {
    if (homeLocation) {
      setActiveCityName(homeLocation.name);
      setActiveCoords({ lat: homeLocation.lat, lon: homeLocation.lon });
      setIsHomeLocation(true);
    } else {
      detectAndSetDefaultLocation();
    }
  }, []);

  useEffect(() => {
    if (activeCoords) {
      fetchWeather(activeCoords.lat, activeCoords.lon);
      setSelectedDayIndex(0);
    }
  }, [activeCoords]);

  useEffect(() => {
    if (searchQuery.trim().length < 2) {
      setSuggestions([]);
      setShowSuggestions(false);
      return;
    }

    const delayDebounceFn = setTimeout(async () => {
      try {
        const res = await fetch(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(searchQuery)}&format=json&addressdetails=1&limit=5&accept-language=uk&countrycodes=ua`);
        if (res.ok) {
          const data = await res.json();
          if (data && data.length > 0) {
            const parsed = data.map(item => {
              const addr = item.address || {};
              const name = addr.city || addr.town || addr.village || addr.hamlet || addr.municipality || item.display_name.split(',')[0];
              const region = addr.state || addr.county || '';
              const country = addr.country || '';
              return {
                name: name,
                country: country,
                admin1: region,
                latitude: parseFloat(item.lat),
                longitude: parseFloat(item.lon)
              };
            });
            setSuggestions(parsed);
            setShowSuggestions(true);
          } else {
            setSuggestions([]);
            setShowSuggestions(false);
          }
        }
      } catch (err) {
        console.error('Autocomplete fetch error:', err);
      }
    }, 400);

    return () => clearTimeout(delayDebounceFn);
  }, [searchQuery]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (!e.target.closest('.top-search-section')) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  }, []);

  const detectAndSetDefaultLocation = () => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        async (position) => {
          const lat = position.coords.latitude;
          const lon = position.coords.longitude;
          const name = await reverseGeocode(lat, lon);
          const defaultLoc = { lat, lon, name };
          localStorage.setItem('homeLocation', JSON.stringify(defaultLoc));
          setHomeLocation(defaultLoc);
          setActiveCityName(name);
          setActiveCoords({ lat, lon });
          setIsHomeLocation(true);
        },
        async (err) => {
          console.log('GPS permission denied or failed, falling back to Kyiv.');
          const defaultLoc = { lat: 50.45, lon: 30.52, name: 'Київ, Україна' };
          localStorage.setItem('homeLocation', JSON.stringify(defaultLoc));
          setHomeLocation(defaultLoc);
          setActiveCityName(defaultLoc.name);
          setActiveCoords({ lat: defaultLoc.lat, lon: defaultLoc.lon });
          setIsHomeLocation(true);
        }
      );
    } else {
      const defaultLoc = { lat: 50.45, lon: 30.52, name: 'Київ, Україна' };
      localStorage.setItem('homeLocation', JSON.stringify(defaultLoc));
      setHomeLocation(defaultLoc);
      setActiveCityName(defaultLoc.name);
      setActiveCoords({ lat: defaultLoc.lat, lon: defaultLoc.lon });
      setIsHomeLocation(true);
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

  const handleSearchSubmit = async (e) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;

    setSearchLoading(true);
    setSearchError('');

    try {
      const geoRes = await fetch(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(searchQuery)}&format=json&addressdetails=1&limit=1&accept-language=uk&countrycodes=ua`);
      if (!geoRes.ok) {
        setSearchError('Помилка пошуку локації.');
        setSearchLoading(false);
        return;
      }
      
      const geoData = await geoRes.json();
      if (!geoData || geoData.length === 0) {
        setSearchError('Місто не знайдено.');
        setSearchLoading(false);
        return;
      }

      const item = geoData[0];
      const addr = item.address || {};
      const name = addr.city || addr.town || addr.village || addr.hamlet || addr.municipality || item.display_name.split(',')[0];
      const region = addr.state || addr.county || '';
      const country = addr.country || '';
      
      const city = {
        name,
        country,
        admin1: region,
        latitude: parseFloat(item.lat),
        longitude: parseFloat(item.lon)
      };
      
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
    
    if (homeLocation) {
      const isLatClose = Math.abs(homeLocation.lat - city.latitude) < 0.01;
      const isLonClose = Math.abs(homeLocation.lon - city.longitude) < 0.01;
      setIsHomeLocation(isLatClose && isLonClose);
    } else {
      setIsHomeLocation(false);
    }
    
    setSearchQuery('');
    setSuggestions([]);
    setShowSuggestions(false);
  };

  const handleSaveAsHome = () => {
    if (!activeCoords) return;
    const newHome = {
      lat: activeCoords.lat,
      lon: activeCoords.lon,
      name: activeCityName
    };
    localStorage.setItem('homeLocation', JSON.stringify(newHome));
    setHomeLocation(newHome);
    setIsHomeLocation(true);
  };

  const handleGoToHomeLocation = () => {
    if (homeLocation) {
      setActiveCityName(homeLocation.name);
      setActiveCoords({ lat: homeLocation.lat, lon: homeLocation.lon });
      setIsHomeLocation(true);
    } else {
      detectAndSetDefaultLocation();
    }
  };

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

  const getCleanHomeCityName = () => {
    if (!homeLocation) return 'Київ';
    return homeLocation.name.split(',')[0].trim();
  };

  const toggleTheme = () => {
    setTheme(theme === 'light' ? 'dark' : 'light');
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
          
          {homeLocation && (
            <div className="user-profile">
              <span className="user-name">
                Основне місто: <strong>{getCleanHomeCityName()}</strong>
              </span>
            </div>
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
            placeholder="Введіть назву міста чи села (наприклад: Львів)..."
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
                  {homeLocation && (
                    <span className={`badge ${isHomeLocation ? 'home-active' : 'home-inactive'}`}>
                      {isHomeLocation ? `🏠 Основне місто` : '🔍 Перегляд пошуку'}
                    </span>
                  )}
                </div>
              </div>
              
              <div className="header-buttons">
                {/* Save Location Button (visible when looking at a searched city) */}
                {!isHomeLocation && (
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

      {/* Footer */}
      <footer className="app-footer">
        <p>© 2026 WeatherWeb. Безкоштовний погодинний прогноз погоди для міст та сіл України.</p>
      </footer>
    </div>
  );
}

export default App;
