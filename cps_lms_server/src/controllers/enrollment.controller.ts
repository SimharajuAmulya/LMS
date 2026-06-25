import { Response, NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../prisma';
import { AppError } from '../middlewares/error';
import { AuthenticatedRequest } from '../middlewares/auth';

const enrollSchema = z.object({
  courseId: z.string().uuid('Invalid Course ID'),
});

export const enrollInCourse = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }

    const validationResult = enrollSchema.safeParse(req.body);
    if (!validationResult.success) {
      const errorMsg = validationResult.error.errors.map(e => e.message).join(', ');
      throw new AppError(errorMsg, 400);
    }

    const { courseId } = validationResult.data;

    // Check if course exists
    const course = await prisma.course.findUnique({
      where: { id: courseId },
    });

    if (!course) {
      throw new AppError('Course not found', 404);
    }

    // Check if already enrolled
    const existingEnrollment = await prisma.enrollment.findUnique({
      where: {
        studentId_courseId: {
          studentId: req.user.id,
          courseId,
        },
      },
    });

    if (existingEnrollment) {
      throw new AppError('You are already enrolled in this course', 400);
    }

    // Create enrollment
    const enrollment = await prisma.enrollment.create({
      data: {
        studentId: req.user.id,
        courseId,
      },
      include: {
        course: true,
      },
    });

    res.status(201).json({
      status: 'success',
      data: {
        enrollment,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getEnrollments = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }

    const enrollments = await prisma.enrollment.findMany({
      where: {
        studentId: req.user.id,
      },
      include: {
        course: {
          include: {
            instructor: {
              select: {
                name: true,
              },
            },
          },
        },
      },
      orderBy: {
        enrolledAt: 'desc',
      },
    });

    res.status(200).json({
      status: 'success',
      data: {
        enrollments,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const completeLesson = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { lessonId } = req.params as { lessonId: string };
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }

    // Find the lesson and its course
    const lesson = await prisma.lesson.findUnique({
      where: { id: lessonId },
      include: {
        module: {
          select: {
            courseId: true,
          },
        },
      },
    });

    if (!lesson) {
      throw new AppError('Lesson not found', 404);
    }

    const courseId = lesson.module.courseId;

    // Check if the user is enrolled in the course
    const enrollment = await prisma.enrollment.findUnique({
      where: {
        studentId_courseId: {
          studentId: req.user.id,
          courseId,
        },
      },
    });

    if (!enrollment) {
      throw new AppError('You must be enrolled in this course to mark lessons as completed', 403);
    }

    // Upsert lesson progress
    await prisma.lessonProgress.upsert({
      where: {
        enrollmentId_lessonId: {
          enrollmentId: enrollment.id,
          lessonId,
        },
      },
      update: {
        completed: true,
        completedAt: new Date(),
      },
      create: {
        enrollmentId: enrollment.id,
        lessonId,
        completed: true,
        completedAt: new Date(),
      },
    });

    // Count total lessons in the course
    const totalLessons = await prisma.lesson.count({
      where: {
        module: {
          courseId,
        },
      },
    });

    // Count completed lessons in this enrollment
    const completedLessons = await prisma.lessonProgress.count({
      where: {
        enrollmentId: enrollment.id,
        completed: true,
      },
    });

    // Calculate progress percentage
    const progressPercent = totalLessons > 0 ? parseFloat(((completedLessons / totalLessons) * 100).toFixed(2)) : 0;

    // Update enrollment progress
    const updatedEnrollment = await prisma.enrollment.update({
      where: { id: enrollment.id },
      data: {
        progress: progressPercent,
      },
    });

    res.status(200).json({
      status: 'success',
      data: {
        progress: progressPercent,
        completedLessonsCount: completedLessons,
        totalLessonsCount: totalLessons,
        enrollment: updatedEnrollment,
      },
    });
  } catch (error) {
    next(error);
  }
};
