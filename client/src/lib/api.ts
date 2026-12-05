import { ApiError } from './http-error';
import {
  DEMO_READ_ONLY_CODE,
  isClientDemoMode,
  notifyDemoReadOnly,
  withAppBasePath,
  type DemoRoleKey,
  type DemoShowcaseAccount,
} from './demo-mode';
const API_BASE = '/api';

let csrfToken: string | null = null;
let csrfPromise: Promise<string | null> | null = null;

async function getCsrfToken() {
  if (csrfToken) return csrfToken;
  if (csrfPromise) return csrfPromise;

  csrfPromise = (async () => {
    try {
      const res = await window.fetch(withAppBasePath(`${API_BASE}/csrf-token`), { credentials: 'include' });
      if (res.ok) {
        const data = await res.json();
        // Server returns { csrfToken: '...' } — read the correct field
        csrfToken = data.csrfToken ?? data.token ?? null;
        return csrfToken;
      }
    } catch (err) {
      console.warn("Failed to fetch CSRF token");
    } finally {
      csrfPromise = null;
    }
    return null;
  })();

  return csrfPromise;
}

export async function refreshCsrfToken() {
  csrfToken = null;
  return await getCsrfToken();
}

export const uploadApi = {
  async uploadQuestionImage(file: File) {
    const body = new FormData();
    body.append('image', file);
    const response = await apiFetch(`${API_BASE}/upload`, {
      method: 'POST',
      body,
      credentials: 'include',
    });
    return handleResponse<{ imageUrl: string }>(response);
  },
};

export async function apiFetch(url: string, options: RequestInit = {}) {
  const method = options.method || 'GET';
  const resolvedUrl = withAppBasePath(url);
  const demoHeader = isClientDemoMode() ? { 'x-quizmaster-demo': '1' } : undefined;
  
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method.toUpperCase())) {
    const token = await getCsrfToken();
    if (token || demoHeader) {
      options.headers = {
        ...options.headers,
        ...(demoHeader || {}),
        ...(token ? { 'x-csrf-token': token } : {}),
      };
    }
  } else if (demoHeader) {
    options.headers = {
      ...options.headers,
      ...demoHeader,
    };
  }
  
  let response = await window.fetch(resolvedUrl, options);

  // Automatically retry once if CSRF token is invalid, or notify if Demo Read-Only
  if (response.status === 403) {
    const clonedResponse = response.clone();
    try {
      const errorData = await clonedResponse.json();
      if (errorData.code === DEMO_READ_ONLY_CODE) {
        notifyDemoReadOnly(errorData.message);
      } else if (errorData.message === "invalid csrf token") {
        console.warn("CSRF Token invalid, refreshing and retrying...");
        csrfToken = null; // Clear global token
        csrfPromise = null; // Clear global promise lock
        const newToken = await getCsrfToken();
        if (newToken) {
          const newHeaders = {
            ...(options.headers || {}),
            'x-csrf-token': newToken
          };
          response = await window.fetch(resolvedUrl, {
            ...options,
            headers: newHeaders
          });
        }
      }
    } catch (e) {
      // Ignored
    }
  }

  return response;
}

export interface DeploymentConfig {
  mode: 'subdomain' | 'subpath';
  publicUrl: string;
  basePath: string;
  allowedOrigins: string[];
  trustProxyHops: number;
  retention: {
    enabled: boolean;
    actionLogDays: number;
    readNotificationDays: number;
    emailLogDays: number;
    passwordResetDays: number;
  };
}

export interface DeploymentStatus {
  config: DeploymentConfig;
  source: 'web-profile' | 'environment';
  runtimeChangesAllowed: boolean;
  restartRequiredForSavedChanges: boolean;
  selfRegistration?: { enabled: boolean; warnings: string[] };
  detected: Record<string, string | boolean | null>;
  checks: {
    databaseReady: boolean;
    uploadsWritable: boolean;
    sessionSecretConfigured: boolean;
    productionMode: boolean;
    httpsDetected: boolean;
    email: { host: string; port: number; secure: boolean; fromEmail: string; fromName: string; authConfigured: boolean; provider: string };
  };
  secrets: Record<string, 'configured' | 'missing'>;
  artifacts: { envText: string; nginxText: string; buildCommand: string; restartRequired: boolean };
}

export const deploymentApi = {
  async getStatus(): Promise<DeploymentStatus> {
    const response = await apiFetch(`${API_BASE}/admin/deployment/status`, { credentials: 'include' });
    return handleResponse<DeploymentStatus>(response);
  },
  async saveConfiguration(config: DeploymentConfig) {
    const response = await apiFetch(`${API_BASE}/admin/deployment/configuration`, {
      method: 'PUT',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(config),
    });
    return handleResponse<{ message: string; config: DeploymentConfig; artifacts: DeploymentStatus['artifacts']; restartRequired: boolean }>(response);
  },
  async runRetention() {
    const response = await apiFetch(`${API_BASE}/admin/deployment/retention/run`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirm: true }),
    });
    return handleResponse<{ message: string; result: Record<string, number> }>(response);
  },
};

