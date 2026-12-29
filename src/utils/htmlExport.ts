import { PlatformData } from '../types/platform';
import { ASSET_IMAGES, GRADIENT_PRESETS } from '../data/seedData';

function safeJsonForHtml(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function escapeHtmlAttr(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Converts a local image URL (/assets/...) into a base64 DataURL
 * so the exported single HTML file works 100% offline with zero broken images.
 */
async function inlineImageUrl(url?: string): Promise<string> {
  if (!url) return '';
  if (url.startsWith('data:')) return url;
  try {
    const res = await fetch(url);
    if (!res.ok) return '';
    const blob = await res.blob();
    return await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : '');
      reader.onerror = () => resolve('');
      reader.readAsDataURL(blob);
    });
  } catch {
    return '';
  }
}

function createImageInliner() {
  const cache = new Map<string, Promise<string>>();
  return (url?: string): Promise<string> => {
    if (!url) return Promise.resolve('');
    if (url.startsWith('data:')) return Promise.resolve(url);
    const existing = cache.get(url);
    if (existing) return existing;
    const p = inlineImageUrl(url).then((res) => res || url);
    cache.set(url, p);
    return p;
  };
}

function isImageResourceUrl(url?: string, mimeType?: string): boolean {
  if (!url) return false;
  if (mimeType && /^image\//i.test(mimeType)) return true;
  return /\.(png|jpe?g|webp|gif|svg)(\?.*)?$/i.test(url);
}

/**
 * Exports a completely self-contained single HTML file matching the flagship
 * Royal-Navy + Brushed-Gold executive graphics of the live platform:
 * - Embedded beige-suit teacher portrait spanning the full landing hero height
 * - Embedded architectural hero backdrop & interior portal banner
 * - Embedded full-bleed 4:3 luxury artwork for Arabic, Math, and Science
 * - Embedded diagrams/figures inside all exam questions (100% offline-ready)
 * - Luxury royal-navy grade tiles, official exam paper view, and museum-grade certificate
 * - Includes grades, subjects, exams, and subject resources (summaries & files)
 * - Admin login validates against the live server password (or local offline hash)
 */
export async function downloadStandaloneHtml(data: PlatformData): Promise<void> {
  const inlineCached = createImageInliner();

  const [
    embeddedAvatar,
    embeddedHeroBackdrop,
    embeddedPortalBanner,
    embeddedSubjects,
    embeddedExams,
    embeddedResources,
  ] = await Promise.all([
    inlineCached(data.settings.avatarUrl || ASSET_IMAGES.teacher),
    inlineCached(ASSET_IMAGES.heroBackdrop),
    inlineCached(ASSET_IMAGES.portalBanner),
    Promise.all(
      data.subjects.map(async (s) => {
        const fallbackUrl =
          s.iconKey === 'arabic'
            ? ASSET_IMAGES.arabic
            : s.iconKey === 'math'
              ? ASSET_IMAGES.math
              : s.iconKey === 'science'
                ? ASSET_IMAGES.science
                : ASSET_IMAGES.portalBanner;
        const inlined = await inlineCached(s.imageUrl || fallbackUrl);
        return {
          ...s,
          imageUrl: inlined.startsWith('data:') ? inlined : '',
        };
      })
    ),
    Promise.all(
      data.exams.map(async (exam) => {
        const questions = await Promise.all(
          (exam.questions ?? []).map(async (q) => {
            if (!q.imageUrl) return q;
            const inlined = await inlineCached(q.imageUrl);
            return {
              ...q,
              imageUrl: inlined,
            };
          })
        );
        return { ...exam, questions };
      })
    ),
    Promise.all(
      (data.resources ?? []).map(async (r) => {
        if (!r.fileUrl || !isImageResourceUrl(r.fileUrl, r.mimeType)) return r;
        const inlined = await inlineCached(r.fileUrl);
        return { ...r, fileUrl: inlined };
      })
    ),
  ]);

  const { adminPin: _unusedPin, ...publicSettings } = data.settings;
  const safeData = safeJsonForHtml({
    origin: typeof window !== 'undefined' ? window.location.origin : '',
    settings: {
      ...publicSettings,
      avatarUrl: embeddedAvatar.startsWith('data:') ? embeddedAvatar : '',
    },
    assets: {
      heroBackdrop: embeddedHeroBackdrop.startsWith('data:') ? embeddedHeroBackdrop : '',
      portalBanner: embeddedPortalBanner.startsWith('data:') ? embeddedPortalBanner : '',
    },
    grades: data.grades,
    subjects: embeddedSubjects,
    exams: embeddedExams,
    resources: embeddedResources,
    students: [],
    attempts: [],
    gradients: GRADIENT_PRESETS,
  });

  const title = escapeHtmlAttr(data.settings.platformName);

  const html = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@600;700;800;900&family=Tajawal:wght@400;500;700&display=swap" rel="stylesheet" />
  <style>
    :root {
      --navy-950: #050c1d;
      --navy-900: #0d1f47;
      --navy-800: #123163;
      --navy-700: #1a3a73;
      --gold-300: #fcd34d;
      --gold-400: #f5b942;
      --gold-500: #d4a44d;
      --gold-600: #b6832f;
      --ivory: #faf6ec;
      --surface: #ffffff;
      --canvas: #f3f5f9;
      --text: #0f172a;
      --muted: #475569;
      --border: #e2e8f0;
    }
    * { box-sizing: border-box; }
    html { scroll-behavior: smooth; }
    body {
      margin: 0;
      font-family: 'Tajawal','Cairo',system-ui,sans-serif;
      background:
        radial-gradient(circle at 6% 8%, rgba(217,166,72,.11) 0%, transparent 38%),
        radial-gradient(circle at 94% 10%, rgba(15,37,82,.09) 0%, transparent 40%),
        radial-gradient(circle at 82% 85%, rgba(202,138,4,.07) 0%, transparent 42%),
        linear-gradient(180deg, #f3f5f9 0%, #f8f7f4 48%, #eef1f6 100%);
      color: var(--text);
      min-height: 100vh;
    }
    h1,h2,h3,h4,button { font-family: 'Cairo','Tajawal',system-ui,sans-serif; }
    .tabular-nums { font-variant-numeric: tabular-nums; }
    .container { max-width: 1200px; margin: 0 auto; padding: 24px 18px; }

    /* Top Bar */
    .topbar {
      background: linear-gradient(270deg, #020617, #0d1f47, #123163);
      color: #fff;
      box-shadow: 0 10px 28px -10px rgba(2,6,23,.65);
      position: sticky;
      top: 0;
      z-index: 30;
      border-bottom: 1px solid rgba(252,211,77,.22);
    }
    .topbar-inner {
      max-width: 1240px;
      margin: 0 auto;
      padding: 10px 18px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 14px;
      flex-wrap: wrap;
    }
    .brand {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      font-size: 19px;
      font-weight: 900;
      color: #fff;
      cursor: pointer;
      border: none;
      background: transparent;
      padding: 0;
      white-space: nowrap;
    }
    .brand img {
      width: 40px;
      height: 40px;
      border-radius: 50%;
      object-fit: cover;
      object-position: top;
      border: 2px solid rgba(252,211,77,.9);
      box-shadow: 0 4px 12px rgba(0,0,0,.35);
    }
    .nav-links { display: flex; align-items: center; gap: 16px; flex-wrap: wrap; }
    .nav-link {
      background: transparent;
      border: none;
      color: rgba(255,255,255,.85);
      font-weight: 700;
      font-size: 14px;
      cursor: pointer;
      padding: 6px 2px;
      white-space: nowrap;
    }
    .nav-link:hover, .nav-link.active { color: #fde68a; }
    .nav-link.active { text-decoration: underline; text-underline-offset: 8px; text-decoration-thickness: 2px; }

    /* Buttons */
    .btn {
      border: none;
      border-radius: 12px;
      padding: 10px 18px;
      font-weight: 800;
      cursor: pointer;
      font-size: 14px;
      transition: transform .16s ease, filter .16s ease, box-shadow .16s ease;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      text-decoration: none;
      white-space: nowrap;
    }
    .btn:hover { transform: translateY(-2px); filter: brightness(1.04); }
    .btn-primary {
      color: #fff;
      background: linear-gradient(270deg, #0d1f47, #1a3a73);
      border: 1px solid rgba(252,211,77,.28);
      box-shadow: 0 10px 22px -8px rgba(7,17,38,.45);
    }
    .btn-gold {
      color: #0f172a;
      background: linear-gradient(270deg, #fbbf24, #f97316);
      box-shadow: 0 10px 22px -8px rgba(245,158,11,.48);
      font-weight: 900;
    }
    .btn-wa {
      color: #fff;
      background: linear-gradient(270deg, #10b981, #059669);
      box-shadow: 0 10px 20px -8px rgba(5,150,105,.5);
    }
    .btn-emerald { color: #fff; background: linear-gradient(270deg, #047857, #0f766e); }
    .btn-danger { color: #fff; background: linear-gradient(270deg, #be123c, #e11d48); }
    .btn-ghost { background: #fff; color: #0d1f47; border: 1px solid #cbd5e1; }
    .btn-nav {
      background: rgba(255,255,255,.1);
      color: #fff;
      border: 1px solid rgba(252,211,77,.3);
      backdrop-filter: blur(8px);
    }

    /* Gold Hairline */
    .gold-rule {
      height: 2px;
      width: 100%;
      background: linear-gradient(90deg, rgba(217,166,72,.15), rgba(245,200,105,.9), rgba(217,166,72,.15));
    }

    /* Landing Hero (Full-Height Beige Suit Portrait + Royal Atrium Backdrop) */
    .hero-section {
      position: relative;
      background: #020617;
      color: #fff;
      overflow: hidden;
      border-bottom: 1px solid rgba(252,211,77,.2);
    }
    .hero-bg-img {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      object-fit: cover;
      opacity: .55;
      pointer-events: none;
    }
    .hero-scrim {
      position: absolute;
      inset: 0;
      background:
        linear-gradient(270deg, rgba(2,6,23,.92) 0%, rgba(13,31,71,.76) 52%, rgba(2,6,23,.68) 100%),
        linear-gradient(180deg, rgba(2,6,23,.4) 0%, transparent 45%, rgba(2,6,23,.85) 100%);
      pointer-events: none;
    }
    .hero-inner {
      position: relative;
      z-index: 2;
      max-width: 1240px;
      margin: 0 auto;
      padding: 36px 20px 44px;
      display: grid;
      grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
      gap: 32px;
      align-items: stretch;
    }
    @media (max-width: 960px) {
      .hero-inner { grid-template-columns: 1fr; padding: 24px 16px 34px; }
    }
    .portrait-card {
      position: relative;
      border-radius: 28px;
      overflow: hidden;
      min-height: 540px;
      height: 100%;
      border: 1.5px solid rgba(252,211,77,.55);
      box-shadow: 0 32px 72px -20px rgba(0,0,0,.85);
      background: #0d1f47;
    }
    @media (min-width: 961px) {
      .portrait-card { min-height: 740px; }
    }
    .portrait-card img {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      object-fit: cover;
      object-position: top center;
    }
    .portrait-scrim {
      position: absolute;
      inset-x: 0;
      bottom: 0;
      left: 0;
      right: 0;
      height: 46%;
      background: linear-gradient(0deg, rgba(2,6,23,.96) 0%, rgba(2,6,23,.78) 55%, transparent 100%);
    }
    .portrait-meta {
      position: absolute;
      left: 0;
      right: 0;
      bottom: 0;
      z-index: 2;
      padding: 26px;
      text-align: right;
    }
    .hero-right { display: flex; flex-direction: column; justify-content: space-between; gap: 22px; }
    .hero-kicker { font-size: 13px; font-weight: 800; color: #fcd34d; margin-bottom: 10px; }
    .hero-title {
      margin: 0;
      font-size: clamp(32px, 4.4vw, 56px);
      line-height: 1.16;
      font-weight: 900;
      background: linear-gradient(270deg, #ffffff 0%, #fef3c7 55%, #fcd34d 100%);
      -webkit-background-clip: text;
      color: transparent;
    }
    .hero-sub { color: rgba(226,232,240,.92); font-size: 16px; line-height: 1.8; margin: 14px 0 0; max-width: 640px; }
    .hero-subjects {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 12px;
    }
    @media (max-width: 640px) { .hero-subjects { grid-template-columns: 1fr; } }
    .glass-sub {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 10px;
      border-radius: 16px;
      background: rgba(255,255,255,.09);
      border: 1px solid rgba(252,211,77,.24);
      backdrop-filter: blur(12px);
    }
    .glass-sub img {
      width: 54px;
      height: 54px;
      border-radius: 12px;
      object-fit: cover;
      border: 1px solid rgba(252,211,77,.4);
      flex-shrink: 0;
    }
    .reg-card {
      background: #fff;
      color: #0f172a;
      border-radius: 26px;
      overflow: hidden;
      border: 1px solid rgba(252,211,77,.35);
      box-shadow: 0 28px 68px -20px rgba(0,0,0,.65);
    }
    .reg-band {
      background: linear-gradient(270deg, #071126, #123163, #0d1f47);
      color: #fff;
      padding: 20px 24px;
      border-bottom: 1px solid rgba(252,211,77,.25);
    }
    .stats-band {
      background: linear-gradient(180deg, #0b1730 0%, #102247 65%, #0f172a 100%);
      color: #fff;
      padding: 34px 20px;
      border-bottom: 1px solid rgba(252,211,77,.16);
    }
    .stats-grid {
      max-width: 1200px;
      margin: 0 auto;
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 20px;
      text-align: center;
    }
    @media (max-width: 640px) { .stats-grid { grid-template-columns: 1fr; } }
    .stat-box {
      padding: 20px;
      border-radius: 20px;
      background: rgba(255,255,255,.05);
      border: 1px solid rgba(252,211,77,.2);
    }
    .stat-num { font-size: 38px; font-weight: 900; color: #fcd34d; line-height: 1.1; }
    .stat-lbl { font-size: 14px; color: #cbd5e1; font-weight: 700; margin-top: 6px; }

    /* Form Controls */
    label { display: block; font-size: 13px; font-weight: 800; margin-bottom: 6px; color: #0d1f47; }
    input, select {
      width: 100%;
      padding: 12px 14px;
      border-radius: 12px;
      border: 1.5px solid #cbd5e1;
      font-size: 15px;
      font-family: inherit;
      margin-bottom: 14px;
      background: #f8f7f4;
      color: #0f172a;
    }
    input:focus, select:focus { outline: none; border-color: #0d1f47; background: #fff; box-shadow: 0 0 0 3px rgba(245,185,66,.28); }

    /* Interior Architectural Banner */
    .portal-banner {
      position: relative;
      overflow: hidden;
      border-radius: 26px;
      background: linear-gradient(135deg, #071126, #0d1f47, #123163);
      color: #fff;
      padding: 24px 26px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 16px;
      flex-wrap: wrap;
      margin-bottom: 26px;
      border: 1px solid rgba(252,211,77,.28);
      box-shadow: 0 22px 52px -20px rgba(7,17,38,.65);
    }
    .portal-banner img.bg {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      object-fit: cover;
      opacity: .42;
      pointer-events: none;
    }
    .portal-banner .scrim {
      position: absolute;
      inset: 0;
      background: linear-gradient(270deg, rgba(7,17,38,.9), rgba(13,31,71,.74), rgba(7,17,38,.62));
      pointer-events: none;
    }
    .portal-banner .content { position: relative; z-index: 2; display: flex; align-items: center; gap: 16px; min-width: 0; }
    .portal-banner .teacher-mini {
      width: 58px;
      height: 70px;
      border-radius: 14px;
      object-fit: cover;
      object-position: top;
      border: 2px solid rgba(252,211,77,.8);
      box-shadow: 0 10px 24px rgba(0,0,0,.5);
      flex-shrink: 0;
    }

    /* Cards & Grids */
    .card {
      background: #fff;
      border: 1px solid #e2e8f0;
      border-radius: 24px;
      padding: 24px;
      box-shadow: 0 16px 38px -22px rgba(7,17,38,.25);
    }
    .card-flush {
      background: #fff;
      border: 1px solid rgba(212,164,77,.45);
      border-radius: 26px;
      overflow: hidden;
      box-shadow: 0 26px 64px -22px rgba(7,17,38,.45);
    }
    .grid-3 { display: grid; grid-template-columns: repeat(auto-fill, minmax(290px, 1fr)); gap: 22px; }

    /* Royal Grade Tiles */
    .grade-tile {
      position: relative;
      overflow: hidden;
      border-radius: 26px;
      padding: 26px;
      color: #fff;
      cursor: pointer;
      border: 1px solid rgba(252,211,77,.2);
      box-shadow: 0 20px 44px -18px rgba(7,17,38,.55);
      transition: transform .2s ease;
      text-align: right;
      width: 100%;
      min-height: 220px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    .grade-tile:hover { transform: translateY(-4px); border-color: rgba(252,211,77,.65); }
    .grade-badge {
      width: 72px;
      height: 72px;
      border-radius: 20px;
      background: linear-gradient(135deg, #fde68a, #f59e0b);
      color: #0f172a;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 28px;
      font-weight: 900;
      box-shadow: 0 14px 28px -8px rgba(0,0,0,.45), inset 0 2px 3px rgba(255,255,255,.55);
      margin-bottom: 18px;
    }

    /* Full-Bleed Luxury Subject Cards */
    .sub-card {
      background: #fff;
      border: 1px solid #e2e8f0;
      border-radius: 26px;
      overflow: hidden;
      box-shadow: 0 20px 46px -22px rgba(7,17,38,.32);
      transition: transform .22s ease;
      cursor: pointer;
      text-align: right;
      padding: 0;
      width: 100%;
      display: flex;
      flex-direction: column;
    }
    .sub-card:hover { transform: translateY(-5px); }
    .sub-art {
      position: relative;
      aspect-ratio: 4 / 3;
      width: 100%;
      overflow: hidden;
      background: #0a1630;
    }
    .sub-art img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      transition: transform .4s ease;
    }
    .sub-card:hover .sub-art img { transform: scale(1.05); }
    .sub-art-scrim {
      position: absolute;
      inset: 0;
      background: linear-gradient(0deg, rgba(7,17,38,.92) 0%, rgba(7,17,38,.25) 55%, transparent 100%);
    }
    .sub-art-title {
      position: absolute;
      bottom: 0;
      left: 0;
      right: 0;
      padding: 18px 20px;
      color: #fff;
    }
    .sub-body { padding: 18px 20px 20px; flex: 1; display: flex; flex-direction: column; justify-content: space-between; }

    /* Exam & Resource Cards */
    .exam-card {
      background: #fff;
      border: 1px solid #e2e8f0;
      border-radius: 20px;
      padding: 20px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      flex-wrap: wrap;
      margin-bottom: 14px;
      box-shadow: 0 12px 30px -18px rgba(7,17,38,.2);
    }
    .exam-num {
      width: 52px;
      height: 52px;
      border-radius: 14px;
      background: linear-gradient(135deg, #0d1f47, #1a3a73);
      border: 1px solid rgba(252,211,77,.35);
      color: #fcd34d;
      font-weight: 900;
      font-size: 18px;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }

    /* Official Royal-Navy & Brushed-Gold Exam Paper */
    .paper-frame {
      background: #fff;
      border: 2px solid #0d1f47;
      border-radius: 26px;
      overflow: hidden;
      box-shadow: 0 26px 64px -22px rgba(7,17,38,.4);
    }
    .paper-body { padding: 14px; }
    @media (min-width: 640px) { .paper-body { padding: 28px; } }
    .paper-head {
      border: 1px solid rgba(13,31,71,.3);
      border-radius: 18px;
      padding: 16px;
      background: linear-gradient(135deg, #faf8f3, #fff, #f1f4fa);
      margin-bottom: 22px;
    }
    .paper-head-grid { display: grid; grid-template-columns: 1fr auto; gap: 12px; align-items: center; }
    @media (min-width: 720px) { .paper-head-grid { grid-template-columns: 1fr auto 1fr; } }
    .paper-info { width: 100%; border-collapse: collapse; font-size: 12px; border: 1px solid rgba(13,31,71,.35); border-radius: 10px; overflow: hidden; }
    .paper-info th { background: rgba(13,31,71,.08); color: #0d1f47; padding: 6px 10px; text-align: right; font-weight: 900; border-bottom: 1px solid #cbd5e1; }
    .paper-info td { padding: 6px 10px; font-weight: 700; border-bottom: 1px solid #e2e8f0; background: #fff; }
    .sec-bar { display: flex; align-items: center; justify-content: space-between; gap: 10px; border-bottom: 2px solid rgba(212,164,77,.8); padding-bottom: 10px; margin: 24px 0 14px; }
    .sec-pill { background: linear-gradient(270deg, #0d1f47, #1a3a73); border: 1px solid rgba(252,211,77,.35); color: #fcd34d; font-weight: 900; font-size: 14px; padding: 6px 16px; border-radius: 12px; display: inline-block; }
    .sec-title { background: #faf8f3; border: 1px solid #e2e8f0; color: #0d1f47; font-weight: 800; font-size: 12px; padding: 5px 12px; border-radius: 10px; display: inline-block; margin-right: 8px; }
    .sec-ring { width: 52px; height: 52px; border-radius: 50%; border: 2px solid #0d1f47; background: #fff; display: flex; flex-direction: column; align-items: center; justify-content: center; flex-shrink: 0; font-weight: 900; font-size: 11px; color: #0d1f47; box-shadow: 0 0 0 3px rgba(252,211,77,.5); }
    .passage-box { border: 1px solid rgba(212,164,77,.75); background: linear-gradient(135deg, #faf8f3, #fff, #f3f5fa); border-radius: 16px; padding: 16px; margin: 12px 0; line-height: 1.9; font-size: 14px; white-space: pre-line; }
    .q-card { border: 1px solid #cbd5e1; border-radius: 16px; overflow: hidden; margin-bottom: 14px; background: #fff; }
    .q-top { display: flex; align-items: stretch; gap: 12px; background: #f7f8fb; border-bottom: 1px solid #e2e8f0; }
    .q-num { background: #0d1f47; color: #fcd34d; font-weight: 900; min-width: 44px; display: flex; align-items: center; justify-content: center; padding: 10px; font-size: 14px; }
    .q-text { flex: 1; padding: 10px 0 10px 12px; font-weight: 800; font-size: 14px; line-height: 1.65; white-space: pre-line; }
    .q-body { padding: 12px; }
    .opt-btn { width: 100%; text-align: right; padding: 10px 12px; border-radius: 12px; border: 1.5px solid #cbd5e1; background: #fff; cursor: pointer; font-size: 13px; font-weight: 700; transition: all .15s ease; display: flex; align-items: center; gap: 8px; color: #1e293b; touch-action: manipulation; }
    .opt-btn:hover { border-color: #0d1f47; background: #f1f5f9; }
    .opt-btn.active { border-color: #0d1f47; background: #0d1f47; color: #fff; box-shadow: 0 8px 18px -8px rgba(7,17,38,.5); }
    .opt-badge { width: 26px; height: 26px; border-radius: 50%; background: #e2e8f0; color: #0d1f47; display: inline-flex; align-items: center; justify-content: center; font-size: 12px; font-weight: 900; flex-shrink: 0; }
    .opt-btn.active .opt-badge { background: #fbbf24; color: #0f172a; }
    .opts-grid-short { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
    @media (min-width: 720px) { .opts-grid-short { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
    .opts-grid-long { display: grid; grid-template-columns: 1fr; gap: 8px; }
    @media (min-width: 640px) { .opts-grid-long { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
    .sticky-submit {
      position: sticky;
      bottom: 8px;
      z-index: 20;
      margin-top: 16px;
      border-radius: 16px;
      background: linear-gradient(270deg, #020617, #0d1f47, #123163);
      border: 1px solid rgba(252,211,77,.32);
      color: #fff;
      padding: 12px 18px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      box-shadow: 0 18px 40px -10px rgba(7,17,38,.65);
    }

    /* Museum-Grade Royal-Navy & Brushed-Gold Certificate */
    .cert-outer {
      max-width: 840px;
      margin: 20px auto;
      padding: 16px;
      border-radius: 28px;
      background: linear-gradient(135deg, #071126, #0d1f47, #123163);
      box-shadow: 0 32px 80px -20px rgba(2,6,23,.7);
    }
    .cert-card {
      background: linear-gradient(135deg, #fffdf8, #faf6ec, #f4efe3);
      border: 2px solid #d4a44d;
      outline: 1px solid rgba(13,31,71,.25);
      outline-offset: -10px;
      border-radius: 20px;
      padding: 40px 28px;
      text-align: center;
      position: relative;
    }
    .cert-ribbon {
      display: inline-block;
      background: linear-gradient(270deg, #071126, #123163, #071126);
      border: 1px solid #e6b85c;
      color: #fde68a;
      padding: 8px 24px;
      border-radius: 99px;
      font-weight: 900;
      font-size: 13px;
    }
    .cert-title { font-size: clamp(28px, 4vw, 44px); font-weight: 900; color: #0d1f47; margin: 16px 0 6px; }
    .cert-name {
      display: inline-block;
      min-width: min(100%, 380px);
      background: #fff;
      border: 2px solid #d4a44d;
      border-radius: 16px;
      font-size: clamp(24px, 3.6vw, 36px);
      font-weight: 900;
      color: #0d1f47;
      padding: 12px 28px;
      margin: 12px 0;
    }
    .cert-seal {
      width: 92px;
      height: 92px;
      border-radius: 50%;
      background: radial-gradient(circle, #f9e5a6, #d4a44d, #9c6f21);
      color: #2f1d03;
      font-weight: 900;
      font-size: 13px;
      display: inline-flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      border: 4px solid #fff;
      box-shadow: 0 10px 26px rgba(156,111,33,.45);
      margin: 8px 0;
    }
    .sticker-row { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; margin: 18px 0; }
    .sticker-chip { display: inline-flex; flex-direction: column; align-items: center; gap: 4px; padding: 10px 16px; border-radius: 16px; border: 1.5px solid #d4a44d; background: #fff; cursor: pointer; font-weight: 800; color: #0d1f47; transition: transform .18s ease; }
    .sticker-chip:hover { transform: scale(1.08); }

    /* Tables & Misc */
    .table-wrap { overflow-x: auto; border-radius: 14px; border: 1px solid #e2e8f0; }
    table { width: 100%; border-collapse: collapse; font-size: 14px; }
    th, td { padding: 12px 10px; border-bottom: 1px solid #e2e8f0; text-align: right; }
    th { background: #0d1f47; font-weight: 800; color: #fff; }
    .muted { color: var(--muted); font-size: 14px; }
    .badge-ok { color: #047857; font-weight: 800; }
    .badge-wait { color: #b45309; font-weight: 800; }
    .badge-blk { color: #be123c; font-weight: 800; }
    .hidden-note { color: #b45309; font-weight: 800; font-size: 13px; }
    .alert-wait { background: #fffbeb; border: 1px solid #fcd34d; color: #92400e; border-radius: 12px; padding: 10px 12px; font-size: 12px; font-weight: 800; text-align: center; margin-top: 12px; }
    .footer {
      margin-top: 48px;
      border-top: 1px solid rgba(252,211,77,.2);
      background: linear-gradient(270deg, #020617, #0d1f47, #123163);
      color: #e2e8f0;
      padding: 24px 18px;
      font-size: 14px;
    }
    .footer-inner {
      max-width: 1200px;
      margin: 0 auto;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      flex-wrap: wrap;
    }
    .fab-wa { position: fixed; bottom: 20px; left: 20px; z-index: 40; }
    #confetti-canvas { position: fixed; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 60; }
    .modal-bg { position: fixed; inset: 0; z-index: 70; background: rgba(2,6,23,.72); backdrop-filter: blur(4px); display: flex; align-items: center; justify-content: center; padding: 16px; }
    .modal-box { background: #fff; border-radius: 24px; max-width: 680px; width: 100%; max-height: 86vh; overflow: hidden; display: flex; flex-direction: column; border: 1px solid rgba(252,211,77,.35); }
    @media print {
      .topbar, .footer, .fab-wa, .no-print, #confetti-canvas { display: none !important; }
      body { background: #fff !important; }
      .cert-outer { box-shadow: none !important; margin: 0 auto !important; }
    }
  </style>
</head>
<body>
  <canvas id="confetti-canvas"></canvas>
  <div id="app"></div>
  <script id="platform-data" type="application/json">${safeData}</script>
  <script>
    const DATA = JSON.parse(document.getElementById('platform-data').textContent);
    const ATTEMPTS_KEY = 'tamyoz_standalone_attempts_v3';
    const STUDENTS_KEY = 'tamyoz_standalone_students_v3';
    const EXAM_TOGGLES_KEY = 'tamyoz_standalone_toggles_v3';
    const OFFLINE_PIN_KEY = 'shamel_offline_admin_sha256';

    const ROYAL_GRADS = {
      sky: 'linear-gradient(135deg,#0b1f44,#102d63,#174082)',
      emerald: 'linear-gradient(135deg,#092829,#0e3f3d,#125450)',
      amber: 'linear-gradient(135deg,#1a1829,#2e2433,#463120)',
      indigo: 'linear-gradient(135deg,#0b1636,#15285c,#1e3a8a)',
      violet: 'linear-gradient(135deg,#14143a,#221d58,#322876)',
      rose: 'linear-gradient(135deg,#281226,#401a35,#562040)',
      teal: 'linear-gradient(135deg,#082436,#0e3952,#154d6b)',
      orange: 'linear-gradient(135deg,#261710,#3c2415,#52321b)'
    };

    const storedToggles = JSON.parse(localStorage.getItem(EXAM_TOGGLES_KEY) || '{}');
    let state = {
      view: 'welcome',
      student: null,
      gradeId: null,
      subjectId: null,
      exam: null,
      answers: {},
      lastResult: null,
      adminUnlocked: false,
      adminError: '',
      adminToken: null,
      summaryId: null,
      zoomImg: null,
      attempts: JSON.parse(localStorage.getItem(ATTEMPTS_KEY) || '[]'),
      students: JSON.parse(localStorage.getItem(STUDENTS_KEY) || 'null') || DATA.students || [],
      toggles: storedToggles
    };

    function isAuthorized() {
      if (!DATA.settings.requireAdminApproval) return true;
      return state.student && state.student.status === 'approved';
    }
    function setStudentStatus(idx, status) {
      if (!state.students[idx]) return;
      state.students[idx].status = status;
      localStorage.setItem(STUDENTS_KEY, JSON.stringify(state.students));
      if (state.student && state.student.name === state.students[idx].name && normPhone(state.student.parentPhone) === normPhone(state.students[idx].parentPhone)) {
        state.student.status = status;
      }
      render();
    }
    function approveAllPending() {
      state.students = state.students.map(s => s.status === 'pending' ? { ...s, status: 'approved' } : s);
      localStorage.setItem(STUDENTS_KEY, JSON.stringify(state.students));
      if (state.student && state.student.status === 'pending') state.student.status = 'approved';
      render();
    }
    function isExamActive(e) {
      return Object.prototype.hasOwnProperty.call(state.toggles, e.id) ? state.toggles[e.id] : e.isActive !== false;
    }
    function toggleExam(id, val) {
      state.toggles[id] = val;
      localStorage.setItem(EXAM_TOGGLES_KEY, JSON.stringify(state.toggles));
      render();
    }
    function normPhone(raw) {
      const ar = '٠١٢٣٤٥٦٧٨٩';
      let d = String(raw || '').replace(/[٠-٩]/g, c => ar.indexOf(c)).replace(/\\D/g, '');
      if (d.startsWith('00')) d = d.slice(2);
      else if (d.startsWith('0')) d = (DATA.settings.defaultCountryCode || '966') + d.slice(1);
      return d;
    }
    function waUrl(phone, msg) {
      return 'https://wa.me/' + normPhone(phone) + '?text=' + encodeURIComponent(msg);
    }
    function levelLabel(p) { return p >= 90 ? 'ممتاز' : p >= 80 ? 'جيد جداً' : p >= 65 ? 'جيد' : 'يحتاج متابعة'; }
    function esc(s) { return String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
    function resolveUrl(url) {
      if (!url) return '';
      if (url.startsWith('data:') || /^https?:/i.test(url)) return url;
      if (url.startsWith('/') && DATA.origin) return DATA.origin + url;
      return url;
    }
    function openZoomImg(qid) {
      if (!state.exam) return;
      const q = (state.exam.questions || []).find(x => x.id === qid);
      if (!q || !q.imageUrl) return;
      state.zoomImg = { src: resolveUrl(q.imageUrl), alt: q.imageAlt || q.text || '' };
      render();
    }
    function pickOpt(qid, oi) {
      if (!state.exam) return;
      const q = (state.exam.questions || []).find(x => x.id === qid);
      if (!q) return;
      const opts = q.options && q.options.length ? q.options : (q.type === 'truefalse' ? ['صح','خطأ'] : []);
      if (opts[oi] !== undefined) {
        state.answers[qid] = opts[oi];
        render();
      }
    }
    async function sha256Hex(str) {
      if (window.crypto && window.crypto.subtle) {
        const buf = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
        return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2,'0')).join('');
      }
      return str;
    }
    let soundMuted = false;
    function toggleSound() { soundMuted = !soundMuted; render(); }
    function playCelebrationSound(tier) {
      if (soundMuted) return;
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        const ctx = new AC();
        const notes = tier === 'gold' ? [523.25,659.25,783.99,1046.5,1318.5] : tier === 'silver' ? [440,554.37,659.25,880] : [392,493.88,587.33,783.99];
        const t0 = ctx.currentTime + 0.04;
        notes.forEach((freq, i) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = i % 2 === 0 ? 'triangle' : 'sine';
          osc.frequency.setValueAtTime(freq, t0 + i * 0.11);
          gain.gain.setValueAtTime(0.001, t0 + i * 0.11);
          gain.gain.exponentialRampToValueAtTime(0.16, t0 + i * 0.11 + 0.03);
          gain.gain.exponentialRampToValueAtTime(0.001, t0 + i * 0.11 + 0.48);
          osc.connect(gain); gain.connect(ctx.destination);
          osc.start(t0 + i * 0.11); osc.stop(t0 + i * 0.11 + 0.52);
        });
      } catch {}
    }
    function playStickerPop() {
      if (soundMuted) return;
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        const ctx = new AC();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(480, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(980, ctx.currentTime + 0.12);
        gain.gain.setValueAtTime(0.14, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
        osc.connect(gain); gain.connect(ctx.destination);
        osc.start(); osc.stop(ctx.currentTime + 0.2);
      } catch {}
    }
    let confettiRaf = null;
    function launchConfetti() {
      const canvas = document.getElementById('confetti-canvas');
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      const colors = ['#f59e0b','#fcd34d','#22c55e','#3b82f6','#d4a44d','#f43f5e'];
      const parts = Array.from({ length: 95 }, (_, i) => ({
        x: Math.random() * canvas.width,
        y: -20 - Math.random() * 140,
        vx: (Math.random() - 0.5) * 4,
        vy: 2.5 + Math.random() * 4.5,
        s: 6 + Math.random() * 7,
        r: Math.random() * 6,
        dr: (Math.random() - 0.5) * 0.2,
        c: colors[i % colors.length],
        life: 0
      }));
      if (confettiRaf) cancelAnimationFrame(confettiRaf);
      function tick() {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        let alive = 0;
        parts.forEach(p => {
          p.x += p.vx; p.y += p.vy; p.r += p.dr; p.life++;
          if (p.y < canvas.height + 40 && p.life < 260) {
            alive++;
            ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r);
            ctx.fillStyle = p.c; ctx.fillRect(-p.s/2, -p.s/3, p.s, p.s*0.66);
            ctx.restore();
          }
        });
        if (alive > 0) confettiRaf = requestAnimationFrame(tick);
        else ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
      tick();
    }
    function getStickers(pct, isPdf) {
      if (isPdf) return [{ e: '🏆', l: 'إتمام الاختبار' }, { e: '⭐', l: 'بطل المثابرة' }, { e: '🎓', l: 'متفوق العطار' }, { e: '🎉', l: 'مبروك الإنجاز' }];
      if (pct >= 90) return [{ e: '👑', l: 'ملك التميز' }, { e: '🏆', l: 'كأس التفوق' }, { e: '🌟', l: 'نجم ذهبي' }, { e: '🚀', l: 'انطلاقة مبدع' }];
      if (pct >= 75) return [{ e: '🥇', l: 'ميدالية التميز' }, { e: '⭐', l: 'أداء رائع' }, { e: '👏', l: 'أحسنت!' }, { e: '💪', l: 'استمر' }];
      return [{ e: '🌱', l: 'بداية موفقة' }, { e: '💪', l: 'محاولة بطل' }, { e: '📚', l: 'راجع وحاول' }, { e: '❤️', l: 'فخورون بك' }];
    }
    function exportCsv() {
      const headers = ['الطالب','رقم ولي الأمر','الصف','الاختبار','الدرجة','العظمى','النسبة %','المستوى','التاريخ'];
      const rows = state.attempts.map(a => [a.studentName, a.parentPhone, a.gradeName || '', a.examTitle, a.score, a.maxScore, a.percentage, levelLabel(a.percentage), a.submittedAt]);
      const csv = '\\uFEFF' + [headers, ...rows].map(r => r.map(v => '"' + String(v).replace(/"/g,'""') + '"').join(',')).join('\\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = 'نتائج_الطلاب.csv';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    }

    function portalBannerHtml(kicker, title, rightHtml, showAvatar) {
      return \`<div class="portal-banner">
        \${DATA.assets?.portalBanner ? \`<img class="bg" src="\${DATA.assets.portalBanner}" alt="" aria-hidden="true" />\` : ''}
        <div class="scrim"></div>
        <div style="position:absolute;top:0;left:0;right:0" class="gold-rule"></div>
        <div class="content">
          \${showAvatar && DATA.settings.avatarUrl ? \`<img class="teacher-mini" src="\${DATA.settings.avatarUrl}" alt="\${esc(DATA.settings.teacherName)}" />\` : ''}
          <div>
            <div style="font-size:12px;font-weight:800;color:#fcd34d">\${kicker}</div>
            <h2 style="margin:3px 0 0;font-size:clamp(20px,3vw,28px);font-weight:900;color:#fff">\${title}</h2>
          </div>
        </div>
        <div style="position:relative;z-index:2;display:flex;gap:8px;flex-wrap:wrap">\${rightHtml || ''}</div>
      </div>\`;
    }

    function render() {
      const root = document.getElementById('app');
      const teacherWa = waUrl(DATA.settings.phoneNumber, DATA.settings.whatsappMessage || 'السلام عليكم');
      const activeCount = DATA.exams.filter(e => isExamActive(e)).length;

      const topbar = \`<header class="topbar"><div class="topbar-inner">
        <button class="brand" onclick="go('\${state.student && isAuthorized() ? 'grades' : 'welcome'}')">
          \${DATA.settings.avatarUrl ? \`<img src="\${DATA.settings.avatarUrl}" alt="" />\` : ''}
          <span>\${esc(DATA.settings.platformName)}</span>
        </button>
        <div class="nav-links">
          <button class="nav-link \${state.view==='welcome'?'active':''}" onclick="go('welcome')">الرئيسية</button>
          <button class="nav-link \${state.view==='grades'||state.view==='subjects'||state.view==='exams'?'active':''}" onclick="go('grades')">الصفوف</button>
          <button class="btn btn-gold" style="padding:8px 14px;font-size:13px" onclick="go('admin')">لوحة الأدمن</button>
        </div>
      </div></header>\`;

      const isProtected = ['grades','subjects','exams','runner'].includes(state.view);
      let body = '';
      if (isProtected && ((!state.student && !state.adminUnlocked) || (!state.adminUnlocked && !isAuthorized()))) {
        if (state.student) {
          const isBlk = state.student.status === 'blocked';
          const g = DATA.grades.find(x => x.id === state.student.gradeId);
          const reqMsg = \`السلام عليكم \${DATA.settings.teacherName}،\\nأرجو الموافقة على دخولي إلى \${DATA.settings.platformName}:\\nالاسم: \${state.student.name}\\nالصف: \${g?.name || ''}\\nرقم ولي الأمر: \${state.student.parentPhone}\`;
          body = \`<div class="container"><div class="card-flush" style="max-width:560px;margin:32px auto;text-align:center">
            <div style="position:relative;overflow:hidden;padding:30px 24px;color:#fff;background:\${isBlk ? 'linear-gradient(270deg,#4c0519,#9f1239)' : 'linear-gradient(135deg,#071126,#0d1f47,#123163)'}">
              <div style="position:absolute;top:0;left:0;right:0" class="gold-rule"></div>
              <h2 style="margin:0;font-size:26px;font-weight:900">\${isBlk ? 'تم إيقاف هذا الحساب' : 'طلبك بانتظار موافقة الأدمن'}</h2>
              <div style="font-size:13px;color:#fcd34d;margin-top:6px;font-weight:700">\${esc(DATA.settings.platformName)} · \${esc(DATA.settings.teacherName)}</div>
            </div>
            <div style="padding:28px">
              <p class="muted" style="font-size:15px;line-height:1.8">\${isBlk ? 'لم يتم السماح لهذا الحساب بالدخول. يرجى التواصل مع المعلم.' : 'لا يمكن دخول الطالب للاختبارات إلا بعد موافقة الأدمن.'}</p>
              <div style="background:#f8f7f4;border:1px solid #cbd5e1;border-radius:14px;padding:14px;text-align:right;margin:18px 0;font-size:14px;line-height:1.9">
                <div><strong>الطالب:</strong> \${esc(state.student.name)}</div>
                <div><strong>الصف:</strong> \${esc(g?.name || '')}</div>
                <div><strong>رقم ولي الأمر:</strong> <span dir="ltr" class="tabular-nums">\${esc(state.student.parentPhone)}</span></div>
              </div>
              <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">
                <a class="btn btn-wa" href="\${waUrl(DATA.settings.phoneNumber, reqMsg)}" target="_blank" rel="noopener">طلب التفعيل عبر واتساب</a>
                \${!isBlk ? '<button class="btn btn-primary" onclick="refreshApproval()">تحقق من الموافقة</button>' : ''}
                <button class="btn btn-ghost" onclick="state.student=null;go('welcome')">تغيير الحساب</button>
              </div>
            </div>
          </div></div>\`;
        } else {
          state.view = 'welcome';
        }
      }

      if (!body && state.view === 'welcome') {
        const gradeOptions = DATA.grades.map(g => \`<option value="\${g.id}">\${esc(g.name)}</option>\`).join('');
        const subPreview = DATA.subjects.slice(0, 3).map(s => \`<div class="glass-sub">
          \${s.imageUrl ? \`<img src="\${s.imageUrl}" alt="\${esc(s.name)}" />\` : ''}
          <div>
            <div style="font-weight:900;font-size:15px;color:#fff">\${esc(s.name)}</div>
            <div style="font-size:11px;color:#fde68a;font-weight:700">اختبارات تفاعلية</div>
          </div>
        </div>\`).join('');
        body = \`<section class="hero-section">
          \${DATA.assets?.heroBackdrop ? \`<img class="hero-bg-img" src="\${DATA.assets.heroBackdrop}" alt="" aria-hidden="true" />\` : ''}
          <div class="hero-scrim"></div>
          <div style="position:relative;z-index:3" class="gold-rule"></div>
          <div class="hero-inner">
            <div class="portrait-card">
              \${DATA.settings.avatarUrl ? \`<img src="\${DATA.settings.avatarUrl}" alt="\${esc(DATA.settings.teacherName)}" />\` : ''}
              <div class="portrait-scrim"></div>
              <div style="position:absolute;top:0;left:0;right:0;z-index:3" class="gold-rule"></div>
              <div class="portrait-meta">
                <div style="font-size:12px;font-weight:800;color:#fcd34d;margin-bottom:4px">إشراف المعلم</div>
                <div style="font-size:26px;font-weight:900;color:#fff;line-height:1.25">\${esc(DATA.settings.teacherName)}</div>
                <div style="font-size:13px;color:rgba(226,232,240,.9);margin:6px 0 14px;line-height:1.6">\${esc(DATA.settings.teacherTitle)}</div>
                <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
                  <a class="btn btn-wa" href="\${teacherWa}" target="_blank" rel="noopener">واتساب المعلم المباشر</a>
                  <span dir="ltr" class="tabular-nums" style="font-weight:900;color:#fde68a;font-size:14px">+\${esc(normPhone(DATA.settings.phoneNumber))}</span>
                </div>
              </div>
            </div>

            <div class="hero-right">
              <div>
                <div class="hero-kicker">بوابة الاختبارات التفاعلية المعتمدة · نتائج وشهادات تقدير فورية</div>
                <h1 class="hero-title">\${esc(DATA.settings.platformName)}</h1>
                <p class="hero-sub">\${esc(DATA.settings.platformSubtitle)}</p>
              </div>
              <div class="hero-subjects">\${subPreview}</div>
              <div class="reg-card">
                <div class="reg-band">
                  <h2 style="margin:0;font-size:21px;font-weight:900">بوابة دخول الطالب</h2>
                  <div style="font-size:13px;color:#fcd34d;margin-top:3px">اكتب اسمك ورقم الجوال للدخول مباشرة واختيار صفك</div>
                </div>
                <div style="padding:22px 24px">
                  <form onsubmit="submitStudent(event)">
                    <label>اسم الطالب الكامل</label>
                    <input id="stuName" required placeholder="مثال: أحمد محمد علي" />
                    <label>رقم الجوال / واتساب ولي الأمر</label>
                    <input id="stuPhone" required placeholder="مثال: 0501234567" dir="ltr" />
                    <button class="btn btn-gold" style="width:100%;padding:14px;font-size:15px">\${DATA.settings.requireAdminApproval ? 'إرسال طلب الدخول للمنصة' : 'دخول مباشر إلى الصفوف والاختبارات'}</button>
                  </form>
                  \${DATA.settings.requireAdminApproval ? '<div class="alert-wait">حماية المنصة مفعّلة: لا يمكن الدخول للاختبارات إلا بعد موافقة الأدمن.</div>' : '<div style="margin-top:12px;text-align:center;font-size:12px;color:#475569;font-weight:700">تدخل فوراً دون موافقة الأدمن، ثم تختار صفك الدراسي من الداخل.</div>'}
                </div>
              </div>
            </div>
          </div>
        </section>
        <section class="stats-band">
          <div class="stats-grid tabular-nums">
            <div class="stat-box"><div class="stat-num">\${DATA.grades.length}</div><div class="stat-lbl">صفوف دراسية متكاملة</div></div>
            <div class="stat-box"><div class="stat-num">\${DATA.subjects.length}</div><div class="stat-lbl">مواد دراسية أساسية</div></div>
            <div class="stat-box"><div class="stat-num">\${activeCount}</div><div class="stat-lbl">اختبار ونموذج تفاعلي</div></div>
          </div>
        </section>\`;
      } else if (!body && state.view === 'grades') {
        const cards = DATA.grades.map((g, idx) => {
          const count = DATA.exams.filter(e => e.gradeId === g.id && isExamActive(e)).length;
          const resCount = (DATA.resources || []).filter(r => r.gradeId === g.id).length;
          const bg = ROYAL_GRADS[g.gradient] || ROYAL_GRADS.indigo;
          return \`<button class="grade-tile" style="background:\${bg}" onclick="pickGrade('\${g.id}')">
            <div style="position:absolute;top:0;left:0;right:0" class="gold-rule"></div>
            <div style="display:flex;justify-content:space-between;align-items:flex-start;width:100%">
              <div class="grade-badge">\${esc(g.iconSymbol || g.shortLabel)}</div>
              <span class="tabular-nums" style="font-size:11px;font-weight:800;color:rgba(255,255,255,.45)">\${String(idx+1).padStart(2,'0')}</span>
            </div>
            <div>
              <div style="font-size:12px;font-weight:800;color:#fcd34d">\${esc(g.stage)}</div>
              <div style="font-size:22px;font-weight:900;margin-top:4px">\${esc(g.name)}</div>
              <div style="margin-top:12px;padding-top:10px;border-top:1px solid rgba(255,255,255,.15);font-size:13px;font-weight:700;color:#e2e8f0" class="tabular-nums">\${count} اختبار\${resCount ? ' · ' + resCount + ' ملف' : ''} ←</div>
            </div>
          </button>\`;
        }).join('');
        body = \`<div class="container">
          \${portalBannerHtml('إشراف ' + esc(DATA.settings.teacherName) + ' · اختر الصف الدراسي', 'الصفوف الدراسية المعتمدة', '', true)}
          <div class="grid-3">\${cards}</div>
        </div>\`;
      } else if (!body && state.view === 'subjects') {
        const grade = DATA.grades.find(g => g.id === state.gradeId);
        const cards = DATA.subjects.map((s, idx) => {
          const count = DATA.exams.filter(e => e.gradeId === state.gradeId && e.subjectId === s.id && isExamActive(e)).length;
          const resCount = (DATA.resources || []).filter(r => r.gradeId === state.gradeId && r.subjectId === s.id).length;
          return \`<button class="sub-card" onclick="pickSubject('\${s.id}')">
            <div class="sub-art">
              \${s.imageUrl ? \`<img src="\${s.imageUrl}" alt="\${esc(s.name)}" />\` : ''}
              <div class="sub-art-scrim"></div>
              <div style="position:absolute;top:0;left:0;right:0" class="gold-rule"></div>
              <div class="sub-art-title">
                <div class="tabular-nums" style="font-size:11px;font-weight:800;color:#fcd34d">\${String(idx+1).padStart(2,'0')} · \${esc(grade?.name || '')}</div>
                <div style="font-size:28px;font-weight:900;margin-top:2px">\${esc(s.name)}</div>
              </div>
            </div>
            <div class="sub-body">
              <div class="muted" style="line-height:1.7">\${esc(s.description)}</div>
              <div style="margin-top:14px;padding-top:12px;border-top:1px solid #f1f5f9;display:flex;justify-content:space-between;font-weight:800;font-size:13px" class="tabular-nums">
                <span style="color:#0d1f47">\${count} اختبار\${resCount ? ' · ' + resCount + ' ملف' : ''}</span>
                <span style="color:#b45309">افتح المادة ←</span>
              </div>
            </div>
          </button>\`;
        }).join('');
        body = \`<div class="container">
          \${portalBannerHtml(esc(grade?.name || '') + ' · اختر المادة الدراسية', 'مواد ' + esc(grade?.name || ''), '<button class="btn btn-nav" onclick="go(\\'grades\\')">→ الصفوف</button>', true)}
          <div class="grid-3">\${cards}</div>
        </div>\`;
      } else if (!body && state.view === 'exams') {
        const grade = DATA.grades.find(g => g.id === state.gradeId);
        const subject = DATA.subjects.find(s => s.id === state.subjectId);
        const list = DATA.exams.filter(e => e.gradeId === state.gradeId && e.subjectId === state.subjectId && isExamActive(e));
        const resList = (DATA.resources || []).filter(r => r.gradeId === state.gradeId && r.subjectId === state.subjectId);
        const rows = list.length ? list.map((e, i) => \`<div class="exam-card">
          <div style="display:flex;align-items:center;gap:14px;min-width:0;flex:1">
            <div class="exam-num tabular-nums">\${String(i+1).padStart(2,'0')}</div>
            <div>
              <div style="font-size:18px;font-weight:900;color:#0d1f47">\${esc(e.title)}</div>
              <div class="muted tabular-nums" style="margin-top:4px">\${e.pdfDataUrl ? (e.questions.length ? 'ورقة تفاعلية + ' + e.questions.length + ' سؤال' : 'ملف PDF أصلي') : e.questions.length + ' سؤال'} · \${e.durationMinutes} دقيقة\${e.isShortQuiz ? ' · <strong style="color:#b45309">اختبار قصير</strong>' : ''}</div>
            </div>
          </div>
          <button class="btn btn-primary" onclick="startExam('\${e.id}')">ابدأ الاختبار</button>
        </div>\`).join('') : '<div class="card muted">لا توجد اختبارات مفعّلة لهذه المادة حالياً.</div>';

        const resRows = resList.length ? '<h3 style="color:#0d1f47;margin:26px 0 12px;font-size:20px;font-weight:900">الملخصات والملفات المرفقة</h3>' + resList.map(r => \`<div class="exam-card">
          <div>
            <div style="font-size:16px;font-weight:900;color:#0d1f47">\${esc(r.title)}</div>
            <div class="muted" style="margin-top:3px">\${r.category==='summary'?'ملخص للمادة':'ملف / ورقة عمل'}\${r.fileName ? ' · ' + esc(r.fileName) : ''}</div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            \${r.content ? \`<button class="btn btn-emerald" onclick="openSummary('\${r.id}')">قراءة الملخص</button>\` : ''}
            \${r.fileUrl ? \`<a class="btn btn-primary" href="\${resolveUrl(r.fileUrl)}" target="_blank" rel="noopener">فتح / تحميل</a>\` : ''}
            \${r.externalUrl ? \`<a class="btn btn-ghost" href="\${esc(r.externalUrl)}" target="_blank" rel="noopener">فتح الرابط</a>\` : ''}
          </div>
        </div>\`).join('') : '';

        body = \`<div class="container">
          \${portalBannerHtml(esc(grade?.name || '') + ' · ' + esc(subject?.name || ''), esc(subject?.name || '') + ' — الاختبارات والمحتوى', '<button class="btn btn-nav" onclick="go(\\'subjects\\')">→ المواد</button>', true)}
          \${rows}
          \${resRows}
        </div>\`;
      } else if (!body && state.view === 'runner' && state.exam) {
        const grade = DATA.grades.find(x => x.id === state.exam.gradeId);
        const subject = DATA.subjects.find(x => x.id === state.exam.subjectId);
        const pdfSrc = resolveUrl(state.exam.pdfDataUrl);
        const letters = ['أ','ب','ج','د','هـ','و'];
        const hasQs = state.exam.questions && state.exam.questions.length > 0;
        const totalPts = (state.exam.questions || []).reduce((acc, q) => acc + Number(q.points || 1), 0);
        const answeredCount = (state.exam.questions || []).filter(q => String(state.answers[q.id] || '').trim() !== '').length;

        const pdfActions = state.exam.pdfDataUrl ? \`<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px">
          <a class="btn btn-ghost" href="\${pdfSrc}" target="_blank" rel="noopener">فتح PDF بملء الشاشة</a>
          <a class="btn btn-primary" href="\${pdfSrc}" download="\${esc(state.exam.pdfFileName || state.exam.title + '.pdf')}">تحميل PDF</a>
        </div>\` : '';

        if (!hasQs && state.exam.pdfDataUrl) {
          body = \`<div class="container">
            \${portalBannerHtml(esc(grade?.name || '') + ' · ' + esc(subject?.name || ''), esc(state.exam.title), '<button class="btn btn-nav" onclick="go(\\'exams\\')">→ العودة</button>', false)}
            <div class="card">
              <div style="font-weight:900;font-size:17px;color:#0d1f47;margin-bottom:8px">نموذج اختبار PDF رسمي</div>
              \${pdfActions}
              <iframe src="\${pdfSrc}" style="width:100%;height:70vh;border:1px solid #cbd5e1;border-radius:14px"></iframe>
            </div>
            <div style="text-align:center;margin:22px 0"><button class="btn btn-gold" style="padding:16px 32px;font-size:16px" onclick="finishPdfExam()">أنهيت الاختبار — احصل على شهادة التقدير</button></div>
          </div>\`;
        } else {
          const groups = [];
          state.exam.questions.forEach(q => {
            const key = q.section || 'السؤال الأول';
            const last = groups[groups.length - 1];
            if (last && last.key === key) {
              last.qs.push(q);
              last.pts += Number(q.points || 1);
            } else {
              groups.push({ key, title: q.sectionTitle || '', qs: [q], pts: Number(q.points || 1) });
            }
          });
          const sectionsHtml = groups.map(grp => {
            let lastSub = '';
            let lastPass = '';
            const items = grp.qs.map((q, qi) => {
              let prefix = '';
              const pKey = q.passage ? (q.passageTitle || '') + '::' + q.passage : '';
              if (pKey && pKey !== lastPass) {
                lastPass = pKey;
                prefix += \`<div class="passage-box">\${q.passageTitle ? \`<div style="display:inline-block;background:#0d1f47;color:#fcd34d;font-weight:900;font-size:12px;padding:4px 12px;border-radius:99px;margin-bottom:8px">\${esc(q.passageTitle)}</div><br/>\` : ''}\${esc(q.passage)}</div>\`;
              }
              if (q.subsection && q.subsection !== lastSub) {
                lastSub = q.subsection;
                prefix += \`<div style="font-weight:900;color:#0d1f47;margin:12px 0 6px;font-size:14px">▪ \${esc(q.subsection)}</div>\`;
              }
              const tbl = q.tableData && Array.isArray(q.tableData.headers) ? \`<div class="table-wrap" style="margin:10px 12px 0"><table class="paper-info"><thead><tr>\${q.tableData.headers.map(h => \`<th style="text-align:center;background:#0d1f47;color:#fcd34d">\${esc(h)}</th>\`).join('')}</tr></thead><tbody>\${(q.tableData.rows || []).map(r => \`<tr>\${r.map(c => \`<td style="text-align:center">\${esc(c)}</td>\`).join('')}</tr>\`).join('')}</tbody></table></div>\` : '';
              const img = q.imageUrl ? \`<div style="padding:12px 14px 4px;text-align:center"><img src="\${resolveUrl(q.imageUrl)}" alt="\${esc(q.imageAlt || q.text)}" onclick="openZoomImg('\${q.id}')" title="اضغط للتكبير" style="max-height:280px;max-width:100%;width:auto;height:auto;object-fit:contain;background:#fff;padding:6px;border-radius:12px;border:1px solid #cbd5e1;box-shadow:0 4px 12px rgba(15,23,42,.08);display:block;margin:0 auto;cursor:zoom-in" /></div>\` : '';
              let inputHtml = '';
              if (q.type === 'short') {
                inputHtml = \`<input style="margin-bottom:0" value="\${esc(state.answers[q.id] || '')}" oninput="setAns('\${q.id}', this.value)" placeholder="\${esc(q.placeholder || 'اكتب إجابتك هنا...')}" />\`;
              } else {
                const opts = q.options && q.options.length ? q.options : (q.type === 'truefalse' ? ['صح','خطأ'] : []);
                const hasLong = opts.some(o => String(o).length > 22);
                const gridCls = q.type === 'truefalse' ? 'opts-grid-short' : (hasLong ? 'opts-grid-long' : 'opts-grid-short');
                inputHtml = \`<div class="\${gridCls}">\${opts.map((opt, oi) => \`<button type="button" class="opt-btn \${state.answers[q.id] === opt ? 'active' : ''}" onclick="pickOpt('\${q.id}', \${oi})"><span class="opt-badge">\${q.type === 'truefalse' ? (oi === 0 ? '✓' : '✕') : (letters[oi] || oi + 1)}</span><span>\${esc(opt)}</span></button>\`).join('')}</div>\`;
              }
              return prefix + \`<div class="q-card">
                <div class="q-top"><div class="q-num tabular-nums">\${esc(q.displayNumber || String(qi + 1))}</div><div class="q-text">\${esc(q.text)}</div></div>
                \${tbl}\${img}
                <div class="q-body">\${inputHtml}</div>
              </div>\`;
            }).join('');
            return \`<div class="sec-bar"><div><span class="sec-pill">\${esc(grp.key)}</span>\${grp.title ? \`<span class="sec-title">\${esc(grp.title)}</span>\` : ''}</div><div class="sec-ring"><span style="font-size:8px;color:#b45309">الدرجة</span><span class="tabular-nums">\${grp.pts}</span></div></div>\${items}\`;
          }).join('');

          body = \`<div class="container" style="padding:14px">
            \${portalBannerHtml(esc(grade?.name || '') + ' · ' + esc(subject?.name || ''), esc(state.exam.title), '<button class="btn btn-nav" onclick="go(\\'exams\\')">→ خروج</button>', false)}
            \${pdfActions}
            <div class="paper-frame">
              <div class="gold-rule"></div>
              <div class="paper-body">
                <div class="paper-head">
                  <div class="paper-head-grid">
                    <div>
                      <div style="font-weight:900;color:#0d1f47;font-size:16px">\${esc(DATA.settings.platformName)}</div>
                      <div style="font-weight:800;color:#b45309;font-size:12px">إشراف: \${esc(DATA.settings.teacherName)}</div>
                    </div>
                    <div style="text-align:center">
                      \${DATA.settings.avatarUrl ? \`<img src="\${DATA.settings.avatarUrl}" alt="المعلم" style="width:54px;height:66px;border-radius:14px;object-fit:cover;object-position:top;border:2px solid #d4a44d" />\` : ''}
                    </div>
                    <div style="grid-column:1/-1">
                      <table class="paper-info">
                        <tr><th>المادة</th><td>\${esc(subject?.name || '—')}</td><th>الصف</th><td>\${esc(grade?.name || '—')}</td></tr>
                        <tr><th>الزمن</th><td class="tabular-nums">\${esc(state.exam.durationMinutes)} دقيقة</td><th>الدرجة</th><td class="tabular-nums">\${totalPts} درجة</td></tr>
                      </table>
                    </div>
                  </div>
                </div>
                \${sectionsHtml}
                <div style="text-align:center;margin-top:22px;padding-top:18px;border-top:1px dashed rgba(212,164,77,.8)">
                  <div style="display:inline-block;background:#0d1f47;color:#fcd34d;border:1px solid rgba(252,211,77,.4);font-weight:900;padding:7px 22px;border-radius:99px;font-size:13px">انتهت الأسئلة</div>
                </div>
              </div>
            </div>
            <div class="sticky-submit">
              <div style="font-weight:900;font-size:13px" class="tabular-nums">تم الحل: <span style="color:#fcd34d">\${answeredCount}</span> / \${state.exam.questions.length}</div>
              <button class="btn btn-gold" style="padding:10px 20px;font-size:13px" onclick="finishExam()">تسليم وتصحيح الورقة</button>
            </div>
          </div>\`;
        }
      } else if (!body && state.view === 'result' && state.lastResult) {
        const r = state.lastResult;
        const isPdf = Boolean(r.isPdfCompletion);
        const stickers = getStickers(r.percentage, isPdf).map(st => \`<button type="button" class="sticker-chip" onclick="playStickerPop()"><span style="font-size:30px">\${st.e}</span><span>\${st.l}</span></button>\`).join('');
        const scoreLine = isPdf ? 'إتمام الاختبار الرسمي الكامل بنجاح' : \`الدرجة: \${r.score} من \${r.maxScore} (\${r.percentage}%) · التقدير: \${levelLabel(r.percentage)}\`;
        const dateStr = new Date(r.submittedAt || Date.now()).toLocaleDateString('ar-SA');
        const msg = \`🎉 شهادة تقدير من \${DATA.settings.platformName}\\nالطالب: \${r.studentName}\\nالاختبار: \${r.examTitle}\\n\${scoreLine}\\nإشراف: \${DATA.settings.teacherName}\`;
        body = \`<div class="container">
          <div class="cert-outer">
            <div class="cert-card">
              <div class="cert-ribbon">\${esc(DATA.settings.platformName)} · \${esc(DATA.settings.teacherName)}</div>
              <h2 class="cert-title">شهادة شكر وتقدير</h2>
              <p class="muted" style="font-size:16px;margin:8px 0">تتقدم المنصة بخالص التهنئة والتقدير إلى الطالب / الطالبة:</p>
              <div class="cert-name">\${esc(r.studentName)}</div>
              <p style="font-size:16px;font-weight:700;color:#1e293b;margin:10px 0">وذلك لإتمامه/ـا اختبار: <span style="color:#123163;font-weight:900">\${esc(r.examTitle)}</span></p>
              <div style="font-size:19px;font-weight:900;color:#047857;margin:10px 0" class="tabular-nums">\${scoreLine}</div>
              <div class="sticker-row no-print">\${stickers}</div>
              <div style="display:flex;justify-content:space-around;align-items:center;flex-wrap:wrap;gap:18px;margin-top:24px;padding-top:18px;border-top:1px solid rgba(212,164,77,.45);font-size:14px;font-weight:800;color:#0d1f47">
                <div style="display:flex;align-items:center;gap:10px">
                  \${DATA.settings.avatarUrl ? \`<img src="\${DATA.settings.avatarUrl}" alt="المعلم" style="width:54px;height:54px;border-radius:50%;object-fit:cover;object-position:top;border:2px solid #d4a44d" />\` : ''}
                  <div style="text-align:right"><div style="font-size:11px;color:#64748b">إشراف المعلم</div><div>\${esc(DATA.settings.teacherName)}</div></div>
                </div>
                <div class="cert-seal"><span>معتمد</span><span style="font-size:10px;opacity:.85">منصة العطار</span></div>
                <div>التاريخ: \${dateStr}</div>
              </div>
            </div>
          </div>
          <div class="no-print" style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin:18px 0">
            <button class="btn btn-gold" onclick="window.print()">طباعة / حفظ الشهادة PDF</button>
            <button class="btn btn-primary" onclick="launchConfetti();playCelebrationSound('\${r.percentage>=90||isPdf?'gold':r.percentage>=75?'silver':'encouraging'}')">إعادة الاحتفال</button>
            <button class="btn btn-ghost" onclick="toggleSound()">\${soundMuted ? 'تشغيل الصوت' : 'كتم الصوت'}</button>
            <a class="btn btn-wa" href="\${waUrl(r.parentPhone, msg)}" target="_blank" rel="noopener">إرسال لولي الأمر</a>
            <a class="btn btn-wa" href="\${waUrl(DATA.settings.phoneNumber, msg)}" target="_blank" rel="noopener">إرسال للمعلم</a>
            <button class="btn btn-ghost" onclick="go('subjects')">العودة للمواد</button>
          </div>
        </div>\`;
      } else if (state.view === 'admin') {
        if (!state.adminUnlocked) {
          body = \`<div class="container"><div class="card-flush" style="max-width:440px;margin:40px auto;text-align:center">
            <div style="position:relative;overflow:hidden;padding:30px 24px;color:#fff;background:linear-gradient(135deg,#071126,#0d1f47,#123163)">
              <div style="position:absolute;top:0;left:0;right:0" class="gold-rule"></div>
              <h2 style="margin:0;font-size:24px;font-weight:900">دخول لوحة الأدمن</h2>
              <div style="font-size:12px;color:#fcd34d;margin-top:6px;font-weight:700">\${esc(DATA.settings.platformName)} · \${esc(DATA.settings.teacherName)}</div>
            </div>
            <div style="padding:28px">
              <p class="muted" style="margin-top:0">أدخل كلمة مرور الأدمن لعرض النتائج وإدارة الموافقات والاختبارات</p>
              <form onsubmit="unlockAdmin(event)">
                <input id="pinField" type="password" dir="ltr" style="text-align:center;font-size:22px;font-weight:900;letter-spacing:.2em" placeholder="•••••" required />
                \${state.adminError ? \`<div style="color:#be123c;font-weight:800;font-size:13px;margin-bottom:10px">\${esc(state.adminError)}</div>\` : ''}
                <button class="btn btn-primary" style="width:100%;padding:13px">دخول</button>
              </form>
            </div>
          </div></div>\`;
        } else {
          const pendingCount = state.students.filter(s => s.status === 'pending').length;
          const stuRows = state.students.length ? state.students.map((st, idx) => {
            const g = DATA.grades.find(x => x.id === st.gradeId);
            const stLbl = st.status === 'approved' ? '<span class="badge-ok">مفعّل</span>' : st.status === 'blocked' ? '<span class="badge-blk">موقوف</span>' : '<span class="badge-wait">بانتظار الموافقة</span>';
            const approveMsg = \`السلام عليكم، تمت الموافقة على دخول الطالب \${st.name} إلى \${DATA.settings.platformName}.\`;
            return \`<tr>
              <td><strong>\${esc(st.name)}</strong></td>
              <td dir="ltr" class="tabular-nums">\${esc(st.parentPhone)}</td>
              <td>\${esc(g?.name || 'لم يُحدد الصف بعد')}</td>
              <td>\${stLbl}</td>
              <td style="display:flex;gap:6px;flex-wrap:wrap">
                \${st.status !== 'approved' ? \`<button class="btn btn-wa" style="padding:6px 10px;font-size:12px" onclick="setStudentStatus(\${idx},'approved')">موافقة</button>\` : ''}
                \${st.status !== 'blocked' ? \`<button class="btn btn-danger" style="padding:6px 10px;font-size:12px" onclick="setStudentStatus(\${idx},'blocked')">إيقاف</button>\` : ''}
                <a class="btn btn-ghost" style="padding:6px 10px;font-size:12px" href="\${waUrl(st.parentPhone, approveMsg)}" target="_blank">إشعار واتساب</a>
              </td>
            </tr>\`;
          }).join('') : '<tr><td colspan="5" class="muted">لا يوجد طلاب مسجلون بعد.</td></tr>';
          const rows = state.attempts.length ? state.attempts.map(a => {
            const msg = \`تقرير الطالب: \${a.studentName}\\nالاختبار: \${a.examTitle}\\nالدرجة: \${a.score}/\${a.maxScore} (\${a.percentage}%)\\nالمستوى: \${levelLabel(a.percentage)}\`;
            return \`<tr><td>\${esc(a.studentName)}</td><td dir="ltr" class="tabular-nums">\${esc(a.parentPhone)}</td><td>\${esc(a.examTitle)}</td><td class="tabular-nums">\${a.score}/\${a.maxScore} (\${a.percentage}%)</td><td>\${levelLabel(a.percentage)}</td><td><a class="btn btn-wa" style="padding:6px 12px;font-size:12px" href="\${waUrl(a.parentPhone, msg)}" target="_blank">واتساب</a></td></tr>\`;
          }).join('') : '<tr><td colspan="6" class="muted">لا توجد نتائج مسجلة بعد.</td></tr>';
          const examRows = DATA.exams.map(e => {
            const act = isExamActive(e);
            const g = DATA.grades.find(x => x.id === e.gradeId);
            const s = DATA.subjects.find(x => x.id === e.subjectId);
            return \`<div class="exam-card" style="padding:14px 18px">
              <div>
                <strong style="color:#0d1f47">\${esc(e.title)}</strong>
                <div class="muted">\${esc(g?.name || '')} · \${esc(s?.name || '')} · \${act ? 'مفعّل' : '<span class="hidden-note">مخفي مؤقتاً</span>'}</div>
              </div>
              <button class="btn btn-ghost" onclick="toggleExam('\${e.id}', \${!act})">\${act ? 'إلغاء / إخفاء' : 'تفعيل'}</button>
            </div>\`;
          }).join('');
          body = \`<div class="container">
            \${portalBannerHtml(esc(DATA.settings.platformName) + ' · ' + esc(DATA.settings.teacherName), 'لوحة تحكم الأدمن', (pendingCount ? \`<button class="btn btn-gold" onclick="approveAllPending()">موافقة على الجميع (\${pendingCount})</button>\` : '') + '<button class="btn btn-wa" onclick="exportCsv()">تصدير النتائج CSV</button>', true)}
            <div class="card" style="margin-bottom:20px">
              <h3 style="margin-top:0;color:#0d1f47">الطلاب وطلبات الموافقة (\${state.students.length})</h3>
              <div class="table-wrap"><table><thead><tr><th>الطالب</th><th>رقم ولي الأمر</th><th>الصف</th><th>الحالة</th><th>إجراء</th></tr></thead><tbody>\${stuRows}</tbody></table></div>
            </div>
            <div class="card" style="margin-bottom:20px">
              <h3 style="margin-top:0;color:#0d1f47">سجل نتائج الطلاب وتقارير واتساب (\${state.attempts.length})</h3>
              <div class="table-wrap"><table><thead><tr><th>الطالب</th><th>رقم ولي الأمر</th><th>الاختبار</th><th>النتيجة</th><th>المستوى</th><th>تقرير</th></tr></thead><tbody>\${rows}</tbody></table></div>
            </div>
            <div class="card">
              <h3 style="margin-top:0;color:#0d1f47">إظهار أو إلغاء الاختبارات</h3>
              \${examRows}
            </div>
          </div>\`;
        }
      }

      const activeSummary = state.summaryId ? (DATA.resources || []).find(x => x.id === state.summaryId) : null;
      const summaryModal = activeSummary ? \`<div class="modal-bg" onclick="if(event.target===this){state.summaryId=null;render()}">
        <div class="modal-box">
          <div class="reg-band" style="display:flex;justify-content:space-between;align-items:center">
            <div><div style="font-size:11px;color:#fcd34d;font-weight:800">ملخص المادة</div><h3 style="margin:2px 0 0;font-size:18px">\${esc(activeSummary.title)}</h3></div>
            <button class="btn btn-nav" style="padding:6px 12px" onclick="state.summaryId=null;render()">إغلاق</button>
          </div>
          <div style="padding:22px;overflow-y:auto;white-space:pre-wrap;line-height:1.9;color:#1e293b;font-size:15px">\${esc(activeSummary.content)}</div>
        </div>
      </div>\` : '';

      const zoomModal = state.zoomImg ? \`<div class="modal-bg" style="background:rgba(2,6,23,.85)" onclick="state.zoomImg=null;render()">
        <div style="position:relative;max-width:95vw;max-height:92vh;background:#fff;border-radius:18px;padding:14px;box-shadow:0 25px 60px rgba(0,0,0,.6);display:flex;flex-direction:column;align-items:center;gap:10px" onclick="event.stopPropagation()">
          <img src="\${state.zoomImg.src}" alt="\${esc(state.zoomImg.alt)}" style="max-width:88vw;max-height:76vh;object-fit:contain;border-radius:10px" />
          <div style="display:flex;align-items:center;justify-content:space-between;width:100%;gap:12px">
            <span style="font-size:13px;font-weight:700;color:#334155">\${esc(state.zoomImg.alt)}</span>
            <button class="btn btn-primary" style="padding:7px 16px;font-size:13px" onclick="state.zoomImg=null;render()">إغلاق</button>
          </div>
        </div>
      </div>\` : '';

      root.innerHTML = topbar + body +
        \`<footer class="footer"><div class="footer-inner">
          <div style="display:flex;align-items:center;gap:12px">
            \${DATA.settings.avatarUrl ? \`<img src="\${DATA.settings.avatarUrl}" alt="" style="width:42px;height:42px;border-radius:50%;object-fit:cover;object-position:top;border:2px solid rgba(252,211,77,.85)" />\` : ''}
            <div><strong>\${esc(DATA.settings.platformName)}</strong> — إشراف <span style="color:#fcd34d;font-weight:800">\${esc(DATA.settings.teacherName)}</span></div>
          </div>
          <div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap">
            <span dir="ltr" class="tabular-nums" style="color:#fde68a;font-weight:800">+\${esc(normPhone(DATA.settings.phoneNumber))}</span>
            <a class="btn btn-wa" style="padding:8px 14px;font-size:13px" href="\${teacherWa}" target="_blank" rel="noopener">تواصل مباشر على واتساب</a>
          </div>
        </div></footer>\` +
        summaryModal + zoomModal +
        \`<a class="btn btn-wa fab-wa" href="\${teacherWa}" target="_blank" rel="noopener">واتساب المعلم</a>\`;
    }

    function openSummary(id) { state.summaryId = id; render(); }
    function go(v) { state.view = v; state.adminError = ''; render(); window.scrollTo(0,0); }

    async function unlockAdmin(e) {
      e.preventDefault();
      const val = document.getElementById('pinField').value.trim();
      state.adminError = '';
      if (!val) return;
      // 1) Try authenticating against the live platform server first
      if (DATA.origin && /^https?:/i.test(DATA.origin)) {
        try {
          const res = await fetch(DATA.origin + '/api/admin/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ pin: val })
          });
          if (res.ok) {
            const payload = await res.json();
            state.adminToken = payload.token || null;
            state.adminUnlocked = true;
            render();
            return;
          }
          if (res.status === 401 || res.status === 429) {
            const payload = await res.json().catch(() => ({}));
            state.adminError = payload.error || 'كلمة المرور غير صحيحة.';
            render();
            return;
          }
        } catch {
          // Offline fallback below
        }
      }
      // 2) Offline standalone fallback using hashed PIN in localStorage
      const h = await sha256Hex('shamel:' + val);
      const saved = localStorage.getItem(OFFLINE_PIN_KEY);
      if (!saved) {
        if (val.length < 4) {
          state.adminError = 'يرجى إدخال 4 أحرف أو أرقام على الأقل.';
          render();
          return;
        }
        localStorage.setItem(OFFLINE_PIN_KEY, h);
        state.adminUnlocked = true;
        render();
        return;
      }
      if (h === saved) {
        state.adminUnlocked = true;
        render();
      } else {
        state.adminError = 'كلمة المرور غير صحيحة.';
        render();
      }
    }

    function submitStudent(e) {
      e.preventDefault();
      const name = document.getElementById('stuName').value.trim();
      const parentPhone = document.getElementById('stuPhone').value.trim();
      const nowIso = new Date().toISOString();
      const existing = state.students.find(s => s.name.trim() === name && normPhone(s.parentPhone) === normPhone(parentPhone));
      if (existing) {
        existing.lastSeenAt = nowIso;
        state.student = existing;
      } else {
        const status = DATA.settings.requireAdminApproval ? 'pending' : 'approved';
        state.student = { name, parentPhone, gradeId: '', status, createdAt: nowIso, lastSeenAt: nowIso };
        state.students.unshift(state.student);
      }
      state.gradeId = state.student.gradeId || null;
      localStorage.setItem(STUDENTS_KEY, JSON.stringify(state.students));
      if (DATA.origin && /^https?:/i.test(DATA.origin)) {
        fetch(DATA.origin + '/api/students/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, parentPhone })
        }).catch(() => {});
      }
      go('grades');
    }
    function refreshApproval() {
      const latest = JSON.parse(localStorage.getItem(STUDENTS_KEY) || '[]');
      state.students = latest;
      if (state.student) {
        const found = latest.find(s => s.name.trim() === state.student.name.trim() && normPhone(s.parentPhone) === normPhone(state.student.parentPhone));
        if (found) state.student = found;
      }
      if (state.student && state.student.status === 'approved') go(state.student.gradeId ? 'subjects' : 'grades');
      else render();
    }
    function pickGrade(id) {
      state.gradeId = id;
      if (state.student) {
        state.student.gradeId = id;
        localStorage.setItem(STUDENTS_KEY, JSON.stringify(state.students));
        if (DATA.origin && /^https?:/i.test(DATA.origin)) {
          fetch(DATA.origin + '/api/students/grade', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: state.student.name, parentPhone: state.student.parentPhone, gradeId: id })
          }).catch(() => {});
        }
      }
      go('subjects');
    }
    function pickSubject(id) { state.subjectId = id; go('exams'); }
    function startExam(id) { state.exam = DATA.exams.find(e => e.id === id); state.answers = {}; go('runner'); }
    function setAns(qid, val) { state.answers[qid] = val; }
    function finishExam() {
      let score = 0, maxScore = 0;
      state.exam.questions.forEach(q => {
        maxScore += Number(q.points || 1);
        const given = String(state.answers[q.id] || '').trim().toLowerCase();
        const correct = String(q.correctAnswer || '').trim().toLowerCase();
        if (given && given === correct) score += Number(q.points || 1);
      });
      const pct = maxScore ? Math.round((score / maxScore) * 100) : 0;
      const g = DATA.grades.find(x => x.id === state.exam.gradeId);
      const attempt = { studentName: state.student?.name || 'طالب', parentPhone: state.student?.parentPhone || '', gradeName: g?.name || '', examTitle: state.exam.title, score, maxScore, percentage: pct, submittedAt: new Date().toISOString() };
      state.attempts.unshift(attempt);
      localStorage.setItem(ATTEMPTS_KEY, JSON.stringify(state.attempts));
      state.lastResult = attempt;
      go('result');
      launchConfetti();
      playCelebrationSound(pct >= 90 ? 'gold' : pct >= 75 ? 'silver' : 'encouraging');
    }
    function finishPdfExam() {
      const g = DATA.grades.find(x => x.id === state.exam.gradeId);
      const attempt = { studentName: state.student?.name || 'طالب', parentPhone: state.student?.parentPhone || '', gradeName: g?.name || '', examTitle: state.exam.title, score: 100, maxScore: 100, percentage: 100, isPdfCompletion: true, submittedAt: new Date().toISOString() };
      state.attempts.unshift(attempt);
      localStorage.setItem(ATTEMPTS_KEY, JSON.stringify(state.attempts));
      state.lastResult = attempt;
      go('result');
      launchConfetti();
      playCelebrationSound('gold');
    }
    render();
  </script>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${data.settings.platformName.replace(/[^\u0600-\u06FFa-zA-Z0-9]+/g, '_')}_جاهزة.html`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
