const DEFAULT_CITIES = ['London', 'Tokyo', 'New York', 'Mumbai', 'Paris', 'Dubai', 'Sydney'];
const STORAGE_KEYS = {
    unit: 'gw_unit',
    recent: 'gw_recent_cities',
    favorites: 'gw_favorite_cities',
    lastQuery: 'gw_last_query'
};

const AQI_LEVELS = {
    1: { label: 'Good', advice: 'Clean air, ideal for outdoor activity.' },
    2: { label: 'Fair', advice: 'Acceptable air quality for most people.' },
    3: { label: 'Moderate', advice: 'Sensitive groups should limit long exertion.' },
    4: { label: 'Poor', advice: 'Reduce prolonged outdoor exertion.' },
    5: { label: 'Very Poor', advice: 'Avoid outdoor activity; wear a mask if needed.' }
};

const state = {
    unit: localStorage.getItem(STORAGE_KEYS.unit) || 'metric',
    weatherData: null,
    chartMode: 'temp',
    mapLayer: 'radar',
    radarMeta: null,
    map: null,
    mapMarker: null,
    overlayLayer: null,
    suggestions: [],
    activeSuggestionIndex: -1,
    clockTimer: null
};

const el = {
    cityInput: document.getElementById('cityInput'),
    clearBtn: document.getElementById('clearBtn'),
    searchBtn: document.getElementById('searchBtn'),
    locateBtn: document.getElementById('locateBtn'),
    refreshBtn: document.getElementById('refreshBtn'),
    favBtn: document.getElementById('favBtn'),
    suggestionList: document.getElementById('suggestionList'),
    searchContainer: document.getElementById('searchContainer'),
    quickChips: document.getElementById('quickChips'),
    lastUpdated: document.getElementById('lastUpdated'),
    statusBanner: document.getElementById('statusBanner'),
    statusMessage: document.getElementById('statusMessage'),
    dismissBanner: document.getElementById('dismissBanner'),
    loadingSkeleton: document.getElementById('loadingSkeleton'),
    weatherDashboard: document.getElementById('weatherDashboard'),
    weatherFx: document.getElementById('weatherFx'),
    cityName: document.getElementById('cityName'),
    countryBadge: document.getElementById('countryBadge'),
    localTime: document.getElementById('localTime'),
    coordTag: document.getElementById('coordTag'),
    heroSummary: document.getElementById('heroSummary'),
    weatherIcon: document.getElementById('weatherIcon'),
    temp: document.getElementById('temp'),
    desc: document.getElementById('desc'),
    feelsLike: document.getElementById('feelsLike'),
    highLow: document.getElementById('highLow'),
    dewPointHero: document.getElementById('dewPointHero'),
    gustsHero: document.getElementById('gustsHero'),
    hourlyChartWrap: document.getElementById('hourlyChartWrap'),
    hourlyList: document.getElementById('hourlyList'),
    dailyList: document.getElementById('dailyList'),
    radarStatus: document.getElementById('radarStatus'),
    weatherMap: document.getElementById('weatherMap'),
    aqiBadge: document.getElementById('aqiBadge'),
    aqiValue: document.getElementById('aqiValue'),
    aqiAdvice: document.getElementById('aqiAdvice'),
    aqiMarker: document.getElementById('aqiMarker'),
    pm25Value: document.getElementById('pm25Value'),
    pm10Value: document.getElementById('pm10Value'),
    o3Value: document.getElementById('o3Value'),
    no2Value: document.getElementById('no2Value'),
    uvBadge: document.getElementById('uvBadge'),
    uvValue: document.getElementById('uvValue'),
    uvPeak: document.getElementById('uvPeak'),
    uvMarker: document.getElementById('uvMarker'),
    uvAdvice: document.getElementById('uvAdvice'),
    windSpeed: document.getElementById('windSpeed'),
    windCardinal: document.getElementById('windCardinal'),
    windNeedle: document.getElementById('windNeedle'),
    windHint: document.getElementById('windHint'),
    windScaleLabel: document.getElementById('windScaleLabel'),
    humidityValue: document.getElementById('humidityValue'),
    humidityStatus: document.getElementById('humidityStatus'),
    humidityBar: document.getElementById('humidityBar'),
    humidityHint: document.getElementById('humidityHint'),
    daylightDuration: document.getElementById('daylightDuration'),
    sunArcProgress: document.getElementById('sunArcProgress'),
    sunDot: document.getElementById('sunDot'),
    sunriseTime: document.getElementById('sunriseTime'),
    sunsetTime: document.getElementById('sunsetTime'),
    pressureValue: document.getElementById('pressureValue'),
    pressureStatus: document.getElementById('pressureStatus'),
    visibilityValue: document.getElementById('visibilityValue'),
    cloudHint: document.getElementById('cloudHint'),
    unitButtons: document.querySelectorAll('.unit-btn'),
    chartTabs: document.querySelectorAll('.chart-tab'),
    layerButtons: document.querySelectorAll('.layer-btn')
};