export interface User {
  id: string;
  name: string;
  email: string;
  role: 'admin' | 'teacher' | 'student' | 'parent';
  isDemoUser?: boolean;
  classId?: string | null;
  createdAt: string;
  classNo?: string | null;
  studentNo?: number | null;
  isActive?: boolean;
  deactivatedAt?: string | null;
  phoneNumber?: string | null;
  address?: string | null;
  parentName?: string | null;
  parentRelation?: string | null;
  parentPhone?: string | null;
  parentEmail?: string | null;
  parentAddress?: string | null;
  class?: any;
  assignedCategories?: { id: string; name: string }[];
  assignedCategoryIds?: string[];
}

export interface Quiz {
  id: string;
  title: string;
  description?: string;
  category: string;
  difficulty: string;
  timeLimit?: number;
  shuffleQuestions: boolean;
  createdBy: string;
  publishedAt?: string | null;
  audienceSize?: number | null;
  status: string;
  contentType?: 'exam' | 'survey';
  createdAt: string;
  questionCount?: number;
  participantCount?: number;
  assignedClasses?: Class[];
}

export interface Question {
  id: string;
  quizId: string;
  text: string;
  type: string;
  options?: string[];
  correctAnswer?: string | null;
  config?: Record<string, any> | null;
  order: number;
  createdAt: string;
}

export interface QuizWithDetails extends Quiz {
  questions?: Question[];
  questionCount?: number;
  participantCount?: number;
}

export interface StudentResultDetail {
  result: {
    id: string;
    status: string;
    score: number;
    correctAnswers: number;
    totalQuestions: number;
    timeTaken: number;
    submittedAt: string;
  };
  quiz: {
    id: string;
    title: string;
    description?: string;
  };
  questions: Array<{
    id: string;
    text: string;
    type: string;
    options?: string[];
    correctAnswer?: string | null;
    config?: Record<string, any> | null;
    studentAnswer?: string;
    isCorrect: boolean;
  }>;
}

export interface StudentResult {
  id: string;
  studentId: string;
  quizId: string;
  status?: string;
  answers: Record<string, string>;
  score: number;
  timeTaken?: number;
  completedAt: string;
  correctAnswersCount?: number;
  correctAnswers?: number;
  totalQuestions?: number;
  quiz?: Quiz;
  quizTitle?: string;
  submittedAt: string;
  student?: User;
}

// Interface definitions for API requests
export interface CreateQuizInput {
  title: string;
  description?: string;
  category: string;
  difficulty?: string;
  timeLimit?: number;
  shuffleQuestions?: boolean;
  status?: 'draft' | 'published' | 'archived';
  contentType?: 'exam' | 'survey';
  assignedClassIds?: string[];
  questions?: Array<{
    text: string;
    type: 'multiple-choice' | 'true-false' | 'short-answer' | 'single-choice' | 'open-text' | 'rating' | 'likert';
    options?: string[];
    correctAnswer?: string | null;
    config?: Record<string, any> | null;
    order?: number;
  }>;
}

export interface UpdateQuizInput extends Partial<CreateQuizInput> {}

export interface Category {
  id: string;
  name: string;
  description?: string;
  color?: string;
  createdAt: string;
}

export interface Class {
  id: string;
  name: string;
  description?: string;
  teacherId?: string; // Legacy/Alias
  classTeacherId?: string | null;
  classTeacher?: User;
  teachers?: User[];
  teacherAssignments?: any[];
  maxStudents?: number;
  createdAt: string;
  assignedCategories?: { id: string; name: string }[];
  _count?: { students: number };
}

export interface DashboardStats {
  totalQuizzes: number;
  totalStudents: number;
  totalTeachers: number;
  totalResults: number;
  averageStudentScore: number;
}

export interface DashboardQuizOverview {
  id: string;
  title: string;
  category: string;
  createdAt: string;
  assignedStudents: number;
  participants: number;
  participationRate: number;
}

export interface ClassAnalyticsItem {
  classId: string;
  className: string;
  studentCount: number;
  participantCount: number;
  completedCount: number;
  averageScore: number;
  participationRate: number;
}

export interface StudentStats {
  completedQuizzes: number;
  averageScore: number;
  totalStudyTime: number;
  recentResults: StudentResult[];
}

export interface AIQuestion {
  text: string;
  type: 'multiple-choice' | 'single-choice' | 'open-text' | 'rating' | 'likert';
  options: string[];
  correctAnswer?: string | null;
  config?: Record<string, any> | null;
  correctAnswerIndex?: number;
}

export async function handleResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const error = await response.json().catch(() => ({ message: 'İstek başarısız oldu.' }));
    const errorMsg = error.details 
      ? `${error.message || 'Hata'} (${error.details})` 
      : (error.message || `İstek ${response.status} koduyla başarısız oldu.`);
    throw new ApiError(errorMsg, response.status);
  }
  return response.json();
}

