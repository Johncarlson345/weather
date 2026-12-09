export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export async function requestJson(endpoint, parameters, service) {
  const url = new URL(endpoint);
  url.search = new URLSearchParams(parameters);
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(12_000) });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    return await response.json();
  } catch (error) {
    console.error(service, error.message);
    throw new HttpError(502, service + ' is unavailable. Please try again.');
  }
}
