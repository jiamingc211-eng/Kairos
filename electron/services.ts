import { net } from 'electron';
import type {
  FeedPaperItem,
  GeminiConfig,
  UpdateCheckResult,
  WeatherSnapshot,
} from './types';

async function smartFetch(
  url: string,
  options: RequestInit = {},
  timeoutMs = 20000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const fetchFn = typeof net?.fetch === 'function' ? net.fetch.bind(net) : globalThis.fetch;
    const response = await fetchFn(url, {
      ...options,
      signal: controller.signal,
    });
    return response;
  } finally {
    clearTimeout(timer);
  }
}

// ==========================================
// 1. Weather Service (Open-Meteo, free & no API key)
// ==========================================

function weatherCodeToZh(code: number): string {
  const map: Record<number, string> = {
    0: '晴朗',
    1: '大部晴朗',
    2: '局部多云',
    3: '阴天',
    45: '有雾',
    48: '冻雾',
    51: '毛毛雨',
    53: '小雨',
    55: '细雨',
    56: '轻冻雨',
    57: '冻雨',
    61: '小雨',
    63: '中雨',
    65: '大雨',
    66: '冻雨',
    67: '强冻雨',
    71: '小雪',
    73: '中雪',
    75: '大雪',
    77: '阵雪',
    80: '阵雨',
    81: '中阵雨',
    82: '强阵雨',
    85: '小阵雪',
    86: '大阵雪',
    95: '雷阵雨',
    96: '雷阵雨伴冰雹',
    99: '强雷暴',
  };
  return map[code] ?? '多云';
}

const CITY_PRESET_COORDS: Record<string, { lat: number; lon: number; name: string }> = {
  北京: { lat: 39.9042, lon: 116.4074, name: '北京' },
  上海: { lat: 31.2304, lon: 121.4737, name: '上海' },
  广州: { lat: 23.1291, lon: 113.2644, name: '广州' },
  深圳: { lat: 22.5431, lon: 114.0579, name: '深圳' },
  杭州: { lat: 30.2741, lon: 120.1551, name: '杭州' },
  南京: { lat: 32.0603, lon: 118.7969, name: '南京' },
  武汉: { lat: 30.5928, lon: 114.3055, name: '武汉' },
  成都: { lat: 30.5728, lon: 104.0668, name: '成都' },
  西安: { lat: 34.3416, lon: 108.9398, name: '西安' },
  天津: { lat: 39.0842, lon: 117.2009, name: '天津' },
  苏州: { lat: 31.2989, lon: 120.5853, name: '苏州' },
  重庆: { lat: 29.563, lon: 106.5516, name: '重庆' },
  合肥: { lat: 31.8206, lon: 117.2272, name: '合肥' },
  长沙: { lat: 28.2282, lon: 112.9388, name: '长沙' },
  青岛: { lat: 36.0671, lon: 120.3826, name: '青岛' },
  厦门: { lat: 24.4798, lon: 118.0894, name: '厦门' },
  哈尔滨: { lat: 45.8038, lon: 126.5349, name: '哈尔滨' },
  长春: { lat: 43.8171, lon: 125.3235, name: '长春' },
  沈阳: { lat: 41.8057, lon: 123.4315, name: '沈阳' },
  大连: { lat: 38.914, lon: 121.6147, name: '大连' },
  济南: { lat: 36.6512, lon: 117.1201, name: '济南' },
  郑州: { lat: 34.7466, lon: 113.6253, name: '郑州' },
  昆明: { lat: 25.0389, lon: 102.7183, name: '昆明' },
  兰州: { lat: 36.0611, lon: 103.8343, name: '兰州' },
  福州: { lat: 26.0745, lon: 119.2965, name: '福州' },
  香港: { lat: 22.3193, lon: 114.1694, name: '香港' },
  台北: { lat: 25.033, lon: 121.5654, name: '台北' },
};

