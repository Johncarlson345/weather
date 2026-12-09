import { apiPath } from './weatherApi.js';

export function SavedRequests({ history, busy, onView, onEdit, onDelete }) {
  return (
    <section aria-labelledby="history-heading">
      <h2 id="history-heading">Saved requests</h2>
      <p><a href={apiPath + '/export'} download>Download history as JSON</a></p>
      {history.length === 0 ? <p>No saved requests to display.</p> : (
        <ul>
          {history.map((entry) => (
            <li key={entry._id}>
              <p>{entry.location.name} ({entry.input.startDate} to {entry.input.endDate})</p>
              <button type="button" disabled={busy} onClick={() => onView(entry)}>View</button>{' '}
              <button type="button" disabled={busy} onClick={() => onEdit(entry)}>Edit</button>{' '}
              <button type="button" disabled={busy} onClick={() => onDelete(entry)}>Delete</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
