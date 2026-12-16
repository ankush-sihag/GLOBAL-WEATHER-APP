const express = require('express');
const router = express.Router();


const cities = ["London", "New York", "Mumbai", "Tokyo", "Paris", "Berlin", "Sydney", "Delhi", "Dubai"];

router.get('/search-city', (req, res) => {
    const query = req.query.q.toLowerCase();
    if (!query) return res.json([]);
    
   
    const filteredCities = cities.filter(city => 
        city.toLowerCase().startsWith(query)
    ).slice(0, 5); 
    
    res.json(filteredCities);
});

module.exports = router;