export async function fetchWeather(cityInput: string): Promise<WeatherSnapshot> {
  const cleanCity = (cityInput || '北京').trim();
  let lat = 39.9042;
  let lon = 116.4074;
  let resolvedName = cleanCity;

  if (CITY_PRESET_COORDS[cleanCity]) {
    const preset = CITY_PRESET_COORDS[cleanCity];
    lat = preset.lat;
    lon = preset.lon;
    resolvedName = preset.name;
  } else {
    const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
      cleanCity
    )}&count=1&language=zh&format=json`;
    const geoRes = await smartFetch(geoUrl, {}, 12000);
    if (geoRes.ok) {
      const geoData = (await geoRes.json()) as {
        results?: Array<{ latitude: number; longitude: number; name: string }>;
      };
      if (geoData.results && geoData.results.length > 0) {
        lat = geoData.results[0].latitude;
        lon = geoData.results[0].longitude;
        resolvedName = geoData.results[0].name || cleanCity;
      }
    }
  }

  const weatherUrl =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
    `&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m` +
    `&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=4`;

  const res = await smartFetch(weatherUrl, {}, 15000);
  if (!res.ok) {
    throw new Error(`天气服务暂不可用 (HTTP ${res.status})`);
  }
  const data = (await res.json()) as {
    current: {
      temperature_2m: number;
      relative_humidity_2m: number;
      apparent_temperature: number;
      weather_code: number;
      wind_speed_10m: number;
    };
    daily: {
      time: string[];
      weather_code: number[];
      temperature_2m_max: number[];
      temperature_2m_min: number[];
    };
  };

  const forecast = (data.daily?.time || []).slice(1, 4).map((date, idx) => ({
    date,
    weatherCode: data.daily.weather_code[idx + 1] ?? 0,
    conditionText: weatherCodeToZh(data.daily.weather_code[idx + 1] ?? 0),
    tempMax: Math.round(data.daily.temperature_2m_max[idx + 1] ?? 0),
    tempMin: Math.round(data.daily.temperature_2m_min[idx + 1] ?? 0),
  }));

  return {
    city: resolvedName,
    temperature: Math.round(data.current.temperature_2m),
    apparentTemperature: Math.round(data.current.apparent_temperature),
    humidity: Math.round(data.current.relative_humidity_2m),
    windSpeed: Math.round(data.current.wind_speed_10m),
    weatherCode: data.current.weather_code,
    conditionText: weatherCodeToZh(data.current.weather_code),
    tempMax: Math.round(data.daily?.temperature_2m_max?.[0] ?? data.current.temperature_2m),
    tempMin: Math.round(data.daily?.temperature_2m_min?.[0] ?? data.current.temperature_2m),
    updatedAt: new Date().toISOString(),
    forecast,
  };
}

// ==========================================
// 2. Multi-Source Academic Search (OpenAlex + Crossref + arXiv)
// ==========================================

function decodeOpenAlexAbstract(inverted?: Record<string, number[]> | null): string {
  if (!inverted || typeof inverted !== 'object') return '';
  const words: Array<{ pos: number; word: string }> = [];
  for (const [word, positions] of Object.entries(inverted)) {
    if (Array.isArray(positions)) {
      for (const pos of positions) {
        words.push({ pos, word });
      }
    }
  }
  words.sort((a, b) => a.pos - b.pos);
  return words.map((w) => w.word).join(' ').slice(0, 1400);
}

function stripXmlTags(text: string): string {
  return text
    .replace(/<[^>]+>/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

function getDateDaysAgo(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

async function queryOpenAlex(query: string, daysWindow: number, limit = 12): Promise<FeedPaperItem[]> {
  const fromDate = getDateDaysAgo(daysWindow);
  const url =
    `https://api.openalex.org/works?search=${encodeURIComponent(query)}` +
    `&filter=from_publication_date:${fromDate}` +
    `&sort=publication_date:desc&per-page=${limit}`;

  const res = await smartFetch(
    url,
    { headers: { 'User-Agent': 'KairosResearchWorkbench/1.1 (mailto:kairos@local.app)' } },
    18000
  );
  if (!res.ok) return [];

  const json = (await res.json()) as {
    results?: Array<{
      id?: string;
      title?: string;
      doi?: string;
      publication_date?: string;
      cited_by_count?: number;
      authorships?: Array<{ author?: { display_name?: string } }>;
      primary_location?: {
        landing_page_url?: string;
        source?: { display_name?: string };
      };
      abstract_inverted_index?: Record<string, number[]>;
    }>;
  };

  return (json.results || [])
    .filter((item) => item.title)
    .map((item) => {
      const cleanDoi = item.doi ? item.doi.replace(/^https?:\/\/doi\.org\//i, '') : undefined;
      const authors = (item.authorships || [])
        .slice(0, 5)
        .map((a) => a.author?.display_name)
        .filter(Boolean)
        .join(', ');
      return {
        id: `oa-${cleanDoi || item.id || Math.random().toString(36).slice(2)}`,
        title: stripXmlTags(item.title || ''),
        authors: authors || 'Unknown Authors',
        journal: item.primary_location?.source?.display_name || 'OpenAlex Preprint / Journal',
        publishedDate: item.publication_date || '',
        doi: cleanDoi,
        url: item.primary_location?.landing_page_url || (cleanDoi ? `https://doi.org/${cleanDoi}` : item.id),
        abstract: decodeOpenAlexAbstract(item.abstract_inverted_index),
        source: 'OpenAlex' as const,
        citations: item.cited_by_count ?? 0,
      };
    });
}

