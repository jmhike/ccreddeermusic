// Mock database for testing without MongoDB
const bcrypt = require('bcryptjs');

// Mock data
let users = [
    {
        _id: '1',
        username: 'admin',
        password: '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', // password
        firstname: 'Admin',
        lastname: 'User',
        accountType: 'admin',
        contact: 'admin@example.com',
        instruments: 'Piano, Guitar',
        createdAt: new Date()
    },
    {
        _id: '2',
        username: 'john.doe',
        password: '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', // password
        firstname: 'John',
        lastname: 'Doe',
        accountType: 'member',
        contact: 'john@example.com',
        instruments: 'Vocals',
        createdAt: new Date()
    }
];

let events = [];
let songs = [];
let assignments = [];
let availability = [];

class MockDB {
    constructor() {
        this.collections = {
            users: users,
            events: events,
            songs: songs,
            assignments: assignments,
            availability: availability
        };
    }

    collection(name) {
        return {
            findOne: async (query) => {
                return this.collections[name].find(item => {
                    return Object.keys(query).every(key => item[key] === query[key]);
                });
            },
            find: async (query = {}) => {
                if (Object.keys(query).length === 0) {
                    return {
                        toArray: async () => this.collections[name]
                    };
                }
                return {
                    toArray: async () => this.collections[name].filter(item => {
                        return Object.keys(query).every(key => item[key] === query[key]);
                    })
                };
            },
            insertOne: async (doc) => {
                const newDoc = { ...doc, _id: Date.now().toString() };
                this.collections[name].push(newDoc);
                return { insertedId: newDoc._id };
            },
            updateOne: async (query, update) => {
                const index = this.collections[name].findIndex(item => {
                    return Object.keys(query).every(key => item[key] === query[key]);
                });
                if (index !== -1) {
                    this.collections[name][index] = { ...this.collections[name][index], ...update.$set };
                    return { modifiedCount: 1 };
                }
                return { modifiedCount: 0 };
            },
            deleteOne: async (query) => {
                const index = this.collections[name].findIndex(item => {
                    return Object.keys(query).every(key => item[key] === query[key]);
                });
                if (index !== -1) {
                    this.collections[name].splice(index, 1);
                    return { deletedCount: 1 };
                }
                return { deletedCount: 0 };
            }
        };
    }
}

module.exports = MockDB;
