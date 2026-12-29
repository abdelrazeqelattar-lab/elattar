import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Users,
  BarChart3,
  FileText,
  GraduationCap,
  Settings,
  Share2,
  Plus,
  Search,
  MessageCircle,
  Pencil,
  Trash2,
  Upload,
  Download,
  Eye,
  EyeOff,
  Lock,
  Copy,
  FileCode2,
  RotateCcw,
  FileSpreadsheet,
  Save,
  X,
  CheckCircle2,
  Ban,
  Sparkles,
  PlusCircle,
  FolderPlus,
  LogOut,
  Loader2,
  BookText,
  FileUp,
  QrCode,
} from 'lucide-react';
import {
  Exam,
  Grade,
  GradientKey,
  PlatformData,
  Student,
  StudentStatus,
  Subject,
  TeacherSettings,
} from '../types/platform';
import { ASSET_IMAGES, GRADIENT_LIST, GRADIENT_PRESETS, TEACHER_PHOTOS } from '../data/seedData';
import { generateId, getPerformanceLevel } from '../utils/storage';
import {
  approveAllPendingOnServer,
  bulkToggleExamsOnServer,
  deleteExamOnServer,
  deleteResourceOnServer,
  deleteStudentOnServer,
  fetchAdminAuthStatus,
  importBackupOnServer,
  importStudentsOnServer,
  loginAdmin,
  logoutAdmin,
  saveGradesOnServer,
  saveSettingsOnServer,
  saveSubjectsOnServer,
  setStudentStatusOnServer,
  setupAdminPin,
  upsertExamOnServer,
  upsertStudentOnServer,
} from '../utils/api';
import {
  buildApprovalGrantedMessage,
  buildParentFullReportMessage,
  buildWhatsAppUrl,
  formatPhoneDisplay,
} from '../utils/whatsapp';
import {
  downloadStudentsTemplate,
  exportExamToJson,
  exportStudentsResultsToExcel,
  importStudentsFromExcel,
} from '../utils/excel';
import { downloadStandaloneHtml } from '../utils/htmlExport';
import { Icon3D } from './Icon3D';
import { ExamEditorModal } from './admin/ExamEditorModal';
import { StudentReportModal } from './admin/StudentReportModal';
import { ResourceEditorModal } from './ResourceEditorModal';
import { PromoPosterModal } from './PromoPosterModal';

interface AdminDashboardProps {
  data: PlatformData;
  isUnlocked: boolean;
  onUnlock: () => void;
  onLock: () => void;
  onRefreshFromServer: () => Promise<void>;
  onUpdateData: (updater: (prev: PlatformData) => PlatformData) => void;
  onResetDefaults: () => void;
  onBackToPortal: () => void;
  onNotify: (text: string, type: 'success' | 'error' | 'info') => void;
}

type AdminTab = 'analytics' | 'exams' | 'grades' | 'settings' | 'export';

const SECONDARY_STAGE_PRESETS: Array<{
  name: string;
  shortLabel: string;
  stage: string;
  gradient: GradientKey;
  iconSymbol: string;
}> = [
  {
    name: 'الصف الأول الثانوي',
    shortLabel: '1ث',
    stage: 'المرحلة الثانوية',
    gradient: 'violet',
    iconSymbol: '1ث',
  },
  {
    name: 'الصف الثاني الثانوي',
    shortLabel: '2ث',
    stage: 'المرحلة الثانوية',
    gradient: 'teal',
    iconSymbol: '2ث',
  },
  {
    name: 'الصف الثالث الثانوي',
    shortLabel: '3ث',
    stage: 'المرحلة الثانوية',
    gradient: 'orange',
    iconSymbol: '3ث',
  },
];

