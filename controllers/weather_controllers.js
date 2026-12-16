const axios = require('axios');

const ALLOWED_TILE_LAYERS = new Set(['temp_new', 'clouds_new', 'wind_new', 'precipitation_new']);

const FALLBACK_CITIES = [
    { name: 'London', country: 'GB', lat: 51.5074, lon: -0.1278 },
    { name: 'New York', state: 'New York', country: 'US', lat: 40.7128, lon: -74.006 },
    { name: 'Mumbai', state: 'Maharashtra', country: 'IN', lat: 19.076, lon: 72.8777 },
    { name: 'Tokyo', country: 'JP', lat: 35.6762, lon: 139.6503 },
    { name: 'Paris', country: 'FR', lat: 48.8566, lon: 2.3522 },
    { name: 'Berlin', country: 'DE', lat: 52.52, lon: 13.405 },
    { name: 'Sydney', state: 'New South Wales', country: 'AU', lat: -33.8688, lon: 151.2093 },
    { name: 'Delhi', country: 'IN', lat: 28.6139, lon: 77.209 },
    { name: 'Dubai', country: 'AE', lat: 25.2048, lon: 55.2708 },
    { name: 'Singapore', country: 'SG', lat: 1.3521, lon: 103.8198 },
    { name: 'Toronto', state: 'Ontario', country: 'CA', lat: 43.6532, lon: -79.3832 },
    { name: 'San Francisco', state: 'California', country: 'US', lat: 37.7749, lon: -122.4194 }
];

const formatCityLabel = ({ name, state, country }) =>
    [name, state, country].filter(Boolean).join(', ');

/**
 * Aggregate 3-hour forecast slices into daily min/max summaries and peak precipitation probability.
 */
function buildDailyForecast(list, timezoneOffsetSeconds) {
    if (!Array.isArray(list) || list.length === 0) return [];

    const byDay = new Map();
    for (const item of list) {
        const localMs = (item.dt + timezoneOffsetSeconds) * 1000;
        const d = new Date(localMs);
        const dayKey = d.toISOString().slice(0, 10);
        const hour = d.getUTCHours();
        const popPct = Math.round((item.pop || 0) * 100);

        if (!byDay.has(dayKey)) {
            byDay.set(dayKey, {
                date: dayKey,
                dt: item.dt,
                min: item.main.temp_min,
                max: item.main.temp_max,
                pop: popPct,
                icon: item.weather[0].icon,
                description: item.weather[0].description,
                main: item.weather[0].main,
                bestHourDist: Math.abs(hour - 12)
            });
        } else {
            const entry = byDay.get(dayKey);
            entry.min = Math.min(entry.min, item.main.temp_min);
            entry.max = Math.max(entry.max, item.main.temp_max);
            entry.pop = Math.max(entry.pop, popPct);
            const dist = Math.abs(hour - 12);
            if (dist < entry.bestHourDist) {
                entry.bestHourDist = dist;
                entry.icon = item.weather[0].icon;
                entry.description = item.weather[0].description;
                entry.main = item.weather[0].main;
            }
        }
    }

    return Array.from(byDay.values())
        .slice(0, 5)
        .map(({ bestHourDist, ...rest }) => rest);
}

/**
 * Fetch current weather, 5-day forecast, AQI (OpenWeatherMap), and UV/dew point/gusts (Open-Meteo).
 */
