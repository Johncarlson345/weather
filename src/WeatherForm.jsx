export function WeatherForm({ form, editing, busy, onChange, onSubmit, onUseLocation, onCancel }) {
  return (
    <form onSubmit={onSubmit}>
      <fieldset disabled={busy}>
        <legend>{editing ? 'Edit saved request' : 'Look up weather'}</legend>
        <p>
          <label htmlFor="location-input">Location</label><br />
          <input id="location-input" name="location" value={form.location} onChange={onChange}
            required maxLength={120} aria-describedby="location-help" /><br />
          <small id="location-help">Enter a city, postal code, or coordinates such as 40.71, -74.01.</small>
        </p>
        <p>
          <label htmlFor="start-date">Start date</label><br />
          <input id="start-date" type="date" name="startDate" value={form.startDate}
            onChange={onChange} min="1940-01-01" max={form.endDate || undefined} />
        </p>
        <p>
          <label htmlFor="end-date">End date</label><br />
          <input id="end-date" type="date" name="endDate" value={form.endDate}
            onChange={onChange} min={form.startDate || '1940-01-01'} />
        </p>
        <p>Leave both dates blank to save today’s temperatures.</p>
        <button type="submit">{editing ? 'Update request' : 'Look up and save'}</button>{' '}
        <button type="button" onClick={onUseLocation}>Use my location</button>{' '}
        {editing && <button type="button" onClick={onCancel}>Cancel edit</button>}
      </fieldset>
    </form>
  );
}
