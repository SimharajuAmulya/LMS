import app from '../src/app';
import axios from 'axios';
import { Server } from 'http';

const TEST_PORT = 5005;
const API_URL = `http://localhost:${TEST_PORT}/api`;

async function runTests() {
  console.log('🧪 Starting LMS API integration tests...');

  // Boot server on testing port
  const server = await new Promise<Server>((resolve) => {
    const s = app.listen(TEST_PORT, () => {
      console.log(`Test server running on port ${TEST_PORT}`);
      resolve(s);
    });
  });

  try {
    // 1. Health check
    console.log('\n1. Testing health check...');
    const healthRes = await axios.get(`${API_URL}/health`);
    console.log('Health check response:', healthRes.data);
    if (healthRes.data.status !== 'ok') throw new Error('Health check failed');

    // 2. Register user
    console.log('\n2. Testing user registration...');
    const email = `test-student-${Date.now()}@lms.com`;
    const regRes = await axios.post(`${API_URL}/auth/register`, {
      email,
      password: 'password123',
      name: 'Integration Test Student',
      role: 'STUDENT'
    });
    console.log('Register response status:', regRes.status);
    if (!regRes.data.data.token) throw new Error('Registration failed to return token');

    // 3. Login user
    console.log('\n3. Testing user login...');
    const loginRes = await axios.post(`${API_URL}/auth/login`, {
      email,
      password: 'password123'
    });
    const token = loginRes.data.data.token;
    console.log('Login successful, token acquired.');

    const client = axios.create({
      headers: { Authorization: `Bearer ${token}` }
    });

    // 4. Get courses
    console.log('\n4. Testing course fetching...');
    const coursesRes = await axios.get(`${API_URL}/courses`);
    const courses = coursesRes.data.data.courses;
    console.log(`Fetched ${courses.length} courses.`);

    const reactCourse = courses.find((c: any) => c.title.includes('React'));
    if (!reactCourse) throw new Error('Seeded React course not found');
    console.log(`Found React Course ID: ${reactCourse.id}`);

    // 5. Enroll in course
    console.log('\n5. Testing course enrollment...');
    const enrollRes = await client.post(`${API_URL}/enrollments`, {
      courseId: reactCourse.id
    });
    console.log('Enrollment response status:', enrollRes.status);
    if (enrollRes.data.data.enrollment.courseId !== reactCourse.id) {
      throw new Error('Enrollment failed, incorrect course ID returned');
    }

    // 6. Fetch course detail and confirm progress is 0%
    console.log('\n6. Testing course details fetching (authenticated)...');
    const detailRes = await client.get(`${API_URL}/courses/${reactCourse.id}`);
    const detail = detailRes.data.data;
    console.log('Enrollment progress:', detail.enrollment.progress);
    if (detail.enrollment.progress !== 0) throw new Error('Initial progress should be 0%');

    // Find lesson to complete
    const module1 = detail.course.modules.find((m: any) => m.title.includes('Getting Started'));
    if (!module1) throw new Error('Module "Getting Started" not found');
    const lesson1 = module1.lessons.find((l: any) => l.title.includes('Introduction to React'));
    if (!lesson1) throw new Error('Lesson "Introduction to React" not found');
    console.log(`Found Lesson ID: ${lesson1.id} ("${lesson1.title}")`);

    // 7. Complete lesson and check updated progress
    console.log('\n7. Testing lesson completion...');
    const completeRes = await client.post(`${API_URL}/enrollments/lessons/${lesson1.id}/complete`);
    console.log('Complete lesson response:', completeRes.data.data);
    const updatedProgress = completeRes.data.data.progress;
    if (updatedProgress <= 0) throw new Error('Progress should be greater than 0 after completing a lesson');
    console.log(`New progress: ${updatedProgress}%`);

    // 8. Fetch quiz and check cheating protection
    console.log('\n8. Testing quiz fetching and cheating protection...');
    const module2 = detail.course.modules.find((m: any) => m.title.includes('React State'));
    if (!module2) throw new Error('Module "React State" not found');
    const quiz1 = module2.quizzes[0];
    if (!quiz1) throw new Error('Quiz not found in module');
    console.log(`Found Quiz ID: ${quiz1.id} ("${quiz1.title}")`);

    const quizRes = await client.get(`${API_URL}/quizzes/${quiz1.id}`);
    const quizData = quizRes.data.data.quiz;
    console.log(`Fetched Quiz questions: ${quizData.questions.length}`);

    // Verify that none of the questions have 'correctOption' field (cheating check)
    const cheatingCheck = quizData.questions.some((q: any) => 'correctOption' in q);
    if (cheatingCheck) {
      throw new Error('SECURITY VIOLATION: Quiz endpoint exposes correctOption to student!');
    }
    console.log('Cheating protection active: correctOption is hidden from student API responses.');

    // 9. Submit quiz answers and score
    console.log('\n9. Testing quiz submission and grading...');
    // Seed quiz answers:
    // Q1 correct option is 2 (useEffect)
    // Q2 correct option is 1 (const [state, setState] = useState(initial))
    // Q3 correct option is 0 (React.FC)
    const submitRes = await client.post(`${API_URL}/quizzes/${quiz1.id}/submit`, {
      answers: [2, 1, 0]
    });
    console.log('Submission result:', submitRes.data.data);
    if (submitRes.data.data.score !== 100) throw new Error('Quiz scoring failed, expected 100%');
    if (!submitRes.data.data.passed) throw new Error('Quiz scoring failed, should have passed');
    console.log('Quiz grading works perfectly!');

    console.log('\n===============================================');
    console.log(' 🎉 API INTEGRATION TESTS PASSED SUCCESSFULLY! 🎉');
    console.log('===============================================');

  } catch (error: any) {
    console.error('\n❌ Test failed with error:', error.message);
    if (error.response) {
      console.error('Response details:', error.response.status, error.response.data);
    }
    process.exitCode = 1;
  } finally {
    // Close server
    console.log('\nShutting down test server...');
    server.close(() => {
      console.log('Test server closed.');
      process.exit();
    });
  }
}

runTests();