function formatTempValue(celsius) {
    return state.unit === 'imperial' ? (celsius * 9) / 5 + 32 : celsius;
}

function formatTemp(celsius) {
    if (celsius === null || celsius === undefined || Number.isNaN(celsius)) return '--';
    return `${Math.round(formatTempValue(celsius))}°`;
}

function formatWind(mps) {
    if (mps === null || mps === undefined || Number.isNaN(mps)) return '--';
    if (state.unit === 'imperial') {
        return `${Math.round(mps * 2.23694)} mph`;
    }
    return `${Math.round(mps * 3.6)} km/h`;
}

function formatVisibility(meters) {
    if (state.unit === 'imperial') {
        return `${(meters / 1609.34).toFixed(1)} mi`;
    }
    return `${(meters / 1000).toFixed(1)} km`;
}

function degToCompass(deg) {
    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    return dirs[Math.round(((deg % 360) / 45)) % 8];
}

function formatCityClock(unixSeconds, timezoneOffset, includeDate = true) {
    const date = new Date((unixSeconds + timezoneOffset) * 1000);
    const timeStr = date.toLocaleTimeString('en-US', {
        timeZone: 'UTC',
        hour: '2-digit',
        minute: '2-digit'
    });
    if (!includeDate) return timeStr;
    const dateStr = date.toLocaleDateString('en-US', {
        timeZone: 'UTC',
        weekday: 'long',
        month: 'short',
        day: 'numeric'
    });
    return `${dateStr} • ${timeStr}`;
}

function getFavorites() {
    try {
        return JSON.parse(localStorage.getItem(STORAGE_KEYS.favorites) || '[]');
    } catch {
        return [];
    }
}

function isFavorite(cityName) {
    if (!cityName) return false;
    return getFavorites().some((c) => c.toLowerCase() === cityName.toLowerCase());
}

function toggleFavorite() {
    const city = state.weatherData?.city;
    if (!city) return;
    const favs = getFavorites();
    const exists = favs.some((c) => c.toLowerCase() === city.toLowerCase());
    const updated = exists
        ? favs.filter((c) => c.toLowerCase() !== city.toLowerCase())
        : [city, ...favs].slice(0, 6);
    localStorage.setItem(STORAGE_KEYS.favorites, JSON.stringify(updated));
    updateFavoriteButton();
    renderQuickChips();
}

function updateFavoriteButton() {
    const fav = isFavorite(state.weatherData?.city);
    el.favBtn.classList.toggle('active', fav);
    el.favBtn.setAttribute('aria-pressed', String(fav));
}

function showStatus(message) {
    el.statusMessage.textContent = message;
    el.statusBanner.classList.remove('hidden');
}

function hideStatus() {
    el.statusBanner.classList.add('hidden');
}

function setLoading(isLoading) {
    el.loadingSkeleton.classList.toggle('hidden', !isLoading);
    el.refreshBtn.classList.toggle('spinning', isLoading);
    if (isLoading && !state.weatherData) {
        el.weatherDashboard.classList.add('hidden');
    }
}

function resolveTheme(main, icon) {
    const cond = (main || '').toLowerCase();
    const isNight = (icon || '').endsWith('n');

    if (cond.includes('thunder')) return 'thunder';
    if (cond.includes('rain') || cond.includes('drizzle')) return 'rain';
    if (cond.includes('snow')) return 'snow';
    if (cond.includes('mist') || cond.includes('fog') || cond.includes('haze') || cond.includes('smoke')) {
        return 'mist';
    }
    if (cond.includes('cloud')) return isNight ? 'clear-night' : 'clouds';
    return isNight ? 'clear-night' : 'clear-day';
}

