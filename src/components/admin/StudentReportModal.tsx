import React, { useState } from 'react';
import { X, MessageCircle, Phone } from 'lucide-react';
import { ExamAttempt, Grade, Student, Subject, TeacherSettings } from '../../types/platform';
import { getPerformanceLevel } from '../../utils/storage';
import { buildParentFullReportMessage, buildWhatsAppUrl, formatPhoneDisplay } from '../../utils/whatsapp';

interface StudentReportModalProps {
  student: Student;
  grade?: Grade;
  subjects: Subject[];
  attempts: ExamAttempt[];
  settings: TeacherSettings;
  onClose: () => void;
}

export const StudentReportModal: React.FC<StudentReportModalProps> = ({
  student,
  grade,
  subjects,
  attempts,
  settings,
  onClose,
}) => {
  const studentAttempts = attempts
    .filter((a) => a.studentId === student.id)
    .sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime());

  const avg = studentAttempts.length
    ? Math.round(studentAttempts.reduce((acc, a) => acc + a.percentage, 0) / studentAttempts.length)
    : 0;
  const level = getPerformanceLevel(avg);

  const [messageText, setMessageText] = useState(() =>
    buildParentFullReportMessage({ student, grade, subjects, attempts, settings })
  );

  const waUrl = buildWhatsAppUrl(student.parentPhone, messageText, settings.defaultCountryCode);

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6">
      <div className="w-full max-w-3xl max-h-[92vh] rounded-3xl bg-white shadow-2xl flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div>
            <h2 className="text-xl font-black text-slate-900">تحليل وتقرير الطالب: {student.name}</h2>
            <div className="text-xs text-slate-600 mt-0.5 flex flex-wrap items-center gap-2">
              <span>{grade?.name ?? 'غير محدد'}</span>
              <span>·</span>
              <span dir="ltr" className="inline-flex items-center gap-1 tabular-nums">
                <Phone className="w-3.5 h-3.5 text-emerald-600" />
                {formatPhoneDisplay(student.parentPhone)}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="p-2 rounded-xl text-slate-500 hover:bg-slate-200 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Subject Breakdown */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4">
              <div className="text-xs font-bold text-slate-500">المعدل العام</div>
              <div className="text-3xl font-black text-indigo-700 tabular-nums mt-1">
                {studentAttempts.length ? `${avg}%` : '—'}
              </div>
              <div className={`text-xs font-bold mt-1 ${studentAttempts.length ? level.colorClass : 'text-slate-500'}`}>
                {studentAttempts.length ? level.label : 'لم يختبر بعد'}
              </div>
            </div>

            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4">
              <div className="text-xs font-bold text-slate-500">الاختبارات المنجزة</div>
              <div className="text-3xl font-black text-slate-900 tabular-nums mt-1">
                {studentAttempts.length}
              </div>
              <div className="text-xs text-slate-500 mt-1">إجمالي المحاولات</div>
            </div>

            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4">
              <div className="text-xs font-bold text-slate-500">أعلى درجة</div>
              <div className="text-3xl font-black text-emerald-700 tabular-nums mt-1">
                {studentAttempts.length ? `${Math.max(...studentAttempts.map((a) => a.percentage))}%` : '—'}
              </div>
              <div className="text-xs text-slate-500 mt-1">أفضل أداء مسجل</div>
            </div>
          </div>

          {/* Per Subject Progress */}
          <div className="space-y-3">
            <h3 className="text-sm font-black text-slate-900">الأداء حسب المادة</h3>
            {subjects.map((sub) => {
              const list = studentAttempts.filter((a) => a.subjectId === sub.id);
              const subAvg = list.length
                ? Math.round(list.reduce((acc, a) => acc + a.percentage, 0) / list.length)
                : 0;
              return (
                <div key={sub.id}>
                  <div className="flex items-center justify-between text-xs font-bold text-slate-700 mb-1 tabular-nums">
                    <span>{sub.name}</span>
                    <span>{list.length ? `${subAvg}% (${list.length} اختبار)` : 'لم يُختبر'}</span>
                  </div>
                  <div className="h-2.5 rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-l from-indigo-600 to-emerald-500 transition-all"
                      style={{ width: `${subAvg}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Recent Attempts Table */}
          {studentAttempts.length > 0 && (
            <div>
              <h3 className="text-sm font-black text-slate-900 mb-2">سجل الاختبارات</h3>
              <div className="overflow-x-auto rounded-2xl border border-slate-200">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="py-2.5 px-3 text-right font-bold">الاختبار</th>
                      <th className="py-2.5 px-3 text-right font-bold">المادة</th>
                      <th className="py-2.5 px-3 text-right font-bold">الدرجة</th>
                      <th className="py-2.5 px-3 text-right font-bold">النسبة</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {studentAttempts.map((a) => (
                      <tr key={a.id}>
                        <td className="py-2.5 px-3 font-medium text-slate-900">{a.examTitle}</td>
                        <td className="py-2.5 px-3 text-slate-600">
                          {subjects.find((s) => s.id === a.subjectId)?.name ?? ''}
                        </td>
                        <td className="py-2.5 px-3 text-slate-700">
                          {a.score} / {a.maxScore}
                        </td>
                        <td className="py-2.5 px-3 font-bold text-indigo-700">{a.percentage}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Editable WhatsApp Message Preview */}
          <div>
            <label className="block text-sm font-black text-slate-900 mb-2">
              رسالة التقرير الموجهة لولي الأمر عبر واتساب (قابلة للتعديل قبل الإرسال)
            </label>
            <textarea
              value={messageText}
              onChange={(e) => setMessageText(e.target.value)}
              rows={8}
              className="w-full rounded-2xl border border-slate-300 p-4 text-sm leading-relaxed focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-100"
            />
          </div>
        </div>

        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 cursor-pointer"
          >
            إغلاق
          </button>
          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-3d inline-flex items-center gap-2 rounded-xl bg-gradient-to-l from-emerald-500 to-green-600 px-5 py-2.5 text-sm font-extrabold text-white"
          >
            <MessageCircle className="w-4 h-4" />
            <span>إرسال التقرير عبر واتساب</span>
          </a>
        </div>
      </div>
    </div>
  );
};
