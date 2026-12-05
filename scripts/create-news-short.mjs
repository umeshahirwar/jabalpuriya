#!/usr/bin/env node

/**
 * Jabalpuriya.com - Bilingual YouTube Shorts Generator
 *
 * Generates a 1080x1920 vertical YouTube Short (9:16) with:
 * - Direct news opening (no generic intro filler)
 * - Natural, brisk female Hindi voiceover (hi-IN-SwaraNeural via free edge-tts)
 * - Synced English on-screen subtitles (.ass via libass)
 * - Strict source-image-only enforcement (skips fallback/stock images)
 * - Full jabalpuriya.com link + original source news website credit in metadata
 *
 * 100% Free stack (zero paid APIs, zero impact on website build/deploy).
 */

import { readFileSync, writeFileSync, existsSync, mkdirSync, rmSync } from 'fs';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { load as loadHtml } from 'cheerio';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT_DIR = join(__dirname, '..');
const NEWS_FILE = join(ROOT_DIR, 'src', 'data', 'news.json');
const HISTORY_FILE = join(ROOT_DIR, 'src', 'data', 'social-history.json');
const OUT_DIR = join(ROOT_DIR, 'out', 'youtube-short');
const HINDI_FEMALE_VOICE = 'hi-IN-SwaraNeural';

// Sensitive, violent, crime, or promotional price-listing keywords to exclude
const SENSITIVE_KEYWORDS = [
  'मौत', 'मृत्यु', 'मरा', 'मृत', 'शव', 'लाश', 'निधन', 'दम तोड़ा', 'कफन', 'शोक', 'अंतिम संस्कार',
  'हत्या', 'कत्ल', 'मर्डर', 'चाकूबाजी', 'गोलीबारी', 'गोलियां चलीं', 'वारदात', 'गला रेता',
  'आत्महत्या', 'फांसी', 'जहर', 'खुदकुशी',
  'अफेयर', 'प्रेम प्रसंग', 'अवैध संबंध', 'धोखा', 'दुष्कर्म', 'बलात्कार', 'छेड़छाड़', 'हनीट्रैप', 'ब्लैकमेल', 'दहेज', 'विवाद',
  'हादसा', 'दुर्घटना', 'टक्कर', 'घायल', 'गंभीर', 'जख्मी', 'पलटी', 'आग लगी', 'झुलस', 'करंट',
  'गिरफ्तार', 'रिश्वत', 'घूस', 'ट्रैप', 'सीबीआई', 'ईडी', 'जेल', 'हिरासत', 'एफआईआर', 'धोखाधड़ी', 'ठगी', 'सट्टा', 'जुआ',
  'समस्या', 'परेशानी', 'बवाल', 'हंगामा', 'आंदोलन', 'घोटाला', 'फर्जी', 'लापरवाही', 'मुसीबत', 'ठप', 'सस्पेंड',
  'death', 'dead', 'dies', 'died', 'fatal', 'kill', 'killed', 'body found', 'corpse', 'deceased', 'drowned',
  'murder', 'murdered', 'homicide', 'stabbed', 'beheaded', 'shootout', 'firing', 'suicide', 'hanging', 'swords', 'miscreants',
  'affair', 'extramarital', 'rape', 'molest', 'sexual assault', 'blackmail', 'scandal', 'liquor',
  'accident', 'collision', 'crashed', 'overturned', 'injured', 'critical condition',
  'arrest', 'arrested', 'bribe', 'police custody', 'jail', 'fraud', 'scam', 'clash', 'fight', 'defaults', 'recovery', 'suspended',
  'disrupt', 'disrupts', 'mars', 'cancelled', 'protest', 'strike', 'derailed', 'garbage',
  'on road price', 'on-road price', 'zigwheels', 'bikewale', 'bikejunction', 'tractor junction'
];