// Auth APIs
export const authApi = {
  async register(name: string, email: string, password: string, classNo?: string, classId?: string) {
    const response = await apiFetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password, classNo, classId }),
      credentials: 'include',
    });
    return handleResponse<{ user?: User; pending?: boolean; message?: string }>(response);
  },

  async login(email: string, password: string) {
    const response = await apiFetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
      credentials: 'include',
    });
    return handleResponse<{ user: User }>(response);
  },

  async getDemoInfo() {
    const response = await apiFetch(`${API_BASE}/auth/demo-info`, {
      credentials: 'include',
    });
    return handleResponse<{
      enabled: boolean;
      basePath: string;
      readOnlyMessage: string;
      accounts: DemoShowcaseAccount[];
    }>(response);
  },

  async getRegistrationInfo() {
    const response = await apiFetch(`${API_BASE}/auth/registration-info`, {
      credentials: 'include',
    });
    return handleResponse<{ enabled: boolean; approvalRequired?: boolean }>(response);
  },

  async demoLogin(roleKey: DemoRoleKey) {
    const response = await apiFetch(`${API_BASE}/auth/demo-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roleKey }),
      credentials: 'include',
    });
    return handleResponse<{ user: User }>(response);
  },

  async logout() {
    const response = await apiFetch(`${API_BASE}/auth/logout`, {
      method: 'POST',
      credentials: 'include',
    });
    return handleResponse<{ message: string }>(response);
  },

  async forgotPassword(email: string) {
    const response = await apiFetch(`${API_BASE}/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
      credentials: 'include',
    });
    return handleResponse<{ message: string }>(response);
  },

  async resetPassword(token: string, password: string) {
    const response = await apiFetch(`${API_BASE}/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, password }),
      credentials: 'include',
    });
    return handleResponse<{ message: string }>(response);
  },

  async getCurrentUser() {
    const response = await apiFetch(`${API_BASE}/auth/me`, {
      credentials: 'include',
    });
    return handleResponse<{ user: User }>(response);
  },
  async updateProfile(profile: { name?: string; email?: string; phoneNumber?: string; address?: string }) {
    const response = await apiFetch(`${API_BASE}/auth/me`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(profile),
      credentials: 'include',
    });
    return handleResponse<{ user: User }>(response);
  },
  
  async changePassword(currentPassword: string, newPassword: string) {
    const response = await apiFetch(`${API_BASE}/auth/change-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentPassword, newPassword }),
      credentials: 'include',
    });
    return handleResponse<{ message: string }>(response);
  },
};

