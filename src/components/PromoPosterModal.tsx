import React, { useCallback, useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  QrCode,
  RotateCcw,
  Share2,
  Sparkles,
  X,
} from 'lucide-react';
import { Subject, TeacherSettings } from '../types/platform';
import { ASSET_IMAGES } from '../data/seedData';
import { formatPhoneDisplay } from '../utils/whatsapp';

export const QR_URL_STORAGE_KEY = 'attar_qr_platform_url';
export const QR_URL_CHANGED_EVENT = 'attar-qr-url-changed';
export const POSTER_CANVAS_W = 1200;
export const POSTER_CANVAS_H = 1600;

export type QrUrlWarningKind = 'invalid' | 'ais-pre' | 'ais-dev' | 'local' | null;

export function normalizeHttpUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withScheme);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    return parsed.href.replace(/\/+$/, '') === parsed.origin ? parsed.origin : parsed.href;
  } catch {
    return '';
  }
}

export function getUrlWarningKind(url: string): QrUrlWarningKind {
  const normalized = normalizeHttpUrl(url);
  if (!normalized) return 'invalid';
  try {
    const host = new URL(normalized).hostname.toLowerCase();
    if (host === 'localhost' || host === '127.0.0.1' || host.endsWith('.local')) return 'local';
    if (host.startsWith('ais-pre-')) return 'ais-pre';
    if (host.startsWith('ais-dev-')) return 'ais-dev';
    return null;
  } catch {
    return 'invalid';
  }
}

export function getCurrentOriginUrl(): string {
  if (typeof window === 'undefined') return '';
  const origin = window.location.origin;
  return /^https?:\/\//i.test(origin) ? origin : '';
}

export function getSavedPlatformUrl(): string {
  if (typeof window === 'undefined') return '';
  try {
    const saved = window.localStorage.getItem(QR_URL_STORAGE_KEY) || '';
    const norm = normalizeHttpUrl(saved);
    if (!norm || getUrlWarningKind(norm) === 'ais-pre') return '';
    return norm;
  } catch {
    return '';
  }
}

export function savePlatformUrl(url: string): void {
  if (typeof window === 'undefined') return;
  try {
    const norm = normalizeHttpUrl(url);
    if (norm && getUrlWarningKind(norm) !== 'ais-pre') {
      window.localStorage.setItem(QR_URL_STORAGE_KEY, norm);
    } else {
      window.localStorage.removeItem(QR_URL_STORAGE_KEY);
    }
    window.dispatchEvent(new CustomEvent(QR_URL_CHANGED_EVENT));
  } catch {
    // ignore storage errors
  }
}

