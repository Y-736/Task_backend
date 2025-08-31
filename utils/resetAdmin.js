const mongoose = require('mongoose');
const User = require('../models/User');
require('dotenv').config();

const resetAdmin = async () => {
  try {
    // Connect to MongoDB
    await mongoose.connect(process.env.MONGODB_URI, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });

    console.log('Connected to MongoDB');

    // Delete existing admin user
    await User.deleteOne({ role: 'admin' });
    console.log('Existing admin user deleted');

    // Create new admin user
    const adminUser = await User.create({
      fullName: 'System Administrator',
      email: 'admin@socialpulse.com',
      username: 'admin',
      password: 'Admin@123',
      role: 'admin',
      bio: 'System Administrator for SocialPulse platform',
      isApproved: true,
      approvedAt: new Date()
    });

    console.log('New admin user created successfully:');
    console.log('Email:', adminUser.email);
    console.log('Username:', adminUser.username);
    console.log('Password: Admin@123');

    // Test password comparison
    const isMatch = await adminUser.comparePassword('Admin@123');
    console.log('Password verification test:', isMatch ? 'PASSED' : 'FAILED');

    process.exit(0);
  } catch (error) {
    console.error('Error resetting admin:', error);
    process.exit(1);
  }
};

resetAdmin();
