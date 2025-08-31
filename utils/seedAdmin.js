const User = require('../models/User');
const Pricing = require('../models/Pricing');

const seedAdmin = async () => {
  try {
    // Check if admin already exists
    const adminExists = await User.findOne({ role: 'admin' });
    
    if (!adminExists) {
      // Create default admin user
      const adminUser = await User.create({
        fullName: 'System Administrator',
        email: process.env.ADMIN_EMAIL || 'admin@socialpulse.com',
        username: 'admin',
        password: process.env.ADMIN_PASSWORD || 'Admin@123',
        role: 'admin',
        bio: 'System Administrator for SocialPulse platform'
      });

      console.log('Default admin user created:', adminUser.email);
    }

    // Check if default pricing exists
    const pricingExists = await Pricing.findOne();
    
    if (!pricingExists) {
      // Create default pricing
      const adminUser = await User.findOne({ role: 'admin' });
      
      await Pricing.create({
        pricePerView: 0.01,
        pricePerLike: 0.05,
        createdBy: adminUser._id,
        description: 'Default pricing configuration'
      });

      console.log('Default pricing configuration created');
    }

  } catch (error) {
    console.error('Error seeding admin data:', error);
  }
};

module.exports = seedAdmin;
