import { PlatformData, Student } from '../types/platform';
import { INITIAL_PLATFORM_DATA } from '../data/seedData';

export const STORAGE_KEY = 'tamyoz_edu_platform_v1';
const ACTIVE_STUDENT_KEY = 'tamyoz_edu_active_student_v1';

export function loadPlatformData(): PlatformData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_PLATFORM_DATA;
    const parsed = JSON.parse(raw) as Partial<PlatformData>;
    const oldSettings = parsed.settings;
    const shouldMigrateBranding =
      (parsed.version ?? 1) < 2 ||
      !oldSettings ||
      oldSettings.platformName === 'منصة التميز للاختبارات' ||
      oldSettings.platformName === 'منصة الشامل' ||
      oldSettings.phoneNumber === '966500000000';

    const mergedSettings = shouldMigrateBranding
      ? {
          ...INITIAL_PLATFORM_DATA.settings,
          defaultCountryCode: oldSettings?.defaultCountryCode || INITIAL_PLATFORM_DATA.settings.defaultCountryCode,
          requireAdminApproval: false,
        }
      : {
          ...INITIAL_PLATFORM_DATA.settings,
          ...(oldSettings ?? {}),
          requireAdminApproval: oldSettings?.requireAdminApproval ?? false,
        };
    delete mergedSettings.adminPin;

    const migratedStudents: Student[] = Array.isArray(parsed.students)
      ? parsed.students.map((s) => ({
          ...s,
          status: s.status ?? 'pending',
        }))
      : [];

    const parsedVersion = parsed.version ?? 1;
    const savedExams = Array.isArray(parsed.exams) ? parsed.exams : [];
    const customExams = savedExams.filter((e) => !e.isSample && !e.id.startsWith('pdf-'));
    const nextExams =
      parsedVersion < 4
        ? [...customExams, ...INITIAL_PLATFORM_DATA.exams]
        : savedExams.length > 0
          ? savedExams
          : INITIAL_PLATFORM_DATA.exams;

    const migratedSubjects = (
      Array.isArray(parsed.subjects) && parsed.subjects.length > 0
        ? parsed.subjects
        : INITIAL_PLATFORM_DATA.subjects
    ).map((s) => ({
      ...s,
      imageUrl: s.imageUrl?.replace(/^\/src\/assets\/images\//, '/assets/images/'),
    }));

    return {
      version: 5,
      settings: mergedSettings,
      grades: Array.isArray(parsed.grades) && parsed.grades.length > 0 ? parsed.grades : INITIAL_PLATFORM_DATA.grades,
      subjects: migratedSubjects,
      exams: nextExams,
      resources: Array.isArray(parsed.resources) ? parsed.resources : [],
      students: migratedStudents,
      attempts: Array.isArray(parsed.attempts) ? parsed.attempts : [],
    };
  } catch {
    return INITIAL_PLATFORM_DATA;
  }
}

export function savePlatformData(data: PlatformData): void {
  try {
    // Strip large inline base64 PDFs & private PIN before caching locally
    const { adminPin: _unusedPin, ...safeSettings } = data.settings;
    const cacheable: PlatformData = {
      ...data,
      settings: safeSettings,
      exams: data.exams.map((ex) =>
        ex.pdfDataUrl && ex.pdfDataUrl.startsWith('data:')
          ? { ...ex, pdfDataUrl: undefined }
          : ex
      ),
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cacheable));
  } catch {
    // Ignore storage quota errors — server DB is source of truth
  }
}

export function loadActiveStudentId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_STUDENT_KEY);
  } catch {
    return null;
  }
}

export function saveActiveStudentId(studentId: string | null): void {
  try {
    if (studentId) {
      localStorage.setItem(ACTIVE_STUDENT_KEY, studentId);
    } else {
      localStorage.removeItem(ACTIVE_STUDENT_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function generateId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function getPerformanceLevel(percentage: number): {
  label: string;
  colorClass: string;
  bgClass: string;
  borderClass: string;
  advice: string;
} {
  if (percentage >= 90) {
    return {
      label: 'ممتاز',
      colorClass: 'text-emerald-700',
      bgClass: 'bg-emerald-50',
      borderClass: 'border-emerald-200',
      advice: 'أداء متميز ورائع! استمر في هذا التفوق والمحافظة على المراجعة المنتظمة.',
    };
  }
  if (percentage >= 80) {
    return {
      label: 'جيد جداً',
      colorClass: 'text-sky-700',
      bgClass: 'bg-sky-50',
      borderClass: 'border-sky-200',
      advice: 'مستوى جيد جداً، مع مراجعة بسيطة للنقاط التي فاتتك ستصل للدرجة الكاملة بإذن الله.',
    };
  }
  if (percentage >= 65) {
    return {
      label: 'جيد',
      colorClass: 'text-amber-700',
      bgClass: 'bg-amber-50',
      borderClass: 'border-amber-200',
      advice: 'مستوى جيد ويحتاج لمزيد من التدريب وحل الاختبارات لتعزيز الفهم.',
    };
  }
  return {
    label: 'يحتاج متابعة',
    colorClass: 'text-rose-700',
    bgClass: 'bg-rose-50',
    borderClass: 'border-rose-200',
    advice: 'يُنصح بمراجعة الدروس الأساسية والتواصل مع المعلم لوضع خطة تحسين ودعم للطالب.',
  };
}

function normalizeArabicName(value: string): string {
  return value
    .trim()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '') // remove tashkeel & tatweel
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/عبد\s+ال/g, 'عبدال')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

function normalizePhoneDigits(value: string): string {
  const arabicDigits = '٠١٢٣٤٥٦٧٨٩';
  return value
    .replace(/[٠-٩]/g, (d) => String(arabicDigits.indexOf(d)))
    .replace(/\D/g, '');
}

export function findStudentByIdentity(students: Student[], name: string, parentPhone: string): Student | undefined {
  const cleanName = normalizeArabicName(name);
  const compactName = cleanName.replace(/\s+/g, '');
  const cleanPhone = normalizePhoneDigits(parentPhone);
  if (!cleanName || !cleanPhone) return undefined;

  const last9 = cleanPhone.length >= 9 ? cleanPhone.slice(-9) : cleanPhone;
  const last8 = cleanPhone.length >= 8 ? cleanPhone.slice(-8) : cleanPhone;

  // Prefer approved matches first if duplicates exist from earlier attempts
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
