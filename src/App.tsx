import { useCallback, useEffect, useRef, useState } from 'react';
import { MessageCircle, Phone } from 'lucide-react';
import {
  AppView,
  Exam,
  ExamAttempt,
  PlatformData,
  ResourceCategory,
  Student,
  SubjectResource,
} from './types/platform';
import { ASSET_IMAGES, INITIAL_PLATFORM_DATA } from './data/seedData';
import {
  generateId,
  loadActiveStudentId,
  loadPlatformData,
  saveActiveStudentId,
  savePlatformData,
} from './utils/storage';
import {
  checkStudentStatusOnServer,
  deleteResourceOnServer,
  fetchAdminOverview,
  fetchPublicPlatform,
  getAdminToken,
  registerStudentOnServer,
  resetPlatformOnServer,
  saveAttemptOnServer,
  saveConvertedExamOnServer,
  updateStudentGradeOnServer,
  upsertExamOnServer,
} from './utils/api';
import { buildWhatsAppUrl, formatPhoneDisplay } from './utils/whatsapp';
import { Header } from './components/Header';
import { WelcomeScreen } from './components/WelcomeScreen';
import { StudentPortal } from './components/StudentPortal';
import { ExamRunner } from './components/ExamRunner';
import { AdminDashboard } from './components/AdminDashboard';
import { PendingApprovalScreen } from './components/PendingApprovalScreen';
import { FloatingWhatsApp } from './components/WhatsAppButton';
import { ToastContainer, ToastMessage } from './components/Toast';
import { ResourceEditorModal } from './components/ResourceEditorModal';
import { ExamEditorModal } from './components/admin/ExamEditorModal';
import { PromoPosterModal } from './components/PromoPosterModal';

const ACTIVE_STUDENT_SNAPSHOT_KEY = 'tamyoz_edu_student_snapshot_v2';

