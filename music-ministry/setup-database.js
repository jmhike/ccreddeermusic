const { MongoClient } = require('mongodb');
const bcrypt = require('bcryptjs');
require('dotenv').config();

async function setupDatabase() {
    if (!process.env.MONGODB_URI) {
        console.log('Please set MONGODB_URI in your .env file');
        console.log('Example: MONGODB_URI=mongodb+srv://username:password@cluster.mongodb.net/musicdb');
        return;
    }

    const client = new MongoClient(process.env.MONGODB_URI, {
        useNewUrlParser: true,
        useUnifiedTopology: true,
    });

    try {
        await client.connect();
        console.log('Connected to MongoDB successfully');
        
        const db = client.db('musicdb');
        
        // Create collections
        await db.createCollection('users');
        await db.createCollection('events');
        await db.createCollection('songs');
        await db.createCollection('assignments');
        await db.createCollection('availability');
        
        console.log('Collections created successfully');
        
        // Create initial admin user
        const hashedPassword = await bcrypt.hash('password', 10);
        
        const adminUser = {
            username: 'admin',
            password: hashedPassword,
            firstname: 'Admin',
            lastname: 'User',
            accountType: 'admin',
            contact: 'admin@musicministry.com',
            instruments: 'Piano, Guitar',
            createdAt: new Date(),
            updatedAt: new Date()
        };
        
        const memberUser = {
            username: 'john.doe',
            password: hashedPassword,
            firstname: 'John',
            lastname: 'Doe',
            accountType: 'member',
            contact: 'john@musicministry.com',
            instruments: 'Vocals',
            createdAt: new Date(),
            updatedAt: new Date()
        };
        
        // Insert users
        await db.collection('users').insertOne(adminUser);
        await db.collection('users').insertOne(memberUser);
        
        console.log('Initial users created:');
        console.log('- Admin: username=admin, password=password');
        console.log('- Member: username=john.doe, password=password');
        
        // Create some sample events
        const sampleEvents = [
            {
                name: 'Sunday Service',
                startDate: new Date('2024-01-07'),
                endDate: new Date('2024-01-07'),
                location: 'Main Sanctuary',
                remarks: 'Regular Sunday service',
                createdAt: new Date(),
                updatedAt: new Date()
            },
            {
                name: 'Christmas Concert',
                startDate: new Date('2024-12-24'),
                endDate: new Date('2024-12-24'),
                location: 'Main Sanctuary',
                remarks: 'Annual Christmas concert',
                createdAt: new Date(),
                updatedAt: new Date()
            }
        ];
        
        await db.collection('events').insertMany(sampleEvents);
        console.log('Sample events created');
        
        // Create some sample songs
        const sampleSongs = [
            {
                title: 'Amazing Grace',
                artist: 'Traditional',
                date: new Date('2024-01-07'),
                remarks: 'Classic hymn',
                createdAt: new Date(),
                updatedAt: new Date()
            },
            {
                title: 'How Great Thou Art',
                artist: 'Traditional',
                date: new Date('2024-01-14'),
                remarks: 'Popular hymn',
                createdAt: new Date(),
                updatedAt: new Date()
            }
        ];
        
        await db.collection('songs').insertMany(sampleSongs);
        console.log('Sample songs created');
        
        console.log('\n✅ Database setup completed successfully!');
        console.log('You can now start your application with: npm start');
        
    } catch (error) {
        console.error('Error setting up database:', error);
    } finally {
        await client.close();
    }
}

setupDatabase();
