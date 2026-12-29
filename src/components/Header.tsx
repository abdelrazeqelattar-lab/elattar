import React from 'react';
import { AppView, Student, TeacherSettings } from '../types/platform';
import { QrCode, ShieldCheck } from 'lucide-react';
import { ASSET_IMAGES } from '../data/seedData';

interface HeaderProps {
  settings: TeacherSettings;
  activeView: AppView;
  activeStudent: Student | null;
  onNavigate: (view: AppView) => void;
  onOpenAdmin: () => void;
  onOpenPoster?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  settings,
  activeView,
  activeStudent,
  onNavigate,
  onOpenAdmin,
  onOpenPoster,
}) => {
  return (
    <header className="sticky top-0 z-30 bg-gradient-to-l from-slate-950 via-[#0d1f47] to-[#123163] text-white shadow-[0_10px_28px_-10px_rgba(2,6,23,0.65)] border-b border-amber-300/20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-8">
        {/* Zone 1: Brand wordmark + teacher portrait */}
        <button
          type="button"
          onClick={() => onNavigate(activeStudent ? 'grades' : 'welcome')}
          className="flex items-center gap-2.5 text-lg sm:text-xl font-black tracking-tight text-white drop-shadow-sm whitespace-nowrap shrink-0 cursor-pointer hover:opacity-95"
        >
          <img
            src={settings.avatarUrl || ASSET_IMAGES.teacher}
            alt={settings.teacherName}
            className="w-10 h-10 rounded-full object-cover object-top ring-2 ring-amber-300/90 shadow-md shrink-0"
          />
          <span>{settings.platformName}</span>
        </button>

        {/* Zone 2: Concise single-line navigation links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-bold text-white/85">
          <button
            type="button"
            onClick={() => onNavigate('welcome')}
            className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer hover:text-white ${
              activeView === 'welcome' ? 'text-amber-200 underline underline-offset-8 decoration-2' : ''
            }`}
          >
            الرئيسية
          </button>
          <button
            type="button"
            onClick={() => onNavigate('grades')}
            className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer hover:text-white ${
              activeView === 'grades' ? 'text-amber-200 underline underline-offset-8 decoration-2' : ''
            }`}
          >
            الصفوف
          </button>
          {activeStudent && (
            <button
              type="button"
              onClick={() => onNavigate('subjects')}
              className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer hover:text-white ${
                activeView === 'subjects' || activeView === 'exams'
                  ? 'text-amber-200 underline underline-offset-8 decoration-2'
                  : ''
              }`}
            >
              المواد الدراسية
            </button>
          )}
          {onOpenPoster && (
            <button
              type="button"
              onClick={onOpenPoster}
              className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer text-amber-300 hover:text-amber-200"
            >
              <QrCode className="w-4 h-4 shrink-0" />
              <span>بوستر الباركود</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('admin')}
            className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer hover:text-white ${
              activeView === 'admin' ? 'text-amber-200 underline underline-offset-8 decoration-2' : ''
            }`}
          >
            الإعدادات والتقارير
          </button>
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onOpenAdmin}
            className="btn-3d inline-flex items-center gap-2 rounded-xl bg-gradient-to-l from-amber-400 to-orange-500 px-4 py-2 text-xs sm:text-sm font-black text-slate-950 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>لوحة الأدمن</span>
          </button>
        </div>
      </div>
    </header>
  );
};