// User Management APIs
export const userApi = {
  async getAllUsers() {
    const response = await apiFetch(`${API_BASE}/users`, {
      credentials: 'include',
    });
    return handleResponse<{ users: User[] }>(response);
  },

  async getUser(userId: string) {
    const response = await apiFetch(`${API_BASE}/users/${userId}`, {
      credentials: 'include',
    });
    return handleResponse<{ user: User }>(response);
  },

  async createUser(data: Partial<User> & { password?: string; guardianStudentIds?: string[] }) {
    const response = await apiFetch(`${API_BASE}/users`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
      credentials: 'include',
    });
    return handleResponse<{ user: User }>(response);
  },

  async updateUser(userId: string, data: Partial<User> & { password?: string; guardianStudentIds?: string[] }) {
    const response = await apiFetch(`${API_BASE}/users/${userId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
      credentials: 'include',
    });
    return handleResponse<{ user: User }>(response);
  },

  async getPendingRegistrations() {
    const response = await apiFetch(`${API_BASE}/users/pending-registrations`, { credentials: 'include' });
    return handleResponse<{ users: Array<{ id: string; name: string; email: string; createdAt: string }> }>(response);
  },

  async approvePendingRegistration(userId: string) {
    const response = await apiFetch(`${API_BASE}/users/pending-registrations/${userId}/approve`, { method: 'POST', credentials: 'include' });
    return handleResponse<{ message: string }>(response);
  },

  async rejectPendingRegistration(userId: string) {
    const response = await apiFetch(`${API_BASE}/users/pending-registrations/${userId}/reject`, { method: 'POST', credentials: 'include' });
    return handleResponse<{ message: string }>(response);
  },

  async deleteUser(userId: string) {
    const response = await apiFetch(`${API_BASE}/users/${userId}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    return handleResponse<{ message: string }>(response);
  },

  async updateUserRole(userId: string, role: string) {
    const response = await apiFetch(`${API_BASE}/users/${userId}/role`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role }),
      credentials: 'include',
    });
    return handleResponse<{ message: string }>(response);
  },

  async assignCategoryToTeacher(teacherId: string, categoryId: string) {
    const response = await apiFetch(`${API_BASE}/users/${teacherId}/categories`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ categoryId }),
      credentials: 'include',
    });
    return handleResponse<{ message: string }>(response);
  },

  async removeCategoryFromTeacher(teacherId: string, categoryId: string) {
    const response = await apiFetch(`${API_BASE}/users/${teacherId}/categories/${categoryId}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    return handleResponse<{ message: string }>(response);
  },
};

export interface GuardianLink {
  id: string;
  guardianId: string;
  studentId: string;
  relation?: string | null;
  guardian?: User;
  student?: User;
}

export interface ParentStudent extends User {
  relation?: string | null;
}

export const parentApi = {
  async getStudents() {
    const response = await apiFetch(`${API_BASE}/parents/students`, { credentials: 'include' });
    return handleResponse<{ students: ParentStudent[] }>(response);
  },

  async getStudentOverview(studentId: string) {
    const response = await apiFetch(`${API_BASE}/parents/students/${studentId}/overview`, { credentials: 'include' });
    return handleResponse<{ student: User; results: StudentResult[]; quizzes: Array<Quiz & { completed: boolean }> }>(response);
  },

  async getResult(resultId: string) {
    const response = await apiFetch(`${API_BASE}/parents/results/${resultId}`, { credentials: 'include' });
    return handleResponse<StudentResultDetail>(response);
  },

  async getParents() {
    const response = await apiFetch(`${API_BASE}/parents`, { credentials: 'include' });
    return handleResponse<{ parents: User[] }>(response);
  },

  async getStudentGuardians(studentId: string) {
    const response = await apiFetch(`${API_BASE}/parents/student/${studentId}`, { credentials: 'include' });
    return handleResponse<{ guardians: GuardianLink[] }>(response);
  },

  async getParentStudents(guardianId: string) {
    const response = await apiFetch(`${API_BASE}/parents/guardian/${guardianId}/students`, { credentials: 'include' });
    return handleResponse<{ students: GuardianLink[] }>(response);
  },

  async syncParentStudents(guardianId: string, studentIds: string[]) {
    const response = await apiFetch(`${API_BASE}/parents/guardian/${guardianId}/students`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ studentIds }), credentials: 'include',
    });
    return handleResponse<{ students: GuardianLink[] }>(response);
  },

  async createParent(data: { name: string; email: string; password: string; phoneNumber: string; address: string; studentId: string; relation: 'Anne' | 'Baba' | 'Diğer' }) {
    const response = await apiFetch(`${API_BASE}/parents`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data), credentials: 'include',
    });
    return handleResponse<{ parent: User }>(response);
  },

  async linkParent(data: { guardianId: string; studentId: string; relation: 'Anne' | 'Baba' | 'Diğer' }) {
    const response = await apiFetch(`${API_BASE}/parents/link`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data), credentials: 'include',
    });
    return handleResponse<{ link: GuardianLink }>(response);
  },

  async unlinkParent(guardianId: string, studentId: string) {
    const response = await apiFetch(`${API_BASE}/parents/link/${guardianId}/${studentId}`, {
      method: 'DELETE', credentials: 'include',
    });
    return handleResponse<{ message: string }>(response);
  },

  async updateParent(guardianId: string, data: { name: string; email: string; phoneNumber: string; address: string }) {
    const response = await apiFetch(`${API_BASE}/parents/guardian/${guardianId}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data), credentials: 'include',
    });
    return handleResponse<{ guardian: User }>(response);
  },

  async updateRelation(guardianId: string, studentId: string, relation: 'Anne' | 'Baba' | 'Diğer') {
    const response = await apiFetch(`${API_BASE}/parents/link/${guardianId}/${studentId}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ relation }), credentials: 'include',
    });
    return handleResponse<{ link: GuardianLink }>(response);
  },
};

// Quiz APIs
export const quizApi = {
  async getAllQuizzes() {
    const response = await apiFetch(`${API_BASE}/quizzes`, {
      credentials: 'include',
    });
    return handleResponse<{ quizzes: QuizWithDetails[] }>(response);
  },

  async getAllAdminQuizzes() {
    const response = await apiFetch(`${API_BASE}/admin/quizzes`, {
      credentials: 'include',
    });
    return handleResponse<{ quizzes: QuizWithDetails[] }>(response);
  },

  async getQuiz(id: string) {
    const response = await apiFetch(`${API_BASE}/quizzes/${id}`, {
      credentials: 'include',
    });
    return handleResponse<{ quiz: Quiz; questions: Question[] }>(response);
  },

  async createQuiz(quiz: CreateQuizInput) {
    const response = await apiFetch(`${API_BASE}/quizzes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(quiz),
      credentials: 'include',
    });
    return handleResponse<{ quiz: Quiz; questions: Question[] }>(response);
  },

  async updateQuiz(id: string, quiz: UpdateQuizInput) {
    const response = await apiFetch(`${API_BASE}/quizzes/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(quiz),
      credentials: 'include',
    });
    return handleResponse<{ quiz: Quiz }>(response);
  },

  async deleteQuiz(id: string) {
    const response = await apiFetch(`${API_BASE}/quizzes/${id}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    return handleResponse<{ message: string }>(response);
  },

  async addQuestions(quizId: string, questions: Partial<Question>[]) {
    const response = await apiFetch(`${API_BASE}/quizzes/${quizId}/questions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(questions),
      credentials: 'include',
    });
    return handleResponse<{ questions: Question[] }>(response);
  },

  async getQuestionsByQuiz(quizId: string) {
    const response = await apiFetch(`${API_BASE}/quizzes/${quizId}`, {
      credentials: 'include',
    });
    const data = await handleResponse<{ quiz: Quiz; questions: Question[] }>(response);
    return data.questions;
  },

  // Student quiz endpoints
  async getStudentQuizzes() {
    const response = await apiFetch(`${API_BASE}/student/quizzes`, {
      credentials: 'include',
    });
    return handleResponse<{ quizzes: Quiz[] }>(response);
  },

  async startQuiz(quizId: string) {
    const response = await apiFetch(`${API_BASE}/student/quiz/${quizId}/start`, {
      method: 'POST',
      credentials: 'include',
    });
    return handleResponse<{
      resultId: string;
      quiz: { id: string; title: string; description?: string; timeLimit?: number; totalQuestions: number };
      questions: Array<{ id: string; text: string; type: string; options?: string[] }>;
      existingAnswers?: Record<string, string>;
      remainingSeconds?: number | null;
    }>(response);
  },

  async prepareQuizOffline(quizId: string) {
    const response = await apiFetch(`${API_BASE}/student/quiz/${quizId}/prepare-offline`, {
      method: 'POST',
      credentials: 'include',
    });
    return handleResponse<{
      resultId: string;
      quiz: Quiz;
      questions: Array<{ id: string; text: string; type: string; options?: string[] }>;
      existingAnswers?: Record<string, string>;
      remainingSeconds: null;
      preparedAt: string;
    }>(response);
  },

  async submitAnswer(resultId: string, questionId: string, selectedOption: string) {
    const response = await apiFetch(`${API_BASE}/student/quiz/${resultId}/answer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ questionId, selectedOption }),
      credentials: 'include',
    });
    return handleResponse<{ message: string }>(response);
  },

  async submitQuiz(resultId: string, answers?: Record<string, string>) {
    const response = await apiFetch(`${API_BASE}/student/quiz/${resultId}/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ answers }),
      credentials: 'include',
    });
    return handleResponse<{
      message: string;
      score: number;
      totalQuestions: number;
      correctAnswers: number;
      timeTaken: number;
      acceptedQueuedAnswers: boolean;
    }>(response);
  },
};

// Category APIs
export const categoryApi = {
  async getAllCategories() {
    const response = await apiFetch(`${API_BASE}/categories`, {
      credentials: 'include',
    });
    return handleResponse<Category[]>(response);
  },

  async createCategory(name: string, description?: string, color?: string) {
    const response = await apiFetch(`${API_BASE}/categories`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, description, color }),
      credentials: 'include',
    });
    return handleResponse<Category>(response);
  },

  async updateCategory(id: string, name: string, description?: string, color?: string) {
    const response = await apiFetch(`${API_BASE}/categories/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, description, color }),
      credentials: 'include',
    });
    return handleResponse<Category>(response);
  },

  async deleteCategory(id: string) {
    const response = await apiFetch(`${API_BASE}/categories/${id}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    return handleResponse<{ message: string }>(response);
  },
};

// AI APIs
export const aiApi = {
  async generateQuestions(
    topic: string, 
    count: number = 3, 
    difficulty: string = "medium", 
    model: string = "gemini-3.8-flash",
    customBaseUrl?: string,
    customApiKey?: string,
    contentType: 'exam' | 'survey' = 'exam'
  ) {
    const response = await apiFetch(`${API_BASE}/ai/generate-questions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ 
        topic, 
        count, 
        difficulty, 
        model,
        customBaseUrl,
        customApiKey,
        contentType
      }),
      credentials: 'include',
    });
    return handleResponse<{ questions: AIQuestion[] }>(response);
  },

  async testAIConfig(config: { baseUrl?: string; apiKey?: string; model?: string }) {
    const response = await apiFetch(`${API_BASE}/ai/test-config`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(config),
      credentials: 'include',
    });
    return handleResponse<{ success: boolean; message: string; details?: string }>(response);
  }
};

