import React, { useState } from 'react';
import {
  ArrowRight,
  Clock,
  FileText,
  Trophy,
  Play,
  Sparkles,
  CheckCircle2,
  FolderPlus,
  BookText,
  FileUp,
  Zap,
  ExternalLink,
  Download,
  Trash2,
  X,
  BookOpen,
  Calculator,
  FlaskConical,
  ChevronLeft,
} from 'lucide-react';
import {
  Exam,
  ExamAttempt,
  Grade,
  ResourceCategory,
  Student,
  Subject,
  SubjectResource,
  TeacherSettings,
} from '../types/platform';
import { ASSET_IMAGES } from '../data/seedData';
import { getPerformanceLevel } from '../utils/storage';

interface StudentPortalProps {
  mode: 'grades' | 'subjects' | 'exams';
  settings: TeacherSettings;
  grades: Grade[];
  subjects: Subject[];
  exams: Exam[];
  resources: SubjectResource[];
  attempts: ExamAttempt[];
  activeStudent: Student | null;
  selectedGradeId: string | null;
  selectedSubjectId: string | null;
  isAdminUnlocked: boolean;
  onSelectGrade: (gradeId: string) => void;
  onSelectSubject: (subjectId: string) => void;
  onStartExam: (exam: Exam) => void;
  onBackToGrades: () => void;
  onBackToSubjects: () => void;
  onSwitchStudent: () => void;
  onOpenAddResource: (gradeId: string, subjectId: string, category?: ResourceCategory) => void;
  onDeleteResource?: (resourceId: string) => void;
}

const ROYAL_GRADE_STYLES: Record<
  string,
  { surface: string; badge: string; accent: string }
> = {
  sky: {
    surface: 'from-[#0b1f44] via-[#102d63] to-[#174082]',
    badge: 'from-amber-300 via-amber-400 to-orange-500 text-slate-950',
    accent: 'text-amber-300',
  },
  emerald: {
    surface: 'from-[#092829] via-[#0e3f3d] to-[#125450]',
    badge: 'from-amber-300 via-yellow-400 to-amber-500 text-slate-950',
    accent: 'text-amber-300',
  },
  amber: {
    surface: 'from-[#1a1829] via-[#2e2433] to-[#463120]',
    badge: 'from-amber-300 via-amber-400 to-orange-500 text-slate-950',
    accent: 'text-amber-300',
  },
  indigo: {
    surface: 'from-[#0b1636] via-[#15285c] to-[#1e3a8a]',
    badge: 'from-amber-200 via-amber-400 to-amber-500 text-slate-950',
    accent: 'text-amber-300',
  },
  violet: {
    surface: 'from-[#14143a] via-[#221d58] to-[#322876]',
    badge: 'from-amber-300 via-amber-400 to-orange-500 text-slate-950',
    accent: 'text-amber-300',
  },
  rose: {
    surface: 'from-[#281226] via-[#401a35] to-[#562040]',
    badge: 'from-amber-300 via-amber-400 to-orange-500 text-slate-950',
    accent: 'text-amber-300',
  },
  teal: {
    surface: 'from-[#082436] via-[#0e3952] to-[#154d6b]',
    badge: 'from-amber-300 via-amber-400 to-orange-500 text-slate-950',
    accent: 'text-amber-300',
  },
  orange: {
    surface: 'from-[#261710] via-[#3c2415] to-[#52321b]',
    badge: 'from-amber-300 via-amber-400 to-orange-500 text-slate-950',
    accent: 'text-amber-300',
  },
};

function getSubjectFallbackArtwork(sub: Subject): string {
  if (sub.iconKey === 'arabic') return ASSET_IMAGES.arabic;
  if (sub.iconKey === 'math') return ASSET_IMAGES.math;
  if (sub.iconKey === 'science') return ASSET_IMAGES.science;
  return ASSET_IMAGES.portalBanner;
}

function renderSubjectIcon(iconKey: Subject['iconKey']) {
  switch (iconKey) {
    case 'arabic':
      return <BookOpen className="w-8 h-8 text-amber-300" />;
    case 'math':
      return <Calculator className="w-8 h-8 text-amber-300" />;
    case 'science':
      return <FlaskConical className="w-8 h-8 text-amber-300" />;
    default:
      return <BookOpen className="w-8 h-8 text-amber-300" />;
  }
}

