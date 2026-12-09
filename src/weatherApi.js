export const apiPath = '/api/weather';

export async function requestWeather(suffix = '', options = {}) {
  const response = await fetch(apiPath + suffix, options);
  if (response.status === 204) return;
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error || 'The server could not complete the request.');
  if (data === null) throw new Error('The server returned an unreadable response.');
  return data;
}