// Result APIs
export const resultApi = {
  async getFilteredResults(filters: { quizId?: string; categoryId?: string; classId?: string; studentId?: string; teacherId?: string } = {}) {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value && value !== "all") params.set(key, value);
    });
    const response = await apiFetch(`${API_BASE}/results${params.size ? `?${params.toString()}` : ""}`, {
      credentials: 'include',
    });
    return handleResponse<{ results: StudentResult[] }>(response);
  },
  async getStudentResults(studentId?: string) {
    const url = studentId ? `${API_BASE}/student/results?studentId=${studentId}` : `${API_BASE}/student/results`;
    const response = await apiFetch(url, {
      credentials: 'include',
    });
    return handleResponse<{ results: StudentResult[] }>(response);
  },

  async getResultDetail(resultId: string) {
    const response = await apiFetch(`${API_BASE}/student/results/${resultId}`, {
      credentials: 'include',
    });
    return handleResponse<{
      result: { id: string; status: string; score: number; correctAnswers: number; totalQuestions: number; timeTaken: number; submittedAt: string };
      quiz: { id: string; title: string; description?: string };
      questions: Array<{
        id: string;
        text: string;
        type: string;
        options?: string[];
        correctAnswer?: string | null;
    config?: Record<string, any> | null;
        studentAnswer?: string;
        isCorrect: boolean;
      }>;
    }>(response);
  },

  async getQuizResults(quizId: string) {
    const response = await apiFetch(`${API_BASE}/results/quiz/${quizId}`, {
      credentials: 'include',
    });
    return handleResponse<{ results: StudentResult[] }>(response);
  },
};