export const StudentPortal: React.FC<StudentPortalProps> = ({
  mode,
  settings,
  grades,
  subjects,
  exams,
  resources,
  attempts,
  activeStudent,
  selectedGradeId,
  selectedSubjectId,
  isAdminUnlocked,
  onSelectGrade,
  onSelectSubject,
  onStartExam,
  onBackToGrades,
  onBackToSubjects,
  onSwitchStudent,
  onOpenAddResource,
  onDeleteResource,
}) => {
  const [viewingSummary, setViewingSummary] = useState<SubjectResource | null>(null);
  const [bannerFailed, setBannerFailed] = useState(false);
  const [failedSubjectImgs, setFailedSubjectImgs] = useState<Record<string, boolean>>({});

  const sortedGrades = [...grades].sort((a, b) => a.order - b.order);
  const sortedSubjects = [...subjects].sort((a, b) => a.order - b.order);
  const selectedGrade = grades.find((g) => g.id === selectedGradeId);
  const selectedSubject = subjects.find((s) => s.id === selectedSubjectId);

  const studentAttempts = activeStudent
    ? attempts.filter((a) => a.studentId === activeStudent.id)
    : [];

  const formatFileSize = (bytes?: number) => {
    if (!bytes) return '';
    if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} ك.ب`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} م.ب`;
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-7 sm:py-10">
      {/* Executive Royal-Navy & Brushed-Gold Portal Banner */}
      <div className="relative mb-8 sm:mb-10 rounded-[28px] overflow-hidden royal-banner-bg text-white shadow-[0_24px_56px_-22px_rgba(7,17,38,0.68)] border border-amber-300/25">
        {!bannerFailed && (
          <img
            src={ASSET_IMAGES.portalBanner}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            onError={() => setBannerFailed(true)}
            className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-50"
          />
        )}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-l from-[#071126]/92 via-[#0d1f47]/78 to-[#071126]/65"
        />
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[2px] gold-hairline" />

        <div className="relative z-10 px-5 sm:px-8 py-6 sm:py-7 flex flex-wrap items-center justify-between gap-5">
          <div className="flex items-center gap-4 min-w-0">
            {mode !== 'grades' && (
              <button
                type="button"
                onClick={mode === 'exams' ? onBackToSubjects : onBackToGrades}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur-md border border-amber-200/30 px-3.5 py-2 text-xs sm:text-sm font-bold text-white cursor-pointer shrink-0 transition"
              >
                <ArrowRight className="w-4 h-4 text-amber-300" />
                <span>{mode === 'exams' ? 'المواد' : 'الصفوف'}</span>
              </button>
            )}
            <div className="hidden sm:block w-16 h-20 rounded-2xl overflow-hidden border-2 border-amber-300/75 shadow-[0_12px_28px_-8px_rgba(0,0,0,0.6)] shrink-0 bg-slate-900">
              <img
                src={settings.avatarUrl || ASSET_IMAGES.teacher}
                alt={settings.teacherName}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-top"
              />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-amber-300/95 truncate">
                {mode === 'grades' && `إشراف ${settings.teacherName} · اختر الصف الدراسي`}
                {mode === 'subjects' && `${selectedGrade?.name ?? ''} · اختر المادة الدراسية`}
                {mode === 'exams' && `${selectedGrade?.name ?? ''} · ${selectedSubject?.name ?? ''}`}
              </div>
              <h1 className="text-2xl sm:text-3xl font-black text-white mt-1 truncate">
                {mode === 'grades' && 'الصفوف الدراسية المعتمدة'}
                {mode === 'subjects' && `مواد ${selectedGrade?.name ?? ''}`}
                {mode === 'exams' && `${selectedSubject?.name ?? ''} — الاختبارات والمحتوى`}
              </h1>
              <div className="mt-1.5 text-xs text-slate-300 font-medium flex flex-wrap items-center gap-2 tabular-nums">
                {mode === 'grades' && (
                  <>
                    <span>{sortedGrades.length} صفوف</span>
                    <span aria-hidden="true">·</span>
                    <span>{subjects.length} مواد أساسية</span>
                    <span aria-hidden="true">·</span>
                    <span>{exams.filter((e) => e.isActive).length} اختبار نشط</span>
                  </>
                )}
                {mode === 'subjects' && selectedGrade && (
                  <>
                    <span>{selectedGrade.stage}</span>
                    <span aria-hidden="true">·</span>
                    <span>{exams.filter((e) => e.gradeId === selectedGrade.id && e.isActive).length} اختبار متاح</span>
                  </>
                )}
                {mode === 'exams' && (
                  <span>اختر الاختبار للبدء بالورقة التفاعلية أو تصفح الملخصات والملفات</span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {mode === 'subjects' && selectedGradeId && (
              <button
                type="button"
                onClick={() =>
                  onOpenAddResource(selectedGradeId, sortedSubjects[0]?.id ?? '', 'file')
                }
                title="إضافة ملف أو ملخص أو اختبار قصير لهذا الصف"
                className="btn-3d inline-flex items-center gap-2 rounded-xl bg-gradient-to-l from-amber-400 to-orange-500 px-4 py-2.5 text-xs sm:text-sm font-black text-slate-950 cursor-pointer whitespace-nowrap"
              >
                <FolderPlus className="w-4 h-4 shrink-0" />
                <span>إضافة ملف / ملخص / اختبار</span>
              </button>
            )}

            {mode === 'exams' && selectedGradeId && selectedSubjectId && (
              <button
                type="button"
                onClick={() => onOpenAddResource(selectedGradeId, selectedSubjectId, 'file')}
                title="إضافة ملف أو ملخص أو اختبار قصير لهذه المادة"
                className="btn-3d inline-flex items-center gap-2 rounded-xl bg-gradient-to-l from-amber-400 to-orange-500 px-4 py-2.5 text-xs sm:text-sm font-black text-slate-950 cursor-pointer whitespace-nowrap"
              >
                <FolderPlus className="w-4 h-4 shrink-0" />
                <span>إضافة للمادة</span>
              </button>
            )}

            {activeStudent ? (
              <div className="text-left rounded-2xl bg-white/10 border border-amber-200/25 px-4 py-2.5 backdrop-blur-md">
                <div className="text-xs sm:text-sm font-black text-white">{activeStudent.name}</div>
                <div className="text-[11px] sm:text-xs text-slate-200/90 mt-0.5">
                  {grades.find((g) => g.id === activeStudent.gradeId)?.name ?? ''} ·{' '}
                  <button
                    type="button"
                    onClick={onSwitchStudent}
                    className="text-amber-300 font-bold hover:underline cursor-pointer"
                  >
                    تغيير الطالب
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={onSwitchStudent}
                className="btn-3d rounded-xl bg-gradient-to-l from-amber-400 to-orange-500 px-4 py-2.5 text-sm font-black text-slate-950 cursor-pointer whitespace-nowrap"
              >
                تسجيل بيانات الطالب
              </button>
            )}
          </div>
        </div>
      </div>

      {/* MODE 1: Luxury Royal Architectural Grade Cards */}
      {mode === 'grades' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {sortedGrades.map((grade, idx) => {
            const theme = ROYAL_GRADE_STYLES[grade.gradient] ?? ROYAL_GRADE_STYLES.indigo;
            const gradeExams = exams.filter((e) => e.gradeId === grade.id && e.isActive);
            const gradeResources = resources.filter((r) => r.gradeId === grade.id);
            const isMyGrade = activeStudent?.gradeId === grade.id;
            const doneCount = new Set(
              studentAttempts.filter((a) => a.gradeId === grade.id).map((a) => a.examId)
            ).size;

            return (
              <div
                key={grade.id}
                className={`card-3d-hover group relative rounded-[26px] bg-gradient-to-br ${theme.surface} p-6 sm:p-7 text-white shadow-[0_20px_44px_-18px_rgba(7,17,38,0.55)] border ${
                  isMyGrade ? 'border-amber-300/80 ring-1 ring-amber-300/30' : 'border-amber-200/15'
                } overflow-hidden flex flex-col justify-between min-h-[250px]`}
              >
                {/* Top subtle brushed gold accent line */}
                <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[2px] gold-hairline opacity-75" />
                {/* Architectural diagonal glass sheen */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_90%_12%,rgba(245,191,95,0.16),transparent_42%)]"
                />
                {/* Fine geometric SVG lattice accent */}
                <svg
                  aria-hidden="true"
                  viewBox="0 0 180 180"
                  className="pointer-events-none absolute -bottom-10 -left-10 w-44 h-44 text-amber-300/10"
                  fill="none"
                >
                  <circle cx="90" cy="90" r="68" stroke="currentColor" strokeWidth="1" />
                  <circle cx="90" cy="90" r="46" stroke="currentColor" strokeWidth="1" strokeDasharray="4 6" />
                  <rect x="44" y="44" width="92" height="92" transform="rotate(45 90 90)" stroke="currentColor" strokeWidth="1" />
                </svg>

                <button
                  type="button"
                  onClick={() => onSelectGrade(grade.id)}
                  className="relative z-10 text-right w-full cursor-pointer focus-visible:outline-none"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div
                      className={`icon-3d-shell w-20 h-20 rounded-2xl bg-gradient-to-br ${theme.badge} flex items-center justify-center text-3xl font-black tracking-tight ring-2 ring-white/25`}
                    >
                      {grade.iconSymbol || grade.shortLabel}
                    </div>
                    <div className="text-left">
                      <div className="text-[11px] font-bold text-white/45 tabular-nums">
                        {String(idx + 1).padStart(2, '0')}
                      </div>
                      {isMyGrade && (
                        <div className="mt-1 inline-flex items-center gap-1 text-xs font-extrabold text-amber-300">
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>صفك المسجل</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="mt-6">
                    <div className={`text-xs font-bold ${theme.accent}/90`}>{grade.stage}</div>
                    <h2 className="text-2xl font-black text-white mt-1 leading-snug">{grade.name}</h2>
                  </div>
                </button>

                <div className="relative z-10 mt-5 pt-4 border-t border-white/15 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm font-bold text-slate-200 tabular-nums">
                  <button
                    type="button"
                    onClick={() => onSelectGrade(grade.id)}
                    className="inline-flex items-center gap-1.5 cursor-pointer hover:text-amber-300 transition"
                  >
                    <span>
                      {gradeExams.length} اختبار
                      {gradeResources.length > 0 ? ` · ${gradeResources.length} ملف` : ''}
                    </span>
                    <ChevronLeft className="w-4 h-4 text-amber-300 transition-transform group-hover:-translate-x-1" />
                  </button>
                  <div className="flex items-center gap-2.5">
                    <span className="text-slate-300/90 text-xs">
                      {activeStudent ? `أنجزت ${doneCount}` : `${subjects.length} مواد`}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenAddResource(grade.id, sortedSubjects[0]?.id ?? '', 'file');
                      }}
                      title={`إضافة ملف أو ملخص أو اختبار قصير لـ ${grade.name}`}
                      className="inline-flex items-center gap-1 rounded-xl bg-white/10 hover:bg-amber-400 hover:text-slate-950 border border-amber-200/30 px-2.5 py-1.5 text-[11px] font-black text-white cursor-pointer transition"
                    >
                      <FolderPlus className="w-3.5 h-3.5" />
                      <span>إضافة</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* MODE 2: Museum-Grade Full-Bleed Luxury Subject Cards */}
      {mode === 'subjects' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-7">
          {sortedSubjects.map((sub, idx) => {
            const subExams = exams.filter(
              (e) => e.gradeId === selectedGradeId && e.subjectId === sub.id && e.isActive
            );
            const subResources = resources.filter(
              (r) => r.gradeId === selectedGradeId && r.subjectId === sub.id
            );
            const subAttempts = studentAttempts.filter(
              (a) => a.gradeId === selectedGradeId && a.subjectId === sub.id
            );
            const bestScore = subAttempts.length
              ? Math.max(...subAttempts.map((a) => a.percentage))
              : null;
            const imgSrc = sub.imageUrl || getSubjectFallbackArtwork(sub);
            const imgFailed = Boolean(failedSubjectImgs[sub.id]);

            return (
              <div
                key={sub.id}
                className="card-3d-hover group rounded-[28px] bg-white border border-slate-200/90 shadow-[0_22px_50px_-22px_rgba(7,17,38,0.34)] overflow-hidden flex flex-col"
              >
                <button
                  type="button"
                  onClick={() => onSelectSubject(sub.id)}
                  className="text-right flex-1 flex flex-col cursor-pointer focus-visible:outline-none"
                >
                  {/* Full-bleed 4:3 Bespoke Luxury Artwork Header */}
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#0a1630]">
                    {!imgFailed ? (
                      <img
                        src={imgSrc}
                        alt={sub.name}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setFailedSubjectImgs((prev) => ({ ...prev, [sub.id]: true }))
                        }
                        className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                      />
                    ) : (
                      <div className="w-full h-full royal-banner-bg flex flex-col items-center justify-center gap-3">
                        {renderSubjectIcon(sub.iconKey)}
                        <span className="text-2xl font-black text-white">{sub.name}</span>
                      </div>
                    )}
                    {/* Measured contrast scrim for legible bottom title */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#071126]/90 via-[#071126]/25 to-transparent"
                    />
                    <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[2px] gold-hairline" />

                    <div className="absolute bottom-0 inset-x-0 p-5 flex items-end justify-between gap-3">
                      <div>
                        <div className="text-[11px] font-bold text-amber-300 tabular-nums">
                          {String(idx + 1).padStart(2, '0')} · {selectedGrade?.name ?? 'المادة الدراسية'}
                        </div>
                        <h2 className="text-3xl font-black text-white mt-0.5 drop-shadow">
                          {sub.name}
                        </h2>
                      </div>
                      <span className="w-10 h-10 rounded-xl bg-amber-400 text-slate-950 flex items-center justify-center shadow-lg transition-transform duration-200 group-hover:-translate-x-1 shrink-0">
                        <ChevronLeft className="w-5 h-5" />
                      </span>
                    </div>
                  </div>

                  {/* Clean Editorial Body */}
                  <div className="p-6 pb-4 flex-1 flex flex-col justify-between bg-white w-full">
                    <p className="text-sm text-slate-600 leading-relaxed font-medium">
                      {sub.description}
                    </p>

                    <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between text-xs sm:text-sm font-bold tabular-nums">
                      <span className="text-[#0f2552]">
                        {subExams.length} اختبار
                        {subResources.length > 0 ? ` · ${subResources.length} ملف` : ''}
                      </span>
                      {bestScore !== null ? (
                        <span className="inline-flex items-center gap-1.5 text-emerald-700 font-black">
                          <Trophy className="w-4 h-4 text-amber-500" />
                          أعلى {bestScore}%
                        </span>
                      ) : (
                        <span className="text-amber-700 font-black inline-flex items-center gap-1">
                          افتح المادة
                          <ChevronLeft className="w-4 h-4" />
                        </span>
                      )}
                    </div>
                  </div>
                </button>

                {/* Refined quick-add toolbar inside every subject card */}
                {selectedGradeId && (
                  <div className="px-5 pb-4 pt-3 bg-[#f8f7f4] border-t border-slate-200/70 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenAddResource(selectedGradeId, sub.id, 'file')}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-white hover:bg-[#0f2552] hover:text-white border border-slate-200 px-2.5 py-2 text-[11px] font-bold text-[#0f2552] cursor-pointer transition whitespace-nowrap"
                      title={`إضافة ملف لمادة ${sub.name}`}
                    >
                      <FileUp className="w-3.5 h-3.5" />
                      <span>ملف</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenAddResource(selectedGradeId, sub.id, 'summary')}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-white hover:bg-emerald-700 hover:text-white border border-slate-200 px-2.5 py-2 text-[11px] font-bold text-emerald-800 cursor-pointer transition whitespace-nowrap"
                      title={`إضافة ملخص لمادة ${sub.name}`}
                    >
                      <BookText className="w-3.5 h-3.5" />
                      <span>ملخص</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenAddResource(selectedGradeId, sub.id, 'quiz')}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-white hover:bg-amber-500 hover:text-slate-950 border border-slate-200 px-2.5 py-2 text-[11px] font-bold text-amber-800 cursor-pointer transition whitespace-nowrap"
                      title={`إضافة اختبار قصير لمادة ${sub.name}`}
                    >
                      <Zap className="w-3.5 h-3.5" />
                      <span>اختبار قصير</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* MODE 3: Exams + Short Quizzes + Summaries + Files Inside Selected Grade + Subject */}
      {mode === 'exams' && (() => {
        const subjectAllExams = exams.filter(
          (e) => e.gradeId === selectedGradeId && e.subjectId === selectedSubjectId && e.isActive
        );
        const regularExams = subjectAllExams.filter((e) => !e.isShortQuiz);
        const shortQuizzes = subjectAllExams.filter((e) => e.isShortQuiz);
        const subjectResources = resources.filter(
          (r) => r.gradeId === selectedGradeId && r.subjectId === selectedSubjectId
        );
        const summaries = subjectResources.filter((r) => r.category === 'summary');
        const files = subjectResources.filter((r) => r.category !== 'summary');

        const renderExamRow = (exam: Exam, idx: number, isShort: boolean) => {
          const prevAttempts = studentAttempts.filter((a) => a.examId === exam.id);
          const bestAttempt = prevAttempts.length
            ? prevAttempts.reduce((best, cur) => (cur.percentage > best.percentage ? cur : best))
            : null;
          const level = bestAttempt ? getPerformanceLevel(bestAttempt.percentage) : null;

          return (
            <div
              key={exam.id}
              className={`card-3d-hover rounded-2xl bg-white border ${
                isShort ? 'border-amber-300/80' : 'border-slate-200/90'
              } p-5 sm:p-6 shadow-[0_14px_34px_-20px_rgba(7,17,38,0.22)] flex flex-col md:flex-row md:items-center justify-between gap-5`}
            >
              <div className="flex items-start gap-4 min-w-0">
                <div
                  className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 shadow-md tabular-nums font-black text-xl ${
                    isShort
                      ? 'bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950'
                      : 'bg-gradient-to-br from-[#0d1f47] to-[#1a3a73] text-amber-300 border border-amber-300/30'
                  }`}
                >
                  {isShort ? <Zap className="w-7 h-7" /> : String(idx + 1).padStart(2, '0')}
                </div>
                <div className="min-w-0">
                  <h3 className="text-lg sm:text-xl font-black text-[#0d1f47]">
                    {exam.title}
                  </h3>
                  {exam.description && (
                    <p className="text-sm text-slate-600 mt-1 leading-relaxed">{exam.description}</p>
                  )}
                  <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm font-medium text-slate-500 tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <FileText className="w-4 h-4 text-[#163a70]/70" />
                      {exam.pdfDataUrl
                        ? exam.questions.length > 0
                          ? `ورقة تفاعلية + ${exam.questions.length} سؤال`
                          : 'ملف PDF يتحول لتفاعلي'
                        : `${exam.questions.length} سؤال`}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-4 h-4 text-[#163a70]/70" />
                      {exam.durationMinutes} دقيقة
                    </span>
                    {isShort && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-amber-700 font-bold">اختبار قصير</span>
                      </>
                    )}
                    {bestAttempt && level && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className={`inline-flex items-center gap-1 font-bold ${level.colorClass}`}>
                          <CheckCircle2 className="w-4 h-4" />
                          أعلى نتيجة {bestAttempt.percentage}% ({level.label})
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onStartExam(exam)}
                className={`btn-3d inline-flex items-center justify-center gap-2 rounded-xl px-6 py-3 text-sm sm:text-base font-black whitespace-nowrap shrink-0 cursor-pointer ${
                  isShort
                    ? 'bg-gradient-to-l from-amber-400 to-orange-500 text-slate-950'
                    : 'bg-gradient-to-l from-[#0d1f47] to-[#1a3a73] text-white border border-amber-300/25'
                }`}
              >
                <Play className="w-4 h-4 fill-current" />
                <span>{bestAttempt ? 'إعادة الاختبار' : 'ابدأ الاختبار'}</span>
              </button>
            </div>
          );
        };

        const renderResourceCard = (res: SubjectResource) => {
          const isSummary = res.category === 'summary';
          return (
            <div
              key={res.id}
              className="rounded-2xl bg-white border border-slate-200/90 p-5 shadow-[0_10px_28px_-18px_rgba(7,17,38,0.18)] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="flex items-start gap-3.5 min-w-0">
                <div
                  className={`w-12 h-12 rounded-xl flex items-center justify-center text-white shrink-0 shadow-sm ${
                    isSummary
                      ? 'bg-gradient-to-br from-emerald-700 to-teal-800'
                      : 'bg-gradient-to-br from-[#0d1f47] to-[#1a3a73]'
                  }`}
                >
                  {isSummary ? <BookText className="w-5 h-5 text-amber-300" /> : <FileUp className="w-5 h-5 text-amber-300" />}
                </div>
                <div className="min-w-0">
                  <h4 className="text-base sm:text-lg font-extrabold text-[#0d1f47]">{res.title}</h4>
                  {res.description && (
                    <p className="text-xs sm:text-sm text-slate-600 mt-0.5">{res.description}</p>
                  )}
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500 font-medium tabular-nums">
                    <span>{isSummary ? 'ملخص للمادة' : 'ملف / ورقة عمل'}</span>
                    {res.fileName && <span>· {res.fileName}</span>}
                    {res.fileSize ? <span>({formatFileSize(res.fileSize)})</span> : null}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {res.content && (
                  <button
                    type="button"
                    onClick={() => setViewingSummary(res)}
                    className="btn-3d inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs sm:text-sm font-bold text-white cursor-pointer"
                  >
                    <BookText className="w-4 h-4" />
                    <span>قراءة الملخص</span>
                  </button>
                )}
                {res.fileUrl && (
                  <a
                    href={res.fileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-3d inline-flex items-center gap-1.5 rounded-xl bg-[#0d1f47] px-4 py-2 text-xs sm:text-sm font-bold text-white"
                  >
                    <Download className="w-4 h-4 text-amber-300" />
                    <span>فتح / تحميل</span>
                  </a>
                )}
                {res.externalUrl && (
                  <a
                    href={res.externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 px-3.5 py-2 text-xs sm:text-sm font-bold text-[#0d1f47]"
                  >
                    <ExternalLink className="w-4 h-4" />
                    <span>فتح الرابط</span>
                  </a>
                )}
                {isAdminUnlocked && onDeleteResource && (
                  <button
                    type="button"
                    onClick={() => onDeleteResource(res.id)}
                    aria-label="حذف المحتوى"
                    className="p-2 rounded-xl text-rose-600 hover:bg-rose-50 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          );
        };

        const isEmptyAll =
          regularExams.length === 0 &&
          shortQuizzes.length === 0 &&
          summaries.length === 0 &&
          files.length === 0;

        return (
          <div className="space-y-8">
            {/* Refined Quick Add Bar inside every subject */}
            {selectedGradeId && selectedSubjectId && (
              <div className="rounded-2xl bg-white border border-slate-200/90 px-5 py-4 shadow-[0_10px_28px_-20px_rgba(7,17,38,0.2)] flex flex-wrap items-center justify-between gap-3">
                <div className="text-sm font-extrabold text-[#0d1f47]">
                  إضافة سريعة لمادة <span className="text-amber-700">{selectedSubject?.name}</span> · {selectedGrade?.name}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenAddResource(selectedGradeId, selectedSubjectId, 'file')}
                    className="btn-3d inline-flex items-center gap-1.5 rounded-xl bg-[#0d1f47] px-3.5 py-2 text-xs font-extrabold text-white cursor-pointer"
                  >
                    <FileUp className="w-4 h-4 text-amber-300" />
                    <span>إضافة ملف / PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenAddResource(selectedGradeId, selectedSubjectId, 'summary')}
                    className="btn-3d inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-extrabold text-white cursor-pointer"
                  >
                    <BookText className="w-4 h-4 text-emerald-200" />
                    <span>إضافة ملخص</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenAddResource(selectedGradeId, selectedSubjectId, 'quiz')}
                    className="btn-3d inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-l from-amber-400 to-orange-500 px-3.5 py-2 text-xs font-black text-slate-950 cursor-pointer"
                  >
                    <Zap className="w-4 h-4" />
                    <span>إضافة اختبار قصير</span>
                  </button>
                </div>
              </div>
            )}

            {isEmptyAll && (
              <div className="rounded-3xl bg-white border border-slate-200 p-12 text-center shadow-sm">
                <div className="mx-auto w-16 h-16 rounded-2xl bg-[#0d1f47] flex items-center justify-center text-amber-300 mb-4">
                  <FileText className="w-8 h-8" />
                </div>
                <h2 className="text-xl font-black text-[#0d1f47]">
                  لا توجد اختبارات أو ملفات مضافة حالياً لهذه المادة
                </h2>
                <p className="text-sm text-slate-600 mt-2">
                  استخدم أزرار الإضافة بالأعلى لإرفاق ملف أو ملخص أو اختبار قصير مباشرة.
                </p>
                <button
                  type="button"
                  onClick={onBackToSubjects}
                  className="mt-6 btn-3d rounded-xl bg-[#0d1f47] px-5 py-2.5 text-sm font-bold text-white cursor-pointer"
                >
                  العودة إلى المواد الدراسية
                </button>
              </div>
            )}

            {shortQuizzes.length > 0 && (
              <section className="space-y-3.5">
                <div className="flex items-center gap-2.5 pb-2 border-b border-amber-200">
                  <Zap className="w-5 h-5 text-amber-600" />
                  <h2 className="text-lg sm:text-xl font-black text-[#0d1f47] tabular-nums">
                    الاختبارات القصيرة ({shortQuizzes.length})
                  </h2>
                </div>
                <div className="space-y-4">
                  {shortQuizzes.map((ex, idx) => renderExamRow(ex, idx, true))}
                </div>
              </section>
            )}

            {regularExams.length > 0 && (
              <section className="space-y-3.5">
                <div className="flex items-center gap-2.5 pb-2 border-b border-slate-200">
                  <FileText className="w-5 h-5 text-[#0d1f47]" />
                  <h2 className="text-lg sm:text-xl font-black text-[#0d1f47] tabular-nums">
                    الاختبارات الرسمية والنهائية ({regularExams.length})
                  </h2>
                </div>
                <div className="space-y-4">
                  {regularExams.map((ex, idx) => renderExamRow(ex, idx, false))}
                </div>
              </section>
            )}

            {summaries.length > 0 && (
              <section className="space-y-3.5">
                <div className="flex items-center gap-2.5 pb-2 border-b border-emerald-200">
                  <BookText className="w-5 h-5 text-emerald-700" />
                  <h2 className="text-lg sm:text-xl font-black text-[#0d1f47] tabular-nums">
                    ملخصات المادة ({summaries.length})
                  </h2>
                </div>
                <div className="space-y-3">{summaries.map(renderResourceCard)}</div>
              </section>
            )}

            {files.length > 0 && (
              <section className="space-y-3.5">
                <div className="flex items-center gap-2.5 pb-2 border-b border-slate-200">
                  <FileUp className="w-5 h-5 text-[#0d1f47]" />
                  <h2 className="text-lg sm:text-xl font-black text-[#0d1f47] tabular-nums">
                    الملفات وأوراق العمل ({files.length})
                  </h2>
                </div>
                <div className="space-y-3">{files.map(renderResourceCard)}</div>
              </section>
            )}
          </div>
        );
      })()}

      {/* Student Personal Progress History */}
      {activeStudent && studentAttempts.length > 0 && mode !== 'exams' && (
        <div className="mt-12 rounded-[26px] bg-white border border-slate-200/90 p-6 shadow-[0_18px_40px_-24px_rgba(7,17,38,0.28)]">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
            <h2 className="text-lg sm:text-xl font-black text-[#0d1f47] tabular-nums">
              سجل نتائجك السابقة ({studentAttempts.length})
            </h2>
            <span className="text-sm font-black text-amber-700 tabular-nums">
              متوسطك العام:{' '}
              {Math.round(
                studentAttempts.reduce((acc, a) => acc + a.percentage, 0) / studentAttempts.length
              )}
              %
            </span>
          </div>
          <div className="overflow-x-auto rounded-2xl border border-slate-200">
            <table className="w-full text-sm">
              <thead className="bg-[#0d1f47] text-white">
                <tr>
                  <th className="py-3 px-4 text-right font-bold">الاختبار</th>
                  <th className="py-3 px-4 text-right font-bold">المادة</th>
                  <th className="py-3 px-4 text-right font-bold">الدرجة</th>
                  <th className="py-3 px-4 text-right font-bold">النسبة</th>
                  <th className="py-3 px-4 text-right font-bold">المستوى</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {studentAttempts.slice(0, 8).map((att) => {
                  const subName = subjects.find((s) => s.id === att.subjectId)?.name ?? '—';
                  const lvl = getPerformanceLevel(att.percentage);
                  return (
                    <tr key={att.id} className="hover:bg-slate-50/80 transition">
                      <td className="py-3 px-4 font-bold text-slate-900">{att.examTitle}</td>
                      <td className="py-3 px-4 text-slate-600">{subName}</td>
                      <td className="py-3 px-4 text-slate-700">
                        {att.score} / {att.maxScore}
                      </td>
                      <td className="py-3 px-4 font-black text-[#0d1f47]">{att.percentage}%</td>
                      <td className={`py-3 px-4 font-bold ${lvl.colorClass}`}>{lvl.label}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Luxury Summary Reader Modal */}
      {viewingSummary && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl max-h-[88vh] rounded-3xl bg-white shadow-2xl border border-amber-300/30 flex flex-col overflow-hidden">
            <div className="px-6 py-5 royal-banner-bg text-white flex items-center justify-between gap-3 border-b border-amber-300/30">
              <div>
                <div className="text-xs font-bold text-amber-300">ملخص المادة الدراسية</div>
                <h3 className="text-xl font-black mt-0.5">{viewingSummary.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setViewingSummary(null)}
                aria-label="إغلاق"
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto space-y-4">
              {viewingSummary.description && (
                <p className="text-sm font-bold text-[#0d1f47] bg-[#f8f7f4] rounded-xl p-3.5 border border-slate-200">
                  {viewingSummary.description}
                </p>
              )}
              <div className="whitespace-pre-wrap text-sm sm:text-base leading-loose text-slate-800 font-medium">
                {viewingSummary.content}
              </div>
            </div>
            <div className="px-6 py-4 border-t border-slate-200 bg-[#f8f7f4] flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                {viewingSummary.fileUrl && (
                  <a
                    href={viewingSummary.fileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-3d inline-flex items-center gap-1.5 rounded-xl bg-[#0d1f47] px-4 py-2 text-xs font-bold text-white"
                  >
                    <Download className="w-4 h-4 text-amber-300" />
                    تحميل الملف المرفق
                  </a>
                )}
                {viewingSummary.externalUrl && (
                  <a
                    href={viewingSummary.externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-slate-300 px-4 py-2 text-xs font-bold text-[#0d1f47]"
                  >
                    <ExternalLink className="w-4 h-4" />
                    فتح الرابط
                  </a>
                )}
              </div>
              <button
                type="button"
                onClick={() => setViewingSummary(null)}
                className="rounded-xl bg-slate-200 hover:bg-slate-300 px-5 py-2 text-sm font-bold text-slate-800 cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
