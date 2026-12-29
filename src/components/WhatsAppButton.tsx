import React from 'react';
import { MessageCircle } from 'lucide-react';
import { TeacherSettings } from '../types/platform';
import { buildWhatsAppUrl, formatPhoneDisplay } from '../utils/whatsapp';

interface FloatingWhatsAppProps {
  settings: TeacherSettings;
}

export const FloatingWhatsApp: React.FC<FloatingWhatsAppProps> = ({ settings }) => {
  const url = buildWhatsAppUrl(settings.phoneNumber, settings.whatsappMessage, settings.defaultCountryCode);
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`تواصل مباشر مع المعلم عبر واتساب ${formatPhoneDisplay(settings.phoneNumber)}`}
      className="btn-3d fixed bottom-5 left-5 z-40 inline-flex items-center gap-2.5 rounded-full bg-gradient-to-l from-emerald-500 to-green-600 px-4 py-3 text-white font-bold text-sm hover:from-emerald-600 hover:to-green-700 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-300"
    >
      <MessageCircle className="w-5 h-5 shrink-0" />
      <span className="hidden sm:inline whitespace-nowrap">واتساب المعلم</span>
    </a>
  );
};
