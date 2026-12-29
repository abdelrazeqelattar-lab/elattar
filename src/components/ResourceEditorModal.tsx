import React, { useRef, useState } from 'react';
import {
  X,
  FileUp,
  BookText,
  Zap,
  Link2,
  Loader2,
  Lock,
  Upload,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';
import {
  Grade,
  ResourceCategory,
  Subject,
  SubjectResource,
} from '../types/platform';
import {
  createResourceOnServer,
  fetchAdminAuthStatus,
  loginAdmin,
  setupAdminPin,
} from '../utils/api';

interface ResourceEditorModalProps {
  grades: Grade[];
  subjects: Subject[];
  defaultGradeId: string;
  defaultSubjectId: string;
  defaultCategory?: ResourceCategory;
  isAdminUnlocked: boolean;
  onAdminUnlocked: () => void;
  onResourceCreated: (resource: SubjectResource) => void;
  onLaunchShortQuiz: (gradeId: string, subjectId: string, autoPdf: boolean) => void;
  onClose: () => void;
  onNotify: (text: string, type: 'success' | 'error' | 'info') => void;
}

const MAX_CLIENT_FILE_BYTES = 15 * 1024 * 1024;
const ACCEPTED_EXT =
  '.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.csv,.txt,.png,.jpg,.jpeg,.webp';

export const ResourceEditorModal: React.FC<ResourceEditorModalProps> = ({
  grades,
  subjects,
  defaultGradeId,
  defaultSubjectId,
  defaultCategory = 'file',
  isAdminUnlocked,
  onAdminUnlocked,
  onResourceCreated,
  onLaunchShortQuiz,
  onClose,
  onNotify,
}) => {
  const [gradeId, setGradeId] = useState(defaultGradeId || grades[0]?.id || '');
  const [subjectId, setSubjectId] = useState(defaultSubjectId || subjects[0]?.id || '');
  const [category, setCategory] = useState<ResourceCategory>(defaultCategory);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [content, setContent] = useState('');
  const [externalUrl, setExternalUrl] = useState('');
  const [selectedFile, setSelectedFile] = useState<{
    name: string;
    size: number;
    dataUrl: string;
  } | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // Inline admin login if teacher opens this directly from a grade/subject card
  const [authMode, setAuthMode] = useState<'checking' | 'login' | 'setup'>('checking');
  const [pinInput, setPinInput] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [pinError, setPinError] = useState('');
  const [isUnlocking, setIsUnlocking] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (isAdminUnlocked) return;
    let mounted = true;
    fetchAdminAuthStatus()
      .then((st) => {
        if (!mounted) return;
        setAuthMode(st.configured ? 'login' : 'setup');
      })
      .catch(() => {
        if (!mounted) return;
        setAuthMode('login');
      });
    return () => {
      mounted = false;
    };
  }, [isAdminUnlocked]);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPin = pinInput.trim();
    if (cleanPin.length < 4) {
      setPinError('كلمة المرور يجب أن تكون 4 أحرف أو أرقام على الأقل.');
      return;
    }
    if (authMode === 'setup' && cleanPin !== pinConfirm.trim()) {
      setPinError('كلمتا المرور غير متطابقتين.');
      return;
    }
    setPinError('');
    setIsUnlocking(true);
    try {
      if (authMode === 'setup') {
        await setupAdminPin(cleanPin);
        onNotify('تم إعداد كلمة مرور الأدمن وتفعيل صلاحية الإضافة.', 'success');
      } else {
        await loginAdmin(cleanPin);
      }
      onAdminUnlocked();
    } catch (err) {
      setPinError(err instanceof Error ? err.message : 'تعذر تسجيل الدخول.');
    } finally {
      setIsUnlocking(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > MAX_CLIENT_FILE_BYTES) {
      onNotify('حجم الملف كبير جداً (الحد الأقصى 15 ميجابايت).', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setSelectedFile({ name: file.name, size: file.size, dataUrl: reader.result });
        if (!title.trim()) {
          setTitle(file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim());
        }
      }
    };
    reader.onerror = () => onNotify('تعذرت قراءة الملف من جهازك.', 'error');
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      onNotify('يرجى إدخال عنوان واضح للمحتوى.', 'error');
      return;
    }
    if (!selectedFile && !content.trim() && !externalUrl.trim()) {
      onNotify('يرجى إرفاق ملف أو كتابة نص الملخص أو إضافة رابط.', 'error');
      return;
    }

    setIsSaving(true);
    try {
      const { resource } = await createResourceOnServer({
        gradeId,
        subjectId,
        category,
        title: title.trim(),
        description: description.trim() || undefined,
        content: content.trim() || undefined,
        externalUrl: externalUrl.trim() || undefined,
        fileName: selectedFile?.name,
        fileDataUrl: selectedFile?.dataUrl,
      });
      onResourceCreated(resource);
      onNotify(
        category === 'summary'
          ? 'تمت إضافة الملخص وحفظه لجميع الطلاب بنجاح!'
          : 'تم رفع الملف وحفظه لجميع الطلاب بنجاح!',
        'success'
      );
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر حفظ المحتوى حالياً.';
      onNotify(msg, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const formatBytes = (bytes: number) => {
    if (bytes < 1024) return `${bytes} بايت`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} كيلوبايت`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} ميجابايت`;
  };

  const gradeName = grades.find((g) => g.id === gradeId)?.name ?? '';
  const subjectName = subjects.find((s) => s.id === subjectId)?.name ?? '';

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5">
      <div className="w-full max-w-2xl max-h-[92vh] rounded-3xl bg-white shadow-2xl flex flex-col overflow-hidden border border-indigo-100">
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-l from-indigo-700 via-blue-600 to-teal-600 text-white flex items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-black">إضافة محتوى تعليمي للمادة</h2>
            <p className="text-xs text-sky-100 mt-0.5">
              {gradeName} · {subjectName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!isAdminUnlocked ? (
          <div className="p-6 sm:p-8 text-center">
            <div className="mx-auto w-14 h-14 rounded-2xl bg-indigo-100 text-indigo-700 flex items-center justify-center mb-4">
              <Lock className="w-7 h-7" />
            </div>
            <h3 className="text-lg font-black text-slate-900">
              {authMode === 'setup'
                ? 'إعداد كلمة مرور المعلم لأول مرة'
                : 'تأكيد صلاحية المعلم (الأدمن)'}
            </h3>
            <p className="text-sm text-slate-600 mt-1.5 max-w-md mx-auto">
              {authMode === 'setup'
                ? 'اختر كلمة مرور خاصة بك لحماية إضافة الملفات والملخصات والاختبارات وإدارة الطلاب.'
                : 'أدخل كلمة مرور لوحة الأدمن لإضافة ملفات أو ملخصات أو اختبارات قصيرة داخل هذا الصف.'}
            </p>
            {authMode === 'checking' ? (
              <div className="py-8 flex items-center justify-center text-indigo-600">
                <Loader2 className="w-6 h-6 animate-spin" />
              </div>
            ) : (
              <form onSubmit={handleUnlock} className="mt-5 max-w-xs mx-auto space-y-3">
                <input
                  type="password"
                  dir="ltr"
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value)}
                  placeholder="كلمة مرور الأدمن"
                  autoFocus
                  className="w-full text-center font-bold rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-base focus:border-indigo-500 focus:bg-white focus:outline-none"
                />
                {authMode === 'setup' && (
                  <input
                    type="password"
                    dir="ltr"
                    value={pinConfirm}
                    onChange={(e) => setPinConfirm(e.target.value)}
                    placeholder="تأكيد كلمة المرور"
                    className="w-full text-center font-bold rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-base focus:border-indigo-500 focus:bg-white focus:outline-none"
                  />
                )}
                {pinError && <p className="text-xs font-bold text-rose-600">{pinError}</p>}
                <button
                  type="submit"
                  disabled={isUnlocking}
                  className="btn-3d w-full rounded-xl bg-gradient-to-l from-indigo-600 to-blue-600 px-5 py-2.5 text-sm font-extrabold text-white cursor-pointer disabled:opacity-60"
                >
                  {isUnlocking
                    ? 'جاري التحقق...'
                    : authMode === 'setup'
                      ? 'حفظ كلمة المرور والمتابعة'
                      : 'دخول ومتابعة الإضافة'}
                </button>
              </form>
            )}
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
            {/* Grade & Subject selectors */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">الصف الدراسي</label>
                <select
                  value={gradeId}
                  onChange={(e) => setGradeId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm font-bold text-slate-800"
                >
                  {grades.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">المادة الدراسية</label>
                <select
                  value={subjectId}
                  onChange={(e) => setSubjectId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm font-bold text-slate-800"
                >
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Category Cards */}
            <div className="grid grid-cols-3 gap-2.5">
              {(
                [
                  { id: 'file', label: 'ملف / مرفق', icon: FileUp, color: 'from-sky-500 to-blue-600' },
                  { id: 'summary', label: 'ملخص للمادة', icon: BookText, color: 'from-emerald-500 to-teal-600' },
                  { id: 'quiz', label: 'اختبار قصير', icon: Zap, color: 'from-amber-500 to-orange-500' },
                ] as const
              ).map((opt) => {
                const Icon = opt.icon;
                const active = category === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setCategory(opt.id)}
                    className={`rounded-2xl p-3 sm:p-3.5 border-2 flex flex-col items-center justify-center gap-1.5 transition cursor-pointer ${
                      active
                        ? `bg-gradient-to-br ${opt.color} text-white border-transparent shadow-md`
                        : 'bg-white border-slate-200 text-slate-700 hover:border-indigo-300'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                    <span className="text-xs sm:text-sm font-black">{opt.label}</span>
                  </button>
                );
              })}
            </div>

            {category === 'quiz' ? (
              <div className="rounded-3xl bg-gradient-to-br from-amber-50 via-orange-50 to-indigo-50 border-2 border-amber-200 p-6 text-center space-y-4">
                <div className="mx-auto w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-500 to-orange-500 text-white flex items-center justify-center shadow-lg">
                  <Zap className="w-7 h-7" />
                </div>
                <div>
                  <h3 className="text-lg font-black text-slate-900">
                    إنشاء اختبار قصير تفاعلي لـ {subjectName}
                  </h3>
                  <p className="text-sm text-slate-600 mt-1">
                    سيُحفظ الاختبار القصير مباشرة داخل <strong>{gradeName}</strong> وظهر للطلاب في قسم الاختبارات القصيرة فوراً مع شهادة وتصحيح تلقائي.
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => onLaunchShortQuiz(gradeId, subjectId, true)}
                    className="btn-3d w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-l from-sky-500 to-indigo-600 px-5 py-3 text-sm font-extrabold text-white cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4" />
                    تحويل ملف PDF إلى اختبار قصير
                  </button>
                  <button
                    type="button"
                    onClick={() => onLaunchShortQuiz(gradeId, subjectId, false)}
                    className="btn-3d w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-l from-amber-500 to-orange-500 px-5 py-3 text-sm font-extrabold text-white cursor-pointer"
                  >
                    <Zap className="w-4 h-4" />
                    كتابة أسئلة يدوياً / إكسل
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-sm font-bold text-slate-800 mb-1">
                    {category === 'summary' ? 'عنوان الملخص' : 'عنوان الملف / ورقة العمل'}
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={
                      category === 'summary'
                        ? 'مثال: ملخص الفصل الأول — قوانين الحركة'
                        : 'مثال: أوراق عمل مراجعة الوحدة الثانية PDF'
                    }
                    className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                  />
                </div>

                <div>
                  <label className="block text-sm font-bold text-slate-800 mb-1">
                    وصف مختصر (اختياري)
                  </label>
                  <input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="توضيح سريع للطالب حول محتوى الملف أو الملخص..."
                    className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>

                {/* File Upload Zone */}
                <div>
                  <label className="block text-sm font-bold text-slate-800 mb-1">
                    {category === 'summary' ? 'إرفاق ملف الملخص (اختياري)' : 'رفع الملف من جهازك'}
                  </label>
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    className="rounded-2xl border-2 border-dashed border-indigo-300 bg-indigo-50/50 hover:bg-indigo-50 px-5 py-5 text-center cursor-pointer transition"
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept={ACCEPTED_EXT}
                      onChange={handleFileChange}
                      className="hidden"
                    />
                    {selectedFile ? (
                      <div className="flex items-center justify-center gap-2 text-emerald-700 font-bold text-sm">
                        <CheckCircle2 className="w-5 h-5 shrink-0" />
                        <span className="truncate max-w-xs">{selectedFile.name}</span>
                        <span className="text-xs text-slate-500 tabular-nums">
                          ({formatBytes(selectedFile.size)})
                        </span>
                      </div>
                    ) : (
                      <div className="space-y-1">
                        <Upload className="w-7 h-7 mx-auto text-indigo-600" />
                        <div className="text-sm font-extrabold text-indigo-900">
                          اضغط لاختيار ملف (PDF، Word، PowerPoint، Excel، صورة، TXT)
                        </div>
                        <div className="text-xs text-slate-500">
                          الحد الأقصى لحجم الملف 15 ميجابايت — يُحفظ مباشرة على الخادم لجميع الطلاب
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Text summary */}
                {category === 'summary' && (
                  <div>
                    <label className="block text-sm font-bold text-slate-800 mb-1">
                      نص الملخص (يظهر للطالب مباشرة داخل المنصة)
                    </label>
                    <textarea
                      rows={5}
                      value={content}
                      onChange={(e) => setContent(e.target.value)}
                      placeholder="اكتب نقاط الملخص الرئيسية أو القوانين والتعريفات المهمة..."
                      className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm leading-relaxed focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                    />
                  </div>
                )}

                {/* External URL */}
                <div>
                  <label className="flex items-center gap-1.5 text-sm font-bold text-slate-800 mb-1">
                    <Link2 className="w-4 h-4 text-slate-500" />
                    <span>رابط خارجي إضافي (اختياري)</span>
                  </label>
                  <input
                    type="url"
                    dir="ltr"
                    value={externalUrl}
                    onChange={(e) => setExternalUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full text-right rounded-xl border border-slate-300 px-4 py-2.5 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>

                <div className="pt-2 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-bold text-slate-700 cursor-pointer"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="btn-3d inline-flex items-center gap-2 rounded-xl bg-gradient-to-l from-indigo-600 to-teal-600 px-6 py-2.5 text-sm font-extrabold text-white cursor-pointer disabled:opacity-60"
                  >
                    {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>{isSaving ? 'جاري الحفظ والرفع...' : 'حفظ وإتاحة للطلاب'}</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
