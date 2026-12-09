import { useEffect, useState } from 'react';
import { SavedRequests } from './SavedRequests.jsx';
import { WeatherDetails } from './WeatherDetails.jsx';
import { WeatherForm } from './WeatherForm.jsx';
import { requestWeather } from './weatherApi.js';

const emptyForm = { location: '', startDate: '', endDate: '' };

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

export function App() {
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [record, setRecord] = useState(null);
  const [history, setHistory] = useState([]);
  const [pending, setPending] = useState('Loading saved requests…');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    requestWeather()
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
    const saved = await requestWeather(editingId ? '/' + editingId : '', {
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
      const saved = await requestWeather('/' + entry._id);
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
      await requestWeather('/' + entry._id, { method: 'DELETE' });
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
        <WeatherForm
          form={form}
          editing={Boolean(editingId)}
          busy={Boolean(pending)}
          onChange={changeField}
          onSubmit={submit}
          onUseLocation={useCurrentLocation}
          onCancel={cancelEdit}
        />

        <p role="status">{pending || notice}</p>
        {error && <p role="alert">{error}</p>}
        {record && <WeatherDetails record={record} />}

        <SavedRequests
          history={history}
          busy={Boolean(pending)}
          onView={view}
          onEdit={edit}
          onDelete={remove}
        />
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