function renderWeatherEffects(theme) {
    el.weatherFx.innerHTML = '';

    if (theme === 'rain' || theme === 'thunder') {
        for (let i = 0; i < 36; i++) {
            const drop = document.createElement('span');
            drop.className = 'rain-drop';
            drop.style.left = `${Math.random() * 100}%`;
            drop.style.animationDuration = `${0.65 + Math.random() * 0.55}s`;
            drop.style.animationDelay = `${Math.random() * 1.5}s`;
            el.weatherFx.appendChild(drop);
        }
    } else if (theme === 'snow') {
        for (let i = 0; i < 32; i++) {
            const flake = document.createElement('span');
            flake.className = 'snow-flake';
            flake.style.left = `${Math.random() * 100}%`;
            flake.style.animationDuration = `${4 + Math.random() * 4}s`;
            flake.style.animationDelay = `${Math.random() * 4}s`;
            el.weatherFx.appendChild(flake);
        }
    } else if (theme === 'clear-night') {
        for (let i = 0; i < 45; i++) {
            const star = document.createElement('span');
            star.className = 'star';
            star.style.left = `${Math.random() * 100}%`;
            star.style.top = `${Math.random() * 65}%`;
            star.style.animationDuration = `${1.8 + Math.random() * 2.5}s`;
            star.style.animationDelay = `${Math.random() * 2}s`;
            el.weatherFx.appendChild(star);
        }
    }
}

function startCityClock(timezoneOffset) {
    if (state.clockTimer) clearInterval(state.clockTimer);
    const update = () => {
        const nowSeconds = Math.floor(Date.now() / 1000);
        el.localTime.textContent = formatCityClock(nowSeconds, timezoneOffset, true);
    };
    update();
    state.clockTimer = setInterval(update, 15000);
}

function renderHourlyChart(hourly, timezone) {
    el.hourlyChartWrap.innerHTML = '';
    if (!Array.isArray(hourly) || hourly.length === 0) return;

    const svgNS = 'http://www.w3.org/2000/svg';
    const width = 760;
    const height = 112;
    const padX = 46;
    const topY = 26;
    const bottomY = 92;

    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.setAttribute('class', 'hourly-chart-svg');
    svg.setAttribute('aria-hidden', 'true');

    const stepX = hourly.length > 1 ? (width - padX * 2) / (hourly.length - 1) : 0;

    if (state.chartMode === 'pop') {
        hourly.forEach((slot, i) => {
            const x = padX + i * stepX;
            const barH = Math.max(4, (slot.pop / 100) * (bottomY - topY));
            const rect = document.createElementNS(svgNS, 'rect');
            rect.setAttribute('x', (x - 14).toFixed(1));
            rect.setAttribute('y', (bottomY - barH).toFixed(1));
            rect.setAttribute('width', '28');
            rect.setAttribute('height', barH.toFixed(1));
            rect.setAttribute('rx', '6');
            rect.setAttribute('class', 'chart-bar-rain');
            svg.appendChild(rect);

            const txt = document.createElementNS(svgNS, 'text');
            txt.setAttribute('x', x.toFixed(1));
            txt.setAttribute('y', (bottomY - barH - 7).toFixed(1));
            txt.setAttribute('class', 'chart-val');
            txt.textContent = `${slot.pop}%`;
            svg.appendChild(txt);
        });
    } else {
        const vals = hourly.map((h) => formatTempValue(h.temp));
        const minV = Math.min(...vals);
        const maxV = Math.max(...vals);
        const span = Math.max(1, maxV - minV);

        const points = vals.map((v, i) => ({
            x: padX + i * stepX,
            y: bottomY - ((v - minV) / span) * (bottomY - topY),
            label: `${Math.round(v)}°`
        }));

        const defs = document.createElementNS(svgNS, 'defs');
        const grad = document.createElementNS(svgNS, 'linearGradient');
        grad.setAttribute('id', 'tempAreaGrad');
        grad.setAttribute('x1', '0');
        grad.setAttribute('y1', '0');
        grad.setAttribute('x2', '0');
        grad.setAttribute('y2', '1');
        const stop1 = document.createElementNS(svgNS, 'stop');
        stop1.setAttribute('offset', '0%');
        stop1.setAttribute('stop-color', 'rgba(251, 191, 36, 0.35)');
        const stop2 = document.createElementNS(svgNS, 'stop');
        stop2.setAttribute('offset', '100%');
        stop2.setAttribute('stop-color', 'rgba(251, 191, 36, 0.0)');
        grad.append(stop1, stop2);
        defs.appendChild(grad);
        svg.appendChild(defs);

        let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
        for (let i = 0; i < points.length - 1; i++) {
            const p0 = points[i];
            const p1 = points[i + 1];
            const midX = ((p0.x + p1.x) / 2).toFixed(1);
            d += ` C ${midX} ${p0.y.toFixed(1)}, ${midX} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
        }

        const area = document.createElementNS(svgNS, 'path');
        area.setAttribute(
            'd',
            `${d} L ${points[points.length - 1].x.toFixed(1)} ${height} L ${points[0].x.toFixed(1)} ${height} Z`
        );
        area.setAttribute('fill', 'url(#tempAreaGrad)');
        svg.appendChild(area);

        const line = document.createElementNS(svgNS, 'path');
        line.setAttribute('d', d);
        line.setAttribute('class', 'chart-line');
        svg.appendChild(line);

        points.forEach((pt) => {
            const circle = document.createElementNS(svgNS, 'circle');
            circle.setAttribute('cx', pt.x.toFixed(1));
            circle.setAttribute('cy', pt.y.toFixed(1));
            circle.setAttribute('r', '4.2');
            circle.setAttribute('class', 'chart-dot');
            svg.appendChild(circle);

            const txt = document.createElementNS(svgNS, 'text');
            txt.setAttribute('x', pt.x.toFixed(1));
            txt.setAttribute('y', (pt.y - 10).toFixed(1));
            txt.setAttribute('class', 'chart-val');
            txt.textContent = pt.label;
            svg.appendChild(txt);
        });
    }

    el.hourlyChartWrap.appendChild(svg);
}

function renderHourly(hourly, timezone) {
    renderHourlyChart(hourly, timezone);
    el.hourlyList.innerHTML = '';
    if (!Array.isArray(hourly) || hourly.length === 0) return;

    hourly.forEach((slot) => {
        const card = document.createElement('div');
        card.className = 'hourly-item';

        const time = document.createElement('span');
        time.className = 'hourly-time';
        time.textContent = formatCityClock(slot.dt, timezone, false);

        const img = document.createElement('img');
        img.src = `https://openweathermap.org/img/wn/${slot.icon}@2x.png`;
        img.alt = slot.description || 'Hourly weather';

        const temp = document.createElement('strong');
        temp.className = 'hourly-temp';
        temp.textContent = formatTemp(slot.temp);

        const pop = document.createElement('span');
        pop.className = 'hourly-pop';
        pop.textContent = slot.pop > 0 ? `${slot.pop}% rain` : '';

        card.append(time, img, temp, pop);
        el.hourlyList.appendChild(card);
    });
}

