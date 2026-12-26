/**
 * 「我的」页的问候语与阅读语录。
 *
 * 首次进入按本地日期选取语录，再次进入时顺序轮换。
 */

export interface ReadingQuote {
  text: string;
  source: string;
}

const FIRST_QUOTE: ReadingQuote = {
  text: '读书破万卷，下笔如有神。',
  source: '杜甫《奉赠韦左丞丈二十二韵》',
};

const READING_QUOTES: readonly ReadingQuote[] = [
  FIRST_QUOTE,
  { text: '奇文共欣赏，疑义相与析。', source: '陶渊明《移居·其一》' },
  { text: '学而时习之，不亦说乎？', source: '《论语·学而》' },
  { text: '问渠那得清如许？为有源头活水来。', source: '朱熹《观书有感》' },
  { text: '枕上诗书闲处好，门前风景雨来佳。', source: '李清照《摊破浣溪沙》' },
  { text: '旧书不厌百回读，熟读深思子自知。', source: '苏轼《送安惇秀才失解西归》' },
  { text: '操千曲而后晓声，观千剑而后识器。', source: '刘勰《文心雕龙·知音》' },
  { text: '昨日邻家乞新火，晓窗分与读书灯。', source: '王禹偁《清明》' },
  { text: '粗缯大布裹生涯，腹有诗书气自华。', source: '苏轼《和董传留别》' },
  { text: '温故而知新，可以为师矣。', source: '《论语·为政》' },
  { text: '读书不觉已春深，一寸光阴一寸金。', source: '王贞白《白鹿洞二首·其一》' },
  { text: '纸上得来终觉浅，绝知此事要躬行。', source: '陆游《冬夜读书示子聿》' },
  { text: '尽信《书》，则不如无《书》。', source: '《孟子·尽心下》' },
  { text: '好读书，不求甚解；每有会意，便欣然忘食。', source: '陶渊明《五柳先生传》' },
  { text: '向来枉费推移力，此日中流自在行。', source: '朱熹《观书有感·其二》' },
  { text: '三人行，必有我师焉。', source: '《论语·述而》' },
  { text: '书卷多情似故人，晨昏忧乐每相亲。', source: '于谦《观书》' },
  { text: '二句三年得，一吟双泪流。', source: '贾岛《题诗后》' },
  { text: '学然后知不足，教然后知困。', source: '《礼记·学记》' },
  { text: '读书之乐乐何如，绿满窗前草不除。', source: '翁森《四时读书乐》' },
  { text: '学而不思则罔，思而不学则殆。', source: '《论语·为政》' },
  { text: '春秋多佳日，登高赋新诗。', source: '陶渊明《移居·其二》' },
  { text: '博学而笃志，切问而近思，仁在其中矣。', source: '《论语·子张》' },
  { text: '赌书消得泼茶香，当时只道是寻常。', source: '纳兰性德《浣溪沙》' },
  { text: '知之者不如好之者，好之者不如乐之者。', source: '《论语·雍也》' },
  { text: '文章合为时而著，歌诗合为事而作。', source: '白居易《与元九书》' },
  { text: '不积跬步，无以至千里；不积小流，无以成江海。', source: '《荀子·劝学》' },
  { text: '既耕亦已种，时还读我书。', source: '陶渊明《读山海经·其一》' },
  { text: '业精于勤，荒于嬉；行成于思，毁于随。', source: '韩愈《进学解》' },
  { text: '吾生也有涯，而知也无涯。', source: '《庄子·养生主》' },
  { text: '博学之，审问之，慎思之，明辨之，笃行之。', source: '《礼记·中庸》' },
  { text: '黑发不知勤学早，白首方悔读书迟。', source: '颜真卿《劝学》' },
];

const DAY_MS = 24 * 60 * 60 * 1000;

function toDate(timestamp: number | null): Date {
  return timestamp === null ? new Date() : new Date(timestamp);
}

/**
 * 按时段返回问候语。
 * timestamp 为空时取当前时间。
 */
export function getGreeting(timestamp: number | null): string {
  const hour = toDate(timestamp).getHours();

  if (hour < 5) {
    return '夜深了';
  }

  if (hour < 11) {
    return '早上好';
  }

  if (hour < 13) {
    return '中午好';
  }

  if (hour < 18) {
    return '下午好';
  }

  return '晚上好';
}

/**
 * 按本地日期取每日一句，同一天内结果不变。
 * timestamp 为空时取当前时间。
 */
export function pickDailyQuote(timestamp: number | null): ReadingQuote {
  const date = toDate(timestamp);
  const dayNumber = Math.floor(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY_MS,
  );

  return READING_QUOTES[dayNumber % READING_QUOTES.length] ?? FIRST_QUOTE;
}

/** 顺序读完一轮后从头开始。 */
export function nextReadingQuote(current: ReadingQuote): ReadingQuote {
  return READING_QUOTES[READING_QUOTES.indexOf(current) + 1] ?? FIRST_QUOTE;
}
