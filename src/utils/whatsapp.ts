import { ExamAttempt, Grade, Student, Subject, TeacherSettings } from '../types/platform';
import { getPerformanceLevel } from './storage';

/**
 * Normalizes Arabic/international phone numbers into wa.me digits format.
 * Handles Arabic-Indic digits (٠١٢٣٤٥٦٧٨٩), leading zeros, and country code.
 */
export function normalizeWhatsAppPhone(raw: string, defaultCountryCode = '966'): string {
  const arabicDigits = '٠١٢٣٤٥٦٧٨٩';
  const converted = raw.replace(/[٠-٩]/g, (d) => String(arabicDigits.indexOf(d)));
  let digits = converted.replace(/\D/g, '');

  if (!digits) return '';
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  } else if (digits.startsWith('0')) {
    // Handle Saudi (05...) and Egypt (01...) local formats cleanly
    if (defaultCountryCode === '20' && digits.startsWith('01')) {
      digits = '20' + digits.slice(1);
    } else {
      digits = defaultCountryCode + digits.slice(1);
    }
  } else if (digits.length === 9 && digits.startsWith('5')) {
    digits = '966' + digits;
  } else if (digits.length === 10 && digits.startsWith('1')) {
    digits = '20' + digits;
  }
  return digits;
}

export function buildWhatsAppUrl(phone: string, message: string, defaultCountryCode = '966'): string {
  const cleanPhone = normalizeWhatsAppPhone(phone, defaultCountryCode);
  if (!cleanPhone) return '#';
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
}

export function formatPhoneDisplay(phone: string): string {
  const digits = normalizeWhatsAppPhone(phone);
  if (!digits) return 'غير مسجل';
  return `+${digits}`;
}

export function buildParentFullReportMessage(params: {
  student: Student;
  grade?: Grade;
  subjects: Subject[];
  attempts: ExamAttempt[];
  settings: TeacherSettings;
}): string {
  const { student, grade, subjects, attempts, settings } = params;
  const studentAttempts = attempts
    .filter((a) => a.studentId === student.id)
    .sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime());

  const header = `السلام عليكم ورحمة الله وبركاته،\nولي أمر الطالب/ة: *${student.name}*\nالصف: ${grade?.name ?? 'غير محدد'}\n\nتقرير مستوى الطالب من *${settings.platformName}*:\n`;

  if (studentAttempts.length === 0) {
    return `${header}\nلم يقم الطالب بأداء أي اختبار حتى الآن. نرجو متابعة الطالب للدخول إلى المنصة وحل الاختبارات المتاحة.\n\nمع تحيات:\n${settings.teacherName}\n${formatPhoneDisplay(settings.phoneNumber)}`;
  }

  const avg = Math.round(studentAttempts.reduce((acc, a) => acc + a.percentage, 0) / studentAttempts.length);
  const best = Math.max(...studentAttempts.map((a) => a.percentage));
  const level = getPerformanceLevel(avg);

  const subjectSummary = subjects
    .map((sub) => {
      const subAttempts = studentAttempts.filter((a) => a.subjectId === sub.id);
      if (subAttempts.length === 0) return null;
      const subAvg = Math.round(subAttempts.reduce((acc, a) => acc + a.percentage, 0) / subAttempts.length);
      return `• ${sub.name}: ${subAvg}% (${subAttempts.length} اختبار)`;
    })
    .filter(Boolean)
    .join('\n');

  const recentLines = studentAttempts
    .slice(0, 5)
    .map((a) => {
      const subName = subjects.find((s) => s.id === a.subjectId)?.name ?? '';
      return `- ${a.examTitle} (${subName}): ${a.score}/${a.maxScore} (${a.percentage}%)`;
    })
    .join('\n');

  return [
    header,
    `عدد الاختبارات المنجزة: ${studentAttempts.length}`,
    `المعدل العام: *${avg}%*`,
    `أعلى درجة: ${best}%`,
    `التقييم العام: *${level.label}*`,
    '',
    subjectSummary ? `ملخص المواد:\n${subjectSummary}\n` : '',
    `آخر النتائج:\n${recentLines}`,
    '',
    `ملاحظة المعلم: ${level.advice}`,
    student.notes ? `توجيه خاص: ${student.notes}` : '',
    '',
    `مع خالص التحية،`,
    `${settings.teacherName}`,
    `للتواصل: ${formatPhoneDisplay(settings.phoneNumber)}`,
  ]
    .filter((line) => line !== undefined)
    .join('\n')
    .replace(/\n{3,}/g, '\n\n');
}

export function buildSingleAttemptReportMessage(params: {
  attempt: ExamAttempt;
  gradeName: string;
  subjectName: string;
  settings: TeacherSettings;
}): string {
  const { attempt, gradeName, subjectName, settings } = params;
  const level = getPerformanceLevel(attempt.percentage);
  return [
    `السلام عليكم ورحمة الله وبركاته،`,
    `إشعار نتيجة اختبار من *${settings.platformName}*`,
    '',
    `الطالب/ة: *${attempt.studentName}*`,
    `الصف: ${gradeName}`,
    `المادة: ${subjectName}`,
    `الاختبار: ${attempt.examTitle}`,
    `الدرجة: *${attempt.score} من ${attempt.maxScore}* (${attempt.percentage}%)`,
    `المستوى: *${level.label}*`,
    '',
    `توصية: ${level.advice}`,
    `مع تحيات: ${settings.teacherName}`,
  ].join('\n');
}

export function buildApprovalRequestMessage(params: {
  student: Student;
  gradeName: string;
  settings: TeacherSettings;
}): string {
  const { student, gradeName, settings } = params;
  return [
    `السلام عليكم ورحمة الله وبركاته ${settings.teacherName}،`,
    `أرجو الموافقة على تفعيل حساب الطالب/ة في *${settings.platformName}*:`,
    `• الاسم: *${student.name}*`,
    `• الصف: ${gradeName}`,
    `• رقم ولي الأمر: ${formatPhoneDisplay(student.parentPhone)}`,
  ].join('\n');
}

export function buildApprovalGrantedMessage(params: {
  student: Student;
  gradeName: string;
  settings: TeacherSettings;
}): string {
  const { student, gradeName, settings } = params;
  return [
    `السلام عليكم ورحمة الله وبركاته،`,
    `🎉 مبروك! تمت الموافقة على تفعيل حساب الطالب/ة *${student.name}* في *${settings.platformName}*.`,
    ``,
    `بيانات الدخول إلى المنصة:`,
    `• الاسم الكامل: *${student.name}*`,
    `• رقم الجوال: *${formatPhoneDisplay(student.parentPhone)}*`,
    `• الصف الدراسي: ${gradeName}`,
    ``,
    `يمكن للطالب الآن الدخول مباشرة باستخدام نفس الاسم الكامل ورقم الجوال أعلاه وأداء جميع الاختبارات التفاعلية.`,
    `مع تحيات: ${settings.teacherName}`,
  ].join('\n');
}
