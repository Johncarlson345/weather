import { HttpError } from './http.js';

const dayMs = 86_400_000;

function isDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function shiftDate(date, days) {
  return new Date(Date.parse(date) + days * dayMs).toISOString().slice(0, 10);
}

export function validateInput(body) {
  if (typeof body.location !== 'string' || !body.location.trim() || body.location.length > 120) {
    throw new HttpError(400, 'Enter a location of 1 to 120 characters.');
  }

  const { startDate, endDate } = body;
  if (startDate === '' && endDate === '') {
    return { location: body.location.trim(), startDate, endDate };
  }
  if (!isDate(startDate) || !isDate(endDate)) {
    throw new HttpError(400, 'Enter a valid start and end date, or leave both blank for today.');
  }
  if (startDate > endDate) {
    throw new HttpError(400, 'The end date must be on or after the start date.');
  }
  if (startDate < '1940-01-01' || endDate > shiftDate(new Date().toISOString().slice(0, 10), 16)) {
    throw new HttpError(400, 'Choose a range between January 1, 1940 and 15 days ahead at the location.');
  }
  if ((Date.parse(endDate) - Date.parse(startDate)) / dayMs >= 366) {
    throw new HttpError(400, 'Choose a range of 366 days or fewer.');
  }
  return { location: body.location.trim(), startDate, endDate };
}
