require('dotenv').config();
const path = require('path');
const express = require('express');
const weatherRoutes = require('./routes/weather_steps');

const app = express();

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.use('/api/weather', weatherRoutes);

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`Weather App is live on http://localhost:${PORT}`);
});