exports.getWeather = async (req, res) => {
    const city = typeof req.query.city === 'string' ? req.query.city.trim() : '';
    const { lat, lon } = req.query;
    const apiKey = process.env.WEATHER_API_KEY;

    if (!apiKey) {
        return res.status(500).json({ error: 'Weather API key is not configured on the server.' });
    }

    const hasCoords = lat !== undefined && lon !== undefined && lat !== '' && lon !== '';
    if (!city && !hasCoords) {
        return res.status(400).json({ error: 'Please provide a city name or coordinates.' });
    }

    const queryParams = hasCoords
        ? { lat, lon, units: 'metric', appid: apiKey }
        : { q: city, units: 'metric', appid: apiKey };

    try {
        const [currentResult, forecastResult] = await Promise.allSettled([
            axios.get('https://api.openweathermap.org/data/2.5/weather', {
                params: queryParams,
                timeout: 8000
            }),
            axios.get('https://api.openweathermap.org/data/2.5/forecast', {
                params: queryParams,
                timeout: 8000
            })
        ]);

        if (currentResult.status === 'rejected') {
            throw currentResult.reason;
        }

        const data = currentResult.value.data;
        const resolvedLat = data.coord?.lat;
        const resolvedLon = data.coord?.lon;
        const timezone = data.timezone || 0;

        // Fetch AQI and supplementary UV / dew point / gusts in parallel using exact coordinates
        let airQuality = null;
        let extras = {
            uvIndex: null,
            uvIndexMax: null,
            dewPoint: null,
            windGusts: data.wind?.gust ?? null
        };

        if (resolvedLat !== undefined && resolvedLon !== undefined) {
            const [aqiResult, openMeteoResult] = await Promise.allSettled([
                axios.get('https://api.openweathermap.org/data/2.5/air_pollution', {
                    params: { lat: resolvedLat, lon: resolvedLon, appid: apiKey },
                    timeout: 6000
                }),
                axios.get('https://api.open-meteo.com/v1/forecast', {
                    params: {
                        latitude: resolvedLat,
                        longitude: resolvedLon,
                        current: 'uv_index,dew_point_2m,wind_gusts_10m',
                        daily: 'uv_index_max',
                        wind_speed_unit: 'ms',
                        timezone: 'auto'
                    },
                    timeout: 6000
                })
            ]);

            if (aqiResult.status === 'fulfilled' && aqiResult.value.data?.list?.[0]) {
                const entry = aqiResult.value.data.list[0];
                airQuality = {
                    aqi: entry.main?.aqi ?? null,
                    pm2_5: entry.components?.pm2_5 ?? null,
                    pm10: entry.components?.pm10 ?? null,
                    no2: entry.components?.no2 ?? null,
                    o3: entry.components?.o3 ?? null
                };
            }

            if (openMeteoResult.status === 'fulfilled' && openMeteoResult.value.data) {
                const om = openMeteoResult.value.data;
                extras.uvIndex = om.current?.uv_index ?? null;
                extras.dewPoint = om.current?.dew_point_2m ?? null;
                extras.windGusts = extras.windGusts ?? om.current?.wind_gusts_10m ?? null;
                extras.uvIndexMax = om.daily?.uv_index_max?.[0] ?? null;
            }
        }

        const forecastList =
            forecastResult.status === 'fulfilled' ? forecastResult.value.data.list || [] : [];

        const hourly = forecastList.slice(0, 8).map((item) => ({
            dt: item.dt,
            temp: item.main.temp,
            icon: item.weather[0].icon,
            description: item.weather[0].description,
            main: item.weather[0].main,
            pop: Math.round((item.pop || 0) * 100)
        }));

        const daily = buildDailyForecast(forecastList, timezone);
        const todayMin = daily[0] ? Math.min(data.main.temp_min, daily[0].min) : data.main.temp_min;
        const todayMax = daily[0] ? Math.max(data.main.temp_max, daily[0].max) : data.main.temp_max;

        res.json({
            city: data.name,
            country: data.sys?.country || '',
            coord: data.coord,
            timezone,
            updatedAt: data.dt || Math.floor(Date.now() / 1000),
            temp: data.main.temp,
            feels_like: data.main.feels_like,
            temp_min: todayMin,
            temp_max: todayMax,
            humidity: data.main.humidity,
            pressure: data.main.pressure,
            wind_speed: data.wind?.speed ?? 0,
            wind_deg: data.wind?.deg ?? 0,
            wind_gusts: extras.windGusts,
            dew_point: extras.dewPoint,
            uv_index: extras.uvIndex,
            uv_index_max: extras.uvIndexMax,
            air_quality: airQuality,
            visibility: data.visibility ?? 0,
            clouds: data.clouds?.all ?? 0,
            sunrise: data.sys?.sunrise ?? null,
            sunset: data.sys?.sunset ?? null,
            main: data.weather[0]?.main || 'Clear',
            description: data.weather[0]?.description || '',
            icon: data.weather[0]?.icon || '01d',
            hourly,
            daily
        });
    } catch (error) {
        const status = error.response?.status || 500;
        const message = error.response?.data?.message || 'Unable to fetch weather data.';
        console.error('Weather API error:', status, message);
        res.status(status).json({ error: message });
    }
};

