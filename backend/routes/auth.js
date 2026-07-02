const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { encrypt, decrypt } = require('../utils/cryptoUtils');
const { protect } = require('../middleware/authMiddleware');

// Sign JWT Token
const generateToken = (id) => {
    return jwt.sign({ id }, process.env.JWT_SECRET || 'fallback_secret', {
        expiresIn: '30d'
    });
};

// @route   POST /api/auth/register
// @desc    Register user
// @access  Public
router.post('/register', async (req, res) => {
    const { username, password, location } = req.body;
    
    try {
        if (!username || !password) {
            return res.status(400).json({ message: 'Username and password are required' });
        }
        
        // Check if user exists
        const userExists = await User.findOne({ username });
        if (userExists) {
            return res.status(400).json({ message: 'User already exists' });
        }
        
        // Hash password
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);
        
        // Encrypt location if provided
        let encryptedLocation = null;
        if (location && typeof location === 'object' && location.lat !== undefined && location.lon !== undefined) {
            encryptedLocation = encrypt(location);
        }
        
        // Create user
        const user = await User.create({
            username,
            password: hashedPassword,
            location: encryptedLocation
        });
        
        if (user) {
            res.status(201).json({
                _id: user._id,
                username: user.username,
                token: generateToken(user._id)
            });
        } else {
            res.status(400).json({ message: 'Invalid user data' });
        }
    } catch (error) {
        console.error('Registration error:', error);
        res.status(500).json({ message: 'Server error' });
    }
});

// @route   POST /api/auth/login
// @desc    Authenticate user & get token
// @access  Public
router.post('/login', async (req, res) => {
    const { username, password } = req.body;
    
    try {
        if (!username || !password) {
            return res.status(400).json({ message: 'Username and password are required' });
        }
        
        const user = await User.findOne({ username });
        
        if (user && (await bcrypt.compare(password, user.password))) {
            res.json({
                _id: user._id,
                username: user.username,
                token: generateToken(user._id)
            });
        } else {
            res.status(401).json({ message: 'Invalid username or password' });
        }
    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({ message: 'Server error' });
    }
});

// @route   GET /api/auth/me
// @desc    Get user profile (includes decrypted coordinates)
// @access  Private
router.get('/me', protect, async (req, res) => {
    try {
        const user = await User.findById(req.user._id);
        
        if (!user) {
            return res.status(404).json({ message: 'User not found' });
        }
        
        // Decrypt location
        let decryptedLocation = null;
        if (user.location) {
            decryptedLocation = decrypt(user.location);
        }
        
        res.json({
            _id: user._id,
            username: user.username,
            location: decryptedLocation
        });
    } catch (error) {
        console.error('Fetch profile error:', error);
        res.status(500).json({ message: 'Server error' });
    }
});

// @route   PUT /api/auth/location
// @desc    Update user saved location coordinates
// @access  Private
router.put('/location', protect, async (req, res) => {
    const { location } = req.body;
    
    try {
        if (!location || typeof location !== 'object' || location.lat === undefined || location.lon === undefined) {
            return res.status(400).json({ message: 'Invalid location data. Expected { lat, lon }' });
        }
        
        const user = await User.findById(req.user._id);
        if (!user) {
            return res.status(404).json({ message: 'User not found' });
        }
        
        // Encrypt the new location
        user.location = encrypt(location);
        await user.save();
        
        res.json({
            message: 'Location updated successfully',
            location: location
        });
    } catch (error) {
        console.error('Update location error:', error);
        res.status(500).json({ message: 'Server error' });
    }
});

module.exports = router;
