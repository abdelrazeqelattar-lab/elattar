import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  ArrowLeft,
  Clock,
  CheckCircle2,
  XCircle,
  MessageCircle,
  Trophy,
  RotateCcw,
  Send,
  FileText,
  Award,
  Sparkles,
  Volume2,
  VolumeX,
  Download,
  ExternalLink,
  ClipboardList,
  Layers,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { Exam, ExamAttempt, Grade, Question, Student, Subject, TeacherSettings } from '../types/platform';
import { generateId, getPerformanceLevel } from '../utils/storage';
import { buildSingleAttemptReportMessage, buildWhatsAppUrl } from '../utils/whatsapp';
import { ASSET_IMAGES, GRADIENT_PRESETS } from '../data/seedData';
import { playCelebrationSound, playStickerPopSound } from '../utils/celebration';
import { gradeQuestions, GradedSectionSummary } from '../utils/arabicGrading';
import { ConfettiOverlay, getEarnedStickers, StickerRack } from './CelebrationEffects';
import { CertificateModal } from './CertificateModal';
import { PaperExamView } from './PaperExamView';

interface ExamRunnerProps {
  exam: Exam;
  grade?: Grade;
  subject?: Subject;
  student: Student | null;
  settings: TeacherSettings;
  onSaveAttempt: (attempt: ExamAttempt) => void;
  onExamConverted?: (examId: string, questions: Question[]) => void;
  onExit: () => void;
}

