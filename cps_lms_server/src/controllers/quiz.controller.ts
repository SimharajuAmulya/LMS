import { Response, NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../prisma';
import { AppError } from '../middlewares/error';
import { AuthenticatedRequest } from '../middlewares/auth';

// Validation Schemas
const createQuizSchema = z.object({
  title: z.string().min(1, 'Quiz title is required'),
  passingScore: z.number().int().min(0).max(100, 'Passing score must be between 0 and 100'),
  moduleId: z.string().uuid('Invalid Module ID'),
  questions: z.array(
    z.object({
      questionText: z.string().min(1, 'Question text is required'),
      options: z.array(z.string()).min(2, 'At least 2 options are required'),
      correctOption: z.number().int().nonnegative('Correct option index must be non-negative'),
    })
  ).min(1, 'Quiz must have at least one question'),
});

const submitQuizSchema = z.object({
  answers: z.array(z.number().int().nonnegative('Answers must be non-negative integer indexes')),
});

// Controllers
export const createQuiz = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }

    const validationResult = createQuizSchema.safeParse(req.body);
    if (!validationResult.success) {
      const errorMsg = validationResult.error.errors.map(e => e.message).join(', ');
      throw new AppError(errorMsg, 400);
    }

    const { title, passingScore, moduleId, questions } = validationResult.data;

    // Check module owner
    const targetModule = await prisma.module.findUnique({
      where: { id: moduleId },
      include: { course: true },
    });

    if (!targetModule) {
      throw new AppError('Module not found', 404);
    }

    if (targetModule.course.instructorId !== req.user.id && req.user.role !== 'ADMIN') {
      throw new AppError('You do not have permission to add quizzes to this course', 403);
    }

    // Use transaction to create quiz and its questions
    const newQuiz = await prisma.$transaction(async (tx) => {
      const quiz = await tx.quiz.create({
        data: {
          title,
          passingScore,
          moduleId,
        },
      });

      const questionPromises = questions.map((q) => {
        // Validate correctOption index fits in options array
        if (q.correctOption >= q.options.length) {
          throw new AppError(`Correct option index (${q.correctOption}) exceeds options range for question: "${q.questionText}"`, 400);
        }

        return tx.quizQuestion.create({
          data: {
            quizId: quiz.id,
            questionText: q.questionText,
            options: JSON.stringify(q.options),
            correctOption: q.correctOption,
          },
        });
      });

      await Promise.all(questionPromises);

      return tx.quiz.findUnique({
        where: { id: quiz.id },
        include: { questions: true },
      });
    });

    res.status(201).json({
      status: 'success',
      data: {
        quiz: newQuiz,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getQuizById = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { id } = req.params as { id: string };
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }

    const quiz = await prisma.quiz.findUnique({
      where: { id },
      include: {
        questions: true,
        module: {
          select: {
            courseId: true,
          },
        },
      },
    });

    if (!quiz) {
      throw new AppError('Quiz not found', 404);
    }

    const courseId = quiz.module.courseId;

    // Check if student is enrolled (unless instructor/admin)
    const isInstructorOrAdmin = req.user.role === 'INSTRUCTOR' || req.user.role === 'ADMIN';
    if (!isInstructorOrAdmin) {
      const enrollment = await prisma.enrollment.findUnique({
        where: {
          studentId_courseId: {
            studentId: req.user.id,
            courseId,
          },
        },
      });

      if (!enrollment) {
        throw new AppError('You must be enrolled in this course to access the quiz', 403);
      }
    }

    // Process questions
    const processedQuestions = quiz.questions.map((q) => {
      const parsedOptions = JSON.parse(q.options) as string[];
      return {
        id: q.id,
        questionText: q.questionText,
        options: parsedOptions,
        // CRITICAL: Omit the correctOption field if the requester is a student to prevent cheating
        ...(isInstructorOrAdmin ? { correctOption: q.correctOption } : {}),
      };
    });

    res.status(200).json({
      status: 'success',
      data: {
        quiz: {
          id: quiz.id,
          title: quiz.title,
          passingScore: quiz.passingScore,
          moduleId: quiz.moduleId,
          questions: processedQuestions,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

export const submitQuiz = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { id } = req.params as { id: string };
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }

    const validationResult = submitQuizSchema.safeParse(req.body);
    if (!validationResult.success) {
      const errorMsg = validationResult.error.errors.map(e => e.message).join(', ');
      throw new AppError(errorMsg, 400);
    }

    const { answers } = validationResult.data;

    // Get the quiz with questions
    const quiz = await prisma.quiz.findUnique({
      where: { id },
      include: {
        questions: true,
        module: {
          select: {
            courseId: true,
          },
        },
      },
    });

    if (!quiz) {
      throw new AppError('Quiz not found', 404);
    }

    const courseId = quiz.module.courseId;

    // Check enrollment
    const enrollment = await prisma.enrollment.findUnique({
      where: {
        studentId_courseId: {
          studentId: req.user.id,
          courseId,
        },
      },
    });

    if (!enrollment) {
      throw new AppError('You must be enrolled in this course to submit this quiz', 403);
    }

    if (answers.length !== quiz.questions.length) {
      throw new AppError(`Answer count mismatch. Expected ${quiz.questions.length} answers, received ${answers.length}`, 400);
    }

    // Evaluate answers
    let correctCount = 0;
    const questionsFeedback = quiz.questions.map((q, idx) => {
      const isCorrect = answers[idx] === q.correctOption;
      if (isCorrect) {
        correctCount++;
      }
      return {
        questionId: q.id,
        questionText: q.questionText,
        yourAnswer: answers[idx],
        correctAnswer: q.correctOption,
        isCorrect,
      };
    });

    const scorePercentage = Math.round((correctCount / quiz.questions.length) * 100);
    const passed = scorePercentage >= quiz.passingScore;

    // Save submission
    const submission = await prisma.quizSubmission.create({
      data: {
        enrollmentId: enrollment.id,
        quizId: quiz.id,
        studentId: req.user.id,
        score: scorePercentage,
        passed,
        answers: JSON.stringify(answers),
      },
    });

    res.status(200).json({
      status: 'success',
      data: {
        score: scorePercentage,
        passed,
        passingScore: quiz.passingScore,
        correctCount,
        totalQuestions: quiz.questions.length,
        submissionId: submission.id,
        feedback: questionsFeedback,
      },
    });
  } catch (error) {
    next(error);
  }
};
