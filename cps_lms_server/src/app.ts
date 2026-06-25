import express from 'express';
import cors from 'cors';
import routes from './routes';
import { errorHandler } from './middlewares/error';

const app = express();

// Middlewares
app.use(cors());
app.use(express.json());

// Route registration
app.use('/api', routes);

// Global error handler (must be registered after all routes)
app.use(errorHandler);

export default app;