export const ExamRunner: React.FC<ExamRunnerProps> = ({
  exam,
  grade,
  subject,
  student,
  settings,
  onSaveAttempt,
  onExamConverted,
  onExit,
}) => {
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submittedAttempt, setSubmittedAttempt] = useState<ExamAttempt | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(Math.max(1, exam.durationMinutes) * 60);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [showPdfPreview, setShowPdfPreview] = useState(false);
  const [confettiKey, setConfettiKey] = useState(0);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [showCertificate, setShowCertificate] = useState(false);
  const [isPdfCompletion, setIsPdfCompletion] = useState(false);
  const [viewMode, setViewMode] = useState<'paper' | 'stepper'>('paper');
  const [convertedQuestions, setConvertedQuestions] = useState<Question[] | null>(null);
  const [isConvertingPdf, setIsConvertingPdf] = useState(false);
  const [convertError, setConvertError] = useState<string | null>(null);
  const [showRawPdfFallback, setShowRawPdfFallback] = useState(false);
  const [gradedSummary, setGradedSummary] = useState<{
    score: number;
    maxScore: number;
    percentage: number;
    sectionSummaries: GradedSectionSummary[];
  } | null>(null);

  const activeQuestions = exam.questions.length > 0 ? exam.questions : convertedQuestions ?? [];
  const effectiveExam: Exam =
    activeQuestions !== exam.questions ? { ...exam, questions: activeQuestions } : exam;

  const preset = GRADIENT_PRESETS[subject?.gradient ?? 'indigo'];
  const totalQuestions = activeQuestions.length;
  const currentQ = activeQuestions[currentIdx];

  const runPdfAutoConversion = async () => {
    if (!exam.pdfDataUrl) return;
    setIsConvertingPdf(true);
    setConvertError(null);
    setShowRawPdfFallback(false);

    try {
      const isLocalAsset = exam.pdfDataUrl.startsWith('/assets/exams/');
      const response = await fetch(
        isLocalAsset ? '/api/convert-local-pdf' : '/api/convert-pdf',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(
            isLocalAsset
              ? {
                  pdfUrl: exam.pdfDataUrl,
                  defaultTitle: exam.title,
                  gradeName: grade?.name,
                  subjectName: subject?.name,
                }
              : {
                  pdfBase64: exam.pdfDataUrl,
                  fileName: exam.pdfFileName || `${exam.title}.pdf`,
                  defaultTitle: exam.title,
                  gradeName: grade?.name,
                  subjectName: subject?.name,
                }
          ),
        }
      );

      const payload = (await response.json().catch(() => ({}))) as {
        error?: string;
        questions?: Question[];
      };

      if (!response.ok) {
        throw new Error(payload.error || 'تعذر تحويل ورقة الاختبار إلى نموذج تفاعلي حالياً.');
      }

      const qs = Array.isArray(payload.questions) ? payload.questions : [];
      if (qs.length === 0) {
        throw new Error('لم يتم العثور على أسئلة واضحة داخل ملف PDF.');
      }

      setConvertedQuestions(qs);
      setSecondsLeft(Math.max(1, exam.durationMinutes) * 60);
      setCurrentIdx(0);
      onExamConverted?.(exam.id, qs);
    } catch (err) {
      setConvertError(
        err instanceof Error && err.message
          ? err.message
          : 'حدث خطأ أثناء تحويل ورقة الاختبار إلى شكل تفاعلي.'
      );
    } finally {
      setIsConvertingPdf(false);
    }
  };

  useEffect(() => {
    if (exam.questions.length === 0 && exam.pdfDataUrl && !convertedQuestions) {
      void runPdfAutoConversion();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exam.id]);

  const triggerCelebration = (pct: number, pdfDone: boolean) => {
    setConfettiKey((k) => k + 1);
    if (soundEnabled) {
      const tier = pdfDone ? 'gold' : pct >= 85 ? 'gold' : pct >= 65 ? 'silver' : 'encouraging';
      playCelebrationSound(tier);
    }
  };

  useEffect(() => {
    if (submittedAttempt) return;
    const timer = window.setInterval(() => {
      setElapsedSeconds((s) => s + 1);
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [submittedAttempt]);

  const answeredCount = activeQuestions.filter((q) => (answers[q.id] ?? '').trim() !== '').length;

  const gradeAndSubmit = () => {
    if (activeQuestions.length === 0) return;
    const result = gradeQuestions(activeQuestions, answers);
    const { score, maxScore, percentage, sectionSummaries } = result;

    const attempt: ExamAttempt = {
      id: generateId('att'),
      studentId: student?.id ?? 'guest',
      studentName: student?.name ?? 'طالب زائر',
      parentPhone: student?.parentPhone ?? '',
      gradeId: exam.gradeId,
      subjectId: exam.subjectId,
      examId: exam.id,
      examTitle: exam.title,
      answers,
      score,
      maxScore,
      percentage,
      durationSeconds: elapsedSeconds,
      submittedAt: new Date().toISOString(),
    };
    setGradedSummary({ score, maxScore, percentage, sectionSummaries });
    setSubmittedAttempt(attempt);
    setIsPdfCompletion(false);
    setConfirmSubmit(false);
    onSaveAttempt(attempt);
    triggerCelebration(percentage, false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const completePdfExam = () => {
    const attempt: ExamAttempt = {
      id: generateId('att'),
      studentId: student?.id ?? 'guest',
      studentName: student?.name ?? 'طالب متميز',
      parentPhone: student?.parentPhone ?? '',
      gradeId: exam.gradeId,
      subjectId: exam.subjectId,
      examId: exam.id,
      examTitle: exam.title,
      answers: { _mode: 'pdf-completed' },
      score: 40,
      maxScore: 40,
      percentage: 100,
      durationSeconds: elapsedSeconds,
      submittedAt: new Date().toISOString(),
    };
    setSubmittedAttempt(attempt);
    setIsPdfCompletion(true);
    onSaveAttempt(attempt);
    triggerCelebration(100, true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    if (secondsLeft === 0 && !submittedAttempt && activeQuestions.length > 0 && !isConvertingPdf) {
      gradeAndSubmit();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [secondsLeft]);

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  // Result & Celebration Screen
  if (submittedAttempt) {
    const level = getPerformanceLevel(submittedAttempt.percentage);
    const earnedStickers = getEarnedStickers(submittedAttempt.percentage, isPdfCompletion);
    const reportMsg = buildSingleAttemptReportMessage({
      attempt: submittedAttempt,
      gradeName: grade?.name ?? '',
      subjectName: subject?.name ?? '',
      settings,
    });
    const parentWa = submittedAttempt.parentPhone
      ? buildWhatsAppUrl(submittedAttempt.parentPhone, reportMsg, settings.defaultCountryCode)
      : null;
    const teacherWa = buildWhatsAppUrl(settings.phoneNumber, reportMsg, settings.defaultCountryCode);

    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8">
        <ConfettiOverlay triggerKey={confettiKey} />

        <div className="rounded-[32px] bg-white border border-amber-300/60 p-6 sm:p-10 shadow-[0_28px_70px_-24px_rgba(7,17,38,0.45)] text-center relative overflow-hidden">
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-2 gold-hairline" />

          <div className="flex justify-end mb-2">
            <button
              type="button"
              onClick={() => setSoundEnabled((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 cursor-pointer"
            >
              {soundEnabled ? <Volume2 className="w-4 h-4 text-emerald-700" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
              <span>{soundEnabled ? 'الصوت مفعّل' : 'الصوت مكتوم'}</span>
            </button>
          </div>

          <div className="mx-auto w-24 h-24 rounded-3xl bg-gradient-to-br from-[#0d1f47] to-[#1a3a73] text-amber-300 flex items-center justify-center shadow-[0_18px_36px_-10px_rgba(7,17,38,0.55)] ring-4 ring-amber-200/70 mb-5 sticker-pop">
            <Trophy className="w-12 h-12" />
          </div>

          <h1 className="text-2xl sm:text-4xl font-black text-[#0d1f47]">
            {isPdfCompletion ? 'أحسنت يا بطل! أتممت الاختبار الرسمي الكامل 🎉' : 'مبروك! اكتمل الاختبار بنجاح 🎉'}
          </h1>
          <p className="text-sm sm:text-base font-bold text-slate-600 mt-2">
            {exam.title} · {subject?.name} · {grade?.name}
          </p>

          {!isPdfCompletion && (
            <div className="my-7 flex flex-col sm:flex-row items-center justify-center gap-6">
              <div>
                <div className="text-6xl font-black bg-gradient-to-l from-indigo-600 to-blue-600 bg-clip-text text-transparent tabular-nums">
                  {submittedAttempt.percentage}%
                </div>
                <div className="text-sm font-bold text-slate-700 mt-1 tabular-nums">
                  الدرجة: {submittedAttempt.score} من {submittedAttempt.maxScore}
                </div>
              </div>
              <div className={`rounded-2xl border ${level.borderClass} ${level.bgClass} px-6 py-4 text-right max-w-xs`}>
                <div className={`text-lg font-black ${level.colorClass}`}>المستوى: {level.label}</div>
                <p className="text-xs sm:text-sm text-slate-700 mt-1 leading-relaxed">{level.advice}</p>
              </div>
            </div>
          )}

          {/* Interactive Celebratory Sticker Rack */}
          <StickerRack stickers={earnedStickers} soundEnabled={soundEnabled} />

          {/* Primary Golden Certificate Button */}
          <div className="flex flex-wrap items-center justify-center gap-3 mt-6">
            <button
              type="button"
              onClick={() => {
                if (soundEnabled) playStickerPopSound();
                setShowCertificate(true);
              }}
              className="btn-3d inline-flex items-center gap-2 rounded-2xl bg-gradient-to-l from-amber-400 via-orange-500 to-rose-500 px-7 py-3.5 text-base font-black text-white shadow-lg shadow-orange-500/35 cursor-pointer"
            >
              <Award className="w-5 h-5" />
              <span>عرض وتحميل شهادة التقدير</span>
            </button>
            <button
              type="button"
              onClick={() => triggerCelebration(submittedAttempt.percentage, isPdfCompletion)}
              className="btn-3d inline-flex items-center gap-2 rounded-2xl bg-gradient-to-l from-violet-600 to-indigo-600 px-5 py-3.5 text-sm font-extrabold text-white cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>إعادة الاحتفال والصوت</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 mt-4">
            {parentWa && (
              <a
                href={parentWa}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-3d inline-flex items-center gap-2 rounded-2xl bg-gradient-to-l from-emerald-500 to-green-600 px-5 py-3 text-sm font-bold text-white"
              >
                <MessageCircle className="w-4 h-4" />
                <span>إرسال التهنئة لولي الأمر</span>
              </a>
            )}
            <a
              href={teacherWa}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-3d inline-flex items-center gap-2 rounded-2xl bg-gradient-to-l from-blue-600 to-indigo-600 px-5 py-3 text-sm font-bold text-white"
            >
              <Send className="w-4 h-4" />
              <span>إرسال النتيجة للمعلم</span>
            </a>
            <button
              type="button"
              onClick={() => {
                setSubmittedAttempt(null);
                setGradedSummary(null);
                setAnswers({});
                setCurrentIdx(0);
                setElapsedSeconds(0);
                setSecondsLeft(Math.max(1, exam.durationMinutes) * 60);
              }}
              className="inline-flex items-center gap-2 rounded-2xl bg-slate-100 hover:bg-slate-200 px-5 py-3 text-sm font-bold text-slate-800 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>{isPdfCompletion ? 'عرض ملف الاختبار مجدداً' : 'إعادة المحاولة'}</span>
            </button>
            <button
              type="button"
              onClick={onExit}
              className="inline-flex items-center gap-2 rounded-2xl border border-slate-300 bg-white hover:bg-slate-50 px-5 py-3 text-sm font-bold text-slate-800 cursor-pointer"
            >
              العودة إلى الاختبارات
            </button>
          </div>
        </div>

        {/* Graded Official Paper Review (for interactive exams) */}
        {!isPdfCompletion && effectiveExam.questions.length > 0 && (
          <div className="mt-8">
            <h2 className="text-xl font-black text-slate-900 mb-4">ورقة إجابتك وتصحيح المعلم الآلي</h2>
            <PaperExamView
              exam={effectiveExam}
              grade={grade}
              subject={subject}
              student={student}
              settings={settings}
              answers={answers}
              onAnswerChange={() => {}}
              readOnly
              gradedSummary={gradedSummary}
            />
          </div>
        )}

        {showCertificate && (
          <CertificateModal
            attempt={submittedAttempt}
            grade={grade}
            subject={subject}
            settings={settings}
            stickers={earnedStickers}
            isPdfCompletion={isPdfCompletion}
            onReplayCelebration={() => triggerCelebration(submittedAttempt.percentage, isPdfCompletion)}
            onClose={() => setShowCertificate(false)}
          />
        )}
      </div>
    );
  }

  if (!currentQ && !exam.pdfDataUrl) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center">
        <p className="text-lg font-bold text-slate-800">لا توجد أسئلة أو ملف PDF في هذا الاختبار بعد.</p>
        <button
          type="button"
          onClick={onExit}
          className="mt-4 btn-3d rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white cursor-pointer"
        >
          العودة
        </button>
      </div>
    );
  }

  if (!currentQ && exam.pdfDataUrl) {
    return (
      <div className="max-w-4xl mx-auto px-3 sm:px-6 py-6 sm:py-8">
        {/* Royal Architectural Header Banner */}
        <div className="relative overflow-hidden rounded-[26px] royal-banner-bg text-white px-5 sm:px-7 py-5 flex flex-wrap items-center justify-between gap-3 mb-5 shadow-[0_20px_48px_-20px_rgba(7,17,38,0.65)] border border-amber-300/25">
          <img
            src={ASSET_IMAGES.portalBanner}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-35"
          />
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-l from-[#071126]/90 via-[#0d1f47]/75 to-[#071126]/60" />
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[2px] gold-hairline" />
          <div className="relative z-10 min-w-0">
            <button
              type="button"
              onClick={onExit}
              className="text-xs sm:text-sm font-bold text-amber-300 hover:text-amber-200 inline-flex items-center gap-1 cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" />
              <span>العودة إلى الاختبارات</span>
            </button>
            <h1 className="text-lg sm:text-2xl font-black text-white mt-0.5">{exam.title}</h1>
            <p className="text-xs text-slate-200/85 mt-0.5">{exam.description}</p>
          </div>
          <div className="relative z-10 inline-flex items-center gap-1.5 rounded-xl bg-amber-400/15 border border-amber-300/40 px-3.5 py-2 font-black text-xs sm:text-sm text-amber-200 tabular-nums">
            <Clock className="w-4 h-4 text-amber-300" />
            <span dir="ltr">{formatTime(secondsLeft)}</span>
          </div>
        </div>

        {/* Automatic PDF -> Interactive Paper Loader */}
        {isConvertingPdf && (
          <div className="rounded-3xl bg-white border-2 border-emerald-200 p-8 sm:p-12 text-center shadow-xl space-y-4">
            <div className="mx-auto w-16 h-16 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-lg">
              <Loader2 className="w-8 h-8 animate-spin" />
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-slate-900">
              جاري تحويل ورقة الاختبار إلى نموذج تفاعلي...
            </h2>
            <p className="text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
              يتم الآن تجهيز جميع الأسئلة والخيارات والجداول بنفس شكل الورقة الرسمية لتعمل على الجوال والحاسب بشكل مطابق تماماً.
              (تُحفظ النتيجة وتفتح فوراً في المرات القادمة).
            </p>
          </div>
        )}

        {/* Graceful Fallback if Conversion Fails */}
        {!isConvertingPdf && convertError && (
          <div className="rounded-3xl bg-white border-2 border-amber-200 p-6 sm:p-8 text-center shadow-xl space-y-4">
            <div className="mx-auto w-14 h-14 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center">
              <AlertCircle className="w-7 h-7" />
            </div>
            <h2 className="text-lg sm:text-xl font-black text-slate-900">
              تعذر تحويل الورقة تلقائياً هذه المرة
            </h2>
            <p className="text-sm text-slate-600 max-w-lg mx-auto leading-relaxed">{convertError}</p>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => void runPdfAutoConversion()}
                className="btn-3d inline-flex items-center gap-2 rounded-xl bg-gradient-to-l from-emerald-600 to-teal-600 px-5 py-2.5 text-sm font-black text-white cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                <span>إعادة المحاولة وتحويل الورقة</span>
              </button>
              <a
                href={exam.pdfDataUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-4 py-2.5 text-sm font-bold text-slate-800"
              >
                <ExternalLink className="w-4 h-4" />
                <span>فتح الملف بملء الشاشة</span>
              </a>
              <a
                href={exam.pdfDataUrl}
                download={exam.pdfFileName || `${exam.title}.pdf`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 px-4 py-2.5 text-sm font-bold text-indigo-800"
              >
                <Download className="w-4 h-4" />
                <span>تحميل PDF</span>
              </a>
              <button
                type="button"
                onClick={() => setShowRawPdfFallback((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700 cursor-pointer"
              >
                <FileText className="w-4 h-4" />
                <span>{showRawPdfFallback ? 'إخفاء المعاينة' : 'معاينة PDF هنا'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Optional Embedded PDF Viewer only when explicitly requested after error */}
        {!isConvertingPdf && showRawPdfFallback && (
          <div className="mt-5 rounded-3xl bg-white border-2 border-indigo-200 overflow-hidden shadow-xl">
            <iframe
              src={exam.pdfDataUrl}
              title={exam.title}
              className="w-full h-[72vh] border-0"
            />
          </div>
        )}

        {/* Completion Certificate CTA if user solves PDF externally */}
        {!isConvertingPdf && (
          <div className="mt-6 rounded-3xl bg-gradient-to-l from-amber-400 via-orange-500 to-rose-500 p-5 sm:p-6 text-white shadow-xl flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="text-center sm:text-right">
              <div className="text-lg sm:text-xl font-black flex items-center justify-center sm:justify-start gap-2">
                <Award className="w-6 h-6" />
                <span>هل أنهيت حل الاختبار من الملف؟</span>
              </div>
              <p className="text-xs sm:text-sm text-white/95 font-medium mt-1">
                اضغط للحصول على شهادة تقدير باسمك وأصوات التهنئة والملصقات!
              </p>
            </div>
            <button
              type="button"
              onClick={completePdfExam}
              className="btn-3d inline-flex items-center gap-2 rounded-2xl bg-white text-rose-700 hover:bg-amber-50 px-6 py-3 text-sm sm:text-base font-black whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="w-5 h-5" />
              <span>أنهيت الاختبار — شهادة التقدير</span>
            </button>
          </div>
        )}
      </div>
    );
  }

  const progressPct = Math.round(((currentIdx + 1) / totalQuestions) * 100);

  return (
    <div className="max-w-5xl mx-auto px-2.5 sm:px-6 py-4 sm:py-8">
      {/* Top Quiz Royal-Navy Header Bar */}
      <div className="relative overflow-hidden rounded-[26px] royal-banner-bg text-white px-5 sm:px-7 py-5 flex flex-wrap items-center justify-between gap-4 mb-5 shadow-[0_20px_48px_-20px_rgba(7,17,38,0.65)] border border-amber-300/25">
        <img
          src={ASSET_IMAGES.portalBanner}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-35"
        />
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-l from-[#071126]/90 via-[#0d1f47]/75 to-[#071126]/60" />
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[2px] gold-hairline" />

        <div className="relative z-10 min-w-0">
          <button
            type="button"
            onClick={onExit}
            className="text-xs sm:text-sm font-bold text-amber-300 hover:text-amber-200 inline-flex items-center gap-1 cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
            <span>خروج من الاختبار</span>
          </button>
          <h1 className="text-xl sm:text-2xl font-black text-white mt-0.5">{exam.title}</h1>
        </div>

        <div className="relative z-10 flex flex-wrap items-center gap-2">
          {/* Paper / Stepper Mode Switch */}
          <div className="inline-flex rounded-xl bg-white/10 border border-amber-200/25 p-1 backdrop-blur-md">
            <button
              type="button"
              onClick={() => setViewMode('paper')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                viewMode === 'paper' ? 'bg-amber-400 text-slate-950 shadow-sm' : 'text-white hover:bg-white/15'
              }`}
            >
              <ClipboardList className="w-3.5 h-3.5" />
              <span>ورقة كاملة</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('stepper')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                viewMode === 'stepper' ? 'bg-amber-400 text-slate-950 shadow-sm' : 'text-white hover:bg-white/15'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>سؤال بسؤال</span>
            </button>
          </div>

          {exam.pdfDataUrl && (
            <button
              type="button"
              onClick={() => setShowPdfPreview((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/25 px-3 py-2 text-xs font-extrabold text-white cursor-pointer"
            >
              <FileText className="w-4 h-4 text-amber-300" />
              <span>{showPdfPreview ? 'إخفاء PDF' : 'ملف PDF الأصلي'}</span>
            </button>
          )}
          <div
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 font-black text-sm sm:text-base tabular-nums ${
              secondsLeft < 60
                ? 'bg-rose-600 border-rose-300/60 text-white'
                : 'bg-amber-400/15 border-amber-300/40 text-amber-200'
            }`}
          >
            <Clock className="w-4 h-4" />
            <span dir="ltr">{formatTime(secondsLeft)}</span>
          </div>
        </div>
      </div>

      {/* Collapsible original PDF viewer alongside interactive questions */}
      {exam.pdfDataUrl && showPdfPreview && (
        <div className="mb-6 rounded-3xl bg-white border-2 border-indigo-200 overflow-hidden shadow-lg">
          <div className="bg-slate-50 border-b border-slate-200 px-4 py-2 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-700">نسخة مرجعية للملف الأصلي</span>
            <div className="flex flex-wrap items-center gap-2">
              <a
                href={exam.pdfDataUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg bg-white border border-slate-300 px-3 py-1 text-xs font-bold text-slate-800"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>فتح بملء الشاشة</span>
              </a>
              <a
                href={exam.pdfDataUrl}
                download={exam.pdfFileName || `${exam.title}.pdf`}
                className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1 text-xs font-bold text-white"
              >
                <Download className="w-3.5 h-3.5" />
                <span>تحميل PDF</span>
              </a>
            </div>
          </div>
          <iframe
            src={exam.pdfDataUrl}
            title={exam.title}
            className="w-full h-[65vh] border-0"
          />
        </div>
      )}

      {viewMode === 'paper' ? (
        <PaperExamView
          exam={effectiveExam}
          grade={grade}
          subject={subject}
          student={student}
          settings={settings}
          answers={answers}
          onAnswerChange={(qid, val) => setAnswers((prev) => ({ ...prev, [qid]: val }))}
          onSubmitClick={() => setConfirmSubmit(true)}
        />
      ) : (
        <>
          {/* Progress Bar */}
          <div className="mb-6">
            <div className="flex items-center justify-between text-xs font-bold text-slate-600 mb-2 tabular-nums">
              <span>
                السؤال {currentIdx + 1} من {totalQuestions}
              </span>
              <span>تم حل {answeredCount} من {totalQuestions}</span>
            </div>
            <div className="h-3 rounded-full bg-slate-200 overflow-hidden">
              <div
                className={`h-full bg-gradient-to-l ${preset.bgGradient} transition-all duration-300`}
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          {/* Active Question Card */}
          <div className="rounded-[28px] bg-white border border-slate-200 p-6 sm:p-8 shadow-[0_18px_40px_-20px_rgba(15,23,42,0.18)]">
            {currentQ.section && (
              <div className="flex flex-wrap items-center gap-2 mb-3">
                <span className="rounded-lg bg-orange-500 text-white px-3 py-1 text-xs font-black">
                  {currentQ.section}
                </span>
                {currentQ.subsection && (
                  <span className="text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg">
                    {currentQ.subsection}
                  </span>
                )}
              </div>
            )}

            {currentQ.passage && (
              <div className="mb-4 rounded-2xl border-2 border-emerald-200 bg-emerald-50/60 p-4 text-sm text-slate-800 leading-loose whitespace-pre-line">
                {currentQ.passageTitle && (
                  <div className="text-xs font-black text-emerald-800 mb-1.5">{currentQ.passageTitle}</div>
                )}
                {currentQ.passage}
              </div>
            )}

            <div className="text-xs font-bold text-indigo-600 mb-2 tabular-nums">
              {currentQ.type === 'truefalse'
                ? 'صح أو خطأ'
                : currentQ.type === 'short'
                  ? 'إجابة قصيرة / أكمل'
                  : 'اختيار من متعدد'}{' '}
              · {currentQ.points} {currentQ.points === 1 ? 'درجة' : 'درجات'}
            </div>

            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 leading-relaxed whitespace-pre-line">
              {currentQ.text}
            </h2>

            {currentQ.imageUrl && (
              <div className="mt-4 flex justify-center">
                <img
                  src={currentQ.imageUrl}
                  alt={currentQ.imageAlt || currentQ.text}
                  className="max-h-56 w-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-sm object-contain"
                />
              </div>
            )}

            <div className="mt-6 space-y-3">
              {currentQ.type === 'short' ? (
                <input
                  type="text"
                  value={answers[currentQ.id] ?? ''}
                  onChange={(e) => setAnswers((prev) => ({ ...prev, [currentQ.id]: e.target.value }))}
                  placeholder={currentQ.placeholder || 'اكتب إجابتك هنا...'}
                  className="w-full rounded-2xl border-2 border-slate-200 bg-slate-50 px-5 py-4 text-lg font-medium text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-indigo-100"
                />
              ) : (
                currentQ.options.map((opt, oi) => {
                  const selected = answers[currentQ.id] === opt;
                  const letter = ['أ', 'ب', 'ج', 'د', 'هـ', 'و'][oi] ?? String(oi + 1);
                  return (
                    <button
                      key={`${currentQ.id}-${oi}`}
                      type="button"
                      onClick={() => setAnswers((prev) => ({ ...prev, [currentQ.id]: opt }))}
                      className={`w-full text-right rounded-2xl border-2 px-5 py-4 flex items-center gap-4 transition cursor-pointer ${
                        selected
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-950 shadow-sm'
                          : 'border-slate-200 bg-white hover:border-indigo-300 hover:bg-slate-50 text-slate-800'
                      }`}
                    >
                      <span
                        className={`w-9 h-9 rounded-xl font-black text-sm flex items-center justify-center shrink-0 ${
                          selected
                            ? 'bg-indigo-600 text-white'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {currentQ.type === 'truefalse' ? (oi === 0 ? '✓' : '✕') : letter}
                      </span>
                      <span className="text-base sm:text-lg font-bold whitespace-pre-line">{opt}</span>
                    </button>
                  );
                })
              )}
            </div>

            {/* Navigation Controls */}
            <div className="mt-8 pt-6 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                disabled={currentIdx === 0}
                onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 disabled:opacity-40 cursor-pointer"
              >
                <ArrowRight className="w-4 h-4" />
                <span>السؤال السابق</span>
              </button>

              {currentIdx < totalQuestions - 1 ? (
                <button
                  type="button"
                  onClick={() => setCurrentIdx((i) => Math.min(totalQuestions - 1, i + 1))}
                  className={`btn-3d inline-flex items-center gap-2 rounded-xl bg-gradient-to-l ${preset.bgGradient} px-6 py-2.5 text-sm font-extrabold text-white cursor-pointer`}
                >
                  <span>السؤال التالي</span>
                  <ArrowLeft className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmSubmit(true)}
                  className="btn-3d inline-flex items-center gap-2 rounded-xl bg-gradient-to-l from-emerald-500 to-green-600 px-6 py-2.5 text-sm font-extrabold text-white cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>إنهاء وتسليم الاختبار</span>
                </button>
              )}
            </div>
          </div>

          {/* Question Navigator Palette */}
          <div className="mt-6 rounded-2xl bg-white border border-slate-200 p-4">
            <div className="text-xs font-bold text-slate-500 mb-3">الانتقال السريع بين الأسئلة</div>
            <div className="flex flex-wrap gap-2">
              {activeQuestions.map((q, idx) => {
                const done = (answers[q.id] ?? '').trim() !== '';
                const active = idx === currentIdx;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setCurrentIdx(idx)}
                    className={`w-10 h-10 rounded-xl font-bold text-sm tabular-nums transition cursor-pointer ${
                      active
                        ? 'bg-indigo-600 text-white shadow-md scale-105'
                        : done
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}

      {/* In-app Submit Confirmation Modal (never window.confirm/alert) */}
      {confirmSubmit && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <h3 className="text-xl font-black text-slate-900">تأكيد تسليم الاختبار</h3>
            <p className="text-sm text-slate-600 mt-2 leading-relaxed">
              لقد قمت بالإجابة على <strong className="tabular-nums">{answeredCount}</strong> من أصل{' '}
              <strong className="tabular-nums">{totalQuestions}</strong> سؤال.
              {answeredCount < totalQuestions && ' الأسئلة غير المجاب عليها ستُحتسب بصفر.'}
            </p>
            <div className="mt-6 flex items-center gap-3 justify-end">
              <button
                type="button"
                onClick={() => setConfirmSubmit(false)}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 cursor-pointer"
              >
                مراجعة الإجابات
              </button>
              <button
                type="button"
                onClick={gradeAndSubmit}
                className="btn-3d rounded-xl bg-gradient-to-l from-emerald-500 to-green-600 px-5 py-2.5 text-sm font-extrabold text-white cursor-pointer"
              >
                تسليم الآن
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
