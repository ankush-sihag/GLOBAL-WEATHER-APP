const searchBtn = document.getElementById('searchBtn');
const cityInput = document.getElementById('cityInput');


const cityName = document.getElementById('cityName');
const temp = document.getElementById('temp');
const desc = document.getElementById('desc');
const weatherIcon = document.getElementById('weatherIcon');
const weatherCard = document.getElementById('weatherCard');

searchBtn.addEventListener('click', async () => {
    const city = cityInput.value;

    if (!city) {
        alert("Please enter a city name!");
        return;
    }

    try {
        
        const response = await fetch(`/api/weather?city=${city}`);
        const data = await response.json();

        if (response.ok) {
            
            cityName.innerText = data.city;
            temp.innerText = `${Math.round(data.temp)}°C`;
            desc.innerText = data.description.toUpperCase();
            
            
            weatherIcon.src = `https://openweathermap.org/img/wn/${data.icon}@2x.png`;
            
            
            weatherCard.style.display = 'block';
        } else {
            alert(data.error || "City not found!");
        }

    } catch (error) {
        console.error("Error fetching weather:", error);
        alert("Something went wrong with the server.");
    }
});