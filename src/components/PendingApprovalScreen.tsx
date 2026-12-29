import React from 'react';
import { Clock, MessageCircle, RefreshCw, ShieldAlert, LogOut } from 'lucide-react';
import { Grade, Student, TeacherSettings } from '../types/platform';
import { buildApprovalRequestMessage, buildWhatsAppUrl, formatPhoneDisplay } from '../utils/whatsapp';
import { ASSET_IMAGES } from '../data/seedData';

interface PendingApprovalScreenProps {
  student: Student;
  grade?: Grade;
  settings: TeacherSettings;
  isChecking?: boolean;
  onCheckStatus: () => void;
  onSwitchStudent: () => void;
}

export const PendingApprovalScreen: React.FC<PendingApprovalScreenProps> = ({
  student,
  grade,
  settings,
  isChecking = false,
  onCheckStatus,
  onSwitchStudent,
}) => {
  const isBlocked = student.status === 'blocked';
  const requestMsg = buildApprovalRequestMessage({
    student,
    gradeName: grade?.name ?? 'غير محدد',
    settings,
  });
  const teacherWa = buildWhatsAppUrl(
    settings.phoneNumber,
    requestMsg,
    settings.defaultCountryCode
  );

  return (
    <div className="max-w-xl mx-auto px-4 py-12 sm:py-16">
      <div className="rounded-[28px] bg-white border border-amber-300/50 overflow-hidden shadow-[0_28px_68px_-22px_rgba(7,17,38,0.45)] text-center">
        <div
          className={`relative overflow-hidden px-7 pt-8 pb-7 text-white ${
            isBlocked
              ? 'bg-gradient-to-l from-rose-950 via-rose-800 to-red-900'
              : 'royal-banner-bg'
          }`}
        >
          {!isBlocked && (
            <img
              src={ASSET_IMAGES.portalBanner}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-40"
            />
          )}
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[2px] gold-hairline" />
          <div className="relative z-10 flex flex-col items-center">
            <div className="w-20 h-20 rounded-2xl bg-amber-400/15 backdrop-blur-md border border-amber-300/45 flex items-center justify-center text-amber-300 shadow-xl mb-4">
              {isBlocked ? <ShieldAlert className="w-10 h-10 text-rose-200" /> : <Clock className="w-10 h-10" />}
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-white">
              {isBlocked ? 'تم إيقاف هذا الحساب' : 'طلبك بانتظار موافقة الأدمن'}
            </h1>
            <p className="text-xs sm:text-sm text-amber-200/90 font-semibold mt-1.5">
              {settings.platformName} · إشراف {settings.teacherName}
            </p>
          </div>
        </div>

        <div className="p-7 sm:p-9">
        <p className="text-sm sm:text-base text-slate-700 leading-relaxed font-medium">
          {isBlocked
            ? `عذراً يا ${student.name}، لم يتم السماح لهذا الحساب بالدخول إلى المنصة. يرجى التواصل مع ${settings.teacherName} عبر واتساب.`
            : `أهلاً بك يا ${student.name} في ${settings.platformName}. لا يمكن الدخول إلى الصفوف والاختبارات إلا بعد مراجعة وموافقة ${settings.teacherName}.`}
        </p>

        <div className="mt-6 rounded-2xl bg-slate-50 border border-slate-200 p-4 text-right space-y-1.5 text-sm">
          <div>
            <span className="text-slate-500 font-semibold">اسم الطالب:</span>{' '}
            <strong className="text-slate-900">{student.name}</strong>
          </div>
          <div>
            <span className="text-slate-500 font-semibold">الصف الدراسي:</span>{' '}
            <strong className="text-slate-900">{grade?.name ?? '—'}</strong>
          </div>
          <div>
            <span className="text-slate-500 font-semibold">رقم ولي الأمر:</span>{' '}
            <strong dir="ltr" className="text-slate-900 tabular-nums inline-block">
              {formatPhoneDisplay(student.parentPhone)}
            </strong>
          </div>
          <div>
            <span className="text-slate-500 font-semibold">حالة الحساب:</span>{' '}
            <strong className={isBlocked ? 'text-rose-700' : 'text-amber-700'}>
              {isBlocked ? 'مرفوض / موقوف' : 'بانتظار موافقة الأدمن'}
            </strong>
          </div>
          {!isBlocked && (
            <div className="pt-2.5 mt-2 border-t border-slate-200 text-xs text-slate-600 leading-relaxed flex items-start gap-2">
              <RefreshCw className={`w-3.5 h-3.5 text-indigo-600 shrink-0 mt-0.5 ${isChecking ? 'animate-spin' : ''}`} />
              <span>
                يتم التحقق من موافقة الأدمن تلقائياً من جميع الأجهزة كل بضع ثوانٍ — ستدخل صفك مباشرة فور الضغط على «موافقة»، ويمكنك الدخول لاحقاً بنفس <strong>الاسم الكامل ورقم الجوال</strong> من أي جهاز.
              </span>
            </div>
          )}
        </div>

        <div className="mt-7 flex flex-col sm:flex-row items-center justify-center gap-3">
          <a
            href={teacherWa}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-3d w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-l from-emerald-500 to-green-600 px-6 py-3 text-sm font-extrabold text-white"
          >
            <MessageCircle className="w-4 h-4" />
            <span>{isBlocked ? 'التواصل مع الأستاذ' : 'إرسال طلب التفعيل عبر واتساب'}</span>
          </a>

          {!isBlocked && (
            <button
              type="button"
              disabled={isChecking}
              onClick={onCheckStatus}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 px-5 py-3 text-sm font-bold text-indigo-700 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-4 h-4 ${isChecking ? 'animate-spin' : ''}`} />
              <span>{isChecking ? 'جاري التحقق...' : 'تحقق من الموافقة'}</span>
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={onSwitchStudent}
          className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>تسجيل الدخول بحساب طالب آخر</span>
        </button>
        </div>
      </div>
    </div>
  );
};
