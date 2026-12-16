const express = require('express');
const router = express.Router();
const {
    getWeather,
    searchCities,
    getMapTile,
    getRadarMeta
} = require('../controllers/weather_controllers');

router.get('/', getWeather);
router.get('/search-city', searchCities);
router.get('/radar-meta', getRadarMeta);
router.get('/tile/:layer/:z/:x/:y.png', getMapTile);

module.exports = router;
