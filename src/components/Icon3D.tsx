import React, { useState } from 'react';
import { BookOpen, Calculator, FlaskConical, GraduationCap } from 'lucide-react';
import { GradientKey } from '../types/platform';
import { GRADIENT_PRESETS } from '../data/seedData';

interface Icon3DProps {
  gradient: GradientKey;
  imageUrl?: string;
  alt?: string;
  symbol?: string;
  iconKey?: 'arabic' | 'math' | 'science' | 'book' | 'grade';
  size?: 'md' | 'lg' | 'xl' | 'full';
}

const SIZE_CLASSES = {
  md: 'w-16 h-16 rounded-2xl text-2xl',
  lg: 'w-24 h-24 rounded-3xl text-3xl',
  xl: 'w-28 h-28 rounded-[28px] text-4xl',
  full: 'w-full h-full rounded-[32px] text-5xl',
};

export const Icon3D: React.FC<Icon3DProps> = ({
  gradient,
  imageUrl,
  alt = '',
  symbol,
  iconKey = 'grade',
  size = 'lg',
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const preset = GRADIENT_PRESETS[gradient] ?? GRADIENT_PRESETS.indigo;

  const renderFallbackIcon = () => {
    if (symbol) {
      return <span className="font-black text-white drop-shadow-[0_3px_6px_rgba(0,0,0,0.3)]">{symbol}</span>;
    }
    const cls =
      size === 'full'
        ? 'w-16 h-16 text-white'
        : size === 'xl'
          ? 'w-12 h-12 text-white'
          : size === 'lg'
            ? 'w-10 h-10 text-white'
            : 'w-7 h-7 text-white';
    switch (iconKey) {
      case 'arabic':
        return <BookOpen className={cls} strokeWidth={2.2} />;
      case 'math':
        return <Calculator className={cls} strokeWidth={2.2} />;
      case 'science':
        return <FlaskConical className={cls} strokeWidth={2.2} />;
      case 'book':
        return <BookOpen className={cls} strokeWidth={2.2} />;
      default:
        return <GraduationCap className={cls} strokeWidth={2.2} />;
    }
  };

  return (
    <div
      className={`icon-3d-shell shrink-0 overflow-hidden bg-gradient-to-br ${preset.bgGradient} flex items-center justify-center ${SIZE_CLASSES[size]}`}
    >
      {/* Subtle top specular gloss highlight for authentic 3D depth */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/35 via-white/10 to-transparent"
      />
      {imageUrl && !imgFailed ? (
        <img
          src={imageUrl}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="relative z-10 w-full h-full object-cover"
        />
      ) : (
        <div className="relative z-10 flex items-center justify-center">{renderFallbackIcon()}</div>
      )}
    </div>
  );
};