// Dashboard APIs
export const dashboardApi = {
  async getAdminStats() {
    const response = await apiFetch(`${API_BASE}/dashboard/stats`, {
      credentials: 'include',
    });
    return handleResponse<{ stats: DashboardStats }>(response);
  },
  async getTeacherStats() {
    const response = await apiFetch(`${API_BASE}/dashboard/stats`, {
      credentials: 'include',
    });
    return handleResponse<{ stats: DashboardStats }>(response);
  },
  async getOverview() {
    const response = await apiFetch(`${API_BASE}/dashboard/overview`, { credentials: 'include' });
    return handleResponse<{ recentQuizzes: DashboardQuizOverview[] }>(response);
  },
};

export const analyticsApi = {
  async getClassAnalytics(filters: { classId?: string; startDate?: string; endDate?: string } = {}) {
    const params = new URLSearchParams();
    if (filters.classId && filters.classId !== 'all') params.set('classId', filters.classId);
    if (filters.startDate) params.set('startDate', filters.startDate);
    if (filters.endDate) params.set('endDate', filters.endDate);
    const query = params.toString();
    const response = await apiFetch(`${API_BASE}/analytics/classes${query ? `?${query}` : ''}`, {
      credentials: 'include',
    });
    return handleResponse<{
      classes: ClassAnalyticsItem[];
      filters: { classId: string | null; startDate: string; endDate: string };
    }>(response);
  },
};

// Class APIs
export const classApi = {
  async getAllClasses() {
    const response = await apiFetch(`${API_BASE}/classes`, {
      credentials: 'include',
    });
    return handleResponse<{ classes: Class[] }>(response);
  },

  async getTeacherClasses() {
    const response = await apiFetch(`${API_BASE}/classes`, {
      credentials: 'include',
    });
    return handleResponse<{ classes: Class[] }>(response);
  },

  async getClass(id: string) {
    const response = await apiFetch(`${API_BASE}/classes/${id}`, {
      credentials: 'include',
    });
    return handleResponse<{ class: Class; students: User[] }>(response);
  },

  async createClass(classData: { name: string; description?: string; teacherId?: string; classTeacherId?: string; maxStudents?: number }) {
    const response = await apiFetch(`${API_BASE}/classes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(classData),
      credentials: 'include',
    });
    return handleResponse<Class>(response);
  },

  async updateClass(classId: string, classData: { name?: string; description?: string; classTeacherId?: string | null; maxStudents?: number }) {
    const response = await apiFetch(`${API_BASE}/classes/${classId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(classData),
      credentials: 'include',
    });
    return handleResponse<Class>(response);
  },

  async deleteClass(classId: string) {
    const response = await apiFetch(`${API_BASE}/classes/${classId}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    return handleResponse<{ message: string }>(response);
  },

  async assignTeacherToClass(classId: string, teacherId: string) {
    const response = await apiFetch(`${API_BASE}/classes/${classId}/teachers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ teacherId }),
      credentials: 'include',
    });
    return handleResponse<{ message: string }>(response);
  },

  async removeTeacherFromClass(classId: string, teacherId: string) {
    const response = await apiFetch(`${API_BASE}/classes/${classId}/teachers/${teacherId}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    return handleResponse<{ message: string }>(response);
  },

  async assignStudentToClass(classId: string, studentId: string) {
    const response = await apiFetch(`${API_BASE}/classes/${classId}/students`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ studentId }),
      credentials: 'include',
    });
    return handleResponse<{ message: string }>(response);
  },

  async removeStudentFromClass(classId: string, studentId: string) {
    const response = await apiFetch(`${API_BASE}/classes/${classId}/students/${studentId}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    return handleResponse<{ message: string }>(response);
  },

  async assignTeacherToClassWithCourse(classId: string, teacherId: string, categoryId: string) {
    const response = await apiFetch(`${API_BASE}/classes/${classId}/teachers-with-course`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ teacherId, categoryId }),
      credentials: 'include',
    });
    return handleResponse<{ message: string }>(response);
  },

  async removeTeacherFromClassWithCourse(assignmentId: string) {
    const response = await apiFetch(`${API_BASE}/classes/teacher-course/${assignmentId}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    return handleResponse<{ message: string }>(response);
  },

  async assignCategoryToClass(classId: string, categoryId: string) {
    const response = await apiFetch(`${API_BASE}/classes/${classId}/categories`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ categoryId }),
      credentials: 'include',
    });
    return handleResponse<{ message: string }>(response);
  },

  async removeCategoryFromClass(classId: string, categoryId: string) {
    const response = await apiFetch(`${API_BASE}/classes/${classId}/categories/${categoryId}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    return handleResponse<{ message: string }>(response);
  },
};

