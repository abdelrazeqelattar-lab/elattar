import 'dotenv/config';
import express, { Request, Response } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import {
  StoreError,
  createAdminSession,
  findStudentByIdentityServer,
  generateServerId,
  getAdminAuthStatus,
  getAdminOverviewPayload,
  getEnvAdminPin,
  getPublicPlatformPayload,
  hashPin,
  isValidResourceCategory,
  isValidStudentStatus,
  loadDb,
  mutateDb,
  removeUploadedFileByUrl,
  resetDbToSeed,
  resolveUploadedFile,
  revokeAdminSession,
  sanitizeAvatarUrl,
  sanitizeExamForStorage,
  saveUploadedFile,
  stripAdminPin,
  validateExternalUrl,
  verifyAdminPassword,
  verifyAdminSession,
} from './server/platformStore';
import type { Exam, ExamAttempt, Grade, Student, Subject, SubjectResource, TeacherSettings } from './src/types/platform';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MAX_PDF_BASE64_LENGTH = 16 * 1024 * 1024; // ~12 MB raw PDF

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

let cachedAi: GoogleGenAI | null = null;
let cachedKey = '';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new HttpError(
      500,
      'مفتاح الذكاء الاصطناعي (GEMINI_API_KEY) غير مضبوط في لوحة الإعدادات (Settings > Secrets). يرجى إضافته لتفعيل التحويل التلقائي لملفات PDF.'
    );
  }
  if (!cachedAi || cachedKey !== apiKey) {
    cachedAi = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    cachedKey = apiKey;
  }
  return cachedAi;
}

const EXAM_CONVERSION_SCHEMA = {
  type: 'object',
  properties: {
    title: {
      type: 'string',
      description: 'عنوان الاختبار المستخرج كما ورد في الورقة أو مقترح بدقة من عنوان الملف.',
    },
    description: {
      type: 'string',
      description: 'وصف مختصر للاختبار أو تعليمات عامة وردت في الترويسة.',
    },
    durationMinutes: {
      type: 'number',
      description: 'زمن الاختبار بالدقائق كما ورد في الترويسة، أو 45 إذا لم يُذكر.',
    },
    questions: {
      type: 'array',
      description: 'قائمة جميع أسئلة الاختبار بالكامل وبنفس ترتيبها ونصها الأصلي دون حذف أي سؤال.',
      items: {
        type: 'object',
        properties: {
          type: {
            type: 'string',
            enum: ['mcq', 'truefalse', 'short'],
            description: 'نوع السؤال: mcq للاختيار من متعدد، truefalse للصح والخطأ، short للإجابة القصيرة أو المقالية أو الأكمل.',
          },
          text: {
            type: 'string',
            description: 'نص السؤال حرفياً كما ورد في ملف PDF دون اختصار أو تغيير.',
          },
          options: {
            type: 'array',
            items: { type: 'string' },
            description: 'خيارات الإجابة حرفياً لأسئلة mcq، أو ["صح", "خطأ"] لأسئلة truefalse، أو مصفوفة فارغة [] لأسئلة short.',
          },
          correctAnswer: {
            type: 'string',
            description: 'الإجابة الصحيحة الدقيقة. في mcq يجب أن تطابق أحد الخيارات حرفياً. في truefalse تكون "صح" أو "خطأ".',
          },
          points: {
            type: 'number',
            description: 'درجة السؤال (قيمة موجبة مثل 1 أو 0.5 أو 2).',
          },
          explanation: {
            type: 'string',
            description: 'توضيح مختصر للإجابة الصحيحة يظهر للطالب بعد التسليم.',
          },
          section: {
            type: 'string',
            description: 'اسم القسم الرئيسي إن وجد مثل: السؤال الأول، السؤال الثاني.',
          },
          sectionTitle: {
            type: 'string',
            description: 'عنوان القسم أو نص التوجيه الرئيسي مثل: اختر الإجابة الصحيحة، ضع علامة صح أو خطأ، الفهم القرائي.',
          },
          sectionPoints: {
            type: 'number',
            description: 'إجمالي درجات القسم الرئيسي إن ورد في الملف.',
          },
          subsection: {
            type: 'string',
            description: 'عنوان فرعي داخل القسم إن وجد مثل: (أ) الظاهرة الإملائية.',
          },
          displayNumber: {
            type: 'string',
            description: 'رقم السؤال كما يظهر في الورقة مثل: 1 أو 2 أو أ أو ب.',
          },
          passageTitle: {
            type: 'string',
            description: 'عنوان نص القراءة أو القطعة المرفقة بالسؤال الأول منها فقط إن وجدت.',
          },
          passage: {
            type: 'string',
            description: 'نص القراءة أو القطعة أو الأبيات الشعرية كاملة حرفياً عند وجودها.',
          },
          tableData: {
            type: 'object',
            description: 'جدول بيانات مرفق بالسؤال إن وجد.',
            properties: {
              title: { type: 'string' },
              headers: { type: 'array', items: { type: 'string' } },
              rows: {
                type: 'array',
                items: { type: 'array', items: { type: 'string' } },
              },
            },
          },
          acceptedAnswers: {
            type: 'array',
            items: { type: 'string' },
            description: 'صيغ إجابات بديلة صحيحة مقبولة لأسئلة الإجابة القصيرة (short).',
          },
          isOpenEnded: {
            type: 'boolean',
            description: 'true للأسئلة الإنشائية أو التعبير أو الأسئلة المفتوحة التي تحتمل أكثر من صياغة.',
          },
          placeholder: {
            type: 'string',
            description: 'نص إرشادي قصير داخل حقل الإجابة للأسئلة القصيرة.',
          },
          hint: {
            type: 'string',
            description: 'ملاحظة قصيرة أو تلميح ورد مع السؤال أو وصف شكل/رسم موجود في الورقة إن وجد.',
          },
        },
        required: ['type', 'text', 'options', 'correctAnswer', 'points'],
      },
    },
  },
  required: ['title', 'description', 'durationMinutes', 'questions'],
};

