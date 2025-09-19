const { MongoClient } = require('mongodb');
require('dotenv').config();

async function checkDatabase() {
    const client = new MongoClient(process.env.MONGODB_URI, {
        useNewUrlParser: true,
        useUnifiedTopology: true,
    });

    try {
        await client.connect();
        console.log('✅ Connected to your existing MongoDB database successfully!');
        
        const db = client.db('musicdb');
        
        // Check existing collections
        const collections = await db.listCollections().toArray();
        console.log('\n📁 Existing collections:');
        collections.forEach(col => console.log(`  - ${col.name}`));
        
        // Check users
        const users = await db.collection('users').find({}).toArray();
        console.log(`\n👥 Users in database: ${users.length}`);
        if (users.length > 0) {
            console.log('Existing users:');
            users.forEach(user => {
                console.log(`  - ${user.username} (${user.firstname} ${user.lastname}) - ${user.accountType}`);
            });
        }
        
        // Check events
        const events = await db.collection('events').find({}).toArray();
        console.log(`\n📅 Events in database: ${events.length}`);
        
        // Check songs
        const songs = await db.collection('songs').find({}).toArray();
        console.log(`\n🎵 Songs in database: ${songs.length}`);
        
        // Check assignments
        const assignments = await db.collection('assignments').find({}).toArray();
        console.log(`\n📋 Assignments in database: ${assignments.length}`);
        
        // Check availability
        const availability = await db.collection('availability').find({}).toArray();
        console.log(`\n⏰ Availability records in database: ${availability.length}`);
        
        console.log('\n🎉 Database check completed!');
        
        if (users.length === 0) {
            console.log('\n⚠️  No users found. You may need to run: npm run setup-db');
        }
        
    } catch (error) {
        console.error('❌ Error checking database:', error.message);
    } finally {
        await client.close();
    }
}

checkDatabase();
