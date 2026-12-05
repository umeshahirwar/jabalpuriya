#!/usr/bin/env node

/**
 * Jabalpuriya.com - Bilingual YouTube Shorts Generator
 *
 * Generates a 1080x1920 vertical YouTube Short (9:16) with:
 * - Natural female Hindi voiceover (hi-IN-SwaraNeural via free edge-tts)
 * - Synced English on-screen subtitles (.ass via libass)
 * - Smooth animated story visual + Jabalpuriya branding
 *
 * 100% Free stack (zero paid APIs, zero impact on website build/deploy).
 *
 * Usage:
 *   node scripts/create-news-short.mjs
 *   node scripts/create-news-short.mjs --slug=<article-slug>
 */

import { readFileSync, writeFileSync, existsSync, mkdirSync, rmSync } from 'fs';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT_DIR = join(__dirname, '..');
const NEWS_FILE = join(ROOT_DIR, 'src', 'data', 'news.json');
const HISTORY_FILE = join(ROOT_DIR, 'src', 'data', 'social-history.json');
const OUT_DIR = join(ROOT_DIR, 'out', 'youtube-short');
const FALLBACK_BANNER = join(ROOT_DIR, 'public', 'og-banner.png');
const HINDI_FEMALE_VOICE = 'hi-IN-SwaraNeural';

// Sensitive keywords excluded to keep Shorts positive, constructive & brand-safe
const SENSITIVE_KEYWORDS = [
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
  'arrest', 'arrested', 'bribe', 'police custody', 'jail', 'fraud', 'scam', 'clash', 'fight',
  'disrupt', 'disrupts', 'mars', 'cancelled', 'protest', 'strike', 'derailed', 'garbage'
];

const POSITIVE_KEYWORDS = [
  'महोत्सव', 'उत्सव', 'त्योहार', 'मेला', 'नर्मदा', 'आरती', 'महाआरती', 'संस्कृति', 'धरोहर', 'पर्यटन', 'भेड़ाघाट', 'धुआंधार', 'गौरव',
  'विकास', 'सौगात', 'ट्रेन', 'रेलवे', 'स्टेशन', 'फ्लाईओवर', 'रिंग रोड', 'स्मार्ट सिटी', 'एयरपोर्ट', 'उद्घाटन', 'शिलान्यास', 'सुविधा', 'तैयारी',
  'मैराथन', 'खेल', 'विजेता', 'खिलाड़ी', 'मेडल', 'गोल्ड', 'चैंपियन', 'सम्मान', 'पुरस्कार', 'अवार्ड', 'सफलता', 'उपलब्धि', 'छात्र', 'स्वच्छ', 'खुशखबरी',
  'festival', 'celebration', 'heritage', 'tourism', 'development', 'infrastructure', 'smart city', 'award', 'honor', 'success', 'achievement', 'train', 'corridor', 'yatra', 'parikrama'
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
  const text = `${article.title} ${article.excerpt || ''}`.toLowerCase();
  return SENSITIVE_KEYWORDS.some(kw => text.includes(kw));
}