const SYSTEM_INSTRUCTION = `أنت خبير متخصص في رقمنة وتحويل أوراق الاختبارات المدرسية السعودية والعربية من ملفات PDF إلى اختبارات إلكترونية تفاعلية مطابقة تماماً للورقة الأصلية.

قواعد صارمة جداً:
1. استخرج جميع الأسئلة الموجودة في جميع صفحات ملف PDF حرفياً وبالكامل وبنفس ترتيبها وترقيمها، ولا تحذف أو تختصر أو تدمج أي سؤال أبداً.
2. حافظ على تقسيم الورقة الرسمي:
   - section: مثل "السؤال الأول" / "السؤال الثاني" / "السؤال الثالث"
   - sectionTitle: عنوان/توجيه القسم كما ورد
   - sectionPoints: مجموع درجات القسم إن ذُكر
   - subsection: العنوان الفرعي إن وجد
   - displayNumber: رقم أو حرف الفقرة كما في الملف
3. نصوص القراءة والقطع والأبيات الشعرية: انسخها حرفياً وكاملة في حقل passage (وpassageTitle للعنوان) في أول سؤال تابع لها فقط، ولا تكررها في الأسئلة التالية من نفس المجموعة.
4. الجداول: إذا احتوى السؤال على جدول بيانات أو مقارنة، انقله كاملاً في tableData (headers و rows).
5. الرسوم والأشكال البيانية أو الهندسية: صف ما يحتويه الرسم بدقة داخل نص السؤال أو في hint لكي يتمكن الطالب من الإجابة إن لم تكن الصورة مستخرجة، وتجنب حذف السؤال.
6. أنواع الأسئلة:
   - اختيار من متعدد: type = "mcq"، وانسخ كل الخيارات حرفياً في options، وحدد الإجابة الصحيحة في correctAnswer بحيث تطابق نص أحد الخيارات حرفياً.
   - صح أو خطأ: type = "truefalse"، واجعل options = ["صح", "خطأ"]، واجعل correctAnswer إما "صح" أو "خطأ".
   - أكمل / علل / أجب / اكتب / احسب / عرّف / مقالي: type = "short"، واجعل options = []، واكتب الإجابة النموذجية في correctAnswer وأضف الصيغ البديلة الصحيحة في acceptedAnswers، واجعل isOpenEnded = true إذا كان السؤال مفتوحاً أو تعبيراً.
7. الدرجات (points): إذا ذُكرت درجة كل سؤال استخدمها، وإن ذُكر مجموع القسم فقط وزّعها بالتساوي على أسئلة القسم.
8. التوضيح (explanation): اكتب شرحاً عربياً مختصراً ودقيقاً يبرر الإجابة الصحيحة ليظهر للطالب بعد التسليم.
9. أعد JSON صالحاً فقط مطابقاً للبنية المطلوبة.`;

interface RawTableData {
  title?: unknown;
  headers?: unknown;
  rows?: unknown;
}

interface RawQuestion {
  type?: unknown;
  text?: unknown;
  options?: unknown;
  correctAnswer?: unknown;
  points?: unknown;
  explanation?: unknown;
  section?: unknown;
  sectionTitle?: unknown;
  sectionPoints?: unknown;
  subsection?: unknown;
  displayNumber?: unknown;
  passageTitle?: unknown;
  passage?: unknown;
  tableData?: RawTableData;
  acceptedAnswers?: unknown;
  isOpenEnded?: unknown;
  placeholder?: unknown;
  hint?: unknown;
}

function asNonEmptyString(val: unknown): string | undefined {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  return trimmed ? trimmed : undefined;
}

function normalizeTrueFalseAnswer(val: string): 'صح' | 'خطأ' {
  const cleaned = val.trim().replace(/[()[\]{}.،!]/g, '');
  if (/خطأ|خطا|غلط|false|no|لا|×|✗|✘/i.test(cleaned)) {
    return 'خطأ';
  }
  return 'صح';
}

function normalizeQuestion(raw: RawQuestion, index: number, batchId: string) {
  const text = asNonEmptyString(raw.text);
  if (!text) return null;

  let type: 'mcq' | 'truefalse' | 'short' = 'short';
  if (raw.type === 'mcq' || raw.type === 'truefalse' || raw.type === 'short') {
    type = raw.type;
  }

  let options: string[] = [];
  if (Array.isArray(raw.options)) {
    options = raw.options
      .map((o) => (typeof o === 'string' ? o.trim() : String(o ?? '').trim()))
      .filter((o) => o.length > 0);
  }

  let correctAnswer = typeof raw.correctAnswer === 'string' ? raw.correctAnswer.trim() : '';

  if (type === 'truefalse') {
    options = ['صح', 'خطأ'];
    correctAnswer = normalizeTrueFalseAnswer(correctAnswer);
  } else if (type === 'mcq') {
    if (options.length < 2) {
      type = 'short';
      options = [];
    } else if (!options.includes(correctAnswer)) {
      const normalizedCorrect = correctAnswer.replace(/\s+/g, ' ').trim();
      const matched = options.find(
        (opt) => opt.replace(/\s+/g, ' ').trim() === normalizedCorrect
      );
      if (matched) {
        correctAnswer = matched;
      } else {
        const partial = options.find(
          (opt) =>
            normalizedCorrect &&
            (opt.includes(normalizedCorrect) || normalizedCorrect.includes(opt))
        );
        correctAnswer = partial ?? options[0];
      }
    }
  } else {
    options = [];
  }

  const rawPoints = Number(raw.points);
  const points = Number.isFinite(rawPoints) && rawPoints > 0 ? Math.round(rawPoints * 100) / 100 : 1;

  const normalized: Record<string, unknown> = {
    id: `q_pdf_${batchId}_${index + 1}`,
    type,
    text,
    options,
    correctAnswer,
    points,
  };

  const optionalStrings: Array<[keyof RawQuestion, string | undefined]> = [
    ['explanation', asNonEmptyString(raw.explanation)],
    ['section', asNonEmptyString(raw.section)],
    ['sectionTitle', asNonEmptyString(raw.sectionTitle)],
    ['subsection', asNonEmptyString(raw.subsection)],
    ['displayNumber', asNonEmptyString(raw.displayNumber)],
    ['passageTitle', asNonEmptyString(raw.passageTitle)],
    ['passage', asNonEmptyString(raw.passage)],
    ['placeholder', asNonEmptyString(raw.placeholder)],
    ['hint', asNonEmptyString(raw.hint)],
  ];
  for (const [key, value] of optionalStrings) {
    if (value) normalized[key] = value;
  }

  const sectionPoints = Number(raw.sectionPoints);
  if (Number.isFinite(sectionPoints) && sectionPoints > 0) {
    normalized.sectionPoints = sectionPoints;
  }

  if (Array.isArray(raw.acceptedAnswers)) {
    const accepted = raw.acceptedAnswers
      .map((a) => (typeof a === 'string' ? a.trim() : ''))
      .filter(Boolean);
    if (accepted.length > 0) normalized.acceptedAnswers = accepted;
  }

  if (raw.isOpenEnded === true) {
    normalized.isOpenEnded = true;
  }

  if (raw.tableData && Array.isArray(raw.tableData.headers) && Array.isArray(raw.tableData.rows)) {
    const headers = raw.tableData.headers
      .map((h) => (typeof h === 'string' ? h.trim() : String(h ?? '').trim()))
      .filter(Boolean);
    const rows = raw.tableData.rows
      .filter((r) => Array.isArray(r))
      .map((r) => r.map((cell) => (typeof cell === 'string' ? cell.trim() : String(cell ?? '').trim())));
    if (headers.length > 0 && rows.length > 0) {
      normalized.tableData = {
        ...(asNonEmptyString(raw.tableData.title) ? { title: asNonEmptyString(raw.tableData.title) } : {}),
        headers,
        rows,
      };
    }
  }

  return normalized;
}

