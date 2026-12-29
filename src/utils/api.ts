import {
  Exam,
  ExamAttempt,
  Grade,
  PlatformData,
  ResourceCategory,
  Student,
  StudentStatus,
  Subject,
  SubjectResource,
  TeacherSettings,
} from '../types/platform';

// Keep admin bearer token strictly in JS memory (never localStorage or sessionStorage).
let adminToken: string | null = null;

export function getAdminToken(): string | null {
  return adminToken;
}

export function setAdminToken(token: string | null): void {
  adminToken = token;
}

async function requestJson<T>(
  url: string,
  options: RequestInit = {},
  useAdminAuth = false
): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (useAdminAuth && adminToken) {
    headers.set('Authorization', `Bearer ${adminToken}`);
  }

  const res = await fetch(url, {
    ...options,
    headers,
  });

  const payload = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    const err = new Error(payload?.error || 'حدث خطأ أثناء الاتصال بالخادم.') as Error & {
      status?: number;
    };
    err.status = res.status;
    throw err;
  }
  return payload;
}

export interface PublicPlatformResponse {
  version: number;
  settings: Omit<TeacherSettings, 'adminPin'>;
  grades: Grade[];
  subjects: Subject[];
  exams: Exam[];
  resources: SubjectResource[];
  activeExamsCount: number;
}

export interface AdminOverviewResponse {
  version: number;
  settings: Omit<TeacherSettings, 'adminPin'>;
  grades: Grade[];
  subjects: Subject[];
  exams: Exam[];
  resources: SubjectResource[];
  students: Student[];
  attempts: ExamAttempt[];
}

export function fetchPublicPlatform(): Promise<PublicPlatformResponse> {
  return requestJson<PublicPlatformResponse>('/api/platform');
}

