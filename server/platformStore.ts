import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { INITIAL_PLATFORM_DATA } from '../src/data/seedData';
import type {
  Exam,
  ExamAttempt,
  Grade,
  ResourceCategory,
  Student,
  StudentStatus,
  Subject,
  SubjectResource,
  TeacherSettings,
} from '../src/types/platform';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const DATA_DIR = path.resolve(__dirname, '..', 'data');
export const DB_FILE = path.join(DATA_DIR, 'platform_db.json');
export const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');

const MAX_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MB raw
const SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

const ALLOWED_UPLOAD_EXTENSIONS: Record<string, { mime: string; inline: boolean }> = {
  '.pdf': { mime: 'application/pdf', inline: true },
  '.png': { mime: 'image/png', inline: true },
  '.jpg': { mime: 'image/jpeg', inline: true },
  '.jpeg': { mime: 'image/jpeg', inline: true },
  '.webp': { mime: 'image/webp', inline: true },
  '.txt': { mime: 'text/plain; charset=utf-8', inline: true },
  '.doc': { mime: 'application/msword', inline: false },
  '.docx': {
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    inline: false,
  },
  '.ppt': { mime: 'application/vnd.ms-powerpoint', inline: false },
  '.pptx': {
    mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    inline: false,
  },
  '.xls': { mime: 'application/vnd.ms-excel', inline: false },
  '.xlsx': {
    mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    inline: false,
  },
  '.csv': { mime: 'text/csv; charset=utf-8', inline: false },
};

export interface ServerDatabase {
  version: number;
  settings: Omit<TeacherSettings, 'adminPin'>;
  adminPinHash: string | null;
  grades: Grade[];
  subjects: Subject[];
  exams: Exam[];
  resources: SubjectResource[];
  students: Student[];
  attempts: ExamAttempt[];
}

export class StoreError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const sessions = new Map<string, number>();

function cleanExpiredSessions(): void {
  const now = Date.now();
  for (const [token, expiresAt] of sessions.entries()) {
    if (expiresAt <= now) {
      sessions.delete(token);
    }
  }
}

export function createAdminSession(): string {
  cleanExpiredSessions();
  const token = crypto.randomBytes(32).toString('hex');
  sessions.set(token, Date.now() + SESSION_TTL_MS);
  return token;
}

export function verifyAdminSession(token: string | undefined | null): boolean {
  if (!token || typeof token !== 'string') return false;
  cleanExpiredSessions();
  const expiresAt = sessions.get(token);
  if (!expiresAt) return false;
  // Sliding expiration
  sessions.set(token, Date.now() + SESSION_TTL_MS);
  return true;
}

export function revokeAdminSession(token: string | undefined | null): void {
  if (token) sessions.delete(token);
}

