Weather App

I used React for the frontend, Express for the API, and MongoDB to save weather searches. The app covers both parts of the assessment. I kept the page simple and used the browser’s default styling.

## Getting it running

You’ll need Node.js 22.12 or newer, npm, and a running MongoDB server. The app also needs internet access to look up locations and get weather data.

1. Open the project folder, the one with `package.json` in it.
2. Make a copy of `.env.example` called `.env`.
3. Start MongoDB. The default setup connects to MongoDB on your computer at `mongodb://127.0.0.1:27017`. If you’re using Atlas, put your connection string in `MONGODB_URI` and make sure your Atlas cluster allows connections from your IP address.
4. Run these commands from the project folder.

   ```sh
   npm ci
   npm run build
   npm start
   ```

5. Open [http://localhost:3000](http://localhost:3000).

`npm ci` installs everything listed in `package-lock.json`. If you change the name in the footer, run `npm run build` again. If you’re working on the code, you can run `npm run dev:api` and `npm run dev:web` in separate terminals, then open the URL Vite prints.

## Trying it out

- Search for a city like `Boston` or `Paris, Texas`, a ZIP code like `10001`, or coordinates like `40.71, -74.01`. You can also click **Use my location** if you allow location access in your browser. That button works on localhost or over HTTPS.
- Leave both dates blank to get today’s temperatures for that location. Enter both dates to see daily highs and lows for a different range. The range can cover up to 366 days, with dates as early as January 1, 1940 or as far as 15 days ahead, depending on what data is available.
- The result shows current conditions, the next five days, and temperatures for the dates you picked. You can also open the location on a map. Weather data comes from [Open-Meteo](https://open-meteo.com/) and the map uses [Google Maps](https://www.google.com/maps).
- Under **Saved requests**, click **View** to open an old result, **Edit** to change the location or dates and fetch fresh weather, or **Delete** to remove the record from MongoDB. **Download history as JSON** exports the whole history.

## Where the data goes

By default, MongoDB saves searches in the `weather_app` database under the `weather_requests` collection. Each record keeps the search, the location it matched, the weather results, and the timestamps. Everyone using the same running instance shares that search history.

## API routes

| Route | What it does |
| --- | --- |
| `GET /api/weather` | List saved searches |
| `POST /api/weather` | Fetch weather and save the result |
| `GET /api/weather/:id` | Get one saved result |
| `PATCH /api/weather/:id` | Update a search and refresh its results |
| `DELETE /api/weather/:id` | Delete a saved search |
| `GET /api/weather/export` | Export all saved results as JSON |

For a new search, send `location` in the JSON body. You can also send `startDate` and `endDate` in `YYYY-MM-DD` format. For an update, send the fields you want to change. To switch an old search to today’s date, send both date fields as empty strings.# weather