function scoreStoryForShort(article) {
  if (isSensitive(article)) return -1000;
  let score = 50;
  const text = `${article.title} ${article.excerpt || ''}`.toLowerCase();

  for (const kw of POSITIVE_KEYWORDS) {
    if (text.includes(kw)) score += 30;
  }

  // Strongly prioritize Jabalpur-specific local stories over generic national stock wire
  if (text.includes('jabalpur') || text.includes('जबलपुर') || text.includes('narmada') || text.includes('नर्मदा')) {
    score += 45;
  }
  if (LOCAL_CATEGORIES.includes(article.category)) {
    score += 30;
  } else {
    score -= 40;
  }

  if (article.imageUrl && article.imageUrl.startsWith('http')) {
    score += 15;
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
    .replace(/\s*[-–|]\s*(Dainik Jagran.*|Jagran.*|Free Press Journal|Dainik Bhaskar|ETV Bharat|The Hitavada|Navbharat Live|News18.*|Amar Ujala|Times of India|The Times of India|DD News|LiveMint|Mint.*|Business Standard|The Print.*|Zee News.*|Hindustan.*|हिन्दुस्थान समाचार|Social News XYZ|Bhaskar English|Patrika News|Prabhat Khabar|Nai Dunia|India TV Hindi|Raj Express|rajexpress\.com).*$/i, '')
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

async function prepareBilingualBeats(article) {
  const cleanTitle = cleanHeadline(article.title);
  let cleanExcerpt = cleanHeadline(article.excerpt || article.content || '');
  const normTitle = cleanTitle.replace(/[.,!?\s]+$/g, '').toLowerCase();
  const normExcerpt = cleanExcerpt.replace(/[.,!?\s]+$/g, '').toLowerCase();

  // Provide meaningful context if excerpt simply echoes the headline
  if (!cleanExcerpt || normExcerpt === normTitle || normExcerpt.startsWith(normTitle)) {
    cleanExcerpt = containsDevanagari(cleanTitle)
      ? 'संस्कारधानी जबलपुर और महाकौशल अंचल की प्रगति, संस्कृति व गौरव से जुड़ी यह सकारात्मक पहल नागरिकों के लिए प्रेरणादायक है।'
      : 'This positive initiative highlights the ongoing progress, vibrant culture, and civic pride of Sanskaardhani Jabalpur.';
  }

  // Keep excerpt concise (max ~170 chars) so Short stays punchy (< 38s)
  if (cleanExcerpt.length > 170) {
    const cut = cleanExcerpt.slice(0, 165);
    const lastSpace = cut.lastIndexOf(' ');
    cleanExcerpt = (lastSpace > 80 ? cut.slice(0, lastSpace) : cut).trim() + '.';
  }

  const enTitle = containsDevanagari(cleanTitle) ? await translateText(cleanTitle, 'en') : cleanTitle;
  const hiTitle = containsDevanagari(cleanTitle) ? cleanTitle : await translateText(cleanTitle, 'hi');

  const enExcerpt = containsDevanagari(cleanExcerpt) ? await translateText(cleanExcerpt, 'en') : cleanExcerpt;
  const hiExcerpt = containsDevanagari(cleanExcerpt) ? cleanExcerpt : await translateText(cleanExcerpt, 'hi');

  return {
    enTitle,
    hiTitle,
    beats: [
      {
        hiVoice: 'नमस्कार! संस्कारधानी जबलपुर की सकारात्मक खबर में आपका स्वागत है।',
        enSub: 'Welcome to Jabalpuriya! Positive news from Sanskaardhani Jabalpur.'
      },
      {
        hiVoice: hiTitle,
        enSub: enTitle
      },
      {
        hiVoice: hiExcerpt,
        enSub: enExcerpt
      },
      {
        hiVoice: 'पूरी खबर पढ़ने के लिए अभी जबलपुरिया डॉट कॉम पर जाएं और चैनल को सब्सक्राइब करें।',
        enSub: 'Read full story on jabalpuriya.com & Subscribe!'
      }
    ]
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
Style: EnglishSub,Arial,50,&H00FFFFFF,&H000000FF,&H00121212,&HCC081C34,-1,0,0,0,100,100,0,0,3,16,0,2,70,70,440,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;

  const events = timedBeats.map(b => {
    const wrapped = wrapText(b.enSub, 34);
    return `Dialogue: 0,${formatAssTime(b.start)},${formatAssTime(b.end)},EnglishSub,,0,0,0,,${wrapped}`;
  });

  return header + events.join('\n') + '\n';
}

async function downloadImage(imageUrl, destPath) {
  if (imageUrl && imageUrl.startsWith('http')) {
    try {
      const res = await fetch(imageUrl, {
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; JabalpuriyaShortsBot/1.0)' }
      });
      if (res.ok && res.headers.get('content-type')?.startsWith('image/')) {
        const buffer = Buffer.from(await res.arrayBuffer());
        if (buffer.length > 5000) {
          writeFileSync(destPath, buffer);
          return destPath;
        }
      }
    } catch (err) {
      console.warn(`⚠️ Image download failed (${err.message}), using fallback banner.`);
    }
  }
  const fallback = readFileSync(FALLBACK_BANNER);
  writeFileSync(destPath, fallback);
  return destPath;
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

  let targetArticle = null;
  if (options.slug) {
    targetArticle = articles.find(a => a.slug === options.slug);
    if (!targetArticle) throw new Error(`Article slug "${options.slug}" not found.`);
  } else {
    const candidates = articles.filter(a => {
      if (!options.force && history.youtubeSlugs.includes(a.slug)) return false;
      return !isSensitive(a);
    });
    if (candidates.length === 0) {
      throw new Error('No unposted positive stories available.');
    }
    candidates.sort((a, b) => scoreStoryForShort(b) - scoreStoryForShort(a));
    targetArticle = candidates[0];
  }

  console.log(`🎬 Preparing YouTube Short for: "${targetArticle.title}"`);
  console.log(`📂 Category: ${targetArticle.category} | Slug: ${targetArticle.slug}`);

  // Clean output/work directory
  if (existsSync(OUT_DIR)) {
    rmSync(OUT_DIR, { recursive: true, force: true });
  }
  mkdirSync(OUT_DIR, { recursive: true });

  const { enTitle, beats } = await prepareBilingualBeats(targetArticle);
  const pauseSec = 0.25;
  const timedBeats = [];
  const beatAudioFiles = [];
  let cursor = 0.2; // Slight initial breathing room

  // Synthesize Hindi female voiceover per beat for exact English subtitle sync
  for (let i = 0; i < beats.length; i++) {
    const beat = beats[i];
    const mp3Path = join(OUT_DIR, `beat_${i}.mp3`);
    console.log(`🎙️ Generating Hindi female voice (SwaraNeural) beat ${i + 1}/${beats.length}...`);

    execFileSync(edgeTtsBin, [
      '--voice', HINDI_FEMALE_VOICE,
      '--rate=+4%',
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

  const totalDuration = Number((cursor + 0.6).toFixed(2));
  console.log(`⏱️ Total Short Duration: ${totalDuration}s`);

  // Build silence clip for clean spacing between beats
  const silencePath = join(OUT_DIR, 'silence.mp3');
  execFileSync(ffmpegBin, [
    '-y', '-f', 'lavfi', '-i', `anullsrc=r=24000:cl=mono`,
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
    '-af', 'apad=pad_dur=0.6', '-t', String(totalDuration),
    '-c:a', 'libmp3lame', '-b:a', '192k', narrationPath
  ], { stdio: 'pipe' });

  // Download hero image & generate ASS subtitles
  const rawImgPath = join(OUT_DIR, 'story_image.jpg');
  await downloadImage(targetArticle.imageUrl, rawImgPath);

  const assPath = join(OUT_DIR, 'subtitles.ass');
  writeFileSync(assPath, buildAssSubtitles(timedBeats), 'utf8');

  const fontFile = resolveFont();
  const fontOpt = fontFile ? `:fontfile='${fontFile}'` : '';
  const safeCat = escapeDrawtext((targetArticle.category || 'Jabalpur News').toUpperCase());

  // Render 1080x1920 vertical YouTube Short (blurred bg + framed Ken-Burns hero + header/footer + English subtitles)
  const outputMp4 = join(OUT_DIR, 'youtube-short.mp4');
  const assEscaped = assPath.replace(/\\/g, '/').replace(/:/g, '\\:');

  const filterComplex = [
    // Blurred dark background 1080x1920 at 30fps
    `[0:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,boxblur=28:12,eq=brightness=-0.22:saturation=1.15[bg]`,
    // Foreground crisp story card with gentle zoom (960x640 at 30fps)
    `[1:v]scale=1920:1280:force_original_aspect_ratio=increase,crop=1920:1280,zoompan=z='min(zoom+0.0007,1.10)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${Math.ceil(totalDuration * 30)}:s=960x640:fps=30,format=rgba[card]`,
    // Overlay top brand bar (Narmada Blue #0c3f6e) & Terracotta accent (#e05a2b)
    `[bg]drawbox=x=0:y=0:w=1080:h=210:color=0x0c3f6e@0.94:t=fill,` +
    `drawbox=x=0:y=210:w=1080:h=10:color=0xe05a2b@1.0:t=fill,` +
    `drawtext=text='JABALPURIYA.COM'${fontOpt}:fontcolor=white:fontsize=54:x=(w-text_w)/2:y=56,` +
    `drawtext=text='SANSKAARDHANI • ${safeCat}'${fontOpt}:fontcolor=0xfbbf24:fontsize=28:x=(w-text_w)/2:y=134[bg_header]`,
    // Composite foreground card at y=320 with subtle frame border
    `[bg_header]drawbox=x=54:y=314:w=972:h=652:color=0xe05a2b@0.85:t=fill[bg_framed]`,
    `[bg_framed][card]overlay=x=60:y=320:shortest=1[with_card]`,
    // Add bottom brand watermark above Shorts edge + burn-in English subtitles
    `[with_card]drawbox=x=190:y=1670:w=700:h=72:color=0x0c3f6e@0.88:t=fill,` +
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

  // Build YouTube metadata (<= 100 chars title with #Shorts)
  const shortTitleBase = enTitle.length > 82 ? enTitle.slice(0, 79).trim() + '...' : enTitle;
  const ytTitle = `${shortTitleBase} #Shorts`;
  const articleUrl = `https://jabalpuriya.com/news/${targetArticle.slug}/`;
  const ytDescription = `${enTitle}

🎙️ Hindi Voiceover + English Subtitles (Bilingual News Short)
📍 Read full story on Jabalpuriya.com:
${articleUrl}

Subscribe to @JabalpuriyaOfficial for daily positive news & updates from Jabalpur (Sanskaardhani), Madhya Pradesh!

#Jabalpur #Shorts #JabalpurNews #Sanskaardhani #MadhyaPradesh #Jabalpuriya #MPNews`;

  const metadata = {
    slug: targetArticle.slug,
    category: targetArticle.category,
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