function parseJsonResponse(rawText: string): Record<string, unknown> {
  const trimmed = rawText.trim();
  const withoutFences = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(withoutFences) as Record<string, unknown>;
  } catch {
    const firstBrace = withoutFences.indexOf('{');
    const lastBrace = withoutFences.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(withoutFences.slice(firstBrace, lastBrace + 1)) as Record<string, unknown>;
    }
    throw new Error('INVALID_JSON_OUTPUT');
  }
}

function extractErrorDetails(err: unknown): { status: number; message: string } {
  if (err instanceof HttpError) {
    return { status: err.status, message: err.message };
  }
  const msg = err instanceof Error ? err.message : String(err ?? '');
  const lower = msg.toLowerCase();
  const statusFromErr =
    typeof (err as { status?: unknown })?.status === 'number'
      ? ((err as { status: number }).status)
      : undefined;

  if (
    statusFromErr === 403 ||
    lower.includes('permission_denied') ||
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid')
  ) {
    return {
      status: 403,
      message:
        'تعذر التحقق من مفتاح GEMINI_API_KEY. يرجى مراجعة المفتاح في إعدادات الأسرار (Settings > Secrets).',
    };
  }
  if (statusFromErr === 429 || lower.includes('resource_exhausted') || lower.includes('quota')) {
    return {
      status: 429,
      message:
        'تم تجاوز الحد المؤقت لطلبات تحويل PDF. يرجى الانتظار دقيقة والمحاولة مرة أخرى، أو التحقق من باقة المفتاح في Settings > Secrets.',
    };
  }
  if (msg === 'INVALID_JSON_OUTPUT') {
    return {
      status: 502,
      message: 'أعاد محرك التحويل صيغة غير مكتملة. حاول رفع ملف PDF أوضح أو عدد صفحات أقل.',
    };
  }
  return {
    status: statusFromErr && statusFromErr >= 400 && statusFromErr < 600 ? statusFromErr : 500,
    message: msg
      ? `تعذر تحويل ملف PDF حالياً: ${msg}`
      : 'حدث خطأ غير متوقع أثناء تحويل ملف PDF إلى اختبار تفاعلي.',
  };
}

interface ConvertedExamPayload {
  title: string;
  description: string;
  durationMinutes: number;
  questions: Array<Record<string, unknown>>;
}

const LOCAL_EXAMS_DIR = path.resolve(__dirname, 'public', 'assets', 'exams');
const PDF_CACHE_DIR = path.resolve(__dirname, 'data', 'converted_pdf_cache');
const inFlightLocalConversions = new Map<string, Promise<ConvertedExamPayload>>();

async function convertPdfBase64ToExam(params: {
  cleanBase64: string;
  fileName: string;
  defaultTitle?: string;
  gradeName?: string;
  subjectName?: string;
}): Promise<ConvertedExamPayload> {
  const { cleanBase64, fileName, defaultTitle, gradeName, subjectName } = params;

  const safeFileName = fileName.slice(0, 120);
  const contextLines: string[] = [`اسم الملف المرفوع: ${safeFileName}`];
  if (gradeName?.trim()) {
    contextLines.push(`الصف الدراسي: ${gradeName.trim()}`);
  }
  if (subjectName?.trim()) {
    contextLines.push(`المادة الدراسية: ${subjectName.trim()}`);
  }
  if (defaultTitle?.trim()) {
    contextLines.push(`العنوان المقترح: ${defaultTitle.trim()}`);
  }

  const prompt = [
    ...contextLines,
    '',
    'قم بقراءة جميع صفحات ملف PDF المرفق وحوّل الاختبار كاملاً إلى اختبار إلكتروني تفاعلي بنفس صيغة وأسئلة وخيارات وأقسام الورقة الأصلية دون حذف أي سؤال.',
    'أدرج الإجابة الصحيحة والتوضيح المختصر لكل سؤال بدقة، واستخرج أي قطع قرائية أو جداول بيانات كاملة.',
  ].join('\n');

  const ai = getGeminiClient();

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    store: false,
    system_instruction: SYSTEM_INSTRUCTION,
    input: [
      {
        type: 'document',
        mime_type: 'application/pdf',
        data: cleanBase64,
      },
      {
        type: 'text',
        text: prompt,
      },
    ],
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: EXAM_CONVERSION_SCHEMA,
    },
  });

  const outputText = interaction.output_text?.trim();
  if (!outputText) {
    throw new HttpError(502, 'لم يُرجع محرك التحويل أي أسئلة من ملف PDF. تأكد من أن الملف واضح وقابل للقراءة.');
  }

  const parsed = parseJsonResponse(outputText);
  const rawQuestions = Array.isArray(parsed.questions) ? (parsed.questions as RawQuestion[]) : [];
  const batchId = Date.now().toString(36);
  const questions = rawQuestions
    .map((q, idx) => normalizeQuestion(q, idx, batchId))
    .filter((q): q is Record<string, unknown> => q !== null);

  if (questions.length === 0) {
    throw new HttpError(
      422,
      'لم يتم العثور على أسئلة واضحة داخل ملف PDF المرفق. يرجى التأكد من أن الملف يحتوي على اختبار واضح.'
    );
  }

  const fallbackTitle = safeFileName.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim();
  const title =
    asNonEmptyString(parsed.title) || asNonEmptyString(defaultTitle) || fallbackTitle || 'اختبار محوّل من PDF';
  const description =
    asNonEmptyString(parsed.description) || `اختبار تفاعلي تم تحويله تلقائياً من ملف ${safeFileName}`;
  const rawDuration = Number(parsed.durationMinutes);
  const durationMinutes =
    Number.isFinite(rawDuration) && rawDuration >= 5 && rawDuration <= 240 ? Math.round(rawDuration) : 45;

  return {
    title,
    description,
    durationMinutes,
    questions,
  };
}