// Admin APIs
export const adminApi = {
  async getLogs(filters?: { role?: string, userId?: string, action?: string, startDate?: string, endDate?: string, page?: number, limit?: number }) {
    const params = new URLSearchParams();
    if (filters?.role) params.append('role', filters.role);
    if (filters?.userId) params.append('userId', filters.userId);
    if (filters?.action) params.append('action', filters.action);
    if (filters?.startDate) params.append('startDate', filters.startDate);
    if (filters?.endDate) params.append('endDate', filters.endDate);
    if (filters?.page) params.append('page', String(filters.page));
    if (filters?.limit) params.append('limit', String(filters.limit));

    const response = await apiFetch(`${API_BASE}/admin/logs?${params.toString()}`, {
      credentials: "include",
    });
    return handleResponse<{ logs: any[]; pagination: { page: number; limit: number; total: number; totalPages: number } }>(response);
  },
  async getLogsMe(filters?: { page?: number; limit?: number; startDate?: string }) {
    const params = new URLSearchParams();
    if (filters?.page) params.set('page', String(filters.page));
    if (filters?.limit) params.set('limit', String(filters.limit));
    if (filters?.startDate) params.set('startDate', filters.startDate);
    const response = await apiFetch(`${API_BASE}/admin/logs/me?${params}`, {
      credentials: "include",
    });
    return handleResponse<{ logs: any[]; pagination: { page: number; limit: number; total: number; totalPages: number } }>(response);
  },
  async getArchiveCandidates() {
    const response = await apiFetch(`${API_BASE}/admin/archive/preview`, { credentials: 'include' });
    return handleResponse<{ quizzes: number; results: number }>(response);
  },
  async archiveYear(academicYear: string) {
    const response = await apiFetch(`${API_BASE}/admin/archive`, {
      method: "POST",
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ academicYear }),
      credentials: "include",
    });
    return handleResponse<{ message: string, quizzesArchived: number, resultsArchived: number }>(response);
  },
  async promoteStudents(promotions: { fromClassId: string, toClassId: string | null }[]) {
    const response = await apiFetch(`${API_BASE}/admin/promote-students`, {
      method: "POST",
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ promotions }),
      credentials: "include",
    });
    return handleResponse<{ message: string, totalPromoted: number }>(response);
  },
  async getEmailLogs(filters?: { status?: string; search?: string; startDate?: string; endDate?: string; page?: number; limit?: number }) {
    const params = new URLSearchParams();
    if (filters?.status) params.append('status', filters.status);
    if (filters?.search) params.append('search', filters.search);
    if (filters?.startDate) params.append('startDate', filters.startDate);
    if (filters?.endDate) params.append('endDate', filters.endDate);
    if (filters?.page) params.append('page', String(filters.page));
    if (filters?.limit) params.append('limit', String(filters.limit));

    const response = await apiFetch(`${API_BASE}/admin/logs/emails?${params.toString()}`, {
      credentials: "include",
    });
    return handleResponse<{ emails: any[]; counts: { total: number; sent: number; pending: number; failed: number }; pagination: any }>(response);
  },
  async retryEmail(id: string) {
    const response = await apiFetch(`${API_BASE}/admin/logs/emails/${id}/retry`, {
      method: "POST",
      credentials: "include",
    });
    return handleResponse<{ message: string; email: any }>(response);
  },
  async deleteEmailLog(id: string) {
    const response = await apiFetch(`${API_BASE}/admin/logs/emails/${id}`, {
      method: "DELETE",
      credentials: "include",
    });
    return handleResponse<{ message: string }>(response);
  },
  async getPasswordResetRequests(filters?: { status?: string; search?: string; page?: number; limit?: number }) {
    const params = new URLSearchParams();
    if (filters?.status) params.set('status', filters.status);
    if (filters?.search) params.set('search', filters.search);
    if (filters?.page) params.set('page', String(filters.page));
    if (filters?.limit) params.set('limit', String(filters.limit));
    const response = await apiFetch(`${API_BASE}/admin/password-reset-requests?${params}`, { credentials: 'include' });
    return handleResponse<{ requests: any[]; counts: Record<string, number>; pagination: any }>(response);
  },
  async createPasswordResetRequest(email: string) {
    const response = await apiFetch(`${API_BASE}/admin/password-reset-requests`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }), credentials: 'include' });
    return handleResponse<{ request: any }>(response);
  },
  async createOfflinePasswordResetLink(email: string) {
    const response = await apiFetch(`${API_BASE}/admin/password-reset-requests/offline-link`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }), credentials: 'include' });
    return handleResponse<{ message: string; request: any; resetUrl: string; expiresAt: string }>(response);
  },
  async regenerateOfflinePasswordResetLink(id: string) {
    const response = await apiFetch(`${API_BASE}/admin/password-reset-requests/${id}/offline-link`, { method: 'POST', credentials: 'include' });
    return handleResponse<{ message: string; request: any; resetUrl: string; expiresAt: string }>(response);
  },
  async resendPasswordResetRequest(id: string) {
    const response = await apiFetch(`${API_BASE}/admin/password-reset-requests/${id}/resend`, { method: 'POST', credentials: 'include' });
    return handleResponse<{ message: string; request: any }>(response);
  },
  async cancelPasswordResetRequest(id: string) {
    const response = await apiFetch(`${API_BASE}/admin/password-reset-requests/${id}/cancel`, { method: 'POST', credentials: 'include' });
    return handleResponse<{ message: string }>(response);
  },
  async getSystemLogs(filters?: { search?: string; startDate?: string; endDate?: string; page?: number; limit?: number }) {
    const params = new URLSearchParams();
    if (filters?.search) params.append('search', filters.search);
    if (filters?.startDate) params.append('startDate', filters.startDate);
    if (filters?.endDate) params.append('endDate', filters.endDate);
    if (filters?.page) params.append('page', String(filters.page));
    if (filters?.limit) params.append('limit', String(filters.limit));

    const response = await apiFetch(`${API_BASE}/admin/logs/system?${params.toString()}`, {
      credentials: "include",
    });
    return handleResponse<{ logs: any[]; pagination: any }>(response);
  }
};