async function queryCrossref(query: string, daysWindow: number, limit = 10): Promise<FeedPaperItem[]> {
  const fromDate = getDateDaysAgo(daysWindow);
  const url =
    `https://api.crossref.org/works?query=${encodeURIComponent(query)}` +
    `&filter=from-pub-date:${fromDate}&sort=published&order=desc&rows=${limit}`;

  const res = await smartFetch(
    url,
    { headers: { 'User-Agent': 'KairosResearchWorkbench/1.1 (mailto:kairos@local.app)' } },
    18000
  );
  if (!res.ok) return [];

  const json = (await res.json()) as {
    message?: {
      items?: Array<{
        DOI?: string;
        URL?: string;
        title?: string[];
        'container-title'?: string[];
        abstract?: string;
        'is-referenced-by-count'?: number;
        author?: Array<{ given?: string; family?: string }>;
        published?: { 'date-parts'?: number[][] };
        created?: { 'date-parts'?: number[][] };
      }>;
    };
  };

  return (json.message?.items || [])
    .filter((item) => item.title && item.title[0])
    .map((item) => {
      const parts = item.published?.['date-parts']?.[0] || item.created?.['date-parts']?.[0] || [];
      const pubDate =
        parts.length >= 3
          ? `${parts[0]}-${String(parts[1]).padStart(2, '0')}-${String(parts[2]).padStart(2, '0')}`
          : parts.length === 2
          ? `${parts[0]}-${String(parts[1]).padStart(2, '0')}-01`
          : parts[0]
          ? `${parts[0]}-01-01`
          : '';
      const authors = (item.author || [])
        .slice(0, 5)
        .map((a) => [a.given, a.family].filter(Boolean).join(' '))
        .filter(Boolean)
        .join(', ');
      return {
        id: `cr-${item.DOI || Math.random().toString(36).slice(2)}`,
        title: stripXmlTags(item.title?.[0] || ''),
        authors: authors || 'Unknown Authors',
        journal: item['container-title']?.[0] || 'Crossref Journal',
        publishedDate: pubDate,
        doi: item.DOI,
        url: item.URL || (item.DOI ? `https://doi.org/${item.DOI}` : undefined),
        abstract: item.abstract ? stripXmlTags(item.abstract).slice(0, 1400) : '',
        source: 'Crossref' as const,
        citations: item['is-referenced-by-count'] ?? 0,
      };
    });
}