/**
 * Search matching global cities using OpenWeatherMap Geocoding with local fallback.
 */
exports.searchCities = async (req, res) => {
    const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (!query) {
        return res.json([]);
    }

    const apiKey = process.env.WEATHER_API_KEY;
    if (apiKey) {
        try {
            const response = await axios.get('https://api.openweathermap.org/geo/1.0/direct', {
                params: { q: query, limit: 6, appid: apiKey },
                timeout: 5000
            });

            const seen = new Set();
            const results = [];
            for (const item of response.data || []) {
                const label = formatCityLabel(item);
                const key = label.toLowerCase();
                if (!seen.has(key)) {
                    seen.add(key);
                    results.push({
                        name: item.name,
                        state: item.state || '',
                        country: item.country || '',
                        lat: item.lat,
                        lon: item.lon,
                        label
                    });
                }
            }
            return res.json(results.slice(0, 5));
        } catch (error) {
            console.warn('Geocoding fallback triggered:', error.message);
        }
    }

    const lower = query.toLowerCase();
    const filtered = FALLBACK_CITIES.filter((c) =>
        c.name.toLowerCase().startsWith(lower)
    )
        .slice(0, 5)
        .map((c) => ({ ...c, state: c.state || '', label: formatCityLabel(c) }));

    res.json(filtered);
};

/**
 * Return latest RainViewer radar host and frame path for live precipitation map overlays.
 */
        exports.getRadarMeta = async (req, res) => {
            try {
                const response = await axios.get('https://api.rainviewer.com/public/weather-maps.json', {
                    timeout: 5000
                });
                const past = response.data?.radar?.past || [];
                const latest = past[past.length - 1];
                if (!latest || !response.data?.host) {
                    return res.status(502).json({ error: 'Radar metadata unavailable.' });
                }
                res.json({
                    host: response.data.host,
                    path: latest.path,
                    time: latest.time
                });
            } catch (error) {
                res.status(502).json({ error: 'Unable to load live radar metadata.' });
            }
        };

        /**
         * Proxy OpenWeatherMap map tiles server-side so the API key is never exposed to clients.
         */
        exports.getMapTile = async (req, res) => {
            const { layer, z, x, y } = req.params;
            const apiKey = process.env.WEATHER_API_KEY;

                if (!apiKey) {
                    return res.status(500).end();
                }
                if (!ALLOWED_TILE_LAYERS.has(layer)) {
                    return res.status(400).json({ error: 'Unsupported map layer.' });
                }
                if (!/^\d+$/.test(z) || !/^\d+$/.test(x) || !/^\d+$/.test(y)) {
                    return res.status(400).json({ error: 'Invalid tile coordinates.' });
                }

                try {
                    const tileUrl = `https://tile.openweathermap.org/map/${layer}/${z}/${x}/${y}.png`;
                    const response = await axios.get(tileUrl, {
                        params: { appid: apiKey },
                        responseType: 'arraybuffer',
                        timeout: 6000
                    });

                    res.set('Content-Type', 'image/png');
                    res.set('Cache-Control', 'public, max-age=600');
                    res.send(Buffer.from(response.data));
                } catch {
                    res.status(502).end();
                }
            };