function renderDaily(daily, timezone) {
    el.dailyList.innerHTML = '';
    if (!Array.isArray(daily) || daily.length === 0) return;

    const weekMin = Math.min(...daily.map((d) => d.min));
    const weekMax = Math.max(...daily.map((d) => d.max));
    const span = Math.max(1, weekMax - weekMin);

    daily.forEach((day, index) => {
        const row = document.createElement('div');
        row.className = 'daily-row';

        const label = document.createElement('span');
        label.className = 'daily-day';
        if (index === 0) {
            label.textContent = 'Today';
        } else {
            const d = new Date((day.dt + timezone) * 1000);
            label.textContent = d.toLocaleDateString('en-US', {
                timeZone: 'UTC',
                weekday: 'short',
                month: 'short',
                day: 'numeric'
            });
        }

        const img = document.createElement('img');
        img.src = `https://openweathermap.org/img/wn/${day.icon}@2x.png`;
        img.alt = day.description || 'Daily weather';

        const desc = document.createElement('span');
        desc.className = 'daily-desc';
        desc.textContent = day.description;

        const pop = document.createElement('span');
        pop.className = 'daily-pop';
        pop.textContent = day.pop > 0 ? `${day.pop}%` : '';

        const range = document.createElement('div');
        range.className = 'daily-range';

        const minEl = document.createElement('span');
        minEl.className = 'daily-min';
        minEl.textContent = formatTemp(day.min);

        const track = document.createElement('div');
        track.className = 'range-track';

        const bar = document.createElement('div');
        bar.className = 'range-bar';
        const leftPct = ((day.min - weekMin) / span) * 100;
        const widthPct = Math.max(12, ((day.max - day.min) / span) * 100);
        bar.style.left = `${leftPct}%`;
        bar.style.width = `${Math.min(100 - leftPct, widthPct)}%`;
        track.appendChild(bar);

        const maxEl = document.createElement('span');
        maxEl.className = 'daily-max';
        maxEl.textContent = formatTemp(day.max);

        range.append(minEl, track, maxEl);
        row.append(label, img, desc, pop, range);
        el.dailyList.appendChild(row);
    });
}

function renderSunCycle(data) {
    if (!data.sunrise || !data.sunset) {
        el.sunriseTime.textContent = '--:--';
        el.sunsetTime.textContent = '--:--';
        el.daylightDuration.textContent = '--';
        return;
    }

    el.sunriseTime.textContent = formatCityClock(data.sunrise, data.timezone, false);
    el.sunsetTime.textContent = formatCityClock(data.sunset, data.timezone, false);

    const totalSec = Math.max(1, data.sunset - data.sunrise);
    const totalMins = Math.round(totalSec / 60);
    const hrs = Math.floor(totalMins / 60);
    const mins = totalMins % 60;
    el.daylightDuration.textContent = `${hrs}h ${mins}m`;

    const nowSec = Math.floor(Date.now() / 1000);
    const ratio = Math.min(1, Math.max(0, (nowSec - data.sunrise) / totalSec));

    const arcLen = 233;
    el.sunArcProgress.style.strokeDashoffset = `${arcLen * (1 - ratio)}`;

    const angle = Math.PI * (1 - ratio);
    const cx = 90 + 74 * Math.cos(angle);
    const cy = 74 - 74 * Math.sin(angle);
    el.sunDot.setAttribute('cx', cx.toFixed(1));
    el.sunDot.setAttribute('cy', cy.toFixed(1));
}

