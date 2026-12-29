import React from 'react';
import { CheckCircle2, XCircle, Sparkles, BookOpen, PenLine } from 'lucide-react';
import { Exam, Grade, Question, Student, Subject, TeacherSettings } from '../types/platform';
import { GradedSectionSummary, isQuestionAnswerCorrect } from '../utils/arabicGrading';

interface PaperExamViewProps {
  exam: Exam;
  grade?: Grade;
  subject?: Subject;
  student: Student | null;
  settings: TeacherSettings;
  answers: Record<string, string>;
  onAnswerChange: (questionId: string, value: string) => void;
  readOnly?: boolean;
  gradedSummary?: {
    score: number;
    maxScore: number;
    percentage: number;
    sectionSummaries: GradedSectionSummary[];
  } | null;
  onSubmitClick?: () => void;
}

interface SectionGroup {
  sectionKey: string;
  sectionTitle: string;
  questions: Question[];
  totalPoints: number;
}

function groupBySection(questions: Question[]): SectionGroup[] {
  const groups: SectionGroup[] = [];
  for (const q of questions) {
    const key = q.section || 'السؤال الأول';
    const last = groups[groups.length - 1];
    if (last && last.sectionKey === key) {
      last.questions.push(q);
      last.totalPoints += Number(q.points) > 0 ? Number(q.points) : 1;
    } else {
      groups.push({
        sectionKey: key,
        sectionTitle: q.sectionTitle || '',
        questions: [q],
        totalPoints: Number(q.points) > 0 ? Number(q.points) : 1,
      });
    }
  }
  return groups;
}

const ARABIC_LETTERS = ['أ', 'ب', 'ج', 'د', 'هـ', 'و'];

