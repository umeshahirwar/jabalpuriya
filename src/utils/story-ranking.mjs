/**
 * Shared Top Story & Editorial Safety Ranking
 *
 * Ensures the Hero "Top Breaking Story" and "Top City Stories" highlights:
 * 1. Are always fresh (prioritizing the last 48h, then 7d, before ever touching older archive stories).
 * 2. Remain brand-safe, uplifting, and free of sensitive crime/accident/tragedy topics.
 */

export const LOCAL_NEWS_CATEGORIES = [
  'Local News',
  'Smart City & Infra',
  'Culture & Tourism',
  'Education & Tech',
  'Environment & City'
];

export const SENSITIVE_KEYWORDS = [
  'मौत', 'मृत्यु', 'मरा', 'मृत', 'शव', 'लाश', 'निधन', 'दम तोड़ा', 'कफन', 'शोक', 'अंतिम संस्कार',
  'हत्या', 'कत्ल', 'मर्डर', 'चाकूबाजी', 'गोलीबारी', 'गोलियां चलीं', 'वारदात', 'गला रेता',
  'आत्महत्या', 'फांसी', 'जहर', 'खुदकुशी',
  'अफेयर', 'प्रेम प्रसंग', 'अवैध संबंध', 'धोखा', 'दुष्कर्म', 'बलात्कार', 'छेड़छाड़', 'हनीट्रैप', 'ब्लैकमेल', 'दहेज', 'विवाद',
  'हादसा', 'दुर्घटना', 'टक्कर', 'घायल', 'गंभीर', 'जख्मी', 'पलटी', 'आग लगी', 'झुलस', 'करंट',
  'गिरफ्तार', 'रिश्वत', 'घूस', 'ट्रैप', 'सीबीआई', 'ईडी', 'जेल', 'हिरासत', 'एफआईआर', 'धोखाधड़ी', 'ठगी', 'सट्टा', 'जुआ',
  'समस्या', 'परेशानी', 'बवाल', 'हंगामा', 'आंदोलन', 'घोटाला', 'फर्जी', 'लापरवाही', 'मुसीबत', 'ठप',
  'death', 'dead', 'dies', 'died', 'fatal', 'killed', 'body found', 'corpse', 'deceased', 'drowned',
  'murder', 'murdered', 'homicide', 'stabbed', 'beheaded', 'shootout', 'suicide', 'hanging',
  'affair', 'extramarital', 'rape', 'molest', 'sexual assault', 'blackmail', 'scandal',
  'accident', 'collision', 'crashed', 'overturned', 'injured', 'critical condition',
  'arrest', 'arrested', 'bribe', 'police custody', 'jail', 'fraud', 'scam',
  'disrupt', 'disrupts', 'mars', 'cancelled', 'protest', 'clash', 'strike', 'derailed'
];

export const POSITIVE_KEYWORDS = [
  'महोत्सव', 'उत्सव', 'त्योहार', 'मेला', 'नर्मदा', 'आरती', 'महाआरती', 'संस्कृति', 'धरोहर', 'पर्यटन', 'भेड़ाघाट', 'धुआंधार', 'गौरव',
  'विकास', 'सौगात', 'ट्रेन', 'रेलवे', 'स्टेशन', 'फ्लाईओवर', 'रिंग रोड', 'स्मार्ट सिटी', 'एयरपोर्ट', 'उद्घाटन', 'शिलान्यास', 'सुविधा', 'तैयारी',
  'मैराथन', 'दौड़', 'खेल', 'विजेता', 'खिलाड़ी', 'मेडल', 'गोल्ड', 'चैंपियन', 'फिटनेस', 'योग', 'हर्ष',
  'सम्मान', 'पुरस्कार', 'अवार्ड', 'सफलता', 'उपलब्धि', 'छात्र', 'विश्वविद्यालय', 'कॉलेज', 'रिसर्च', 'इनोवेशन',
  'हरियाली', 'स्वच्छ', 'सुहावना', 'पार्क', 'उद्यान', 'खुशखबरी', 'अमृत', 'दर्जा',
  'marathon', 'runners', 'festival', 'celebration', 'heritage', 'tourism', 'development', 'infrastructure',
  'smart city', 'award', 'honor', 'success', 'achievement', 'train', 'airport', 'connectivity', 'green', 'clean', 'progress',
  'industrial', 'project', 'investment', 'crore'
];

export function isSensitiveStory(article) {
  const text = `${article?.title || ''} ${article?.excerpt || ''}`.toLowerCase();
  return SENSITIVE_KEYWORDS.some((kw) => text.includes(kw));
}

