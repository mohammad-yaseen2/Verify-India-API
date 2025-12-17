// Main entry point for VerifyIndia API

require('dotenv').config();

const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');

const { connectDB } = require('./database/connection');

const authRoutes = require('./routes/auth');
const ifscRoutes = require('./routes/ifsc');
const pincodeRoutes = require('./routes/pincode');
const gstRoutes = require('./routes/gst');
const panRoutes = require('./routes/pan');
const bankRoutes = require('./routes/bank');
const userRoutes = require('./routes/user');

const { errorHandler } = require('./middleware/errorHandler');

const app = express();

app.use(helmet());
app.use(cors());
app.use(express.json());
app.use(morgan('combined'));

app.get('/health', (req, res) => {
  res.json({ status: 'healthy', timestamp: new Date().toISOString() });
});

app.get('/', (req, res) => {
  res.json({
    message: 'VerifyIndia API',
    version: 'v1',
    endpoints: {
      ifsc: '/v1/ifsc/:ifsc_code',
      pincode: '/v1/pincode/:pincode',
      gst: '/v1/gst/verify/:gstin',
      pan: '/v1/pan/verify',
      bank: '/v1/bank/verify'
    }
  });
});

app.use('/v1/auth', authRoutes);
app.use('/v1/user', userRoutes);
app.use('/v1/ifsc', ifscRoutes);
app.use('/v1/pincode', pincodeRoutes);
app.use('/v1/gst', gstRoutes);
app.use('/v1/pan', panRoutes);
app.use('/v1/bank', bankRoutes);

app.use('*', (req, res) => {
  res.status(404).json({
    success: false,
    error: { code: 'NOT_FOUND', message: `Route ${req.originalUrl} not found` }
  });
});

app.use(errorHandler);

const PORT = process.env.PORT || 3000;


async function startServer() {
  try {
    await connectDB();
    console.log('✅ PostgreSQL connected');
    // await connectRedis();
    // console.log('✅ Redis connected', isDummyCache() ? 'using dummy cache' : 'using real cache');
    
    app.listen(PORT, () => {
      console.log(`✅ Server running on port ${PORT}`);
    });
  } catch (error) {
    console.error('❌ Failed to start:', error);
    process.exit(1);
  }
}

startServer();