const POSITIVE_KEYWORDS = [
  'महोत्सव', 'उत्सव', 'त्योहार', 'मेला', 'नर्मदा', 'आरती', 'महाआरती', 'संस्कृति', 'धरोहर', 'पर्यटन', 'भेड़ाघाट', 'धुआंधार', 'गौरव',
  'विकास', 'सौगात', 'ट्रेन', 'रेलवे', 'स्टेशन', 'फ्लाईओवर', 'रिंग रोड', 'स्मार्ट सिटी', 'एयरपोर्ट', 'उद्घाटन', 'शिलान्यास', 'सुविधा', 'तैयारी',
  'मैराथन', 'खेल', 'विजेता', 'खिलाड़ी', 'मेडल', 'गोल्ड', 'चैंपियन', 'सम्मान', 'पुरस्कार', 'अवार्ड', 'सफलता', 'उपलब्धि', 'छात्र', 'स्वच्छ', 'खुशखबरी',
  'festival', 'celebration', 'heritage', 'tourism', 'development', 'infrastructure', 'smart city', 'award', 'honor', 'success', 'achievement',
  'train', 'corridor', 'yatra', 'parikrama', 'internship', 'launches', 'students', 'connectivity', 'commences', 'university', 'medical'
];

const LOCAL_CATEGORIES = [
  'Culture & Tourism',
  'Smart City & Infra',
  'Education & Tech',
  'Environment & City',
  'Local News',
  'Business & Jobs'
];

function resolveBinary(envVar, candidates) {
  if (process.env[envVar] && existsSync(process.env[envVar])) {
    return process.env[envVar];
  }
  for (const candidate of candidates) {
    if (candidate.startsWith('/') && existsSync(candidate)) {
      return candidate;
    }
    try {
      const found = execFileSync('which', [candidate], { encoding: 'utf8' }).trim();
      if (found) return found;
    } catch {
      // Try next candidate
    }
  }
  return null;
}

function resolveFont() {
  const fontCandidates = [
    '/System/Library/Fonts/Supplemental/Arial Bold.ttf',
    '/System/Library/Fonts/Supplemental/Arial.ttf',
    '/System/Library/Fonts/Helvetica.ttc',
    '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
    '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf',
    '/usr/share/fonts/truetype/freefont/FreeSansBold.ttf'
  ];
  return fontCandidates.find(f => existsSync(f)) || '';
}

function isSensitive(article) {
  const text = `${article.title} ${article.excerpt || ''} ${article.source || ''}`.toLowerCase();
  return SENSITIVE_KEYWORDS.some(kw => text.includes(kw));
}

function hasRealSourceImage(article) {
  const img = (article.imageUrl || '').trim();
  if (!img.startsWith('http')) return false;
  if (img.includes('unsplash.com') || img.includes('og-banner.png')) return false;
  return true;
}

function scoreStoryForShort(article) {
  if (isSensitive(article)) return -1000;
  if (!hasRealSourceImage(article)) return -1000;

  let score = 50;
  const text = `${article.title} ${article.excerpt || ''}`.toLowerCase();

  for (const kw of POSITIVE_KEYWORDS) {
    if (text.includes(kw)) score += 30;
  }

  // Prioritize Jabalpur & Madhya Pradesh local stories
  if (text.includes('jabalpur') || text.includes('जबलपुर') || text.includes('narmada') || text.includes('नर्मदा')) {
    score += 55;
  }
  if (LOCAL_CATEGORIES.includes(article.category)) {
    score += 35;
  } else {
    score -= 40;
  }

  const hoursOld = (Date.now() - new Date(article.publishedAt || Date.now()).getTime()) / (1000 * 60 * 60);
  if (hoursOld < 48) score += 30;
  else if (hoursOld < 120) score += 15;

  return score;
}

function loadHistory() {
  if (!existsSync(HISTORY_FILE)) {
    return { publishedSlugs: [], youtubeSlugs: [], youtubeUploads: [] };
  }
  try {
    const data = JSON.parse(readFileSync(HISTORY_FILE, 'utf8'));
    return {
      publishedSlugs: data.publishedSlugs || [],
      youtubeSlugs: data.youtubeSlugs || [],
      youtubeUploads: data.youtubeUploads || []
    };
  } catch {
    return { publishedSlugs: [], youtubeSlugs: [], youtubeUploads: [] };
  }
}