export function calculateHappyScore(article, referenceTime = Date.now()) {
  if (isSensitiveStory(article)) return -1000;

  let score = 50;
  const text = `${article?.title || ''} ${article?.excerpt || ''}`.toLowerCase();

  let keywordBonus = 0;
  for (const kw of POSITIVE_KEYWORDS) {
    if (text.includes(kw)) keywordBonus += 20;
  }
  // Cap keyword bonus so older multi-keyword stories cannot permanently block breaking news
  score += Math.min(keywordBonus, 60);

  if (['Culture & Tourism', 'Smart City & Infra'].includes(article.category)) score += 20;
  if (['Education & Tech', 'Environment & City'].includes(article.category)) score += 10;

  const pubTime = new Date(article.publishedAt).getTime();
  const hoursAgo = Number.isFinite(pubTime) ? Math.max(0, (referenceTime - pubTime) / (1000 * 60 * 60)) : 9999;

  if (hoursAgo <= 12) score += 60;
  else if (hoursAgo <= 24) score += 45;
  else if (hoursAgo <= 48) score += 30;
  else if (hoursAgo <= 72) score += 15;
  else if (hoursAgo <= 168) score += 5;
  else if (hoursAgo <= 336) score -= 40;
  else score -= 100;

  return score;
}

function sortByScoreThenRecency(articles, referenceTime) {
  return [...articles]
    .map((article) => ({ article, score: calculateHappyScore(article, referenceTime) }))
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return new Date(b.article.publishedAt).getTime() - new Date(a.article.publishedAt).getTime();
    })
    .map((entry) => entry.article);
}

/**
 * Select top non-sensitive local stories using strict recency tiers:
 * Tier 1: Last 48 hours
 * Tier 2: 48 hours to 7 days
 * Tier 3: Older than 7 days (fallback only)
 */
export function selectTopStories(articles, { count = 5, referenceTime = Date.now() } = {}) {
  const localArticles = articles.filter((a) => LOCAL_NEWS_CATEGORIES.includes(a.category));
  const safeLocal = localArticles.filter((a) => !isSensitiveStory(a));

  const tier48h = [];
  const tier7d = [];
  const tierOlder = [];

  for (const art of safeLocal) {
    const pubTime = new Date(art.publishedAt).getTime();
    const hoursAgo = Number.isFinite(pubTime) ? Math.max(0, (referenceTime - pubTime) / (1000 * 60 * 60)) : 9999;
    if (hoursAgo <= 48) tier48h.push(art);
    else if (hoursAgo <= 168) tier7d.push(art);
    else tierOlder.push(art);
  }

  const ordered = [
    ...sortByScoreThenRecency(tier48h, referenceTime),
    ...sortByScoreThenRecency(tier7d, referenceTime),
    ...sortByScoreThenRecency(tierOlder, referenceTime)
  ];

  if (ordered.length >= count) {
    return ordered.slice(0, count);
  }

  // Fallback if fewer than `count` non-sensitive local stories exist
  const pickedIds = new Set(ordered.map((a) => a.id));
  const fallback = localArticles.filter((a) => !pickedIds.has(a.id));
  return [...ordered, ...fallback].slice(0, count);
}

const HOMEPAGE_FILTER_BUCKETS = [
  ['Local News'],
  ['Smart City & Infra'],
  ['Culture & Tourism'],
  ['Education & Tech'],
  ['Environment & City'],
  ['Stock Market', 'हिंदी बिजनेस', 'India Business'],
  ['Business & Jobs']
];

/**
 * Select a bounded, fast-loading set of homepage wire articles while ensuring
 * every category filter tab has fresh stories available.
 */
export function selectHomepageWireArticles(
  articles,
  excludeIds = new Set(),
  { totalLimit = 120, minPerCategory = 12 } = {}
) {
  const candidates = articles.filter((a) => !excludeIds.has(a.id));
  const selected = [];
  const selectedIds = new Set();

  // 1. Guarantee minimum representation for each homepage filter bucket
  for (const bucketCats of HOMEPAGE_FILTER_BUCKETS) {
    let taken = 0;
    for (const art of candidates) {
      if (taken >= minPerCategory) break;
      if (!selectedIds.has(art.id) && bucketCats.includes(art.category)) {
        selected.push(art);
        selectedIds.add(art.id);
        taken++;
      }
    }
  }

  // 2. Fill remaining slots up to totalLimit with the freshest stories overall
  for (const art of candidates) {
    if (selected.length >= totalLimit) break;
    if (!selectedIds.has(art.id)) {
      selected.push(art);
      selectedIds.add(art.id);
    }
  }

  selected.sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());
  return selected;
}