export function registerStudentOnServer(payload: {
  name: string;
  parentPhone: string;
  gradeId?: string;
}): Promise<{ student: Student; isExisting: boolean; attempts: ExamAttempt[] }> {
  return requestJson('/api/students/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateStudentGradeOnServer(payload: {
  name: string;
  parentPhone: string;
  gradeId: string;
}): Promise<{ student: Student }> {
  return requestJson('/api/students/grade', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function checkStudentStatusOnServer(payload: {
  id?: string | null;
  name: string;
  parentPhone: string;
}): Promise<{ found: boolean; student?: Student; status?: StudentStatus; attempts?: ExamAttempt[]; requireAdminApproval: boolean }> {
  return requestJson('/api/students/status', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function saveAttemptOnServer(attempt: ExamAttempt): Promise<{ attempt: ExamAttempt }> {
  return requestJson('/api/attempts', {
    method: 'POST',
    body: JSON.stringify(attempt),
  });
}

export function saveConvertedExamOnServer(examId: string, questions: Exam['questions']): Promise<{ ok: boolean }> {
  return requestJson(`/api/exams/${encodeURIComponent(examId)}/converted-questions`, {
    method: 'POST',
    body: JSON.stringify({ questions }),
  });
}

// ---------- Admin Auth ----------

export function fetchAdminAuthStatus(): Promise<{ configured: boolean; usingEnv: boolean }> {
  return requestJson('/api/admin/status');
}

export async function setupAdminPin(pin: string): Promise<{ token: string }> {
  const res = await requestJson<{ token: string }>('/api/admin/setup-pin', {
    method: 'POST',
    body: JSON.stringify({ pin }),
  });
  setAdminToken(res.token);
  return res;
}

export async function loginAdmin(pin: string): Promise<{ token: string }> {
  const res = await requestJson<{ token: string }>('/api/admin/login', {
    method: 'POST',
    body: JSON.stringify({ pin }),
  });
  setAdminToken(res.token);
  return res;
}

export async function logoutAdmin(): Promise<void> {
  try {
    await requestJson('/api/admin/logout', { method: 'POST' }, true);
  } catch {
    // Ignore logout failures
  } finally {
    setAdminToken(null);
  }
}

// ---------- Admin CRUD ----------

export function fetchAdminOverview(): Promise<AdminOverviewResponse> {
  return requestJson<AdminOverviewResponse>('/api/admin/overview', {}, true);
}

export function setStudentStatusOnServer(
  studentId: string,
  status: StudentStatus
): Promise<{ student: Student }> {
  return requestJson(
    `/api/admin/students/${encodeURIComponent(studentId)}/status`,
    {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    },
    true
  );
}

export function approveAllPendingOnServer(): Promise<{ approved: Student[] }> {
  return requestJson('/api/admin/students/approve-all', { method: 'POST' }, true);
}

export function upsertStudentOnServer(student: Student): Promise<{ student: Student }> {
  return requestJson(
    '/api/admin/students',
    {
      method: 'POST',
      body: JSON.stringify(student),
    },
    true
  );
}

export function importStudentsOnServer(students: Student[]): Promise<{ added: number; students: Student[] }> {
  return requestJson(
    '/api/admin/students/import',
    {
      method: 'POST',
      body: JSON.stringify({ students }),
    },
    true
  );
}

export function deleteStudentOnServer(studentId: string): Promise<{ ok: boolean }> {
  return requestJson(
    `/api/admin/students/${encodeURIComponent(studentId)}`,
    { method: 'DELETE' },
    true
  );
}

export function saveGradesOnServer(grades: Grade[]): Promise<{ grades: Grade[] }> {
  return requestJson('/api/admin/grades', { method: 'PUT', body: JSON.stringify({ grades }) }, true);
}

export function saveSubjectsOnServer(subjects: Subject[]): Promise<{ subjects: Subject[] }> {
  return requestJson(
    '/api/admin/subjects',
    { method: 'PUT', body: JSON.stringify({ subjects }) },
    true
  );
}

export function upsertExamOnServer(exam: Exam): Promise<{ exam: Exam }> {
  return requestJson('/api/admin/exams', { method: 'POST', body: JSON.stringify(exam) }, true);
}

export function bulkToggleExamsOnServer(params: {
  gradeId: string;
  subjectId: string;
  isActive: boolean;
}): Promise<{ exams: Exam[] }> {
  return requestJson(
    '/api/admin/exams/bulk-toggle',
    { method: 'POST', body: JSON.stringify(params) },
    true
  );
}

export function deleteExamOnServer(examId: string): Promise<{ ok: boolean }> {
  return requestJson(
    `/api/admin/exams/${encodeURIComponent(examId)}`,
    { method: 'DELETE' },
    true
  );
}

export function saveSettingsOnServer(
  settings: Partial<TeacherSettings> & { newAdminPin?: string }
): Promise<{ settings: Omit<TeacherSettings, 'adminPin'> }> {
  return requestJson(
    '/api/admin/settings',
    { method: 'PUT', body: JSON.stringify(settings) },
    true
  );
}

export function createResourceOnServer(payload: {
  gradeId: string;
  subjectId: string;
  category: ResourceCategory;
  title: string;
  description?: string;
  content?: string;
  externalUrl?: string;
  fileName?: string;
  fileDataUrl?: string;
}): Promise<{ resource: SubjectResource }> {
  return requestJson(
    '/api/admin/resources',
    { method: 'POST', body: JSON.stringify(payload) },
    true
  );
}

export function deleteResourceOnServer(resourceId: string): Promise<{ ok: boolean }> {
  return requestJson(
    `/api/admin/resources/${encodeURIComponent(resourceId)}`,
    { method: 'DELETE' },
    true
  );
}

export function resetPlatformOnServer(): Promise<AdminOverviewResponse> {
  return requestJson('/api/admin/reset', { method: 'POST' }, true);
}

export function importBackupOnServer(data: Partial<PlatformData>): Promise<AdminOverviewResponse> {
  return requestJson(
    '/api/admin/import-backup',
    { method: 'POST', body: JSON.stringify(data) },
    true
  );
}
