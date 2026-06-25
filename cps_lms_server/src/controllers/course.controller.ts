import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../prisma';
import { AppError } from '../middlewares/error';
import { AuthenticatedRequest } from '../middlewares/auth';

// Validation Schemas
const courseSchema = z.object({
  title: z.string().min(1, 'Course title is required'),
  description: z.string().min(1, 'Course description is required'),
  bannerUrl: z.string().url('Invalid banner URL').optional().or(z.literal('')),
});

const moduleSchema = z.object({
  title: z.string().min(1, 'Module title is required'),
  description: z.string().optional(),
  order: z.number().int().nonnegative('Order must be a positive integer'),
  courseId: z.string().uuid('Invalid Course ID'),
});

const lessonSchema = z.object({
  title: z.string().min(1, 'Lesson title is required'),
  content: z.string().min(1, 'Lesson content is required'),
  videoUrl: z.string().url('Invalid video URL').optional().or(z.literal('')),
  duration: z.number().int().positive('Duration must be a positive number of minutes'),
  order: z.number().int().nonnegative('Order must be a positive integer'),
  moduleId: z.string().uuid('Invalid Module ID'),
});

// Controllers
export const getCourses = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { search } = req.query;

    const whereClause: any = {};
    if (search && typeof search === 'string') {
      whereClause.OR = [
        { title: { contains: search } },
        { description: { contains: search } },
      ];
    }

    const courses = await prisma.course.findMany({
      where: whereClause,
      include: {
        instructor: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        _count: {
          select: {
            modules: true,
            enrollments: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    res.status(200).json({
      status: 'success',
      data: {
        courses,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getCourseById = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { id } = req.params as { id: string };

    const course = await prisma.course.findUnique({
      where: { id },
      include: {
        instructor: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        modules: {
          orderBy: {
            order: 'asc',
          },
          include: {
            lessons: {
              orderBy: {
                order: 'asc',
              },
            },
            quizzes: {
              select: {
                id: true,
                title: true,
                passingScore: true,
                _count: {
                  select: {
                    questions: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!course) {
      throw new AppError('Course not found', 404);
    }

    // Check if the user is enrolled in this course to return progress
    const enrollment = req.user
      ? await prisma.enrollment.findUnique({
          where: {
            studentId_courseId: {
              studentId: req.user.id,
              courseId: id,
            },
          },
          include: {
            lessonProgress: {
              select: {
                lessonId: true,
                completed: true,
              },
            },
            submissions: {
              select: {
                quizId: true,
                score: true,
                passed: true,
              },
            },
          },
        })
      : null;

    res.status(200).json({
      status: 'success',
      data: {
        course,
        enrollment: enrollment ? {
          id: enrollment.id,
          progress: enrollment.progress,
          enrolledAt: enrollment.enrolledAt,
          completedLessons: enrollment.lessonProgress.filter(lp => lp.completed).map(lp => lp.lessonId),
          quizScores: enrollment.submissions,
        } : null,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const createCourse = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }

    const validationResult = courseSchema.safeParse(req.body);
    if (!validationResult.success) {
      const errorMsg = validationResult.error.errors.map(e => e.message).join(', ');
      throw new AppError(errorMsg, 400);
    }

    const { title, description, bannerUrl } = validationResult.data;

    const course = await prisma.course.create({
      data: {
        title,
        description,
        bannerUrl: bannerUrl || null,
        instructorId: req.user.id,
      },
      include: {
        instructor: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    res.status(201).json({
      status: 'success',
      data: {
        course,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const updateCourse = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { id } = req.params as { id: string };
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }

    const validationResult = courseSchema.safeParse(req.body);
    if (!validationResult.success) {
      const errorMsg = validationResult.error.errors.map(e => e.message).join(', ');
      throw new AppError(errorMsg, 400);
    }

    const course = await prisma.course.findUnique({
      where: { id },
    });

    if (!course) {
      throw new AppError('Course not found', 404);
    }

    // Only creator instructor or admin can update course
    if (course.instructorId !== req.user.id && req.user.role !== 'ADMIN') {
      throw new AppError('You do not have permission to edit this course', 403);
    }

    const { title, description, bannerUrl } = validationResult.data;

    const updatedCourse = await prisma.course.update({
      where: { id },
      data: {
        title,
        description,
        bannerUrl: bannerUrl || null,
      },
    });

    res.status(200).json({
      status: 'success',
      data: {
        course: updatedCourse,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const deleteCourse = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { id } = req.params as { id: string };
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }

    const course = await prisma.course.findUnique({
      where: { id },
    });

    if (!course) {
      throw new AppError('Course not found', 404);
    }

    if (course.instructorId !== req.user.id && req.user.role !== 'ADMIN') {
      throw new AppError('You do not have permission to delete this course', 403);
    }

    await prisma.course.delete({
      where: { id },
    });

    res.status(200).json({
      status: 'success',
      message: 'Course deleted successfully',
    });
  } catch (error) {
    next(error);
  }
};

export const createModule = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }

    const validationResult = moduleSchema.safeParse(req.body);
    if (!validationResult.success) {
      const errorMsg = validationResult.error.errors.map(e => e.message).join(', ');
      throw new AppError(errorMsg, 400);
    }

    const { title, description, order, courseId } = validationResult.data;

    const course = await prisma.course.findUnique({
      where: { id: courseId },
    });

    if (!course) {
      throw new AppError('Course not found', 404);
    }

    if (course.instructorId !== req.user.id && req.user.role !== 'ADMIN') {
      throw new AppError('You do not have permission to add modules to this course', 403);
    }

    const newModule = await prisma.module.create({
      data: {
        title,
        description: description || null,
        order,
        courseId,
      },
    });

    res.status(201).json({
      status: 'success',
      data: {
        module: newModule,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const createLesson = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }

    const validationResult = lessonSchema.safeParse(req.body);
    if (!validationResult.success) {
      const errorMsg = validationResult.error.errors.map(e => e.message).join(', ');
      throw new AppError(errorMsg, 400);
    }

    const { title, content, videoUrl, duration, order, moduleId } = validationResult.data;

    const targetModule = await prisma.module.findUnique({
      where: { id: moduleId },
      include: { course: true },
    });

    if (!targetModule) {
      throw new AppError('Module not found', 404);
    }

    if (targetModule.course.instructorId !== req.user.id && req.user.role !== 'ADMIN') {
      throw new AppError('You do not have permission to add lessons to this course', 403);
    }

    const lesson = await prisma.lesson.create({
      data: {
        title,
        content,
        videoUrl: videoUrl || null,
        duration,
        order,
        moduleId,
      },
    });

    // Update progress calculation for all enrolled students
    // A new lesson means overall progress denominator increases.
    // We should trigger progress updates, which we'll handle gracefully when students complete them.

    res.status(201).json({
      status: 'success',
      data: {
        lesson,
      },
    });
  } catch (error) {
    next(error);
  }
};
