import { useState } from 'react';

const weatherCodes = [
  [[0], '☀️', 'Clear'],
  [[1, 2], '🌤️', 'Partly cloudy'],
  [[3], '☁️', 'Overcast'],
  [[45, 48], '🌫️', 'Fog'],
  [[51, 53, 55], '🌦️', 'Drizzle'],
  [[56, 57, 66, 67], '🌧️', 'Freezing precipitation'],
  [[61, 63, 65, 80, 81, 82], '🌧️', 'Rain'],
  [[71, 73, 75, 77, 85, 86], '❄️', 'Snow'],
  [[95, 96, 99], '⛈️', 'Thunderstorms'],
];

function WeatherCondition({ code, isDay = true }) {
  const match = weatherCodes.find(([codes]) => codes.includes(code));
  if (!match) return 'Conditions unavailable';
  const [, icon, label] = match;
  return <><span aria-hidden="true">{code === 0 && !isDay ? '🌙' : icon}</span> {label}</>;
}

function measurement(value, unit) {
  return Number.isFinite(value) ? value + unit : 'Unavailable';
}

function LocationMap({ location }) {
  const [showMap, setShowMap] = useState(false);
  const coordinates = location.latitude + ',' + location.longitude;
  const query = encodeURIComponent(coordinates);
  return (
    <section aria-label="Location map">
      <p>
        <a href={'https://www.google.com/maps/search/?api=1&query=' + query}
          target="_blank" rel="noreferrer">Open location in Google Maps</a>
      </p>
      <button type="button" aria-expanded={showMap} onClick={() => setShowMap(!showMap)}>
        {showMap ? 'Hide map' : 'Show map'}
      </button>
      {showMap && (
        <p>
          <iframe title={'Map of ' + location.name} width="280" height="210"
            src={'https://maps.google.com/maps?q=' + query + '&z=11&output=embed'}
            referrerPolicy="strict-origin-when-cross-origin" />
        </p>
      )}
    </section>
  );
}

export function WeatherDetails({ record }) {
  const { location, current, forecast, temperatures, updatedAt } = record;
  const timestamp = current.time.replace('T', ' ');
  return (
    <section aria-labelledby="result-heading">
      <h2 id="result-heading">{location.name}</h2>
      <p>Weather snapshot saved {new Date(updatedAt).toLocaleString()}</p>

      <h3>Current conditions at lookup</h3>
      <p><time dateTime={current.time}>{timestamp}</time> ({location.timezone})</p>
      <ul>
        <li><WeatherCondition code={current.code} isDay={current.isDay} /></li>
        <li>Temperature {measurement(current.temperatureC, ' °C')}</li>
        <li>Feels like {measurement(current.feelsLikeC, ' °C')}</li>
        <li>Humidity {measurement(current.humidity, '%')}</li>
        <li>Wind {measurement(current.windKph, ' km/h')}</li>
      </ul>

      <h3>Five-day forecast</h3>
      <ul>
        {forecast.map((day) => (
          <li key={day.date}>
            <time dateTime={day.date}>{day.date}</time>{' '}
            <WeatherCondition code={day.code} />
            {' · Low '}{measurement(day.minC, ' °C')}
            {' · High '}{measurement(day.maxC, ' °C')}
            {' · Precipitation '}{measurement(day.rainChance, '%')}
          </li>
        ))}
      </ul>

      <table>
        <caption>Temperatures for your selected dates</caption>
        <thead><tr><th scope="col">Date</th><th scope="col">Low (°C)</th><th scope="col">High (°C)</th></tr></thead>
        <tbody>
          {temperatures.map((day) => (
            <tr key={day.date}>
              <th scope="row"><time dateTime={day.date}>{day.date}</time></th>
              <td>{measurement(day.minC, '')}</td>
              <td>{measurement(day.maxC, '')}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <LocationMap key={location.latitude + ',' + location.longitude} location={location} />
      <p>Weather data from <a href="https://open-meteo.com/">Open-Meteo</a>.</p>
    </section>
  );
}
