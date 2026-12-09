import { HttpError, requestJson } from './http.js';
import { resolveLocation } from './location.js';
import { shiftDate, validateInput } from './weatherInput.js';

const temperatureFields = 'temperature_2m_min,temperature_2m_max';
const forecastUrl = 'https://api.open-meteo.com/v1/forecast';
const archiveUrl = 'https://archive-api.open-meteo.com/v1/archive';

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
