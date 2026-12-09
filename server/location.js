import { HttpError, requestJson } from './http.js';

const coordinatePair = /^([+-]?(?:\d+(?:\.\d*)?|\.\d+))\s*,\s*([+-]?(?:\d+(?:\.\d*)?|\.\d+))$/;

export async function resolveLocation(query) {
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