function readCachedLocalExam(safeName: string): ConvertedExamPayload | null {
  try {
    const cacheFile = path.join(PDF_CACHE_DIR, `${safeName}.json`);
    if (!fs.existsSync(cacheFile)) return null;
    const parsed = JSON.parse(fs.readFileSync(cacheFile, 'utf8')) as ConvertedExamPayload;
    if (Array.isArray(parsed?.questions) && parsed.questions.length > 0) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function writeCachedLocalExam(safeName: string, payload: ConvertedExamPayload): void {
  try {
    fs.mkdirSync(PDF_CACHE_DIR, { recursive: true });
    const cacheFile = path.join(PDF_CACHE_DIR, `${safeName}.json`);
    fs.writeFileSync(cacheFile, JSON.stringify(payload, null, 2), 'utf8');
  } catch (err) {
    console.warn('[pdf-cache] could not persist cache:', err);
  }
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string') return null;
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

const loginFailures = new Map<string, { count: number; resetAt: number }>();

function checkLoginRateLimit(ip: string): void {
  const now = Date.now();
  const entry = loginFailures.get(ip);
  if (!entry || entry.resetAt <= now) return;
  if (entry.count >= 12) {
    throw new HttpError(429, 'تم تجاوز عدد محاولات الدخول. يرجى الانتظار بضع دقائق والمحاولة مجدداً.');
  }
}

function recordLoginFailure(ip: string): void {
  const now = Date.now();
  const entry = loginFailures.get(ip);
  if (!entry || entry.resetAt <= now) {
    loginFailures.set(ip, { count: 1, resetAt: now + 10 * 60 * 1000 });
  } else {
    entry.count += 1;
  }
}

function requireAdmin(req: Request, res: Response, next: () => void): void {
  const token = extractBearerToken(req);
  if (!verifyAdminSession(token)) {
    res.status(401).json({ error: 'يجب تسجيل الدخول كمسؤول (الأدمن) لإجراء هذا التعديل.' });
    return;
  }
  next();
}

function sendRouteError(res: Response, err: unknown, fallbackMessage: string): void {
  if (err instanceof HttpError || err instanceof StoreError) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  console.error('[api error]', err);
  res.status(500).json({ error: fallbackMessage });
}

async function startServer() {
  // Initialize persistent DB on boot so it is always ready
  loadDb();

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '24mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  // ==================== Public Platform Data ====================
  app.get('/api/platform', (_req: Request, res: Response) => {
    try {
      res.setHeader('Cache-Control', 'no-store');
      res.json(getPublicPlatformPayload());
    } catch (err) {
      sendRouteError(res, err, 'تعذر تحميل بيانات المنصة.');
    }
  });

  // ==================== Student Registration & Live Status ====================
  app.post('/api/students/register', (req: Request, res: Response) => {
    try {
      const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
      const parentPhone = typeof req.body?.parentPhone === 'string' ? req.body.parentPhone.trim() : '';
      const gradeId = typeof req.body?.gradeId === 'string' ? req.body.gradeId.trim() : '';

      if (name.length < 3 || name.length > 120) {
        throw new StoreError(400, 'يرجى إدخال اسم الطالب الثلاثي بشكل صحيح.');
      }
      if (parentPhone.replace(/\D/g, '').length < 8) {
        throw new StoreError(400, 'يرجى إدخال رقم واتساب ولي الأمر بشكل صحيح.');
      }

      const result = mutateDb((db) => {
        const hasValidGrade = Boolean(gradeId) && db.grades.some((g) => g.id === gradeId);
        const nowIso = new Date().toISOString();

        const existing = findStudentByIdentityServer(db.students, name, parentPhone);
        if (existing) {
          if (hasValidGrade) existing.gradeId = gradeId;
          existing.parentPhone = parentPhone;
          existing.lastSeenAt = nowIso;
          const stuAttempts = db.attempts.filter((a) => a.studentId === existing.id);
          return { student: { ...existing }, isExisting: true, attempts: stuAttempts };
        }

        const initialStatus = db.settings.requireAdminApproval ? 'pending' : 'approved';
        const newStudent: Student = {
          id: generateServerId('stu'),
          name,
          parentPhone,
          gradeId: hasValidGrade ? gradeId : '',
          status: initialStatus,
          createdAt: nowIso,
          lastSeenAt: nowIso,
        };
        db.students.unshift(newStudent);
        return { student: newStudent, isExisting: false, attempts: [] as ExamAttempt[] };
      });

      res.json(result);
    } catch (err) {
      sendRouteError(res, err, 'تعذر تسجيل بيانات الطالب حالياً.');
    }
  });

  app.post('/api/students/grade', (req: Request, res: Response) => {
    try {
      const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
      const parentPhone = typeof req.body?.parentPhone === 'string' ? req.body.parentPhone.trim() : '';
      const gradeId = typeof req.body?.gradeId === 'string' ? req.body.gradeId.trim() : '';
      if (!name || !parentPhone || !gradeId) {
        throw new StoreError(400, 'بيانات تحديث الصف غير مكتملة.');
      }

      const student = mutateDb((db) => {
        if (!db.grades.some((g) => g.id === gradeId)) {
          throw new StoreError(404, 'الصف الدراسي غير موجود.');
        }
        const existing = findStudentByIdentityServer(db.students, name, parentPhone);
        if (!existing) {
          throw new StoreError(404, 'لم يتم العثور على سجل الطالب.');
        }
        existing.gradeId = gradeId;
        existing.lastSeenAt = new Date().toISOString();
        return { ...existing };
      });

      res.json({ student });
    } catch (err) {
      sendRouteError(res, err, 'تعذر تحديث الصف الدراسي.');
    }
  });

  app.post('/api/students/status', (req: Request, res: Response) => {
    try {
      const id = typeof req.body?.id === 'string' ? req.body.id.trim() : '';
      const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
      const parentPhone = typeof req.body?.parentPhone === 'string' ? req.body.parentPhone.trim() : '';

      const db = loadDb();
      let matched = name && parentPhone ? findStudentByIdentityServer(db.students, name, parentPhone) : undefined;

      if (!matched && id && !name && !parentPhone) {
        // Require identity fields to avoid blind ID enumeration
        throw new StoreError(400, 'يرجى إرسال الاسم ورقم الجوال للتحقق من حالة الحساب.');
      }

      if (matched && id && matched.status !== 'approved') {
        const byId = db.students.find((s) => s.id === id);
        if (byId && byId.status === 'approved' && findStudentByIdentityServer([byId], name, parentPhone)) {
          matched = byId;
        }
      }

      res.setHeader('Cache-Control', 'no-store');
      if (!matched) {
        res.json({ found: false, requireAdminApproval: db.settings.requireAdminApproval });
        return;
      }

      const attempts = db.attempts.filter((a) => a.studentId === matched!.id);
      res.json({
        found: true,
        status: matched.status,
        student: matched,
        attempts,
        requireAdminApproval: db.settings.requireAdminApproval,
      });
    } catch (err) {
      sendRouteError(res, err, 'تعذر التحقق من حالة الحساب.');
    }
  });

  app.post('/api/attempts', (req: Request, res: Response) => {
    try {
      const body = req.body ?? {};
      const studentId = typeof body.studentId === 'string' ? body.studentId.trim() : '';
      const examId = typeof body.examId === 'string' ? body.examId.trim() : '';
      if (!examId) {
        throw new StoreError(400, 'بيانات المحاولة غير مكتملة.');
      }

      const attempt = mutateDb((db) => {
        const student = studentId ? db.students.find((s) => s.id === studentId) : undefined;
        if (db.settings.requireAdminApproval && (!student || student.status !== 'approved')) {
          throw new StoreError(403, 'لا يمكن حفظ النتيجة قبل موافقة الأدمن على حساب الطالب.');
        }

        const score = Number(body.score);
        const maxScore = Number(body.maxScore);
        const percentage = Number(body.percentage);
        const durationSeconds = Number(body.durationSeconds);

        const saved: ExamAttempt = {
          id: typeof body.id === 'string' && body.id.trim() ? body.id.trim() : generateServerId('att'),
          studentId: student?.id ?? studentId,
          studentName: String(student?.name ?? body.studentName ?? '').slice(0, 120),
          parentPhone: String(student?.parentPhone ?? body.parentPhone ?? '').slice(0, 40),
          gradeId: String(body.gradeId ?? student?.gradeId ?? ''),
          subjectId: String(body.subjectId ?? ''),
          examId,
          examTitle: String(body.examTitle ?? '').slice(0, 200),
          answers: body.answers && typeof body.answers === 'object' ? (body.answers as Record<string, string>) : {},
          score: Number.isFinite(score) ? Math.max(0, Math.round(score * 100) / 100) : 0,
          maxScore: Number.isFinite(maxScore) ? Math.max(0, Math.round(maxScore * 100) / 100) : 0,
          percentage: Number.isFinite(percentage) ? Math.max(0, Math.min(100, Math.round(percentage))) : 0,
          durationSeconds: Number.isFinite(durationSeconds) ? Math.max(0, Math.round(durationSeconds)) : 0,
          submittedAt: typeof body.submittedAt === 'string' ? body.submittedAt : new Date().toISOString(),
        };

        db.attempts.unshift(saved);
        return saved;
      });

      res.json({ attempt });
    } catch (err) {
      sendRouteError(res, err, 'تعذر حفظ نتيجة الاختبار على الخادم.');
    }
  });

  // Allow persisting auto-converted local PDF questions only when exam is currently PDF-only
  app.post('/api/exams/:id/converted-questions', (req: Request, res: Response) => {
    try {
      const examId = String(req.params.id ?? '').trim();
      const questions = Array.isArray(req.body?.questions) ? req.body.questions : [];
      if (!examId || questions.length === 0) {
        throw new StoreError(400, 'بيانات الأسئلة المحوّلة غير صالحة.');
      }

      const updated = mutateDb((db) => {
        const exam = db.exams.find((e) => e.id === examId);
        if (!exam) return false;
        if (!exam.pdfDataUrl?.startsWith('/assets/exams/')) return false;
        if (exam.questions.length > 0) return false;
        exam.questions = questions;
        return true;
      });

      res.json({ ok: updated });
    } catch (err) {
      sendRouteError(res, err, 'تعذر حفظ الأسئلة المحوّلة.');
    }
  });

  // ==================== Uploaded Resource Serving ====================
  app.get('/api/uploads/:filename', (req: Request, res: Response) => {
    try {
      const rawName = String(req.params.filename ?? '');
      const { fullPath, mime, inline } = resolveUploadedFile(rawName);
      res.setHeader('Content-Type', mime);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Disposition', `${inline ? 'inline' : 'attachment'}; filename="${rawName}"`);
      res.sendFile(fullPath);
    } catch (err) {
      sendRouteError(res, err, 'تعذر فتح الملف.');
    }
  });

  // ==================== Admin Auth ====================
  app.get('/api/admin/status', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(getAdminAuthStatus());
  });

  app.post('/api/admin/setup-pin', (req: Request, res: Response) => {
    try {
      if (getEnvAdminPin()) {
        throw new StoreError(400, 'كلمة مرور الأدمن مضبوطة بالفعل في إعدادات البيئة (ADMIN_PIN).');
      }
      const pin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
      if (pin.length < 4 || pin.length > 64) {
        throw new StoreError(400, 'يرجى اختيار كلمة مرور مكونة من 4 إلى 64 حرفاً أو رقماً.');
      }

      const token = mutateDb((db) => {
        if (db.adminPinHash) {
          throw new StoreError(409, 'تم إعداد كلمة مرور الأدمن مسبقاً. يرجى تسجيل الدخول بها.');
        }
        db.adminPinHash = hashPin(pin);
        return createAdminSession();
      });

      res.json({ token });
    } catch (err) {
      sendRouteError(res, err, 'تعذر إعداد كلمة مرور الأدمن.');
    }
  });

  app.post('/api/admin/login', (req: Request, res: Response) => {
    try {
      const ip = req.ip || req.socket.remoteAddress || 'unknown';
      checkLoginRateLimit(ip);
      const pin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
      const authStatus = getAdminAuthStatus();
      if (!authStatus.configured) {
        throw new StoreError(409, 'يرجى إعداد كلمة مرور الأدمن أولاً.');
      }
      if (!verifyAdminPassword(pin)) {
        recordLoginFailure(ip);
        throw new StoreError(401, 'كلمة المرور غير صحيحة. حاول مرة أخرى.');
      }
      loginFailures.delete(ip);
      const token = createAdminSession();
      res.json({ token });
    } catch (err) {
      sendRouteError(res, err, 'تعذر تسجيل الدخول.');
    }
  });

  app.post('/api/admin/logout', (req: Request, res: Response) => {
    revokeAdminSession(extractBearerToken(req));
    res.json({ ok: true });
  });

  // ==================== Protected Admin Endpoints ====================
  app.get('/api/admin/overview', requireAdmin, (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(getAdminOverviewPayload());
  });

  app.patch('/api/admin/students/:id/status', requireAdmin, (req: Request, res: Response) => {
    try {
      const id = String(req.params.id ?? '').trim();
      const status = req.body?.status;
      if (!isValidStudentStatus(status)) {
        throw new StoreError(400, 'حالة الطالب غير صالحة.');
      }
      const student = mutateDb((db) => {
        const found = db.students.find((s) => s.id === id);
        if (!found) throw new StoreError(404, 'الطالب غير موجود.');
        found.status = status;
        return { ...found };
      });
      res.json({ student });
    } catch (err) {
      sendRouteError(res, err, 'تعذر تحديث حالة الطالب.');
    }
  });

  app.post('/api/admin/students/approve-all', requireAdmin, (_req: Request, res: Response) => {
    try {
      const approved = mutateDb((db) => {
        const list: Student[] = [];
        for (const s of db.students) {
          if (s.status === 'pending') {
            s.status = 'approved';
            list.push({ ...s });
          }
        }
        return list;
      });
      res.json({ approved });
    } catch (err) {
      sendRouteError(res, err, 'تعذر الموافقة على الطلبات.');
    }
  });

  app.post('/api/admin/students', requireAdmin, (req: Request, res: Response) => {
    try {
      const body = req.body ?? {};
      const name = typeof body.name === 'string' ? body.name.trim() : '';
      if (!name) throw new StoreError(400, 'يرجى إدخال اسم الطالب.');
      const student = mutateDb((db) => {
        const payload: Student = {
          id: typeof body.id === 'string' && body.id.trim() ? body.id.trim() : generateServerId('stu'),
          name: name.slice(0, 120),
          parentPhone: String(body.parentPhone ?? '').trim().slice(0, 40),
          gradeId: String(body.gradeId ?? db.grades[0]?.id ?? ''),
          status: isValidStudentStatus(body.status) ? body.status : 'approved',
          notes: String(body.notes ?? '').trim().slice(0, 500),
          createdAt: typeof body.createdAt === 'string' ? body.createdAt : new Date().toISOString(),
        };
        const idx = db.students.findIndex((s) => s.id === payload.id);
        if (idx >= 0) {
          db.students[idx] = payload;
        } else {
          db.students.unshift(payload);
        }
        return payload;
      });
      res.json({ student });
    } catch (err) {
      sendRouteError(res, err, 'تعذر حفظ بيانات الطالب.');
    }
  });

  app.post('/api/admin/students/import', requireAdmin, (req: Request, res: Response) => {
    try {
      const rawList = Array.isArray(req.body?.students) ? req.body.students : [];
      if (rawList.length === 0) throw new StoreError(400, 'لا يوجد طلاب للاستيراد.');
      const result = mutateDb((db) => {
        const clean: Student[] = rawList
          .filter((s: unknown): s is Partial<Student> => Boolean(s && typeof s === 'object'))
          .filter((s: Partial<Student>) => typeof s.name === 'string' && s.name.trim().length > 0)
          .map((s: Partial<Student>) => ({
            id: typeof s.id === 'string' && s.id.trim() ? s.id.trim() : generateServerId('stu'),
            name: String(s.name).trim().slice(0, 120),
            parentPhone: String(s.parentPhone ?? '').trim().slice(0, 40),
            gradeId: String(s.gradeId ?? db.grades[0]?.id ?? ''),
            status: isValidStudentStatus(s.status) ? s.status : 'approved',
            notes: String(s.notes ?? '').trim().slice(0, 500),
            createdAt: typeof s.createdAt === 'string' ? s.createdAt : new Date().toISOString(),
          }));
        db.students = [...clean, ...db.students];
        return { added: clean.length, students: db.students };
      });
      res.json(result);
    } catch (err) {
      sendRouteError(res, err, 'تعذر استيراد قائمة الطلاب.');
    }
  });

  app.delete('/api/admin/students/:id', requireAdmin, (req: Request, res: Response) => {
    try {
      const id = String(req.params.id ?? '').trim();
      mutateDb((db) => {
        db.students = db.students.filter((s) => s.id !== id);
        db.attempts = db.attempts.filter((a) => a.studentId !== id);
      });
      res.json({ ok: true });
    } catch (err) {
      sendRouteError(res, err, 'تعذر حذف الطالب.');
    }
  });

  app.put('/api/admin/grades', requireAdmin, (req: Request, res: Response) => {
    try {
      const rawGrades = Array.isArray(req.body?.grades) ? (req.body.grades as Grade[]) : [];
      if (rawGrades.length === 0) throw new StoreError(400, 'يجب وجود صف دراسي واحد على الأقل.');
      const grades = mutateDb((db) => {
        db.grades = rawGrades;
        return db.grades;
      });
      res.json({ grades });
    } catch (err) {
      sendRouteError(res, err, 'تعذر حفظ الصفوف الدراسية.');
    }
  });

  app.put('/api/admin/subjects', requireAdmin, (req: Request, res: Response) => {
    try {
      const rawSubjects = Array.isArray(req.body?.subjects) ? (req.body.subjects as Subject[]) : [];
      if (rawSubjects.length === 0) throw new StoreError(400, 'يجب وجود مادة دراسية واحدة على الأقل.');
      const subjects = mutateDb((db) => {
        db.subjects = rawSubjects;
        return db.subjects;
      });
      res.json({ subjects });
    } catch (err) {
      sendRouteError(res, err, 'تعذر حفظ المواد الدراسية.');
    }
  });

  app.post('/api/admin/exams', requireAdmin, (req: Request, res: Response) => {
    try {
      const raw = req.body as Exam;
      if (!raw?.title?.trim()) throw new StoreError(400, 'يرجى إدخال عنوان الاختبار.');
      const saved = sanitizeExamForStorage(raw);
      mutateDb((db) => {
        const idx = db.exams.findIndex((e) => e.id === saved.id);
        if (idx >= 0) {
          db.exams[idx] = saved;
        } else {
          db.exams.unshift(saved);
        }
      });
      res.json({ exam: saved });
    } catch (err) {
      sendRouteError(res, err, 'تعذر حفظ الاختبار.');
    }
  });

  app.post('/api/admin/exams/bulk-toggle', requireAdmin, (req: Request, res: Response) => {
    try {
      const gradeId = String(req.body?.gradeId ?? 'all');
      const subjectId = String(req.body?.subjectId ?? 'all');
      const isActive = Boolean(req.body?.isActive);
      const exams = mutateDb((db) => {
        db.exams = db.exams.map((ex) => {
          const matchG = gradeId === 'all' || ex.gradeId === gradeId;
          const matchS = subjectId === 'all' || ex.subjectId === subjectId;
          return matchG && matchS ? { ...ex, isActive } : ex;
        });
        return db.exams;
      });
      res.json({ exams });
    } catch (err) {
      sendRouteError(res, err, 'تعذر تحديث حالة الاختبارات.');
    }
  });

  app.delete('/api/admin/exams/:id', requireAdmin, (req: Request, res: Response) => {
    try {
      const id = String(req.params.id ?? '').trim();
      const removed = mutateDb((db) => {
        const target = db.exams.find((e) => e.id === id);
        db.exams = db.exams.filter((e) => e.id !== id);
        return target;
      });
      if (removed?.pdfDataUrl?.startsWith('/api/uploads/')) {
        removeUploadedFileByUrl(removed.pdfDataUrl);
      }
      res.json({ ok: true });
    } catch (err) {
      sendRouteError(res, err, 'تعذر حذف الاختبار.');
    }
  });

  app.post('/api/admin/resources', requireAdmin, (req: Request, res: Response) => {
    try {
      const body = req.body ?? {};
      const gradeId = String(body.gradeId ?? '').trim();
      const subjectId = String(body.subjectId ?? '').trim();
      const category = body.category;
      const title = String(body.title ?? '').trim().slice(0, 200);
      const description = typeof body.description === 'string' ? body.description.trim().slice(0, 500) : undefined;
      const content = typeof body.content === 'string' ? body.content.trim().slice(0, 20000) : undefined;
      const externalUrl = validateExternalUrl(body.externalUrl);

      if (!gradeId || !subjectId) {
        throw new StoreError(400, 'يرجى تحديد الصف والمادة الدراسية.');
      }
      if (!isValidResourceCategory(category)) {
        throw new StoreError(400, 'نوع المحتوى غير صالح.');
      }
      if (!title) {
        throw new StoreError(400, 'يرجى إدخال عنوان الملف أو الملخص.');
      }

      let fileInfo: { fileUrl: string; fileName: string; mimeType: string; fileSize: number } | undefined;
      if (typeof body.fileDataUrl === 'string' && body.fileDataUrl.trim()) {
        fileInfo = saveUploadedFile({
          fileName: typeof body.fileName === 'string' ? body.fileName : 'resource.pdf',
          fileDataUrl: body.fileDataUrl,
        });
      }

      if (!fileInfo && !content && !externalUrl) {
        throw new StoreError(400, 'يرجى إرفاق ملف أو كتابة نص الملخص أو إضافة رابط.');
      }

      const resource: SubjectResource = {
        id: generateServerId('res'),
        gradeId,
        subjectId,
        category,
        title,
        ...(description ? { description } : {}),
        ...(content ? { content } : {}),
        ...(externalUrl ? { externalUrl } : {}),
        ...(fileInfo ?? {}),
        createdAt: new Date().toISOString(),
      };

      mutateDb((db) => {
        db.resources.unshift(resource);
      });

      res.json({ resource });
    } catch (err) {
      sendRouteError(res, err, 'تعذر حفظ المحتوى التعليمي.');
    }
  });

  app.delete('/api/admin/resources/:id', requireAdmin, (req: Request, res: Response) => {
    try {
      const id = String(req.params.id ?? '').trim();
      const removed = mutateDb((db) => {
        const target = db.resources.find((r) => r.id === id);
        db.resources = db.resources.filter((r) => r.id !== id);
        return target;
      });
      if (removed?.fileUrl) {
        removeUploadedFileByUrl(removed.fileUrl);
      }
      res.json({ ok: true });
    } catch (err) {
      sendRouteError(res, err, 'تعذر حذف المحتوى.');
    }
  });

  app.put('/api/admin/settings', requireAdmin, (req: Request, res: Response) => {
    try {
      const body = req.body ?? {};
      const newAdminPin = typeof body.newAdminPin === 'string' ? body.newAdminPin.trim() : '';

      const settings = mutateDb((db) => {
        const next: Omit<TeacherSettings, 'adminPin'> = {
          platformName:
            typeof body.platformName === 'string' && body.platformName.trim()
              ? body.platformName.trim().slice(0, 100)
              : db.settings.platformName,
          platformSubtitle:
            typeof body.platformSubtitle === 'string'
              ? body.platformSubtitle.trim().slice(0, 400)
              : db.settings.platformSubtitle,
          teacherName:
            typeof body.teacherName === 'string' && body.teacherName.trim()
              ? body.teacherName.trim().slice(0, 100)
              : db.settings.teacherName,
          teacherTitle:
            typeof body.teacherTitle === 'string'
              ? body.teacherTitle.trim().slice(0, 200)
              : db.settings.teacherTitle,
          phoneNumber:
            typeof body.phoneNumber === 'string' && body.phoneNumber.trim()
              ? body.phoneNumber.trim().slice(0, 30)
              : db.settings.phoneNumber,
          whatsappMessage:
            typeof body.whatsappMessage === 'string'
              ? body.whatsappMessage.trim().slice(0, 400)
              : db.settings.whatsappMessage,
          avatarUrl: sanitizeAvatarUrl(body.avatarUrl, db.settings.avatarUrl),
          defaultCountryCode:
            typeof body.defaultCountryCode === 'string' && /^\d{1,4}$/.test(body.defaultCountryCode.trim())
              ? body.defaultCountryCode.trim()
              : db.settings.defaultCountryCode,
          requireAdminApproval:
            typeof body.requireAdminApproval === 'boolean'
              ? body.requireAdminApproval
              : db.settings.requireAdminApproval,
        };
        db.settings = next;

        if (newAdminPin) {
          if (newAdminPin.length < 4 || newAdminPin.length > 64) {
            throw new StoreError(400, 'كلمة مرور الأدمن يجب أن تكون 4 أحرف على الأقل.');
          }
          if (getEnvAdminPin()) {
            throw new StoreError(
              400,
              'كلمة مرور الأدمن مضبوطة عبر متغير البيئة (ADMIN_PIN)؛ يمكنك تعديلها من إعدادات Secrets.'
            );
          }
          db.adminPinHash = hashPin(newAdminPin);
        }

        return stripAdminPin(db.settings);
      });

      res.json({ settings });
    } catch (err) {
      sendRouteError(res, err, 'تعذر حفظ إعدادات المنصة.');
    }
  });

  app.post('/api/admin/reset', requireAdmin, (_req: Request, res: Response) => {
    try {
      resetDbToSeed();
      res.json(getAdminOverviewPayload());
    } catch (err) {
      sendRouteError(res, err, 'تعذر إعادة ضبط المنصة.');
    }
  });

  app.post('/api/admin/import-backup', requireAdmin, (req: Request, res: Response) => {
    try {
      const parsed = req.body ?? {};
      if (!Array.isArray(parsed.grades) || !Array.isArray(parsed.subjects) || !parsed.settings) {
        throw new StoreError(400, 'ملف النسخة الاحتياطية غير صالح.');
      }
      mutateDb((db) => {
        db.settings = {
          ...db.settings,
          ...stripAdminPin(parsed.settings as TeacherSettings),
          avatarUrl: sanitizeAvatarUrl(parsed.settings.avatarUrl, db.settings.avatarUrl),
        };
        db.grades = parsed.grades;
        db.subjects = parsed.subjects;
        if (Array.isArray(parsed.exams)) {
          db.exams = parsed.exams.map((ex: Exam) => sanitizeExamForStorage(ex));
        }
        if (Array.isArray(parsed.resources)) {
          db.resources = parsed.resources;
        }
        if (Array.isArray(parsed.students)) {
          db.students = parsed.students;
        }
        if (Array.isArray(parsed.attempts)) {
          db.attempts = parsed.attempts;
        }
      });
      res.json(getAdminOverviewPayload());
    } catch (err) {
      sendRouteError(res, err, 'تعذر استعادة النسخة الاحتياطية.');
    }
  });

  app.post('/api/convert-pdf', async (req: Request, res: Response) => {
    try {
      const { pdfBase64, fileName, defaultTitle, gradeName, subjectName } = req.body ?? {};

      if (typeof pdfBase64 !== 'string' || !pdfBase64.trim()) {
        throw new HttpError(400, 'يرجى اختيار ملف PDF صالح قبل بدء التحويل.');
      }

      const cleanBase64 = pdfBase64
        .replace(/^data:application\/pdf;base64,/i, '')
        .replace(/\s+/g, '')
        .trim();

      if (!cleanBase64) {
        throw new HttpError(400, 'محتوى ملف PDF فارغ أو غير صالح.');
      }

      if (cleanBase64.length > MAX_PDF_BASE64_LENGTH) {
        throw new HttpError(
          413,
          'حجم ملف PDF كبير جداً للتحويل المباشر (الحد الأقصى حوالي 12 ميجابايت). يرجى ضغط الملف أو تقسيمه.'
        );
      }

      const result = await convertPdfBase64ToExam({
        cleanBase64,
        fileName: typeof fileName === 'string' ? fileName : 'exam.pdf',
        defaultTitle: typeof defaultTitle === 'string' ? defaultTitle : undefined,
        gradeName: typeof gradeName === 'string' ? gradeName : undefined,
        subjectName: typeof subjectName === 'string' ? subjectName : undefined,
      });

      res.json(result);
    } catch (err) {
      const { status, message } = extractErrorDetails(err);
      console.error('[/api/convert-pdf] error:', err);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/convert-local-pdf', async (req: Request, res: Response) => {
    try {
      const { pdfUrl, defaultTitle, gradeName, subjectName } = req.body ?? {};
      if (typeof pdfUrl !== 'string' || !pdfUrl.startsWith('/assets/exams/')) {
        throw new HttpError(400, 'مسار ملف PDF غير مسموح به للتحويل التلقائي.');
      }

      const baseName = path.posix.basename(pdfUrl);
      if (!/^[a-zA-Z0-9_-]+\.pdf$/i.test(baseName)) {
        throw new HttpError(400, 'اسم ملف PDF غير صالح.');
      }

      const resolvedPath = path.resolve(LOCAL_EXAMS_DIR, baseName);
      if (!resolvedPath.startsWith(LOCAL_EXAMS_DIR + path.sep) || !fs.existsSync(resolvedPath)) {
        throw new HttpError(404, 'ملف PDF المطلوب غير موجود على الخادم.');
      }

      const cached = readCachedLocalExam(baseName);
      if (cached) {
        res.json({ ...cached, cached: true });
        return;
      }

      let pending = inFlightLocalConversions.get(baseName);
      if (!pending) {
        const cleanBase64 = fs.readFileSync(resolvedPath).toString('base64');
        pending = convertPdfBase64ToExam({
          cleanBase64,
          fileName: baseName,
          defaultTitle: typeof defaultTitle === 'string' ? defaultTitle : undefined,
          gradeName: typeof gradeName === 'string' ? gradeName : undefined,
          subjectName: typeof subjectName === 'string' ? subjectName : undefined,
        })
          .then((payload) => {
            writeCachedLocalExam(baseName, payload);
            return payload;
          })
          .finally(() => {
            inFlightLocalConversions.delete(baseName);
          });
        inFlightLocalConversions.set(baseName, pending);
      }

      const result = await pending;
      res.json({ ...result, cached: false });
    } catch (err) {
      const { status, message } = extractErrorDetails(err);
      console.error('[/api/convert-local-pdf] error:', err);
      res.status(status).json({ error: message });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