// Notification APIs
export const notificationApi = {
  async getNotifications(page = 1, limit = 20) {
    const response = await apiFetch(`${API_BASE}/notifications?page=${page}&limit=${limit}`, {
      credentials: "include",
    });
    return handleResponse<{ notifications: any[]; pagination: { page: number; limit: number; total: number; unread: number; totalPages: number } }>(response);
  },
  async markAsRead() {
    const response = await apiFetch(`${API_BASE}/notifications/mark-read`, {
      method: "POST",
      credentials: "include",
    });
    return handleResponse<{ success: boolean }>(response);
  },
  async getUserNotifications(page = 1, limit = 100) {
    return this.getNotifications(page, limit);
  },
  async markAllAsRead() {
    return this.markAsRead();
  },
  async deleteNotification(id: string) {
    const response = await apiFetch(`${API_BASE}/notifications/${id}`, {
      method: "DELETE",
      credentials: "include",
    });
    return handleResponse<{ success: boolean }>(response);
  },
  async getPreferences() {
    const response = await apiFetch(`${API_BASE}/notifications/preferences`, {
      credentials: "include",
    });
    return handleResponse<{ muted: boolean }>(response);
  },
  async updatePreferences(muted: boolean) {
    const response = await apiFetch(`${API_BASE}/notifications/preferences`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ muted }),
      credentials: "include",
    });
    return handleResponse<{ muted: boolean }>(response);
  }
};

// Announcement APIs
export const announcementApi = {
  async getAllAnnouncements() {
    const response = await apiFetch(`${API_BASE}/announcements`, {
      credentials: "include",
    });
    return handleResponse<{ announcements: any[] }>(response);
  },
  async createAnnouncement(data: { title: string, content: string, targetRole?: string, targetClassId?: string | null }) {
    const response = await apiFetch(`${API_BASE}/announcements`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
      credentials: 'include',
    });
    return handleResponse<any>(response);
  },
  async deleteAnnouncement(id: string) {
    const response = await apiFetch(`${API_BASE}/announcements/${id}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    return handleResponse<{ message: string }>(response);
  }
};
export interface SurveyQuestionResult {
  id: string;
  text: string;
  type: string;
  responseCount: number;
  options?: string[];
  config?: Record<string, unknown> | null;
  totalSelections?: number;
  averageValue?: number | null;
  distribution?: Array<{ label: string; count: number }>;
  openAnswers?: Array<{ value: string; studentName: string; submittedAt: string }>;
}

export interface SurveyResultSummary {
  id: string;
  title: string;
  createdAt: string;
  participantCount: number;
  audienceSize: number;
  participationRate: number;
  questionResults: SurveyQuestionResult[];
}

export const surveyApi = {
  async createSurvey(survey: Omit<CreateQuizInput, 'contentType' | 'timeLimit' | 'shuffleQuestions'>) {
    const response = await apiFetch(`${API_BASE}/surveys`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(survey), credentials: 'include' });
    return handleResponse<{ survey: Quiz }>(response);
  },
  async updateSurvey(id: string, survey: Partial<CreateQuizInput>) {
    const response = await apiFetch(`${API_BASE}/surveys/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(survey), credentials: 'include' });
    return handleResponse<{ survey: Quiz }>(response);
  },
  async syncQuestions(id: string, questions: Partial<Question>[]) {
    const response = await apiFetch(`${API_BASE}/surveys/${id}/questions`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(questions), credentials: 'include' });
    return handleResponse<{ questions: Question[] }>(response);
  },
  async getSurveys() {
    const response = await apiFetch(`${API_BASE}/surveys`, { credentials: 'include' });
    return handleResponse<{ surveys: Array<Quiz & { submitted?: boolean }> }>(response);
  },
  async getSurvey(id: string) {
    const response = await apiFetch(`${API_BASE}/surveys/${id}`, { credentials: 'include' });
    return handleResponse<{ survey: Quiz; questions: Question[]; submitted: boolean }>(response);
  },
  async submitSurvey(id: string, answers: Record<string, unknown>) {
    const response = await apiFetch(`${API_BASE}/surveys/${id}/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ answers }),
      credentials: 'include',
    });
    return handleResponse<{ submissionId: string; submittedAt: string }>(response);
  },
  async getResults(filters: { surveyId?: string; startDate?: string; endDate?: string } = {}) {
    const params = new URLSearchParams();
    if (filters.surveyId && filters.surveyId !== 'all') params.set('surveyId', filters.surveyId);
    if (filters.startDate) params.set('startDate', filters.startDate);
    if (filters.endDate) params.set('endDate', filters.endDate);
    const query = params.toString();
    const response = await apiFetch(`${API_BASE}/surveys/results${query ? `?${query}` : ''}`, { credentials: 'include' });
    return handleResponse<{ surveys: SurveyResultSummary[] }>(response);
  },
};