function loadStudentSnapshot(): Student | null {
  try {
    const raw = localStorage.getItem(ACTIVE_STUDENT_SNAPSHOT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Student;
    if (parsed?.id && parsed?.name && parsed?.parentPhone) return parsed;
    return null;
  } catch {
    return null;
  }
}

function saveStudentSnapshot(student: Student | null): void {
  try {
    if (student) {
      localStorage.setItem(ACTIVE_STUDENT_SNAPSHOT_KEY, JSON.stringify(student));
    } else {
      localStorage.removeItem(ACTIVE_STUDENT_SNAPSHOT_KEY);
    }
  } catch {
    // Ignore storage quota errors
  }
}

export default function App() {
  const [data, setData] = useState<PlatformData>(() => loadPlatformData());
  const [activeView, setActiveView] = useState<AppView>('welcome');
  const [activeStudentId, setActiveStudentId] = useState<string | null>(() => loadActiveStudentId());
  const [activeStudentObj, setActiveStudentObj] = useState<Student | null>(() => loadStudentSnapshot());
  const [studentAttempts, setStudentAttempts] = useState<ExamAttempt[]>([]);
  const [selectedGradeId, setSelectedGradeId] = useState<string | null>(null);
  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(null);
  const [activeExam, setActiveExam] = useState<Exam | null>(null);
  const [adminUnlocked, setAdminUnlocked] = useState(false);
  const [showPublicPoster, setShowPublicPoster] = useState(false);
  const [isCheckingApproval, setIsCheckingApproval] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Per-grade / per-subject quick add modals (files, summaries, short quizzes)
  const [resourceModal, setResourceModal] = useState<{
    gradeId: string;
    subjectId: string;
    category: ResourceCategory;
  } | null>(null);
  const [quickQuizModal, setQuickQuizModal] = useState<{
    gradeId: string;
    subjectId: string;
    autoPdf: boolean;
  } | null>(null);

  const notify = useCallback((text: string, type: 'success' | 'error' | 'info' = 'info') => {
    const id = generateId('toast');
    setToasts((prev) => [...prev, { id, text, type }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const persistActiveStudent = useCallback((student: Student | null) => {
    setActiveStudentObj(student);
    setActiveStudentId(student?.id ?? null);
    saveActiveStudentId(student?.id ?? null);
    saveStudentSnapshot(student);
  }, []);

  const applyServerSnapshot = useCallback(
    (payload: {
      version: number;
      settings: PlatformData['settings'];
      grades: PlatformData['grades'];
      subjects: PlatformData['subjects'];
      exams: PlatformData['exams'];
      resources?: SubjectResource[];
      students?: Student[];
      attempts?: ExamAttempt[];
    }) => {
      setData((prev) => {
        const next: PlatformData = {
          version: payload.version ?? prev.version,
          settings: payload.settings,
          grades: payload.grades,
          subjects: payload.subjects,
          exams: payload.exams,
          resources: Array.isArray(payload.resources) ? payload.resources : prev.resources ?? [],
          students: Array.isArray(payload.students) ? payload.students : prev.students,
          attempts: Array.isArray(payload.attempts) ? payload.attempts : prev.attempts,
        };
        savePlatformData(next);
        return next;
      });
    },
    []
  );

  // Sync public platform state from shared Express DB on startup
  const refreshPublicPlatform = useCallback(async () => {
    try {
      const pub = await fetchPublicPlatform();
      applyServerSnapshot(pub);
    } catch {
      // Keep local cache if server is temporarily unreachable
    }
  }, [applyServerSnapshot]);

  // Refresh full admin overview when unlocked
  const refreshAdminData = useCallback(async () => {
    if (!getAdminToken()) return;
    try {
      const overview = await fetchAdminOverview();
      applyServerSnapshot(overview);
    } catch (err) {
      if ((err as { status?: number })?.status === 401) {
        setAdminUnlocked(false);
      }
    }
  }, [applyServerSnapshot]);

  useEffect(() => {
    void refreshPublicPlatform();
  }, [refreshPublicPlatform]);

  // Live poll admin dashboard so newly registered students on ANY phone pop in automatically
  useEffect(() => {
    if (!adminUnlocked || activeView !== 'admin') return;
    void refreshAdminData();
    const timer = window.setInterval(() => {
      void refreshAdminData();
    }, 6000);
    return () => window.clearInterval(timer);
  }, [adminUnlocked, activeView, refreshAdminData]);

  // Always prefer server-verified activeStudentObj, falling back to data.students match
  const activeStudent: Student | null =
    activeStudentObj ??
    (activeStudentId ? data.students.find((s) => s.id === activeStudentId) ?? null : null);

  const isStudentAuthorized =
    !data.settings.requireAdminApproval ||
    (activeStudent !== null && activeStudent.status === 'approved');

  const isProtectedStudentView =
    activeView === 'grades' ||
    activeView === 'subjects' ||
    activeView === 'exams' ||
    activeView === 'runner';

  // Verify student status from server DB (works across ALL devices!)
  const verifyStudentFromServer = useCallback(
    async (student: Student, options?: { silent?: boolean; autoEnter?: boolean }) => {
      const silent = options?.silent ?? false;
      const autoEnter = options?.autoEnter ?? true;
      if (!silent) setIsCheckingApproval(true);
      try {
        const res = await checkStudentStatusOnServer({
          id: student.id,
          name: student.name,
          parentPhone: student.parentPhone,
        });

        if (res.found && res.student) {
          const prevStatus = student.status;
          persistActiveStudent(res.student);
          if (Array.isArray(res.attempts)) {
            setStudentAttempts(res.attempts);
          }

          if (res.student.status === 'approved') {
            if (autoEnter && (prevStatus === 'pending' || !silent)) {
              setSelectedGradeId(res.student.gradeId || data.grades[0]?.id || null);
              setActiveView('subjects');
              notify(`مبروك يا ${res.student.name}! تمت الموافقة على دخولك إلى المنصة.`, 'success');
            }
          } else if (res.student.status === 'blocked') {
            if (!silent) {
              notify('تم إيقاف هذا الحساب. يرجى التواصل مع الأستاذ.', 'error');
            }
          } else if (!silent) {
            notify('طلبك لا يزال بانتظار موافقة الأدمن — ستدخل صفك تلقائياً فور الموافقة.', 'info');
          }
        } else if (!silent) {
          notify('لم يتم العثور على سجل لهذا الطالب على الخادم. أعد تسجيل البيانات.', 'error');
        }
      } catch {
        if (!silent) {
          notify('تعذر التحقق حالياً. تأكد من الاتصال بالإنترنت وحاول مجدداً.', 'error');
        }
      } finally {
        if (!silent) setIsCheckingApproval(false);
      }
    },
    [data.grades, notify, persistActiveStudent]
  );

  // Sync saved student snapshot on initial boot (so reopening on phone immediately reflects approval!)
  const initialVerifyRef = useRef(false);
  useEffect(() => {
    if (initialVerifyRef.current) return;
    initialVerifyRef.current = true;
    const saved = loadStudentSnapshot();
    if (saved) {
      void verifyStudentFromServer(saved, { silent: true, autoEnter: false });
    }
  }, [verifyStudentFromServer]);

  // Live cross-device polling every 4s while waiting for admin approval
  useEffect(() => {
    if (!activeStudent || activeStudent.status !== 'pending' || !data.settings.requireAdminApproval) {
      return;
    }
    const timer = window.setInterval(() => {
      void verifyStudentFromServer(activeStudent, { silent: true, autoEnter: isProtectedStudentView });
    }, 4000);
    return () => window.clearInterval(timer);
  }, [activeStudent, data.settings.requireAdminApproval, isProtectedStudentView, verifyStudentFromServer]);

  const prevStatusRef = useRef<Student['status'] | null>(null);
  useEffect(() => {
    const prevStatus = prevStatusRef.current;
    const nextStatus = activeStudent?.status ?? null;
    prevStatusRef.current = nextStatus;

    if (
      activeStudent &&
      nextStatus === 'approved' &&
      prevStatus === 'pending' &&
      isProtectedStudentView
    ) {
      setSelectedGradeId(activeStudent.gradeId || data.grades[0]?.id || null);
      setActiveView('subjects');
      return;
    }

    if (
      activeStudent?.status === 'approved' &&
      (activeView === 'grades' || activeView === 'subjects' || activeView === 'exams') &&
      !selectedGradeId
    ) {
      setSelectedGradeId(activeStudent.gradeId || data.grades[0]?.id || null);
      if (activeView === 'grades') {
        setActiveView('subjects');
      }
    }
  }, [activeStudent, activeView, selectedGradeId, data.grades, isProtectedStudentView]);

  // Client-side helper used by AdminDashboard to keep local UI state immediately in sync
  const updateData = useCallback((updater: (prev: PlatformData) => PlatformData) => {
    setData((prev) => {
      const next = updater(prev);
      savePlatformData(next);
      return next;
    });
  }, []);

  const handleRegisterStudent = async (payload: {
    name: string;
    parentPhone: string;
    gradeId?: string;
  }) => {
    try {
      const res = await registerStudentOnServer(payload);
      const stu = res.student;
      persistActiveStudent(stu);
      setSelectedGradeId(stu.gradeId || payload.gradeId || null);
      setStudentAttempts(Array.isArray(res.attempts) ? res.attempts : []);

      // Keep admin list updated if already unlocked on same device
      if (adminUnlocked) {
        void refreshAdminData();
      }

      if (data.settings.requireAdminApproval && stu.status !== 'approved') {
        setActiveView('grades');
        notify(
          stu.status === 'blocked'
            ? 'هذا الحساب موقوف. يرجى التواصل مع الأستاذ.'
            : res.isExisting
              ? 'طلبك مسجل بالفعل وبانتظار موافقة الأدمن — ستدخل تلقائياً فور التفعيل.'
              : 'تم إرسال طلبك بنجاح! ستدخل صفك تلقائياً فور موافقة الأدمن.',
          'info'
        );
        return;
      }

      setActiveView(stu.gradeId && payload.gradeId ? 'subjects' : 'grades');
      notify(
        res.isExisting
          ? `أهلاً بعودتك يا ${stu.name}! اختر صفك وابدأ.`
          : `أهلاً بك يا ${stu.name}! اختر صفك الدراسي للدخول للاختبارات.`,
        'success'
      );
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'تعذر تسجيل البيانات على الخادم. حاول مرة أخرى.',
        'error'
      );
    }
  };

  const handleCheckApprovalStatus = () => {
    if (!activeStudent) return;
    void verifyStudentFromServer(activeStudent, { silent: false, autoEnter: true });
  };

  const handleSaveAttempt = async (attempt: ExamAttempt) => {
    setStudentAttempts((prev) => [attempt, ...prev]);
    updateData((prev) => ({
      ...prev,
      attempts: [attempt, ...prev.attempts],
    }));
    try {
      await saveAttemptOnServer(attempt);
      notify(`تم حفظ نتيجتك (${attempt.percentage}%) في سجل المنصة.`, 'success');
    } catch {
      notify(`تم عرض نتيجتك (${attempt.percentage}%) محلياً، وتعذرت المزامنة مع الخادم.`, 'info');
    }
  };

  const handleResetDefaults = async () => {
    try {
      const overview = await resetPlatformOnServer();
      applyServerSnapshot(overview);
      persistActiveStudent(null);
      setStudentAttempts([]);
      setSelectedGradeId(null);
      setSelectedSubjectId(null);
      setActiveExam(null);
      setActiveView('welcome');
    } catch {
      savePlatformData(INITIAL_PLATFORM_DATA);
      setData(INITIAL_PLATFORM_DATA);
      persistActiveStudent(null);
      setActiveView('welcome');
    }
  };

  const handleDeleteResourceFromPortal = async (resourceId: string) => {
    try {
      await deleteResourceOnServer(resourceId);
      updateData((prev) => ({
        ...prev,
        resources: (prev.resources ?? []).filter((r) => r.id !== resourceId),
      }));
      notify('تم حذف المحتوى بنجاح.', 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذر حذف المحتوى.', 'error');
    }
  };

  const combinedAttempts = adminUnlocked ? data.attempts : studentAttempts;

  const teacherWaUrl = buildWhatsAppUrl(
    data.settings.phoneNumber,
    data.settings.whatsappMessage,
    data.settings.defaultCountryCode
  );

  return (
    <div className="min-h-screen flex flex-col platform-bg text-slate-900">
      <Header
        settings={data.settings}
        activeView={activeView}
        activeStudent={activeStudent}
        onNavigate={(view) => {
          if (
            (view === 'grades' || view === 'subjects' || view === 'exams') &&
            !activeStudent &&
            !adminUnlocked
          ) {
            setActiveView('welcome');
            notify(
              data.settings.requireAdminApproval
                ? 'يرجى تسجيل بياناتك أولاً وطلب موافقة الأدمن للدخول.'
                : 'اكتب اسمك ورقم الجوال أولاً للدخول مباشرة واختيار صفك.',
              'info'
            );
            return;
          }
          if (view === 'subjects' && !selectedGradeId) {
            setSelectedGradeId(activeStudent?.gradeId || data.grades[0]?.id || null);
          }
          setActiveView(view);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onOpenAdmin={() => {
          setActiveView('admin');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onOpenPoster={() => setShowPublicPoster(true)}
      />

      <main className="flex-1">
        {activeView === 'welcome' && (
          <WelcomeScreen
            settings={data.settings}
            grades={data.grades}
            subjects={data.subjects}
            activeExamsCount={data.exams.filter((e) => e.isActive).length}
            activeStudent={activeStudent}
            onRegisterStudent={handleRegisterStudent}
            onOpenPoster={() => setShowPublicPoster(true)}
            onNotify={notify}
            onContinueStudent={() => {
              if (
                data.settings.requireAdminApproval &&
                (!activeStudent || activeStudent.status !== 'approved')
              ) {
                setActiveView('grades');
                window.scrollTo({ top: 0, behavior: 'smooth' });
                return;
              }
              if (activeStudent?.gradeId) {
                setSelectedGradeId(activeStudent.gradeId);
                setActiveView('subjects');
              } else {
                setActiveView('grades');
              }
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onBrowseGrades={() => {
              if (!activeStudent && !adminUnlocked) {
                notify('اكتب اسمك ورقم الجوال أولاً للدخول مباشرة واختيار صفك.', 'info');
                return;
              }
              if (data.settings.requireAdminApproval && !isStudentAuthorized) {
                notify('يرجى تسجيل بياناتك وانتظار موافقة الأدمن قبل الدخول.', 'info');
                return;
              }
              setActiveView('grades');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}

        {/* Strict Admin Approval Gate for Students */}
        {isProtectedStudentView && data.settings.requireAdminApproval && !isStudentAuthorized && (
          activeStudent ? (
            <PendingApprovalScreen
              student={activeStudent}
              grade={data.grades.find((g) => g.id === activeStudent.gradeId)}
              settings={data.settings}
              isChecking={isCheckingApproval}
              onCheckStatus={handleCheckApprovalStatus}
              onSwitchStudent={() => {
                persistActiveStudent(null);
                setStudentAttempts([]);
                setActiveView('welcome');
              }}
            />
          ) : (
            <WelcomeScreen
              settings={data.settings}
              grades={data.grades}
              subjects={data.subjects}
              activeExamsCount={data.exams.filter((e) => e.isActive).length}
              activeStudent={null}
              onRegisterStudent={handleRegisterStudent}
              onContinueStudent={() => setActiveView('welcome')}
              onBrowseGrades={() => notify('يجب تسجيل الدخول وموافقة الأدمن أولاً.', 'info')}
            />
          )
        )}

        {(activeView === 'grades' || activeView === 'subjects' || activeView === 'exams') &&
          isStudentAuthorized && (
            <StudentPortal
              mode={activeView}
              settings={data.settings}
              grades={data.grades}
              subjects={data.subjects}
              exams={data.exams}
              resources={data.resources ?? []}
              attempts={combinedAttempts}
              activeStudent={activeStudent}
              selectedGradeId={selectedGradeId}
              selectedSubjectId={selectedSubjectId}
              isAdminUnlocked={adminUnlocked}
              onSelectGrade={(gradeId) => {
                setSelectedGradeId(gradeId);
                setActiveView('subjects');
                window.scrollTo({ top: 0, behavior: 'smooth' });
                if (activeStudent) {
                  const updated: Student = {
                    ...activeStudent,
                    gradeId,
                    lastSeenAt: new Date().toISOString(),
                  };
                  persistActiveStudent(updated);
                  updateStudentGradeOnServer({
                    name: activeStudent.name,
                    parentPhone: activeStudent.parentPhone,
                    gradeId,
                  })
                    .then((res) => {
                      if (res.student) persistActiveStudent(res.student);
                      if (adminUnlocked) void refreshAdminData();
                    })
                    .catch(() => {});
                }
              }}
              onSelectSubject={(subjectId) => {
                setSelectedSubjectId(subjectId);
                setActiveView('exams');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onStartExam={(exam) => {
                setActiveExam(exam);
                setActiveView('runner');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onBackToGrades={() => setActiveView('grades')}
              onBackToSubjects={() => setActiveView('subjects')}
              onSwitchStudent={() => {
                persistActiveStudent(null);
                setStudentAttempts([]);
                setActiveView('welcome');
              }}
              onOpenAddResource={(gradeId, subjectId, category = 'file') =>
                setResourceModal({ gradeId, subjectId, category })
              }
              onDeleteResource={handleDeleteResourceFromPortal}
            />
          )}

        {activeView === 'runner' && activeExam && isStudentAuthorized && (
          <ExamRunner
            exam={data.exams.find((e) => e.id === activeExam.id) ?? activeExam}
            grade={data.grades.find((g) => g.id === activeExam.gradeId)}
            subject={data.subjects.find((s) => s.id === activeExam.subjectId)}
            student={activeStudent}
            settings={data.settings}
            onSaveAttempt={handleSaveAttempt}
            onExamConverted={(examId, questions) => {
              updateData((prev) => ({
                ...prev,
                exams: prev.exams.map((ex) =>
                  ex.id === examId ? { ...ex, questions } : ex
                ),
              }));
              setActiveExam((prev) =>
                prev && prev.id === examId ? { ...prev, questions } : prev
              );
              void saveConvertedExamOnServer(examId, questions).catch(() => {});
              notify(`تم تحويل ورقة الاختبار (${questions.length} سؤال) إلى نموذج تفاعلي بنجاح!`, 'success');
            }}
            onExit={() => {
              setActiveExam(null);
              setActiveView('exams');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}

        {activeView === 'admin' && (
          <AdminDashboard
            data={data}
            isUnlocked={adminUnlocked}
            onUnlock={() => {
              setAdminUnlocked(true);
              void refreshAdminData();
            }}
            onLock={() => setAdminUnlocked(false)}
            onRefreshFromServer={refreshAdminData}
            onUpdateData={updateData}
            onResetDefaults={handleResetDefaults}
            onBackToPortal={() => {
              if (activeStudent?.status === 'approved') {
                setSelectedGradeId(activeStudent.gradeId || data.grades[0]?.id || null);
                setActiveView('subjects');
              } else {
                setActiveView(activeStudent ? 'grades' : 'welcome');
              }
            }}
            onNotify={notify}
          />
        )}
      </main>

      {/* Executive royal-navy footer with teacher contact */}
      <footer className="mt-14 border-t border-amber-300/20 bg-gradient-to-l from-slate-950 via-[#0d1f47] to-[#123163] text-white/90">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-7 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm">
          <div className="flex items-center gap-3.5">
            <img
              src={data.settings.avatarUrl || ASSET_IMAGES.teacher}
              alt={data.settings.teacherName}
              referrerPolicy="no-referrer"
              className="w-11 h-11 rounded-full object-cover object-top ring-2 ring-amber-300/85 shrink-0"
            />
            <div>
              <strong className="text-white font-black">{data.settings.platformName}</strong> — إشراف{' '}
              <span className="text-amber-300 font-bold">{data.settings.teacherName}</span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <span dir="ltr" className="inline-flex items-center gap-1.5 font-extrabold text-amber-200 tabular-nums">
              <Phone className="w-4 h-4 text-amber-300" />
              {formatPhoneDisplay(data.settings.phoneNumber)}
            </span>
            <a
              href={teacherWaUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-3d inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-l from-emerald-500 to-green-600 px-3.5 py-1.5 font-bold text-white"
            >
              <MessageCircle className="w-4 h-4" />
              تواصل مباشر على واتساب
            </a>
          </div>
        </div>
      </footer>

      {/* Per-Grade / Per-Subject Resource Add Modal */}
      {resourceModal && (
        <ResourceEditorModal
          grades={data.grades}
          subjects={data.subjects}
          defaultGradeId={resourceModal.gradeId}
          defaultSubjectId={resourceModal.subjectId}
          defaultCategory={resourceModal.category}
          isAdminUnlocked={adminUnlocked}
          onAdminUnlocked={() => {
            setAdminUnlocked(true);
            void refreshAdminData();
          }}
          onResourceCreated={(resource) => {
            updateData((prev) => ({
              ...prev,
              resources: [resource, ...(prev.resources ?? [])],
            }));
          }}
          onLaunchShortQuiz={(gId, sId, autoPdf) => {
            setResourceModal(null);
            setQuickQuizModal({ gradeId: gId, subjectId: sId, autoPdf });
          }}
          onClose={() => setResourceModal(null)}
          onNotify={notify}
        />
      )}

      {/* Quick Short Quiz Exam Editor launched directly from a grade/subject */}
      {quickQuizModal && (
        <ExamEditorModal
          initialExam={null}
          grades={data.grades}
          subjects={data.subjects}
          defaultGradeId={quickQuizModal.gradeId}
          defaultSubjectId={quickQuizModal.subjectId}
          defaultIsShortQuiz={true}
          autoOpenPdfConverter={quickQuizModal.autoPdf}
          onSave={async (savedExam) => {
            try {
              const { exam } = await upsertExamOnServer(savedExam);
              updateData((prev) => ({
                ...prev,
                exams: [exam, ...prev.exams.filter((e) => e.id !== exam.id)],
              }));
              setQuickQuizModal(null);
              notify('تم حفظ الاختبار القصير وإتاحته فوراً لطلاب هذا الصف!', 'success');
            } catch (err) {
              notify(err instanceof Error ? err.message : 'تعذر حفظ الاختبار القصير.', 'error');
            }
          }}
          onClose={() => setQuickQuizModal(null)}
          onNotify={notify}
        />
      )}

      {showPublicPoster && (
        <PromoPosterModal
          settings={data.settings}
          subjects={data.subjects}
          onClose={() => setShowPublicPoster(false)}
          onNotify={notify}
        />
      )}

      {activeView !== 'runner' && <FloatingWhatsApp settings={data.settings} />}
      <ToastContainer toasts={toasts} onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))} />
    </div>
  );
}
