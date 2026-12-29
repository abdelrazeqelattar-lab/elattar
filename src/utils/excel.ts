import * as XLSX from 'xlsx';
import { Exam, ExamAttempt, Grade, Question, Student, Subject } from '../types/platform';
import { generateId, getPerformanceLevel } from './storage';

/**
 * Download an Excel template for importing students
 */
export function downloadStudentsTemplate(grades: Grade[]): void {
  const exampleGrade = grades[0]?.name ?? 'الصف الرابع الابتدائي';
  const rows = [
    {
      'الاسم': 'أحمد محمد علي',
      'رقم ولي الأمر': '0501234567',
      'الصف': exampleGrade,
      'ملاحظات': 'طالب مجتهد',
    },
    {
      'الاسم': 'سارة خالد العتيبي',
      'رقم ولي الأمر': '0559876543',
      'الصف': grades[1]?.name ?? exampleGrade,
      'ملاحظات': '',
    },
  ];
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'الطلاب');
  XLSX.writeFile(wb, 'قالب_استيراد_الطلاب.xlsx');
}

/**
 * Import students from an Excel (.xlsx / .xls) or CSV file
 */
export async function importStudentsFromExcel(
  file: File,
  grades: Grade[],
  defaultGradeId: string
): Promise<{ students: Student[]; skipped: number }> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const sheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });

  const students: Student[] = [];
  let skipped = 0;

  for (const row of rows) {
    const getVal = (keys: string[]): string => {
      for (const k of Object.keys(row)) {
        const normalizedKey = k.trim().toLowerCase();
        if (keys.some((candidate) => normalizedKey.includes(candidate.toLowerCase()))) {
          return String(row[k] ?? '').trim();
        }
      }
      return '';
    };

    const name = getVal(['الاسم', 'اسم الطالب', 'طالب', 'name', 'student']);
    const parentPhone = getVal(['رقم', 'ولي الأمر', 'واتس', 'جوال', 'هاتف', 'phone', 'whatsapp', 'parent']);
    const gradeText = getVal(['الصف', 'المرحلة', 'grade', 'class']);
    const notes = getVal(['ملاحظ', 'note']);

    if (!name) {
      skipped++;
      continue;
    }

    const matchedGrade = grades.find(
      (g) =>
        g.name.includes(gradeText) ||
        (gradeText && gradeText.includes(g.name)) ||
        g.id === gradeText ||
        g.shortLabel === gradeText
    );

    students.push({
      id: generateId('stu'),
      name,
      parentPhone,
      gradeId: matchedGrade?.id ?? defaultGradeId,
      status: 'approved',
      notes,
      createdAt: new Date().toISOString(),
    });
  }

  return { students, skipped };
}

/**
 * Export full students & results analytics workbook
 */
