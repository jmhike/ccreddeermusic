# MongoDB Setup Guide for Music Ministry App

## Option 1: MongoDB Atlas (Cloud - Recommended)

### Step 1: Create MongoDB Atlas Account
1. Go to [MongoDB Atlas](https://www.mongodb.com/cloud/atlas)
2. Click "Try Free" and create an account
3. Choose "Build a new cluster"
4. Select the **FREE** M0 tier
5. Choose a region close to you
6. Give your cluster a name (e.g., "music-ministry-cluster")
7. Click "Create Cluster"

### Step 2: Create Database User
1. In the Atlas dashboard, go to "Database Access"
2. Click "Add New Database User"
3. Choose "Password" authentication
4. Create a username and password (save these!)
5. Set privileges to "Read and write to any database"
6. Click "Add User"

### Step 3: Whitelist Your IP
1. Go to "Network Access"
2. Click "Add IP Address"
3. Click "Allow Access from Anywhere" (for development)
4. Click "Confirm"

### Step 4: Get Connection String
1. Go to "Clusters" and click "Connect"
2. Choose "Connect your application"
3. Select "Node.js" and version "4.1 or later"
4. Copy the connection string
5. Replace `<password>` with your database user password
6. Replace `<dbname>` with `musicdb`

### Step 5: Update Environment Variables
Update your `.env` file with the connection string:

```bash
MONGODB_URI=mongodb+srv://yourusername:yourpassword@cluster0.xxxxx.mongodb.net/musicdb?retryWrites=true&w=majority
JWT_SECRET=your-super-secret-jwt-key-here
PORT=3000
```

### Step 6: Setup Database
Run the setup script to create initial data:

```bash
npm run setup-db
```

### Step 7: Start Application
```bash
npm start
```

## Option 2: Local MongoDB Installation

### Install MongoDB Community Edition
```bash
# Using Homebrew (macOS)
brew tap mongodb/brew
brew install mongodb-community

# Start MongoDB
brew services start mongodb/brew/mongodb-community
```

### Update .env file
```bash
MONGODB_URI=mongodb://localhost:27017/musicdb
JWT_SECRET=your-super-secret-jwt-key-here
PORT=3000
```

### Setup Database
```bash
npm run setup-db
```

## Testing the Connection

After setup, you should see:
- "Connected to MongoDB successfully" in the server logs
- No more "MongoDB connection failed, using mock database" messages

## Default Login Credentials

After running `npm run setup-db`, you can login with:

**Admin Account:**
- Username: `admin`
- Password: `password`
- Account Type: `admin`

**Member Account:**
- Username: `john.doe`
- Password: `password`
- Account Type: `member`

## Troubleshooting

### Connection Issues
- Make sure your IP is whitelisted in MongoDB Atlas
- Check that the connection string is correct
- Ensure the database user has proper permissions

### Environment Variables
- Make sure `.env` file is in the project root
- Check that `MONGODB_URI` is properly formatted
- Restart the server after changing environment variables

### Database Setup
- Run `npm run setup-db` to create initial data
- Check the console output for any errors
- Verify collections are created in MongoDB Atlas dashboard