function decodeEntities(text) {
  if (!text) return '';
  return text
    .replace(/<[^>]*>/g, '')
    .replace(/\]\]>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/#Gallery/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanHeadline(text) {
  return decodeEntities(text)
    .replace(/\s*[-–|]\s*(Dainik Jagran.*|Jagran.*|Free Press Journal|Dainik Bhaskar|ETV Bharat|The Hitavada|Navbharat Live|News18.*|Amar Ujala|Times of India|The Times of India|DD News|LiveMint|Mint.*|Business Standard|The Print.*|Zee News.*|Hindustan.*|हिन्दुस्थान समाचार|Social News XYZ|Bhaskar English|Patrika News|Prabhat Khabar|Nai Dunia|India TV Hindi|Raj Express|rajexpress\.com|Live Law|Medical Buyer|The New Indian Express|ABP News|The Lallantop).*$/i, '')
    .trim();
}

function containsDevanagari(text) {
  return /[\u0900-\u097F]/.test(text || '');
}

async function translateText(text, targetLang) {
  if (!text) return '';
  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${targetLang}&dt=t&q=${encodeURIComponent(text)}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    return data[0].map(part => part[0]).join('').trim();
  } catch (err) {
    console.warn(`⚠️ Translation to ${targetLang} fallback triggered: ${err.message}`);
    return text;
  }
}

/**
 * Fetch up to 2 crisp real summary sentences from sourceUrl when excerpt only repeats the headline.
 */
async function fetchSourceSummarySentences(article) {
  if (!article.sourceUrl || !article.sourceUrl.startsWith('http')) return [];
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(article.sourceUrl, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
      }
    });
    clearTimeout(timer);
    if (!res.ok) return [];
    const html = await res.text();
    const $ = loadHtml(html);

    const paragraphs = $('article p, .story-content p, .article-content p, main p, p')
      .map((_, el) => decodeEntities($(el).text()))
      .get()
      .filter(p => p.length > 65 && p.length < 320)
      .filter(p => !/subscribe|copyright|cookie|whatsapp|follow us|read also|advertisement|sign in/i.test(p));

    const unique = [];
    for (const p of paragraphs) {
      if (!unique.some(u => u.slice(0, 40) === p.slice(0, 40))) {
        unique.push(p);
      }
      if (unique.length >= 2) break;
    }

    if (unique.length > 0) return unique;

    const metaDesc = decodeEntities($('meta[name="description"]').attr('content') || $('meta[property="og:description"]').attr('content') || '');
    if (metaDesc.length > 65) {
      return [metaDesc];
    }
    return [];
  } catch {
    return [];
  }
}

/**
 * Split text into full grammatical sentences only (never split mid-sentence at commas before translation).
 */
function splitSentences(text) {
  if (!text) return [];
  return text
    .replace(/([.!?।])\s+/g, '$1|')
    .split('|')
    .map(s => s.trim())
    .filter(s => s.length > 12);
}

/**
 * Expand common English acronyms BEFORE translation so Hindi phrasing flows naturally.
 */