async function queryArxiv(query: string, daysWindow: number, limit = 10): Promise<FeedPaperItem[]> {
  const url =
    `https://export.arxiv.org/api/query?search_query=all:${encodeURIComponent(query)}` +
    `&sortBy=submittedDate&sortOrder=descending&max_results=${limit}`;
  const res = await smartFetch(url, {}, 18000);
  if (!res.ok) return [];
  const xml = await res.text();

  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - daysWindow);

  const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g) || [];
  const results: FeedPaperItem[] = [];

  for (const entry of entries) {
    const titleMatch = entry.match(/<title>([\s\S]*?)<\/title>/);
    const summaryMatch = entry.match(/<summary>([\s\S]*?)<\/summary>/);
    const idMatch = entry.match(/<id>([\s\S]*?)<\/id>/);
    const publishedMatch = entry.match(/<published>([\s\S]*?)<\/published>/);
    const authorMatches = [...entry.matchAll(/<name>([\s\S]*?)<\/name>/g)];

    const pubDateStr = (publishedMatch?.[1] || '').slice(0, 10);
    if (pubDateStr) {
      const pubTime = new Date(pubDateStr);
      if (!Number.isNaN(pubTime.getTime()) && pubTime < cutoff) {
        continue;
      }
    }

    const title = stripXmlTags(titleMatch?.[1] || '');
    if (!title) continue;

    const authors = authorMatches
      .slice(0, 5)
      .map((m) => stripXmlTags(m[1]))
      .join(', ');
    const paperUrl = stripXmlTags(idMatch?.[1] || '');
    const arxivId = paperUrl.split('/abs/')[1] || '';

    results.push({
      id: `arxiv-${arxivId || Math.random().toString(36).slice(2)}`,
      title,
      authors: authors || 'arXiv Authors',
      journal: 'arXiv Preprint',
      publishedDate: pubDateStr,
      doi: arxivId ? `10.48550/arXiv.${arxivId.replace(/v\d+$/, '')}` : undefined,
      url: paperUrl,
      abstract: stripXmlTags(summaryMatch?.[1] || '').slice(0, 1400),
      source: 'arXiv',
    });
  }

  return results;
}

export async function fetchDailyPapers(params: {
  keywords: string[];
  sources: Array<'OpenAlex' | 'Crossref' | 'arXiv'>;
  daysWindow: 7 | 30 | 90;
}): Promise<{ items: FeedPaperItem[]; errors: string[] }> {
  const cleanKeywords = params.keywords.map((k) => k.trim()).filter(Boolean);
  if (cleanKeywords.length === 0) {
    return { items: [], errors: ['请先为该课题添加至少一个英文或中文检索关键词'] };
  }

  const queryStr = cleanKeywords.slice(0, 3).join(' ');
  const sources = params.sources.length > 0 ? params.sources : (['OpenAlex', 'Crossref', 'arXiv'] as const);
  const errors: string[] = [];

  const tasks: Array<Promise<FeedPaperItem[]>> = [];
  if (sources.includes('OpenAlex')) {
    tasks.push(
      queryOpenAlex(queryStr, params.daysWindow, 12).catch((e) => {
        errors.push(`OpenAlex: ${(e as Error).message}`);
        return [];
      })
    );
  }
  if (sources.includes('Crossref')) {
    tasks.push(
      queryCrossref(queryStr, params.daysWindow, 10).catch((e) => {
        errors.push(`Crossref: ${(e as Error).message}`);
        return [];
      })
    );
  }
  if (sources.includes('arXiv')) {
    tasks.push(
      queryArxiv(queryStr, params.daysWindow, 10).catch((e) => {
        errors.push(`arXiv: ${(e as Error).message}`);
        return [];
      })
    );
  }

  const batches = await Promise.all(tasks);
  const combined = batches.flat();

  // Deduplicate by DOI or normalized title
  const seen = new Set<string>();
  const unique: FeedPaperItem[] = [];
  for (const item of combined) {
    const key = item.doi
      ? `doi:${item.doi.toLowerCase().trim()}`
      : `t:${item.title.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fa5]/g, '')}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(item);
  }

  unique.sort((a, b) => (b.publishedDate || '').localeCompare(a.publishedDate || ''));
  return { items: unique.slice(0, 30), errors };
}

export async function lookupPaperMetadata(query: string): Promise<{
  title: string;
  authors: string;
  journal: string;
  year: string;
  doi?: string;
  url?: string;
  abstract?: string;
  citations?: number;
}> {
  const trimmed = query.trim();
  if (!trimmed) {
    throw new Error('请输入 DOI 或论文标题');
  }

  const doiMatch = trimmed.match(/10\.\d{4,9}\/[-._;()/:A-Z0-9]+/i);

  if (doiMatch) {
    const doi = doiMatch[0].replace(/[.,;]+$/, '');
    // Try Crossref first
    const crRes = await smartFetch(
      `https://api.crossref.org/works/${encodeURIComponent(doi)}`,
      { headers: { 'User-Agent': 'KairosResearchWorkbench/1.1 (mailto:kairos@local.app)' } },
      15000
    );
    if (crRes.ok) {
      const json = (await crRes.json()) as {
        message?: {
          DOI?: string;
          URL?: string;
          title?: string[];
          'container-title'?: string[];
          abstract?: string;
          'is-referenced-by-count'?: number;
          author?: Array<{ given?: string; family?: string }>;
          published?: { 'date-parts'?: number[][] };
          issued?: { 'date-parts'?: number[][] };
        };
      };
      const m = json.message;
      if (m && m.title?.[0]) {
        const yearNum = m.published?.['date-parts']?.[0]?.[0] || m.issued?.['date-parts']?.[0]?.[0];
        const authors = (m.author || [])
          .slice(0, 8)
          .map((a) => [a.given, a.family].filter(Boolean).join(' '))
          .filter(Boolean)
          .join(', ');
        return {
          title: stripXmlTags(m.title[0]),
          authors: authors || 'Unknown Authors',
          journal: m['container-title']?.[0] || '',
          year: yearNum ? String(yearNum) : '',
          doi: m.DOI || doi,
          url: m.URL || `https://doi.org/${doi}`,
          abstract: m.abstract ? stripXmlTags(m.abstract) : '',
          citations: m['is-referenced-by-count'] ?? 0,
        };
      }
    }
  }

  // Fallback to OpenAlex search by title or DOI
  const oaUrl = `https://api.openalex.org/works?search=${encodeURIComponent(trimmed)}&per-page=1`;
  const oaRes = await smartFetch(
    oaUrl,
    { headers: { 'User-Agent': 'KairosResearchWorkbench/1.1 (mailto:kairos@local.app)' } },
    15000
  );
  if (oaRes.ok) {
    const json = (await oaRes.json()) as {
      results?: Array<{
        title?: string;
        doi?: string;
        publication_year?: number;
        cited_by_count?: number;
        authorships?: Array<{ author?: { display_name?: string } }>;
        primary_location?: { landing_page_url?: string; source?: { display_name?: string } };
        abstract_inverted_index?: Record<string, number[]>;
      }>;
    };
    const item = json.results?.[0];
    if (item && item.title) {
      const cleanDoi = item.doi ? item.doi.replace(/^https?:\/\/doi\.org\//i, '') : undefined;
      return {
        title: stripXmlTags(item.title),
        authors: (item.authorships || [])
          .slice(0, 8)
          .map((a) => a.author?.display_name)
          .filter(Boolean)
          .join(', '),
        journal: item.primary_location?.source?.display_name || '',
        year: item.publication_year ? String(item.publication_year) : '',
        doi: cleanDoi,
        url: item.primary_location?.landing_page_url || (cleanDoi ? `https://doi.org/${cleanDoi}` : undefined),
        abstract: decodeOpenAlexAbstract(item.abstract_inverted_index),
        citations: item.cited_by_count ?? 0,
      };
    }
  }

  throw new Error('未找到匹配的文献元数据，请检查 DOI 或尝试使用英文标题检索');
}