function renderAirQuality(aq) {
    if (!aq || !aq.aqi) {
        el.aqiValue.textContent = 'N/A';
        el.aqiBadge.textContent = '--';
        el.aqiAdvice.textContent = 'Air quality unavailable';
        el.pm25Value.textContent = '--';
        el.pm10Value.textContent = '--';
        el.o3Value.textContent = '--';
        el.no2Value.textContent = '--';
        return;
    }

    const info = AQI_LEVELS[aq.aqi] || AQI_LEVELS[1];
    el.aqiValue.textContent = `${aq.aqi} / 5`;
    el.aqiBadge.textContent = info.label;
    el.aqiAdvice.textContent = info.advice;
    el.aqiMarker.style.left = `${((aq.aqi - 1) / 4) * 100}%`;

    const fmt = (val) => (val !== null && val !== undefined ? `${val.toFixed(1)}` : '--');
    el.pm25Value.textContent = fmt(aq.pm2_5);
    el.pm10Value.textContent = fmt(aq.pm10);
    el.o3Value.textContent = fmt(aq.o3);
    el.no2Value.textContent = fmt(aq.no2);
}

function renderUvIndex(uv, uvMax) {
    if (uv === null || uv === undefined) {
        el.uvValue.textContent = 'N/A';
        el.uvBadge.textContent = '--';
        el.uvPeak.textContent = 'Peak UV today: --';
        el.uvAdvice.textContent = 'UV telemetry unavailable';
        return;
    }

    const rounded = Math.round(uv * 10) / 10;
    let level = 'Low';
    let advice = 'Minimal sun protection needed.';
    if (uv >= 11) {
        level = 'Extreme';
        advice = 'Avoid direct sun; SPF 50+ & shade essential.';
    } else if (uv >= 8) {
        level = 'Very High';
        advice = 'Extra protection required; limit midday sun.';
    } else if (uv >= 6) {
        level = 'High';
        advice = 'Wear sunscreen SPF 30+, hat & sunglasses.';
    } else if (uv >= 3) {
        level = 'Moderate';
        advice = 'Sun protection advised during midday hours.';
    }

    el.uvValue.textContent = `${rounded}`;
    el.uvBadge.textContent = level;
    el.uvPeak.textContent =
        uvMax !== null && uvMax !== undefined ? `Peak UV today: ${uvMax.toFixed(1)}` : 'Current solar UV';
    el.uvAdvice.textContent = advice;
    el.uvMarker.style.left = `${Math.min(100, (uv / 11) * 100)}%`;
}

function buildHeroSummary(data) {
    const cond = data.description
        ? data.description.charAt(0).toUpperCase() + data.description.slice(1)
        : data.main;
    return `${cond} across ${data.city}. Expect a high of ${formatTemp(data.temp_max)} and low of ${formatTemp(
        data.temp_min
    )}, with ${degToCompass(data.wind_deg)} winds at ${formatWind(data.wind_speed)} and ${data.humidity}% humidity.`;
}

async function applyMapLayer() {
    if (!state.map || typeof L === 'undefined') return;

    if (state.overlayLayer) {
        state.map.removeLayer(state.overlayLayer);
        state.overlayLayer = null;
    }

    if (state.mapLayer === 'radar') {
        try {
            if (!state.radarMeta) {
                const res = await fetch('/api/weather/radar-meta');
                if (res.ok) state.radarMeta = await res.json();
            }
            if (state.radarMeta?.host && state.radarMeta?.path) {
                state.overlayLayer = L.tileLayer(
                    `${state.radarMeta.host}${state.radarMeta.path}/256/{z}/{x}/{y}/2/1_1.png`,
                    { opacity: 0.72, maxZoom: 12, attribution: 'RainViewer' }
                ).addTo(state.map);
                const t = new Date(state.radarMeta.time * 1000).toLocaleTimeString('en-US', {
                    hour: '2-digit',
                    minute: '2-digit'
                });
                el.radarStatus.textContent = `Live Precipitation Radar • ${t}`;
                return;
            }
        } catch {
            // Fall through to OWM precipitation tile proxy
        }
        state.overlayLayer = L.tileLayer('/api/weather/tile/precipitation_new/{z}/{x}/{y}.png', {
            opacity: 0.72,
            maxZoom: 12
        }).addTo(state.map);
        el.radarStatus.textContent = 'Precipitation Overlay';
        return;
    }

    const layerLabels = {
        temp_new: 'Surface Temperature Layer',
        clouds_new: 'Global Cloud Cover Layer',
        wind_new: 'Surface Wind Speed Layer'
    };
    state.overlayLayer = L.tileLayer(`/api/weather/tile/${state.mapLayer}/{z}/{x}/{y}.png`, {
        opacity: 0.72,
        maxZoom: 12
    }).addTo(state.map);
    el.radarStatus.textContent = layerLabels[state.mapLayer] || 'Weather Overlay';
}