export const PaperExamView: React.FC<PaperExamViewProps> = ({
  exam,
  grade,
  subject,
  student,
  settings,
  answers,
  onAnswerChange,
  readOnly = false,
  gradedSummary = null,
  onSubmitClick,
}) => {
  const groups = groupBySection(exam.questions);
  const totalPoints = exam.questions.reduce((acc, q) => acc + (Number(q.points) > 0 ? Number(q.points) : 1), 0);
  const answeredCount = exam.questions.filter((q) => (answers[q.id] ?? '').trim() !== '').length;

  const getSectionResult = (sectionKey: string) =>
    gradedSummary?.sectionSummaries.find((s) => s.section === sectionKey);

  return (
    <div className="space-y-6">
      {/* Official Royal-Navy & Brushed-Gold Exam Paper Frame */}
      <div className="rounded-[28px] bg-white border-2 border-[#0d1f47]/90 shadow-[0_28px_68px_-24px_rgba(7,17,38,0.42)] overflow-hidden">
        {/* Top Royal Gold Accent Band */}
        <div className="h-2 gold-hairline" />

        <div className="p-2.5 sm:p-7 space-y-4 sm:space-y-5">
          {/* Official Royal Exam Sheet Header Box */}
          <div className="rounded-2xl border border-[#0d1f47]/30 bg-gradient-to-br from-[#faf8f3] via-white to-[#f1f4fa] p-3 sm:p-5 shadow-inner">
            <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5 sm:gap-4 items-center">
              {/* Right Column: Platform & Teacher */}
              <div className="text-right space-y-0.5 sm:space-y-1">
                <div className="text-sm sm:text-lg font-black text-[#0d1f47] leading-tight">
                  {settings.platformName}
                </div>
                <div className="text-[11px] sm:text-sm font-bold text-amber-700">
                  إشراف: {settings.teacherName}
                </div>
                <div className="text-[10px] sm:text-xs font-semibold text-slate-600 leading-snug">
                  ورقة اختبار إلكترونية تفاعلية مطابقة للنموذج الرسمي
                </div>
              </div>

              {/* Center Column: Official Crest / Avatar */}
              <div className="flex flex-col items-center justify-center md:order-2">
                {settings.avatarUrl ? (
                  <img
                    src={settings.avatarUrl}
                    alt={settings.teacherName}
                    referrerPolicy="no-referrer"
                    className="w-12 h-14 sm:w-16 sm:h-20 rounded-2xl object-cover object-top border-2 border-amber-400/90 shadow-md"
                  />
                ) : (
                  <div className="w-11 h-11 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-br from-[#0d1f47] to-[#1a3a73] text-amber-300 flex items-center justify-center font-black text-lg sm:text-xl shadow-md">
                    ش
                  </div>
                )}
                <div className="mt-2 rounded-full bg-[#0d1f47] text-amber-200 border border-amber-300/35 px-3 sm:px-4 py-0.5 text-[10px] sm:text-xs font-extrabold text-center max-w-full truncate">
                  {exam.title}
                </div>
              </div>

              {/* Left Column: Official Info Table */}
              <div className="col-span-2 md:col-span-1 md:order-3 overflow-hidden rounded-xl border border-[#0d1f47]/40 text-[11px] sm:text-sm">
                <table className="w-full border-collapse">
                  <tbody>
                    <tr className="border-b border-slate-200">
                      <th className="bg-[#0d1f47]/8 text-[#0d1f47] font-black px-2.5 sm:px-3 py-1 sm:py-1.5 text-right w-16 sm:w-24">المادة</th>
                      <td className="px-2.5 sm:px-3 py-1 sm:py-1.5 font-bold text-slate-800">{subject?.name || '—'}</td>
                      <th className="bg-[#0d1f47]/8 text-[#0d1f47] font-black px-2.5 py-1 text-right w-14 border-r border-slate-200 md:hidden">الصف</th>
                      <td className="px-2.5 py-1 font-bold text-slate-800 md:hidden">{grade?.name || '—'}</td>
                    </tr>
                    <tr className="hidden md:table-row border-b border-slate-200">
                      <th className="bg-[#0d1f47]/8 text-[#0d1f47] font-black px-3 py-1.5 text-right">الصف</th>
                      <td className="px-3 py-1.5 font-bold text-slate-800">{grade?.name || '—'}</td>
                    </tr>
                    <tr className="border-b border-slate-200 md:border-b">
                      <th className="bg-[#0d1f47]/8 text-[#0d1f47] font-black px-2.5 sm:px-3 py-1 sm:py-1.5 text-right">الزمن</th>
                      <td className="px-2.5 sm:px-3 py-1 sm:py-1.5 font-bold text-slate-800 tabular-nums">{exam.durationMinutes} دقيقة</td>
                      <th className="bg-[#0d1f47]/8 text-[#0d1f47] font-black px-2.5 py-1 text-right border-r border-slate-200 md:hidden">الدرجة</th>
                      <td className="px-2.5 py-1 font-black text-[#0d1f47] tabular-nums md:hidden">
                        {gradedSummary ? `${gradedSummary.score}/${gradedSummary.maxScore}` : `${totalPoints}`}
                      </td>
                    </tr>
                    <tr className="hidden md:table-row">
                      <th className="bg-[#0d1f47]/8 text-[#0d1f47] font-black px-3 py-1.5 text-right">الدرجة</th>
                      <td className="px-3 py-1.5 font-black text-[#0d1f47] tabular-nums">
                        {gradedSummary ? `${gradedSummary.score} / ${gradedSummary.maxScore}` : `${totalPoints} درجة`}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            {/* Student Name Bar */}
            <div className="mt-3 sm:mt-4 pt-2.5 sm:pt-3 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2 sm:gap-3 text-[11px] sm:text-sm">
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 sm:px-3.5 py-1 sm:py-1.5 font-bold text-slate-800">
                <span className="text-[#0d1f47] font-black">الطالب/ة:</span>
                <span>{student?.name || 'طالب زائر'}</span>
              </div>
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 sm:px-3.5 py-1 sm:py-1.5 font-bold text-slate-800">
                <span className="text-[#0d1f47] font-black">الأسئلة:</span>
                <span className="tabular-nums">{exam.questions.length}</span>
              </div>
              <div
                className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 sm:px-3.5 py-1 sm:py-1.5 font-black tabular-nums ${
                  gradedSummary
                    ? 'bg-[#0d1f47] text-amber-300'
                    : 'bg-amber-50 text-amber-900 border border-amber-300/80'
                }`}
              >
                {gradedSummary
                  ? `الدرجة: ${gradedSummary.score}/${gradedSummary.maxScore} (${gradedSummary.percentage}%)`
                  : `تم حل: ${answeredCount}/${exam.questions.length}`}
              </div>
            </div>

            {/* Official Score Grid Table */}
            <div className="mt-2.5 sm:mt-3 overflow-x-auto rounded-xl border border-[#0d1f47]/45">
              <table className="w-full text-center text-[10px] sm:text-sm border-collapse">
                <thead>
                  <tr className="bg-[#0d1f47] text-white">
                    <th className="py-1.5 px-2 font-black border-l border-white/15 whitespace-nowrap">القسم</th>
                    {groups.map((g) => (
                      <th key={g.sectionKey} className="py-1.5 px-1.5 sm:px-2 font-black border-l border-white/15 whitespace-nowrap">
                        {g.sectionKey.replace('السؤال ', 'س ')}
                      </th>
                    ))}
                    <th className="py-1.5 px-2 font-black bg-amber-500 text-slate-950 whitespace-nowrap">المجموع</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="bg-white font-bold text-slate-800">
                    <td className="py-1.5 px-2 font-black text-[#0d1f47] border-l border-slate-200 whitespace-nowrap">الدرجة</td>
                    {groups.map((g) => {
                      const secRes = getSectionResult(g.sectionKey);
                      return (
                        <td key={g.sectionKey} className="py-1.5 px-1.5 sm:px-2 tabular-nums border-l border-slate-200 whitespace-nowrap">
                          {secRes ? `${secRes.score}/${secRes.maxScore}` : g.totalPoints}
                        </td>
                      );
                    })}
                    <td className="py-1.5 px-2 font-black text-amber-800 bg-amber-50 tabular-nums whitespace-nowrap">
                      {gradedSummary ? `${gradedSummary.score}/${gradedSummary.maxScore}` : totalPoints}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Exam Sections Rendered Like Official Paper */}
          <div className="space-y-8">
            {groups.map((group) => {
              const secRes = getSectionResult(group.sectionKey);
              let lastSubsection = '';
              let lastPassageKey = '';

              return (
                <section key={group.sectionKey} className="space-y-4">
                  {/* Official Royal-Navy + Gold Section Header Banner */}
                  <div className="flex items-center justify-between gap-2 sm:gap-3 border-b-2 border-amber-400/80 pb-2.5">
                    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
                      <span className="inline-flex items-center rounded-xl bg-gradient-to-l from-[#0d1f47] to-[#1a3a73] border border-amber-300/35 px-3.5 sm:px-5 py-1 sm:py-1.5 text-xs sm:text-base font-black text-amber-300 shadow-sm shrink-0">
                        {group.sectionKey}
                      </span>
                      {group.sectionTitle && (
                        <span className="inline-flex items-center rounded-xl border border-slate-200 bg-[#faf8f3] px-2.5 sm:px-3.5 py-1 sm:py-1.5 text-[11px] sm:text-sm font-extrabold text-[#0d1f47] leading-snug">
                          {group.sectionTitle}
                        </span>
                      )}
                    </div>

                    {/* Double-Ring Official Gold Score Circle */}
                    <div className="shrink-0 w-12 h-12 sm:w-14 sm:h-14 rounded-full border-2 border-[#0d1f47] bg-white flex flex-col items-center justify-center shadow-sm ring-2 ring-amber-300/60">
                      <span className="text-[8px] sm:text-[9px] font-black text-amber-700 leading-none">الدرجة</span>
                      <span className="text-[11px] sm:text-sm font-black text-[#0d1f47] tabular-nums leading-tight">
                        {secRes ? `${secRes.score}/${secRes.maxScore}` : group.totalPoints}
                      </span>
                    </div>
                  </div>

                  {/* Questions inside Section */}
                  <div className="space-y-3">
                    {group.questions.map((q, qIdxInSec) => {
                      const showSubsection = Boolean(q.subsection && q.subsection !== lastSubsection);
                      if (q.subsection) lastSubsection = q.subsection;

                      const passageKey = q.passage ? `${q.passageTitle || ''}::${q.passage}` : '';
                      const showPassage = Boolean(passageKey && passageKey !== lastPassageKey);
                      if (passageKey) lastPassageKey = passageKey;

                      const given = answers[q.id] ?? '';
                      const isCorrect = readOnly ? isQuestionAnswerCorrect(q, given) : false;
                      const isPoetry = (q.passageTitle || '').includes('شعري');
                      const displayNum = q.displayNumber || String(qIdxInSec + 1);

                      return (
                        <React.Fragment key={q.id}>
                          {/* Reading Passage or Poetry Box */}
                          {showPassage && (
                            <div className="rounded-2xl border border-amber-300/70 bg-gradient-to-br from-[#faf8f3] via-white to-[#f3f5fa] p-4 sm:p-5 shadow-sm my-3">
                              {q.passageTitle && (
                                <div className="inline-flex items-center gap-1.5 rounded-full bg-[#0d1f47] text-amber-300 px-4 py-1 text-xs font-black mb-3">
                                  <BookOpen className="w-3.5 h-3.5" />
                                  <span>{q.passageTitle}</span>
                                </div>
                              )}
                              <div
                                className={`text-sm sm:text-base text-slate-900 leading-loose font-medium whitespace-pre-line ${
                                  isPoetry ? 'text-center font-bold text-[#0d1f47] tracking-wide' : 'text-right'
                                }`}
                              >
                                {q.passage}
                              </div>
                            </div>
                          )}

                          {/* Subsection Instruction Bar */}
                          {showSubsection && (
                            <div className="pt-2 pb-1 flex items-center gap-2 text-sm sm:text-base font-black text-[#0d1f47]">
                              <span className="inline-flex items-center justify-center w-2 h-5 rounded-full bg-amber-500 shrink-0" />
                              <span>{q.subsection}</span>
                            </div>
                          )}

                          {/* Official Question Card */}
                          <div
                            className={`rounded-2xl border transition overflow-hidden ${
                              readOnly
                                ? isCorrect
                                  ? 'border-emerald-500 bg-emerald-50/35'
                                  : 'border-rose-400 bg-rose-50/30'
                                : given.trim() !== ''
                                  ? 'border-[#0d1f47]/60 bg-[#f6f8fc]'
                                  : 'border-slate-300/90 bg-white hover:border-[#0d1f47]/60'
                            }`}
                          >
                            {/* Top Question Row with Royal-Navy Number Badge */}
                            <div className="flex items-stretch gap-3 bg-[#f7f8fb] border-b border-slate-200/80">
                              <div className="bg-[#0d1f47] text-amber-300 font-black text-sm sm:text-base px-3.5 py-2.5 flex items-center justify-center min-w-[46px] shrink-0 tabular-nums">
                                {displayNum}
                              </div>
                              <div className="flex-1 py-2.5 pl-3 flex flex-wrap items-center justify-between gap-2">
                                <p className="text-sm sm:text-base font-extrabold text-slate-900 leading-relaxed whitespace-pre-line">
                                  {q.text}
                                </p>
                                <div className="flex items-center gap-2 shrink-0">
                                  <span className="text-[11px] font-bold text-[#0d1f47] bg-slate-200/70 px-2.5 py-0.5 rounded-lg tabular-nums">
                                    {q.points} {q.points === 1 ? 'درجة' : 'درجات'}
                                  </span>
                                  {readOnly && (
                                    <span
                                      className={`inline-flex items-center gap-1 text-xs font-black px-2 py-0.5 rounded-lg ${
                                        isCorrect ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'
                                      }`}
                                    >
                                      {isCorrect ? (
                                        <>
                                          <CheckCircle2 className="w-3.5 h-3.5" /> صحيحة
                                        </>
                                      ) : (
                                        <>
                                          <XCircle className="w-3.5 h-3.5" /> خطأ
                                        </>
                                      )}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            {/* Optional Embedded Table */}
                            {q.tableData && (
                              <div className="px-2.5 sm:px-4 pt-3">
                                <div className="max-w-lg mx-auto overflow-x-auto rounded-xl border border-emerald-700">
                                  {q.tableData.title && (
                                    <div className="bg-emerald-900 text-white text-center text-xs sm:text-sm font-black py-1.5 px-3">
                                      {q.tableData.title}
                                    </div>
                                  )}
                                  <table className="w-full text-center text-xs sm:text-sm border-collapse">
                                    <thead>
                                      <tr className="bg-emerald-700 text-white">
                                        {q.tableData.headers.map((h, hi) => (
                                          <th key={hi} className="py-1.5 px-2.5 sm:px-3 font-black border-l border-emerald-600 last:border-l-0 whitespace-nowrap">
                                            {h}
                                          </th>
                                        ))}
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {q.tableData.rows.map((row, ri) => (
                                        <tr key={ri} className={ri % 2 === 0 ? 'bg-white' : 'bg-emerald-50/40'}>
                                          {row.map((cell, ci) => (
                                            <td key={ci} className="py-1.5 px-2.5 sm:px-3 font-bold text-slate-800 border-t border-l border-emerald-200 last:border-l-0">
                                              {cell}
                                            </td>
                                          ))}
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              </div>
                            )}

                            {/* Optional Embedded Diagram / Figure from Original PDF */}
                            {q.imageUrl && (
                              <div className="px-4 pt-3 flex justify-center">
                                <img
                                  src={q.imageUrl}
                                  alt={q.imageAlt || q.text}
                                  className="max-h-56 w-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-sm object-contain"
                                />
                              </div>
                            )}

                            {/* Answer Controls */}
                            <div className="p-3 sm:p-4">
                              {q.type === 'mcq' && (() => {
                                const hasLongOption = q.options.some((opt) => opt.length > 22);
                                return (
                                  <div
                                    className={`grid gap-2 sm:gap-2.5 ${
                                      hasLongOption
                                        ? 'grid-cols-1 sm:grid-cols-2'
                                        : 'grid-cols-2 lg:grid-cols-4'
                                    }`}
                                  >
                                    {q.options.map((opt, oi) => {
                                      const selected = given === opt;
                                      const isOptCorrect = readOnly && opt === q.correctAnswer;
                                      const letter = ARABIC_LETTERS[oi] ?? String(oi + 1);
                                      return (
                                        <button
                                          key={`${q.id}-opt-${oi}`}
                                          type="button"
                                          disabled={readOnly}
                                          onClick={() => onAnswerChange(q.id, opt)}
                                          className={`group touch-manipulation flex items-center gap-2 rounded-xl border-2 px-2.5 sm:px-3 py-2 sm:py-2.5 text-right transition ${
                                            readOnly
                                              ? isOptCorrect
                                                ? 'border-emerald-600 bg-emerald-100 text-emerald-950 font-black'
                                                : selected && !isCorrect
                                                  ? 'border-rose-500 bg-rose-100 text-rose-950 font-black'
                                                  : 'border-slate-200 bg-white text-slate-600'
                                              : selected
                                                ? 'border-emerald-700 bg-emerald-600 text-white shadow-md scale-[1.01] cursor-pointer'
                                                : 'border-emerald-200 bg-white hover:border-emerald-500 hover:bg-emerald-50 text-slate-800 cursor-pointer'
                                          }`}
                                        >
                                          <span
                                            className={`w-6 h-6 sm:w-7 sm:h-7 rounded-full text-[11px] sm:text-xs font-black flex items-center justify-center shrink-0 transition ${
                                              readOnly
                                                ? isOptCorrect
                                                  ? 'bg-emerald-700 text-white'
                                                  : selected && !isCorrect
                                                    ? 'bg-rose-600 text-white'
                                                    : 'bg-emerald-100 text-emerald-800'
                                                : selected
                                                  ? 'bg-white text-emerald-800'
                                                  : 'bg-emerald-100 text-emerald-900 group-hover:bg-emerald-200'
                                            }`}
                                          >
                                            {letter}
                                          </span>
                                          <span className="text-xs sm:text-sm font-bold leading-snug break-words min-w-0">
                                            {opt}
                                          </span>
                                        </button>
                                      );
                                    })}
                                  </div>
                                );
                              })()}

                              {q.type === 'truefalse' && (
                                <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2.5 sm:gap-3">
                                  {(q.options.length ? q.options : ['صح', 'خطأ']).map((opt, oi) => {
                                    const selected = given === opt;
                                    const isOptCorrect = readOnly && opt === q.correctAnswer;
                                    return (
                                      <button
                                        key={`${q.id}-tf-${oi}`}
                                        type="button"
                                        disabled={readOnly}
                                        onClick={() => onAnswerChange(q.id, opt)}
                                        className={`touch-manipulation inline-flex items-center justify-center gap-2 rounded-xl border-2 px-4 sm:px-5 py-2.5 text-sm font-black transition ${
                                          readOnly
                                            ? isOptCorrect
                                              ? 'border-emerald-600 bg-emerald-100 text-emerald-950'
                                              : selected && !isCorrect
                                                ? 'border-rose-500 bg-rose-100 text-rose-950'
                                                : 'border-slate-200 bg-white text-slate-500'
                                            : selected
                                              ? 'border-emerald-700 bg-emerald-600 text-white shadow-md cursor-pointer'
                                              : 'border-emerald-200 bg-white hover:border-emerald-500 hover:bg-emerald-50 text-slate-800 cursor-pointer'
                                        }`}
                                      >
                                        <span className="text-base">{oi === 0 ? '✓' : '✕'}</span>
                                        <span>{opt}</span>
                                      </button>
                                    );
                                  })}
                                </div>
                              )}

                              {q.type === 'short' && (
                                <div className="space-y-2">
                                  <div className="flex items-center gap-2">
                                    <PenLine className="w-4 h-4 text-emerald-700 shrink-0" />
                                    <input
                                      type="text"
                                      disabled={readOnly}
                                      value={given}
                                      onChange={(e) => onAnswerChange(q.id, e.target.value)}
                                      placeholder={q.placeholder || 'اكتب إجابتك هنا...'}
                                      className={`w-full rounded-xl border-b-2 px-3.5 py-2.5 text-sm sm:text-base font-bold transition focus:outline-none ${
                                        readOnly
                                          ? isCorrect
                                            ? 'border-emerald-500 bg-emerald-50 text-emerald-900'
                                            : 'border-rose-400 bg-rose-50 text-rose-900'
                                          : 'border-emerald-600/60 bg-slate-50 focus:bg-white focus:border-emerald-700 text-slate-900'
                                      }`}
                                    />
                                  </div>
                                  {q.hint && !readOnly && (
                                    <p className="text-xs font-semibold text-slate-500 pr-6">{q.hint}</p>
                                  )}
                                </div>
                              )}

                              {/* Review Explanation / Model Answer */}
                              {readOnly && (
                                <div className="mt-3 text-xs sm:text-sm space-y-1">
                                  {!isCorrect && q.correctAnswer && (
                                    <div className="rounded-xl bg-emerald-100/80 border border-emerald-300 px-3 py-1.5 font-extrabold text-emerald-900">
                                      {q.isOpenEnded ? 'نموذج إجابة مقترح: ' : 'الإجابة الصحيحة: '}
                                      <span>{q.correctAnswer}</span>
                                    </div>
                                  )}
                                  {q.isOpenEnded && isCorrect && q.correctAnswer && (
                                    <div className="rounded-xl bg-sky-50 border border-sky-200 px-3 py-1.5 font-bold text-sky-900">
                                      نموذج إجابة استرشادي: {q.correctAnswer}
                                    </div>
                                  )}
                                  {q.explanation && (
                                    <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-1.5 text-slate-700 font-medium">
                                      التوضيح: {q.explanation}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        </React.Fragment>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>

          {/* Paper End Footer */}
          <div className="pt-6 border-t border-dashed border-amber-400/70 text-center space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full bg-[#0d1f47] text-amber-300 border border-amber-300/35 px-6 py-2 text-sm font-black">
              انتهت الأسئلة
            </div>
            <p className="text-sm font-extrabold text-[#0d1f47]">
              مع تمنيات {settings.teacherName} لكم بالتوفيق والنجاح والتميز
            </p>
          </div>
        </div>
      </div>

      {/* Bottom Sticky Submit Bar while Solving */}
      {!readOnly && onSubmitClick && (
        <div className="sticky bottom-2 sm:bottom-3 z-20 rounded-2xl bg-gradient-to-l from-slate-950 via-[#0d1f47] to-[#123163] text-white px-4 py-3 sm:px-6 sm:py-3.5 shadow-[0_18px_40px_-10px_rgba(7,17,38,0.65)] border border-amber-300/30 flex items-center justify-between gap-2.5">
          <div className="text-xs sm:text-base font-extrabold tabular-nums">
            تم الحل: <span className="text-amber-300">{answeredCount}</span> /{' '}
            <span>{exam.questions.length}</span>
          </div>
          <button
            type="button"
            onClick={onSubmitClick}
            className="btn-3d touch-manipulation inline-flex items-center gap-1.5 sm:gap-2 rounded-xl bg-gradient-to-l from-amber-400 to-orange-500 px-4 sm:px-6 py-2 sm:py-2.5 text-xs sm:text-base font-black text-slate-950 cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-4 h-4 sm:w-5 sm:h-5" />
            <span>تسليم وتصحيح الورقة</span>
          </button>
        </div>
      )}
    </div>
  );
};
