const mongoose = require('mongoose');
const axios = require('axios');
require('dotenv').config();

const testRegistration = async () => {
  try {
    // Connect to MongoDB to check data directly
    await mongoose.connect(process.env.MONGODB_URI, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });

    console.log('Connected to MongoDB');

    // Test user registration via API
    const testUser = {
      fullName: 'Test Registration User',
      email: 'testregister@example.com',
      username: 'testregister',
      password: 'password123',
      bio: 'Testing registration process'
    };

    console.log('Testing user registration...');
    
    try {
      const response = await axios.post('http://localhost:5000/api/auth/register', testUser);
      console.log('Registration successful:', response.data);
    } catch (error) {
      console.log('Registration API error:', error.response?.data || error.message);
    }

    // Check database directly
    const User = require('../models/User');
    
    // Delete test user first
    await User.deleteOne({ email: 'testregister@example.com' });
    console.log('Cleaned up existing test user');

    // Create user directly in database
    const directUser = await User.create({
      fullName: 'Direct DB User',
      email: 'directdb@example.com',
      username: 'directdb',
      password: 'password123',
      bio: 'Created directly in database',
      role: 'user',
      isApproved: false
    });

    console.log('Direct DB user created:', {
      id: directUser._id,
      email: directUser.email,
      role: directUser.role,
      isApproved: directUser.isApproved
    });

    // Check all users in database
    const allUsers = await User.find({ role: 'user' }).select('fullName email username role isApproved createdAt');
    console.log('\nAll users in database:');
    allUsers.forEach(user => {
      console.log(`- ${user.fullName} (${user.email}) - Approved: ${user.isApproved} - Created: ${user.createdAt}`);
    });

    // Test admin API endpoints
    console.log('\nTesting admin API endpoints...');
    
    try {
      const allUsersResponse = await axios.get('http://localhost:5000/api/admin/users');
      console.log('All users API response:', allUsersResponse.data);
    } catch (error) {
      console.log('All users API error:', error.response?.data || error.message);
    }

    try {
      const pendingUsersResponse = await axios.get('http://localhost:5000/api/admin/users/pending');
      console.log('Pending users API response:', pendingUsersResponse.data);
    } catch (error) {
      console.log('Pending users API error:', error.response?.data || error.message);
    }

    process.exit(0);
  } catch (error) {
    console.error('Test error:', error);
    process.exit(1);
  }
};

testRegistration();
