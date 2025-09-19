const { MongoClient } = require('mongodb');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

// MongoDB connection
let cachedClient = null;
let cachedDb = null;

async function connectToDatabase() {
    if (cachedClient && cachedDb) {
        return { client: cachedClient, db: cachedDb };
    }

    const client = new MongoClient(process.env.MONGODB_URI);
    await client.connect();
    const db = client.db('musicdb');

    cachedClient = client;
    cachedDb = db;

    return { client, db };
}

// Helper functions
async function hashPassword(password) {
    const salt = await bcrypt.genSalt(10);
    return await bcrypt.hash(password, salt);
}

async function comparePassword(password, hashedPassword) {
    return await bcrypt.compare(password, hashedPassword);
}

function generateToken(userId, accountType) {
    return jwt.sign(
        { userId, accountType },
        process.env.JWT_SECRET || 'fallback-secret',
        { expiresIn: '24h' }
    );
}

function verifyToken(token) {
    try {
        return jwt.verify(token, process.env.JWT_SECRET || 'fallback-secret');
    } catch (error) {
        return null;
    }
}

exports.handler = async (event, context) => {
    const headers = {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
        'Content-Type': 'application/json'
    };

    if (event.httpMethod === 'OPTIONS') {
        return { statusCode: 200, headers, body: '' };
    }

    try {
        const { client, db } = await connectToDatabase();
        const { httpMethod, path, body, headers: requestHeaders } = event;
        
        console.log('Function called:', { httpMethod, path, body: body ? 'present' : 'empty' });
        
        const pathParts = path.split('/').filter(part => part);
        console.log('Path parts:', pathParts);
        
        const route = pathParts[1];
        const action = pathParts[2];

        let requestBody = {};
        if (body) {
            try {
                requestBody = JSON.parse(body);
            } catch (e) {
                return {
                    statusCode: 400,
                    headers,
                    body: JSON.stringify({ message: 'Invalid JSON in request body' })
                };
            }
        }

        // Authentication
        const authHeader = requestHeaders.authorization;
        let currentUser = null;
        
        if (authHeader && authHeader.startsWith('Bearer ')) {
            const token = authHeader.split(' ')[1];
            const decoded = verifyToken(token);
            if (decoded) {
                currentUser = decoded;
            }
        }

        // Route handlers
        if (route === 'auth' && action === 'login') {
            console.log('Login attempt:', requestBody);
            
            const { username, password, accountType } = requestBody;
            
            if (!username || !password || !accountType) {
                return {
                    statusCode: 400,
                    headers,
                    body: JSON.stringify({ message: 'Username, password, and account type are required' })
                };
            }

            const user = await db.collection('users').findOne({ username });
            console.log('User found:', user ? 'Yes' : 'No');
            
            if (!user) {
                return {
                    statusCode: 401,
                    headers,
                    body: JSON.stringify({ message: 'Invalid credentials' })
                };
            }

            const isPasswordValid = await comparePassword(password, user.password);
            console.log('Password match:', isPasswordValid);
            
            if (!isPasswordValid) {
                return {
                    statusCode: 401,
                    headers,
                    body: JSON.stringify({ message: 'Invalid credentials' })
                };
            }

            if (user.accountType !== accountType) {
                return {
                    statusCode: 401,
                    headers,
                    body: JSON.stringify({ 
                        message: `Invalid account type. This user is a ${user.accountType}. Please select the correct account type.` 
                    })
                };
            }

            const token = generateToken(user._id.toString(), user.accountType);
            console.log('Login successful for:', username);
            
            return {
                statusCode: 200,
                headers,
                body: JSON.stringify({
                    token,
                    user: {
                        id: user._id,
                        username: user.username,
                        firstname: user.firstname,
                        lastname: user.lastname,
                        accountType: user.accountType
                    }
                })
            };
        }

        // Default response for other routes
        return {
            statusCode: 404,
            headers,
            body: JSON.stringify({ message: 'Route not found', path, route, action })
        };

    } catch (error) {
        console.error('API Error:', error);
        return {
            statusCode: 500,
            headers,
            body: JSON.stringify({ 
                message: 'Internal server error',
                error: error.message 
            })
        };
    }
};
