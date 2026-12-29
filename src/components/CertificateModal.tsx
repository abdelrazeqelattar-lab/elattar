import React, { useRef, useState } from 'react';
import { Award, Download, MessageCircle, Printer, Sparkles, X, UserRound } from 'lucide-react';
import { ExamAttempt, Grade, Subject, TeacherSettings } from '../types/platform';
import { getPerformanceLevel } from '../utils/storage';
import { buildWhatsAppUrl, formatPhoneDisplay } from '../utils/whatsapp';
import { EarnedSticker } from './CelebrationEffects';
import { ASSET_IMAGES } from '../data/seedData';
import { playStickerPopSound } from '../utils/celebration';

interface CertificateModalProps {
  attempt: ExamAttempt;
  grade?: Grade;
  subject?: Subject;
  settings: TeacherSettings;
  stickers: EarnedSticker[];
  isPdfCompletion?: boolean;
  onReplayCelebration: () => void;
  onClose: () => void;
}

export const CertificateModal: React.FC<CertificateModalProps> = ({
  attempt,
  grade,
  subject,
  settings,
  stickers,
  isPdfCompletion = false,
  onReplayCelebration,
  onClose,
}) => {
  const [downloading, setDownloading] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const certRef = useRef<HTMLDivElement>(null);

  const level = getPerformanceLevel(attempt.percentage);
  const dateFormatted = new Date(attempt.submittedAt).toLocaleDateString('ar-SA', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  const certCode = `SHM-${attempt.id.slice(-6).toUpperCase()}`;

  const congratMsg = isPdfCompletion
    ? `🎉 شهادة شكر وتقدير من ${settings.platformName}\n` +
      `نبارك للطالب/ة البطل: ${attempt.studentName}\n` +
      `لإتمام الاختبار الرسمي الكامل:\n` +
      `📘 ${attempt.examTitle}\n` +
      `الصف: ${grade?.name ?? ''} — المادة: ${subject?.name ?? ''}\n` +
      `التاريخ: ${dateFormatted}\n` +
      `رقم الشهادة: ${certCode}\n` +
      `إشراف: ${settings.teacherName} (${formatPhoneDisplay(settings.phoneNumber)})`
    : `🎉 شهادة شكر وتقدير من ${settings.platformName}\n` +
      `نبارك للطالب/ة: ${attempt.studentName}\n` +
      `حصوله على درجة: ${attempt.score}/${attempt.maxScore} (${attempt.percentage}%)\n` +
      `المستوى: ${level.label}\n` +
      `في اختبار: ${attempt.examTitle}\n` +
      `الصف: ${grade?.name ?? ''} — المادة: ${subject?.name ?? ''}\n` +
      `رقم الشهادة: ${certCode}\n` +
      `إشراف: ${settings.teacherName}`;

  const parentWaUrl = attempt.parentPhone
    ? buildWhatsAppUrl(attempt.parentPhone, congratMsg, settings.defaultCountryCode)
    : null;

  /**
   * Draws a crisp 1600×1130 high-resolution PNG certificate directly onto a Canvas
   * so students/parents can save & send it immediately via WhatsApp.
   */
  const handleDownloadPng = async () => {
    setDownloading(true);
    playStickerPopSound();
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 1600;
      canvas.height = 1130;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Warm ivory museum-parchment background
      const bg = ctx.createLinearGradient(0, 0, 1600, 1130);
      bg.addColorStop(0, '#fffdf7');
      bg.addColorStop(0.5, '#faf6ec');
      bg.addColorStop(1, '#f4efe2');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 1600, 1130);

      // Subtle corner warm gold glows
      const glow1 = ctx.createRadialGradient(140, 140, 10, 140, 140, 340);
      glow1.addColorStop(0, 'rgba(217, 166, 72, 0.22)');
      glow1.addColorStop(1, 'rgba(217, 166, 72, 0)');
      ctx.fillStyle = glow1;
      ctx.fillRect(0, 0, 520, 520);

      const glow2 = ctx.createRadialGradient(1460, 990, 10, 1460, 990, 360);
      glow2.addColorStop(0, 'rgba(13, 31, 71, 0.14)');
      glow2.addColorStop(1, 'rgba(13, 31, 71, 0)');
      ctx.fillStyle = glow2;
      ctx.fillRect(1080, 630, 520, 500);

      // Outer deep royal-navy border
      ctx.lineWidth = 28;
      ctx.strokeStyle = '#0d1f47';
      ctx.strokeRect(24, 24, 1552, 1082);

      // Inner brushed-gold ornate frame
      const goldGrad = ctx.createLinearGradient(0, 0, 1600, 1130);
      goldGrad.addColorStop(0, '#c8963e');
      goldGrad.addColorStop(0.5, '#f0c869');
      goldGrad.addColorStop(1, '#b6832f');
      ctx.lineWidth = 6;
      ctx.strokeStyle = goldGrad;
      ctx.strokeRect(56, 56, 1488, 1018);

      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#0d1f47';
      ctx.strokeRect(72, 72, 1456, 986);

      // Top royal-navy ribbon band
      const ribGrad = ctx.createLinearGradient(180, 0, 1420, 0);
      ribGrad.addColorStop(0, '#071126');
      ribGrad.addColorStop(0.5, '#123163');
      ribGrad.addColorStop(1, '#071126');
      ctx.fillStyle = ribGrad;
      ctx.beginPath();
      ctx.roundRect(180, 108, 1240, 92, 46);
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#e6b85c';
      ctx.stroke();

      ctx.direction = 'rtl';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fde68a';
      ctx.font = 'bold 28px Cairo, Tajawal, sans-serif';
      ctx.fillText(`${settings.platformName} — بإشراف ${settings.teacherName}`, 800, 164);

      // Title
      ctx.fillStyle = '#0d1f47';
      ctx.font = '900 72px Cairo, Tajawal, sans-serif';
      ctx.fillText('شهادة شكر وتقدير', 800, 295);

      // Gold underline
      const lineGrad = ctx.createLinearGradient(480, 0, 1120, 0);
      lineGrad.addColorStop(0, 'rgba(200,150,62,0)');
      lineGrad.addColorStop(0.5, '#c8963e');
      lineGrad.addColorStop(1, 'rgba(200,150,62,0)');
      ctx.fillStyle = lineGrad;
      ctx.fillRect(480, 318, 640, 5);

      // Intro line
      ctx.fillStyle = '#334155';
      ctx.font = '700 32px Tajawal, Cairo, sans-serif';
      ctx.fillText(`تتقدم ${settings.platformName} بخالص التهنئة والتقدير إلى الطالب / الطالبة:`, 800, 392);

      // Student Name highlight box
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#c8963e';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(260, 424, 1080, 106, 20);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#0d1f47';
      ctx.font = '900 54px Cairo, Tajawal, sans-serif';
      ctx.fillText(attempt.studentName || 'طالب متميز', 800, 495);

      // Achievement details
      ctx.fillStyle = '#1e293b';
      ctx.font = '700 30px Tajawal, Cairo, sans-serif';
      const detailLine = isPdfCompletion
        ? `وذلك لإتمامه الاختبار الرسمي الكامل بنجاح وتفوق:`
        : `وذلك لحصوله على درجة (${attempt.score} من ${attempt.maxScore} — بنسبة ${attempt.percentage}% — تقدير: ${level.label}) في:`;
      ctx.fillText(detailLine, 800, 588);

      ctx.fillStyle = '#0f766e';
      ctx.font = '900 36px Cairo, Tajawal, sans-serif';
      ctx.fillText(attempt.examTitle, 800, 646);

      ctx.fillStyle = '#475569';
      ctx.font = '700 28px Tajawal, Cairo, sans-serif';
      ctx.fillText(`${grade?.name ?? ''}  ·  مادة: ${subject?.name ?? ''}`, 800, 700);

      // Stickers pills row
      const stickerCount = Math.min(stickers.length, 4);
      const pillW = 260;
      const gap = 24;
      const startX = 800 - (stickerCount * pillW + (stickerCount - 1) * gap) / 2;
      stickers.slice(0, 4).forEach((st, i) => {
        const px = startX + i * (pillW + gap);
        const sGrad = ctx.createLinearGradient(px, 740, px + pillW, 740);
        sGrad.addColorStop(0, i % 2 === 0 ? '#f59e0b' : '#4f46e5');
        sGrad.addColorStop(1, i % 2 === 0 ? '#ea580c' : '#0d9488');
        ctx.fillStyle = sGrad;
        ctx.beginPath();
        ctx.roundRect(px, 742, pillW, 56, 28);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 23px Cairo, Tajawal, sans-serif';
        ctx.fillText(`★ ${st.label}`, px + pillW / 2, 779);
      });

      // Bottom footer row: Teacher photo & signature on right, Gold seal center, Date & Code on left
      // Load teacher photo safely
      try {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        await new Promise<void>((resolve) => {
          img.onload = () => resolve();
          img.onerror = () => resolve();
          img.src = settings.avatarUrl || ASSET_IMAGES.teacher;
        });
        if (img.naturalWidth > 0) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(1330, 918, 72, 0, Math.PI * 2);
          ctx.closePath();
          ctx.clip();
          const aspect = img.naturalWidth / img.naturalHeight;
          const dw = 152;
          const dh = dw / aspect;
          ctx.drawImage(img, 1330 - dw / 2, 918 - 72, dw, Math.max(dh, 152));
          ctx.restore();
          ctx.strokeStyle = '#d97706';
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.arc(1330, 918, 72, 0, Math.PI * 2);
          ctx.stroke();
        }
      } catch {
        // Skip avatar gracefully
      }

      ctx.textAlign = 'right';
      ctx.fillStyle = '#1e293b';
      ctx.font = '800 28px Cairo, Tajawal, sans-serif';
      ctx.fillText('إشراف وتوقيع المعلم', 1230, 898);
      ctx.fillStyle = '#1d4ed8';
      ctx.font = '900 32px Cairo, Tajawal, sans-serif';
      ctx.fillText(settings.teacherName, 1230, 944);
      ctx.fillStyle = '#475569';
      ctx.font = '700 22px Tajawal, Cairo, sans-serif';
      ctx.fillText(`للتواصل: ${formatPhoneDisplay(settings.phoneNumber)}`, 1230, 982);

      // Gold official seal center
      ctx.textAlign = 'center';
      const sealGrad = ctx.createRadialGradient(800, 918, 12, 800, 918, 74);
      sealGrad.addColorStop(0, '#fef08a');
      sealGrad.addColorStop(0.6, '#f59e0b');
      sealGrad.addColorStop(1, '#b45309');
      ctx.fillStyle = sealGrad;
      ctx.beginPath();
      ctx.arc(800, 918, 72, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(800, 918, 60, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#451a03';
      ctx.font = '900 24px Cairo, Tajawal, sans-serif';
      ctx.fillText('معتمد', 800, 912);
      ctx.font = '800 18px Cairo, Tajawal, sans-serif';
      ctx.fillText('منصة العطار', 800, 942);

      // Date & code left
      ctx.textAlign = 'left';
      ctx.fillStyle = '#1e293b';
      ctx.font = '800 25px Cairo, Tajawal, sans-serif';
      ctx.fillText(`التاريخ: ${dateFormatted}`, 160, 905);
      ctx.fillStyle = '#475569';
      ctx.font = '700 22px Tajawal, Cairo, sans-serif';
      ctx.fillText(`رمز الشهادة: ${certCode}`, 160, 948);

      const url = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url;
      a.download = `شهادة_تقدير_${(attempt.studentName || 'طالب').replace(/\s+/g, '_')}.png`;
      a.click();
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto certificate-modal-backdrop">
      <div className="w-full max-w-4xl my-auto">
        {/* Top Action Bar (hidden when printing) */}
        <div className="no-print mb-3 flex flex-wrap items-center justify-between gap-2 bg-slate-900/90 text-white rounded-2xl px-4 py-3 shadow-xl">
          <div className="flex items-center gap-2 font-black text-sm sm:text-base">
            <Award className="w-5 h-5 text-amber-400" />
            <span>شهادة الشكر والتقدير الرسمية</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onReplayCelebration}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 px-3 py-1.5 text-xs font-black cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>احتفال مجدداً</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadPng}
              disabled={downloading}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white px-3 py-1.5 text-xs font-black cursor-pointer disabled:opacity-60"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{downloading ? 'جاري التجهيز...' : 'تحميل كصورة'}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white px-3 py-1.5 text-xs font-black cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>طباعة</span>
            </button>
            {parentWaUrl && (
              <a
                href={parentWaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-green-600 hover:bg-green-500 text-white px-3 py-1.5 text-xs font-black"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>إرسال لولي الأمر</span>
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق"
              className="p-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Ornate Royal-Navy & Brushed-Gold Certificate */}
        <div
          ref={certRef}
          className="certificate-print-area rounded-[28px] p-3.5 sm:p-5 bg-gradient-to-br from-[#071126] via-[#0d1f47] to-[#123163] shadow-[0_32px_80px_-20px_rgba(2,6,23,0.75)]"
        >
          <div className="rounded-[20px] border-2 border-[#d4a44d] bg-gradient-to-br from-[#fffdf8] via-[#faf6ec] to-[#f4efe3] p-6 sm:p-10 text-center relative overflow-hidden">
            {/* Inner royal hairline frame */}
            <div aria-hidden="true" className="pointer-events-none absolute inset-2.5 rounded-[14px] border border-[#0d1f47]/25" />
            {/* Ornate subtle corner accents */}
            <div aria-hidden="true" className="pointer-events-none absolute top-4 right-4 w-8 h-8 border-t-2 border-r-2 border-[#c8963e]" />
            <div aria-hidden="true" className="pointer-events-none absolute top-4 left-4 w-8 h-8 border-t-2 border-l-2 border-[#c8963e]" />
            <div aria-hidden="true" className="pointer-events-none absolute bottom-4 right-4 w-8 h-8 border-b-2 border-r-2 border-[#c8963e]" />
            <div aria-hidden="true" className="pointer-events-none absolute bottom-4 left-4 w-8 h-8 border-b-2 border-l-2 border-[#c8963e]" />

            <div className="relative z-10">
              {/* Top Royal Ribbon */}
              <div className="inline-flex items-center gap-2 rounded-full bg-gradient-to-l from-[#071126] via-[#123163] to-[#071126] border border-[#e6b85c]/60 text-amber-200 px-6 py-2 text-xs sm:text-sm font-black shadow-md">
                <span>{settings.platformName}</span>
                <span>·</span>
                <span>{settings.teacherName}</span>
              </div>

              <h2 className="mt-5 text-3xl sm:text-5xl font-black text-[#0d1f47] tracking-tight">
                شهادة شكر وتقدير
              </h2>
              <div className="mx-auto mt-3 h-[3px] w-52 rounded-full bg-gradient-to-l from-transparent via-[#c8963e] to-transparent" />

              <p className="mt-6 text-sm sm:text-lg font-bold text-slate-700">
                تتقدم {settings.platformName} بخالص التهنئة والتقدير إلى البطل / البطلة:
              </p>

              <div className="mt-3 mx-auto max-w-2xl rounded-2xl bg-white border-2 border-[#d4a44d] px-6 py-4 shadow-sm">
                <div className="text-2xl sm:text-4xl font-black text-[#0d1f47]">
                  {attempt.studentName || 'طالب متميز'}
                </div>
              </div>

              <p className="mt-5 text-sm sm:text-base font-bold text-slate-700 leading-relaxed max-w-2xl mx-auto">
                {isPdfCompletion ? (
                  <>وذلك لإتمامه الاختبار الرسمي الكامل بنجاح واجتهاد وتفوق في:</>
                ) : (
                  <>
                    وذلك لحصوله على درجة{' '}
                    <strong className="text-[#0d1f47] tabular-nums">
                      {attempt.score} من {attempt.maxScore} ({attempt.percentage}%)
                    </strong>{' '}
                    — تقدير: <strong className={level.colorClass}>{level.label}</strong> في:
                  </>
                )}
              </p>

              <div className="mt-2 text-lg sm:text-2xl font-black text-[#123163]">
                {attempt.examTitle}
              </div>
              <div className="mt-1 text-xs sm:text-sm font-bold text-slate-600">
                {grade?.name} · مادة: {subject?.name}
              </div>

              {/* Earned Stickers inside certificate */}
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                {stickers.slice(0, 4).map((st) => (
                  <span
                    key={st.id}
                    className={`inline-flex items-center gap-1.5 rounded-full bg-gradient-to-l ${st.gradient} text-white px-4 py-1.5 text-xs font-black shadow-sm`}
                  >
                    ★ {st.label}
                  </span>
                ))}
              </div>

              {/* Bottom Signature & Seal Row */}
              <div className="mt-8 pt-6 border-t border-[#d4a44d]/45 grid grid-cols-1 sm:grid-cols-3 gap-6 items-center">
                <div className="flex items-center justify-center sm:justify-start gap-3 text-right">
                  <div className="w-16 h-16 rounded-full overflow-hidden border-2 border-[#c8963e] shadow-md shrink-0 bg-[#0d1f47]">
                    {!avatarFailed ? (
                      <img
                        src={settings.avatarUrl || ASSET_IMAGES.teacher}
                        alt={settings.teacherName}
                        referrerPolicy="no-referrer"
                        onError={() => setAvatarFailed(true)}
                        className="w-full h-full object-cover object-top"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-white">
                        <UserRound className="w-7 h-7" />
                      </div>
                    )}
                  </div>
                  <div>
                    <div className="text-[11px] font-bold text-slate-500">إشراف المعلم</div>
                    <div className="text-sm sm:text-base font-black text-[#0d1f47]">{settings.teacherName}</div>
                    <div dir="ltr" className="text-xs font-bold text-slate-600 tabular-nums">
                      {formatPhoneDisplay(settings.phoneNumber)}
                    </div>
                  </div>
                </div>

                <div className="flex justify-center">
                  <div className="w-24 h-24 rounded-full bg-gradient-to-br from-[#f9e5a6] via-[#d4a44d] to-[#9c6f21] ring-4 ring-white shadow-lg flex flex-col items-center justify-center text-[#2f1d03] font-black">
                    <Award className="w-7 h-7 mb-0.5" />
                    <span className="text-xs leading-none">معتمد</span>
                    <span className="text-[10px] opacity-90 mt-0.5">منصة العطار</span>
                  </div>
                </div>

                <div className="text-center sm:text-left text-xs sm:text-sm space-y-1">
                  <div className="font-extrabold text-[#0d1f47]">التاريخ: {dateFormatted}</div>
                  <div className="font-bold text-slate-500 tabular-nums">رقم الشهادة: {certCode}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
