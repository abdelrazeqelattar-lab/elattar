import React, { useState } from 'react';
import {
  ArrowLeft,
  MessageCircle,
  Phone,
  UserRound,
  GraduationCap,
  CheckCircle2,
  BookOpen,
  Award,
  FileCheck2,
  Layers3,
  QrCode,
} from 'lucide-react';
import { Grade, Student, Subject, TeacherSettings } from '../types/platform';
import { buildWhatsAppUrl, formatPhoneDisplay } from '../utils/whatsapp';
import { ASSET_IMAGES } from '../data/seedData';
import { Icon3D } from './Icon3D';
import { PromoPosterPreview } from './PromoPosterModal';

interface WelcomeScreenProps {
  settings: TeacherSettings;
  grades: Grade[];
  subjects: Subject[];
  activeExamsCount: number;
  activeStudent: Student | null;
  onRegisterStudent: (payload: { name: string; parentPhone: string; gradeId?: string }) => void;
  onContinueStudent: () => void;
  onBrowseGrades: () => void;
  onOpenPoster?: () => void;
  onNotify?: (msg: string, type: 'success' | 'error' | 'info') => void;
}

export const WelcomeScreen: React.FC<WelcomeScreenProps> = ({
  settings,
  grades,
  subjects,
  activeExamsCount,
  activeStudent,
  onRegisterStudent,
  onContinueStudent,
  onBrowseGrades,
  onOpenPoster,
  onNotify,
}) => {
  const [name, setName] = useState(activeStudent?.name ?? '');
  const [parentPhone, setParentPhone] = useState(activeStudent?.parentPhone ?? '');
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [backdropFailed, setBackdropFailed] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const teacherWaUrl = buildWhatsAppUrl(
    settings.phoneNumber,
    settings.whatsappMessage,
    settings.defaultCountryCode
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanPhone = parentPhone.trim();
    if (cleanName.length < 3) {
      setErrorMsg('يرجى إدخال اسم الطالب الثلاثي بشكل صحيح.');
      return;
    }
    if (cleanPhone.replace(/\D/g, '').length < 8) {
      setErrorMsg('يرجى إدخال رقم الجوال أو واتساب ولي الأمر بشكل صحيح.');
      return;
    }
    setErrorMsg('');
    onRegisterStudent({ name: cleanName, parentPhone: cleanPhone });
  };

  return (
    <div className="bg-slate-950">
      {/* FULL-BLEED EXECUTIVE HERO SECTION */}
      <section className="relative overflow-hidden border-b border-amber-200/20">
        {/* Architectural navy & warm sunset backdrop image */}
        {!backdropFailed && (
          <img
            src={ASSET_IMAGES.heroBackdrop}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            onError={() => setBackdropFailed(true)}
            className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover object-center opacity-55"
          />
        )}
        {/* Refined multi-stop scrim matching royal navy & warm beige-gold suit tones */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-l from-slate-950/92 via-[#0c1d42]/84 to-[#1e1b18]/78"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950 via-transparent to-slate-950/40"
        />

        {/* Main hero grid: full-height teacher portrait + crisp headline & registration */}
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-10 sm:pt-8 sm:pb-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-8 items-stretch">
            {/* RIGHT (RTL Primary Focal Anchor): FULL-HEIGHT TEACHER PORTRAIT IN BEIGE SUIT */}
            <div className="lg:col-span-5 flex">
              <div className="relative w-full min-h-[500px] sm:min-h-[620px] lg:min-h-[760px] lg:h-full rounded-[32px] overflow-hidden border border-amber-200/45 bg-gradient-to-b from-amber-100/15 via-slate-900/60 to-slate-950 shadow-[0_32px_72px_-20px_rgba(0,0,0,0.75)]">
                {/* Warm gold top accent line */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-l from-amber-200 via-amber-400 to-amber-200 z-20"
                />

                {!avatarFailed ? (
                  <img
                    src={settings.avatarUrl || ASSET_IMAGES.teacher}
                    alt={settings.teacherName}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarFailed(true)}
                    className="absolute inset-0 w-full h-full object-cover object-top"
                  />
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-slate-800 to-indigo-950 text-amber-200">
                    <UserRound className="w-24 h-24" />
                  </div>
                )}

                {/* Measured bottom contrast scrim for crisp legible teacher name & contact */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-[46%] bg-gradient-to-t from-slate-950 via-slate-950/80 to-transparent z-10"
                />

                {/* Bottom Teacher Identity & Direct WhatsApp Overlay */}
                <div className="absolute inset-x-0 bottom-0 z-20 p-6 sm:p-7 text-right">
                  <div className="text-xs sm:text-sm font-bold text-amber-300 tracking-wide">
                    إشراف المعلم
                  </div>
                  <h2 className="mt-1 text-2xl sm:text-3xl lg:text-4xl font-black text-white leading-tight drop-shadow-md">
                    {settings.teacherName}
                  </h2>
                  <p className="mt-1.5 text-sm text-slate-200/95 leading-relaxed">
                    {settings.teacherTitle}
                  </p>

                  <div className="mt-4 pt-4 border-t border-white/15 flex flex-wrap items-center gap-3">
                    <a
                      href={teacherWaUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-3d inline-flex items-center gap-2 rounded-xl bg-gradient-to-l from-emerald-500 to-emerald-600 px-5 py-2.5 text-sm font-black text-white whitespace-nowrap shrink-0"
                    >
                      <MessageCircle className="w-4 h-4 shrink-0" />
                      <span>تواصل مباشر عبر واتساب</span>
                    </a>
                    {onOpenPoster && (
                      <button
                        type="button"
                        onClick={onOpenPoster}
                        className="btn-3d inline-flex items-center gap-2 rounded-xl bg-gradient-to-l from-amber-300 to-orange-400 px-4 py-2.5 text-sm font-black text-slate-950 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <QrCode className="w-4 h-4 shrink-0" />
                        <span>بوستر الباركود</span>
                      </button>
                    )}
                    <span
                      dir="ltr"
                      className="inline-flex items-center gap-1.5 text-sm font-extrabold text-amber-200 tabular-nums whitespace-nowrap"
                    >
                      <Phone className="w-4 h-4 text-amber-300 shrink-0" />
                      {formatPhoneDisplay(settings.phoneNumber)}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* LEFT: Editorial Headline + Subject Showcase + Student Registration Card */}
            <div className="lg:col-span-7 flex flex-col justify-between gap-6">
              {/* Top Hero Copy */}
              <div className="space-y-4">
                <div className="text-xs sm:text-sm font-bold text-amber-300 flex flex-wrap items-center gap-2">
                  <span>بوابة الاختبارات التفاعلية المعتمدة</span>
                  <span aria-hidden="true">·</span>
                  <span>نتائج وشهادات تقدير فورية</span>
                </div>

                <h1 className="text-balance text-4xl sm:text-5xl xl:text-6xl font-black leading-[1.12] text-white drop-shadow-sm">
                  <span className="bg-gradient-to-l from-white via-amber-100 to-amber-300 bg-clip-text text-transparent">
                    {settings.platformName}
                  </span>
                </h1>

                <p className="text-base sm:text-lg text-slate-200/95 leading-relaxed max-w-2xl">
                  {settings.platformSubtitle}
                </p>

                {/* Elevated Subject Graphic Row */}
                <div className="pt-2 grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  {subjects.slice(0, 3).map((sub) => (
                    <div
                      key={sub.id}
                      className="card-3d-hover flex items-center gap-3 rounded-2xl bg-white/10 backdrop-blur-md border border-white/15 px-3.5 py-3 shadow-lg"
                    >
                      <Icon3D
                        gradient={sub.gradient}
                        imageUrl={sub.imageUrl}
                        alt={sub.name}
                        iconKey={sub.iconKey}
                        size="md"
                      />
                      <div className="min-w-0">
                        <div className="text-base font-black text-white truncate">{sub.name}</div>
                        <div className="text-xs font-medium text-amber-200/90">اختبارات وملخصات</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Clean Executive Student Registration Card */}
              <div className="rounded-[28px] bg-white shadow-[0_28px_64px_-20px_rgba(0,0,0,0.6)] border border-amber-200/50 overflow-hidden">
                <div className="bg-gradient-to-l from-[#0f2552] via-[#17356e] to-[#0f2552] px-6 py-4.5 text-white flex items-center justify-between gap-4 border-b border-amber-300/25">
                  <div className="flex items-center gap-3.5">
                    <Icon3D
                      gradient="amber"
                      imageUrl={ASSET_IMAGES.stage}
                      alt="دخول الطالب"
                      size="md"
                    />
                    <div>
                      <h2 className="text-xl sm:text-2xl font-black text-white">تسجيل دخول الطالب</h2>
                      <p className="text-xs sm:text-sm text-amber-100/90 mt-0.5">
                        اكتب اسمك ورقم الجوال للدخول مباشرة واختيار صفك
                      </p>
                    </div>
                  </div>
                </div>

                <div className="p-5 sm:p-7">
                  {activeStudent && (
                    <div className="mb-5 rounded-2xl bg-emerald-50 border border-emerald-200 p-4 flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div
                          className={`flex items-center gap-1.5 text-xs font-bold ${
                            activeStudent.status === 'approved' || !settings.requireAdminApproval
                              ? 'text-emerald-700'
                              : activeStudent.status === 'blocked'
                                ? 'text-rose-700'
                                : 'text-amber-700'
                          }`}
                        >
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          <span>
                            {activeStudent.status === 'approved' || !settings.requireAdminApproval
                              ? 'حسابك مسجل ومفعّل'
                              : activeStudent.status === 'blocked'
                                ? 'حساب موقوف'
                                : 'بانتظار موافقة الأستاذ'}
                          </span>
                        </div>
                        <div className="text-sm font-extrabold text-slate-900 truncate mt-0.5">
                          {activeStudent.name}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={onContinueStudent}
                        className="btn-3d rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {activeStudent.status === 'approved' || !settings.requireAdminApproval
                          ? 'دخول مباشر للاختبارات'
                          : 'عرض حالة الطلب'}
                      </button>
                    </div>
                  )}

                  <form onSubmit={handleSubmit} className="space-y-4">
                    <div>
                      <label htmlFor="student-name" className="block text-sm font-bold text-slate-800 mb-1.5">
                        الاسم الكامل للطالب
                      </label>
                      <input
                        id="student-name"
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="مثال: عبد الله أحمد العتيبي"
                        required
                        className="w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 text-base text-slate-900 placeholder:text-slate-400 focus:border-[#17356e] focus:bg-white focus:outline-none focus:ring-4 focus:ring-amber-200/60 transition"
                      />
                    </div>

                    <div>
                      <label htmlFor="parent-phone" className="block text-sm font-bold text-slate-800 mb-1.5">
                        رقم الجوال / واتساب ولي الأمر
                      </label>
                      <input
                        id="parent-phone"
                        type="tel"
                        dir="ltr"
                        value={parentPhone}
                        onChange={(e) => setParentPhone(e.target.value)}
                        placeholder="05XXXXXXXX"
                        required
                        className="w-full text-right rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 text-base text-slate-900 placeholder:text-slate-400 tabular-nums focus:border-[#17356e] focus:bg-white focus:outline-none focus:ring-4 focus:ring-amber-200/60 transition"
                      />
                    </div>

                    {errorMsg && (
                      <div
                        role="alert"
                        className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-sm font-medium text-rose-700"
                      >
                        {errorMsg}
                      </div>
                    )}

                    <div className="pt-1">
                      <button
                        type="submit"
                        className="btn-3d w-full rounded-xl bg-gradient-to-l from-amber-500 via-amber-500 to-orange-500 hover:brightness-105 px-6 py-3.5 text-base font-black text-slate-950 flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <span>
                          {settings.requireAdminApproval
                            ? 'دخول أو إرسال طلب التفعيل'
                            : 'دخول مباشر إلى الصفوف والاختبارات'}
                        </span>
                        <ArrowLeft className="w-5 h-5" />
                      </button>
                    </div>
                  </form>

                  <p className="mt-4 text-center text-xs leading-relaxed font-semibold text-slate-700 bg-amber-50/90 border border-amber-200 rounded-xl px-3.5 py-2.5">
                    {settings.requireAdminApproval ? (
                      <>
                        بمجرد موافقة الأستاذ يُفعَّل حسابك على جميع الأجهزة، ويمكنك الدخول لاحقاً بنفس{' '}
                        <strong className="text-slate-950">الاسم الكامل ورقم الجوال</strong> مباشرةً.
                      </>
                    ) : (
                      <>
                        يتم تسجيل دخولك فوراً وبدون انتظار موافقة الأدمن، ثم تختار صفك الدراسي من الداخل مباشرةً.
                      </>
                    )}
                  </p>
                  {activeStudent && (
                    <button
                      type="button"
                      onClick={onBrowseGrades}
                      className="mt-3 w-full text-center text-sm font-bold text-[#17356e] hover:text-amber-700 underline underline-offset-4 cursor-pointer"
                    >
                      تصفح الصفوف والمواد الآن
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FULL-WIDTH STATS & PLATFORM FEATURES BAND */}
      <section className="relative bg-gradient-to-b from-[#0b1730] via-[#102247] to-slate-900 text-white py-10 sm:py-12 border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          {/* Quantitative Metrics Row (tabular-nums) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
            <div className="rounded-2xl bg-white/[0.06] border border-amber-200/20 px-6 py-5 flex items-center gap-4 backdrop-blur-sm">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-sky-500 to-blue-700 flex items-center justify-center text-white shrink-0 shadow-lg">
                <GraduationCap className="w-7 h-7" />
              </div>
              <div>
                <div className="text-3xl font-black text-white tabular-nums">{grades.length}</div>
                <div className="text-sm font-semibold text-slate-300">صفوف دراسية منظمة</div>
              </div>
            </div>

            <div className="rounded-2xl bg-white/[0.06] border border-amber-200/20 px-6 py-5 flex items-center gap-4 backdrop-blur-sm">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-700 flex items-center justify-center text-white shrink-0 shadow-lg">
                <BookOpen className="w-7 h-7" />
              </div>
              <div>
                <div className="text-3xl font-black text-white tabular-nums">{subjects.length}</div>
                <div className="text-sm font-semibold text-slate-300">مواد أساسية (لغتي · رياضيات · علوم)</div>
              </div>
            </div>

            <div className="rounded-2xl bg-white/[0.06] border border-amber-200/20 px-6 py-5 flex items-center gap-4 backdrop-blur-sm">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-600 flex items-center justify-center text-slate-950 shrink-0 shadow-lg">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <div>
                <div className="text-3xl font-black text-white tabular-nums">{activeExamsCount}</div>
                <div className="text-sm font-semibold text-slate-300">اختبار تفاعلي مفعّل وجاهز</div>
              </div>
            </div>
          </div>

          {/* 3 Editorial Platform Highlights */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-4 border-t border-white/10">
            <div className="space-y-2">
              <div className="flex items-center gap-2.5 text-amber-300">
                <FileCheck2 className="w-5 h-5 shrink-0" />
                <span className="text-sm font-black">01. اختبارات مطابقة للورقة الرسمية</span>
              </div>
              <p className="text-sm text-slate-300 leading-relaxed">
                تصميم تفاعلي موحّد على الجوال والحاسب يحافظ على نفس الأقسام والجداول والأسئلة الأصلية مع تصحيح فوري دقيق.
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-2.5 text-amber-300">
                <Award className="w-5 h-5 shrink-0" />
                <span className="text-sm font-black">02. شهادات تقدير وتقارير واتساب</span>
              </div>
              <p className="text-sm text-slate-300 leading-relaxed">
                شهادة تقدير فورية مع احتفال حركي بعد كل اختبار، وإمكانية إرسال نتيجة الطالب مباشرة إلى ولي الأمر عبر واتساب.
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-2.5 text-amber-300">
                <Layers3 className="w-5 h-5 shrink-0" />
                <span className="text-sm font-black">03. ملخصات وملفات واختبارات قصيرة</span>
              </div>
              <p className="text-sm text-slate-300 leading-relaxed">
                مكتبة منظمة داخل كل صف ومادة لرفع الملخصات وأوراق العمل والاختبارات القصيرة ومتابعتها بسهولة من أي جهاز.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* LIVE OFFICIAL QR POSTER SHOWCASE */}
      <section className="relative bg-gradient-to-b from-slate-950 via-[#091836] to-slate-950 text-white py-12 sm:py-16 border-b border-amber-300/20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-6 space-y-4">
            <div className="inline-flex items-center gap-2 text-xs sm:text-sm font-black text-amber-300">
              <QrCode className="w-4 h-4" />
              <span>جاهز للطباعة والنشر على واتساب</span>
            </div>
            <h2 className="text-3xl sm:text-4xl font-black leading-tight text-white">
              بوستر{' '}
              <span className="bg-gradient-to-l from-amber-200 to-amber-400 bg-clip-text text-transparent">
                {settings.platformName}
              </span>{' '}
              مع الباركود الحقيقي
            </h2>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-xl">
              هذه الصورة الرسمية جاهزة للتحميل الفوري ومشاركتها مع الطلاب وأولياء الأمور — بمجرد مسح الباركود بكاميرا الجوال يدخل الطالب مباشرةً ويسجل اسمه ورقم الجوال دون انتظار موافقة الأدمن.
            </p>
            <ul className="space-y-2 text-sm font-bold text-slate-200 pt-1">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>يضم صورتك بالبدلة البيج واسم المنصة بتصميم فاخر</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>باركود حقيقي عالي الدقة قابل للمسح من أي جوال</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>مقاس 1200×1600 بكسل مثالي للحالة (Status) والطباعة</span>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-6 flex justify-center">
            <PromoPosterPreview
              settings={settings}
              subjects={subjects}
              onExpand={onOpenPoster}
              onNotify={onNotify}
            />
          </div>
        </div>
      </section>
    </div>
  );
};
