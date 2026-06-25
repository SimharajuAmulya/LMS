import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Starting database seeding...');

  // 1. Clean Database (order matters for foreign key constraints)
  console.log('Cleaning existing database records...');
  await prisma.quizSubmission.deleteMany();
  await prisma.lessonProgress.deleteMany();
  await prisma.enrollment.deleteMany();
  await prisma.quizQuestion.deleteMany();
  await prisma.quiz.deleteMany();
  await prisma.lesson.deleteMany();
  await prisma.module.deleteMany();
  await prisma.course.deleteMany();
  await prisma.user.deleteMany();

  // 2. Create Users
  console.log('Creating users...');
  const hashedPassword = await bcrypt.hash('password123', 10);

  const instructor = await prisma.user.create({
    data: {
      email: 'instructor@lms.com',
      password: hashedPassword,
      name: 'Dr. Sarah Jenkins',
      role: 'INSTRUCTOR',
    },
  });

  const student = await prisma.user.create({
    data: {
      email: 'student@lms.com',
      password: hashedPassword,
      name: 'Alex Cooper',
      role: 'STUDENT',
    },
  });

  const admin = await prisma.user.create({
    data: {
      email: 'admin@lms.com',
      password: hashedPassword,
      name: 'System Administrator',
      role: 'ADMIN',
    },
  });

  console.log(`Created users:
  - Instructor: ${instructor.email}
  - Student: ${student.email}
  - Admin: ${admin.email}`);

  // 3. Create Course 1: React & TypeScript
  console.log('Creating Course: Introduction to React & TypeScript...');
  const course1 = await prisma.course.create({
    data: {
      title: 'Introduction to React & TypeScript',
      description: 'Master the fundamentals of React with TypeScript, from custom components to state management and type safety.',
      bannerUrl: 'https://images.unsplash.com/photo-1633356122544-f134324a6cee?w=800&auto=format&fit=crop',
      instructorId: instructor.id,
    },
  });

  // Modules for Course 1
  const c1m1 = await prisma.module.create({
    data: {
      title: 'Getting Started',
      description: 'Introduction to Vite, JSX, and TypeScript configurations',
      order: 1,
      courseId: course1.id,
    },
  });

  const c1m2 = await prisma.module.create({
    data: {
      title: 'React State & Hooks',
      description: 'Deep dive into state hooks and components lifecycle',
      order: 2,
      courseId: course1.id,
    },
  });

  // Lessons for Course 1, Module 1
  await prisma.lesson.create({
    data: {
      title: 'Introduction to React & Vite',
      content: `### Getting Started with React
React is a JavaScript library for building user interfaces. It is component-based and declarative.
In this lesson, we cover:
1. Virtual DOM concepts
2. Declaring JSX templates
3. Setting up React with Vite:
\`\`\`bash
npm create vite@latest my-app -- --template react-ts
\`\`\`
`,
      videoUrl: 'https://www.w3schools.com/html/mov_bbb.mp4',
      duration: 12,
      order: 1,
      moduleId: c1m1.id,
    },
  });

  await prisma.lesson.create({
    data: {
      title: 'TypeScript Basics for React',
      content: `### Typing Props and State in React
TypeScript adds static typing to JavaScript. Typing React components ensures safety.
For example, to type props:
\`\`\`typescript
interface ButtonProps {
  label: string;
  onClick: () => void;
  disabled?: boolean;
}

export const Button = ({ label, onClick, disabled = false }: ButtonProps) => {
  return <button onClick={onClick} disabled={disabled}>{label}</button>;
}
\`\`\`
`,
      duration: 18,
      order: 2,
      moduleId: c1m1.id,
    },
  });

  // Lessons for Course 1, Module 2
  await prisma.lesson.create({
    data: {
      title: 'State management using useState',
      content: `### Managing Component State
The \`useState\` hook allows React functional components to hold state.
\`\`\`typescript
import { useState } from 'react';

export const Counter = () => {
  const [count, setCount] = useState<number>(0);
  return (
    <button onClick={() => setCount(c => c + 1)}>
      Count is {count}
    </button>
  );
};
\`\`\`
`,
      duration: 15,
      order: 1,
      moduleId: c1m2.id,
    },
  });

  // Quiz for Course 1, Module 2
  const quiz1 = await prisma.quiz.create({
    data: {
      title: 'React Hook Essentials Quiz',
      passingScore: 70,
      moduleId: c1m2.id,
    },
  });

  await prisma.quizQuestion.create({
    data: {
      quizId: quiz1.id,
      questionText: 'Which React hook is used to perform side effects in functional components?',
      options: JSON.stringify(['useState', 'useContext', 'useEffect', 'useRef']),
      correctOption: 2, // useEffect
    },
  });

  await prisma.quizQuestion.create({
    data: {
      quizId: quiz1.id,
      questionText: 'How do you initialize a React state variable in a functional component?',
      options: JSON.stringify(['this.state = {}', 'const [state, setState] = useState(initial)', 'state.set()', 'useHookState()']),
      correctOption: 1, // const [state, setState] = useState(initial)
    },
  });

  await prisma.quizQuestion.create({
    data: {
      quizId: quiz1.id,
      questionText: 'Which type annotation is best suited for typing a React functional component?',
      options: JSON.stringify(['React.FC or React.ReactNode', 'React.Component', 'function Component: string', 'React.Element']),
      correctOption: 0, // React.FC
    },
  });

  // 4. Create Course 2: Backend Development with Node/Express
  console.log('Creating Course: Backend Development with Node.js & Express...');
  const course2 = await prisma.course.create({
    data: {
      title: 'Backend Development with Node.js & Express',
      description: 'Learn to build professional-grade scalable REST APIs using Node, Express, TypeScript, and database ORMs.',
      bannerUrl: 'https://images.unsplash.com/photo-1517694712202-14dd9538aa97?w=800&auto=format&fit=crop',
      instructorId: instructor.id,
    },
  });

  const c2m1 = await prisma.module.create({
    data: {
      title: 'REST API Concepts',
      description: 'Understanding routes, controller design patterns, and Express middlewares',
      order: 1,
      courseId: course2.id,
    },
  });

  await prisma.lesson.create({
    data: {
      title: 'HTTP Methods and Express Routes',
      content: `### Understanding HTTP Methods
REST APIs communicate using HTTP protocols. The basic methods are:
- **GET**: Retrieve resource
- **POST**: Create resource
- **PUT**: Fully replace resource
- **PATCH**: Partially modify resource
- **DELETE**: Remove resource

Setting up routes in Express:
\`\`\`typescript
import { Router } from 'express';
const router = Router();

router.get('/health', (req, res) => res.send('OK'));
\`\`\`
`,
      duration: 20,
      order: 1,
      moduleId: c2m1.id,
    },
  });

  console.log('🌱 Database seeded successfully!');
}

main()
  .catch((e) => {
    console.error('❌ Error during seeding:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
