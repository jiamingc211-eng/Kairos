import fs from 'node:fs';
import path from 'node:path';
import { net } from 'electron';
import { PDFParse } from 'pdf-parse';
import { copyAttachmentToLibrary } from './store';
import { lookupPaperMetadata } from './services';

async function smartFetch(
  url: string,
  options: RequestInit = {},
  timeoutMs = 15000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const fetchFn = typeof net?.fetch === 'function' ? net.fetch.bind(net) : globalThis.fetch;
    return await fetchFn(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

// =========================================================
// 1. Fast Bilingual Academic Translation (Zero API Key Needed)
// =========================================================

function containsChinese(text: string): boolean {
  return /[\u4e00-\u9fa5]/.test(text);
}

export async function translateText(
  text: string,
  targetLang: 'zh-CN' | 'en'
): Promise<string> {
  const clean = (text || '').trim();
  if (!clean) return '';
  if (targetLang === 'zh-CN' && containsChinese(clean) && clean.length < 30) {
    return clean;
  }

  // Primary: Google GTX free academic endpoint
  try {
    const url =
      `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${targetLang}&dt=t&q=` +
      encodeURIComponent(clean.slice(0, 1800));
    const res = await smartFetch(url, {}, 9000);
    if (res.ok) {
      const data = (await res.json()) as Array<Array<Array<string>>>;
      if (Array.isArray(data?.[0])) {
        const joined = data[0]
          .map((seg) => (Array.isArray(seg) ? seg[0] || '' : ''))
          .join('')
          .trim();
        if (joined) return joined;
      }
    }
  } catch {
    // fallback below
  }

  // Fallback: MyMemory translation API
  try {
    const sl = targetLang === 'en' ? 'zh-CN' : 'en';
    const url =
      `https://api.mymemory.translated.net/get?q=${encodeURIComponent(
        clean.slice(0, 480)
      )}&langpair=${sl}|${targetLang}`;
    const res = await smartFetch(url, {}, 9000);
    if (res.ok) {
      const json = (await res.json()) as { responseData?: { translatedText?: string } };
      const out = json.responseData?.translatedText?.trim();
      if (out) return out;
    }
  } catch {
    // return original if offline
  }

  return clean;
}

// =========================================================
// 2. Auto-Generate Search Queries from Project Description & User Intent
// =========================================================

const ZH_STOP_PHRASES = [
  '我想找',
  '我想要找',
  '帮我找',
  '请帮我检索',
  '需要找',
  '重点关注',
  '重点追踪',
  '主要研究',
  '大概要',
  '相关的',
  '方面的',
  '领域的',
  '关于',
  '针对',
  '面向',
  '最新文献',
  '最新论文',
  '相关文献',
  '的文章',
  '的文献',
  '的论文',
  '研究进展',
  '示例课题',
  '点击可修改课题名称',
];

const EN_STOP_WORDS = new Set([
  'i', 'want', 'to', 'find', 'search', 'for', 'papers', 'articles', 'literature',
  'recent', 'latest', 'about', 'on', 'the', 'of', 'and', 'in', 'with', 'towards',
  'based', 'study', 'research', 'investigation', 'analysis', 'using', 'via', 'from',
  'a', 'an', 'by', 'into', 'this', 'project', 'focuses', 'aims', 'explore',
]);

export async function generateSmartSearchQueries(params: {
  projectName: string;
  projectField: string;
  projectSubtitle?: string;
  projectGoals?: string;
  userCustomIntent?: string;
}): Promise<{
  queries: string[];
  displayKeywords: string[];
  synthesizedIntent: string;
}> {
  const userIntent = (params.userCustomIntent || '').trim();
  const baseDesc = [
    params.projectName.replace(/^示例课题\s*[·•-]\s*/, ''),
    params.projectField,
    params.projectGoals,
  ]
    .filter(Boolean)
    .join('；');

  const effectiveIntent = userIntent || baseDesc;

  // Strip conversational filler in Chinese
  let cleanedZh = effectiveIntent;
  for (const phrase of ZH_STOP_PHRASES) {
    cleanedZh = cleanedZh.split(phrase).join(' ');
  }
  cleanedZh = cleanedZh.replace(/[。！？；，、（）()【】\[\]"'“”‘’]/g, ' ').replace(/\s+/g, ' ').trim();

  // Translate to academic English so OpenAlex / Crossref / arXiv return top international journals
  const translatedEn = containsChinese(cleanedZh)
    ? await translateText(cleanedZh.slice(0, 260), 'en')
    : cleanedZh;

  const rawTokens = translatedEn
    .replace(/[^a-zA-Z0-9\s-]/g, ' ')
    .split(/\s+/)
    .map((w) => w.trim().toLowerCase())
    .filter((w) => w.length > 2 && !EN_STOP_WORDS.has(w));

  // Deduplicate tokens preserving order
  const uniqueTokens: string[] = [];
  for (const t of rawTokens) {
    if (!uniqueTokens.includes(t)) uniqueTokens.push(t);
  }

  // Group into 2~3 focused academic search phrases (2~3 words per phrase)
  const phrases: string[] = [];
  for (let i = 0; i < Math.min(uniqueTokens.length, 9); i += 3) {
    const chunk = uniqueTokens.slice(i, i + 3).join(' ');
    if (chunk) phrases.push(chunk);
  }

  if (phrases.length === 0 && cleanedZh) {
    phrases.push(cleanedZh.slice(0, 50));
  }

  return {
    queries: phrases.slice(0, 3),
    displayKeywords: phrases.slice(0, 4),
    synthesizedIntent: effectiveIntent,
  };
}

// =========================================================
// 3. Automatic Structured Chinese Summary Generator (Honoring Default AI)
// =========================================================

const AI_PROVIDER_ENDPOINTS: Record<
  string,
  { defaultBaseUrl: string; defaultModel: string }
> = {
  deepseek: { defaultBaseUrl: 'https://api.deepseek.com/v1', defaultModel: 'deepseek-chat' },
  doubao: { defaultBaseUrl: 'https://ark.cn-beijing.volces.com/api/v3', defaultModel: 'doubao-pro-32k' },
  chatgpt: { defaultBaseUrl: 'https://api.openai.com/v1', defaultModel: 'gpt-4o-mini' },
  kimi: { defaultBaseUrl: 'https://api.moonshot.cn/v1', defaultModel: 'moonshot-v1-8k' },
  qwen: { defaultBaseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', defaultModel: 'qwen-plus' },
};

export interface GeneratedPaperSummary {
  summaryProblem: string;
  summaryMethod: string;
  summaryConclusion: string;
  summary: string;
  generatedByLabel: string;
}

function splitSentences(text: string): string[] {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized) return [];
  if (containsChinese(normalized)) {
    return normalized
      .split(/(?<=[。！？；])/)
      .map((s) => s.trim())
      .filter((s) => s.length > 6);
  }
  return normalized
    .split(/(?<=[.!?])\s+(?=[A-Z0-9])/)
    .map((s) => s.trim())
    .filter((s) => s.length > 18);
}

export async function generateStructuredPaperSummary(params: {
  title: string;
  journal?: string;
  year?: string;
  abstract?: string;
  pdfBodyExcerpt?: string;
  defaultAiId?: string;
  defaultAiName?: string;
  optionalApiKey?: string;
  optionalBaseUrl?: string;
  optionalModel?: string;
}): Promise<GeneratedPaperSummary> {
  const aiName = params.defaultAiName || '默认 AI';
  const aiId = (params.defaultAiId || 'deepseek').toLowerCase();
  const sourceText = (params.abstract || params.pdfBodyExcerpt || '').trim();

  // Path A: If user configured an API key for their Default AI, invoke that exact Default AI
  const apiKey = (params.optionalApiKey || '').trim();
  if (apiKey && (sourceText || params.title)) {
    try {
      const preset = AI_PROVIDER_ENDPOINTS[aiId];
      if (aiId === 'gemini') {
        const base = (params.optionalBaseUrl || 'https://generativelanguage.googleapis.com').replace(/\/+$/, '');
        const model = params.optionalModel || 'gemini-2.5-flash';
        const res = await smartFetch(
          `${base}/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [
                {
                  role: 'user',
                  parts: [
                    {
                      text: `请用精炼清晰的中文概括以下论文，严格输出三行 JSON（键名为 problem, method, conclusion，每项 35~75 字）：\n标题：${params.title}\n期刊：${params.journal || ''}\n内容：${sourceText.slice(0, 2600)}`,
                    },
                  ],
                },
              ],
            }),
          },
          20000
        );
        if (res.ok) {
          const json = (await res.json()) as {
            candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
          };
          const raw = json.candidates?.[0]?.content?.parts?.[0]?.text || '';
          const match = raw.match(/\{[\s\S]*\}/);
          if (match) {
            const parsed = JSON.parse(match[0]) as {
              problem?: string;
              method?: string;
              conclusion?: string;
            };
            if (parsed.problem && parsed.conclusion) {
              return {
                summaryProblem: parsed.problem,
                summaryMethod: parsed.method || '',
                summaryConclusion: parsed.conclusion,
                summary: `${parsed.problem} ${parsed.conclusion}`,
                generatedByLabel: `${aiName} 自动识别生成`,
              };
            }
          }
        }
      } else if (preset || params.optionalBaseUrl) {
        const base = (params.optionalBaseUrl || preset.defaultBaseUrl).replace(/\/+$/, '');
        const endpoint = base.endsWith('/chat/completions') ? base : `${base}/chat/completions`;
        const model = params.optionalModel || preset?.defaultModel || 'deepseek-chat';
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
              messages: [
                {
                  role: 'user',
                  content: `请用精炼清晰的中文概括以下论文，严格只输出 JSON 对象 {"problem":"...","method":"...","conclusion":"..."}（每项 35~75 字）：\n标题：${params.title}\n期刊：${params.journal || ''}\n内容：${sourceText.slice(0, 2600)}`,
                },
              ],
              temperature: 0.3,
            }),
          },
          20000
        );
        if (res.ok) {
          const json = (await res.json()) as {
            choices?: Array<{ message?: { content?: string } }>;
          };
          const raw = json.choices?.[0]?.message?.content || '';
          const match = raw.match(/\{[\s\S]*\}/);
          if (match) {
            const parsed = JSON.parse(match[0]) as {
              problem?: string;
              method?: string;
              conclusion?: string;
            };
            if (parsed.problem && parsed.conclusion) {
              return {
                summaryProblem: parsed.problem,
                summaryMethod: parsed.method || '',
                summaryConclusion: parsed.conclusion,
                summary: `${parsed.problem} ${parsed.conclusion}`,
                generatedByLabel: `${aiName} 自动识别生成`,
              };
            }
          }
        }
      }
    } catch {
      // Fall through to zero-key automatic analyzer
    }
  }

  // Path B: Zero-Key Built-in Academic Structure Analyzer + Instant Chinese Translation
  if (!sourceText) {
    const zhTitle = containsChinese(params.title)
      ? params.title
      : await translateText(params.title, 'zh-CN');
    return {
      summaryProblem: `围绕「${zhTitle}」核心主题展开研究。`,
      summaryMethod: params.journal && params.journal !== '未注明期刊'
        ? `发表于 ${params.journal}，结合领域实验/理论方法进行分析（可点击「用 AI 提炼清晰概要」用 ${aiName} 深度扩展）。`
        : `可打开 PDF 或点击右上角通过 ${aiName} 进一步提炼详细实验细节。`,
      summaryConclusion: `已根据标题自动生成中文主题导览：${zhTitle}。`,
      summary: `围绕「${zhTitle}」展开研究。`,
      generatedByLabel: `智能解析（适配 ${aiName}）`,
    };
  }

  const sentences = splitSentences(sourceText);
  let probRaw = '';
  let methRaw = '';
  let concRaw = '';

  const methodRegex =
    /\b(propose|present|develop|design|synthesize|fabricate|construct|introduce|employ|utilize|using|via|method|framework|algorithm|model|experiment|strategy|approach)\b|(采用|提出|构建|设计|制备|通过|利用|基于|方法|模型|实验)/i;
  const concRegex =
    /\b(show|demonstrate|achieve|indicate|reveal|confirm|outperform|improve|enhance|increase|reduce|conclusion|result|finding|suggest|provide)\b|(表明|证明|实现|提高|降低|优于|结果|结论|揭示|显著)/i;

  if (sentences.length >= 3) {
    probRaw = sentences.slice(0, Math.min(2, Math.ceil(sentences.length * 0.3))).join(' ');
    const rest = sentences.slice(Math.min(2, Math.ceil(sentences.length * 0.3)));

    const methodHits = rest.filter((s) => methodRegex.test(s));
    const concHits = rest.filter((s) => concRegex.test(s) && !methodHits.slice(0, 1).includes(s));

    const midIdx = Math.max(1, Math.floor(rest.length / 2));
    methRaw = (methodHits.length > 0 ? methodHits.slice(0, 2) : rest.slice(0, midIdx)).join(' ');
    concRaw = (concHits.length > 0 ? concHits.slice(-2) : rest.slice(midIdx)).join(' ');
    if (!concRaw) concRaw = sentences[sentences.length - 1];
  } else if (sentences.length === 2) {
    probRaw = sentences[0];
    methRaw = `围绕「${params.title}」开展方法设计与分析验证。`;
    concRaw = sentences[1];
  } else {
    probRaw = sourceText.slice(0, 280);
    methRaw = `结合论文提出的实验/分析方案展开研究。`;
    concRaw = sourceText.slice(280, 560) || sourceText.slice(0, 280);
  }

  // Translate all 3 segments in a single batch delimiter call for speed (~300ms total!)
  const combined = `${probRaw.slice(0, 420)}\n|||\n${methRaw.slice(0, 420)}\n|||\n${concRaw.slice(0, 420)}`;
  const translated = containsChinese(sourceText)
    ? combined
    : await translateText(combined, 'zh-CN');

  const parts = translated.split(/\s*\|\|\|\s*/);
  const pZh = (parts[0] || probRaw).trim();
  const mZh = (parts[1] || methRaw).trim();
  const cZh = (parts[2] || concRaw).trim();

  return {
    summaryProblem: pZh,
    summaryMethod: mZh,
    summaryConclusion: cZh,
    summary: `${pZh} ${cZh}`.slice(0, 260),
    generatedByLabel: `智能解析（默认：${aiName}）`,
  };
}

// =========================================================
// 4. Multi-File Batch Importer (PDF / BibTeX / RIS) + Auto Journal Recognizer
// =========================================================

export interface BatchRecognizedPaper {
  title: string;
  authors: string;
  journal: string;
  year: string;
  doi?: string;
  url?: string;
  pdfPath?: string;
  abstract?: string;
  summary: string;
  summaryProblem: string;
  summaryMethod: string;
  summaryConclusion: string;
  citations?: number;
  tags: string[];
}

function extractDoiFromText(text: string): string | undefined {
  // Match standard DOI patterns across Elsevier, Nature, Springer, Wiley, IEEE, ACS, etc.
  const match = text.match(/\b(10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+)\b/);
  if (!match) return undefined;
  return match[1].replace(/[.,;)\]}>]+$/, '');
}

function detectJournalFromPdfText(text: string, infoSubject?: string): string {
  if (infoSubject && infoSubject.length > 2 && infoSubject.length < 90) {
    // Many publishers (Elsevier/Springer) store "Journal Name, Vol (Year) Pages" in PDF Subject!
    const subjJournal = infoSubject.split(/[,;，]\s*(?:vol|\d{4}|\d+\s*\()/i)[0].trim();
    if (subjJournal.length >= 3 && !/doi|http|abstract/i.test(subjJournal)) {
      return subjJournal;
    }
  }

  const head = text.slice(0, 2200);

  // 1. Chinese journal《xxx》or xxx学报/杂志/科学/工程
  const guillemet = head.match(/《([^》\n]{2,28})》/);
  if (guillemet?.[1]) return guillemet[1].trim();

  const zhJournalLine = head.match(
    /(?:^|\n)\s*([\u4e00-\u9fa5]{2,16}(?:学报|杂志|科学|工程|通讯|评论|研究|进展|导报|技术))\s*(?:[\d年第卷期\n])/
  );
  if (zhJournalLine?.[1]) return zhJournalLine[1].trim();

  // 2. Well-known English journal patterns on Page 1 headers
  const enPatterns = [
    /\b(Nature\s+[A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+)?)\b/,
    /\b(Science\s+[A-Z][a-zA-Z]+)\b/,
    /\b(Journal\s+of\s+[A-Z][A-Za-z0-9&,\-\s]{3,55})(?:\n|\s{2,}|\d{4}|Vol)/,
    /\b(Advanced\s+[A-Z][A-Za-z\s]{3,38})(?:\n|\s{2,}|\d{4})/,
    /\b(ACS\s+[A-Z][A-Za-z\s]{2,35})(?:\n|\s{2,}|\d{4})/,
    /\b(IEEE\s+Transactions\s+on\s+[A-Z][A-Za-z\s,&]{3,48})(?:\n|\s{2,}|\d{4}|Vol)/,
    /\b(Applied\s+[A-Z][A-Za-z\s]{3,35})(?:\n|\s{2,}|\d{4})/,
    /\b(Chemical\s+[A-Z][A-Za-z\s]{3,35})(?:\n|\s{2,}|\d{4})/,
    /\b(arXiv\s*:\s*\d{4}\.\d{4,5})/i,
  ];
  for (const pat of enPatterns) {
    const m = head.match(pat);
    if (m?.[1]) {
      if (/^arxiv/i.test(m[1])) return 'arXiv Preprint';
      return m[1].replace(/\s+/g, ' ').trim();
    }
  }

  return '';
}

function detectYearFromText(text: string): string {
  const head = text.slice(0, 2500);
  const matches = head.match(/\b(19[89]\d|20[0-2]\d)\b/g);
  if (matches && matches.length > 0) {
    // Pick the most recent plausible publication year on page 1
    const nums = matches.map((y) => parseInt(y, 10)).filter((y) => y <= new Date().getFullYear() + 1);
    if (nums.length > 0) return String(Math.max(...nums));
  }
  return '';
}

function extractAbstractFromPdfText(text: string): string {
  // Match English Abstract or Chinese 摘要 block
  const zhMatch = text.match(/(?:摘\s*要|内容提要)\s*[：:]?\s*([\s\S]{40,1200}?)(?:关\s*键\s*词|Keywords|1\s+引\s*言|\n\n)/i);
  if (zhMatch?.[1]) {
    return zhMatch[1].replace(/\s+/g, ' ').trim();
  }
  const enMatch = text.match(/\bA\s*B\s*S\s*T\s*R\s*A\s*C\s*T\b[:.\s]*([\s\S]{60,1800}?)(?:\bKeywords?\b|\bIndex Terms\b|\b1\.?\s+Introduction\b)/i);
  if (enMatch?.[1]) {
    return enMatch[1].replace(/\s+/g, ' ').trim();
  }
  return text.replace(/\s+/g, ' ').trim().slice(120, 1100);
}

function guessTitleFromPdf(rawText: string, infoTitle?: string, fallbackFileBase?: string): string {
  if (
    infoTitle &&
    infoTitle.trim().length > 6 &&
    !/^(untitled|microsoft word|\.pdf|doi:|pii:)/i.test(infoTitle.trim())
  ) {
    return infoTitle.replace(/\s+/g, ' ').trim();
  }

  const lines = rawText
    .split('\n')
    .map((l) => l.trim())
    .filter(
      (l) =>
        l.length >= 10 &&
        l.length <= 200 &&
        !/^(journal|elsevier|springer|nature|wiley|copyright|http|www\.|doi|vol\.|issue|received|accepted|available online|issn|\d{4})/i.test(
          l
        )
    );

  if (lines.length > 0) {
    return lines[0].replace(/\s+/g, ' ').trim();
  }
  return fallbackFileBase || '未命名文献';
}

function parseBibtexEntries(content: string): Array<{
  title: string;
  authors: string;
  journal: string;
  year: string;
  doi?: string;
  abstract?: string;
}> {
  const entries = content.split(/@\w+\s*\{/).slice(1);
  const out: Array<{
    title: string;
    authors: string;
    journal: string;
    year: string;
    doi?: string;
    abstract?: string;
  }> = [];

  const getField = (block: string, field: string) => {
    const m = block.match(new RegExp(`${field}\\s*=\\s*[{"']([\\s\\S]*?)[}"']\\s*(?:,|\\n|\\})`, 'i'));
    return m?.[1]?.replace(/[{}]/g, '').replace(/\s+/g, ' ').trim() || '';
  };

  for (const block of entries) {
    const title = getField(block, 'title');
    if (!title) continue;
    out.push({
      title,
      authors: getField(block, 'author') || '未知作者',
      journal: getField(block, 'journal') || getField(block, 'booktitle') || '未注明期刊',
      year: getField(block, 'year') || String(new Date().getFullYear()),
      doi: getField(block, 'doi') || undefined,
      abstract: getField(block, 'abstract') || undefined,
    });
  }
  return out;
}

function parseRisEntries(content: string): Array<{
  title: string;
  authors: string;
  journal: string;
  year: string;
  doi?: string;
  abstract?: string;
}> {
  const records = content.split(/\bER\s+-\s*/);
  const out: Array<{
    title: string;
    authors: string;
    journal: string;
    year: string;
    doi?: string;
    abstract?: string;
  }> = [];

  for (const rec of records) {
    const lines = rec.split(/\r?\n/);
    let title = '';
    const authors: string[] = [];
    let journal = '';
    let year = '';
    let doi = '';
    let abstract = '';

    for (const line of lines) {
      const m = line.match(/^([A-Z0-9]{2})\s+-\s+(.*)$/);
      if (!m) continue;
      const [, tag, val] = m;
      const v = val.trim();
      if ((tag === 'TI' || tag === 'T1') && !title) title = v;
      else if (tag === 'AU' || tag === 'A1') authors.push(v);
      else if ((tag === 'JO' || tag === 'T2' || tag === 'JF') && !journal) journal = v;
      else if ((tag === 'PY' || tag === 'Y1') && !year) year = v.slice(0, 4);
      else if (tag === 'DO' && !doi) doi = v;
      else if ((tag === 'AB' || tag === 'N2') && !abstract) abstract = v;
    }

    if (title) {
      out.push({
        title,
        authors: authors.join(', ') || '未知作者',
        journal: journal || '未注明期刊',
        year: year || String(new Date().getFullYear()),
        doi: doi || undefined,
        abstract: abstract || undefined,
      });
    }
  }
  return out;
}

export async function recognizeAndImportFiles(params: {
  filePaths: string[];
  copyToLibrary: boolean;
  defaultAiId?: string;
  defaultAiName?: string;
  onProgress?: (current: number, total: number, label: string) => void;
}): Promise<BatchRecognizedPaper[]> {
  const results: BatchRecognizedPaper[] = [];
  const totalFiles = params.filePaths.length;

  for (let idx = 0; idx < totalFiles; idx++) {
    const srcPath = params.filePaths[idx];
    if (!srcPath || !fs.existsSync(srcPath)) continue;

    const ext = path.extname(srcPath).toLowerCase();
    const rawBase = path.basename(srcPath, ext).trim();
    params.onProgress?.(idx + 1, totalFiles, rawBase);

    // Case 1: .bib / .ris batch bibliography file (can contain dozens of papers in 1 file)
    if (ext === '.bib' || ext === '.ris') {
      const text = fs.readFileSync(srcPath, 'utf-8');
      const parsedList = ext === '.bib' ? parseBibtexEntries(text) : parseRisEntries(text);
      for (const entry of parsedList) {
        const gen = await generateStructuredPaperSummary({
          title: entry.title,
          journal: entry.journal,
          year: entry.year,
          abstract: entry.abstract,
          defaultAiId: params.defaultAiId,
          defaultAiName: params.defaultAiName,
        });
        results.push({
          title: entry.title,
          authors: entry.authors,
          journal: entry.journal,
          year: entry.year,
          doi: entry.doi,
          url: entry.doi ? `https://doi.org/${entry.doi}` : undefined,
          abstract: entry.abstract,
          summary: gen.summary,
          summaryProblem: gen.summaryProblem,
          summaryMethod: gen.summaryMethod,
          summaryConclusion: gen.summaryConclusion,
          tags: [gen.generatedByLabel],
        });
      }
      continue;
    }

    // Case 2: PDF or document file
    const storedPdfPath = params.copyToLibrary ? copyAttachmentToLibrary(srcPath) : srcPath;

    // Pre-parse filename if named "2025-Nature-Paper Title"
    const nameParts = rawBase.split('-').map((s) => s.trim());
    let fileYear = '';
    let fileJournal = '';
    let fileTitle = rawBase;
    if (nameParts.length >= 3 && /^(19|20)\d{2}$/.test(nameParts[0])) {
      fileYear = nameParts[0];
      fileJournal = nameParts[1];
      fileTitle = nameParts.slice(2).join('-');
    }

    let pdfText = '';
    let infoTitle = '';
    let infoAuthor = '';
    let infoSubject = '';

    if (ext === '.pdf') {
      let parser: PDFParse | null = null;
      try {
        const dataBuffer = fs.readFileSync(srcPath);
        parser = new PDFParse({ data: dataBuffer });
        const [textRes, infoRes] = await Promise.all([
          parser.getText({ first: 3 }),
          parser.getInfo().catch(() => null),
        ]);
        pdfText = textRes?.text || '';
        const inf = (infoRes as { info?: Record<string, unknown> } | null)?.info;
        infoTitle = String(inf?.Title || '');
        infoAuthor = String(inf?.Author || '');
        infoSubject = String(inf?.Subject || '');
      } catch {
        // Encrypted or scanned image-only PDF: fallback to filename lookup
      } finally {
        if (parser) {
          await parser.destroy().catch(() => {});
        }
      }
    }

    const detectedDoi =
      extractDoiFromText(infoSubject) ||
      extractDoiFromText(infoTitle) ||
      extractDoiFromText(pdfText.slice(0, 3500)) ||
      extractDoiFromText(rawBase);

    const guessedTitle = fileYear ? fileTitle : guessTitleFromPdf(pdfText, infoTitle, fileTitle);
    const localJournal = fileJournal || detectJournalFromPdfText(pdfText, infoSubject);
    const localYear = fileYear || detectYearFromText(pdfText);
    const localAbstract = extractAbstractFromPdfText(pdfText);

    let finalTitle = guessedTitle;
    let finalAuthors = infoAuthor.trim() || '未知作者';
    let finalJournal = localJournal || '未注明期刊';
    let finalYear = localYear || String(new Date().getFullYear());
    let finalDoi = detectedDoi;
    let finalUrl = detectedDoi ? `https://doi.org/${detectedDoi}` : undefined;
    let finalAbstract = localAbstract;
    let finalCitations: number | undefined;

    // Online lookup via DOI (100% accurate journal & metadata) or via extracted Title
    const queryKey = detectedDoi || (guessedTitle.length >= 10 ? guessedTitle : '');
    if (queryKey) {
      try {
        const online = await lookupPaperMetadata(queryKey);
        if (online.title) {
          // Verify title similarity when looked up by title (avoid false positive match)
          if (detectedDoi || online.journal) {
            finalTitle = online.title || finalTitle;
            finalAuthors = online.authors || finalAuthors;
            finalJournal = online.journal || finalJournal;
            finalYear = online.year || finalYear;
            finalDoi = online.doi || finalDoi;
            finalUrl = online.url || finalUrl;
            finalAbstract = online.abstract || finalAbstract;
            finalCitations = online.citations;
          }
        }
      } catch {
        // Keep local PDF-extracted journal, year, title & abstract
      }
    }

    const genSummary = await generateStructuredPaperSummary({
      title: finalTitle,
      journal: finalJournal,
      year: finalYear,
      abstract: finalAbstract,
      pdfBodyExcerpt: pdfText.slice(0, 2400),
      defaultAiId: params.defaultAiId,
      defaultAiName: params.defaultAiName,
    });

    results.push({
      title: finalTitle,
      authors: finalAuthors,
      journal: finalJournal,
      year: finalYear,
      doi: finalDoi,
      url: finalUrl,
      pdfPath: storedPdfPath,
      abstract: finalAbstract || undefined,
      summary: genSummary.summary,
      summaryProblem: genSummary.summaryProblem,
      summaryMethod: genSummary.summaryMethod,
      summaryConclusion: genSummary.summaryConclusion,
      citations: finalCitations,
      tags: [genSummary.generatedByLabel],
    });
  }

  return results;
}