function renderMap(coord, cityName) {
    if (!coord || typeof L === 'undefined') return;
    const { lat, lon } = coord;

    if (!state.map) {
        state.map = L.map(el.weatherMap, {
            center: [lat, lon],
            zoom: 6,
            zoomControl: true,
            attributionControl: false
        });

        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
            maxZoom: 18,
            className: 'osm-dark-basemap'
        }).addTo(state.map);

        const icon = L.divIcon({
            className: 'map-pulse-pin',
            iconSize: [16, 16],
            iconAnchor: [8, 8]
        });
        state.mapMarker = L.marker([lat, lon], { icon }).addTo(state.map).bindTooltip(cityName);
        applyMapLayer();
    } else {
        state.map.setView([lat, lon], 6, { animate: true });
        if (state.mapMarker) {
            state.mapMarker.setLatLng([lat, lon]).setTooltipContent(cityName);
        }
    }

    setTimeout(() => state.map?.invalidateSize(), 150);
}

function renderWeather(data) {
    state.weatherData = data;
    const theme = resolveTheme(data.main, data.icon);
    document.body.setAttribute('data-theme', theme);
    renderWeatherEffects(theme);

    const updatedStr = new Date().toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit'
    });
    el.lastUpdated.textContent = `Global Telemetry • Updated ${updatedStr}`;

    el.cityName.textContent = data.city;
    el.countryBadge.textContent = data.country || 'GLOBAL';
    updateFavoriteButton();
    el.coordTag.textContent = data.coord
        ? `${data.coord.lat.toFixed(2)}°, ${data.coord.lon.toFixed(2)}°`
        : '';

    startCityClock(data.timezone || 0);
    el.heroSummary.textContent = buildHeroSummary(data);

    el.weatherIcon.src = `https://openweathermap.org/img/wn/${data.icon}@4x.png`;
    el.weatherIcon.alt = data.description || data.main;
    el.temp.textContent = formatTemp(data.temp);
    el.desc.textContent = data.description;

    el.feelsLike.textContent = formatTemp(data.feels_like);
    el.highLow.textContent = `${formatTemp(data.temp_max)} / ${formatTemp(data.temp_min)}`;
    el.dewPointHero.textContent = formatTemp(data.dew_point);
    el.gustsHero.textContent =
        data.wind_gusts !== null && data.wind_gusts !== undefined ? formatWind(data.wind_gusts) : '--';

    el.windSpeed.textContent = formatWind(data.wind_speed);
    el.windCardinal.textContent = degToCompass(data.wind_deg);
    el.windNeedle.style.transform = `rotate(${data.wind_deg}deg)`;
    el.windHint.textContent =
        data.wind_gusts !== null && data.wind_gusts !== undefined
            ? `Gusts up to ${formatWind(data.wind_gusts)}`
            : 'Surface breeze';
    el.windScaleLabel.textContent =
        data.wind_speed > 10 ? 'Brisk / windy conditions' : 'Calm to moderate breeze';

    el.humidityValue.textContent = `${data.humidity}%`;
    el.humidityBar.style.width = `${data.humidity}%`;
    el.humidityStatus.textContent =
        data.humidity < 35 ? 'Dry' : data.humidity > 70 ? 'Humid' : 'Comfortable';
    el.humidityHint.textContent =
        data.dew_point !== null && data.dew_point !== undefined
            ? `The dew point is ${formatTemp(data.dew_point)} right now`
            : 'Relative atmospheric moisture';

    el.pressureValue.textContent = `${data.pressure} hPa`;
    el.pressureStatus.textContent =
        data.pressure < 1005 ? 'Low' : data.pressure > 1022 ? 'High' : 'Steady';
    el.visibilityValue.textContent = formatVisibility(data.visibility);
    el.cloudHint.textContent = `Cloud cover: ${data.clouds}%`;

    renderAirQuality(data.air_quality);
    renderUvIndex(data.uv_index, data.uv_index_max);
    renderSunCycle(data);
    renderHourly(data.hourly, data.timezone || 0);
    renderDaily(data.daily, data.timezone || 0);

    el.weatherDashboard.classList.remove('hidden');
    renderMap(data.coord, data.city);
    renderQuickChips();
}

