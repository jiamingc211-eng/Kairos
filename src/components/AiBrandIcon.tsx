import React from 'react';

interface AiBrandIconProps {
  id: string;
  url?: string;
  className?: string;
}

export const AiBrandIcon: React.FC<AiBrandIconProps> = ({ id, url = '', className = 'h-10 w-10' }) => {
  const key = id.toLowerCase();
  const host = url.toLowerCase();

  // DeepSeek: Iconic vibrant cobalt blue whale silhouette
  if (key === 'deepseek' || host.includes('deepseek')) {
    return (
      <div
        className={`flex shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#4D6BFE] to-[#2B46E5] p-2 shadow-sm ${className}`}
      >
        <svg viewBox="0 0 32 32" className="h-full w-full" fill="none">
          <path
            d="M26.8 11.4c-.6-.3-1.4-.1-2 .4-.5.4-.9 1-1.3 1.4-.4-.5-1.1-.8-1.9-.7-.9.1-1.7.7-2.2 1.5-.8-1.6-2.4-2.8-4.5-3.3-3.8-.9-8 1-9.6 4.7-.9 2-.8 4.4.3 6.3 1.5 2.5 4.4 3.9 7.6 3.9 4.5 0 8.5-2.6 10.2-6.5.5-1.1.9-2.4 1.6-3.4.5-.7 1.3-1.2 1.9-1.8.6-.6.6-2-.1-2.5z"
            fill="#FFFFFF"
          />
          <circle cx="11.2" cy="17.2" r="1.4" fill="#3B5BFF" />
          <path
            d="M15.6 19.6c1.4.8 3.2.7 4.5-.2"
            stroke="#3B5BFF"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
      </div>
    );
  }

  // Doubao (豆包): Warm soft blue-teal circular portrait/chat emblem
  if (key === 'doubao' || host.includes('doubao')) {
    return (
      <div
        className={`flex shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#38A8FF] via-[#2F80ED] to-[#56CCF2] p-1.5 shadow-sm ${className}`}
      >
        <svg viewBox="0 0 32 32" className="h-full w-full" fill="none">
          <circle cx="16" cy="16.5" r="10.5" fill="#FFF7F0" />
          {/* Stylized smooth bangs */}
          <path
            d="M6.8 14.5C7.8 9.2 11.7 6 16 6c4.5 0 8.3 3.2 9.2 8.5-2.2-1.8-4.6-2.6-7.2-2.6-3.1 0-6.2 1.1-11.2 2.6z"
            fill="#2B4C7E"
          />
          {/* Bright friendly eyes */}
          <circle cx="12.5" cy="17.2" r="1.5" fill="#1E3A63" />
          <circle cx="19.5" cy="17.2" r="1.5" fill="#1E3A63" />
          <circle cx="13" cy="16.7" r="0.45" fill="#FFFFFF" />
          <circle cx="20" cy="16.7" r="0.45" fill="#FFFFFF" />
          {/* Gentle blush & smile */}
          <circle cx="10" cy="19.5" r="1.3" fill="#FFA8A8" fillOpacity="0.55" />
          <circle cx="22" cy="19.5" r="1.3" fill="#FFA8A8" fillOpacity="0.55" />
          <path
            d="M13.6 20.6c.7.9 1.6 1.3 2.4 1.3s1.7-.4 2.4-1.3"
            stroke="#1E3A63"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
        </svg>
      </div>
    );
  }

  // Gemini: Official 4-point luminous sparkle star
  if (key === 'gemini' || host.includes('gemini.google')) {
    return (
      <div
        className={`flex shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#F0F4FF] to-[#E6EEFF] border border-[#D4E2FF] p-2 shadow-sm ${className}`}
      >
        <svg viewBox="0 0 32 32" className="h-full w-full" fill="none">
          <defs>
            <linearGradient id="geminiGrad" x1="3" y1="3" x2="29" y2="29" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#1C7DF7" />
              <stop offset="52%" stopColor="#7A5AF8" />
              <stop offset="100%" stopColor="#D96570" />
            </linearGradient>
          </defs>
          <path
            d="M16 2.5C16.8 10.6 21.4 15.2 29.5 16C21.4 16.8 16.8 21.4 16 29.5C15.2 21.4 10.6 16.8 2.5 16C10.6 15.2 15.2 10.6 16 2.5Z"
            fill="url(#geminiGrad)"
          />
        </svg>
      </div>
    );
  }

  // ChatGPT (OpenAI): Official hexagonal blossom knot
  if (key === 'chatgpt' || host.includes('chatgpt') || host.includes('openai')) {
    return (
      <div
        className={`flex shrink-0 items-center justify-center rounded-xl bg-[#10A37F] p-2 shadow-sm ${className}`}
      >
        <svg viewBox="0 0 24 24" className="h-full w-full" fill="none" stroke="#FFFFFF" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 3.2c2.2 0 4 1.5 4.4 3.5a4.5 4.5 0 0 1 3.7 4.4c0 1.4-.6 2.7-1.7 3.5.3 2-.9 4-2.9 4.6-1.4.4-2.8.1-3.9-.7a4.5 4.5 0 0 1-5.8-1.6 4.5 4.5 0 0 1-.1-4.3 4.5 4.5 0 0 1 1.6-6A4.5 4.5 0 0 1 12 3.2Z" />
          <path d="M12 7.5 15.9 9.75v4.5L12 16.5l-3.9-2.25v-4.5L12 7.5Z" />
          <path d="M12 3.2v4.3M19.2 8.2l-3.3 1.55M18.4 16.2l-2.5-1.95M12 20.8v-4.3M4.8 15.8l3.3-1.55M5.6 7.8l2.5 1.95" />
        </svg>
      </div>
    );
  }

  // Kimi: Sleek dark geometric K + moonspark accent
  if (key === 'kimi' || host.includes('kimi.moonshot')) {
    return (
      <div
        className={`flex shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#161925] to-[#262B40] p-2 shadow-sm ${className}`}
      >
        <svg viewBox="0 0 32 32" className="h-full w-full" fill="none">
          <path
            d="M9 7.5v17M9 16.2l9.2-8.7M13.6 13.8l6.8 10.7"
            stroke="#FFFFFF"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="23.5" cy="9.2" r="2.6" fill="#4DA3FF" />
        </svg>
      </div>
    );
  }

  // Claude (Anthropic): Iconic terracotta radiating starburst
  if (key === 'claude' || host.includes('claude.ai')) {
    return (
      <div
        className={`flex shrink-0 items-center justify-center rounded-xl bg-[#D97757] p-2 shadow-sm ${className}`}
      >
        <svg viewBox="0 0 32 32" className="h-full w-full" fill="none">
          <g stroke="#FFF8F3" strokeWidth="2.2" strokeLinecap="round">
            <line x1="16" y1="4.5" x2="16" y2="11" />
            <line x1="16" y1="21" x2="16" y2="27.5" />
            <line x1="4.5" y1="16" x2="11" y2="16" />
            <line x1="21" y1="16" x2="27.5" y2="16" />
            <line x1="7.8" y1="7.8" x2="12.4" y2="12.4" />
            <line x1="19.6" y1="19.6" x2="24.2" y2="24.2" />
            <line x1="24.2" y1="7.8" x2="19.6" y2="12.4" />
            <line x1="12.4" y1="19.6" x2="7.8" y2="24.2" />
          </g>
          <circle cx="16" cy="16" r="2.6" fill="#FFF8F3" />
        </svg>
      </div>
    );
  }

  // Metaso (秘塔 AI 搜索): Academic search prism lens + spark
  if (key === 'metaso' || host.includes('metaso')) {
    return (
      <div
        className={`flex shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#235FE8] to-[#1A9BE8] p-2 shadow-sm ${className}`}
      >
        <svg viewBox="0 0 32 32" className="h-full w-full" fill="none">
          <circle cx="14.5" cy="14.5" r="7.5" stroke="#FFFFFF" strokeWidth="2.4" />
          <path d="M20.2 20.2L26 26" stroke="#FFFFFF" strokeWidth="2.6" strokeLinecap="round" />
          <path
            d="M14.5 10.2c.4 2.4 1.9 3.9 4.3 4.3-2.4.4-3.9 1.9-4.3 4.3-.4-2.4-1.9-3.9-4.3-4.3 2.4-.4 3.9-1.9 4.3-4.3Z"
            fill="#A8E6FF"
          />
        </svg>
      </div>
    );
  }

  // Generic Custom AI Link icon
  return (
    <div
      className={`flex shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#2B6CB0] to-[#3B82F6] p-2 shadow-sm ${className}`}
    >
      <svg viewBox="0 0 32 32" className="h-full w-full" fill="none">
        <circle cx="16" cy="16" r="9.5" stroke="#FFFFFF" strokeWidth="2" />
        <ellipse cx="16" cy="16" rx="4.5" ry="9.5" stroke="#FFFFFF" strokeWidth="1.6" />
        <line x1="6.8" y1="16" x2="25.2" y2="16" stroke="#FFFFFF" strokeWidth="1.6" />
      </svg>
    </div>
  );
};
