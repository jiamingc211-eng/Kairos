import React, { useState } from 'react';
import deepseekSvg from '../assets/ai-icons/deepseek-color.svg';
import doubaoPng from '../assets/ai-icons/doubao.png';
import geminiSvg from '../assets/ai-icons/gemini-color.svg';
import openaiSvg from '../assets/ai-icons/openai.svg';
import kimiSvg from '../assets/ai-icons/kimi-color.svg';
import claudeSvg from '../assets/ai-icons/claude-color.svg';
import metasoPng from '../assets/ai-icons/metaso.png';
import qwenSvg from '../assets/ai-icons/qwen-color.svg';
import yuanbaoSvg from '../assets/ai-icons/yuanbao-color.svg';
import perplexitySvg from '../assets/ai-icons/perplexity-color.svg';
import chatglmSvg from '../assets/ai-icons/chatglm-color.svg';

interface AiBrandIconProps {
  id: string;
  name?: string;
  url?: string;
  className?: string;
}

function getHostname(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname;
  } catch {
    return '';
  }
}

export const AiBrandIcon: React.FC<AiBrandIconProps> = ({
  id,
  name = '',
  url = '',
  className = 'h-10 w-10',
}) => {
  const [faviconFailed, setFaviconFailed] = useState(false);

  const key = `${id} ${name} ${url}`.toLowerCase();

  // 1. Official DeepSeek Logo
  if (key.includes('deepseek')) {
    return (
      <div
        className={`flex shrink-0 items-center justify-center rounded-xl border border-[#DCE4FF] bg-white p-1.5 shadow-sm ${className}`}
      >
        <img src={deepseekSvg} alt="DeepSeek" className="h-full w-full object-contain" />
      </div>
    );
  }

  // 2. Official Doubao (豆包) Girl Avatar Logo from www.doubao.com
  if (key.includes('doubao') || key.includes('豆包')) {
    return (
      <div
        className={`flex shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#DCEBFF] bg-[#D6ECFF] shadow-sm ${className}`}
      >
        <img src={doubaoPng} alt="豆包" className="h-full w-full object-cover" />
      </div>
    );
  }

  // 3. Official Google Gemini Logo
  if (key.includes('gemini')) {
    return (
      <div
        className={`flex shrink-0 items-center justify-center rounded-xl border border-[#E0E8FF] bg-white p-1.5 shadow-sm ${className}`}
      >
        <img src={geminiSvg} alt="Gemini" className="h-full w-full object-contain" />
      </div>
    );
  }

  // 4. Official OpenAI / ChatGPT Logo
  if (key.includes('chatgpt') || key.includes('openai') || key.includes('gpt')) {
    return (
      <div
        className={`flex shrink-0 items-center justify-center rounded-xl bg-[#10A37F] p-2 shadow-sm ${className}`}
      >
        <img src={openaiSvg} alt="ChatGPT" className="h-full w-full object-contain" />
      </div>
    );
  }

  // 5. Official Kimi (Moonshot) Logo
  if (key.includes('kimi') || key.includes('moonshot')) {
    return (
      <div
        className={`flex shrink-0 items-center justify-center rounded-xl border border-[#E4E7EE] bg-white p-1.5 shadow-sm ${className}`}
      >
        <img src={kimiSvg} alt="Kimi" className="h-full w-full object-contain" />
      </div>
    );
  }

  // 6. Official Anthropic Claude Logo
  if (key.includes('claude')) {
    return (
      <div
        className={`flex shrink-0 items-center justify-center rounded-xl border border-[#F3E2DA] bg-[#FFFDFB] p-1.5 shadow-sm ${className}`}
      >
        <img src={claudeSvg} alt="Claude" className="h-full w-full object-contain" />
      </div>
    );
  }

  // 7. Official Metaso (秘塔 AI 搜索) Logo
  if (key.includes('metaso') || key.includes('秘塔')) {
    return (
      <div
        className={`flex shrink-0 items-center justify-center rounded-xl border border-[#DCE8FF] bg-white p-1.5 shadow-sm ${className}`}
      >
        <img src={metasoPng} alt="秘塔 AI" className="h-full w-full object-contain" />
      </div>
    );
  }

  // 8. Official Qwen (通义千问) Logo
  if (key.includes('qwen') || key.includes('qianwen') || key.includes('tongyi') || key.includes('通义') || key.includes('千问')) {
    return (
      <div
        className={`flex shrink-0 items-center justify-center rounded-xl border border-[#E3E0FF] bg-white p-1.5 shadow-sm ${className}`}
      >
        <img src={qwenSvg} alt="通义千问" className="h-full w-full object-contain" />
      </div>
    );
  }

  // 9. Official Tencent Yuanbao (腾讯元宝) Logo
  if (key.includes('yuanbao') || key.includes('元宝')) {
    return (
      <div
        className={`flex shrink-0 items-center justify-center rounded-xl border border-[#DCF5EC] bg-white p-1.5 shadow-sm ${className}`}
      >
        <img src={yuanbaoSvg} alt="腾讯元宝" className="h-full w-full object-contain" />
      </div>
    );
  }

  // 10. Official Perplexity Logo
  if (key.includes('perplexity')) {
    return (
      <div
        className={`flex shrink-0 items-center justify-center rounded-xl border border-[#DDF2F4] bg-white p-1.5 shadow-sm ${className}`}
      >
        <img src={perplexitySvg} alt="Perplexity" className="h-full w-full object-contain" />
      </div>
    );
  }

  // 11. Official Zhipu ChatGLM (智谱清言) Logo
  if (key.includes('chatglm') || key.includes('zhipu') || key.includes('智谱') || key.includes('清言')) {
    return (
      <div
        className={`flex shrink-0 items-center justify-center rounded-xl border border-[#DCE6FF] bg-white p-1.5 shadow-sm ${className}`}
      >
        <img src={chatglmSvg} alt="智谱清言" className="h-full w-full object-contain" />
      </div>
    );
  }

  // 12. Any custom AI URL: fetch its real official website favicon automatically!
  const hostname = getHostname(url);
  if (hostname && !faviconFailed) {
    return (
      <div
        className={`flex shrink-0 items-center justify-center rounded-xl border border-line bg-white p-1.5 shadow-sm ${className}`}
      >
        <img
          src={`https://icon.horse/icon/${hostname}`}
          alt={name || hostname}
          onError={() => setFaviconFailed(true)}
          className="h-full w-full rounded-md object-contain"
        />
      </div>
    );
  }

  return (
    <div
      className={`flex shrink-0 items-center justify-center rounded-xl bg-brand text-xs font-bold text-white shadow-sm ${className}`}
    >
      {(name || 'AI').slice(0, 2).toUpperCase()}
    </div>
  );
};