export function resolveDefaultPlatformUrl(explicit?: string): string {
  const explicitNorm = explicit ? normalizeHttpUrl(explicit) : '';
  if (explicitNorm && getUrlWarningKind(explicitNorm) !== 'ais-pre') {
    return explicitNorm;
  }
  const saved = getSavedPlatformUrl();
  if (saved) return saved;
  return getCurrentOriginUrl();
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    if (!/^data:/i.test(src)) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  focusY = 0.5
) {
  const srcRatio = img.naturalWidth / img.naturalHeight;
  const dstRatio = dw / dh;
  let sx = 0;
  let sy = 0;
  let sw = img.naturalWidth;
  let sh = img.naturalHeight;

  if (srcRatio > dstRatio) {
    sw = img.naturalHeight * dstRatio;
    sx = (img.naturalWidth - sw) / 2;
  } else {
    sh = img.naturalWidth / dstRatio;
    sy = (img.naturalHeight - sh) * focusY;
  }
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

export async function renderPromoPosterToCanvas(
  canvas: HTMLCanvasElement,
  settings: TeacherSettings,
  subjects: Subject[],
  url: string
): Promise<void> {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  if (document.fonts?.ready) {
    await document.fonts.ready;
  }

  const [bgImg, teacherImg] = await Promise.all([
    loadImage(ASSET_IMAGES.posterBg),
    loadImage(settings.avatarUrl || ASSET_IMAGES.teacher),
  ]);

  const W = POSTER_CANVAS_W;
  const H = POSTER_CANVAS_H;
  ctx.clearRect(0, 0, W, H);
  ctx.direction = 'rtl';

  // 1. Rich luxury royal-navy base + generated architectural backdrop
  const baseGrad = ctx.createLinearGradient(0, 0, 0, H);
  baseGrad.addColorStop(0, '#040b1c');
  baseGrad.addColorStop(0.5, '#0b1e46');
  baseGrad.addColorStop(1, '#040a18');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, W, H);

  if (bgImg) {
    ctx.save();
    ctx.globalAlpha = 0.94;
    drawCoverImage(ctx, bgImg, 0, 0, W, H, 0.5);
    ctx.restore();
  }

  // 2. Subtle dark royal vignette for ultra-sharp Arabic typography
  const vignette = ctx.createLinearGradient(0, 0, 0, H);
  vignette.addColorStop(0, 'rgba(3, 9, 24, 0.72)');
  vignette.addColorStop(0.24, 'rgba(4, 12, 32, 0.25)');
  vignette.addColorStop(0.54, 'rgba(4, 12, 32, 0.42)');
  vignette.addColorStop(0.84, 'rgba(3, 10, 26, 0.80)');
  vignette.addColorStop(1, 'rgba(2, 7, 20, 0.94)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, W, H);

  // 3. Double brushed-gold ornamental inner frame
  ctx.save();
  const goldStroke = ctx.createLinearGradient(0, 0, W, H);
  goldStroke.addColorStop(0, '#f9e5a6');
  goldStroke.addColorStop(0.35, '#d4a44d');
  goldStroke.addColorStop(0.7, '#fde68a');
  goldStroke.addColorStop(1, '#a97420');
  ctx.strokeStyle = goldStroke;
  ctx.lineWidth = 4;
  drawRoundedRect(ctx, 36, 36, W - 72, H - 72, 38);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(252, 211, 77, 0.35)';
  ctx.lineWidth = 1.5;
  drawRoundedRect(ctx, 50, 50, W - 100, H - 100, 28);
  ctx.stroke();
  ctx.restore();

  // 4. Top gold kicker pill
  ctx.save();
  const pillW = 490;
  const pillH = 54;
  const pillX = (W - pillW) / 2;
  const pillY = 88;
  ctx.fillStyle = 'rgba(7, 17, 38, 0.78)';
  drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 999);
  ctx.fill();
  ctx.strokeStyle = 'rgba(252, 211, 77, 0.75)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#fde68a';
  ctx.font = '800 24px Cairo, Tajawal, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('بوابة الاختبارات التفاعلية المعتمدة', W / 2, pillY + pillH / 2 + 1);
  ctx.restore();

  // 5. Hero Platform Name in brushed-gold metallic typography
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.7)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;
  const titleGrad = ctx.createLinearGradient(0, 175, 0, 265);
  titleGrad.addColorStop(0, '#fff7d6');
  titleGrad.addColorStop(0.52, '#fcd34d');
  titleGrad.addColorStop(1, '#d99829');
  ctx.fillStyle = titleGrad;
  ctx.font = '900 72px Cairo, Tajawal, sans-serif';
  ctx.fillText(settings.platformName, W / 2, 222);

  ctx.shadowBlur = 12;
  ctx.fillStyle = '#f1f5f9';
  ctx.font = '700 26px Tajawal, Cairo, sans-serif';
  ctx.fillText('اختبارات رسمية تفاعلية · تصحيح فوري · شهادات تقدير · تقارير واتساب', W / 2, 294);
  ctx.restore();

  // 6. Warm golden halo behind teacher portrait
  const portraitW = 390;
  const portraitH = 440;
  const portraitX = (W - portraitW) / 2;
  const portraitY = 342;

  ctx.save();
  const halo = ctx.createRadialGradient(
    W / 2,
    portraitY + portraitH * 0.48,
    80,
    W / 2,
    portraitY + portraitH * 0.48,
    340
  );
  halo.addColorStop(0, 'rgba(252, 211, 77, 0.55)');
  halo.addColorStop(0.5, 'rgba(16, 185, 129, 0.22)');
  halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(W / 2, portraitY + portraitH * 0.48, 340, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 7. Teacher Portrait framed in luxury brushed-gold rounded arch
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
  ctx.shadowBlur = 38;
  ctx.shadowOffsetY = 18;
  const frameGrad = ctx.createLinearGradient(portraitX, portraitY, portraitX + portraitW, portraitY + portraitH);
  frameGrad.addColorStop(0, '#fff3c4');
  frameGrad.addColorStop(0.4, '#d4a44d');
  frameGrad.addColorStop(0.8, '#fde68a');
  frameGrad.addColorStop(1, '#9c6f21');
  ctx.fillStyle = frameGrad;
  drawRoundedRect(ctx, portraitX - 9, portraitY - 9, portraitW + 18, portraitH + 18, 46);
  ctx.fill();
  ctx.restore();

  ctx.save();
  drawRoundedRect(ctx, portraitX, portraitY, portraitW, portraitH, 38);
  ctx.clip();
  if (teacherImg) {
    drawCoverImage(ctx, teacherImg, portraitX, portraitY, portraitW, portraitH, 0.08);
  } else {
    ctx.fillStyle = '#0d1f47';
    ctx.fillRect(portraitX, portraitY, portraitW, portraitH);
  }
  const imgFade = ctx.createLinearGradient(0, portraitY + portraitH * 0.72, 0, portraitY + portraitH);
  imgFade.addColorStop(0, 'rgba(4, 12, 32, 0)');
  imgFade.addColorStop(1, 'rgba(4, 12, 32, 0.72)');
  ctx.fillStyle = imgFade;
  ctx.fillRect(portraitX, portraitY + portraitH * 0.72, portraitW, portraitH * 0.28);
  ctx.restore();

  // 8. Royal Teacher Nameplate Ribbon across bottom of portrait
  const namePlateW = 470;
  const namePlateH = 74;
  const namePlateX = (W - namePlateW) / 2;
  const namePlateY = portraitY + portraitH - 32;
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 8;
  const plateGrad = ctx.createLinearGradient(namePlateX, namePlateY, namePlateX + namePlateW, namePlateY);
  plateGrad.addColorStop(0, '#07142e');
  plateGrad.addColorStop(0.5, '#123163');
  plateGrad.addColorStop(1, '#07142e');
  ctx.fillStyle = plateGrad;
  drawRoundedRect(ctx, namePlateX, namePlateY, namePlateW, namePlateH, 999);
  ctx.fill();
  ctx.strokeStyle = '#fcd34d';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.shadowBlur = 0;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fde68a';
  ctx.font = '700 18px Cairo, Tajawal, sans-serif';
  ctx.fillText('إشراف المعلم', W / 2, namePlateY + 21);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 31px Cairo, Tajawal, sans-serif';
  ctx.fillText(settings.teacherName, W / 2, namePlateY + 50);
  ctx.restore();

  // 9. Subject Glass Chips row
  const subLabels = subjects.length ? subjects.slice(0, 3).map((s) => s.name) : ['لغتي', 'رياضيات', 'علوم'];
  const chipW = 210;
  const chipH = 54;
  const chipGap = 24;
  const totalChipsW = subLabels.length * chipW + (subLabels.length - 1) * chipGap;
  let chipStartX = (W - totalChipsW) / 2;
  const chipY = 858;
  const chipColors = ['#0f766e', '#1d4ed8', '#b45309'];

  subLabels.forEach((lbl, idx) => {
    ctx.save();
    ctx.fillStyle = 'rgba(7, 17, 38, 0.80)';
    drawRoundedRect(ctx, chipStartX, chipY, chipW, chipH, 18);
    ctx.fill();
    ctx.strokeStyle = 'rgba(252, 211, 77, 0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = chipColors[idx % chipColors.length];
    ctx.beginPath();
    ctx.arc(chipStartX + chipW - 28, chipY + chipH / 2, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 25px Cairo, Tajawal, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(lbl, chipStartX + chipW / 2 - 10, chipY + chipH / 2 + 1);
    ctx.restore();
    chipStartX += chipW + chipGap;
  });

  // 10. Real High-Contrast QR Card (ISO quiet zone, Level M, 2x crisp black-on-white)
  const cardX = 96;
  const cardY = 936;
  const cardW = W - 192;
  const cardH = 466;

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 36;
  ctx.shadowOffsetY = 14;
  const cardGrad = ctx.createLinearGradient(cardX, cardY, cardX, cardY + cardH);
  cardGrad.addColorStop(0, '#fffdf7');
  cardGrad.addColorStop(1, '#f8f2e2');
  ctx.fillStyle = cardGrad;
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 36);
  ctx.fill();
  ctx.strokeStyle = '#d4a44d';
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.restore();

  const safeUrl = normalizeHttpUrl(url);
  if (!safeUrl) {
    throw new Error('الرجاء إدخال رابط صحيح يبدأ بـ https:// أو http://');
  }

  const qrSize = 366;
  const qrDataUrl = await QRCode.toDataURL(safeUrl, {
    width: qrSize * 2,
    margin: 4,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#000000',
      light: '#ffffff',
    },
  });
  const qrImg = await loadImage(qrDataUrl);
  if (!qrImg) {
    throw new Error('تعذر توليد صورة الباركود، حاول مرة أخرى.');
  }

  const qrBoxX = cardX + 36;
  const qrBoxY = cardY + (cardH - qrSize - 26) / 2;
  ctx.save();
  ctx.fillStyle = '#ffffff';
  drawRoundedRect(ctx, qrBoxX - 8, qrBoxY - 8, qrSize + 16, qrSize + 16, 20);
  ctx.fill();
  ctx.strokeStyle = 'rgba(13, 31, 71, 0.2)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(qrImg, qrBoxX, qrBoxY, qrSize, qrSize);
  ctx.restore();

  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#0d1f47';
  ctx.font = '800 18px Cairo, Tajawal, sans-serif';
  ctx.fillText('امسح الكود بكاميرا الجوال', qrBoxX + qrSize / 2, qrBoxY + qrSize + 28);
  ctx.restore();

  const textRightX = cardX + cardW - 44;
  ctx.save();
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';

  const badgeW = 290;
  const badgeH = 44;
  const badgeX = textRightX - badgeW;
  const badgeY = cardY + 56;
  ctx.fillStyle = '#059669';
  drawRoundedRect(ctx, badgeX, badgeY, badgeW, badgeH, 999);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = '800 20px Cairo, Tajawal, sans-serif';
  ctx.fillText('دخول فوري دون موافقة الأدمن', badgeX + badgeW / 2, badgeY + badgeH / 2 + 1);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#07142e';
  ctx.font = '900 38px Cairo, Tajawal, sans-serif';
  ctx.fillText('امسح الباركود بكاميرا', textRightX, cardY + 148);
  ctx.fillText('الجوال وادخل مباشرة!', textRightX, cardY + 200);

  const steps = [
    '١. وجّه كاميرا جوالك نحو الباركود',
    '٢. اكتب اسمك ثم رقم الجوال',
    '٣. اختر صفك وابدأ الاختبار فوراً',
  ];
  ctx.font = '700 22px Tajawal, Cairo, sans-serif';
  ctx.fillStyle = '#334155';
  steps.forEach((s, i) => {
    ctx.fillText(s, textRightX, cardY + 274 + i * 44);
  });
  ctx.restore();

  // 11. Bottom Royal Gold & Emerald Contact Footer
  const footerY = 1432;
  const footerH = 82;
  ctx.save();
  ctx.fillStyle = 'rgba(5, 13, 30, 0.88)';
  drawRoundedRect(ctx, 110, footerY, W - 220, footerH, 24);
  ctx.fill();
  ctx.strokeStyle = 'rgba(252, 211, 77, 0.6)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fde68a';
  ctx.font = '800 24px Cairo, Tajawal, sans-serif';
  ctx.fillText('للتواصل المباشر مع الأستاذ عبر واتساب', W - 148, footerY + footerH / 2);

  const phW = 290;
  const phH = 52;
  const phX = 136;
  const phY = footerY + (footerH - phH) / 2;
  ctx.fillStyle = '#059669';
  drawRoundedRect(ctx, phX, phY, phW, phH, 16);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.direction = 'ltr';
  ctx.font = '900 24px Cairo, Tajawal, sans-serif';
  ctx.fillText(formatPhoneDisplay(settings.phoneNumber), phX + phW / 2, phY + phH / 2 + 1);
  ctx.restore();
}

