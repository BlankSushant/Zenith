import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import swaggerUi from 'swagger-ui-express';
import { swaggerSpec } from './config/swagger';
import { errorHandler } from './middleware/errorHandler';
import { isMongoConnected } from './services/dbStore';
import { isGeminiConfigured } from './services/geminiClient';
import authRoutes from './routes/authRoutes';
import taskRoutes from './routes/taskRoutes';
import habitRoutes from './routes/habitRoutes';
import eventRoutes from './routes/eventRoutes';
import scheduleRoutes from './routes/scheduleRoutes';
import reminderRoutes from './routes/reminderRoutes';
import analyticsRoutes from './routes/analyticsRoutes';
import aiRoutes from './routes/aiRoutes';

export function createApp() {
  const app = express();

  app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'zenith-api',
      database: isMongoConnected() ? 'mongodb' : 'mock',
      geminiConfigured: isGeminiConfigured(),
    });
  });

  // Swagger RESTful API Documentation
  app.get('/api-docs.json', (_req, res) => {
    res.json(swaggerSpec);
  });
  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));

  // MVC API Routes (communicated via Vite proxy in dev, no CORS needed)
  app.use('/api/auth', authRoutes);
  app.use('/api/tasks', taskRoutes);
  app.use('/api/habits', habitRoutes);
  app.use('/api/events', eventRoutes);
  app.use('/api/schedule', scheduleRoutes);
  app.use('/api/reminders', reminderRoutes);
  app.use('/api/analytics', analyticsRoutes);
  app.use('/api/ai', aiRoutes);

  // Serve built frontend in production
  const distDir = path.resolve(process.cwd(), 'dist');
  if (process.env.NODE_ENV === 'production' && fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) return next();
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.use(errorHandler);
  return app;
}