function saveRecentCity(cityName) {
    if (!cityName) return;
    let recent = [];
    try {
        recent = JSON.parse(localStorage.getItem(STORAGE_KEYS.recent) || '[]');
    } catch {
        recent = [];
    }
    const updated = [cityName, ...recent.filter((c) => c.toLowerCase() !== cityName.toLowerCase())].slice(0, 4);
    localStorage.setItem(STORAGE_KEYS.recent, JSON.stringify(updated));
    localStorage.setItem(STORAGE_KEYS.lastQuery, cityName);
    renderQuickChips();
}

function renderQuickChips() {
    const favorites = getFavorites();
    let recent = [];
    try {
        recent = JSON.parse(localStorage.getItem(STORAGE_KEYS.recent) || '[]');
    } catch {
        recent = [];
    }

    const combined = [...favorites];
    [...recent, ...DEFAULT_CITIES].forEach((city) => {
        if (!combined.some((c) => c.toLowerCase() === city.toLowerCase())) {
            combined.push(city);
        }
    });

    const activeCity = state.weatherData?.city?.toLowerCase();
    el.quickChips.innerHTML = '';
    combined.slice(0, 9).forEach((city) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        const fav = isFavorite(city);
        const active = activeCity && city.toLowerCase() === activeCity;
        btn.className = `city-chip${fav ? ' is-fav' : ''}${active ? ' is-active' : ''}`;
        btn.textContent = fav ? `★ ${city}` : city;
        btn.addEventListener('click', () => {
            el.cityInput.value = city;
            toggleClearButton();
            closeSuggestions();
            fetchWeather({ city });
        });
        el.quickChips.appendChild(btn);
    });
}

async function fetchWeather(params) {
    hideStatus();
    setLoading(true);

    const qs = new URLSearchParams();
    if (params.lat !== undefined && params.lon !== undefined) {
        qs.set('lat', params.lat);
        qs.set('lon', params.lon);
    } else if (params.city) {
        qs.set('city', params.city.trim());
    }

    try {
        const response = await fetch(`/api/weather?${qs.toString()}`);
        const data = await response.json();

        if (!response.ok) {
            showStatus(data.error || 'Could not find weather for that location.');
            if (state.weatherData) {
                el.weatherDashboard.classList.remove('hidden');
            }
            return;
        }

        if (params.displayCity) {
            data.city = params.displayCity;
        }
        if (params.displayCountry && !data.country) {
            data.country = params.displayCountry;
        }

        renderWeather(data);
        saveRecentCity(data.city);
    } catch (error) {
        console.error('Weather fetch failed:', error);
        showStatus('Unable to reach the weather server. Please try again.');
        if (state.weatherData) {
            el.weatherDashboard.classList.remove('hidden');
        }
    } finally {
        setLoading(false);
    }
}

function closeSuggestions() {
    el.suggestionList.classList.remove('open');
    state.activeSuggestionIndex = -1;
}

function renderSuggestions(items) {
    state.suggestions = items;
    state.activeSuggestionIndex = -1;
    el.suggestionList.innerHTML = '';

    if (!items || items.length === 0) {
        closeSuggestions();
        return;
    }

    items.forEach((item, idx) => {
        const li = document.createElement('li');
        li.setAttribute('role', 'option');

        const nameSpan = document.createElement('span');
        nameSpan.textContent = [item.name, item.state].filter(Boolean).join(', ');

        const countrySpan = document.createElement('span');
        countrySpan.className = 'suggestion-country';
        countrySpan.textContent = item.country || '';

        li.append(nameSpan, countrySpan);
        li.addEventListener('click', () => selectSuggestion(idx));
        el.suggestionList.appendChild(li);
    });

    el.suggestionList.classList.add('open');
}

function selectSuggestion(idx) {
    const item = state.suggestions[idx];
    if (!item) return;

    el.cityInput.value = item.label || item.name;
    toggleClearButton();
    closeSuggestions();
    fetchWeather({
        lat: item.lat,
        lon: item.lon,
        displayCity: item.name,
        displayCountry: item.country
    });
}

function toggleClearButton() {
    el.clearBtn.classList.toggle('hidden', el.cityInput.value.trim().length === 0);
}