const normalizeGradeKey = (value: string) =>
  value
    .trim()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ');

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  data,
  isUnlocked,
  onUnlock,
  onLock,
  onRefreshFromServer,
  onUpdateData,
  onResetDefaults,
  onBackToPortal,
  onNotify,
}) => {
  const [pinInput, setPinInput] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [pinError, setPinError] = useState('');
  const [authStatus, setAuthStatus] = useState<{ checking: boolean; configured: boolean; usingEnv: boolean }>({
    checking: true,
    configured: true,
    usingEnv: false,
  });
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [showAdminPin, setShowAdminPin] = useState(false);
  const [newAdminPinInput, setNewAdminPinInput] = useState('');
  const [activeTab, setActiveTab] = useState<AdminTab>('analytics');
  const [showResourceModal, setShowResourceModal] = useState(false);
  const [isShortQuizMode, setIsShortQuizMode] = useState(false);

  useEffect(() => {
    let mounted = true;
    fetchAdminAuthStatus()
      .then((st) => {
        if (!mounted) return;
        setAuthStatus({ checking: false, configured: st.configured, usingEnv: st.usingEnv });
      })
      .catch(() => {
        if (!mounted) return;
        setAuthStatus({ checking: false, configured: true, usingEnv: false });
      });
    return () => {
      mounted = false;
    };
  }, [isUnlocked]);

  // Student filters & modals
  const [studentQuery, setStudentQuery] = useState('');
  const [filterGrade, setFilterGrade] = useState('all');
  const [filterLevel, setFilterLevel] = useState('all');
  const [filterStatus, setFilterStatus] = useState<'all' | StudentStatus>('all');
  const [editingStudent, setEditingStudent] = useState<Partial<Student> | null>(null);
  const [reportStudent, setReportStudent] = useState<Student | null>(null);
  const [approvalNotices, setApprovalNotices] = useState<Student[] | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{
    title: string;
    onConfirm: () => void;
  } | null>(null);

  // Exam filters & modal
  const [examGradeFilter, setExamGradeFilter] = useState('all');
  const [examSubjectFilter, setExamSubjectFilter] = useState('all');
  const [editingExam, setEditingExam] = useState<Exam | null | 'new'>(null);
  const [autoOpenPdfConverter, setAutoOpenPdfConverter] = useState(false);

  // Grade form
  const [gradeForm, setGradeForm] = useState<{
    id?: string;
    name: string;
    shortLabel: string;
    stage: string;
    gradient: GradientKey;
    iconSymbol: string;
  } | null>(null);

  // Subject form
  const [subjectForm, setSubjectForm] = useState<{
    id?: string;
    name: string;
    description: string;
    gradient: GradientKey;
    iconKey: Subject['iconKey'];
  } | null>(null);

  // Teacher settings draft
  const [settingsDraft, setSettingsDraft] = useState<TeacherSettings>(data.settings);
  const [isExportingHtml, setIsExportingHtml] = useState(false);
  const [showPosterModal, setShowPosterModal] = useState(false);

  useEffect(() => {
    setSettingsDraft(data.settings);
  }, [data.settings]);

  const handleExportHtml = async () => {
    setIsExportingHtml(true);
    try {
      await downloadStandaloneHtml(data);
      onNotify('تم تنزيل ملف HTML الجاهز مع تضمين الصور والأيقونات.', 'success');
    } catch {
      onNotify('تعذر إنشاء ملف HTML.', 'error');
    } finally {
      setIsExportingHtml(false);
    }
  };

  const handleSaveSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subjectForm?.name.trim()) return;
    const isEdit = Boolean(subjectForm.id);
    const nextSubjects = isEdit
      ? data.subjects.map((s) =>
          s.id === subjectForm.id
            ? {
                ...s,
                name: subjectForm.name.trim(),
                description: subjectForm.description.trim(),
                gradient: subjectForm.gradient,
                iconKey: subjectForm.iconKey,
              }
            : s
        )
      : [
          ...data.subjects,
          {
            id: generateId('sub'),
            name: subjectForm.name.trim(),
            description: subjectForm.description.trim() || 'اختبارات تفاعلية',
            gradient: subjectForm.gradient,
            iconKey: subjectForm.iconKey,
            order: data.subjects.length + 1,
          },
        ];
    try {
      await saveSubjectsOnServer(nextSubjects);
      onUpdateData((prev) => ({ ...prev, subjects: nextSubjects }));
      setSubjectForm(null);
      onNotify(isEdit ? 'تم تعديل المادة الدراسية.' : 'تمت إضافة مادة دراسية جديدة.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'تعذر حفظ المادة الدراسية.', 'error');
    }
  };

  const handleBulkToggleExams = async (active: boolean) => {
    try {
      const { exams } = await bulkToggleExamsOnServer({
        gradeId: examGradeFilter,
        subjectId: examSubjectFilter,
        isActive: active,
      });
      onUpdateData((prev) => ({ ...prev, exams }));
      onNotify(active ? 'تم تفعيل الاختبارات المعروضة.' : 'تم إلغاء/إخفاء الاختبارات المعروضة.', 'info');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'تعذر تحديث حالة الاختبارات.', 'error');
    }
  };

  const studentExcelRef = useRef<HTMLInputElement>(null);
  const avatarUploadRef = useRef<HTMLInputElement>(null);
  const jsonBackupRef = useRef<HTMLInputElement>(null);

  // Derived analytics
  const studentStats = useMemo(() => {
    return data.students.map((stu) => {
      const stuAttempts = data.attempts.filter((a) => a.studentId === stu.id);
      const avg = stuAttempts.length
        ? Math.round(stuAttempts.reduce((acc, a) => acc + a.percentage, 0) / stuAttempts.length)
        : null;
      const best = stuAttempts.length ? Math.max(...stuAttempts.map((a) => a.percentage)) : null;
      const lastDate = stuAttempts.length
        ? stuAttempts.reduce((max, a) => (a.submittedAt > max ? a.submittedAt : max), stuAttempts[0].submittedAt)
        : stu.createdAt;
      const level = avg !== null ? getPerformanceLevel(avg).label : 'لم يختبر';
      return { student: stu, attemptsCount: stuAttempts.length, avg, best, lastDate, level };
    });
  }, [data.students, data.attempts]);

  const pendingCount = useMemo(
    () => data.students.filter((s) => s.status === 'pending').length,
    [data.students]
  );

  const filteredStudents = useMemo(() => {
    const q = studentQuery.trim().toLowerCase();
    return studentStats.filter((item) => {
      const matchesQ =
        !q ||
        item.student.name.toLowerCase().includes(q) ||
        item.student.parentPhone.toLowerCase().includes(q);
      const matchesGrade = filterGrade === 'all' || item.student.gradeId === filterGrade;
      const matchesLevel = filterLevel === 'all' || item.level === filterLevel;
      const matchesStatus = filterStatus === 'all' || item.student.status === filterStatus;
      return matchesQ && matchesGrade && matchesLevel && matchesStatus;
    });
  }, [studentStats, studentQuery, filterGrade, filterLevel, filterStatus]);

  const overallAvg = useMemo(() => {
    if (data.attempts.length === 0) return 0;
    return Math.round(data.attempts.reduce((acc, a) => acc + a.percentage, 0) / data.attempts.length);
  }, [data.attempts]);

  // Server-backed Admin Auth Screen (First-run setup OR secure login)
  if (!isUnlocked) {
    const isSetup = !authStatus.configured;

    const handlePinSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      const cleanPin = pinInput.trim();
      if (cleanPin.length < 4) {
        setPinError('كلمة المرور يجب أن تكون 4 أحرف أو أرقام على الأقل.');
        return;
      }
      if (isSetup && cleanPin !== pinConfirm.trim()) {
        setPinError('كلمتا المرور غير متطابقتين.');
        return;
      }
      setPinError('');
      setIsLoggingIn(true);
      try {
        if (isSetup) {
          await setupAdminPin(cleanPin);
          onNotify('تم إنشاء كلمة مرور الأدمن وحفظها بشكل آمن.', 'success');
        } else {
          await loginAdmin(cleanPin);
        }
        setPinInput('');
        setPinConfirm('');
        onUnlock();
      } catch (err) {
        setPinError(err instanceof Error ? err.message : 'تعذر التحقق من كلمة المرور.');
      } finally {
        setIsLoggingIn(false);
      }
    };

    return (
      <div className="max-w-md mx-auto px-4 py-14 sm:py-20">
        <div className="rounded-[28px] bg-white border border-amber-300/45 overflow-hidden shadow-[0_28px_70px_-24px_rgba(7,17,38,0.48)] text-center">
          <div className="relative overflow-hidden royal-banner-bg px-6 pt-8 pb-7 text-white">
            <img
              src={ASSET_IMAGES.portalBanner}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-40"
            />
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[2px] gold-hairline" />
            <div className="relative z-10 flex flex-col items-center">
              <div className="w-16 h-16 rounded-2xl bg-amber-400/15 border border-amber-300/45 text-amber-300 flex items-center justify-center shadow-lg mb-4">
                <Lock className="w-8 h-8" />
              </div>
              <h1 className="text-2xl font-black text-white">
                {isSetup ? 'إعداد كلمة مرور لوحة الأدمن' : 'دخول لوحة الأدمن'}
              </h1>
              <p className="text-xs text-amber-200/90 font-semibold mt-1">
                {data.settings.platformName} · {data.settings.teacherName}
              </p>
            </div>
          </div>

          <div className="p-7 sm:p-8">
            <p className="text-sm text-slate-600 leading-relaxed">
              {isSetup
                ? 'لأول مرة: اختر كلمة مرور خاصة بك (4 أحرف أو أرقام على الأقل) لحماية الموافقات والاختبارات وإعدادات المنصة.'
                : 'أدخل كلمة المرور للوصول إلى متابعة الطلاب، الموافقات الفورية، وإضافة الاختبارات والملفات.'}
            </p>
            {authStatus.checking ? (
              <div className="py-10 flex items-center justify-center text-[#0d1f47]">
                <Loader2 className="w-7 h-7 animate-spin" />
              </div>
            ) : (
              <form onSubmit={handlePinSubmit} className="mt-6 space-y-4">
                <input
                  type="password"
                  dir="ltr"
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value)}
                  placeholder={isSetup ? 'كلمة مرور جديدة' : '••••'}
                  autoFocus
                  className="w-full text-center tracking-widest text-2xl font-black rounded-2xl border border-slate-300 bg-[#f8f7f4] px-4 py-3 text-[#0d1f47] focus:border-[#0d1f47] focus:bg-white focus:outline-none focus:ring-4 focus:ring-amber-200/50"
                />
                {isSetup && (
                  <input
                    type="password"
                    dir="ltr"
                    value={pinConfirm}
                    onChange={(e) => setPinConfirm(e.target.value)}
                    placeholder="تأكيد كلمة المرور"
                    className="w-full text-center tracking-widest text-xl font-black rounded-2xl border border-slate-300 bg-[#f8f7f4] px-4 py-3 text-[#0d1f47] focus:border-[#0d1f47] focus:bg-white focus:outline-none focus:ring-4 focus:ring-amber-200/50"
                  />
                )}
                {pinError && <p className="text-sm font-bold text-rose-600">{pinError}</p>}
                <button
                  type="submit"
                  disabled={isLoggingIn}
                  className="btn-3d w-full rounded-2xl bg-gradient-to-l from-[#0d1f47] to-[#1a3a73] border border-amber-300/30 px-5 py-3.5 text-base font-black text-amber-200 cursor-pointer disabled:opacity-60"
                >
                  {isLoggingIn
                    ? 'جاري التحقق...'
                    : isSetup
                      ? 'حفظ كلمة المرور ودخول لوحة التحكم'
                      : 'دخول إلى لوحة التحكم'}
                </button>
              </form>
            )}
            <button
              type="button"
              onClick={onBackToPortal}
              className="mt-5 text-sm font-semibold text-slate-500 hover:text-[#0d1f47] cursor-pointer"
            >
              العودة إلى واجهة الطلاب
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Student handlers
  const handleSaveStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStudent?.name?.trim()) return;
    const payload: Student = {
      id: editingStudent.id ?? generateId('stu'),
      name: editingStudent.name.trim(),
      parentPhone: (editingStudent.parentPhone ?? '').trim(),
      gradeId: editingStudent.gradeId ?? data.grades[0]?.id ?? '',
      status: editingStudent.status ?? 'approved',
      notes: (editingStudent.notes ?? '').trim(),
      createdAt: editingStudent.createdAt ?? new Date().toISOString(),
    };
    try {
      const { student: saved } = await upsertStudentOnServer(payload);
      onUpdateData((prev) => {
        const exists = prev.students.some((s) => s.id === saved.id);
        return {
          ...prev,
          students: exists
            ? prev.students.map((s) => (s.id === saved.id ? saved : s))
            : [saved, ...prev.students],
        };
      });
      setEditingStudent(null);
      onNotify(editingStudent.id ? 'تم تحديث بيانات الطالب.' : 'تمت إضافة الطالب بنجاح.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'تعذر حفظ بيانات الطالب.', 'error');
    }
  };

  const handleImportStudentsExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const { students: imported, skipped } = await importStudentsFromExcel(
        file,
        data.grades,
        data.grades[0]?.id ?? ''
      );
      if (imported.length === 0) {
        onNotify('لم يتم العثور على طلاب صالحين في الملف.', 'error');
        return;
      }
      const res = await importStudentsOnServer(imported);
      onUpdateData((prev) => ({
        ...prev,
        students: res.students,
      }));
      onNotify(
        `تم استيراد ${res.added} طالب بنجاح${skipped ? ` (تجاوز ${skipped} صف فارغ)` : ''}.`,
        'success'
      );
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'تعذرت قراءة ملف الإكسل. تأكد من تنسيق الأعمدة.',
        'error'
      );
    } finally {
      e.target.value = '';
    }
  };

  // Exam handlers
  const handleSaveExam = async (exam: Exam) => {
    try {
      const { exam: saved } = await upsertExamOnServer(exam);
      onUpdateData((prev) => {
        const exists = prev.exams.some((ex) => ex.id === saved.id);
        return {
          ...prev,
          exams: exists ? prev.exams.map((ex) => (ex.id === saved.id ? saved : ex)) : [saved, ...prev.exams],
        };
      });
      setEditingExam(null);
      setIsShortQuizMode(false);
      onNotify('تم حفظ الاختبار بنجاح على الخادم وإتاحته لجميع الطلاب.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'تعذر حفظ الاختبار على الخادم.', 'error');
    }
  };

  const toggleExamActive = async (examId: string) => {
    const target = data.exams.find((e) => e.id === examId);
    if (!target) return;
    try {
      const { exam: saved } = await upsertExamOnServer({ ...target, isActive: !target.isActive });
      onUpdateData((prev) => ({
        ...prev,
        exams: prev.exams.map((ex) => (ex.id === examId ? saved : ex)),
      }));
      onNotify('تم تحديث حالة ظهور الاختبار للطلاب.', 'info');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'تعذر تحديث حالة الاختبار.', 'error');
    }
  };

  // Grade handlers
  const handleSaveGrade = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gradeForm?.name.trim()) return;
    const isEdit = Boolean(gradeForm.id);
    const nextGrades = isEdit
      ? data.grades.map((g) =>
          g.id === gradeForm.id
            ? {
                ...g,
                name: gradeForm.name.trim(),
                shortLabel: gradeForm.shortLabel.trim() || g.shortLabel,
                stage: gradeForm.stage.trim() || g.stage,
                gradient: gradeForm.gradient,
                iconSymbol: gradeForm.iconSymbol.trim() || gradeForm.shortLabel.trim(),
              }
            : g
        )
      : (() => {
          const nextOrder = data.grades.length + 1;
          const resolvedSymbol = gradeForm.iconSymbol.trim() || gradeForm.shortLabel.trim() || String(nextOrder);
          const newGrade: Grade = {
            id: generateId('grade'),
            name: gradeForm.name.trim(),
            shortLabel: gradeForm.shortLabel.trim() || resolvedSymbol,
            stage: gradeForm.stage.trim() || 'مرحلة جديدة',
            gradient: gradeForm.gradient,
            order: nextOrder,
            iconSymbol: resolvedSymbol,
          };
          return [...data.grades, newGrade];
        })();
    try {
      await saveGradesOnServer(nextGrades);
      onUpdateData((prev) => ({ ...prev, grades: nextGrades }));
      setGradeForm(null);
      onNotify(isEdit ? 'تم تعديل الصف الدراسي.' : 'تمت إضافة صف دراسي جديد بنجاح.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'تعذر حفظ الصف الدراسي.', 'error');
    }
  };

  const openNewGradeModal = (presetStage = 'المرحلة الثانوية', presetSymbol = '') => {
    const nextNum = data.grades.length + 1;
    setGradeForm({
      name: '',
      shortLabel: presetSymbol || String(nextNum),
      stage: presetStage,
      gradient: presetStage.includes('الثانوية') ? 'violet' : 'sky',
      iconSymbol: presetSymbol || String(nextNum),
    });
  };

  const openPdfConverterExam = () => {
    setIsShortQuizMode(false);
    setAutoOpenPdfConverter(true);
    setEditingExam('new');
  };

  const handleQuickAddSecondaryGrades = async (presets: typeof SECONDARY_STAGE_PRESETS) => {
    const existingKeys = new Set(data.grades.map((g) => normalizeGradeKey(g.name)));
    const toAdd = presets.filter((p) => !existingKeys.has(normalizeGradeKey(p.name)));
    if (toAdd.length === 0) {
      onNotify('هذه الصفوف مضافة بالفعل في المنصة.', 'info');
      return;
    }
    const baseOrder = data.grades.length;
    const newGrades: Grade[] = toAdd.map((p, idx) => ({
      id: generateId('grade'),
      name: p.name,
      shortLabel: p.shortLabel,
      stage: p.stage,
      gradient: p.gradient,
      order: baseOrder + idx + 1,
      iconSymbol: p.iconSymbol,
    }));
    const nextGrades = [...data.grades, ...newGrades];
    try {
      await saveGradesOnServer(nextGrades);
      onUpdateData((prev) => ({ ...prev, grades: nextGrades }));
      onNotify(
        toAdd.length === 1
          ? `تمت إضافة "${toAdd[0].name}" بنجاح وأصبح متاحاً فوراً في المنصة.`
          : `تمت إضافة ${toAdd.length} صفوف من المرحلة الثانوية بنجاح وأصبحت متاحة فوراً للطلاب!`,
        'success'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'تعذر إضافة الصفوف.', 'error');
    }
  };

  // Teacher Photo Upload (base64 stored in localStorage & embedded in standalone HTML!)
  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      onNotify('يفضل اختيار صورة أقل من 2 ميجابايت لضمان سرعة الحفظ.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setSettingsDraft((prev) => ({ ...prev, avatarUrl: reader.result as string }));
        onNotify('تم تحميل صورتك — اضغط "حفظ الإعدادات" لتطبيقها في المنصة.', 'info');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanNewPin = newAdminPinInput.trim();
    if (cleanNewPin && cleanNewPin.length < 4) {
      onNotify('كلمة المرور الجديدة يجب أن تكون 4 أحرف أو أرقام على الأقل.', 'error');
      return;
    }
    try {
      const { settings: saved } = await saveSettingsOnServer({
        ...settingsDraft,
        ...(cleanNewPin ? { newAdminPin: cleanNewPin } : {}),
      });
      setSettingsDraft(saved);
      setNewAdminPinInput('');
      onUpdateData((prev) => ({ ...prev, settings: saved }));
      onNotify(
        cleanNewPin
          ? 'تم حفظ إعدادات المنصة وتحديث كلمة مرور الأدمن بنجاح.'
          : 'تم حفظ إعدادات المنصة بنجاح لجميع الأجهزة.',
        'success'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'تعذر حفظ الإعدادات.', 'error');
    }
  };

  // JSON Backup / Restore
  const handleDownloadJson = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `نسخة_احتياطية_المنصة_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('تم تحميل النسخة الاحتياطية بنجاح.', 'success');
  };

  const handleRestoreJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as PlatformData;
      if (!parsed.grades || !parsed.subjects || !parsed.settings) {
        throw new Error('ملف النسخة الاحتياطية غير صالح.');
      }
      const restored = await importBackupOnServer(parsed);
      onUpdateData(() => restored);
      setSettingsDraft(restored.settings);
      onNotify('تمت استعادة النسخة الاحتياطية وحفظها على الخادم بنجاح.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'ملف النسخة الاحتياطية غير صالح.', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      onNotify('تم نسخ رابط المنصة لمشاركته مع الطلاب.', 'success');
    } catch {
      onNotify('يمكنك نسخ الرابط مباشرة من شريط العنوان في المتصفح.', 'info');
    }
  };

  const visibleExams = data.exams.filter((ex) => {
    const matchG = examGradeFilter === 'all' || ex.gradeId === examGradeFilter;
    const matchS = examSubjectFilter === 'all' || ex.subjectId === examSubjectFilter;
    return matchG && matchS;
  });

  const tabs: { id: AdminTab; label: string; icon: React.ReactNode }[] = [
    { id: 'analytics', label: 'الطلاب والتحليلات', icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'exams', label: 'إدارة الاختبارات', icon: <FileText className="w-4 h-4" /> },
    { id: 'grades', label: 'الصفوف والمواد', icon: <GraduationCap className="w-4 h-4" /> },
    { id: 'settings', label: 'صورة المعلم والإعدادات', icon: <Settings className="w-4 h-4" /> },
    { id: 'export', label: 'تصدير HTML ومشاركة', icon: <Share2 className="w-4 h-4" /> },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      {/* Executive Royal-Navy Admin Header Banner */}
      <div className="relative overflow-hidden rounded-[28px] royal-banner-bg text-white px-5 sm:px-8 py-6 shadow-[0_24px_56px_-22px_rgba(7,17,38,0.65)] border border-amber-300/25">
        <img
          src={ASSET_IMAGES.portalBanner}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-40"
        />
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-l from-[#071126]/92 via-[#0d1f47]/78 to-[#071126]/65" />
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[2px] gold-hairline" />

        <div className="relative z-10 flex flex-wrap items-center justify-between gap-5">
          <div className="flex items-center gap-4 min-w-0">
            <img
              src={data.settings.avatarUrl || ASSET_IMAGES.teacher}
              alt={data.settings.teacherName}
              referrerPolicy="no-referrer"
              className="hidden sm:block w-14 h-16 rounded-2xl object-cover object-top border-2 border-amber-300/80 shadow-lg shrink-0"
            />
            <div className="min-w-0">
              <div className="text-xs font-bold text-amber-300">
                {data.settings.platformName} · {data.settings.teacherName}
              </div>
              <h1 className="text-2xl sm:text-3xl font-black text-white mt-0.5">لوحة تحكم الأدمن</h1>
              <p className="text-xs sm:text-sm text-slate-200/90 mt-1 max-w-2xl">
                متابعة الطلاب وتحليل مستوياتهم، إرسال تقارير واتساب لأولياء الأمور، إدارة الصفوف والاختبارات والملخصات.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openNewGradeModal('المرحلة الثانوية')}
              className="btn-3d inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-amber-200/30 px-3.5 py-2 text-xs sm:text-sm font-bold text-white cursor-pointer"
            >
              <GraduationCap className="w-4 h-4 text-amber-300" />
              <span>إضافة صف جديد</span>
            </button>
            <button
              type="button"
              onClick={openPdfConverterExam}
              className="btn-3d inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-amber-200/30 px-3.5 py-2 text-xs sm:text-sm font-bold text-white cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-amber-300" />
              <span>تحويل PDF لاختبار</span>
            </button>
            <button
              type="button"
              onClick={() => setShowResourceModal(true)}
              className="btn-3d inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-l from-amber-400 to-orange-500 px-3.5 py-2 text-xs sm:text-sm font-black text-slate-950 cursor-pointer"
            >
              <FolderPlus className="w-4 h-4" />
              <span>إضافة ملف / ملخص</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setIsShortQuizMode(false);
                setAutoOpenPdfConverter(false);
                setEditingExam('new');
              }}
              className="btn-3d inline-flex items-center gap-1.5 rounded-xl bg-white text-[#0d1f47] hover:bg-amber-50 px-3.5 py-2 text-xs sm:text-sm font-black cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>اختبار جديد</span>
            </button>
            <button
              type="button"
              onClick={() => setShowPosterModal(true)}
              className="btn-3d inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-l from-amber-300 via-amber-400 to-orange-400 px-3.5 py-2 text-xs sm:text-sm font-black text-slate-950 cursor-pointer"
            >
              <QrCode className="w-4 h-4" />
              <span>بوستر الباركود</span>
            </button>
            <button
              type="button"
              disabled={isExportingHtml}
              onClick={handleExportHtml}
              className="btn-3d inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3.5 py-2 text-xs sm:text-sm font-bold text-white cursor-pointer disabled:opacity-60"
            >
              <FileCode2 className="w-4 h-4" />
              <span>{isExportingHtml ? 'جاري التجهيز...' : 'تحميل HTML'}</span>
            </button>
            <button
              type="button"
              onClick={async () => {
                await logoutAdmin();
                onLock();
                onNotify('تم قفل لوحة الأدمن وتسجيل الخروج.', 'info');
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-rose-600/80 border border-white/20 px-3.5 py-2 text-xs sm:text-sm font-bold text-white cursor-pointer transition"
            >
              <LogOut className="w-4 h-4" />
              <span>خروج</span>
            </button>
          </div>
        </div>
      </div>

      {/* Segmented Navigation Tabs */}
      <div className="mt-6 flex flex-wrap gap-1.5 p-1.5 rounded-2xl bg-white border border-slate-200/90 shadow-sm">
        {tabs.map((t) => {
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold transition whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-[#0d1f47] text-amber-300 shadow-sm'
                  : 'text-slate-600 hover:text-[#0d1f47] hover:bg-slate-100'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: ANALYTICS & STUDENTS */}
      {activeTab === 'analytics' && (
        <div className="mt-6 space-y-6">
          {/* KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
            <div className="rounded-2xl bg-white border border-slate-200/90 p-5 shadow-[0_12px_28px_-18px_rgba(7,17,38,0.2)]">
              <div className="text-xs font-bold text-slate-500">إجمالي الطلاب</div>
              <div className="text-3xl font-black text-[#0d1f47] mt-1">{data.students.length}</div>
            </div>
            <div className="rounded-2xl bg-white border border-slate-200 p-5">
              <div className="text-xs font-bold text-slate-500">الاختبارات المنجزة</div>
              <div className="text-3xl font-black text-indigo-700 mt-1">{data.attempts.length}</div>
            </div>
            <div className="rounded-2xl bg-white border border-slate-200 p-5">
              <div className="text-xs font-bold text-slate-500">المعدل العام للطلاب</div>
              <div className="text-3xl font-black text-emerald-700 mt-1">
                {data.attempts.length ? `${overallAvg}%` : '—'}
              </div>
            </div>
            <div className="rounded-2xl bg-white border border-slate-200 p-5">
              <div className="text-xs font-bold text-slate-500">الاختبارات المفعّلة</div>
              <div className="text-3xl font-black text-amber-600 mt-1">
                {data.exams.filter((e) => e.isActive).length}
              </div>
            </div>
          </div>

          {/* Subject Performance Bars */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-3xl bg-white border border-slate-200 p-6">
              <h2 className="text-lg font-black text-slate-900 mb-4">تحليل الأداء حسب المادة</h2>
              <div className="space-y-4">
                {data.subjects.map((sub) => {
                  const subAtt = data.attempts.filter((a) => a.subjectId === sub.id);
                  const avg = subAtt.length
                    ? Math.round(subAtt.reduce((acc, a) => acc + a.percentage, 0) / subAtt.length)
                    : 0;
                  const preset = GRADIENT_PRESETS[sub.gradient];
                  return (
                    <div key={sub.id}>
                      <div className="flex items-center justify-between text-sm font-bold text-slate-800 mb-1.5 tabular-nums">
                        <span>{sub.name}</span>
                        <span>{subAtt.length ? `${avg}% · ${subAtt.length} محاولة` : 'لا توجد محاولات بعد'}</span>
                      </div>
                      <div className="h-3.5 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={`h-full bg-gradient-to-l ${preset.bgGradient} transition-all duration-500`}
                          style={{ width: `${avg}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-3xl bg-white border border-slate-200 p-6">
              <h2 className="text-lg font-black text-slate-900 mb-4">توزيع مستويات الطلاب</h2>
              <div className="space-y-3.5 tabular-nums">
                {[
                  { label: 'ممتاز', color: 'from-emerald-500 to-teal-500' },
                  { label: 'جيد جداً', color: 'from-sky-500 to-blue-500' },
                  { label: 'جيد', color: 'from-amber-400 to-orange-500' },
                  { label: 'يحتاج متابعة', color: 'from-rose-500 to-pink-500' },
                ].map((lvl) => {
                  const count = studentStats.filter((s) => s.level === lvl.label).length;
                  const pct = data.students.length ? Math.round((count / data.students.length) * 100) : 0;
                  return (
                    <div key={lvl.label}>
                      <div className="flex items-center justify-between text-sm font-bold text-slate-700 mb-1">
                        <span>{lvl.label}</span>
                        <span>{count} طالب ({pct}%)</span>
                      </div>
                      <div className="h-3 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={`h-full bg-gradient-to-l ${lvl.color} transition-all duration-500`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Grade Performance Breakdown */}
          <div className="rounded-3xl bg-white border border-slate-200 p-6">
            <h2 className="text-lg font-black text-slate-900 mb-4">الأداء والمشاركة حسب الصف الدراسي</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 tabular-nums">
              {data.grades.map((g) => {
                const gStudents = data.students.filter((s) => s.gradeId === g.id).length;
                const gAttempts = data.attempts.filter((a) => a.gradeId === g.id);
                const gAvg = gAttempts.length
                  ? Math.round(gAttempts.reduce((acc, a) => acc + a.percentage, 0) / gAttempts.length)
                  : 0;
                const preset = GRADIENT_PRESETS[g.gradient];
                return (
                  <div key={g.id} className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4">
                    <div className="flex items-center justify-between gap-2 text-sm font-extrabold text-slate-900">
                      <span className="truncate">{g.name}</span>
                      <span className={preset.text}>{gAttempts.length ? `${gAvg}%` : '—'}</span>
                    </div>
                    <div className="h-2.5 rounded-full bg-slate-200 overflow-hidden mt-2">
                      <div
                        className={`h-full bg-gradient-to-l ${preset.bgGradient} transition-all duration-500`}
                        style={{ width: `${gAvg}%` }}
                      />
                    </div>
                    <div className="mt-2 text-xs text-slate-500">
                      {gStudents} طالب · {gAttempts.length} محاولة اختبار
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Pending Approvals Banner */}
          {pendingCount > 0 && (
            <div className="rounded-3xl bg-amber-50 border border-amber-200 p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="text-base font-black text-amber-900 tabular-nums">
                  يوجد {pendingCount} طالب بانتظار موافقتك للدخول إلى المنصة
                </div>
                <p className="text-xs sm:text-sm text-amber-800 mt-0.5">
                  لا يمكن لهؤلاء الطلاب تصفح الصفوف أو أداء الاختبارات حتى تضغط "موافقة".
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setFilterStatus('pending')}
                  className="rounded-xl bg-white border border-amber-300 px-4 py-2 text-xs font-bold text-amber-900 cursor-pointer"
                >
                  عرض طلبات الانتظار
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const { approved } = await approveAllPendingOnServer();
                      onUpdateData((prev) => ({
                        ...prev,
                        students: prev.students.map((s) =>
                          s.status === 'pending' ? { ...s, status: 'approved' } : s
                        ),
                      }));
                      if (approved.length > 0) setApprovalNotices(approved);
                      onNotify(`تمت الموافقة على ${approved.length} طالب — فُتحت لهم المنصة فوراً على جميع الأجهزة.`, 'success');
                    } catch (err) {
                      onNotify(err instanceof Error ? err.message : 'تعذر اعتماد الطلبات.', 'error');
                    }
                  }}
                  className="btn-3d rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  موافقة على الجميع
                </button>
              </div>
            </div>
          )}

          {/* Student Management Toolbar */}
          <div className="rounded-3xl bg-white border border-slate-200 p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <Users className="w-5 h-5 text-indigo-600" />
                <h2 className="text-xl font-black text-slate-900">قائمة الطلاب والموافقات وتقارير واتساب</h2>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setEditingStudent({
                      name: '',
                      parentPhone: '',
                      gradeId: data.grades[0]?.id ?? '',
                      status: 'approved',
                      notes: '',
                    })
                  }
                  className="btn-3d inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  إضافة طالب
                </button>
                <button
                  type="button"
                  onClick={() => studentExcelRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  استيراد إكسل
                </button>
                <input
                  ref={studentExcelRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  className="hidden"
                  onChange={handleImportStudentsExcel}
                />
                <button
                  type="button"
                  onClick={() => downloadStudentsTemplate(data.grades)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-700 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  قالب الإكسل
                </button>
                <button
                  type="button"
                  onClick={() =>
                    exportStudentsResultsToExcel({
                      students: data.students,
                      attempts: data.attempts,
                      grades: data.grades,
                      subjects: data.subjects,
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 px-3.5 py-2 text-xs font-bold text-emerald-800 cursor-pointer"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  تصدير النتائج إكسل
                </button>
              </div>
            </div>

            {/* Search & Filters */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={studentQuery}
                  onChange={(e) => setStudentQuery(e.target.value)}
                  placeholder="بحث باسم الطالب أو رقم ولي الأمر..."
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 pr-10 pl-4 py-2.5 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none"
                />
              </div>
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value as 'all' | StudentStatus)}
                className="rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none"
              >
                <option value="all">جميع الحالات</option>
                <option value="pending">بانتظار الموافقة ({pendingCount})</option>
                <option value="approved">مقبول ومفعّل</option>
                <option value="blocked">موقوف / مرفوض</option>
              </select>
              <select
                value={filterGrade}
                onChange={(e) => setFilterGrade(e.target.value)}
                className="rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none"
              >
                <option value="all">جميع الصفوف</option>
                {data.grades.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
              <select
                value={filterLevel}
                onChange={(e) => setFilterLevel(e.target.value)}
                className="rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none"
              >
                <option value="all">جميع المستويات</option>
                <option value="ممتاز">ممتاز</option>
                <option value="جيد جداً">جيد جداً</option>
                <option value="جيد">جيد</option>
                <option value="يحتاج متابعة">يحتاج متابعة</option>
                <option value="لم يختبر">لم يختبر بعد</option>
              </select>
            </div>

            {/* Table */}
            <div className="overflow-x-auto rounded-2xl border border-slate-200">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="py-3 px-4 text-right font-bold">اسم الطالب</th>
                    <th className="py-3 px-4 text-right font-bold">الحالة</th>
                    <th className="py-3 px-4 text-right font-bold">الصف</th>
                    <th className="py-3 px-4 text-right font-bold">رقم ولي الأمر</th>
                    <th className="py-3 px-4 text-right font-bold">الاختبارات</th>
                    <th className="py-3 px-4 text-right font-bold">المعدل</th>
                    <th className="py-3 px-4 text-right font-bold">المستوى</th>
                    <th className="py-3 px-4 text-right font-bold">الموافقة وتقرير واتساب</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredStudents.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-500">
                        {data.students.length === 0
                          ? 'لا يوجد طلاب مسجلون بعد. سيظهر كل طالب هنا تلقائياً عند طلبه الدخول للمنصة أو يمكنك إضافة طلاب يدوياً / استيراد ملف إكسل.'
                          : 'لا توجد نتائج تطابق البحث الحالي.'}
                      </td>
                    </tr>
                  ) : (
                    filteredStudents.map((item) => {
                      const stu = item.student;
                      const grade = data.grades.find((g) => g.id === stu.gradeId);
                      const quickMsg =
                        stu.status === 'pending'
                          ? buildApprovalGrantedMessage({
                              student: stu,
                              gradeName: grade?.name ?? '',
                              settings: data.settings,
                            })
                          : buildParentFullReportMessage({
                              student: stu,
                              grade,
                              subjects: data.subjects,
                              attempts: data.attempts,
                              settings: data.settings,
                            });
                      const quickWa = buildWhatsAppUrl(
                        stu.parentPhone,
                        quickMsg,
                        data.settings.defaultCountryCode
                      );
                      const levelStyle =
                        item.avg !== null
                          ? getPerformanceLevel(item.avg).colorClass
                          : 'text-slate-500';
                      const statusLabel =
                        stu.status === 'approved'
                          ? 'مقبول'
                          : stu.status === 'blocked'
                            ? 'موقوف'
                            : 'بانتظار الموافقة';
                      const statusColor =
                        stu.status === 'approved'
                          ? 'text-emerald-700'
                          : stu.status === 'blocked'
                            ? 'text-rose-700'
                            : 'text-amber-700';

                      return (
                        <tr key={stu.id} className="hover:bg-slate-50/70 transition">
                          <td className="py-3 px-4 font-extrabold text-slate-900">
                            <div>{stu.name}</div>
                            {(stu.lastSeenAt || stu.createdAt) && (
                              <div className="text-[11px] font-medium text-slate-500 mt-0.5 tabular-nums">
                                آخر دخول:{' '}
                                {new Date(stu.lastSeenAt || stu.createdAt).toLocaleString('ar-SA', {
                                  dateStyle: 'short',
                                  timeStyle: 'short',
                                })}
                              </div>
                            )}
                          </td>
                          <td className={`py-3 px-4 font-bold whitespace-nowrap ${statusColor}`}>{statusLabel}</td>
                          <td className="py-3 px-4 text-slate-700">{grade?.name ?? 'لم يُحدد الصف بعد'}</td>
                          <td className="py-3 px-4 font-semibold text-slate-800 tabular-nums" dir="ltr">
                            {formatPhoneDisplay(stu.parentPhone)}
                          </td>
                          <td className="py-3 px-4 font-bold tabular-nums text-slate-700">
                            {item.attemptsCount}
                          </td>
                          <td className="py-3 px-4 font-black tabular-nums text-indigo-700">
                            {item.avg !== null ? `${item.avg}%` : '—'}
                          </td>
                          <td className={`py-3 px-4 font-bold ${levelStyle}`}>{item.level}</td>
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-1.5 whitespace-nowrap">
                              {stu.status !== 'approved' && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      const { student: approvedStudent } = await setStudentStatusOnServer(
                                        stu.id,
                                        'approved'
                                      );
                                      onUpdateData((prev) => ({
                                        ...prev,
                                        students: prev.students.map((s) =>
                                          s.id === stu.id ? approvedStudent : s
                                        ),
                                      }));
                                      setApprovalNotices([approvedStudent]);
                                      onNotify(
                                        `تمت الموافقة على دخول الطالب "${stu.name}" — فُتح له الدخول فوراً من أي جهاز!`,
                                        'success'
                                      );
                                    } catch (err) {
                                      onNotify(err instanceof Error ? err.message : 'تعذر اعتماد الطالب.', 'error');
                                    }
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-2.5 py-1.5 text-xs font-bold text-white cursor-pointer"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  موافقة
                                </button>
                              )}
                              {stu.status !== 'blocked' && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      const { student: blockedStudent } = await setStudentStatusOnServer(
                                        stu.id,
                                        'blocked'
                                      );
                                      onUpdateData((prev) => ({
                                        ...prev,
                                        students: prev.students.map((s) =>
                                          s.id === stu.id ? blockedStudent : s
                                        ),
                                      }));
                                      onNotify(`تم إيقاف حساب الطالب "${stu.name}".`, 'info');
                                    } catch (err) {
                                      onNotify(err instanceof Error ? err.message : 'تعذر إيقاف الحساب.', 'error');
                                    }
                                  }}
                                  aria-label="إيقاف الطالب"
                                  title="إيقاف / منع الدخول"
                                  className="p-1.5 rounded-lg text-amber-600 hover:bg-amber-50 cursor-pointer"
                                >
                                  <Ban className="w-4 h-4" />
                                </button>
                              )}
                              <a
                                href={quickWa}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2.5 py-1.5 text-xs font-bold text-emerald-800"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                                واتساب
                              </a>
                              <button
                                type="button"
                                onClick={() => setReportStudent(stu)}
                                className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 px-2.5 py-1.5 text-xs font-bold text-indigo-700 cursor-pointer"
                              >
                                تحليل
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingStudent(stu)}
                                aria-label="تعديل الطالب"
                                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 hover:text-slate-900 cursor-pointer"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmDelete({
                                    title: `حذف الطالب "${stu.name}" وجميع سجلاته؟`,
                                    onConfirm: async () => {
                                      try {
                                        await deleteStudentOnServer(stu.id);
                                        onUpdateData((prev) => ({
                                          ...prev,
                                          students: prev.students.filter((s) => s.id !== stu.id),
                                          attempts: prev.attempts.filter((a) => a.studentId !== stu.id),
                                        }));
                                        onNotify('تم حذف الطالب.', 'info');
                                      } catch (err) {
                                        onNotify(err instanceof Error ? err.message : 'تعذر حذف الطالب.', 'error');
                                      }
                                    },
                                  })
                                }
                                aria-label="حذف الطالب"
                                className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: EXAMS MANAGEMENT */}
      {activeTab === 'exams' && (
        <div className="mt-6 space-y-5">
          <div className="rounded-3xl bg-white border border-slate-200 p-6 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={examGradeFilter}
                onChange={(e) => setExamGradeFilter(e.target.value)}
                className="rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm font-semibold"
              >
                <option value="all">جميع الصفوف</option>
                {data.grades.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
              <select
                value={examSubjectFilter}
                onChange={(e) => setExamSubjectFilter(e.target.value)}
                className="rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm font-semibold"
              >
                <option value="all">جميع المواد</option>
                {data.subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleBulkToggleExams(false)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 px-3.5 py-2.5 text-xs font-bold text-amber-800 cursor-pointer"
              >
                <EyeOff className="w-4 h-4" />
                إلغاء / إخفاء الكل المعروض
              </button>
              <button
                type="button"
                onClick={() => handleBulkToggleExams(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-100 hover:bg-emerald-200 px-3.5 py-2.5 text-xs font-bold text-emerald-800 cursor-pointer"
              >
                <Eye className="w-4 h-4" />
                تفعيل الكل المعروض
              </button>
              <button
                type="button"
                onClick={openPdfConverterExam}
                className="btn-3d inline-flex items-center gap-2 rounded-xl bg-gradient-to-l from-sky-500 to-blue-600 px-4 py-2.5 text-sm font-extrabold text-white cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                تحويل PDF إلى اختبار تفاعلي
              </button>
              <button
                type="button"
                onClick={() => {
                  setAutoOpenPdfConverter(false);
                  setEditingExam('new');
                }}
                className="btn-3d inline-flex items-center gap-2 rounded-xl bg-gradient-to-l from-indigo-600 to-blue-600 px-5 py-2.5 text-sm font-extrabold text-white cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                إضافة اختبار يدوي / إكسل
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {visibleExams.length === 0 ? (
              <div className="rounded-3xl bg-white border border-slate-200 p-12 text-center text-slate-500">
                لا توجد اختبارات مطابقة للتصفية الحالية.
              </div>
            ) : (
              visibleExams.map((ex) => {
                const grade = data.grades.find((g) => g.id === ex.gradeId);
                const subject = data.subjects.find((s) => s.id === ex.subjectId);
                return (
                  <div
                    key={ex.id}
                    className={`rounded-2xl bg-white border p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                      ex.isActive ? 'border-slate-200' : 'border-amber-200 bg-amber-50/40'
                    }`}
                  >
                    <div>
                      <div className="text-lg font-extrabold text-slate-900">{ex.title}</div>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-500 tabular-nums">
                        <span>{grade?.name ?? '—'}</span>
                        <span>·</span>
                        <span>{subject?.name ?? '—'}</span>
                        <span>·</span>
                        <span>{ex.questions.length} سؤال</span>
                        <span>·</span>
                        <span>{ex.durationMinutes} دقيقة</span>
                        <span>·</span>
                        <span className={ex.isActive ? 'text-emerald-700' : 'text-amber-700'}>
                          {ex.isActive ? 'مفعّل للطلاب' : 'ملغى / مخفي مؤقتاً'}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => toggleExamActive(ex.id)}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold cursor-pointer ${
                          ex.isActive
                            ? 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                            : 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                        }`}
                      >
                        {ex.isActive ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        <span>{ex.isActive ? 'إلغاء / إخفاء' : 'تفعيل الاختبار'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingExam(ex)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-50 text-indigo-700 hover:bg-indigo-100 px-3.5 py-2 text-xs font-bold cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        تعديل الأسئلة
                      </button>
                      <button
                        type="button"
                        onClick={() => exportExamToJson(ex)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 px-3 py-2 text-xs font-bold cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        JSON
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmDelete({
                            title: `حذف اختبار "${ex.title}" نهائياً؟`,
                            onConfirm: async () => {
                              try {
                                await deleteExamOnServer(ex.id);
                                onUpdateData((prev) => ({
                                  ...prev,
                                  exams: prev.exams.filter((item) => item.id !== ex.id),
                                }));
                                onNotify('تم حذف الاختبار.', 'info');
                              } catch (err) {
                                onNotify(err instanceof Error ? err.message : 'تعذر حذف الاختبار.', 'error');
                              }
                            },
                          })
                        }
                        className="p-2 rounded-xl text-rose-600 hover:bg-rose-50 cursor-pointer"
                        aria-label="حذف الاختبار"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Attached Files & Summaries List inside Admin */}
          <div className="pt-6 border-t border-slate-200 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-black text-slate-900">
                الملفات والملخصات المرفوعة ({(data.resources ?? []).length})
              </h2>
              <button
                type="button"
                onClick={() => setShowResourceModal(true)}
                className="btn-3d inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-l from-amber-500 to-orange-500 px-4 py-2 text-xs font-extrabold text-white cursor-pointer"
              >
                <FolderPlus className="w-4 h-4" />
                <span>إضافة ملف / ملخص / اختبار قصير</span>
              </button>
            </div>
            {(data.resources ?? []).length === 0 ? (
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-6 text-center text-sm text-slate-500">
                لم يتم رفع ملفات أو ملخصات بعد. يمكنك الإضافة من هنا أو مباشرة من أيقونة الإضافة داخل كل صف ومادة.
              </div>
            ) : (
              <div className="space-y-2.5">
                {(data.resources ?? []).map((res) => {
                  const gradeName = data.grades.find((g) => g.id === res.gradeId)?.name ?? '—';
                  const subName = data.subjects.find((s) => s.id === res.subjectId)?.name ?? '—';
                  return (
                    <div
                      key={res.id}
                      className="rounded-2xl bg-white border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className={`w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0 ${res.category === 'summary' ? 'bg-emerald-500' : 'bg-sky-500'}`}>
                          {res.category === 'summary' ? <BookText className="w-5 h-5" /> : <FileUp className="w-5 h-5" />}
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-extrabold text-slate-900 truncate">{res.title}</div>
                          <div className="text-xs text-slate-500">
                            {gradeName} · {subName} · {res.category === 'summary' ? 'ملخص' : 'ملف'}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {res.fileUrl && (
                          <a
                            href={res.fileUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="rounded-lg bg-sky-50 text-sky-700 hover:bg-sky-100 px-3 py-1.5 text-xs font-bold"
                          >
                            فتح الملف
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await deleteResourceOnServer(res.id);
                              onUpdateData((prev) => ({
                                ...prev,
                                resources: (prev.resources ?? []).filter((r) => r.id !== res.id),
                              }));
                              onNotify('تم حذف المحتوى.', 'info');
                            } catch (err) {
                              onNotify(err instanceof Error ? err.message : 'تعذر الحذف.', 'error');
                            }
                          }}
                          className="p-2 rounded-lg text-rose-500 hover:bg-rose-50 cursor-pointer"
                          aria-label="حذف المحتوى"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: GRADES & SUBJECTS */}
      {activeTab === 'grades' && (
        <div className="mt-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="text-xl font-black text-slate-900">الصفوف الدراسية (أيقونات ثلاثية الأبعاد)</h2>
            <button
              type="button"
              onClick={() => openNewGradeModal('المرحلة الابتدائية')}
              className="btn-3d inline-flex items-center gap-2 rounded-xl bg-gradient-to-l from-indigo-600 to-blue-600 px-5 py-2.5 text-sm font-bold text-white cursor-pointer"
            >
              <PlusCircle className="w-4 h-4" />
              إضافة صف جديد
            </button>
          </div>

          {/* 1-Click Secondary Stage Quick Add Card */}
          {(() => {
            const existingKeys = new Set(data.grades.map((g) => normalizeGradeKey(g.name)));
            const missingSecondary = SECONDARY_STAGE_PRESETS.filter(
              (p) => !existingKeys.has(normalizeGradeKey(p.name))
            );
            return (
              <div className="rounded-3xl bg-gradient-to-l from-violet-50 via-purple-50 to-indigo-50 border border-violet-200/90 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-violet-600 to-purple-600 text-white flex items-center justify-center shadow-md shrink-0">
                      <GraduationCap className="w-6 h-6" />
                    </div>
                    <div>
                      <h3 className="text-base font-black text-slate-900">
                        إضافة صفوف المرحلة الثانوية بنقرة واحدة
                      </h3>
                      <p className="text-xs text-slate-600 mt-0.5">
                        أضف أي صف ثانوي فوراً بأيقونة ثلاثية الأبعاد جاهزة، وبعدها يمكنك رفع اختبارات PDF لتحويلها مباشرة إلى اختبارات تفاعلية.
                      </p>
                    </div>
                  </div>
                  {missingSecondary.length > 0 && (
                    <button
                      type="button"
                      onClick={() => handleQuickAddSecondaryGrades(SECONDARY_STAGE_PRESETS)}
                      className="btn-3d inline-flex items-center gap-2 rounded-xl bg-gradient-to-l from-violet-600 to-indigo-600 px-4 py-2.5 text-xs sm:text-sm font-extrabold text-white cursor-pointer shrink-0"
                    >
                      <PlusCircle className="w-4 h-4" />
                      <span>إضافة المرحلة الثانوية كاملة ({missingSecondary.length})</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {SECONDARY_STAGE_PRESETS.map((preset) => {
                    const alreadyAdded = existingKeys.has(normalizeGradeKey(preset.name));
                    return (
                      <div
                        key={preset.name}
                        className="rounded-2xl bg-white border border-violet-200/70 p-3.5 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <Icon3D gradient={preset.gradient} symbol={preset.iconSymbol} size="md" />
                          <div className="min-w-0">
                            <div className="text-sm font-extrabold text-slate-900 truncate">
                              {preset.name}
                            </div>
                            <div className="text-[11px] text-slate-500">{preset.stage}</div>
                          </div>
                        </div>
                        {alreadyAdded ? (
                          <span className="inline-flex items-center gap-1 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-1.5 text-xs font-bold shrink-0">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            مضاف
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleQuickAddSecondaryGrades([preset])}
                            className="inline-flex items-center gap-1 rounded-xl bg-violet-600 hover:bg-violet-700 text-white px-3 py-1.5 text-xs font-bold cursor-pointer shrink-0"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            إضافة
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {data.grades.map((g) => (
              <div
                key={g.id}
                className="rounded-3xl bg-white border border-slate-200 p-5 flex items-center justify-between gap-4"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <Icon3D gradient={g.gradient} symbol={g.iconSymbol || g.shortLabel} size="md" />
                  <div className="min-w-0">
                    <div className="text-base font-extrabold text-slate-900 truncate">{g.name}</div>
                    <div className="text-xs text-slate-500 mt-0.5">{g.stage}</div>
                    <div className="text-xs font-bold text-indigo-700 mt-1 tabular-nums">
                      {data.exams.filter((e) => e.gradeId === g.id).length} اختبار
                    </div>
                  </div>
                </div>

                <div className="flex flex-col gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setGradeForm({
                        id: g.id,
                        name: g.name,
                        shortLabel: g.shortLabel,
                        stage: g.stage,
                        gradient: g.gradient,
                        iconSymbol: g.iconSymbol,
                      })
                    }
                    className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
                    aria-label="تعديل الصف"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmDelete({
                        title: `حذف "${g.name}"؟`,
                        onConfirm: async () => {
                          try {
                            const nextGrades = data.grades.filter((item) => item.id !== g.id);
                            await saveGradesOnServer(nextGrades);
                            onUpdateData((prev) => ({
                              ...prev,
                              grades: nextGrades,
                            }));
                            onNotify('تم حذف الصف.', 'info');
                          } catch (err) {
                            onNotify(err instanceof Error ? err.message : 'تعذر حذف الصف.', 'error');
                          }
                        },
                      })
                    }
                    className="p-2 rounded-lg text-rose-500 hover:bg-rose-50 cursor-pointer"
                    aria-label="حذف الصف"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Subjects Manager */}
          <div className="pt-6 border-t border-slate-200 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <h2 className="text-xl font-black text-slate-900">المواد الدراسية داخل كل صف</h2>
              <button
                type="button"
                onClick={() =>
                  setSubjectForm({
                    name: '',
                    description: 'اختبارات تفاعلية شاملة',
                    gradient: 'teal',
                    iconKey: 'book',
                  })
                }
                className="btn-3d inline-flex items-center gap-2 rounded-xl bg-gradient-to-l from-emerald-500 to-teal-600 px-5 py-2.5 text-sm font-bold text-white cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                إضافة مادة جديدة
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {data.subjects.map((s) => (
                <div
                  key={s.id}
                  className="rounded-3xl bg-white border border-slate-200 p-5 flex items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <Icon3D
                      gradient={s.gradient}
                      imageUrl={s.imageUrl}
                      alt={s.name}
                      iconKey={s.iconKey}
                      size="md"
                    />
                    <div className="min-w-0">
                      <div className="text-base font-extrabold text-slate-900 truncate">{s.name}</div>
                      <div className="text-xs text-slate-500 mt-0.5 line-clamp-1">{s.description}</div>
                      <div className="text-xs font-bold text-emerald-700 mt-1 tabular-nums">
                        {data.exams.filter((e) => e.subjectId === s.id).length} اختبار
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-col gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setSubjectForm({
                          id: s.id,
                          name: s.name,
                          description: s.description,
                          gradient: s.gradient,
                          iconKey: s.iconKey,
                        })
                      }
                      className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
                      aria-label="تعديل المادة"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    {data.subjects.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmDelete({
                            title: `حذف مادة "${s.name}"؟`,
                            onConfirm: async () => {
                              try {
                                const nextSubjects = data.subjects.filter((item) => item.id !== s.id);
                                await saveSubjectsOnServer(nextSubjects);
                                onUpdateData((prev) => ({
                                  ...prev,
                                  subjects: nextSubjects,
                                }));
                                onNotify('تم حذف المادة.', 'info');
                              } catch (err) {
                                onNotify(err instanceof Error ? err.message : 'تعذر حذف المادة.', 'error');
                              }
                            },
                          })
                        }
                        className="p-2 rounded-lg text-rose-500 hover:bg-rose-50 cursor-pointer"
                        aria-label="حذف المادة"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: TEACHER PROFILE & PLATFORM SETTINGS */}
      {activeTab === 'settings' && (
        <form onSubmit={handleSaveSettings} className="mt-6 rounded-3xl bg-white border border-slate-200 p-6 sm:p-8 space-y-6">
          <div className="space-y-5 pb-6 border-b border-slate-200">
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-6">
              <img
                src={settingsDraft.avatarUrl || ASSET_IMAGES.teacher}
                alt={settingsDraft.teacherName}
                className="w-28 h-28 rounded-3xl object-cover object-top shadow-lg ring-4 ring-indigo-50 shrink-0"
              />
              <div className="space-y-2">
                <h2 className="text-xl font-black text-slate-900">صورة المعلم الشخصية</h2>
                <p className="text-sm text-slate-600">
                  اختر من صورك المرفوعة أدناه أو ارفع صورة جديدة لتظهر في واجهة المنصة وفي ملف HTML المصدر.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => avatarUploadRef.current?.click()}
                    className="btn-3d inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white cursor-pointer"
                  >
                    <Upload className="w-4 h-4" />
                    رفع صورة أخرى
                  </button>
                  <input
                    ref={avatarUploadRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleAvatarUpload}
                  />
                </div>
              </div>
            </div>

            <div>
              <div className="text-xs font-bold text-slate-600 mb-2.5">اختر من صورك المرفوعة:</div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {TEACHER_PHOTOS.map((photo) => {
                  const selected = settingsDraft.avatarUrl === photo.url;
                  return (
                    <button
                      key={photo.id}
                      type="button"
                      onClick={() => setSettingsDraft((p) => ({ ...p, avatarUrl: photo.url }))}
                      className={`group text-right rounded-2xl overflow-hidden border-2 transition cursor-pointer ${
                        selected
                          ? 'border-indigo-600 ring-4 ring-indigo-100'
                          : 'border-slate-200 hover:border-indigo-300'
                      }`}
                    >
                      <div className="aspect-[3/4] w-full overflow-hidden bg-slate-100">
                        <img
                          src={photo.url}
                          alt={photo.label}
                          className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-200"
                        />
                      </div>
                      <div className={`px-2.5 py-2 text-xs font-bold ${selected ? 'text-indigo-700 bg-indigo-50/70' : 'text-slate-700 bg-white'}`}>
                        {photo.label}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <label className="block text-sm font-bold text-slate-800 mb-1.5">اسم المنصة</label>
              <input
                type="text"
                value={settingsDraft.platformName}
                onChange={(e) => setSettingsDraft((p) => ({ ...p, platformName: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-800 mb-1.5">اسم المعلم</label>
              <input
                type="text"
                value={settingsDraft.teacherName}
                onChange={(e) => setSettingsDraft((p) => ({ ...p, teacherName: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-sm font-bold text-slate-800 mb-1.5">الوصف التعريفي للمعلم</label>
              <input
                type="text"
                value={settingsDraft.teacherTitle}
                onChange={(e) => setSettingsDraft((p) => ({ ...p, teacherTitle: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-sm font-bold text-slate-800 mb-1.5">وصف المنصة في الواجهة</label>
              <textarea
                rows={2}
                value={settingsDraft.platformSubtitle}
                onChange={(e) => setSettingsDraft((p) => ({ ...p, platformSubtitle: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-800 mb-1.5">
                رقم الهاتف / واتساب المعلم (مع رمز الدولة)
              </label>
              <input
                type="tel"
                dir="ltr"
                value={settingsDraft.phoneNumber}
                onChange={(e) => setSettingsDraft((p) => ({ ...p, phoneNumber: e.target.value }))}
                placeholder="9665XXXXXXXX"
                className="w-full text-right rounded-xl border border-slate-300 px-4 py-2.5 text-sm tabular-nums"
              />
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-800 mb-1.5">رمز الدولة الافتراضي للأرقام المحلية</label>
              <select
                value={settingsDraft.defaultCountryCode}
                onChange={(e) => setSettingsDraft((p) => ({ ...p, defaultCountryCode: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm"
              >
                <option value="966">السعودية (+966)</option>
                <option value="20">مصر (+20)</option>
                <option value="971">الإمارات (+971)</option>
                <option value="965">الكويت (+965)</option>
                <option value="974">قطر (+974)</option>
                <option value="973">البحرين (+973)</option>
                <option value="968">عُمان (+968)</option>
                <option value="962">الأردن (+962)</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-800 mb-1.5">
                تغيير كلمة مرور لوحة الأدمن (اختياري)
              </label>
              <div className="relative">
                <input
                  type={showAdminPin ? 'text' : 'password'}
                  dir="ltr"
                  minLength={4}
                  value={newAdminPinInput}
                  onChange={(e) => setNewAdminPinInput(e.target.value)}
                  placeholder="اتركه فارغاً للإبقاء على كلمة المرور الحالية"
                  className="w-full text-right rounded-xl border border-slate-300 pl-11 pr-4 py-2.5 text-sm tabular-nums"
                />
                <button
                  type="button"
                  onClick={() => setShowAdminPin((v) => !v)}
                  aria-label={showAdminPin ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-indigo-600 cursor-pointer"
                >
                  {showAdminPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                {authStatus.usingEnv
                  ? 'ملاحظة: كلمة المرور مضبوطة حالياً عبر متغير البيئة (ADMIN_PIN) في إعدادات Secrets.'
                  : 'تُشفَّر كلمة المرور تلقائياً وتُحفظ على الخادم دون عرضها أو تخزينها في المتصفح.'}
              </p>
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-800 mb-1.5">الرسالة الترحيبية لزر واتساب المعلم</label>
              <input
                type="text"
                value={settingsDraft.whatsappMessage}
                onChange={(e) => setSettingsDraft((p) => ({ ...p, whatsappMessage: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm"
              />
            </div>

            <div className="sm:col-span-2 rounded-2xl bg-amber-50 border border-amber-200 p-4">
              <label className="inline-flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settingsDraft.requireAdminApproval}
                  onChange={(e) =>
                    setSettingsDraft((p) => ({ ...p, requireAdminApproval: e.target.checked }))
                  }
                  className="w-5 h-5 mt-0.5 rounded border-amber-300 text-indigo-600"
                />
                <div>
                  <div className="text-sm font-extrabold text-slate-900">
                    منع الطالب من الدخول إلى المنصة بدون موافقة الأدمن
                  </div>
                  <div className="text-xs text-slate-600 mt-0.5">
                    عند التفعيل، يظهر كل طالب جديد في قائمة الانتظار ولا تُفتح له الصفوف والاختبارات إلا بعد ضغط زر "موافقة".
                  </div>
                </div>
              </label>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 flex justify-end">
            <button
              type="submit"
              className="btn-3d inline-flex items-center gap-2 rounded-2xl bg-gradient-to-l from-indigo-600 to-blue-600 px-7 py-3 text-sm font-extrabold text-white cursor-pointer"
            >
              <Save className="w-4 h-4" />
              حفظ الإعدادات
            </button>
          </div>
        </form>
      )}

      {/* TAB 5: EXPORT HTML & SHARE */}
      {activeTab === 'export' && (
        <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="md:col-span-2 rounded-3xl bg-gradient-to-l from-[#071126] via-[#0d1f47] to-[#123163] p-7 text-white shadow-xl border border-amber-300/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <div className="inline-flex items-center gap-2 text-xs font-black text-amber-300">
                <QrCode className="w-4 h-4" />
                <span>تصميم احترافي جاهز للطباعة وواتساب</span>
              </div>
              <h2 className="text-2xl font-black">بوستر المنصة الرسمي مع باركود حقيقي</h2>
              <p className="text-sm text-slate-200 leading-relaxed">
                صورة فاخرة تجمع صورتك الشخصية واسم منصة العطار التعليمية مع باركود حقيقي قابل للمسح الفوري، يدخل منه الطالب مباشرة ويسجل اسمه ورقم الجوال دون انتظار موافقة الأدمن.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowPosterModal(true)}
              className="btn-3d shrink-0 inline-flex items-center gap-2 rounded-2xl bg-gradient-to-l from-amber-300 to-orange-400 px-6 py-3.5 text-sm font-black text-slate-950 cursor-pointer"
            >
              <QrCode className="w-5 h-5" />
              <span>فتح وتحميل البوستر</span>
            </button>
          </div>

          <div className="rounded-3xl bg-gradient-to-br from-emerald-500 to-teal-600 p-7 text-white shadow-xl">
            <FileCode2 className="w-10 h-10 mb-4" />
            <h2 className="text-2xl font-black">تحميل المنصة بصيغة HTML جاهزة</h2>
            <p className="text-sm text-white/90 mt-2 leading-relaxed">
              ملف HTML واحد مستقل يحتوي على جميع الصفوف، المواد، الاختبارات المفعّلة، صورتك الشخصية، ورقم الواتساب الخاص بك. يمكنك مشاركته مباشرة مع الطلاب عبر واتساب أو تليجرام ويعمل فوراً دون الحاجة لإنترنت أو خادم.
            </p>
            <button
              type="button"
              disabled={isExportingHtml}
              onClick={handleExportHtml}
              className="btn-3d mt-6 inline-flex items-center gap-2 rounded-2xl bg-white px-6 py-3 text-sm font-extrabold text-emerald-700 cursor-pointer disabled:opacity-60"
            >
              <Download className="w-4 h-4" />
              {isExportingHtml ? 'جاري تضمين الصور وتجهيز الملف...' : 'تحميل ملف HTML الآن'}
            </button>
          </div>

          <div className="rounded-3xl bg-white border border-slate-200 p-7 flex flex-col justify-between gap-6">
            <div>
              <h2 className="text-xl font-black text-slate-900">مشاركة الرابط والنسخ الاحتياطي</h2>
              <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                انسخ رابط المنصة لمشاركته، أو احفظ نسخة احتياطية كاملة (JSON) من جميع بيانات الطلاب والاختبارات والنتائج.
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={handleCopyLink}
                className="btn-3d inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-bold text-white cursor-pointer"
              >
                <Copy className="w-4 h-4" />
                نسخ رابط المنصة
              </button>
              <button
                type="button"
                onClick={handleDownloadJson}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-4 py-2.5 text-sm font-bold text-slate-800 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                حفظ نسخة JSON
              </button>
              <button
                type="button"
                onClick={() => jsonBackupRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-4 py-2.5 text-sm font-bold text-slate-800 cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                استعادة نسخة JSON
              </button>
              <input
                ref={jsonBackupRef}
                type="file"
                accept=".json"
                className="hidden"
                onChange={handleRestoreJson}
              />
              <button
                type="button"
                onClick={() =>
                  setConfirmDelete({
                    title: 'هل تريد إعادة ضبط المنصة إلى الإعدادات الافتراضية؟',
                    onConfirm: () => {
                      onResetDefaults();
                      onNotify('تمت إعادة ضبط المنصة.', 'info');
                    },
                  })
                }
                className="inline-flex items-center gap-2 rounded-xl bg-rose-50 hover:bg-rose-100 px-4 py-2.5 text-sm font-bold text-rose-700 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                إعادة ضبط المصنع
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODALS */}
      {editingExam && (
        <ExamEditorModal
          initialExam={editingExam === 'new' ? null : editingExam}
          grades={data.grades}
          subjects={data.subjects}
          defaultGradeId={examGradeFilter !== 'all' ? examGradeFilter : undefined}
          defaultSubjectId={examSubjectFilter !== 'all' ? examSubjectFilter : undefined}
          defaultIsShortQuiz={isShortQuizMode}
          autoOpenPdfConverter={autoOpenPdfConverter}
          onSave={(saved) => {
            setAutoOpenPdfConverter(false);
            setIsShortQuizMode(false);
            void handleSaveExam(saved);
          }}
          onClose={() => {
            setAutoOpenPdfConverter(false);
            setIsShortQuizMode(false);
            setEditingExam(null);
          }}
          onNotify={onNotify}
        />
      )}

      {showResourceModal && (
        <ResourceEditorModal
          grades={data.grades}
          subjects={data.subjects}
          defaultGradeId={examGradeFilter !== 'all' ? examGradeFilter : data.grades[0]?.id ?? ''}
          defaultSubjectId={examSubjectFilter !== 'all' ? examSubjectFilter : data.subjects[0]?.id ?? ''}
          isAdminUnlocked={true}
          onAdminUnlocked={() => {
            void onRefreshFromServer();
          }}
          onResourceCreated={(resource) => {
            onUpdateData((prev) => ({
              ...prev,
              resources: [resource, ...(prev.resources ?? [])],
            }));
          }}
          onLaunchShortQuiz={(gId, sId, autoPdf) => {
            setShowResourceModal(false);
            setExamGradeFilter(gId);
            setExamSubjectFilter(sId);
            setIsShortQuizMode(true);
            setAutoOpenPdfConverter(autoPdf);
            setEditingExam('new');
          }}
          onClose={() => setShowResourceModal(false)}
          onNotify={onNotify}
        />
      )}

      {reportStudent && (
        <StudentReportModal
          student={reportStudent}
          grade={data.grades.find((g) => g.id === reportStudent.gradeId)}
          subjects={data.subjects}
          attempts={data.attempts}
          settings={data.settings}
          onClose={() => setReportStudent(null)}
        />
      )}

      {editingStudent && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveStudent}
            className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-black text-slate-900">
                {editingStudent.id ? 'تعديل بيانات الطالب' : 'إضافة طالب جديد'}
              </h3>
              <button
                type="button"
                onClick={() => setEditingStudent(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div>
              <label className="block text-sm font-bold text-slate-800 mb-1">اسم الطالب</label>
              <input
                type="text"
                required
                value={editingStudent.name ?? ''}
                onChange={(e) => setEditingStudent((p) => ({ ...p, name: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-bold text-slate-800 mb-1">رقم واتساب ولي الأمر</label>
              <input
                type="tel"
                dir="ltr"
                value={editingStudent.parentPhone ?? ''}
                onChange={(e) => setEditingStudent((p) => ({ ...p, parentPhone: e.target.value }))}
                className="w-full text-right rounded-xl border border-slate-300 px-4 py-2.5 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-sm font-bold text-slate-800 mb-1">الصف الدراسي</label>
              <select
                value={editingStudent.gradeId ?? data.grades[0]?.id ?? ''}
                onChange={(e) => setEditingStudent((p) => ({ ...p, gradeId: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm"
              >
                {data.grades.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-bold text-slate-800 mb-1">حالة دخول الطالب</label>
              <select
                value={editingStudent.status ?? 'approved'}
                onChange={(e) =>
                  setEditingStudent((p) => ({ ...p, status: e.target.value as StudentStatus }))
                }
                className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm"
              >
                <option value="approved">مقبول (يستطيع الدخول والاختبار)</option>
                <option value="pending">بانتظار موافقة الأدمن</option>
                <option value="blocked">موقوف / ممنوع من الدخول</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-bold text-slate-800 mb-1">ملاحظات المعلم (تظهر بالتقرير)</label>
              <textarea
                rows={2}
                value={editingStudent.notes ?? ''}
                onChange={(e) => setEditingStudent((p) => ({ ...p, notes: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingStudent(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-bold text-slate-700 cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="btn-3d rounded-xl bg-indigo-600 px-5 py-2 text-sm font-bold text-white cursor-pointer"
              >
                حفظ
              </button>
            </div>
          </form>
        </div>
      )}

      {gradeForm && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveGrade}
            className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-black text-slate-900">
                {gradeForm.id ? 'تعديل الصف الدراسي' : 'إضافة صف دراسي جديد'}
              </h3>
              <button
                type="button"
                onClick={() => setGradeForm(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex items-center gap-4 rounded-2xl bg-slate-50 border border-slate-200 p-3.5">
              <Icon3D
                gradient={gradeForm.gradient}
                symbol={gradeForm.iconSymbol.trim() || gradeForm.shortLabel.trim() || 'ج'}
                size="md"
              />
              <div className="min-w-0">
                <div className="text-sm font-black text-slate-900 truncate">
                  {gradeForm.name.trim() || 'معاينة أيقونة الصف الجديد'}
                </div>
                <div className="text-xs text-slate-500 mt-0.5">
                  {gradeForm.stage.trim() || 'اختر المرحلة أدناه'}
                </div>
              </div>
            </div>
            <div>
              <label className="block text-sm font-bold text-slate-800 mb-1">اسم الصف</label>
              <input
                type="text"
                required
                value={gradeForm.name}
                onChange={(e) => setGradeForm((p) => (p ? { ...p, name: e.target.value } : p))}
                placeholder="مثال: الصف الأول الثانوي"
                className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1.5">اختيار سريع للمرحلة:</label>
              <div className="flex flex-wrap gap-1.5">
                {['رياض الأطفال', 'المرحلة الابتدائية', 'المرحلة المتوسطة', 'المرحلة الثانوية'].map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() =>
                      setGradeForm((p) => (p ? { ...p, stage: st } : p))
                    }
                    className={`rounded-lg px-2.5 py-1 text-xs font-bold border transition cursor-pointer ${
                      gradeForm.stage === st
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-bold text-slate-800 mb-1">المرحلة</label>
                <input
                  type="text"
                  value={gradeForm.stage}
                  onChange={(e) => setGradeForm((p) => (p ? { ...p, stage: e.target.value } : p))}
                  className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-800 mb-1">رمز الأيقونة</label>
                <input
                  type="text"
                  value={gradeForm.iconSymbol}
                  onChange={(e) =>
                    setGradeForm((p) =>
                      p ? { ...p, iconSymbol: e.target.value, shortLabel: e.target.value } : p
                    )
                  }
                  placeholder="مثال: 1ث"
                  className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-bold text-slate-800 mb-2">تدرج الألوان</label>
              <div className="grid grid-cols-4 gap-2">
                {GRADIENT_LIST.map((preset) => (
                  <button
                    key={preset.key}
                    type="button"
                    onClick={() => setGradeForm((p) => (p ? { ...p, gradient: preset.key } : p))}
                    className={`h-10 rounded-xl bg-gradient-to-br ${preset.bgGradient} cursor-pointer ${
                      gradeForm.gradient === preset.key ? 'ring-4 ring-offset-2 ring-slate-900' : ''
                    }`}
                    title={preset.label}
                  />
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setGradeForm(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-bold text-slate-700 cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="btn-3d rounded-xl bg-indigo-600 px-5 py-2 text-sm font-bold text-white cursor-pointer"
              >
                حفظ الصف
              </button>
            </div>
          </form>
        </div>
      )}

      {subjectForm && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveSubject}
            className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-black text-slate-900">
                {subjectForm.id ? 'تعديل المادة الدراسية' : 'إضافة مادة دراسية جديدة'}
              </h3>
              <button
                type="button"
                onClick={() => setSubjectForm(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div>
              <label className="block text-sm font-bold text-slate-800 mb-1">اسم المادة</label>
              <input
                type="text"
                required
                value={subjectForm.name}
                onChange={(e) => setSubjectForm((p) => (p ? { ...p, name: e.target.value } : p))}
                placeholder="مثال: اللغة الإنجليزية"
                className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-bold text-slate-800 mb-1">وصف مختصر</label>
              <input
                type="text"
                value={subjectForm.description}
                onChange={(e) => setSubjectForm((p) => (p ? { ...p, description: e.target.value } : p))}
                className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-bold text-slate-800 mb-2">تدرج الألوان</label>
              <div className="grid grid-cols-4 gap-2">
                {GRADIENT_LIST.map((preset) => (
                  <button
                    key={preset.key}
                    type="button"
                    onClick={() => setSubjectForm((p) => (p ? { ...p, gradient: preset.key } : p))}
                    className={`h-10 rounded-xl bg-gradient-to-br ${preset.bgGradient} cursor-pointer ${
                      subjectForm.gradient === preset.key ? 'ring-4 ring-offset-2 ring-slate-900' : ''
                    }`}
                    title={preset.label}
                  />
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSubjectForm(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-bold text-slate-700 cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="btn-3d rounded-xl bg-emerald-600 px-5 py-2 text-sm font-bold text-white cursor-pointer"
              >
                حفظ المادة
              </button>
            </div>
          </form>
        </div>
      )}

      {confirmDelete && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl">
            <h3 className="text-lg font-black text-slate-900">تأكيد الإجراء</h3>
            <p className="text-sm text-slate-600 mt-2">{confirmDelete.title}</p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-bold text-slate-700 cursor-pointer"
              >
                تراجع
              </button>
              <button
                type="button"
                onClick={() => {
                  confirmDelete.onConfirm();
                  setConfirmDelete(null);
                }}
                className="rounded-xl bg-rose-600 hover:bg-rose-700 px-4 py-2 text-sm font-bold text-white cursor-pointer"
              >
                تأكيد
              </button>
            </div>
          </div>
        </div>
      )}
      {approvalNotices && approvalNotices.length > 0 && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-3xl bg-white shadow-2xl overflow-hidden border-2 border-emerald-200">
            <div className="bg-gradient-to-l from-emerald-600 via-teal-600 to-green-600 px-6 py-5 text-white flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
                  <MessageCircle className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-lg font-black">
                    {approvalNotices.length === 1
                      ? 'تم تفعيل الحساب بنجاح!'
                      : `تم تفعيل ${approvalNotices.length} حسابات بنجاح!`}
                  </h3>
                  <p className="text-xs text-emerald-50 mt-0.5">
                    أرسل إشعار التفعيل وبيانات الدخول مباشرة للمشترك عبر واتساب
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setApprovalNotices(null)}
                aria-label="إغلاق"
                className="p-1.5 rounded-xl bg-white/15 hover:bg-white/25 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 max-h-[65vh] overflow-y-auto space-y-4">
              {approvalNotices.map((st) => {
                const stGrade = data.grades.find((g) => g.id === st.gradeId);
                const msg = buildApprovalGrantedMessage({
                  student: st,
                  gradeName: stGrade?.name ?? 'غير محدد',
                  settings: data.settings,
                });
                const waUrl = buildWhatsAppUrl(
                  st.parentPhone,
                  msg,
                  data.settings.defaultCountryCode
                );
                return (
                  <div
                    key={st.id}
                    className="rounded-2xl bg-emerald-50/70 border border-emerald-200 p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-base font-black text-slate-900">{st.name}</div>
                        <div className="text-xs text-slate-600">
                          {stGrade?.name ?? '—'} ·{' '}
                          <span dir="ltr" className="tabular-nums font-bold">
                            {formatPhoneDisplay(st.parentPhone)}
                          </span>
                        </div>
                      </div>
                    </div>

                    {approvalNotices.length === 1 && (
                      <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-700 bg-white rounded-xl border border-emerald-100 p-3">
                        {msg}
                      </pre>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-3d flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-l from-emerald-500 to-green-600 px-4 py-2.5 text-sm font-black text-white"
                      >
                        <MessageCircle className="w-4 h-4" />
                        <span>إرسال إشعار التفعيل عبر واتساب</span>
                      </a>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(msg);
                            onNotify('تم نسخ رسالة التفعيل بنجاح.', 'success');
                          } catch {
                            onNotify('يمكنك تحديد الرسالة ونسخها يدوياً.', 'info');
                          }
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 px-3.5 py-2.5 text-xs font-bold text-slate-700 cursor-pointer"
                      >
                        <Copy className="w-4 h-4" />
                        نسخ
                      </button>
                    </div>
                  </div>
                );
              })}

              <div className="pt-1 flex justify-end">
                <button
                  type="button"
                  onClick={() => setApprovalNotices(null)}
                  className="rounded-xl bg-slate-100 hover:bg-slate-200 px-5 py-2 text-sm font-bold text-slate-700 cursor-pointer"
                >
                  إغلاق
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showPosterModal && (
        <PromoPosterModal
          settings={data.settings}
          subjects={data.subjects}
          onClose={() => setShowPosterModal(false)}
          onNotify={onNotify}
        />
      )}
    </div>
  );
};
