import { Question } from '../types/platform';

const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

/**
 * Normalizes Arabic & numeric answers for fair, accurate auto-grading:
 * - Converts Arabic-Indic digits (٠-٩) to Western (0-9)
 * - Strips tashkeel/diacritics & tatweel
 * - Normalizes alef forms (أ إ آ ٱ -> ا), ى -> ي, ة -> ه, ؤ -> و, ئ -> ي
 * - Strips punctuation/underscores and collapses whitespace
 */
export function normalizeArabicAnswer(raw: string): string {
  return String(raw ?? '')
    .trim()
    .replace(/[٠-٩]/g, (ch) => String(ARABIC_DIGITS.indexOf(ch)))
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[،؛:.!؟?()[\]{}"'«»_–—/\\]/g, ' ')
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .trim();
}

export function isQuestionAnswerCorrect(q: Question, rawGiven: string): boolean {
  const givenRaw = String(rawGiven ?? '').trim();
  if (!givenRaw) return false;

  // Open-ended / writing / drawing questions earn credit when the student writes a meaningful response
  if (q.isOpenEnded) {
    return givenRaw.length >= 2;
  }

  // Exact match for MCQ / True-False first
  if (q.type === 'mcq' || q.type === 'truefalse') {
    if (givenRaw === (q.correctAnswer ?? '').trim()) return true;
    const normGiven = normalizeArabicAnswer(givenRaw);
    return normGiven !== '' && normGiven === normalizeArabicAnswer(q.correctAnswer ?? '');
  }

  // Short-answer / fill-in-the-blank: check acceptedAnswers list + correctAnswer
  const normGiven = normalizeArabicAnswer(givenRaw);
  if (!normGiven) return false;

  const candidates = [q.correctAnswer, ...(q.acceptedAnswers ?? [])].filter(Boolean);
  for (const cand of candidates) {
    const normCand = normalizeArabicAnswer(cand);
    if (!normCand) continue;
    if (normGiven === normCand) return true;
    // Allow numeric formatting tolerance (e.g. "25103" vs "25,103" or "٢٥١٠٣")
    const strippedGiven = normGiven.replace(/[\s,]/g, '');
    const strippedCand = normCand.replace(/[\s,]/g, '');
    if (strippedGiven && strippedCand && strippedGiven === strippedCand) return true;
  }
  return false;
}

export interface GradedSectionSummary {
  section: string;
  sectionTitle: string;
  score: number;
  maxScore: number;
}

export function gradeQuestions(
  questions: Question[],
  answers: Record<string, string>
): {
  score: number;
  maxScore: number;
  percentage: number;
  sectionSummaries: GradedSectionSummary[];
  correctMap: Record<string, boolean>;
} {
  let score = 0;
  let maxScore = 0;
  const correctMap: Record<string, boolean> = {};
  const sectionOrder: string[] = [];
  const sectionTotals = new Map<string, GradedSectionSummary>();

  for (const q of questions) {
    const pts = Number(q.points) > 0 ? Number(q.points) : 1;
    maxScore += pts;
    const ok = isQuestionAnswerCorrect(q, answers[q.id] ?? '');
    correctMap[q.id] = ok;
    if (ok) score += pts;

    const secKey = q.section || 'السؤال الأول';
    if (!sectionTotals.has(secKey)) {
      sectionOrder.push(secKey);
      sectionTotals.set(secKey, {
        section: secKey,
        sectionTitle: q.sectionTitle || '',
        score: 0,
        maxScore: 0,
      });
    }
    const entry = sectionTotals.get(secKey)!;
    entry.maxScore += pts;
    if (ok) entry.score += pts;
  }

  const percentage = maxScore > 0 ? Math.round((score / maxScore) * 100) : 0;
  return {
    score,
    maxScore,
    percentage,
    sectionSummaries: sectionOrder.map((k) => sectionTotals.get(k)!),
    correctMap,
  };
}