function expandAcronymsBeforeTranslation(text) {
  if (!text) return '';
  return text
    .replace(/\bMPSLSA\b/g, 'Madhya Pradesh State Legal Services Authority')
    .replace(/\bJMC\b/g, 'Jabalpur Municipal Corporation')
    .replace(/\bWCR\b/g, 'West Central Railway')
    .replace(/\bNHAI\b/g, 'National Highways Authority of India')
    .replace(/\bRDVV\b/g, 'Rani Durgavati University')
    .replace(/\bIIITDM\b/g, 'IIITDM Jabalpur')
    .replace(/\bMP\b/g, 'Madhya Pradesh')
    .replace(/\bCOO\b/g, 'Chief Operating Officer')
    .replace(/\bDr\.\s*/g, 'Doctor ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Clean acronyms, symbols, and punctuation so Hindi neural TTS sounds natural and conversational.
 */
function makeNaturalHindiSpeech(text) {
  if (!text) return '';
  return text
    .replace(/\(([^)]+)\)/g, '') // remove parenthetical acronyms like (MPSLSA) that break speech flow
    .replace(/\bMPSLSA\b/gi, 'मध्य प्रदेश राज्य विधिक सेवा प्राधिकरण')
    .replace(/\bJMC\b/gi, 'जबलपुर नगर निगम')
    .replace(/\bMP\b/gi, 'मध्य प्रदेश')
    .replace(/\bCOO\b/gi, 'चीफ ऑपरेटिंग ऑफिसर')
    .replace(/\bCEO\b/gi, 'सी ई ओ')
    .replace(/\bDr\.\s*/gi, 'डॉक्टर ')
    .replace(/\bGovt\.?(?:'s|’s)?\b/gi, 'सरकार')
    .replace(/\s*[:;–—|]\s*/g, ', ')
    .replace(/\s*&\s*/g, ' और ')
    .replace(/%/g, ' प्रतिशत')
    .replace(/₹\s*(\d[\d,.]*)/g, '$1 रुपये')
    .replace(/\s+/g, ' ')
    .replace(/,\s*,/g, ',')
    .trim();
}

async function prepareBilingualBeats(article) {
  const cleanTitle = cleanHeadline(article.title);
  let cleanExcerpt = cleanHeadline(article.excerpt || article.content || '');
  const normTitle = cleanTitle.replace(/[.,!?\s]+$/g, '').toLowerCase();
  const normExcerpt = cleanExcerpt.replace(/[.,!?\s]+$/g, '').toLowerCase();

  let detailSentences = [];
  if (!cleanExcerpt || normExcerpt === normTitle || normExcerpt.startsWith(normTitle)) {
    detailSentences = await fetchSourceSummarySentences(article);
  } else {
    detailSentences = splitSentences(cleanExcerpt);
  }

  // Fallback context if publisher page is paywalled/blocked
  if (detailSentences.length === 0) {
    detailSentences = [
      containsDevanagari(cleanTitle)
        ? 'इस महत्वपूर्ण पहल से जबलपुर के नागरिकों और शहर के विकास को नई गति मिलने की उम्मीद है।'
        : 'This positive development marks a meaningful step forward for Jabalpur and local residents.'
    ];
  }

  // Pick up to 2 complete sentences (prioritizing fresh facts after the headline)
  const selectedDetails = [];
  for (const s of detailSentences) {
    if (s.length > 260) {
      // Trim gracefully at a sentence-friendly comma only for display, keep readable
      const trimmed = s.slice(0, 220);
      const lastComma = trimmed.lastIndexOf(',');
      selectedDetails.push((lastComma > 120 ? trimmed.slice(0, lastComma) : trimmed).trim() + '.');
    } else {
      selectedDetails.push(s);
    }
    if (selectedDetails.length >= 2) break;
  }

  const enTitle = containsDevanagari(cleanTitle) ? await translateText(cleanTitle, 'en') : cleanTitle;
  const hiTitleRaw = containsDevanagari(cleanTitle)
    ? cleanTitle
    : await translateText(expandAcronymsBeforeTranslation(cleanTitle), 'hi');
  const hiTitleSpoken = makeNaturalHindiSpeech(hiTitleRaw);

  const beats = [
    // Start directly with the news headline (no generic welcome line)
    {
      hiVoice: hiTitleSpoken,
      enSub: enTitle
    }
  ];

  for (let i = 0; i < selectedDetails.length; i++) {
    const detail = selectedDetails[i];
    const enSub = containsDevanagari(detail) ? await translateText(detail, 'en') : detail;
    const sourceForHindi = expandAcronymsBeforeTranslation(detail.replace(/\([^)]*\)/g, ''));
    let hiRaw = containsDevanagari(detail) ? detail : await translateText(sourceForHindi, 'hi');

    if (i === 0 && !hiRaw.startsWith('जानकारी के अनुसार')) {
      hiRaw = `जानकारी के अनुसार, ${hiRaw}`;
    }
    beats.push({
      hiVoice: makeNaturalHindiSpeech(hiRaw),
      enSub
    });
  }

  // Short, energetic CTA ending
  beats.push({
    hiVoice: 'पूरी खबर जबलपुरिया डॉट कॉम पर पढ़ें, और ऐसी ही खबरों के लिए चैनल को सब्सक्राइब करें!',
    enSub: 'Read the full story on jabalpuriya.com & Subscribe!'
  });

  return {
    enTitle,
    hiTitle: hiTitleRaw,
    beats
  };
}

function getAudioDuration(ffmpegBin, audioPath) {
  try {
    execFileSync(ffmpegBin, ['-i', audioPath], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (err) {
    const stderr = err.stderr || '';
    const match = stderr.match(/Duration:\s*(\d+):(\d+):(\d+\.\d+)/);
    if (match) {
      return parseInt(match[1], 10) * 3600 + parseInt(match[2], 10) * 60 + parseFloat(match[3]);
    }
  }
  return 4.0;
}

function wrapText(text, maxChars = 34) {
  const words = text.split(/\s+/);
  const lines = [];
  let current = '';
  for (const word of words) {
    if ((current + ' ' + word).trim().length <= maxChars) {
      current = (current + ' ' + word).trim();
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.join('\\N');
}

function formatAssTime(seconds) {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = (seconds % 60).toFixed(2).padStart(5, '0');
  return `${hrs}:${String(mins).padStart(2, '0')}:${secs}`;
}

function buildAssSubtitles(timedBeats) {
  const header = `[Script Info]
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
WrapStyle: 0

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: EnglishSub,Arial,48,&H00FFFFFF,&H000000FF,&H00121212,&HCC081C34,-1,0,0,0,100,100,0,0,3,16,0,2,70,70,440,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;

  const events = timedBeats.map(b => {
    const wrapped = wrapText(b.enSub, 34);
    return `Dialogue: 0,${formatAssTime(b.start)},${formatAssTime(b.end)},EnglishSub,,0,0,0,,${wrapped}`;
  });

  return header + events.join('\n') + '\n';
}

async function downloadStrictSourceImage(imageUrl, destPath) {
  if (!imageUrl || !imageUrl.startsWith('http') || imageUrl.includes('unsplash.com')) {
    return false;
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(imageUrl, {
      signal: controller.signal,
      headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36' }
    });
    clearTimeout(timer);
    if (res.ok && res.headers.get('content-type')?.startsWith('image/')) {
      const buffer = Buffer.from(await res.arrayBuffer());
      if (buffer.length > 8000) {
        writeFileSync(destPath, buffer);
        return true;
      }
    }
  } catch (err) {
    console.warn(`⚠️ Source image fetch failed (${err.message})`);
  }
  return false;
}

function escapeDrawtext(text) {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/:/g, '\\:')
    .replace(/'/g, "\\'")
    .replace(/%/g, '\\%');
}

export async function generateShort(options = {}) {
  const ffmpegBin = resolveBinary('FFMPEG_PATH', [
    '/tmp/yt-tools/node_modules/ffmpeg-static/ffmpeg',
    'ffmpeg'
  ]);
  const edgeTtsBin = resolveBinary('EDGE_TTS_PATH', [
    '/tmp/yt-tools/venv/bin/edge-tts',
    'edge-tts'
  ]);

  if (!ffmpegBin) {
    throw new Error('ffmpeg binary not found. Install ffmpeg or set FFMPEG_PATH.');
  }
  if (!edgeTtsBin) {
    throw new Error('edge-tts binary not found. Install edge-tts (pip install edge-tts) or set EDGE_TTS_PATH.');
  }

  if (!existsSync(NEWS_FILE)) {
    throw new Error(`News database not found at ${NEWS_FILE}`);
  }

  const newsData = JSON.parse(readFileSync(NEWS_FILE, 'utf8'));
  const articles = newsData.articles || [];
  const history = loadHistory();

  let rankedCandidates = [];
  if (options.slug) {
    const found = articles.find(a => a.slug === options.slug);
    if (!found) throw new Error(`Article slug "${options.slug}" not found.`);
    if (!hasRealSourceImage(found)) {
      throw new Error(`Article "${options.slug}" does not have a real source image.`);
    }
    rankedCandidates = [found];
  } else {
    rankedCandidates = articles
      .filter(a => {
        if (!options.force && history.youtubeSlugs.includes(a.slug)) return false;
        return !isSensitive(a) && hasRealSourceImage(a);
      })
      .sort((a, b) => scoreStoryForShort(b) - scoreStoryForShort(a));
  }

  if (rankedCandidates.length === 0) {
    throw new Error('No unposted positive stories with real source images available.');
  }

  if (existsSync(OUT_DIR)) {
    rmSync(OUT_DIR, { recursive: true, force: true });
  }
  mkdirSync(OUT_DIR, { recursive: true });

  // Pick the top candidate whose real source image downloads cleanly
  const rawImgPath = join(OUT_DIR, 'story_image.jpg');
  let targetArticle = null;
  for (const candidate of rankedCandidates.slice(0, 10)) {
    console.log(`🔎 Checking source image for: "${candidate.title}" (${candidate.source})`);
    const ok = await downloadStrictSourceImage(candidate.imageUrl, rawImgPath);
    if (ok) {
      targetArticle = candidate;
      break;
    }
    console.log('⏭️ Skipping candidate because source image could not be downloaded.');
  }

  if (!targetArticle) {
    throw new Error('Could not download a valid source image from any top candidate.');
  }

  console.log(`🎬 Preparing YouTube Short for: "${targetArticle.title}"`);
  console.log(`📂 Category: ${targetArticle.category} | Source: ${targetArticle.source}`);

  const { enTitle, beats } = await prepareBilingualBeats(targetArticle);
  const pauseSec = 0.2;
  const timedBeats = [];
  const beatAudioFiles = [];
  let cursor = 0.15;

  // Synthesize natural brisk Hindi female voiceover (+14% rate, +2Hz pitch)
  for (let i = 0; i < beats.length; i++) {
    const beat = beats[i];
    const mp3Path = join(OUT_DIR, `beat_${i}.mp3`);
    console.log(`🎙️ Generating Hindi female voice (SwaraNeural +14%) beat ${i + 1}/${beats.length}...`);

    execFileSync(edgeTtsBin, [
      '--voice', HINDI_FEMALE_VOICE,
      '--rate=+14%',
      '--pitch=+2Hz',
      '--text', beat.hiVoice,
      '--write-media', mp3Path
    ], { stdio: 'inherit' });

    const dur = getAudioDuration(ffmpegBin, mp3Path);
    timedBeats.push({
      start: cursor,
      end: cursor + dur,
      enSub: beat.enSub,
      hiVoice: beat.hiVoice
    });
    beatAudioFiles.push(mp3Path);
    cursor += dur + pauseSec;
  }

  const totalDuration = Number((cursor + 0.45).toFixed(2));
  console.log(`⏱️ Total Short Duration: ${totalDuration}s`);

  const silencePath = join(OUT_DIR, 'silence.mp3');
  execFileSync(ffmpegBin, [
    '-y', '-f', 'lavfi', '-i', 'anullsrc=r=24000:cl=mono',
    '-t', String(pauseSec), '-q:a', '4', silencePath
  ], { stdio: 'pipe' });

  const concatListPath = join(OUT_DIR, 'concat.txt');
  const concatLines = [`file '${silencePath}'`];
  for (const audioFile of beatAudioFiles) {
    concatLines.push(`file '${audioFile}'`);
    concatLines.push(`file '${silencePath}'`);
  }
  writeFileSync(concatListPath, concatLines.join('\n'), 'utf8');

  const narrationPath = join(OUT_DIR, 'narration.mp3');
  execFileSync(ffmpegBin, [
    '-y', '-f', 'concat', '-safe', '0', '-i', concatListPath,
    '-af', 'apad=pad_dur=0.5', '-t', String(totalDuration),
    '-c:a', 'libmp3lame', '-b:a', '192k', narrationPath
  ], { stdio: 'pipe' });

  const assPath = join(OUT_DIR, 'subtitles.ass');
  writeFileSync(assPath, buildAssSubtitles(timedBeats), 'utf8');

  const fontFile = resolveFont();
  const fontOpt = fontFile ? `:fontfile='${fontFile}'` : '';
  const safeCat = escapeDrawtext((targetArticle.category || 'Jabalpur News').toUpperCase());
  const safeSource = escapeDrawtext(targetArticle.source || 'Jabalpuriya Desk');

  const outputMp4 = join(OUT_DIR, 'youtube-short.mp4');
  const assEscaped = assPath.replace(/\\/g, '/').replace(/:/g, '\\:');

  const filterComplex = [
    `[0:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,boxblur=28:12,eq=brightness=-0.22:saturation=1.15[bg]`,
    `[1:v]scale=1920:1280:force_original_aspect_ratio=increase,crop=1920:1280,zoompan=z='min(zoom+0.0007,1.10)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${Math.ceil(totalDuration * 30)}:s=960x640:fps=30,format=rgba[card]`,
    `[bg]drawbox=x=0:y=0:w=1080:h=210:color=0x0c3f6e@0.94:t=fill,` +
    `drawbox=x=0:y=210:w=1080:h=10:color=0xe05a2b@1.0:t=fill,` +
    `drawtext=text='JABALPURIYA.COM'${fontOpt}:fontcolor=white:fontsize=54:x=(w-text_w)/2:y=56,` +
    `drawtext=text='SANSKAARDHANI • ${safeCat}'${fontOpt}:fontcolor=0xfbbf24:fontsize=28:x=(w-text_w)/2:y=134[bg_header]`,
    `[bg_header]drawbox=x=54:y=314:w=972:h=652:color=0xe05a2b@0.85:t=fill[bg_framed]`,
    `[bg_framed][card]overlay=x=60:y=320:shortest=1[with_card]`,
    // Subtle source attribution pill directly under the image card + bottom brand CTA
    `[with_card]drawtext=text='Image & News Source\\: ${safeSource}'${fontOpt}:fontcolor=0xcbd5e1:fontsize=24:x=(w-text_w)/2:y=990,` +
    `drawbox=x=190:y=1670:w=700:h=72:color=0x0c3f6e@0.88:t=fill,` +
    `drawtext=text='@JabalpuriyaOfficial  |  jabalpuriya.com'${fontOpt}:fontcolor=white:fontsize=30:x=(w-text_w)/2:y=1692,` +
    `ass='${assEscaped}'[v]`
  ].join(';');

  console.log('🎞️ Rendering 1080x1920 bilingual YouTube Short...');
  execFileSync(ffmpegBin, [
    '-y',
    '-framerate', '30', '-loop', '1', '-t', String(totalDuration), '-i', rawImgPath,
    '-i', rawImgPath,
    '-i', narrationPath,
    '-filter_complex', filterComplex,
    '-map', '[v]', '-map', '2:a',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '22', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '192k',
    '-t', String(totalDuration), '-movflags', '+faststart',
    outputMp4
  ], { stdio: 'inherit' });

  // YouTube metadata with jabalpuriya.com link + original source news website credits
  const shortTitleBase = enTitle.length > 82 ? enTitle.slice(0, 79).trim() + '...' : enTitle;
  const ytTitle = `${shortTitleBase} #Shorts`;
  const articleUrl = `https://jabalpuriya.com/news/${targetArticle.slug}/`;
  const sourceCreditLine = targetArticle.sourceUrl
    ? `📰 Source News Credit: ${targetArticle.source}\n🔗 Original Report: ${targetArticle.sourceUrl}`
    : `📰 Source News Credit: ${targetArticle.source}`;

  const ytDescription = `${enTitle}

🔗 Read full story on Jabalpuriya.com:
${articleUrl}

🌐 Visit our news & community portal:
https://jabalpuriya.com

${sourceCreditLine}

🎙️ Bilingual News Short: Hindi Voiceover with English Subtitles
Subscribe to @JabalpuriyaOfficial for daily positive updates from Jabalpur (Sanskaardhani), Madhya Pradesh!

#Jabalpur #Shorts #JabalpurNews #Sanskaardhani #MadhyaPradesh #Jabalpuriya #MPNews`;

  const metadata = {
    slug: targetArticle.slug,
    category: targetArticle.category,
    source: targetArticle.source,
    sourceUrl: targetArticle.sourceUrl,
    imageUrl: targetArticle.imageUrl,
    title: ytTitle,
    description: ytDescription,
    tags: [
      'Jabalpur',
      'Jabalpur News',
      'Sanskaardhani',
      'Madhya Pradesh',
      'Jabalpuriya',
      'Shorts',
      'YouTube Shorts',
      'MP News',
      'Hindi News'
    ],
    durationSeconds: totalDuration,
    mp4Path: outputMp4,
    beats: timedBeats
  };

  const metadataPath = join(OUT_DIR, 'metadata.json');
  writeFileSync(metadataPath, JSON.stringify(metadata, null, 2), 'utf8');

  console.log(`✅ YouTube Short created successfully!`);
  console.log(`📹 Video: ${outputMp4}`);
  console.log(`📄 Metadata: ${metadataPath}`);
  return metadata;
}

// Execute when run directly via CLI
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const slugArg = process.argv.find(a => a.startsWith('--slug='))?.split('=')[1];
  const force = process.argv.includes('--force');
  generateShort({ slug: slugArg, force }).catch(err => {
    console.error('❌ Error generating YouTube Short:', err);
    process.exit(1);
  });
}
