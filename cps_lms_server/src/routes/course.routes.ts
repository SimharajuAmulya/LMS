import { Router } from 'express';
import {
  getCourses,
  getCourseById,
  createCourse,
  updateCourse,
  deleteCourse,
  createModule,
  createLesson,
} from '../controllers/course.controller';
import { authenticate, optionalAuthenticate, requireRole } from '../middlewares/auth';

const router = Router();

// Public routes (optionally authenticated to load student progress)
router.get('/', getCourses);
router.get('/:id', optionalAuthenticate, getCourseById);

// Instructor / Admin restricted routes
router.post('/', authenticate, requireRole(['INSTRUCTOR', 'ADMIN']), createCourse);
router.put('/:id', authenticate, requireRole(['INSTRUCTOR', 'ADMIN']), updateCourse);
router.delete('/:id', authenticate, requireRole(['INSTRUCTOR', 'ADMIN']), deleteCourse);

// Content management nested routes
router.post('/modules', authenticate, requireRole(['INSTRUCTOR', 'ADMIN']), createModule);
router.post('/lessons', authenticate, requireRole(['INSTRUCTOR', 'ADMIN']), createLesson);

export default router;
