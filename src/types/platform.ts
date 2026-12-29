export type GradientKey =
  | 'indigo'
  | 'emerald'
  | 'amber'
  | 'rose'
  | 'sky'
  | 'violet'
  | 'teal'
  | 'orange';

export interface GradientPreset {
  key: GradientKey;
  label: string;
  bgGradient: string;
  softBg: string;
  border: string;
  text: string;
  shadow: string;
  hexFrom: string;
  hexTo: string;
}

export interface TeacherSettings {
  platformName: string;
  platformSubtitle: string;
  teacherName: string;
  teacherTitle: string;
  phoneNumber: string;
  whatsappMessage: string;
  avatarUrl: string;
  adminPin?: string;
  defaultCountryCode: string;
  requireAdminApproval: boolean;
}

export interface Grade {
  id: string;
  name: string;
  shortLabel: string;
  stage: string;
  gradient: GradientKey;
  order: number;
  iconSymbol: string;
}

export interface Subject {
  id: string;
  name: string;
  description: string;
  gradient: GradientKey;
  imageUrl?: string;
  iconKey: 'arabic' | 'math' | 'science' | 'book';
  order: number;
}

export type ResourceCategory = 'file' | 'quiz' | 'summary';

export interface SubjectResource {
  id: string;
  gradeId: string;
  subjectId: string;
  category: ResourceCategory;
  title: string;
  description?: string;
  content?: string;
  fileUrl?: string;
  fileName?: string;
  mimeType?: string;
  fileSize?: number;
  externalUrl?: string;
  createdAt: string;
}

export type QuestionType = 'mcq' | 'truefalse' | 'short';

export interface QuestionTableData {
  title?: string;
  headers: string[];
  rows: string[][];
}

export interface Question {
  id: string;
  type: QuestionType;
  text: string;
  options: string[];
  correctAnswer: string;
  points: number;
  explanation?: string;
  section?: string;
  sectionTitle?: string;
  sectionPoints?: number;
  subsection?: string;
  displayNumber?: string;
  passageTitle?: string;
  passage?: string;
  imageUrl?: string;
  imageAlt?: string;
  tableData?: QuestionTableData;
  acceptedAnswers?: string[];
  isOpenEnded?: boolean;
  placeholder?: string;
  hint?: string;
}

export interface Exam {
  id: string;
  gradeId: string;
  subjectId: string;
  title: string;
  description: string;
  durationMinutes: number;
  isActive: boolean;
  isSample?: boolean;
  isShortQuiz?: boolean;
  pdfDataUrl?: string;
  pdfFileName?: string;
  questions: Question[];
  createdAt: string;
}

export type StudentStatus = 'pending' | 'approved' | 'blocked';

export interface Student {
  id: string;
  name: string;
  parentPhone: string;
  gradeId: string;
  status: StudentStatus;
  notes?: string;
  createdAt: string;
  lastSeenAt?: string;
}

export interface ExamAttempt {
  id: string;
  studentId: string;
  studentName: string;
  parentPhone: string;
  gradeId: string;
  subjectId: string;
  examId: string;
  examTitle: string;
  answers: Record<string, string>;
  score: number;
  maxScore: number;
  percentage: number;
  durationSeconds: number;
  submittedAt: string;
}

export interface PlatformData {
  settings: TeacherSettings;
  grades: Grade[];
  subjects: Subject[];
  exams: Exam[];
  resources?: SubjectResource[];
  students: Student[];
  attempts: ExamAttempt[];
  version: number;
}

export type AppView = 'welcome' | 'grades' | 'subjects' | 'exams' | 'runner' | 'admin';