export function exportStudentsResultsToExcel(params: {
  students: Student[];
  attempts: ExamAttempt[];
  grades: Grade[];
  subjects: Subject[];
}): void {
  const { students, attempts, grades, subjects } = params;

  const summaryRows = students.map((stu) => {
    const stuAttempts = attempts.filter((a) => a.studentId === stu.id);
    const avg = stuAttempts.length
      ? Math.round(stuAttempts.reduce((acc, a) => acc + a.percentage, 0) / stuAttempts.length)
      : 0;
    const best = stuAttempts.length ? Math.max(...stuAttempts.map((a) => a.percentage)) : 0;
    const gradeName = grades.find((g) => g.id === stu.gradeId)?.name ?? '';
    return {
      'اسم الطالب': stu.name,
      'رقم ولي الأمر': stu.parentPhone,
      'الصف': gradeName,
      'عدد الاختبارات': stuAttempts.length,
      'المعدل %': avg,
      'أعلى درجة %': best,
      'المستوى': stuAttempts.length ? getPerformanceLevel(avg).label : 'لم يختبر بعد',
      'ملاحظات': stu.notes ?? '',
    };
  });

  const attemptRows = attempts.map((a) => ({
    'الطالب': a.studentName,
    'رقم ولي الأمر': a.parentPhone,
    'الصف': grades.find((g) => g.id === a.gradeId)?.name ?? '',
    'المادة': subjects.find((s) => s.id === a.subjectId)?.name ?? '',
    'الاختبار': a.examTitle,
    'الدرجة': a.score,
    'الدرجة العظمى': a.maxScore,
    'النسبة %': a.percentage,
    'المستوى': getPerformanceLevel(a.percentage).label,
    'التاريخ': new Date(a.submittedAt).toLocaleString('ar-SA'),
  }));

  const wb = XLSX.utils.book_new();
  const wsSummary = XLSX.utils.json_to_sheet(summaryRows.length ? summaryRows : [{ 'تنبيه': 'لا توجد بيانات طلاب بعد' }]);
  const wsAttempts = XLSX.utils.json_to_sheet(attemptRows.length ? attemptRows : [{ 'تنبيه': 'لا توجد محاولات اختبار بعد' }]);
  XLSX.utils.book_append_sheet(wb, wsSummary, 'ملخص الطلاب');
  XLSX.utils.book_append_sheet(wb, wsAttempts, 'سجل الاختبارات');
  XLSX.writeFile(wb, `تقرير_الطلاب_والنتائج_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

/**
 * Download an Excel template for importing exam questions verbatim
 */
export function downloadExamQuestionsTemplate(): void {
  const rows = [
    {
      'السؤال': 'اكتب نص السؤال كما هو تماماً هنا دون أي تعديل',
      'نوع السؤال': 'اختياري',
      'الخيار 1': 'الخيار الأول',
      'الخيار 2': 'الخيار الثاني',
      'الخيار 3': 'الخيار الثالث',
      'الخيار 4': 'الخيار الرابع',
      'الإجابة الصحيحة': 'الخيار الأول',
      'الدرجة': 2,
      'التفسير': 'تفسير اختياري يظهر للطالب بعد التسليم',
    },
    {
      'السؤال': 'مثال لسؤال صح أو خطأ: الأرض تدور حول الشمس.',
      'نوع السؤال': 'صح وخطأ',
      'الخيار 1': 'صح',
      'الخيار 2': 'خطأ',
      'الخيار 3': '',
      'الخيار 4': '',
      'الإجابة الصحيحة': 'صح',
      'الدرجة': 1,
      'التفسير': '',
    },
  ];
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'الأسئلة');
  XLSX.writeFile(wb, 'قالب_استيراد_الاختبار.xlsx');
}

/**
 * Import exam questions from Excel/CSV verbatim without changing wording
 */
export async function importQuestionsFromExcel(file: File): Promise<Question[]> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });

  const questions: Question[] = [];
  for (const row of rows) {
    const getVal = (keys: string[]): string => {
      for (const k of Object.keys(row)) {
        const nk = k.trim().toLowerCase();
        if (keys.some((cand) => nk.includes(cand.toLowerCase()))) {
          return String(row[k] ?? '');
        }
      }
      return '';
    };

    const text = getVal(['السؤال', 'نص السؤال', 'question']);
    if (!text.trim()) continue;

    const rawType = getVal(['نوع', 'type']).trim().toLowerCase();
    const isTF = rawType.includes('صح') || rawType.includes('true') || rawType.includes('tf');
    const isShort = rawType.includes('مقالي') || rawType.includes('قصير') || rawType.includes('short');

    const opt1 = getVal(['الخيار 1', 'خيار 1', 'أ', 'option 1', 'opt1']);
    const opt2 = getVal(['الخيار 2', 'خيار 2', 'ب', 'option 2', 'opt2']);
    const opt3 = getVal(['الخيار 3', 'خيار 3', 'ج', 'option 3', 'opt3']);
    const opt4 = getVal(['الخيار 4', 'خيار 4', 'د', 'option 4', 'opt4']);
    const options = isTF
      ? ['صح', 'خطأ']
      : isShort
        ? []
        : [opt1, opt2, opt3, opt4].filter((o) => o !== '');

    const rawCorrect = getVal(['الإجابة الصحيحة', 'الاجابة الصحيحة', 'الإجابة', 'correct', 'answer']);
    const rawPoints = Number(getVal(['الدرجة', 'points', 'score']));
    const explanation = getVal(['التفسير', 'شرح', 'explanation']);

    questions.push({
      id: generateId('q'),
      type: isTF ? 'truefalse' : isShort ? 'short' : 'mcq',
      text, // Kept verbatim!
      options,
      correctAnswer: rawCorrect,
      points: Number.isFinite(rawPoints) && rawPoints > 0 ? rawPoints : 1,
      explanation: explanation || undefined,
    });
  }

  return questions;
}

/**
 * Parses verbatim pasted text blocks into questions without changing wording.
 * Supported format (separated by blank lines):
 *   السؤال كما هو تماماً
 *   - خيار 1
 *   - خيار 2
 *   - خيار 3
 *   * الإجابة: خيار 1
 */
export function parseVerbatimQuestionsText(rawText: string): Question[] {
  const blocks = rawText
    .replace(/\r\n/g, '\n')
    .split(/\n\s*\n+/)
    .map((b) => b.trim())
    .filter(Boolean);

  const questions: Question[] = [];

  for (const block of blocks) {
    const lines = block.split('\n').map((l) => l.trimEnd()).filter((l) => l.trim() !== '');
    if (lines.length === 0) continue;

    const text = lines[0]; // Exact verbatim first line
    const options: string[] = [];
    let correctAnswer = '';
    let explanation = '';

    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (/^(\*|✓|✔|الإجابة|الاجابة|الجواب|answer)/i.test(line)) {
        const cleaned = line
          .replace(/^(\*|✓|✔)\s*/, '')
          .replace(/^(الإجابة الصحيحة|الاجابة الصحيحة|الإجابة|الاجابة|الجواب|answer)\s*[:：\-]?\s*/i, '')
          .trim();
        correctAnswer = cleaned;
      } else if (/^(التفسير|الشرح|explanation)/i.test(line)) {
        explanation = line.replace(/^(التفسير|الشرح|explanation)\s*[:：\-]?\s*/i, '').trim();
      } else if (/^([-•*]|\d+[\)\.\-]|[أابجدهـ][\)\.\-])\s+/.test(line)) {
        options.push(line.replace(/^([-•*]|\d+[\)\.\-]|[أابجدهـ][\)\.\-])\s+/, ''));
      } else {
        options.push(line);
      }
    }

    const isTF = options.length === 2 && options.every((o) => o === 'صح' || o === 'خطأ');
    questions.push({
      id: generateId('q'),
      type: options.length === 0 ? 'short' : isTF ? 'truefalse' : 'mcq',
      text,
      options,
      correctAnswer: correctAnswer || options[0] || '',
      points: 1,
      explanation: explanation || undefined,
    });
  }

  return questions;
}

export function exportExamToJson(exam: Exam): void {
  const blob = new Blob([JSON.stringify(exam, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${exam.title.replace(/[^\u0600-\u06FFa-zA-Z0-9]+/g, '_')}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
