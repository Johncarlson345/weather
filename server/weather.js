const dayMs = 86_400_000;
const coordinatePair = /^([+-]?(?:\d+(?:\.\d*)?|\.\d+))\s*,\s*([+-]?(?:\d+(?:\.\d*)?|\.\d+))$/;
const temperatureFields = 'temperature_2m_min,temperature_2m_max';
const forecastUrl = 'https://api.open-meteo.com/v1/forecast';
const archiveUrl = 'https://archive-api.open-meteo.com/v1/archive';

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function isDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function shiftDate(date, days) {
  return new Date(Date.parse(date) + days * dayMs).toISOString().slice(0, 10);
}

function validateInput(body) {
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

async function requestJson(endpoint, parameters, service) {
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

async function resolveLocation(query) {
  const coordinates = coordinatePair.exec(query);
  if (coordinates) {
    const latitude = Number(coordinates[1]);
    const longitude = Number(coordinates[2]);
    if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
      throw new HttpError(400, 'Latitude must be within ±90 and longitude within ±180.');
    }
    return { name: latitude + ', ' + longitude, latitude, longitude };
  }

  const [name, ...qualifiers] = query.split(',').map((part) => part.trim());
  if (name.length < 2 || qualifiers.some((part) => !part)) {
    throw new HttpError(400, 'Enter a city, postal code, or latitude and longitude separated by a comma.');
  }

  const data = await requestJson('https://geocoding-api.open-meteo.com/v1/search',
    { name, count: 20, language: 'en' }, 'Location search');
  const matches = data.results ?? [];
  const postalMatches = matches.filter((place) => place.postcodes?.some(
    (code) => code.toLowerCase() === name.toLowerCase(),
  ));
  const candidates = postalMatches.length ? postalMatches : matches;
  const place = candidates.find((candidate) => {
    const labels = [candidate.admin1, candidate.admin2, candidate.country, candidate.country_code]
      .filter(Boolean).map((label) => label.toLowerCase());
    return qualifiers.every((part) => labels.includes(part.toLowerCase()));
  });
  if (!place) {
    throw new HttpError(404, 'Location not found. Try a nearby city, postal code, or GPS coordinates.');
  }
  return {
    name: [...new Set([place.name, place.admin1, place.country].filter(Boolean))].join(', '),
    latitude: place.latitude,
    longitude: place.longitude,
  };
}

function readTemperatures(daily, source) {
  return daily.time.map((date, index) => ({
    date,
    minC: daily.temperature_2m_min[index],
    maxC: daily.temperature_2m_max[index],
    source,
  }));
}

export async function lookupWeather(body, savedRecord) {
  const input = validateInput(body);
  const previouslyResolved = savedRecord?.input.location === input.location;
  const location = previouslyResolved ? savedRecord.location : await resolveLocation(input.location);
  const coordinates = { latitude: location.latitude, longitude: location.longitude, timezone: 'auto' };
  const weather = await requestJson(forecastUrl, {
    ...coordinates,
    current: 'temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,is_day',
    daily: temperatureFields + ',weather_code,precipitation_probability_max',
    past_days: 7,
    forecast_days: 16,
  }, 'Weather service');

  const { current, daily, timezone } = weather;
  const today = current.time.slice(0, 10);
  const startDate = input.startDate || today;
  const endDate = input.endDate || today;
  if (endDate > daily.time.at(-1)) {
    throw new HttpError(400, 'Forecast temperatures are available through ' + daily.time.at(-1) + '.');
  }

  const recentDays = readTemperatures(daily, 'forecast service');
  let historicalDays = [];
  if (startDate < daily.time[0]) {
    const lastArchiveDate = shiftDate(daily.time[0], -1);
    const archive = await requestJson(archiveUrl, {
      ...coordinates,
      daily: temperatureFields,
      start_date: startDate,
      end_date: endDate < lastArchiveDate ? endDate : lastArchiveDate,
    }, 'Historical weather service');
    historicalDays = readTemperatures(archive.daily, 'historical archive');
  }

  const temperatures = [...historicalDays, ...recentDays]
    .filter(({ date }) => date >= startDate && date <= endDate);
  if (!temperatures.some(({ minC, maxC }) => minC != null || maxC != null)) {
    throw new HttpError(422, 'Temperature data is unavailable for this location and date range.');
  }

  const forecast = recentDays
    .map(({ date, minC, maxC }, index) => ({
      date, minC, maxC,
      code: daily.weather_code[index],
      rainChance: daily.precipitation_probability_max[index],
    }))
    .filter(({ date }) => date > today)
    .slice(0, 5);

  return {
    input: { location: input.location, startDate, endDate },
    location: { ...location, timezone },
    current: {
      time: current.time,
      temperatureC: current.temperature_2m,
      feelsLikeC: current.apparent_temperature,
      humidity: current.relative_humidity_2m,
      windKph: current.wind_speed_10m,
      code: current.weather_code,
      isDay: current.is_day === 1,
    },
    forecast,
    temperatures,
  };
}
