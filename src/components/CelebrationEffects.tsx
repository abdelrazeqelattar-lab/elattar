import React, { useEffect, useRef } from 'react';
import { Award, Crown, Flame, Sparkles, Star, Trophy, Zap, Heart } from 'lucide-react';
import { playStickerPopSound } from '../utils/celebration';

export interface EarnedSticker {
  id: string;
  label: string;
  gradient: string;
  icon: 'crown' | 'trophy' | 'star' | 'award' | 'sparkles' | 'flame' | 'zap' | 'heart';
}

export function getEarnedStickers(percentage: number, isPdfCompletion: boolean): EarnedSticker[] {
  if (isPdfCompletion) {
    return [
      { id: 'pdf-hero', label: 'بطل الاختبار الكامل', gradient: 'from-amber-400 via-orange-500 to-rose-500', icon: 'trophy' },
      { id: 'pdf-star', label: 'نجم الإنجاز', gradient: 'from-blue-500 via-indigo-500 to-violet-600', icon: 'star' },
      { id: 'pdf-spark', label: 'متميز دائماً', gradient: 'from-emerald-400 via-teal-500 to-cyan-600', icon: 'sparkles' },
      { id: 'pdf-pride', label: 'فخر منصة العطار', gradient: 'from-fuchsia-500 via-pink-500 to-rose-500', icon: 'crown' },
    ];
  }
  if (percentage >= 90) {
    return [
      { id: 'crown', label: 'تاج الامتياز', gradient: 'from-amber-400 via-yellow-500 to-orange-500', icon: 'crown' },
      { id: 'trophy', label: 'بطل القمة', gradient: 'from-blue-500 via-indigo-600 to-violet-600', icon: 'trophy' },
      { id: 'flame', label: 'أداء أسطوري', gradient: 'from-rose-500 via-orange-500 to-amber-500', icon: 'flame' },
      { id: 'star', label: 'فخر المعلم', gradient: 'from-emerald-400 via-teal-500 to-cyan-600', icon: 'star' },
    ];
  }
  if (percentage >= 80) {
    return [
      { id: 'award', label: 'وسام التفوق', gradient: 'from-indigo-500 via-blue-600 to-cyan-500', icon: 'award' },
      { id: 'star', label: 'نجم ساطع', gradient: 'from-amber-400 via-orange-500 to-rose-500', icon: 'star' },
      { id: 'sparkles', label: 'مجهود رائع', gradient: 'from-emerald-400 via-teal-500 to-cyan-600', icon: 'sparkles' },
    ];
  }
  if (percentage >= 65) {
    return [
      { id: 'zap', label: 'تقدم ممتاز', gradient: 'from-sky-400 via-blue-500 to-indigo-600', icon: 'zap' },
      { id: 'sparkles', label: 'واصل التألق', gradient: 'from-emerald-400 via-teal-500 to-cyan-600', icon: 'sparkles' },
      { id: 'heart', label: 'أنت قدّها', gradient: 'from-pink-500 via-rose-500 to-orange-400', icon: 'heart' },
    ];
  }
  return [
    { id: 'heart', label: 'محاولة بطلة', gradient: 'from-pink-500 via-rose-500 to-amber-500', icon: 'heart' },
    { id: 'zap', label: 'استمر ستبدع', gradient: 'from-blue-500 via-indigo-500 to-violet-600', icon: 'zap' },
  ];
}

function renderStickerIcon(icon: EarnedSticker['icon'], cls: string) {
  switch (icon) {
    case 'crown':
      return <Crown className={cls} />;
    case 'trophy':
      return <Trophy className={cls} />;
    case 'star':
      return <Star className={cls} />;
    case 'award':
      return <Award className={cls} />;
    case 'flame':
      return <Flame className={cls} />;
    case 'zap':
      return <Zap className={cls} />;
    case 'heart':
      return <Heart className={cls} />;
    default:
      return <Sparkles className={cls} />;
  }
}

interface StickerRackProps {
  stickers: EarnedSticker[];
  soundEnabled: boolean;
}

