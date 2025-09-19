const { MongoClient, ObjectId } = require('mongodb');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const MockDB = require('../../mock-db.js');

// MongoDB connection
let cachedClient = null;
let cachedDb = null;
let useMockDB = false;

async function connectToDatabase() {
    if (useMockDB) {
        return { client: null, db: new MockDB() };
    }

    if (cachedClient && cachedDb) {
        return { client: cachedClient, db: cachedDb };
    }

    try {
        const client = new MongoClient(process.env.MONGODB_URI, {
            useNewUrlParser: true,
            useUnifiedTopology: true,
        });
        await client.connect();
        const db = client.db('musicdb');

        cachedClient = client;
        cachedDb = db;

        console.log('Connected to MongoDB successfully');
        return { client, db };
    } catch (error) {
        console.log('MongoDB connection failed, using mock database:', error.message);
        useMockDB = true;
        return { client: null, db: new MockDB() };
    }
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

// Helper function to safely convert string ID to ObjectId
function toObjectId(id) {
    try {
        return new ObjectId(id);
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
        
        // Remove /api prefix if present
        const cleanPath = path.startsWith('/api/') ? path.substring(5) : path;
        const pathParts = cleanPath.split('/').filter(part => part);
        console.log('Path:', path, 'CleanPath:', cleanPath, 'PathParts:', pathParts);
        const route = pathParts[0];
        const action = pathParts[1];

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
        const authHeader = requestHeaders.authorization || requestHeaders.Authorization;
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
            const { username, password, accountType } = requestBody;
            
            if (!username || !password || !accountType) {
                return {
                    statusCode: 400,
                    headers,
                    body: JSON.stringify({ message: 'Username, password, and account type are required' })
                };
            }

            const user = await db.collection('users').findOne({ username });
            if (!user) {
                return {
                    statusCode: 401,
                    headers,
                    body: JSON.stringify({ message: 'Invalid credentials' })
                };
            }

            const isPasswordValid = await comparePassword(password, user.password);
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

        // Users routes
        if (route === 'users') {
            if (httpMethod === 'GET') {
                if (!currentUser || currentUser.accountType !== 'admin') {
                    return {
                        statusCode: 403,
                        headers,
                        body: JSON.stringify({ message: 'Access denied' })
                    };
                }

                const users = await db.collection('users').find({}).toArray();
                const sanitizedUsers = users.map(user => ({
                    _id: user._id,
                    firstname: user.firstname,
                    lastname: user.lastname,
                    contact: user.contact,
                    instruments: user.instruments,
                    accountType: user.accountType,
                    createdAt: user.createdAt
                }));

                return {
                    statusCode: 200,
                    headers,
                    body: JSON.stringify(sanitizedUsers)
                };
            }

            if (httpMethod === 'POST') {
                if (!currentUser || currentUser.accountType !== 'admin') {
                    return {
                        statusCode: 403,
                        headers,
                        body: JSON.stringify({ message: 'Access denied' })
                    };
                }

                const { firstname, lastname, contact, instruments, accountType, password } = requestBody;
                
                if (!firstname || !lastname || !accountType || !password) {
                    return {
                        statusCode: 400,
                        headers,
                        body: JSON.stringify({ message: 'All fields are required' })
                    };
                }

                const username = `${firstname.toLowerCase()}.${lastname.toLowerCase()}`;
                
                // Check for existing user with same name and account type
                const existingUser = await db.collection('users').findOne({ 
                    firstname: firstname, 
                    lastname: lastname, 
                    accountType: accountType 
                });
                
                if (existingUser) {
                    return {
                        statusCode: 409,
                        headers,
                        body: JSON.stringify({ 
                            message: `A user with the name "${firstname} ${lastname}" and account type "${accountType}" already exists. Please use a different name or account type.` 
                        })
                    };
                }
                
                const hashedPassword = await hashPassword(password);

                const user = {
                    firstname,
                    lastname,
                    contact: contact || '',
                    instruments: instruments || 'Not specified',
                    role: 'Not specified',
                    username,
                    password: hashedPassword,
                    accountType,
                    createdAt: new Date(),
                    updatedAt: new Date()
                };

                const result = await db.collection('users').insertOne(user);
                
                return {
                    statusCode: 201,
                    headers,
                    body: JSON.stringify({ 
                        message: 'User created successfully',
                        user: {
                            _id: result.insertedId,
                            ...user,
                            password: undefined
                        }
                    })
                };
            }

            if (httpMethod === 'PUT') {
                if (!currentUser || currentUser.accountType !== 'admin') {
                    return {
                        statusCode: 403,
                        headers,
                        body: JSON.stringify({ message: 'Access denied' })
                    };
                }

                const userId = pathParts[1];
                if (!userId) {
                    return {
                        statusCode: 400,
                        headers,
                        body: JSON.stringify({ message: 'User ID is required' })
                    };
                }

                const objectId = toObjectId(userId);
                if (!objectId) {
                    return {
                        statusCode: 400,
                        headers,
                        body: JSON.stringify({ message: 'Invalid user ID format' })
                    };
                }

                // Check if user exists and if it's the main admin
                const existingUser = await db.collection('users').findOne({ _id: objectId });
                if (!existingUser) {
                    return {
                        statusCode: 404,
                        headers,
                        body: JSON.stringify({ message: 'User not found' })
                    };
                }

                // Check if trying to edit the main admin user
                if (existingUser.username === 'admin' || (existingUser.accountType === 'admin' && existingUser.firstname === 'Admin' && existingUser.lastname === 'User')) {
                    return {
                        statusCode: 403,
                        headers,
                        body: JSON.stringify({ message: 'Main admin user cannot be edited' })
                    };
                }

                const { firstname, lastname, contact, instruments, accountType } = requestBody;
                
                const updateData = {
                    updatedAt: new Date()
                };

                if (firstname !== undefined) updateData.firstname = firstname;
                if (lastname !== undefined) updateData.lastname = lastname;
                if (contact !== undefined) updateData.contact = contact;
                if (instruments !== undefined) updateData.instruments = instruments;
                if (accountType !== undefined) updateData.accountType = accountType;

                const result = await db.collection('users').updateOne(
                    { _id: objectId },
                    { $set: updateData }
                );

                return {
                    statusCode: 200,
                    headers,
                    body: JSON.stringify({ message: 'User updated successfully' })
                };
            }

            if (httpMethod === 'DELETE') {
                if (!currentUser || currentUser.accountType !== 'admin') {
                    return {
                        statusCode: 403,
                        headers,
                        body: JSON.stringify({ message: 'Access denied' })
                    };
                }

                const userId = pathParts[1];
                if (!userId) {
                    return {
                        statusCode: 400,
                        headers,
                        body: JSON.stringify({ message: 'User ID is required' })
                    };
                }

                const objectId = toObjectId(userId);
                if (!objectId) {
                    return {
                        statusCode: 400,
                        headers,
                        body: JSON.stringify({ message: 'Invalid user ID format' })
                    };
                }

                // Check if user exists and if it's the main admin
                const existingUser = await db.collection('users').findOne({ _id: objectId });
                if (!existingUser) {
                    return {
                        statusCode: 404,
                        headers,
                        body: JSON.stringify({ message: 'User not found' })
                    };
                }

                // Check if trying to delete the main admin user
                if (existingUser.username === 'admin' || (existingUser.accountType === 'admin' && existingUser.firstname === 'Admin' && existingUser.lastname === 'User')) {
                    return {
                        statusCode: 403,
                        headers,
                        body: JSON.stringify({ message: 'Main admin user cannot be deleted' })
                    };
                }

                const result = await db.collection('users').deleteOne({ _id: objectId });

                if (result.deletedCount === 0) {
                    return {
                        statusCode: 404,
                        headers,
                        body: JSON.stringify({ message: 'User not found' })
                    };
                }

                return {
                    statusCode: 200,
                    headers,
                    body: JSON.stringify({ message: 'User deleted successfully' })
                };
            }
        }

        // User management routes
        if (route === 'users' && action === 'change-password' && pathParts[2]) {
            if (httpMethod === 'POST') {
                if (!currentUser || currentUser.accountType !== 'admin') {
                    return {
                        statusCode: 403,
                        headers,
                        body: JSON.stringify({ message: 'Access denied' })
                    };
                }

                const userId = pathParts[1];
                const { newPassword } = requestBody;
                
                if (!newPassword) {
                    return {
                        statusCode: 400,
                        headers,
                        body: JSON.stringify({ message: 'New password is required' })
                    };
                }

                const objectId = toObjectId(userId);
                if (!objectId) {
                    return {
                        statusCode: 400,
                        headers,
                        body: JSON.stringify({ message: 'Invalid user ID format' })
                    };
                }

                const hashedPassword = await hashPassword(newPassword);
                const result = await db.collection('users').updateOne(
                    { _id: objectId },
                    { $set: { password: hashedPassword, updatedAt: new Date() } }
                );

                if (result.matchedCount === 0) {
                    return {
                        statusCode: 404,
                        headers,
                        body: JSON.stringify({ message: 'User not found' })
                    };
                }

                return {
                    statusCode: 200,
                    headers,
                    body: JSON.stringify({ message: 'Password changed successfully' })
                };
            }
        }

        if (route === 'users' && action === 'change-account-type' && pathParts[2]) {
            if (httpMethod === 'POST') {
                if (!currentUser || currentUser.accountType !== 'admin') {
                    return {
                        statusCode: 403,
                        headers,
                        body: JSON.stringify({ message: 'Access denied' })
                    };
                }

                const userId = pathParts[1];
                const { accountType } = requestBody;
                
                if (!accountType) {
                    return {
                        statusCode: 400,
                        headers,
                        body: JSON.stringify({ message: 'Account type is required' })
                    };
                }

                const objectId = toObjectId(userId);
                if (!objectId) {
                    return {
                        statusCode: 400,
                        headers,
                        body: JSON.stringify({ message: 'Invalid user ID format' })
                    };
                }

                const result = await db.collection('users').updateOne(
                    { _id: objectId },
                    { $set: { accountType, updatedAt: new Date() } }
                );

                if (result.matchedCount === 0) {
                    return {
                        statusCode: 404,
                        headers,
                        body: JSON.stringify({ message: 'User not found' })
                    };
                }

                return {
                    statusCode: 200,
                    headers,
                    body: JSON.stringify({ message: 'Account type changed successfully' })
                };
            }
        }

        // Events routes
        if (route === 'events') {
            if (httpMethod === 'GET') {
                const events = await db.collection('events').find({}).toArray();
                return {
                    statusCode: 200,
                    headers,
                    body: JSON.stringify(events)
                };
            }

            if (httpMethod === 'POST') {
                if (!currentUser || currentUser.accountType !== 'admin') {
                    return {
                        statusCode: 403,
                        headers,
                        body: JSON.stringify({ message: 'Access denied' })
                    };
                }

                const { name, startDate, endDate, location, remarks } = requestBody;
                
                if (!name || !startDate) {
                    return {
                        statusCode: 400,
                        headers,
                        body: JSON.stringify({ message: 'Event name and start date are required' })
                    };
                }

                const event = {
                    name,
                    startDate,
                    endDate: endDate || startDate,
                    location: location || '',
                    remarks: remarks || '',
                    createdAt: new Date(),
                    updatedAt: new Date()
                };

                const result = await db.collection('events').insertOne(event);
                
                return {
                    statusCode: 201,
                    headers,
                    body: JSON.stringify({ 
                        message: 'Event created successfully',
                        event: { _id: result.insertedId, ...event }
                    })
                };
            }

            if (httpMethod === 'PUT') {
                if (!currentUser || currentUser.accountType !== 'admin') {
                    return {
                        statusCode: 403,
                        headers,
                        body: JSON.stringify({ message: 'Access denied' })
                    };
                }

                const eventId = pathParts[1];
                if (!eventId) {
                    return {
                        statusCode: 400,
                        headers,
                        body: JSON.stringify({ message: 'Event ID is required' })
                    };
                }

                const objectId = toObjectId(eventId);
                if (!objectId) {
                    return {
                        statusCode: 400,
                        headers,
                        body: JSON.stringify({ message: 'Invalid event ID format' })
                    };
                }

                const { name, startDate, endDate, location, remarks } = requestBody;
                
                const updateData = {
                    updatedAt: new Date()
                };

                if (name !== undefined) updateData.name = name;
                if (startDate !== undefined) updateData.startDate = startDate;
                if (endDate !== undefined) updateData.endDate = endDate;
                if (location !== undefined) updateData.location = location;
                if (remarks !== undefined) updateData.remarks = remarks;

                const result = await db.collection('events').updateOne(
                    { _id: objectId },
                    { $set: updateData }
                );

                if (result.matchedCount === 0) {
                    return {
                        statusCode: 404,
                        headers,
                        body: JSON.stringify({ message: 'Event not found' })
                    };
                }

                return {
                    statusCode: 200,
                    headers,
                    body: JSON.stringify({ message: 'Event updated successfully' })
                };
            }

            if (httpMethod === 'DELETE') {
                if (!currentUser || currentUser.accountType !== 'admin') {
                    return {
                        statusCode: 403,
                        headers,
                        body: JSON.stringify({ message: 'Access denied' })
                    };
                }

                const eventId = pathParts[1];
                if (!eventId) {
                    return {
                        statusCode: 400,
                        headers,
                        body: JSON.stringify({ message: 'Event ID is required' })
                    };
                }

                const objectId = toObjectId(eventId);
                if (!objectId) {
                    return {
                        statusCode: 400,
                        headers,
                        body: JSON.stringify({ message: 'Invalid event ID format' })
                    };
                }

                const result = await db.collection('events').deleteOne({ _id: objectId });

                if (result.deletedCount === 0) {
                    return {
                        statusCode: 404,
                        headers,
                        body: JSON.stringify({ message: 'Event not found' })
                    };
                }

                return {
                    statusCode: 200,
                    headers,
                    body: JSON.stringify({ message: 'Event deleted successfully' })
                };
            }
        }

        // Songs routes
        if (route === 'songs') {
            if (httpMethod === 'GET') {
                const songs = await db.collection('songs').find({}).toArray();
                return {
                    statusCode: 200,
                    headers,
                    body: JSON.stringify(songs)
                };
            }

            if (httpMethod === 'POST') {
                if (!currentUser || currentUser.accountType !== 'admin') {
                    return {
                        statusCode: 403,
                        headers,
                        body: JSON.stringify({ message: 'Access denied' })
                    };
                }

                const { title, artist, date, remarks } = requestBody;
                
                if (!title || !artist || !date) {
                    return {
                        statusCode: 400,
                        headers,
                        body: JSON.stringify({ message: 'Title, artist, and date are required' })
                    };
                }

                const song = {
                    title,
                    artist,
                    date,
                    remarks: remarks || '',
                    createdAt: new Date(),
                    updatedAt: new Date()
                };

                const result = await db.collection('songs').insertOne(song);
                
                return {
                    statusCode: 201,
                    headers,
                    body: JSON.stringify({ 
                        message: 'Song created successfully',
                        song: { _id: result.insertedId, ...song }
                    })
                };
            }

            if (httpMethod === 'PUT') {
                if (!currentUser || currentUser.accountType !== 'admin') {
                    return {
                        statusCode: 403,
                        headers,
                        body: JSON.stringify({ message: 'Access denied' })
                    };
                }

                const songId = pathParts[1];
                if (!songId) {
                    return {
                        statusCode: 400,
                        headers,
                        body: JSON.stringify({ message: 'Song ID is required' })
                    };
                }

                const objectId = toObjectId(songId);
                if (!objectId) {
                    return {
                        statusCode: 400,
                        headers,
                        body: JSON.stringify({ message: 'Invalid song ID format' })
                    };
                }

                const { title, artist, date, remarks } = requestBody;
                
                const updateData = {
                    updatedAt: new Date()
                };

                if (title !== undefined) updateData.title = title;
                if (artist !== undefined) updateData.artist = artist;
                if (date !== undefined) updateData.date = date;
                if (remarks !== undefined) updateData.remarks = remarks;

                const result = await db.collection('songs').updateOne(
                    { _id: objectId },
                    { $set: updateData }
                );

                if (result.matchedCount === 0) {
                    return {
                        statusCode: 404,
                        headers,
                        body: JSON.stringify({ message: 'Song not found' })
                    };
                }

                return {
                    statusCode: 200,
                    headers,
                    body: JSON.stringify({ message: 'Song updated successfully' })
                };
            }

            if (httpMethod === 'DELETE') {
                if (!currentUser || currentUser.accountType !== 'admin') {
                    return {
                        statusCode: 403,
                        headers,
                        body: JSON.stringify({ message: 'Access denied' })
                    };
                }

                const songId = pathParts[1];
                if (!songId) {
                    return {
                        statusCode: 400,
                        headers,
                        body: JSON.stringify({ message: 'Song ID is required' })
                    };
                }

                const objectId = toObjectId(songId);
                if (!objectId) {
                    return {
                        statusCode: 400,
                        headers,
                        body: JSON.stringify({ message: 'Invalid song ID format' })
                    };
                }

                const result = await db.collection('songs').deleteOne({ _id: objectId });

                if (result.deletedCount === 0) {
                    return {
                        statusCode: 404,
                        headers,
                        body: JSON.stringify({ message: 'Song not found' })
                    };
                }

                return {
                    statusCode: 200,
                    headers,
                    body: JSON.stringify({ message: 'Song deleted successfully' })
                };
            }
        }

        // Assignments routes
        if (route === 'assignments') {
            if (httpMethod === 'GET') {
                if (!currentUser) {
                    return {
                        statusCode: 401,
                        headers,
                        body: JSON.stringify({ message: 'Authentication required' })
                    };
                }

                // Check if requesting assignments by date
                if (action === 'date' && pathParts[2]) {
                    const date = pathParts[2];
                    const assignments = await db.collection('assignments').aggregate([
                        { $match: { date } },
                        {
                            $addFields: {
                                userIdObjectId: { $toObjectId: "$userId" }
                            }
                        },
                        {
                            $lookup: {
                                from: 'users',
                                localField: 'userIdObjectId',
                                foreignField: '_id',
                                as: 'user'
                            }
                        },
                        {
                            $addFields: {
                                userId: { $arrayElemAt: ['$user', 0] }
                            }
                        },
                        {
                            $project: {
                                user: 0,
                                userIdObjectId: 0
                            }
                        }
                    ]).toArray();
                    return {
                        statusCode: 200,
                        headers,
                        body: JSON.stringify(assignments)
                    };
                }

                const assignments = await db.collection('assignments').aggregate([
                    {
                        $addFields: {
                            userIdObjectId: { $toObjectId: "$userId" }
                        }
                    },
                    {
                        $lookup: {
                            from: 'users',
                            localField: 'userIdObjectId',
                            foreignField: '_id',
                            as: 'user'
                        }
                    },
                    {
                        $addFields: {
                            userId: { $arrayElemAt: ['$user', 0] }
                        }
                    },
                    {
                        $project: {
                            user: 0,
                            userIdObjectId: 0
                        }
                    }
                ]).toArray();
                return {
                    statusCode: 200,
                    headers,
                    body: JSON.stringify(assignments)
                };
            }

            if (httpMethod === 'POST') {
                if (!currentUser || currentUser.accountType !== 'admin') {
                    return {
                        statusCode: 403,
                        headers,
                        body: JSON.stringify({ message: 'Access denied' })
                    };
                }

                const { userId, date, role, remarks, eventId, songId } = requestBody;
                
                if (!userId || !role) {
                    return {
                        statusCode: 400,
                        headers,
                        body: JSON.stringify({ message: 'User ID and role are required' })
                    };
                }

                const assignment = {
                    userId,
                    date: date || null,
                    eventId: eventId || null,
                    songId: songId || null,
                    role,
                    remarks: remarks || '',
                    createdAt: new Date(),
                    updatedAt: new Date()
                };

                const result = await db.collection('assignments').insertOne(assignment);
                
                return {
                    statusCode: 201,
                    headers,
                    body: JSON.stringify({ 
                        message: 'Assignment created successfully',
                        assignment: { _id: result.insertedId, ...assignment }
                    })
                };
            }

            if (httpMethod === 'PUT') {
                if (!currentUser || currentUser.accountType !== 'admin') {
                    return {
                        statusCode: 403,
                        headers,
                        body: JSON.stringify({ message: 'Access denied' })
                    };
                }

                const assignmentId = pathParts[1];
                if (!assignmentId) {
                    return {
                        statusCode: 400,
                        headers,
                        body: JSON.stringify({ message: 'Assignment ID is required' })
                    };
                }

                const objectId = toObjectId(assignmentId);
                if (!objectId) {
                    return {
                        statusCode: 400,
                        headers,
                        body: JSON.stringify({ message: 'Invalid assignment ID format' })
                    };
                }

                const { userId, date, role, remarks, eventId, songId } = requestBody;
                
                const updateData = {
                    updatedAt: new Date()
                };

                if (userId !== undefined) updateData.userId = userId;
                if (date !== undefined) updateData.date = date;
                if (eventId !== undefined) updateData.eventId = eventId;
                if (songId !== undefined) updateData.songId = songId;
                if (role !== undefined) updateData.role = role;
                if (remarks !== undefined) updateData.remarks = remarks;

                const result = await db.collection('assignments').updateOne(
                    { _id: objectId },
                    { $set: updateData }
                );

                if (result.matchedCount === 0) {
                    return {
                        statusCode: 404,
                        headers,
                        body: JSON.stringify({ message: 'Assignment not found' })
                    };
                }

                return {
                    statusCode: 200,
                    headers,
                    body: JSON.stringify({ message: 'Assignment updated successfully' })
                };
            }

            if (httpMethod === 'DELETE') {
                if (!currentUser || currentUser.accountType !== 'admin') {
                    return {
                        statusCode: 403,
                        headers,
                        body: JSON.stringify({ message: 'Access denied' })
                    };
                }

                const assignmentId = pathParts[1];
                if (!assignmentId) {
                    return {
                        statusCode: 400,
                        headers,
                        body: JSON.stringify({ message: 'Assignment ID is required' })
                    };
                }

                const objectId = toObjectId(assignmentId);
                if (!objectId) {
                    return {
                        statusCode: 400,
                        headers,
                        body: JSON.stringify({ message: 'Invalid assignment ID format' })
                    };
                }

                const result = await db.collection('assignments').deleteOne({ _id: objectId });

                if (result.deletedCount === 0) {
                    return {
                        statusCode: 404,
                        headers,
                        body: JSON.stringify({ message: 'Assignment not found' })
                    };
                }

                return {
                    statusCode: 200,
                    headers,
                    body: JSON.stringify({ message: 'Assignment deleted successfully' })
                };
            }
        }

        // YouTube routes
        if (route === 'youtube') {
            if (httpMethod === 'GET') {
                const youtubeLinks = await db.collection('youtube').find({}).toArray();
                return {
                    statusCode: 200,
                    headers,
                    body: JSON.stringify(youtubeLinks)
                };
            }

            if (httpMethod === 'POST') {
                if (!currentUser || currentUser.accountType !== 'admin') {
                    return {
                        statusCode: 403,
                        headers,
                        body: JSON.stringify({ message: 'Access denied' })
                    };
                }

                const { title, url, songId, remarks } = requestBody;
                
                if (!title || !url) {
                    return {
                        statusCode: 400,
                        headers,
                        body: JSON.stringify({ message: 'Title and URL are required' })
                    };
                }

                const youtubeLink = {
                    title,
                    url,
                    songId: songId || null,
                    remarks: remarks || '',
                    createdAt: new Date(),
                    updatedAt: new Date()
                };

                const result = await db.collection('youtube').insertOne(youtubeLink);
                
                return {
                    statusCode: 201,
                    headers,
                    body: JSON.stringify({ 
                        message: 'YouTube link created successfully',
                        youtubeLink: { _id: result.insertedId, ...youtubeLink }
                    })
                };
            }

            if (httpMethod === 'PUT') {
                if (!currentUser || currentUser.accountType !== 'admin') {
                    return {
                        statusCode: 403,
                        headers,
                        body: JSON.stringify({ message: 'Access denied' })
                    };
                }

                const linkId = pathParts[1];
                if (!linkId) {
                    return {
                        statusCode: 400,
                        headers,
                        body: JSON.stringify({ message: 'Link ID is required' })
                    };
                }

                const objectId = toObjectId(linkId);
                if (!objectId) {
                    return {
                        statusCode: 400,
                        headers,
                        body: JSON.stringify({ message: 'Invalid link ID format' })
                    };
                }

                const { title, url, songId, remarks } = requestBody;
                
                console.log('=== YouTube Link Update Backend Debug ===');
                console.log('Request body:', requestBody);
                console.log('Parsed fields:', { title, url, songId, remarks });
                
                const updateData = {
                    updatedAt: new Date()
                };

                if (title !== undefined) updateData.title = title;
                if (url !== undefined) updateData.url = url;
                if (songId !== undefined) updateData.songId = songId;
                if (remarks !== undefined) updateData.remarks = remarks;

                console.log('Update data being sent to database:', updateData);

                const result = await db.collection('youtube').updateOne(
                    { _id: objectId },
                    { $set: updateData }
                );

                if (result.matchedCount === 0) {
                    return {
                        statusCode: 404,
                        headers,
                        body: JSON.stringify({ message: 'YouTube link not found' })
                    };
                }

                return {
                    statusCode: 200,
                    headers,
                    body: JSON.stringify({ message: 'YouTube link updated successfully' })
                };
            }

            if (httpMethod === 'DELETE') {
                if (!currentUser || currentUser.accountType !== 'admin') {
                    return {
                        statusCode: 403,
                        headers,
                        body: JSON.stringify({ message: 'Access denied' })
                    };
                }

                const linkId = pathParts[1];
                if (!linkId) {
                    return {
                        statusCode: 400,
                        headers,
                        body: JSON.stringify({ message: 'Link ID is required' })
                    };
                }

                const objectId = toObjectId(linkId);
                if (!objectId) {
                    return {
                        statusCode: 400,
                        headers,
                        body: JSON.stringify({ message: 'Invalid link ID format' })
                    };
                }

                const result = await db.collection('youtube').deleteOne({ _id: objectId });

                if (result.deletedCount === 0) {
                    return {
                        statusCode: 404,
                        headers,
                        body: JSON.stringify({ message: 'YouTube link not found' })
                    };
                }

                return {
                    statusCode: 200,
                    headers,
                    body: JSON.stringify({ message: 'YouTube link deleted successfully' })
                };
            }
        }

        // Availability routes
        if (route === 'availability') {
            if (httpMethod === 'GET') {
                if (!currentUser) {
                    return {
                        statusCode: 401,
                        headers,
                        body: JSON.stringify({ message: 'Authentication required' })
                    };
                }

                // Check if requesting my availability
                if (action === 'my') {
                    // Use aggregation to populate user data for my availability
                    const availability = await db.collection('availability').aggregate([
                        {
                            $match: { userId: currentUser.userId }
                        },
                        {
                            $addFields: {
                                userIdObjectId: { $toObjectId: '$userId' }
                            }
                        },
                        {
                            $lookup: {
                                from: 'users',
                                localField: 'userIdObjectId',
                                foreignField: '_id',
                                as: 'user'
                            }
                        },
                        {
                            $addFields: {
                                userId: { $arrayElemAt: ['$user', 0] }
                            }
                        },
                        {
                            $project: {
                                user: 0, // Remove the original user array
                                userIdObjectId: 0 // Remove the temporary ObjectId field
                            }
                        }
                    ]).toArray();
                    return {
                        statusCode: 200,
                        headers,
                        body: JSON.stringify(availability)
                    };
                }

                if (currentUser.accountType === 'admin') {
                    // Use aggregation to populate user data for admin
                    const availability = await db.collection('availability').aggregate([
                        {
                            $addFields: {
                                userIdObjectId: { $toObjectId: '$userId' }
                            }
                        },
                        {
                            $lookup: {
                                from: 'users',
                                localField: 'userIdObjectId',
                                foreignField: '_id',
                                as: 'user'
                            }
                        },
                        {
                            $addFields: {
                                userId: { $arrayElemAt: ['$user', 0] }
                            }
                        },
                        {
                            $project: {
                                user: 0, // Remove the original user array
                                userIdObjectId: 0 // Remove the temporary ObjectId field
                            }
                        }
                    ]).toArray();
                    return {
                        statusCode: 200,
                        headers,
                        body: JSON.stringify(availability)
                    };
                } else {
                    // For viewers, just get their own availability without user population
                    const availability = await db.collection('availability').find({ 
                        userId: currentUser.userId 
                    }).toArray();
                    return {
                        statusCode: 200,
                        headers,
                        body: JSON.stringify(availability)
                    };
                }
            }

            if (httpMethod === 'POST') {
                if (!currentUser) {
                    return {
                        statusCode: 401,
                        headers,
                        body: JSON.stringify({ message: 'Authentication required' })
                    };
                }

                const { date, time, remarks } = requestBody;
                
                if (!date || !time) {
                    return {
                        statusCode: 400,
                        headers,
                        body: JSON.stringify({ message: 'Date and time are required' })
                    };
                }

                const availability = {
                    userId: currentUser.userId,
                    date,
                    time,
                    remarks: remarks || '',
                    createdAt: new Date(),
                    updatedAt: new Date()
                };

                const result = await db.collection('availability').insertOne(availability);
                
                return {
                    statusCode: 201,
                    headers,
                    body: JSON.stringify({ 
                        message: 'Availability added successfully',
                        availability: { _id: result.insertedId, ...availability }
                    })
                };
            }

            if (httpMethod === 'PUT') {
                if (!currentUser) {
                    return {
                        statusCode: 401,
                        headers,
                        body: JSON.stringify({ message: 'Authentication required' })
                    };
                }

                const availabilityId = pathParts[1];
                if (!availabilityId) {
                    return {
                        statusCode: 400,
                        headers,
                        body: JSON.stringify({ message: 'Availability ID is required' })
                    };
                }

                const objectId = toObjectId(availabilityId);
                if (!objectId) {
                    return {
                        statusCode: 400,
                        headers,
                        body: JSON.stringify({ message: 'Invalid availability ID format' })
                    };
                }

                // Check if user owns this availability or is admin
                const existingAvailability = await db.collection('availability').findOne({ _id: objectId });
                if (!existingAvailability) {
                    return {
                        statusCode: 404,
                        headers,
                        body: JSON.stringify({ message: 'Availability not found' })
                    };
                }

                if (currentUser.accountType !== 'admin' && existingAvailability.userId !== currentUser.userId) {
                    return {
                        statusCode: 403,
                        headers,
                        body: JSON.stringify({ message: 'Access denied' })
                    };
                }

                const { date, time, remarks } = requestBody;
                
                const updateData = {
                    updatedAt: new Date()
                };

                if (date !== undefined) updateData.date = date;
                if (time !== undefined) updateData.time = time;
                if (remarks !== undefined) updateData.remarks = remarks;

                const result = await db.collection('availability').updateOne(
                    { _id: objectId },
                    { $set: updateData }
                );

                return {
                    statusCode: 200,
                    headers,
                    body: JSON.stringify({ message: 'Availability updated successfully' })
                };
            }

            if (httpMethod === 'DELETE') {
                if (!currentUser) {
                    return {
                        statusCode: 401,
                        headers,
                        body: JSON.stringify({ message: 'Authentication required' })
                    };
                }

                const availabilityId = pathParts[1];
                if (!availabilityId) {
                    return {
                        statusCode: 400,
                        headers,
                        body: JSON.stringify({ message: 'Availability ID is required' })
                    };
                }

                const objectId = toObjectId(availabilityId);
                if (!objectId) {
                    return {
                        statusCode: 400,
                        headers,
                        body: JSON.stringify({ message: 'Invalid availability ID format' })
                    };
                }

                // Check if user owns this availability or is admin
                const existingAvailability = await db.collection('availability').findOne({ _id: objectId });
                if (!existingAvailability) {
                    return {
                        statusCode: 404,
                        headers,
                        body: JSON.stringify({ message: 'Availability not found' })
                    };
                }

                if (currentUser.accountType !== 'admin' && existingAvailability.userId !== currentUser.userId) {
                    return {
                        statusCode: 403,
                        headers,
                        body: JSON.stringify({ message: 'Access denied' })
                    };
                }

                const result = await db.collection('availability').deleteOne({ _id: objectId });

                return {
                    statusCode: 200,
                    headers,
                    body: JSON.stringify({ message: 'Availability deleted successfully' })
                };
            }
        }

        return {
            statusCode: 404,
            headers,
            body: JSON.stringify({ message: 'Route not found' })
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