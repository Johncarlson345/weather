import express from 'express';
import { MongoClient, ObjectId } from 'mongodb';
import { fileURLToPath } from 'node:url';
import { HttpError } from './http.js';
import { lookupWeather } from './weather.js';

const client = new MongoClient(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017', {
  serverSelectionTimeoutMS: 5000,
});

try {
  await client.connect();
} catch (error) {
  console.error('Could not connect to MongoDB. Check MONGODB_URI and start MongoDB.');
  throw error;
}

const records = client.db(process.env.MONGODB_DATABASE || 'weather_app').collection('weather_requests');
const app = express();
const api = express.Router();
app.use('/api/weather', api);
api.use(express.json({ limit: '8kb' }));

function getId(value) {
  if (!ObjectId.isValid(value)) throw new HttpError(400, 'Invalid weather record ID.');
  return new ObjectId(value);
}

function readInput(req) {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    throw new HttpError(400, 'Send a JSON object with the location and optional dates.');
  }
  return req.body;
}

api.get('/', async (req, res) => {
  const summaries = await records.find({}, {
    projection: { input: 1, location: 1, createdAt: 1, updatedAt: 1 },
  }).sort({ _id: -1 }).toArray();
  res.json(summaries);
});

api.get('/export', async (req, res) => {
  const documents = await records.find().sort({ _id: -1 }).toArray();
  res.attachment('weather-history.json').json(documents);
});

api.get('/:id', async (req, res) => {
  const record = await records.findOne({ _id: getId(req.params.id) });
  if (!record) throw new HttpError(404, 'Weather record not found.');
  res.json(record);
});

api.post('/', async (req, res) => {
  const { location, startDate = '', endDate = '' } = readInput(req);
  const weather = await lookupWeather({ location, startDate, endDate });
  const now = new Date();
  const record = { ...weather, createdAt: now, updatedAt: now };
  const { insertedId } = await records.insertOne(record);
  res.location('/api/weather/' + insertedId).status(201).json(record);
});

api.patch('/:id', async (req, res) => {
  const _id = getId(req.params.id);
  const changes = readInput(req);
  const previous = await records.findOne({ _id });
  if (!previous) throw new HttpError(404, 'Weather record not found.');

  const { location, startDate, endDate } = { ...previous.input, ...changes };
  const weather = await lookupWeather({ location, startDate, endDate }, previous);
  const updated = await records.findOneAndUpdate({ _id, updatedAt: previous.updatedAt }, {
    $set: { ...weather, updatedAt: new Date() },
  }, { returnDocument: 'after' });
  if (!updated) {
    if (!await records.findOne({ _id })) throw new HttpError(404, 'Weather record not found.');
    throw new HttpError(409, 'This record changed while you were editing it. Reopen it and try again.');
  }
  res.json(updated);
});

api.delete('/:id', async (req, res) => {
  const result = await records.deleteOne({ _id: getId(req.params.id) });
  if (!result.deletedCount) throw new HttpError(404, 'Weather record not found.');
  res.sendStatus(204);
});

app.use('/api', (req, res) => res.status(404).json({ error: 'API route not found.' }));
app.use(express.static(fileURLToPath(new URL('../dist/', import.meta.url))));
app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (error instanceof HttpError) return res.status(error.status).json({ error: error.message });
  if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON.' });
  if (error.type === 'entity.too.large') return res.status(413).json({ error: 'The request is too large.' });
  console.error(error);
  res.status(500).json({ error: 'The server could not complete the request. Please try again.' });
});

const port = Number(process.env.PORT || 3000);
const server = app.listen(port, '0.0.0.0', () => {
  console.log('Weather app listening on http://localhost:' + port);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    server.close(async () => {
      await client.close();
    });
  });
}
