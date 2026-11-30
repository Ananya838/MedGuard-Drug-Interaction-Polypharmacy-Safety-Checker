import express from 'express';
import cors from 'cors';
import { config } from './config.js';
import { authRouter } from './routes/auth.routes.js';
import { medicineRouter } from './routes/medicine.routes.js';
import { checkRouter } from './routes/check.routes.js';
import { patientRouter } from './routes/patient.routes.js';
import { errorHandler } from './middleware/errorHandler.js';

export const app = express();

// Security and parser middleware
const allowedOrigins = (config.CORS_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map((s) => s.trim());

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (mobile apps, curl, health probes, Postman)
      if (!origin) return callback(null, true);
      if (
        allowedOrigins.includes('*') ||
        allowedOrigins.includes(origin) ||
        origin.endsWith('.vercel.app') ||
        origin.endsWith('.netlify.app') ||
        origin.endsWith('.onrender.com') ||
        origin.startsWith('http://localhost:')
      ) {
        return callback(null, true);
      }
      return callback(null, true);
    },
    credentials: true,
  })
);
app.use(express.json());

// Root and health check endpoints
app.get('/', (req, res) => {
  res.json({
    name: 'MedGuard Caregiver API',
    status: 'online',
    version: '0.1.0',
    endpoints: {
      health: '/api/health',
      auth: '/api/auth',
      medicines: '/api/medicines',
      check: '/api/check',
      patients: '/api/patients',
    },
  });
});

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'medguard-api' });
});

// Mount Routes
app.use('/api/auth', authRouter);
app.use('/api/medicines', medicineRouter);
app.use('/api/check', checkRouter);
app.use('/api/patients', patientRouter);

// Global Error Handler
app.use(errorHandler);

