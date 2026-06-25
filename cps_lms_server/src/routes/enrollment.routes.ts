import { Router } from 'express';
import {
  enrollInCourse,
  getEnrollments,
  completeLesson,
} from '../controllers/enrollment.controller';
import { authenticate } from '../middlewares/auth';

const router = Router();

// Secure all enrollment and progress endpoints
router.use(authenticate);

router.post('/', enrollInCourse);
router.get('/', getEnrollments);
router.post('/lessons/:lessonId/complete', completeLesson);

export default router;
