import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';

const emptyForm = { location: '', startDate: '', endDate: '' };
const apiPath = '/api/weather';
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

async function api(suffix = '', options = {}) {
  const response = await fetch(apiPath + suffix, options);
  if (response.status === 204) return;
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error || 'The server could not complete the request.');
  if (data === null) throw new Error('The server returned an unreadable response.');
  return data;
}

function getPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Location access is unavailable here. Enter a location manually.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(resolve, (error) => {
      const message = error.code === 1
        ? 'Location permission was denied. Allow access in your browser or enter a location manually.'
        : 'Your location could not be determined. Try again or enter a location manually.';
      reject(new Error(message));
    }, { timeout: 10_000, maximumAge: 60_000 });
  });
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

function WeatherDetails({ record }) {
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

function App() {
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [record, setRecord] = useState(null);
  const [history, setHistory] = useState([]);
  const [pending, setPending] = useState('Loading saved requests…');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    api()
      .then(setHistory)
      .catch((failure) => setError(failure.message))
      .finally(() => setPending(''));
  }, []);

  async function run(message, action) {
    setPending(message);
    setError('');
    setNotice('');
    try {
      await action();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setPending('');
    }
  }

  function changeField(event) {
    const { name, value } = event.target;
    setForm((old) => ({ ...old, [name]: value }));
  }

  function cancelEdit() {
    setEditingId(null);
    setForm(emptyForm);
  }

  async function save(input) {
    const saved = await api(editingId ? '/' + editingId : '', {
      method: editingId ? 'PATCH' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    setRecord(saved);
    setHistory((old) => editingId
      ? old.map((entry) => entry._id === editingId ? saved : entry)
      : [saved, ...old]);
    setNotice(editingId ? 'Weather request updated.' : 'Weather request saved.');
    if (editingId) cancelEdit();
  }

  function submit(event) {
    event.preventDefault();
    run('Fetching weather…', () => save(form));
  }

  function useCurrentLocation() {
    run('Finding your location and fetching weather…', async () => {
      const { coords } = await getPosition();
      const location = coords.latitude.toFixed(5) + ', ' + coords.longitude.toFixed(5);
      setForm((old) => ({ ...old, location }));
      await save({ ...form, location });
    });
  }

  function view(entry) {
    run('Loading weather request…', async () => {
      const saved = await api('/' + entry._id);
      cancelEdit();
      setRecord(saved);
      setNotice('Showing saved weather for ' + saved.location.name + '.');
    });
  }

  function edit(entry) {
    setForm(entry.input);
    setEditingId(entry._id);
    setError('');
    setNotice('Editing ' + entry.location.name + '.');
    document.getElementById('location-input').focus();
  }

  function remove(entry) {
    if (!window.confirm('Delete the saved request for ' + entry.location.name + '?')) return;
    run('Deleting weather request…', async () => {
      await api('/' + entry._id, { method: 'DELETE' });
      setHistory((old) => old.filter((item) => item._id !== entry._id));
      if (record?._id === entry._id) setRecord(null);
      if (editingId === entry._id) cancelEdit();
      setNotice('Weather request deleted.');
    });
  }

  return (
    <>
      <main>
        <h1>Weather App</h1>
        <form onSubmit={submit}>
          <fieldset disabled={Boolean(pending)}>
            <legend>{editingId ? 'Edit saved request' : 'Look up weather'}</legend>
            <p>
              <label htmlFor="location-input">Location</label><br />
              <input id="location-input" name="location" value={form.location} onChange={changeField}
                required maxLength={120} aria-describedby="location-help" /><br />
              <small id="location-help">Enter a city, postal code, or coordinates such as 40.71, -74.01.</small>
            </p>
            <p>
              <label htmlFor="start-date">Start date</label><br />
              <input id="start-date" type="date" name="startDate" value={form.startDate}
                onChange={changeField} min="1940-01-01" max={form.endDate || undefined} />
            </p>
            <p>
              <label htmlFor="end-date">End date</label><br />
              <input id="end-date" type="date" name="endDate" value={form.endDate}
                onChange={changeField} min={form.startDate || '1940-01-01'} />
            </p>
            <p>Leave both dates blank to save today’s temperatures.</p>
            <button type="submit">{editingId ? 'Update request' : 'Look up and save'}</button>{' '}
            <button type="button" onClick={useCurrentLocation}>Use my location</button>{' '}
            {editingId && <button type="button" onClick={cancelEdit}>Cancel edit</button>}
          </fieldset>
        </form>

        <p role="status">{pending || notice}</p>
        {error && <p role="alert">{error}</p>}
        {record && <WeatherDetails record={record} />}

        <section aria-labelledby="history-heading">
          <h2 id="history-heading">Saved requests</h2>
          <p><a href={apiPath + '/export'} download>Download history as JSON</a></p>
          {history.length === 0 ? <p>No saved requests to display.</p> : (
            <ul>
              {history.map((entry) => (
                <li key={entry._id}>
                  <p>{entry.location.name} ({entry.input.startDate} to {entry.input.endDate})</p>
                  <button type="button" disabled={Boolean(pending)} onClick={() => view(entry)}>View</button>{' '}
                  <button type="button" disabled={Boolean(pending)} onClick={() => edit(entry)}>Edit</button>{' '}
                  <button type="button" disabled={Boolean(pending)} onClick={() => remove(entry)}>Delete</button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
      <footer>
        <p>Built by {import.meta.env.VITE_AUTHOR_NAME || 'John Carlson'}</p>
        <h2>About PM Accelerator</h2>
        <p>Product Manager Accelerator helps aspiring and practicing product managers develop their skills through coaching, mentorship, and hands-on experience.</p>
        <p><a href="https://www.linkedin.com/company/product-manager-accelerator/">Product Manager Accelerator on LinkedIn</a></p>
      </footer>
    </>
  );
}

createRoot(document.getElementById('root')).render(<App />);