export function hashPin(pin: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pin, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPinHash(pin: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(pin, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

function verifyEnvPin(input: string, envPin: string): boolean {
  const a = crypto.createHash('sha256').update(input).digest();
  const b = crypto.createHash('sha256').update(envPin).digest();
  return crypto.timingSafeEqual(a, b);
}

export function getEnvAdminPin(): string | null {
  const val = process.env.ADMIN_PIN?.trim();
  return val && val.length >= 4 ? val : null;
}

export function stripAdminPin(settings: TeacherSettings): Omit<TeacherSettings, 'adminPin'> {
  const { adminPin: _unused, ...rest } = settings;
  return rest;
}

function buildSeedDb(): ServerDatabase {
  return {
    version: 5,
    settings: stripAdminPin(INITIAL_PLATFORM_DATA.settings),
    adminPinHash: null,
    grades: INITIAL_PLATFORM_DATA.grades.map((g) => ({ ...g })),
    subjects: INITIAL_PLATFORM_DATA.subjects.map((s) => ({
      ...s,
      imageUrl: s.imageUrl?.replace(/^\/src\/assets\/images\//, '/assets/images/'),
    })),
    exams: INITIAL_PLATFORM_DATA.exams.map((e) => ({ ...e })),
    resources: [],
    students: [],
    attempts: [],
  };
}

function ensureDirs(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

let cachedDb: ServerDatabase | null = null;

function atomicWriteDb(db: ServerDatabase): void {
  ensureDirs();
  const tmpPath = `${DB_FILE}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmpPath, DB_FILE);
  cachedDb = db;
}

export function loadDb(): ServerDatabase {
  if (cachedDb) return cachedDb;
  ensureDirs();
  if (!fs.existsSync(DB_FILE)) {
    const seed = buildSeedDb();
    atomicWriteDb(seed);
    return seed;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<ServerDatabase>;
    const seed = buildSeedDb();
    const migrated: ServerDatabase = {
      version: Math.max(5, Number(parsed.version) || 5),
      settings: {
        ...seed.settings,
        ...(parsed.settings ? stripAdminPin(parsed.settings as TeacherSettings) : {}),
        requireAdminApproval: parsed.settings?.requireAdminApproval ?? false,
      },
      adminPinHash: typeof parsed.adminPinHash === 'string' ? parsed.adminPinHash : null,
      grades: Array.isArray(parsed.grades) && parsed.grades.length > 0 ? parsed.grades : seed.grades,
      subjects:
        Array.isArray(parsed.subjects) && parsed.subjects.length > 0
          ? parsed.subjects.map((s) => ({
              ...s,
              imageUrl: s.imageUrl?.replace(/^\/src\/assets\/images\//, '/assets/images/'),
            }))
          : seed.subjects,
      exams: Array.isArray(parsed.exams) && parsed.exams.length > 0 ? parsed.exams : seed.exams,
      resources: Array.isArray(parsed.resources) ? parsed.resources : [],
      students: Array.isArray(parsed.students)
        ? parsed.students.map((s) => ({ ...s, status: s.status ?? 'pending' }))
        : [],
      attempts: Array.isArray(parsed.attempts) ? parsed.attempts : [],
    };
    cachedDb = migrated;
    return migrated;
  } catch (err) {
    console.error('[platformStore] Failed to parse DB file, backing up and re-seeding:', err);
    try {
      const backup = `${DB_FILE}.corrupt.${Date.now()}`;
      fs.renameSync(DB_FILE, backup);
    } catch {
      // Ignore rename errors
    }
    const seed = buildSeedDb();
    atomicWriteDb(seed);
    return seed;
  }
}

export function mutateDb<T>(updater: (db: ServerDatabase) => T): T {
  const db = loadDb();
  const result = updater(db);
  atomicWriteDb(db);
  return result;
}

export function getAdminAuthStatus(): { configured: boolean; usingEnv: boolean } {
  const envPin = getEnvAdminPin();
  if (envPin) {
    return { configured: true, usingEnv: true };
  }
  const db = loadDb();
  return { configured: Boolean(db.adminPinHash), usingEnv: false };
}

export function verifyAdminPassword(pin: string): boolean {
  const clean = pin.trim();
  if (!clean) return false;
  const envPin = getEnvAdminPin();
  if (envPin) {
    return verifyEnvPin(clean, envPin);
  }
  const db = loadDb();
  if (!db.adminPinHash) return false;
  return verifyPinHash(clean, db.adminPinHash);
}

export function getPublicPlatformPayload() {
  const db = loadDb();
  return {
    version: db.version,
    settings: stripAdminPin(db.settings),
    grades: db.grades,
    subjects: db.subjects,
    exams: db.exams,
    resources: db.resources,
    activeExamsCount: db.exams.filter((e) => e.isActive).length,
  };
}

export function getAdminOverviewPayload() {
  const db = loadDb();
  return {
    version: db.version,
    settings: stripAdminPin(db.settings),
    grades: db.grades,
    subjects: db.subjects,
    exams: db.exams,
    resources: db.resources,
    students: db.students,
    attempts: db.attempts,
  };
}

export function normalizeArabicName(value: string): string {
  return value
    .trim()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/عبد\s+ال/g, 'عبدال')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

export function normalizePhoneDigits(value: string): string {
  const arabicDigits = '٠١٢٣٤٥٦٧٨٩';
  return value
    .replace(/[٠-٩]/g, (d) => String(arabicDigits.indexOf(d)))
    .replace(/\D/g, '');
}

export function findStudentByIdentityServer(
  students: Student[],
  name: string,
  parentPhone: string
): Student | undefined {
  const cleanName = normalizeArabicName(name);
  const compactName = cleanName.replace(/\s+/g, '');
  const cleanPhone = normalizePhoneDigits(parentPhone);
  if (!cleanName || !cleanPhone) return undefined;

  const last9 = cleanPhone.length >= 9 ? cleanPhone.slice(-9) : cleanPhone;
  const last8 = cleanPhone.length >= 8 ? cleanPhone.slice(-8) : cleanPhone;

  const ordered = [...students].sort((a, b) => {
    const rank = (s: Student) => (s.status === 'approved' ? 0 : s.status === 'pending' ? 1 : 2);
    return rank(a) - rank(b);
  });

  return ordered.find((s) => {
    const sName = normalizeArabicName(s.name);
    const sCompactName = sName.replace(/\s+/g, '');
    const sPhone = normalizePhoneDigits(s.parentPhone);
    if (!sPhone) return false;
    const phoneMatches =
      sPhone === cleanPhone ||
      (last9.length >= 9 && (sPhone.endsWith(last9) || cleanPhone.endsWith(sPhone.slice(-9)))) ||
      (last8.length >= 8 && (sPhone.endsWith(last8) || cleanPhone.endsWith(sPhone.slice(-8))));
    const nameMatches = sName === cleanName || sCompactName === compactName;
    return nameMatches && phoneMatches;
  });
}

export function validateExternalUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      throw new StoreError(400, 'الرابط الخارجي يجب أن يبدأ بـ https:// أو http:// فقط.');
    }
    return parsed.toString();
  } catch (err) {
    if (err instanceof StoreError) throw err;
    throw new StoreError(400, 'صيغة الرابط الخارجي غير صالحة.');
  }
}

export function generateServerId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}`;
}

export function saveUploadedFile(params: {
  fileName: string;
  fileDataUrl: string;
}): {
  fileUrl: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
} {
  ensureDirs();
  const safeOriginal = path.basename(params.fileName || 'file.pdf').slice(0, 140);
  const ext = path.extname(safeOriginal).toLowerCase();
  const allowed = ALLOWED_UPLOAD_EXTENSIONS[ext];
  if (!allowed) {
    throw new StoreError(
      400,
      'نوع الملف غير مدعوم. الأنواع المسموح بها: PDF، Word، PowerPoint، Excel، TXT، أو صور (PNG/JPG/WEBP).'
    );
  }

  const base64Match = params.fileDataUrl.match(/^data:[^;]+;base64,(.+)$/i);
  const cleanBase64 = (base64Match ? base64Match[1] : params.fileDataUrl).replace(/\s+/g, '');
  if (!cleanBase64) {
    throw new StoreError(400, 'محتوى الملف فارغ أو غير صالح.');
  }

  const buf = Buffer.from(cleanBase64, 'base64');
  if (buf.length === 0) {
    throw new StoreError(400, 'تعذرت قراءة محتوى الملف المرفوع.');
  }
  if (buf.length > MAX_UPLOAD_BYTES) {
    throw new StoreError(413, 'حجم الملف يتجاوز الحد المسموح به (15 ميجابايت).');
  }

  // Light magic-byte verification for PDF & common images
  if (ext === '.pdf' && !buf.subarray(0, 4).equals(Buffer.from('%PDF'))) {
    throw new StoreError(400, 'الملف المرفوع ليس ملف PDF صالحاً.');
  }

  const storedName = `${crypto.randomUUID()}${ext}`;
  const targetPath = path.resolve(UPLOADS_DIR, storedName);
  if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
    throw new StoreError(400, 'مسار الحفظ غير مسموح به.');
  }

  fs.writeFileSync(targetPath, buf);

  return {
    fileUrl: `/api/uploads/${storedName}`,
    fileName: safeOriginal,
    mimeType: allowed.mime,
    fileSize: buf.length,
  };
}

export function resolveUploadedFile(filename: string): {
  fullPath: string;
  mime: string;
  inline: boolean;
} {
  const baseName = path.basename(filename);
  if (!/^[a-zA-Z0-9-]+\.[a-zA-Z0-9]+$/.test(baseName)) {
    throw new StoreError(400, 'اسم الملف غير صالح.');
  }
  const ext = path.extname(baseName).toLowerCase();
  const allowed = ALLOWED_UPLOAD_EXTENSIONS[ext];
  if (!allowed) {
    throw new StoreError(404, 'الملف غير متاح.');
  }
  const fullPath = path.resolve(UPLOADS_DIR, baseName);
  if (!fullPath.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(fullPath)) {
    throw new StoreError(404, 'الملف غير موجود.');
  }
  return { fullPath, mime: allowed.mime, inline: allowed.inline };
}

export function removeUploadedFileByUrl(fileUrl?: string): void {
  if (!fileUrl || !fileUrl.startsWith('/api/uploads/')) return;
  try {
    const baseName = path.basename(fileUrl);
    if (!/^[a-zA-Z0-9-]+\.[a-zA-Z0-9]+$/.test(baseName)) return;
    const fullPath = path.resolve(UPLOADS_DIR, baseName);
    if (fullPath.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
    }
  } catch {
    // Ignore cleanup errors
  }
}

export function sanitizeExamForStorage(raw: Exam): Exam {
  const clean: Exam = {
    id: raw.id?.trim() || generateServerId('exam'),
    gradeId: String(raw.gradeId ?? '').trim(),
    subjectId: String(raw.subjectId ?? '').trim(),
    title: String(raw.title ?? '').trim(),
    description: String(raw.description ?? '').trim(),
    durationMinutes: Math.max(1, Math.min(300, Number(raw.durationMinutes) || 20)),
    isActive: raw.isActive !== false,
    isSample: raw.isSample === true,
    isShortQuiz: raw.isShortQuiz === true,
    questions: Array.isArray(raw.questions) ? raw.questions : [],
    createdAt: raw.createdAt || new Date().toISOString(),
  };

  if (raw.pdfFileName) {
    clean.pdfFileName = String(raw.pdfFileName).slice(0, 180);
  }

  if (raw.pdfDataUrl) {
    if (raw.pdfDataUrl.startsWith('/assets/exams/') || raw.pdfDataUrl.startsWith('/api/uploads/')) {
      clean.pdfDataUrl = raw.pdfDataUrl;
    } else if (raw.pdfDataUrl.startsWith('data:application/pdf;base64,')) {
      const saved = saveUploadedFile({
        fileName: raw.pdfFileName || 'exam.pdf',
        fileDataUrl: raw.pdfDataUrl,
      });
      clean.pdfDataUrl = saved.fileUrl;
      clean.pdfFileName = saved.fileName;
    }
  }

  return clean;
}

export function isValidStudentStatus(val: unknown): val is StudentStatus {
  return val === 'pending' || val === 'approved' || val === 'blocked';
}

export function isValidResourceCategory(val: unknown): val is ResourceCategory {
  return val === 'file' || val === 'quiz' || val === 'summary';
}

export function sanitizeAvatarUrl(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  if (trimmed.startsWith('/assets/')) return trimmed;
  if (trimmed.startsWith('/api/uploads/')) return trimmed;
  if (trimmed.startsWith('data:image/')) return trimmed;
  try {
    const u = new URL(trimmed);
    if (u.protocol === 'https:' || u.protocol === 'http:') return u.toString();
  } catch {
    // fallback below
  }
  return fallback;
}

export function resetDbToSeed(): ServerDatabase {
  const existing = loadDb();
  const seed = buildSeedDb();
  seed.adminPinHash = existing.adminPinHash;
  atomicWriteDb(seed);
  return seed;
}