// ==========================================
// 3. Gemini AI Service (Official API + Custom Proxy / OpenAI-compatible)
// ==========================================

export async function callGeminiChat(params: {
  config: GeminiConfig;
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
  contextText?: string;
}): Promise<{ reply: string; model: string }> {
  const { config, messages, contextText } = params;
  const apiKey = (config.apiKey || '').trim();
  if (!apiKey) {
    throw new Error('请先在「设置 → Gemini 接口」中填写你的 API Key');
  }

  const baseUrl = (config.baseUrl || 'https://generativelanguage.googleapis.com')
    .trim()
    .replace(/\/+$/, '');
  const model = (config.model || 'gemini-2.5-flash').trim();
  const systemInstructionText = [
    config.systemPrompt?.trim() || '你是一位专业且温暖的科研助手，请用中文清晰回答问题。',
    contextText ? `\n\n【当前科研工作台上下文】\n${contextText}` : '',
  ]
    .filter(Boolean)
    .join('');

  if (config.protocol === 'openai-compatible') {
    const endpoint = baseUrl.endsWith('/chat/completions')
      ? baseUrl
      : baseUrl.endsWith('/v1')
      ? `${baseUrl}/chat/completions`
      : `${baseUrl}/v1/chat/completions`;

    const openAiMessages = [
      { role: 'system', content: systemInstructionText },
      ...messages.map((m) => ({ role: m.role, content: m.content })),
    ];

    const res = await smartFetch(
      endpoint,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          messages: openAiMessages,
          temperature: config.temperature ?? 0.6,
        }),
      },
      60000
    );

    const text = await res.text();
    if (!res.ok) {
      throw new Error(`接口请求失败 (HTTP ${res.status})：${text.slice(0, 300)}`);
    }
    const json = JSON.parse(text) as {
      choices?: Array<{ message?: { content?: string } }>;
      error?: { message?: string };
    };
    if (json.error?.message) {
      throw new Error(json.error.message);
    }
    const reply = json.choices?.[0]?.message?.content?.trim();
    if (!reply) {
      throw new Error('接口返回内容为空，请检查模型名称或中转站配置');
    }
    return { reply, model };
  }

  // Native Google Gemini REST API (supports official host & reverse proxies)
  const cleanModel = model.replace(/^models\//, '');
  const endpoint = `${baseUrl}/v1beta/models/${encodeURIComponent(
    cleanModel
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const contents = messages.map((m) => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: m.content }],
  }));

  const body: Record<string, unknown> = {
    contents,
    generationConfig: {
      temperature: config.temperature ?? 0.6,
    },
  };

  if (systemInstructionText) {
    body.systemInstruction = {
      parts: [{ text: systemInstructionText }],
    };
  }

  const res = await smartFetch(
    endpoint,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify(body),
    },
    60000
  );

  const rawText = await res.text();
  if (!res.ok) {
    let detail = rawText.slice(0, 320);
    try {
      const parsedErr = JSON.parse(rawText) as { error?: { message?: string } };
      if (parsedErr.error?.message) detail = parsedErr.error.message;
    } catch {
      // ignore
    }
    throw new Error(`Gemini 请求失败 (HTTP ${res.status})：${detail}`);
  }

  const json = JSON.parse(rawText) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
      finishReason?: string;
    }>;
    error?: { message?: string };
  };

  if (json.error?.message) {
    throw new Error(json.error.message);
  }

  const parts = json.candidates?.[0]?.content?.parts || [];
  const reply = parts
    .map((p) => p.text || '')
    .join('\n')
    .trim();

  if (!reply) {
    throw new Error('Gemini 未返回有效文本，可能触发了安全过滤或模型名不正确');
  }
  return { reply, model: cleanModel };
}

// ==========================================
// 4. App Version & Update Checker
// ==========================================

function compareSemver(a: string, b: string): number {
  const pa = a.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export async function checkAppUpdate(
  currentVersion: string,
  manifestUrl?: string
): Promise<UpdateCheckResult> {
  const trimmedUrl = (manifestUrl || '').trim();
  if (!trimmedUrl) {
    return {
      currentVersion,
      hasUpdate: false,
      message:
        '当前未配置在线更新地址。你可以在此处填入 GitHub Releases API 或自定义 latest.json 地址实现一键检测；也可随时重新打包新安装包覆盖安装，本地科研数据会自动保留。',
    };
  }

  const res = await smartFetch(
    trimmedUrl,
    { headers: { 'User-Agent': `Kairos/${currentVersion}`, Accept: 'application/json' } },
    15000
  );
  if (!res.ok) {
    throw new Error(`无法连接更新源 (HTTP ${res.status})`);
  }

  const data = (await res.json()) as {
    tag_name?: string;
    version?: string;
    body?: string;
    notes?: string;
    html_url?: string;
    downloadUrl?: string;
    published_at?: string;
    assets?: Array<{ name?: string; browser_download_url?: string }>;
  };

  const latestVersion = (data.version || data.tag_name || '').replace(/^v/i, '').trim();
  if (!latestVersion) {
    throw new Error('更新源 JSON 中未包含 version 或 tag_name 字段');
  }

  const exeAsset = data.assets?.find((a) => a.name?.toLowerCase().endsWith('.exe'));
  const downloadUrl = data.downloadUrl || exeAsset?.browser_download_url || data.html_url;
  const hasUpdate = compareSemver(latestVersion, currentVersion) > 0;

  return {
    currentVersion,
    latestVersion,
    hasUpdate,
    releaseNotes: data.notes || data.body || '',
    downloadUrl,
    publishedAt: data.published_at,
    message: hasUpdate
      ? `发现新版本 v${latestVersion}（当前 v${currentVersion}），可点击下载新版安装包直接升级！`
      : `当前已是最新版本 (v${currentVersion})。`,
  };
}
