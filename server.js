const express = require('express');
const app = express();
const weatherRoutes = require('./routes/weather_steps');

app.use(express.json());
app.use(express.static('public'));

app.get("/", (req, res) => {
    res.sendFile(__dirname + "/public/index.html")
});

app.use('/api/weather', weatherRoutes);

const PORT = 3000;
app.listen(PORT, () => {
    console.log(`Weather App is live on http://localhost:${PORT}`)

}); 