import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env.js';
import { errorHandler } from './middleware/errorHandler.js';
import { notFound } from './middleware/notFound.js';
import authRoutes from './routes/auth.routes.js';
import adminRoutes from './routes/admin.routes.js';
import farmerProfileRoutes from './routes/farmerProfile.routes.js';
import farmerDataRoutes from './routes/farmerData.routes.js';
import healthRoutes from './routes/health.routes.js';
import bookingRoutes from './routes/booking.routes.js';
import queueRoutes from './routes/queue.routes.js';
import procurementRoutes from './routes/procurement.routes.js';

export function createApp() {
  const app = express();
  const clientOrigins = [env.clientOrigin];
  if (env.nodeEnv !== 'production') {
    const clientUrl = new URL(env.clientOrigin);
    if (clientUrl.hostname === 'localhost' || clientUrl.hostname === '127.0.0.1') {
      clientUrl.hostname = clientUrl.hostname === 'localhost' ? '127.0.0.1' : 'localhost';
      clientOrigins.push(clientUrl.origin);
    }
  }

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(
    cors({
      origin: clientOrigins,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '1mb' }));

  if (env.nodeEnv !== 'test') {
    app.use(morgan('dev'));
  }

  app.get('/', (req, res) => {
    res.json({
      name: 'KisanSetu API',
      phase: 0,
      health: '/api/v1/health',
    });
  });

  app.use('/api/v1/health', healthRoutes);
  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1/admin', adminRoutes);
  app.use('/api/v1/farmer/profile', farmerProfileRoutes);
  app.use('/api/v1/farmer', farmerDataRoutes);
  app.use('/api/v1/bookings', bookingRoutes);
  app.use('/api/v1/queue', queueRoutes);
  app.use('/api/v1/procurement', procurementRoutes);
  app.use(notFound);
  app.use(errorHandler);

  return app;
}
