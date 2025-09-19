// API utility functions for Music Ministry App
class MusicMinistryAPI {
    constructor() {
        this.baseURL = '/api';
        const savedToken = localStorage.getItem('token');
        this.token = savedToken ? String(savedToken) : null;
    }

    // Set authentication token
    setToken(token) {
        // Ensure token is a string
        const tokenString = typeof token === 'string' ? token : String(token);
        this.token = tokenString;
        localStorage.setItem('token', tokenString);
    }

    // Clear authentication token
    clearToken() {
        this.token = null;
        localStorage.removeItem('token');
    }

    // Make authenticated API request
    async makeRequest(endpoint, options = {}) {
        const url = `${this.baseURL}${endpoint}`;
        const config = {
            headers: {
                'Content-Type': 'application/json',
                ...(this.token && { 'Authorization': `Bearer ${this.token}` })
            },
            ...options
        };

        if (config.body && typeof config.body === 'object') {
            config.body = JSON.stringify(config.body);
        }

        try {
            const response = await fetch(url, config);
            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.message || 'Request failed');
            }

            return data;
        } catch (error) {
            console.error('API request failed:', error);
            throw error;
        }
    }

    // Authentication
    async login(username, password, accountType) {
        const data = await this.makeRequest('/auth/login', {
            method: 'POST',
            body: { username, password, accountType }
        });
        
        if (data.token) {
            this.setToken(data.token);
        }
        
        return data;
    }

    async register(userData) {
        return await this.makeRequest('/auth/register', {
            method: 'POST',
            body: userData
        });
    }

    // Users
    async getUsers() {
        return await this.makeRequest('/users');
    }

    async createUser(userData) {
        return await this.makeRequest('/users', {
            method: 'POST',
            body: userData
        });
    }

    async updateUser(userId, userData) {
        return await this.makeRequest(`/users/${userId}`, {
            method: 'PUT',
            body: userData
        });
    }

    async deleteUser(userId) {
        return await this.makeRequest(`/users/${userId}`, {
            method: 'DELETE'
        });
    }

    // Assignments
    async getAssignments() {
        return await this.makeRequest('/assignments');
    }

    async getAssignmentsByDate(date) {
        return await this.makeRequest(`/assignments/date/${date}`);
    }

    async createAssignment(assignmentData) {
        return await this.makeRequest('/assignments', {
            method: 'POST',
            body: assignmentData
        });
    }

    async deleteAssignment(assignmentId) {
        return await this.makeRequest(`/assignments/${assignmentId}`, {
            method: 'DELETE'
        });
    }

    async updateAssignment(assignmentId, assignmentData) {
        return await this.makeRequest(`/assignments/${assignmentId}`, {
            method: 'PUT',
            body: assignmentData
        });
    }

    async deleteAssignment(assignmentId) {
        return await this.makeRequest(`/assignments/${assignmentId}`, {
            method: 'DELETE'
        });
    }

    // Events
    async getEvents() {
        return await this.makeRequest('/events');
    }

    async createEvent(eventData) {
        return await this.makeRequest('/events', {
            method: 'POST',
            body: eventData
        });
    }

    async updateEvent(eventId, eventData) {
        return await this.makeRequest(`/events/${eventId}`, {
            method: 'PUT',
            body: eventData
        });
    }

    async deleteEvent(eventId) {
        return await this.makeRequest(`/events/${eventId}`, {
            method: 'DELETE'
        });
    }

    // Songs
    async getSongs() {
        return await this.makeRequest('/songs');
    }

    async createSong(songData) {
        return await this.makeRequest('/songs', {
            method: 'POST',
            body: songData
        });
    }

    async updateSong(songId, songData) {
        return await this.makeRequest(`/songs/${songId}`, {
            method: 'PUT',
            body: songData
        });
    }

    async deleteSong(songId) {
        return await this.makeRequest(`/songs/${songId}`, {
            method: 'DELETE'
        });
    }

    // YouTube Links
    async getYouTubeLinks() {
        return await this.makeRequest('/youtube');
    }

    async createYouTubeLink(linkData) {
        return await this.makeRequest('/youtube', {
            method: 'POST',
            body: linkData
        });
    }

    async updateYouTubeLink(linkId, linkData) {
        return await this.makeRequest(`/youtube/${linkId}`, {
            method: 'PUT',
            body: linkData
        });
    }

    async deleteYouTubeLink(linkId) {
        return await this.makeRequest(`/youtube/${linkId}`, {
            method: 'DELETE'
        });
    }


    // Admin: Change user password
    async changeUserPassword(userId, newPassword) {
        return await this.makeRequest(`/users/${userId}/change-password`, {
            method: 'POST',
            body: { newPassword }
        });
    }

    // Admin: Change user account type
    async changeUserAccountType(userId, accountType) {
        return await this.makeRequest(`/users/${userId}/change-account-type`, {
            method: 'POST',
            body: { accountType }
        });
    }

    // Availability methods
    async addAvailability(availabilityData) {
        return await this.makeRequest('/availability', {
            method: 'POST',
            body: availabilityData
        });
    }

    async getAvailability() {
        return await this.makeRequest('/availability');
    }

    async getMyAvailability() {
        return await this.makeRequest('/availability/my');
    }

    async deleteAvailability(availabilityId) {
        return await this.makeRequest(`/availability/${availabilityId}`, {
            method: 'DELETE'
        });
    }

    async updateAvailability(availabilityId, availabilityData) {
        return await this.makeRequest(`/availability/${availabilityId}`, {
            method: 'PUT',
            body: availabilityData
        });
    }

}

// Create global API instance
window.api = new MusicMinistryAPI();