let searchDebounce = null;
el.cityInput.addEventListener('input', () => {
    toggleClearButton();
    const q = el.cityInput.value.trim();

    clearTimeout(searchDebounce);
    if (q.length < 2) {
        closeSuggestions();
        return;
    }

    searchDebounce = setTimeout(async () => {
        try {
            const res = await fetch(`/api/weather/search-city?q=${encodeURIComponent(q)}`);
            if (!res.ok) return;
            const list = await res.json();
            renderSuggestions(list);
        } catch {
            closeSuggestions();
        }
    }, 240);
});

el.cityInput.addEventListener('keydown', (e) => {
    const items = el.suggestionList.querySelectorAll('li');
    if (e.key === 'ArrowDown' && items.length > 0) {
        e.preventDefault();
        state.activeSuggestionIndex = (state.activeSuggestionIndex + 1) % items.length;
        items.forEach((li, i) => li.classList.toggle('active', i === state.activeSuggestionIndex));
    } else if (e.key === 'ArrowUp' && items.length > 0) {
        e.preventDefault();
        state.activeSuggestionIndex = (state.activeSuggestionIndex - 1 + items.length) % items.length;
        items.forEach((li, i) => li.classList.toggle('active', i === state.activeSuggestionIndex));
    } else if (e.key === 'Enter') {
        e.preventDefault();
        if (state.activeSuggestionIndex >= 0) {
            selectSuggestion(state.activeSuggestionIndex);
        } else {
            triggerSearch();
        }
    } else if (e.key === 'Escape') {
        closeSuggestions();
    }
});

function triggerSearch() {
    const city = el.cityInput.value.trim();
    if (!city) {
        showStatus('Please enter a city name to search.');
        return;
    }
    closeSuggestions();
    fetchWeather({ city });
}

el.searchBtn.addEventListener('click', triggerSearch);
el.favBtn.addEventListener('click', toggleFavorite);

el.refreshBtn.addEventListener('click', () => {
    if (state.weatherData?.coord) {
        fetchWeather({
            lat: state.weatherData.coord.lat,
            lon: state.weatherData.coord.lon,
            displayCity: state.weatherData.city,
            displayCountry: state.weatherData.country
        });
    } else {
        triggerSearch();
    }
});

el.clearBtn.addEventListener('click', () => {
    el.cityInput.value = '';
    toggleClearButton();
    closeSuggestions();
    el.cityInput.focus();
});

el.dismissBanner.addEventListener('click', hideStatus);

document.addEventListener('click', (e) => {
    if (!el.searchContainer.contains(e.target)) {
        closeSuggestions();
    }
});

el.locateBtn.addEventListener('click', () => {
    if (!navigator.geolocation) {
        showStatus('Geolocation is not supported by your browser.');
        return;
    }

    el.locateBtn.disabled = true;
    navigator.geolocation.getCurrentPosition(
        (pos) => {
            el.locateBtn.disabled = false;
            fetchWeather({ lat: pos.coords.latitude, lon: pos.coords.longitude });
        },
        () => {
            el.locateBtn.disabled = false;
            showStatus('Location permission denied. Search for a city instead.');
        },
        { timeout: 8000 }
    );
});

el.unitButtons.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.unit === state.unit);
    btn.setAttribute('aria-pressed', String(btn.dataset.unit === state.unit));

    btn.addEventListener('click', () => {
        const nextUnit = btn.dataset.unit;
        if (nextUnit === state.unit) return;
        state.unit = nextUnit;
        localStorage.setItem(STORAGE_KEYS.unit, nextUnit);

        el.unitButtons.forEach((b) => {
            const active = b.dataset.unit === nextUnit;
            b.classList.toggle('active', active);
            b.setAttribute('aria-pressed', String(active));
        });

        if (state.weatherData) {
            renderWeather(state.weatherData);
        }
    });
});

el.chartTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
        const mode = tab.dataset.chart;
        if (mode === state.chartMode) return;
        state.chartMode = mode;
        el.chartTabs.forEach((t) => {
            const active = t.dataset.chart === mode;
            t.classList.toggle('active', active);
            t.setAttribute('aria-selected', String(active));
        });
        if (state.weatherData) {
            renderHourly(state.weatherData.hourly, state.weatherData.timezone || 0);
        }
    });
});

el.layerButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
        const layer = btn.dataset.layer;
        if (layer === state.mapLayer) return;
        state.mapLayer = layer;
        el.layerButtons.forEach((b) => b.classList.toggle('active', b.dataset.layer === layer));
        applyMapLayer();
    });
});

// Initialize app
renderQuickChips();
const initialCity = localStorage.getItem(STORAGE_KEYS.lastQuery) || 'London';
el.cityInput.value = initialCity;
toggleClearButton();
fetchWeather({ city: initialCity });