export const StickerRack: React.FC<StickerRackProps> = ({ stickers, soundEnabled }) => {
  const [bouncedId, setBouncedId] = React.useState<string | null>(null);

  return (
    <div className="my-6">
      <div className="text-sm font-extrabold text-indigo-800 mb-3 flex items-center justify-center gap-1.5">
        <Sparkles className="w-4 h-4 text-amber-500" />
        <span>ملصقات وأوسمة التهنئة التي حصلت عليها (اضغط على أي ملصق!)</span>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-3">
        {stickers.map((s, idx) => {
          const isBouncing = bouncedId === s.id;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                if (soundEnabled) playStickerPopSound();
                setBouncedId(s.id);
                window.setTimeout(() => setBouncedId(null), 500);
              }}
              style={{ animationDelay: `${idx * 100}ms` }}
              className={`sticker-pop group inline-flex items-center gap-2 rounded-2xl bg-gradient-to-l ${s.gradient} px-4 py-2.5 text-white font-black text-sm shadow-lg ring-2 ring-white cursor-pointer transition-transform hover:scale-110 hover:-rotate-2 ${
                isBouncing ? 'scale-125 -rotate-6' : ''
              }`}
            >
              <span className="w-8 h-8 rounded-xl bg-white/25 flex items-center justify-center shrink-0">
                {renderStickerIcon(s.icon, 'w-5 h-5 text-white drop-shadow')}
              </span>
              <span>{s.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

interface ConfettiOverlayProps {
  triggerKey: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  rotation: number;
  vRot: number;
  shape: 'rect' | 'circle' | 'star' | 'balloon';
  alpha: number;
}

const COLORS = [
  '#2563eb', // blue
  '#4f46e5', // indigo
  '#10b981', // emerald
  '#14b8a6', // teal
  '#f59e0b', // amber
  '#f97316', // orange
  '#ec4899', // pink
  '#8b5cf6', // violet
  '#facc15', // gold
];

/**
 * Full-screen animated confetti + stars + floating balloons celebration canvas.
 */
export const ConfettiOverlay: React.FC<ConfettiOverlayProps> = ({ triggerKey }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (triggerKey <= 0) return;
    if (typeof window === 'undefined') return;
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const resize = () => {
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const w = window.innerWidth;
    const h = window.innerHeight;
    const particles: Particle[] = [];

    // Side & top confetti burst
    for (let i = 0; i < 120; i++) {
      const fromSide = i < 40;
      const shape: Particle['shape'] =
        i % 7 === 0 ? 'star' : i % 3 === 0 ? 'circle' : 'rect';
      particles.push({
        x: fromSide ? (i % 2 === 0 ? w * 0.08 : w * 0.92) : Math.random() * w,
        y: fromSide ? h * 0.55 : -20 - Math.random() * 140,
        vx: fromSide
          ? (i % 2 === 0 ? 1 : -1) * (4 + Math.random() * 7)
          : (Math.random() - 0.5) * 4,
        vy: fromSide ? -9 - Math.random() * 7 : 2 + Math.random() * 4.5,
        size: shape === 'star' ? 9 + Math.random() * 6 : 6 + Math.random() * 7,
        color: COLORS[i % COLORS.length],
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.25,
        shape,
        alpha: 1,
      });
    }

    // Floating celebratory balloons
    for (let i = 0; i < 14; i++) {
      particles.push({
        x: (w / 15) * (i + 1) + (Math.random() - 0.5) * 30,
        y: h + 60 + Math.random() * 160,
        vx: (Math.random() - 0.5) * 0.9,
        vy: -2.2 - Math.random() * 1.8,
        size: 18 + Math.random() * 10,
        color: COLORS[(i * 2) % COLORS.length],
        rotation: 0,
        vRot: 0,
        shape: 'balloon',
        alpha: 0.92,
      });
    }

    const startTime = performance.now();
    const duration = 5200;
    let rafId = 0;

    const drawStar = (cx: number, cy: number, spikes: number, outerR: number, innerR: number) => {
      let rot = (Math.PI / 2) * 3;
      const step = Math.PI / spikes;
      ctx.beginPath();
      ctx.moveTo(cx, cy - outerR);
      for (let i = 0; i < spikes; i++) {
        ctx.lineTo(cx + Math.cos(rot) * outerR, cy + Math.sin(rot) * outerR);
        rot += step;
        ctx.lineTo(cx + Math.cos(rot) * innerR, cy + Math.sin(rot) * innerR);
        rot += step;
      }
      ctx.lineTo(cx, cy - outerR);
      ctx.closePath();
      ctx.fill();
    };

    const tick = (now: number) => {
      const elapsed = now - startTime;
      if (elapsed > duration) {
        ctx.clearRect(0, 0, w, h);
        return;
      }

      ctx.clearRect(0, 0, w, h);
      const fadeOut = elapsed > duration - 1200 ? (duration - elapsed) / 1200 : 1;

      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.rotation += p.vRot;
        if (p.shape !== 'balloon') {
          p.vy += 0.14;
          p.vx *= 0.99;
        } else {
          p.x += Math.sin(elapsed * 0.004 + p.size) * 0.5;
        }

        ctx.save();
        ctx.globalAlpha = Math.max(0, p.alpha * fadeOut);
        ctx.fillStyle = p.color;

        if (p.shape === 'balloon') {
          ctx.beginPath();
          ctx.ellipse(p.x, p.y, p.size * 0.82, p.size, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.4)';
          ctx.beginPath();
          ctx.ellipse(p.x - p.size * 0.28, p.y - p.size * 0.35, p.size * 0.16, p.size * 0.28, -0.4, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(100,116,139,0.55)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y + p.size);
          ctx.quadraticCurveTo(p.x + 6, p.y + p.size + 18, p.x - 2, p.y + p.size + 34);
          ctx.stroke();
        } else if (p.shape === 'circle') {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 0.55, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.shape === 'star') {
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation);
          drawStar(0, 0, 5, p.size, p.size * 0.45);
        } else {
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation);
          ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.65);
        }
        ctx.restore();
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [triggerKey]);

  if (triggerKey <= 0) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 z-50 pointer-events-none"
    />
  );
};
