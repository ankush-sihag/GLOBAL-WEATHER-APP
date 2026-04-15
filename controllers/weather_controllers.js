const axios = require('axios');

require('dotenv').config();

exports.getWeather = async (req, res) => {
    const city = req.query.city;
    const apiKey = process.env.WEATHER_API_KEY;

    if(!city) {
        return res.status(400).json({ error: "Please provide a city name"});
    }
    try {
        const response = await axios.get(
            `https://api.openweathermap.org/data/2.5/weather?q=${city}&units=metric&appid=${apiKey}`
        );

        const data = response.data;
        res.json({
            city: data.name,
            temp: data.main.temp,
            description: data.weather[0].description,
            icon: data.weather[0].icon
        });
    } catch (error) {
        console.log(error.response?.data || error.message);
        res.status(500).json({error: error.response?.data?.message || "API error"})
    }
};