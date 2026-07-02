require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const authRoutes = require('./routes/auth');

const app = express();

// Middleware
app.use(cors({
    origin: '*', // Allow all origins for the pet project, can be restricted later
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization']
}));
app.use(express.json());

// Routes
app.use('/api/auth', authRoutes);

// Health Check API
app.get('/', (req, res) => {
    res.json({ message: 'Weather Web App API is running' });
});

// Database connection
const PORT = process.env.PORT || 5000;
const MONGO_URI = process.env.MONGO_URI;

if (!MONGO_URI) {
    console.error('WARNING: MONGO_URI is not defined in .env file.');
}

mongoose.connect(MONGO_URI || 'mongodb://localhost:27017/weather_web')
    .then(() => {
        console.log('Successfully connected to MongoDB.');
        app.listen(PORT, () => {
            console.log(`Server is running on port ${PORT}`);
        });
    })
    .catch((err) => {
        console.error('Database connection error:', err);
        console.log('Retrying connection in 5 seconds...');
        setTimeout(() => {
            mongoose.connect(MONGO_URI || 'mongodb://localhost:27017/weather_web');
        }, 5000);
    });