export function downloadCanvasAsPoster(canvas: HTMLCanvasElement | null, platformName: string): boolean {
  if (!canvas) return false;
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${platformName.replace(/[^\u0600-\u06FFa-zA-Z0-9]+/g, '_')}_باركود.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }, 'image/png');
  return true;
}

export async function downloadStandaloneQrPng(url: string, platformName: string): Promise<boolean> {
  const safeUrl = normalizeHttpUrl(url);
  if (!safeUrl) return false;
  const dataUrl = await QRCode.toDataURL(safeUrl, {
    width: 900,
    margin: 4,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#000000',
      light: '#ffffff',
    },
  });
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `${platformName.replace(/[^\u0600-\u06FFa-zA-Z0-9]+/g, '_')}_QR.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  return true;
}

interface PromoPosterPreviewProps {
  settings: TeacherSettings;
  subjects: Subject[];
  url?: string;
  onExpand?: () => void;
  onNotify?: (msg: string, type: 'success' | 'error' | 'info') => void;
}

export const PromoPosterPreview: React.FC<PromoPosterPreviewProps> = ({
  settings,
  subjects,
  url,
  onExpand,
  onNotify,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [rendering, setRendering] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [resolvedUrl, setResolvedUrl] = useState(() => resolveDefaultPlatformUrl(url));

  useEffect(() => {
    const syncUrl = () => setResolvedUrl(resolveDefaultPlatformUrl(url));
    syncUrl();
    window.addEventListener(QR_URL_CHANGED_EVENT, syncUrl);
    window.addEventListener('storage', syncUrl);
    return () => {
      window.removeEventListener(QR_URL_CHANGED_EVENT, syncUrl);
      window.removeEventListener('storage', syncUrl);
    };
  }, [url]);

  useEffect(() => {
    let active = true;
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!resolvedUrl) {
      setErrorMsg('لم يتم تحديد رابط صالح للباركود.');
      setRendering(false);
      return;
    }
    setRendering(true);
    setErrorMsg(null);
    void renderPromoPosterToCanvas(canvas, settings, subjects, resolvedUrl)
      .catch((err) => {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : 'تعذر تجهيز البوستر.');
        }
      })
      .finally(() => {
        if (active) setRendering(false);
      });
    return () => {
      active = false;
    };
  }, [settings, subjects, resolvedUrl]);

  return (
    <div className="flex flex-col items-center gap-4">
      <div
        onClick={onExpand}
        className={`relative w-full max-w-[380px] rounded-2xl overflow-hidden shadow-[0_26px_60px_-16px_rgba(0,0,0,0.75)] border-2 border-amber-300/60 bg-[#040b1c] ${onExpand ? 'cursor-pointer transition hover:scale-[1.01]' : ''}`}
      >
        <canvas
          ref={canvasRef}
          width={POSTER_CANVAS_W}
          height={POSTER_CANVAS_H}
          className="w-full h-auto block"
        />
        {rendering && (
          <div className="absolute inset-0 bg-slate-950/60 flex items-center justify-center text-amber-200 gap-2 font-bold text-sm">
            <Loader2 className="w-5 h-5 animate-spin" />
            <span>جاري تجهيز البوستر...</span>
          </div>
        )}
        {!rendering && errorMsg && (
          <div className="absolute inset-0 bg-slate-950/85 p-5 flex flex-col items-center justify-center text-center gap-2 text-amber-200">
            <AlertTriangle className="w-7 h-7" />
            <p className="text-sm font-bold">{errorMsg}</p>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2.5">
        <button
          type="button"
          disabled={rendering || Boolean(errorMsg)}
          onClick={() => {
            if (downloadCanvasAsPoster(canvasRef.current, settings.platformName)) {
              onNotify?.('تم تحميل بوستر الباركود بجودة عالية (PNG).', 'success');
            }
          }}
          className="btn-3d inline-flex items-center gap-2 rounded-xl bg-gradient-to-l from-amber-300 via-amber-400 to-orange-500 px-5 py-2.5 text-sm font-black text-slate-950 cursor-pointer disabled:opacity-60"
        >
          <Download className="w-4 h-4" />
          <span>تحميل الصورة (PNG)</span>
        </button>
        {onExpand && (
          <button
            type="button"
            onClick={onExpand}
            className="btn-3d inline-flex items-center gap-2 rounded-xl bg-white/10 hover:bg-white/20 border border-amber-300/40 px-4 py-2.5 text-sm font-bold text-white cursor-pointer"
          >
            <QrCode className="w-4 h-4 text-amber-300" />
            <span>تكبير وتعديل الرابط</span>
          </button>
        )}
      </div>
    </div>
  );
};

interface PromoPosterModalProps {
  settings: TeacherSettings;
  subjects: Subject[];
  defaultUrl?: string;
  onClose: () => void;
  onNotify: (msg: string, type: 'success' | 'error' | 'info') => void;
}

export const PromoPosterModal: React.FC<PromoPosterModalProps> = ({
  settings,
  subjects,
  defaultUrl,
  onClose,
  onNotify,
}) => {
  const [targetUrl, setTargetUrl] = useState(() => resolveDefaultPlatformUrl(defaultUrl));
  const [rendering, setRendering] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const normalizedUrl = normalizeHttpUrl(targetUrl);
  const warningKind = getUrlWarningKind(targetUrl);

  const renderPoster = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!normalizedUrl) {
      setErrorMsg('الرجاء إدخال رابط صحيح يبدأ بـ https:// أو http://');
      setRendering(false);
      return;
    }
    setRendering(true);
    setErrorMsg(null);
    try {
      await renderPromoPosterToCanvas(canvas, settings, subjects, normalizedUrl);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر تصميم البوستر.');
    } finally {
      setRendering(false);
    }
  }, [settings, subjects, normalizedUrl]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void renderPoster();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [renderPoster]);

  const handleUrlChange = (value: string) => {
    setTargetUrl(value);
    const norm = normalizeHttpUrl(value);
    if (norm && getUrlWarningKind(norm) !== 'ais-pre') {
      savePlatformUrl(norm);
    }
  };

  const handleResetToCurrent = () => {
    savePlatformUrl('');
    const current = getCurrentOriginUrl();
    setTargetUrl(current);
    onNotify('تم تعيين رابط المنصة الحالي داخل الباركود.', 'info');
  };

  const handleDownload = () => {
    if (errorMsg || !normalizedUrl) {
      onNotify('تأكد من إدخال رابط صحيح أولاً.', 'error');
      return;
    }
    if (downloadCanvasAsPoster(canvasRef.current, settings.platformName)) {
      onNotify('تم تحميل بوستر الباركود بجودة عالية (PNG).', 'success');
    }
  };

  const handleDownloadQrOnly = async () => {
    if (!normalizedUrl) {
      onNotify('تأكد من إدخال رابط صحيح أولاً.', 'error');
      return;
    }
    try {
      const ok = await downloadStandaloneQrPng(normalizedUrl, settings.platformName);
      if (ok) onNotify('تم تحميل صورة الباركود فقط بدقة عالية (PNG).', 'success');
    } catch {
      onNotify('تعذر تحميل صورة الباركود.', 'error');
    }
  };

  const handleShare = async () => {
    const canvas = canvasRef.current;
    if (!canvas || errorMsg || !normalizedUrl) return;
    try {
      const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'));
      if (!blob) return;
      const file = new File([blob], 'poster_attar_qr.png', { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: settings.platformName,
          text: `امسح الباركود للدخول مباشرة إلى ${settings.platformName} — ${settings.teacherName}`,
          files: [file],
        });
        return;
      }
      handleDownload();
    } catch {
      handleDownload();
    }
  };

  const handleCopyUrl = async () => {
    if (!normalizedUrl) {
      onNotify('الرابط غير صالح للنسخ.', 'error');
      return;
    }
    try {
      await navigator.clipboard.writeText(normalizedUrl);
      setCopied(true);
      onNotify('تم نسخ رابط المنصة.', 'success');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify('يمكنك تحديد الرابط ونسخه يدوياً.', 'info');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-3 sm:p-5 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl rounded-3xl bg-white shadow-2xl border border-amber-200/60 overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-gradient-to-l from-[#071126] via-[#0d1f47] to-[#123163] px-5 sm:px-7 py-4 text-white flex items-center justify-between gap-4 border-b border-amber-300/30">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-amber-300 to-amber-500 flex items-center justify-center text-slate-950 shrink-0 shadow-md">
              <QrCode className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg sm:text-xl font-black truncate">
                بوستر المنصة الرسمي مع الباركود الحقيقي
              </h2>
              <p className="text-xs text-amber-200/90 truncate">
                جاهز للمشاركة عبر واتساب والطباعة — باركود حقيقي قابل للمسح الفوري
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer transition shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 flex flex-col items-center">
            <div className="relative w-full max-w-[460px] rounded-2xl overflow-hidden shadow-[0_24px_55px_-18px_rgba(7,17,38,0.65)] border border-slate-200 bg-[#040b1c]">
              <canvas
                ref={canvasRef}
                width={POSTER_CANVAS_W}
                height={POSTER_CANVAS_H}
                className="w-full h-auto block"
              />
              {rendering && (
                <div className="absolute inset-0 bg-slate-950/60 flex items-center justify-center text-amber-200 gap-2 font-bold text-sm">
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>جاري تصميم البوستر...</span>
                </div>
              )}
              {!rendering && errorMsg && (
                <div className="absolute inset-0 bg-slate-950/88 p-6 flex flex-col items-center justify-center text-center gap-3 text-amber-200">
                  <AlertTriangle className="w-9 h-9" />
                  <p className="text-sm font-black">{errorMsg}</p>
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-3">
              <div className="flex items-center gap-2 text-sm font-black text-[#0d1f47]">
                <Sparkles className="w-4 h-4 text-amber-600" />
                <span>رابط المنصة داخل الباركود</span>
              </div>
              <input
                type="url"
                dir="ltr"
                value={targetUrl}
                onChange={(e) => handleUrlChange(e.target.value)}
                placeholder="https://..."
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-[#123163] focus:outline-none focus:ring-4 focus:ring-amber-200/50"
              />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyUrl}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 px-3 py-2 text-xs font-bold text-slate-700 cursor-pointer transition"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'تم النسخ' : 'نسخ'}</span>
                </button>
                {normalizedUrl && (
                  <a
                    href={normalizedUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 px-3 py-2 text-xs font-bold text-[#123163] transition"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>تجربة الرابط</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={handleResetToCurrent}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#123163] hover:text-amber-700 underline underline-offset-4 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>رابط الصفحة الحالية</span>
                </button>
              </div>
            </div>

            {warningKind === 'ais-pre' && (
              <div className="rounded-2xl bg-red-50 border border-red-200 p-3.5 text-xs text-red-900 leading-relaxed flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <span>
                  هذا رابط معاينة قديم لا يعمل (خطأ 404). يرجى لصق <strong>الرابط العام للمنصة بعد نشرها</strong> ليفتح عند الطلاب مباشرة.
                </span>
              </div>
            )}

            {warningKind === 'ais-dev' && (
              <div className="rounded-2xl bg-amber-50 border border-amber-300 p-3.5 text-xs text-amber-950 leading-relaxed flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  تنبيه: هذا رابط المعاينة/التطوير وقد يطلب تسجيل دخول عند الطلاب. للحصول على باركود يعمل للجميع، <strong>انشر التطبيق (Publish)</strong> ثم افتح الرابط المنشور أو الصقه هنا.
                </span>
              </div>
            )}

            {warningKind === 'local' && (
              <div className="rounded-2xl bg-amber-50 border border-amber-300 p-3.5 text-xs text-amber-950 leading-relaxed flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  هذا رابط محلي لا يفتح من الجوالات — الصق الرابط العام للمنصة بعد النشر ليعمل الباركود عند الطلاب.
                </span>
              </div>
            )}

            {warningKind === null && (
              <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 text-xs sm:text-sm text-emerald-950 leading-relaxed font-medium">
                الباركود داخل الصورة <strong>حقيقي ١٠٠٪ وعالي الدقة</strong> — بمجرد أن يمسحه الطالب بكاميرا الجوال يفتح رابط المنصة مباشرة ليكتب اسمه ورقم الجوال ويدخل إلى صفه دون انتظار موافقة الأدمن.
              </div>
            )}

            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                disabled={rendering || Boolean(errorMsg)}
                onClick={handleDownload}
                className="btn-3d w-full rounded-2xl bg-gradient-to-l from-amber-400 via-amber-500 to-orange-500 px-5 py-3.5 text-sm sm:text-base font-black text-slate-950 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <Download className="w-5 h-5" />
                <span>تحميل البوستر كامل (PNG)</span>
              </button>

              <button
                type="button"
                disabled={rendering || Boolean(errorMsg)}
                onClick={handleDownloadQrOnly}
                className="w-full rounded-2xl bg-slate-100 hover:bg-slate-200 border border-slate-300 px-5 py-2.5 text-sm font-bold text-slate-900 flex items-center justify-center gap-2 cursor-pointer transition disabled:opacity-60"
              >
                <QrCode className="w-4 h-4 text-[#0d1f47]" />
                <span>تحميل الباركود فقط (أبيض × أسود واضح)</span>
              </button>

              <button
                type="button"
                disabled={rendering || Boolean(errorMsg)}
                onClick={handleShare}
                className="btn-3d w-full rounded-2xl bg-gradient-to-l from-[#0d1f47] to-[#1a3a73] border border-amber-300/30 px-5 py-3 text-sm font-bold text-white flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <Share2 className="w-4 h-4 text-amber-300" />
                <span>مشاركة مباشرة عبر واتساب / الجوال</span>
              </button>
            </div>

            <p className="text-[11px] text-slate-500 leading-relaxed">
              الدقة: 1200×1600 بكسل · باركود بمعيار ISO (هامش أبيض مريح + تباين أسود/أبيض خالص) لضمان أسرع قراءة من كاميرات الجوال وواتساب.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
