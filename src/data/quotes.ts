import type { AiWebLink, QuoteItem, ThemeId } from '../types/models';

export const PRESET_AI_CATALOG: AiWebLink[] = [
  {
    id: 'deepseek',
    name: 'DeepSeek',
    url: 'https://chat.deepseek.com',
    tagline: '深度推理、公式推导与中文科研分析利器',
    badgeColor: '#3B6EF6',
  },
  {
    id: 'doubao',
    name: '豆包',
    url: 'https://www.doubao.com/chat/',
    tagline: '中文流畅自然，适合文献速读、润色与日常问答',
    badgeColor: '#2596FF',
  },
  {
    id: 'gemini',
    name: 'Gemini',
    url: 'https://gemini.google.com/app',
    tagline: '长上下文多模态强项，适合整篇英文论文精读',
    badgeColor: '#1E5EFF',
  },
  {
    id: 'chatgpt',
    name: 'ChatGPT',
    url: 'https://chatgpt.com',
    tagline: '综合科研写作、代码调试与英文润色全能助手',
    badgeColor: '#10A37F',
  },
  {
    id: 'kimi',
    name: 'Kimi',
    url: 'https://kimi.moonshot.cn',
    tagline: '支持直接拖入长篇 PDF 文献解析与总结',
    badgeColor: '#161925',
  },
  {
    id: 'qwen',
    name: '通义千问',
    url: 'https://tongyi.aliyun.com/qianwen/',
    tagline: '长文档阅读、中英翻译与代码辅助均衡好用',
    badgeColor: '#615CED',
  },
  {
    id: 'yuanbao',
    name: '腾讯元宝',
    url: 'https://yuanbao.tencent.com/chat',
    tagline: '支持混元与 DeepSeek 双模型及公众号/学术搜索',
    badgeColor: '#00C58E',
  },
  {
    id: 'claude',
    name: 'Claude',
    url: 'https://claude.ai',
    tagline: '逻辑严谨细腻，擅长学术论证结构与代码工程',
    badgeColor: '#D97757',
  },
  {
    id: 'metaso',
    name: '秘塔 AI 搜索',
    url: 'https://metaso.cn',
    tagline: '学术模式直达文献出处，快速调研陌生领域',
    badgeColor: '#235FE8',
  },
  {
    id: 'perplexity',
    name: 'Perplexity',
    url: 'https://www.perplexity.ai',
    tagline: '国际实时学术溯源问答与文献交叉查证',
    badgeColor: '#20808D',
  },
  {
    id: 'chatglm',
    name: '智谱清言',
    url: 'https://chatglm.cn',
    tagline: '清华系科研大模型，内置论文阅读与学术辅助智能体',
    badgeColor: '#3B6EF6',
  },
  {
    id: 'consensus',
    name: 'Consensus 学术搜',
    url: 'https://consensus.app',
    tagline: '仅基于真实同行评审论文提炼科学共识与证据',
    badgeColor: '#1E40AF',
  },
];

export const DEFAULT_AI_LINKS: AiWebLink[] = PRESET_AI_CATALOG.slice(0, 5);

