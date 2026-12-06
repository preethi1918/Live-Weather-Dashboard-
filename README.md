# 🌤️ SkyCast – Live Weather Dashboard

A modern, responsive weather forecasting website that provides real-time weather information and a 5-day weather forecast for cities worldwide using the OpenWeather API.

## 📌 Project Overview

SkyCast is a live weather dashboard developed using HTML, CSS, and JavaScript. It allows users to search for any city and view current weather conditions, temperature, humidity, wind speed, and upcoming weather forecasts.

The application uses JavaScript Fetch API with Async/Await to retrieve real-time weather data and dynamically display it on the webpage.

## 🎯 Objectives

- Understand asynchronous JavaScript programming.
- Implement Fetch API and Async/Await.
- Retrieve real-time data from external APIs.
- Perform dynamic DOM manipulation.
- Implement input validation and error handling.
- Develop a responsive and user-friendly website.

## ✨ Features

### 1. Live Weather Information
- Current temperature.
- Weather conditions and icons.
- Feels-like temperature.
- Humidity.
- Wind speed.
- Atmospheric pressure.
- Visibility.
- Sunrise and sunset.

### 2. Five-Day Weather Forecast
- Five-day weather predictions.
- Daily minimum and maximum temperatures.
- Weather descriptions and icons.
- Daily forecast cards.

### 3. City Search
- Search weather by city name.
- Enter key search support.
- Empty input validation.
- Invalid city error messages.

### 4. Additional Features
- Celsius and Fahrenheit conversion.
- Recent search history.
- Current location weather.
- Weather refresh functionality.
- Loading indicators.
- Responsive design.

### 5. Error Handling
- Invalid city names.
- Empty search fields.
- Network connection failures.
- API errors.
- Loading and error states.

## 🛠️ Technologies Used

| Technology | Purpose |
|---|---|
| HTML5 | Website structure |
| CSS3 | Styling and responsive design |
| JavaScript ES6+ | Application functionality |
| Fetch API | Retrieving weather data |
| Async/Await | Asynchronous operations |
| OpenWeather API | Real-time weather information |
| Local Storage | Recent search history |

## 📂 Project Structure

```text
SkyCast/
│
├── index.html
│
├── css/
│   └── style.css
│
├── js/
│   ├── config.js
│   ├── weather.js
│   ├── forecast.js
│   └── app.js
│
├── assets/
│   └── images/
│
├── .env.example
├── .gitignore
└── README.md
```

## ⚙️ Installation and Setup

### Step 1: Clone the Repository

```bash
git clone YOUR_GITHUB_REPOSITORY_URL
```

### Step 2: Open the Project

```bash
cd SkyCast
```

### Step 3: Configure API Key

1. Create an account at https://openweathermap.org/
2. Generate your API key.
3. Configure the API key according to the project's API configuration.

**Security:** Do not upload API keys to GitHub. Browser-based API keys are publicly visible, so use a backend proxy for production deployment.

### Step 4: Run the Application

Open `index.html` using VS Code Live Server.

Alternatively, use a local development server.

## 🌐 API Integration

SkyCast uses the OpenWeather API.

**Current Weather API**

```text
https://api.openweathermap.org/data/2.5/weather
```

**Five-Day Forecast API**

```text
https://api.openweathermap.org/data/2.5/forecast
```

**Weather Icons**

```text
https://openweathermap.org/img/wn/
```

## 💡 JavaScript Concepts Implemented

- Fetch API
- Async and Await
- Promises
- Try and Catch
- JSON Parsing
- DOM Manipulation
- Event Listeners
- Array Methods
- Local Storage
- API Response Handling

## 🧪 Testing

The application should be tested with:

- Valid city names.
- Invalid city names.
- Empty search input.
- Different cities and countries.
- Internet connection failures.
- API response errors.
- Five-day forecast rendering.
- Mobile and desktop screen sizes.

## 🚀 Future Enhancements

- Hourly weather forecast.
- Weather alerts and notifications.
- Interactive weather maps.
- Air quality index.
- Weather-based travel suggestions.
- Improved weather analytics.

## 🎓 Learning Outcomes

This project provides practical experience in asynchronous JavaScript, API integration, real-time data retrieval, dynamic frontend rendering, and error handling.

## 👩‍💻 Developed By

**Preethi R**

Artificial Intelligence and Data Science

## 📄 License

This project is developed for educational and learning purposes.
