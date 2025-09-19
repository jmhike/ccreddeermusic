const express = require('express');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname)));

// Import the Netlify function logic
const { handler } = require('./netlify/functions/api.js');

// Convert Express request to Netlify function event format
function expressToNetlifyEvent(req) {
    return {
        httpMethod: req.method,
        path: req.path,
        body: req.body ? JSON.stringify(req.body) : null,
        headers: req.headers || {},
        queryStringParameters: req.query
    };
}

// Convert Netlify function response to Express response
function netlifyToExpressResponse(res, netlifyResponse) {
    res.status(netlifyResponse.statusCode);
    
    // Set headers
    if (netlifyResponse.headers) {
        Object.entries(netlifyResponse.headers).forEach(([key, value]) => {
            res.set(key, value);
        });
    }
    
    // Send body
    if (netlifyResponse.body) {
        try {
            const parsedBody = JSON.parse(netlifyResponse.body);
            res.json(parsedBody);
        } catch (e) {
            res.send(netlifyResponse.body);
        }
    } else {
        res.end();
    }
}

// Test endpoint
app.get('/api/test', (req, res) => {
    res.json({ message: 'API is working' });
});

// API routes - proxy to Netlify function
app.all('/api/*', async (req, res) => {
    console.log('API Request:', req.method, req.path);
    try {
        const event = expressToNetlifyEvent(req);
        console.log('Event:', event);
        const context = {}; // Empty context for local development
        
        const result = await handler(event, context);
        console.log('Result:', result);
        netlifyToExpressResponse(res, result);
    } catch (error) {
        console.error('API Error:', error);
        res.status(500).json({ 
            message: 'Internal server error',
            error: error.message 
        });
    }
});

// Serve the main application
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

// Handle all other GET routes by serving index.html (for SPA routing)
app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

// Start server
app.listen(PORT, () => {
    console.log(`Music Ministry App running on http://localhost:${PORT}`);
    console.log('Make sure to set up your environment variables:');
    console.log('- MONGODB_URI: Your MongoDB connection string');
    console.log('- JWT_SECRET: Your JWT secret key');
});

module.exports = app;