export const BUILTIN_QUOTES: QuoteItem[] = [
  {
    id: 'q1',
    text: '生活中没有什么可怕的东西，只有需要去理解的东西。现在正是需要更多理解的时刻。',
    author: '玛丽·居里 (Marie Curie)',
  },
  {
    id: 'q2',
    text: '提出一个问题往往比解决一个问题更重要，因为提出新的问题需要创造性的想象力。',
    author: '阿尔伯特·爱因斯坦',
  },
  {
    id: 'q3',
    text: '不要因为走得慢而焦虑，科研的每一次微小验证，都在把未知的边界向前推进一步。',
    author: 'Kairos · 致今日的你',
  },
  {
    id: 'q4',
    text: '科学上没有平坦的大道，只有不畏劳苦沿着陡峭山路攀登的人，才有希望达到光辉的顶点。',
    author: '卡尔·马克思',
  },
  {
    id: 'q5',
    text: '我宁愿带着无法解答的疑问去探索，也不愿接受未经检验的答案。',
    author: '理查德·费曼 (Richard Feynman)',
  },
  {
    id: 'q6',
    text: '青蒿素是传统中医药送给世界人民的礼物，而科研人的坚持，是把微光汇成火炬的力量。',
    author: '屠呦呦 科研精神',
  },
  {
    id: 'q7',
    text: '聪明的本质在于勤奋，天才的底色在于日复一日的积累。',
    author: '华罗庚',
  },
  {
    id: 'q8',
    text: '一次失败的实验从不是白费，它用最诚实的数据帮你排除了一条错误路径。',
    author: '实验室手记',
  },
  {
    id: 'q9',
    text: '机会总是垂青于有准备的头脑。',
    author: '路易·巴斯德 (Louis Pasteur)',
  },
  {
    id: 'q10',
    text: '保持好奇心与松弛感：当你真正享受发现的乐趣时，突破往往会悄然降临。',
    author: 'Kairos · 每日微光',
  },
  {
    id: 'q11',
    text: '读书是易事，思索是难事，但两者缺一，便全无用处。',
    author: '本杰明·富兰克林',
  },
  {
    id: 'q12',
    text: '既要仰望星空，看清领域的宏观格局；也要脚踏实地，把今天的对照组和图表做到扎实。',
    author: '科研人的自我修养',
  },
  {
    id: 'q13',
    text: '凡事预则立，不预则废。把大课题拆解成今天能完成的小步骤，焦虑就会化作笃定。',
    author: '《礼记·中庸》与现代科研法',
  },
  {
    id: 'q14',
    text: '科学是一种与大自然对话的艺术，耐心倾听数据背后的声音，它总会给你惊喜。',
    author: '林纳斯·鲍林 (Linus Pauling)',
  },
  {
    id: 'q15',
    text: '今天的每一篇精读笔记和每一组可靠数据，都在为未来的你铺就从容的底气。',
    author: 'Kairos · 致坚持的你',
  },
  {
    id: 'q16',
    text: '如果你觉得现在走得很辛苦，那往往说明你正在走上坡路。',
    author: '成长箴言',
  },
  {
    id: 'q17',
    text: '不要害怕跨出熟悉区，最重要的科学发现常常诞生在学科交汇的边缘地带。',
    author: '钱学森 学术思想',
  },
  {
    id: 'q18',
    text: '慢慢来，但别停下。种一棵树最好的时间是十年前，其次是现在。',
    author: '丹比萨·莫约',
  },
  {
    id: 'q19',
    text: '真正卓越的研究，源于对细微异常的敏锐凝视，而非对常规结果的草率放过。',
    author: '亚历山大·弗莱明 启示',
  },
  {
    id: 'q20',
    text: '愿你既有直面审稿意见的坦然，也有推开实验室大门时眼里带光的热爱。',
    author: 'Kairos',
  },
];

export const THEME_OPTIONS: Array<{
  id: ThemeId;
  name: string;
  desc: string;
  swatches: [string, string, string];
}> = [
  {
    id: 'kairos-blue',
    name: '星辰湛蓝',
    desc: 'Kairos 标志性宝石蓝 + 星芒琥珀 + 清透瓷白，专注敏锐',
    swatches: ['#F4F7FC', '#1E5EFF', '#E89B2D'],
  },
  {
    id: 'morning-grove',
    name: '晨光青绿',
    desc: '暖象牙白 + 治愈森绿 + 晨光琥珀，清透柔和有生机',
    swatches: ['#F4F8F4', '#2B7A5F', '#E69535'],
  },
  {
    id: 'sunrise-peach',
    name: '日出暖阳',
    desc: '温暖奶纸底 + 朝霞珊瑚橘 + 暖阳金，明快充满冲劲',
    swatches: ['#FDF8F3', '#D96B43', '#E5A038'],
  },
  {
    id: 'sea-salt',
    name: '清风海盐',
    desc: '冰川浅白 + 清澈湖水蓝 + 薄荷青，宁静澄澈助专注',
    swatches: ['#F3F8FC', '#2570A1', '#2CA58D'],
  },
  {
    id: 'deep-forest',
    name: '深邃夜色',
    desc: '温润护眼暗色主题，深夜阅读文献与写论文柔和不刺眼',
    swatches: ['#131C18', '#4EC096', '#F0AF56'],
  },
];

export const PROJECT_COLORS = [
  '#2B7A5F',
  '#2D8A7B',
  '#2570A1',
  '#D96B43',
  '#C98A2E',
  '#7A5EA8',
  '#B85470',
  '#4B7A47',
];

export const PROJECT_STAGES = [
  '立项调研',
  '实验攻关',
  '数据分析',
  '论文撰写',
  '已结题',
] as const;

export const GEMINI_PRESET_MODELS = [
  { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash（均衡极速，日常问答首选）' },
  { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro（深度推理，适合文献精读与实验设计）' },
  { id: 'gemini-2.0-flash', label: 'Gemini 2.0 Flash（经典轻量稳定）' },
  { id: 'gemini-1.5-pro', label: 'Gemini 1.5 Pro（长文本兼容）' },
];
