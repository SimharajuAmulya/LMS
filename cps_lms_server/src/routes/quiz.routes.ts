import { Router } from 'express';
import {
  createQuiz,
  getQuizById,
  submitQuiz,
} from '../controllers/quiz.controller';
import { authenticate, requireRole } from '../middlewares/auth';

const router = Router();

// Secure all quiz endpoints
router.use(authenticate);

// Instructor-only route to create quizzes
router.post('/', requireRole(['INSTRUCTOR', 'ADMIN']), createQuiz);

// Student/Instructor accessible routes
router.get('/:id', getQuizById);
router.post('/:id/submit', submitQuiz);

export default router;
