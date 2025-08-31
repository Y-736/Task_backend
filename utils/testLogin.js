const axios = require('axios');

const testLogin = async () => {
  try {
    console.log('Testing login endpoint...');
    
    const response = await axios.post('http://localhost:5000/api/auth/login', {
      identifier: 'admin@socialpulse.com',
      password: 'Admin@123'
    });
    
    console.log('Login SUCCESS:');
    console.log('Status:', response.status);
    console.log('Token:', response.data.token ? 'Generated' : 'Missing');
    console.log('User:', response.data.user?.email);
    
  } catch (error) {
    console.log('Login FAILED:');
    console.log('Status:', error.response?.status);
    console.log('Message:', error.response?.data?.message);
    console.log('Full error:', error.response?.data);
  }
};

testLogin();
