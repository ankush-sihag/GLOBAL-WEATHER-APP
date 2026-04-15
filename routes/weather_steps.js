const express = require('express');
const router = express.Router();
const weatherController = require('../controllers/weather_controllers');

router.get('/', weatherController.getWeather);

module.exports = router;