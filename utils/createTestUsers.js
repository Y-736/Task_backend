const mongoose = require('mongoose');
const User = require('../models/User');
require('dotenv').config();

const createTestUsers = async () => {
  try {
    // Connect to MongoDB
    await mongoose.connect(process.env.MONGODB_URI, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });

    console.log('Connected to MongoDB');

    // Create test users
    const testUsers = [
      {
        fullName: 'John Doe',
        email: 'john@example.com',
        username: 'johndoe',
        password: 'password123',
        role: 'user',
        bio: 'Test user 1',
        isApproved: false
      },
      {
        fullName: 'Jane Smith',
        email: 'jane@example.com',
        username: 'janesmith',
        password: 'password123',
        role: 'user',
        bio: 'Test user 2',
        isApproved: true,
        approvedAt: new Date()
      },
      {
        fullName: 'Bob Johnson',
        email: 'bob@example.com',
        username: 'bobjohnson',
        password: 'password123',
        role: 'user',
        bio: 'Test user 3',
        isApproved: false
      }
    ];

    // Delete existing test users
    await User.deleteMany({ 
      email: { $in: ['john@example.com', 'jane@example.com', 'bob@example.com'] }
    });

    // Create new test users
    for (const userData of testUsers) {
      const user = await User.create(userData);
      console.log(`Created user: ${user.fullName} (${user.email}) - Approved: ${user.isApproved}`);
    }

    // Show current user counts
    const totalUsers = await User.countDocuments({ role: 'user' });
    const pendingUsers = await User.countDocuments({ role: 'user', isApproved: false });
    const approvedUsers = await User.countDocuments({ role: 'user', isApproved: true });

    console.log('\nUser Statistics:');
    console.log('Total Users:', totalUsers);
    console.log('Pending Users:', pendingUsers);
    console.log('Approved Users:', approvedUsers);

    process.exit(0);
  } catch (error) {
    console.error('Error creating test users:', error);
    process.exit(1);
  }
};

createTestUsers();
