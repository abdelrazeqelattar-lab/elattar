import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Plus,
  Trash2,
  FileSpreadsheet,
  ClipboardPaste,
  Download,
  Save,
  FileUp,
  Sparkles,
  Loader2,
  CheckCircle2,
  AlertCircle,
  BookOpen,
  Table2,
} from 'lucide-react';
import { Exam, Grade, Question, QuestionType, Subject } from '../../types/platform';
import { generateId } from '../../utils/storage';
import {
  downloadExamQuestionsTemplate,
  importQuestionsFromExcel,
  parseVerbatimQuestionsText,
} from '../../utils/excel';

interface ExamEditorModalProps {
  initialExam: Exam | null;
  grades: Grade[];
  subjects: Subject[];
  defaultGradeId?: string;
  defaultSubjectId?: string;
  defaultIsShortQuiz?: boolean;
  autoOpenPdfConverter?: boolean;
  onSave: (exam: Exam) => void;
  onClose: () => void;
  onNotify: (text: string, type: 'success' | 'error' | 'info') => void;
}

export const ExamEditorModal: React.FC<ExamEditorModalProps> = ({
  initialExam,
  grades,
  subjects,
  defaultGradeId,
  defaultSubjectId,
  defaultIsShortQuiz = false,
  autoOpenPdfConverter = false,
  onSave,
  onClose,
  onNotify,
}) => {
  const [title, setTitle] = useState(initialExam?.title ?? '');
  const [description, setDescription] = useState(initialExam?.description ?? '');
  const [gradeId, setGradeId] = useState(initialExam?.gradeId ?? defaultGradeId ?? grades[0]?.id ?? '');
  const [subjectId, setSubjectId] = useState(
    initialExam?.subjectId ?? defaultSubjectId ?? subjects[0]?.id ?? ''
  );
  const [durationMinutes, setDurationMinutes] = useState(
    initialExam?.durationMinutes ?? (defaultIsShortQuiz ? 10 : 20)
  );
  const [isActive, setIsActive] = useState(initialExam?.isActive ?? true);
  const [isShortQuiz, setIsShortQuiz] = useState(initialExam?.isShortQuiz ?? defaultIsShortQuiz);
  const [questions, setQuestions] = useState<Question[]>(initialExam?.questions ?? []);
  const [pdfDataUrl, setPdfDataUrl] = useState<string>(initialExam?.pdfDataUrl ?? '');
  const [pdfFileName, setPdfFileName] = useState<string>(initialExam?.pdfFileName ?? '');
  const [pasteMode, setPasteMode] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [isConvertingPdf, setIsConvertingPdf] = useState(false);
  const [replaceOnConvert, setReplaceOnConvert] = useState(true);
  const [pdfConvertStatus, setPdfConvertStatus] = useState<{
    type: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);
  const [highlightConverter, setHighlightConverter] = useState(autoOpenPdfConverter);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);
  const convertPdfInputRef = useRef<HTMLInputElement>(null);
  const converterBoxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!autoOpenPdfConverter) return;
    converterBoxRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const timer = window.setTimeout(() => setHighlightConverter(false), 3200);
    return () => window.clearTimeout(timer);
  }, [autoOpenPdfConverter]);

  const handleAttachPdf = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 3.5 * 1024 * 1024) {
      onNotify('حجم ملف PDF كبير (الحد الأقصى 3.5 ميجابايت للحفظ المحلي).', 'error');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPdfDataUrl(reader.result);
        setPdfFileName(file.name);
        onNotify(`تم إرفاق ملف PDF "${file.name}" ليُعرض للطلاب كما هو تماماً.`, 'success');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleConvertPdfToExam = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      const msg = 'يرجى اختيار ملف بصيغة PDF فقط.';
      setPdfConvertStatus({ type: 'error', message: msg });
      onNotify(msg, 'error');
      return;
    }

    if (file.size > 12 * 1024 * 1024) {
      const msg = 'حجم ملف PDF أكبر من الحد المسموح به للتحويل المباشر (12 ميجابايت). يرجى ضغط الملف أو تقسيمه.';
      setPdfConvertStatus({ type: 'error', message: msg });
      onNotify(msg, 'error');
      return;
    }

    setIsConvertingPdf(true);
    setPdfConvertStatus({
      type: 'info',
      message: `جاري قراءة ملف "${file.name}" وتحويل جميع الأسئلة والخيارات والقطع والجداول إلى اختبار تفاعلي... قد يستغرق ذلك 15 إلى 45 ثانية حسب عدد الصفحات.`,
    });

    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string') resolve(reader.result);
          else reject(new Error('تعذرت قراءة محتوى الملف.'));
        };
        reader.onerror = () => reject(new Error('تعذرت قراءة ملف PDF من جهازك.'));
        reader.readAsDataURL(file);
      });

      const selectedGrade = grades.find((g) => g.id === gradeId);
      const selectedSubject = subjects.find((s) => s.id === subjectId);

      const response = await fetch('/api/convert-pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pdfBase64: dataUrl,
          fileName: file.name,
          defaultTitle: title.trim() || undefined,
          gradeName: selectedGrade?.name,
          subjectName: selectedSubject?.name,
        }),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        error?: string;
        title?: string;
        description?: string;
        durationMinutes?: number;
        questions?: Question[];
      };

      if (!response.ok) {
        throw new Error(payload.error || 'تعذر تحويل ملف PDF حالياً.');
      }

      const convertedQuestions = Array.isArray(payload.questions) ? payload.questions : [];
      if (convertedQuestions.length === 0) {
        throw new Error('لم يتم العثور على أسئلة صالحة داخل ملف PDF.');
      }

      setQuestions((prev) =>
        replaceOnConvert || prev.length === 0 ? convertedQuestions : [...prev, ...convertedQuestions]
      );

      if (!title.trim() && payload.title) {
        setTitle(payload.title);
      }
      if (!description.trim() && payload.description) {
        setDescription(payload.description);
      }
      if (!initialExam && durationMinutes === 20 && payload.durationMinutes) {
        setDurationMinutes(payload.durationMinutes);
      }

      let attachNote = '';
      if (file.size <= 3.5 * 1024 * 1024) {
        setPdfDataUrl(dataUrl);
        setPdfFileName(file.name);
        attachNote = ' كما تم إرفاق نسخة PDF الأصلية للمراجعة.';
      } else {
        attachNote = ' (ملاحظة: حجم ملف PDF الأصلي أكبر من 3.5 ميجابايت فلم يُرفق كنسخة مرجعية إضافية، لكن جميع الأسئلة التفاعلية جاهزة للحفظ).';
      }

      const totalPts = convertedQuestions.reduce((acc, q) => acc + (Number(q.points) || 0), 0);
      const uniqueSections = new Set(convertedQuestions.map((q) => q.section).filter(Boolean)).size;
      const successMsg = `تم تحويل ${convertedQuestions.length} سؤال بإجمالي ${Math.round(totalPts * 100) / 100} درجة${
        uniqueSections > 0 ? ` ضمن ${uniqueSections} أقسام` : ''
      } بنفس محتويات ملف "${file.name}".${attachNote} راجع الأسئلة والإجابات ثم اضغط "حفظ الاختبار".`;

      setPdfConvertStatus({ type: 'success', message: successMsg });
      onNotify(`تم تحويل ${convertedQuestions.length} سؤال من ملف PDF إلى اختبار تفاعلي بنجاح!`, 'success');
    } catch (err) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'حدث خطأ أثناء تحويل ملف PDF إلى اختبار تفاعلي.';
      setPdfConvertStatus({ type: 'error', message });
      onNotify(message, 'error');
    } finally {
      setIsConvertingPdf(false);
    }
  };

  const addQuestion = (type: QuestionType = 'mcq') => {
    setQuestions((prev) => [
      ...prev,
      {
        id: generateId('q'),
        type,
        text: '',
        options: type === 'truefalse' ? ['صح', 'خطأ'] : type === 'short' ? [] : ['', '', '', ''],
        correctAnswer: type === 'truefalse' ? 'صح' : '',
        points: 1,
        explanation: '',
      },
    ]);
  };

  const updateQuestion = (idx: number, patch: Partial<Question>) => {
    setQuestions((prev) => prev.map((q, i) => (i === idx ? { ...q, ...patch } : q)));
  };

  const updateOption = (qIdx: number, optIdx: number, value: string) => {
    setQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== qIdx) return q;
        const nextOpts = [...q.options];
        const prevVal = nextOpts[optIdx];
        nextOpts[optIdx] = value;
        const nextCorrect = q.correctAnswer === prevVal ? value : q.correctAnswer;
        return { ...q, options: nextOpts, correctAnswer: nextCorrect };
      })
    );
  };

  const removeQuestion = (idx: number) => {
    setQuestions((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleImportExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const imported = await importQuestionsFromExcel(file);
      if (imported.length === 0) {
        onNotify('لم يتم العثور على أسئلة صالحة داخل الملف.', 'error');
        return;
      }
      setQuestions((prev) => [...prev, ...imported]);
      onNotify(`تم استيراد ${imported.length} سؤال كما هي دون تعديل النص.`, 'success');
    } catch {
      onNotify('تعذرت قراءة ملف الإكسل، تأكد من استخدام القالب الصحيح.', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const handleParsePaste = () => {
    const parsed = parseVerbatimQuestionsText(pasteText);
    if (parsed.length === 0) {
      onNotify('يرجى لصق الأسئلة مفصولة بسطر فارغ بين كل سؤال وآخر.', 'error');
      return;
    }
    setQuestions((prev) => [...prev, ...parsed]);
    setPasteText('');
    setPasteMode(false);
    onNotify(`تمت إضافة ${parsed.length} سؤال بنفس نصها الأصلي.`, 'success');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      onNotify('يرجى إدخال عنوان الاختبار.', 'error');
      return;
    }
    if (questions.length === 0 && !pdfDataUrl) {
      onNotify('يرجى إضافة سؤال واحد على الأقل أو إرفاق ملف PDF قبل الحفظ.', 'error');
      return;
    }
    const cleaned = questions.map((q) => ({
      ...q,
      options: q.type === 'short' ? [] : q.options.filter((o) => o.trim() !== ''),
    }));
    onSave({
      id: initialExam?.id ?? generateId('exam'),
      title: title.trim(),
      description: description.trim(),
      gradeId,
      subjectId,
      durationMinutes: Math.max(1, Number(durationMinutes) || 15),
      isActive,
      isSample: false,
      isShortQuiz,
      pdfDataUrl: pdfDataUrl || undefined,
      pdfFileName: pdfFileName || undefined,
      questions: cleaned,
      createdAt: initialExam?.createdAt ?? new Date().toISOString(),
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6">
      <div className="w-full max-w-4xl max-h-[92vh] rounded-3xl bg-white shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 bg-slate-50">
          <div>
            <h2 className="text-xl font-black text-slate-900">
              {initialExam
                ? 'تعديل الاختبار والأسئلة'
                : isShortQuiz
                  ? 'إضافة اختبار قصير جديد'
                  : 'إضافة اختبار جديد'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              تُحفظ الأسئلة حرفياً كما تدخلها دون أي حذف أو تغيير في الصيغة.
            </p>
            <label className="mt-2 inline-flex items-center gap-2 text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1 cursor-pointer">
              <input
                type="checkbox"
                checked={isShortQuiz}
                onChange={(e) => setIsShortQuiz(e.target.checked)}
                className="w-3.5 h-3.5 accent-amber-600"
              />
              <span>تصنيف كـ «اختبار قصير» داخل المادة</span>
            </label>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="p-2 rounded-xl text-slate-500 hover:bg-slate-200 hover:text-slate-900 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-sm font-bold text-slate-800 mb-1">عنوان الاختبار</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                placeholder="مثال: اختبار الفترة الأولى — الوحدة الثانية"
                className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
              />
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-800 mb-1">الصف الدراسي</label>
              <select
                value={gradeId}
                onChange={(e) => setGradeId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm focus:border-indigo-500 focus:outline-none"
              >
                {grades.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-800 mb-1">المادة الدراسية</label>
              <select
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm focus:border-indigo-500 focus:outline-none"
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-800 mb-1">مدة الاختبار (بالدقائق)</label>
              <input
                type="number"
                min={1}
                max={240}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm tabular-nums focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div className="flex items-end pb-2">
              <label className="inline-flex items-center gap-2.5 text-sm font-bold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="w-5 h-5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span>مفعّل ومرئي للطلاب الآن</span>
              </label>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-sm font-bold text-slate-800 mb-1">وصف مختصر (اختياري)</label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="ملاحظات أو تعليمات للطلاب قبل بدء الاختبار"
                className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Automatic PDF -> Interactive Exam Converter */}
          <div
            ref={converterBoxRef}
            className={`rounded-2xl bg-gradient-to-l from-indigo-600 via-blue-600 to-sky-600 p-5 text-white shadow-lg space-y-3 transition-all ${
              highlightConverter ? 'ring-4 ring-amber-300 ring-offset-2' : ''
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-start gap-3 max-w-xl">
                <div className="w-11 h-11 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
                  <Sparkles className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-black">
                    تحويل ملف PDF إلى اختبار تفاعلي تلقائياً
                  </h3>
                  <p className="text-xs text-blue-50 mt-1 leading-relaxed">
                    ارفع ملف الاختبار PDF (حتى 12 ميجابايت) ليتم استخراج جميع الأسئلة، الخيارات، نصوص القراءة، الجداول، وتقسيم الدرجات حرفياً وتحويلها إلى اختبار تفاعلي جاهز للطلاب.
                  </p>
                </div>
              </div>

              <div className="flex flex-col items-end gap-2 shrink-0">
                <button
                  type="button"
                  disabled={isConvertingPdf}
                  onClick={() => convertPdfInputRef.current?.click()}
                  className="btn-3d inline-flex items-center gap-2 rounded-xl bg-white text-indigo-700 hover:bg-indigo-50 px-5 py-2.5 text-sm font-black shadow-md cursor-pointer disabled:opacity-70 disabled:cursor-wait"
                >
                  {isConvertingPdf ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>جاري تحويل ملف PDF...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      <span>رفع ملف PDF وتحويله الآن</span>
                    </>
                  )}
                </button>
                <input
                  ref={convertPdfInputRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  className="hidden"
                  onChange={handleConvertPdfToExam}
                />
                {questions.length > 0 && (
                  <label className="inline-flex items-center gap-2 text-xs text-blue-50 font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={replaceOnConvert}
                      onChange={(e) => setReplaceOnConvert(e.target.checked)}
                      className="w-4 h-4 rounded accent-amber-400"
                    />
                    <span>استبدال الأسئلة الحالية بالأسئلة المحوّلة</span>
                  </label>
                )}
              </div>
            </div>

            {pdfConvertStatus && (
              <div
                className={`rounded-xl px-4 py-3 text-xs font-bold flex items-start gap-2.5 leading-relaxed ${
                  pdfConvertStatus.type === 'success'
                    ? 'bg-emerald-50 text-emerald-900 border border-emerald-200'
                    : pdfConvertStatus.type === 'error'
                      ? 'bg-rose-50 text-rose-900 border border-rose-200'
                      : 'bg-white/15 text-white border border-white/25'
                }`}
              >
                {pdfConvertStatus.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                ) : pdfConvertStatus.type === 'error' ? (
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                ) : (
                  <Loader2 className="w-4 h-4 shrink-0 mt-0.5 animate-spin" />
                )}
                <span>{pdfConvertStatus.message}</span>
              </div>
            )}
          </div>

          {/* PDF Original File Attachment */}
          <div className="rounded-2xl bg-rose-50/70 border border-rose-200/80 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm font-bold text-rose-950">
              {pdfDataUrl ? `ملف PDF مرفق: ${pdfFileName || 'اختبار PDF'}` : 'إرفاق نسخة PDF أصلية كمرجع إضافي بجانب الاختبار (اختياري)'}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => pdfInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
              >
                <FileUp className="w-3.5 h-3.5" />
                <span>{pdfDataUrl ? 'استبدال ملف PDF' : 'إرفاق PDF فقط'}</span>
              </button>
              <input
                ref={pdfInputRef}
                type="file"
                accept="application/pdf,.pdf"
                className="hidden"
                onChange={handleAttachPdf}
              />
              {pdfDataUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setPdfDataUrl('');
                    setPdfFileName('');
                  }}
                  className="inline-flex items-center gap-1 rounded-xl bg-white border border-rose-200 px-3 py-2 text-xs font-bold text-rose-700 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  إزالة PDF
                </button>
              )}
            </div>
          </div>

          {/* Import Toolbar */}
          <div className="rounded-2xl bg-indigo-50/70 border border-indigo-200/80 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm font-bold text-indigo-950">
              استيراد الأسئلة التفاعلية بنفس الصيغة ({questions.length} سؤال حالياً)
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => downloadExamQuestionsTemplate()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-indigo-200 px-3 py-2 text-xs font-bold text-indigo-700 hover:bg-indigo-50 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>تحميل قالب إكسل</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>استيراد ملف إكسل / CSV</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                onChange={handleImportExcel}
              />
              <button
                type="button"
                onClick={() => setPasteMode((p) => !p)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-bold text-white hover:bg-indigo-700 cursor-pointer"
              >
                <ClipboardPaste className="w-3.5 h-3.5" />
                <span>لصق نص من Word / PDF</span>
              </button>
            </div>
          </div>

          {/* Verbatim Text Paste Box */}
          {pasteMode && (
            <div className="rounded-2xl border border-indigo-200 bg-white p-4 space-y-3">
              <p className="text-xs text-slate-600 leading-relaxed">
                الصق الأسئلة مفصولة بسطر فارغ، وتحت كل سؤال خياراته، ثم اكتب الإجابة الصحيحة مسبوقة بـ{' '}
                <strong>الإجابة:</strong> كما في المثال:
              </p>
              <pre className="text-xs bg-slate-50 rounded-xl p-3 text-slate-700 leading-relaxed overflow-x-auto">{`ما عاصمة المملكة العربية السعودية؟
- جدة
- الرياض
- الدمام
الإجابة: الرياض`}</pre>
              <textarea
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                rows={7}
                placeholder="الصق الأسئلة هنا..."
                className="w-full rounded-xl border border-slate-300 p-3 text-sm focus:border-indigo-500 focus:outline-none"
              />
              <div className="flex items-center gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => setPasteMode(false)}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700 cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  onClick={handleParsePaste}
                  className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  تحويل وإضافة الأسئلة
                </button>
              </div>
            </div>
          )}

          {/* Questions List */}
          <div className="space-y-4">
            {questions.map((q, idx) => (
              <div key={q.id} className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-7 h-7 rounded-lg bg-indigo-600 text-white text-xs font-black flex items-center justify-center tabular-nums">
                      {idx + 1}
                    </span>
                    <select
                      value={q.type}
                      onChange={(e) => {
                        const t = e.target.value as QuestionType;
                        updateQuestion(idx, {
                          type: t,
                          options: t === 'truefalse' ? ['صح', 'خطأ'] : t === 'short' ? [] : ['', '', '', ''],
                          correctAnswer: t === 'truefalse' ? 'صح' : '',
                        });
                      }}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-bold"
                    >
                      <option value="mcq">اختيار من متعدد</option>
                      <option value="truefalse">صح أو خطأ</option>
                      <option value="short">إجابة قصيرة</option>
                    </select>
                    <input
                      type="number"
                      step="any"
                      min={0.25}
                      value={q.points}
                      onChange={(e) => updateQuestion(idx, { points: Math.max(0.25, Number(e.target.value) || 1) })}
                      className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-bold tabular-nums"
                      title="درجة السؤال"
                    />
                    <span className="text-xs text-slate-500">درجة</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeQuestion(idx)}
                    className="inline-flex items-center gap-1 text-xs font-bold text-rose-600 hover:text-rose-800 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    حذف السؤال
                  </button>
                </div>

                {(q.section || q.sectionTitle || q.passage || q.tableData || q.isOpenEnded) && (
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-slate-600">
                    {q.section && (
                      <span className="rounded-lg bg-indigo-100/80 text-indigo-800 px-2.5 py-0.5">
                        {q.section}
                        {q.sectionTitle ? ` · ${q.sectionTitle}` : ''}
                      </span>
                    )}
                    {q.passage && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-amber-100/80 text-amber-900 px-2.5 py-0.5">
                        <BookOpen className="w-3 h-3" />
                        مرفق بنص قرائي{q.passageTitle ? `: ${q.passageTitle}` : ''}
                      </span>
                    )}
                    {q.tableData && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-sky-100/80 text-sky-900 px-2.5 py-0.5">
                        <Table2 className="w-3 h-3" />
                        مرفق بجدول بيانات
                      </span>
                    )}
                    {q.isOpenEnded && (
                      <span className="rounded-lg bg-slate-200 text-slate-700 px-2.5 py-0.5">
                        سؤال مفتوح / تعبير
                      </span>
                    )}
                  </div>
                )}

                <textarea
                  value={q.text}
                  onChange={(e) => updateQuestion(idx, { text: e.target.value })}
                  rows={2}
                  required
                  placeholder="نص السؤال كما هو تماماً..."
                  className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm font-semibold focus:border-indigo-500 focus:outline-none"
                />

                {q.type === 'mcq' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {q.options.map((opt, oi) => (
                      <div key={oi} className="flex items-center gap-2">
                        <input
                          type="radio"
                          name={`correct-${q.id}`}
                          checked={q.correctAnswer === opt && opt !== ''}
                          onChange={() => updateQuestion(idx, { correctAnswer: opt })}
                          className="w-4 h-4 text-emerald-600"
                          title="تحديد كإجابة صحيحة"
                        />
                        <input
                          type="text"
                          value={opt}
                          onChange={(e) => updateOption(idx, oi, e.target.value)}
                          placeholder={`خيار ${oi + 1}`}
                          className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                        />
                      </div>
                    ))}
                  </div>
                )}

                {q.type === 'truefalse' && (
                  <div className="flex items-center gap-4">
                    {['صح', 'خطأ'].map((val) => (
                      <label key={val} className="inline-flex items-center gap-2 text-sm font-bold cursor-pointer">
                        <input
                          type="radio"
                          name={`tf-${q.id}`}
                          checked={q.correctAnswer === val}
                          onChange={() => updateQuestion(idx, { correctAnswer: val })}
                          className="w-4 h-4 text-emerald-600"
                        />
                        <span>الإجابة الصحيحة: {val}</span>
                      </label>
                    ))}
                  </div>
                )}

                {q.type === 'short' && (
                  <input
                    type="text"
                    value={q.correctAnswer}
                    onChange={(e) => updateQuestion(idx, { correctAnswer: e.target.value })}
                    placeholder="الإجابة النموذجية الصحيحة"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                )}

                <input
                  type="text"
                  value={q.explanation ?? ''}
                  onChange={(e) => updateQuestion(idx, { explanation: e.target.value })}
                  placeholder="توضيح الإجابة بعد التسليم (اختياري)"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 focus:border-indigo-400 focus:outline-none"
                />
              </div>
            ))}

            <div className="flex flex-wrap items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => addQuestion('mcq')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-slate-300 px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                إضافة سؤال اختياري
              </button>
              <button
                type="button"
                onClick={() => addQuestion('truefalse')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-slate-300 px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                إضافة سؤال صح / خطأ
              </button>
              <button
                type="button"
                onClick={() => addQuestion('short')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-slate-300 px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                إضافة سؤال إجابة قصيرة
              </button>
            </div>
          </div>

          {/* Sticky Modal Footer */}
          <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-bold text-slate-700 cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="btn-3d inline-flex items-center gap-2 rounded-xl bg-gradient-to-l from-indigo-600 to-blue-600 px-6 py-2.5 text-sm font-extrabold text-white cursor-pointer"
            >
              <Save className="w-4 h-4" />
              حفظ الاختبار
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
