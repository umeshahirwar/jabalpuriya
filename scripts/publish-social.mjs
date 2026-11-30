#!/usr/bin/env node

/**
 * Jabalpuriya.com - Meta Graph API Social Publisher
 * 
 * Automatically publishes curated positive Jabalpur news stories to:
 * 1. Instagram: @jabalpuriyaofficial
 * 2. Facebook Page: Jabalpuriya (ID: 61596915758064)
 * 
 * Usage:
 *   node scripts/publish-social.mjs --dry-run
 *   node scripts/publish-social.mjs
 *   node scripts/publish-social.mjs --slug=<article-slug>
 */

import { readFileSync, writeFileSync, existsSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const NEWS_FILE = join(__dirname, '..', 'src', 'data', 'news.json');
const HISTORY_FILE = join(__dirname, '..', 'src', 'data', 'social-history.json');
const DEFAULT_PAGE_ID = '61596915758064';
const DEFAULT_BANNER = 'https://jabalpuriya.com/og-banner.png';

// Sensitive keywords to exclude from social media posts (Ensures only happy/inspiring news)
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
  'arrest', 'arrested', 'bribe', 'police custody', 'jail', 'fraud', 'scam',
  'disrupt', 'disrupts', 'mars', 'cancelled', 'protest', 'clash', 'strike', 'derailed'
];

// Positive and high-interest keywords
const POSITIVE_KEYWORDS = [
  'महोत्सव', 'उत्सव', 'त्योहार', 'मेला', 'नर्मदा', 'आरती', 'महाआरती', 'संस्कृति', 'धरोहर', 'पर्यटन', 'भेड़ाघाट', 'धुआंधार', 'गौरव',
  'विकास', 'सौगात', 'ट्रेन', 'रेलवे', 'स्टेशन', 'फ्लाईओवर', 'रिंग रोड', 'स्मार्ट सिटी', 'एयरपोर्ट', 'उद्घाटन', 'शिलान्यास', 'सुविधा', 'तैयारी',
  'मैराथन', 'खेल', 'विजेता', 'खिलाड़ी', 'मेडल', 'गोल्ड', 'चैंपियन', 'सम्मान', 'पुरस्कार', 'अवार्ड', 'सफलता', 'उपलब्धि', 'छात्र', 'स्वच्छ', 'खुशखबरी',
  'festival', 'celebration', 'heritage', 'tourism', 'development', 'infrastructure', 'smart city', 'award', 'honor', 'success', 'achievement', 'train'
];

function isSensitive(article) {
  const text = `${article.title} ${article.excerpt || ''}`.toLowerCase();
  return SENSITIVE_KEYWORDS.some(kw => text.includes(kw));
}

function scoreStory(article) {
  if (isSensitive(article)) return -1000;
  let score = 50;
  const text = `${article.title} ${article.excerpt || ''}`.toLowerCase();
  for (const kw of POSITIVE_KEYWORDS) {
    if (text.includes(kw)) score += 30;
  }
  if (['Culture & Tourism', 'Smart City & Infra'].includes(article.category)) score += 25;
  if (['Education & Tech', 'Environment & City'].includes(article.category)) score += 15;
  if (article.imageUrl && !article.imageUrl.includes('unsplash') && article.imageUrl.startsWith('http')) {
    score += 15;
  }
  const hoursOld = (Date.now() - new Date(article.publishedAt || Date.now()).getTime()) / (1000 * 60 * 60);
  if (hoursOld < 24) score += 40;
  else if (hoursOld < 48) score += 20;

  return score;
}

function loadHistory() {
  if (!existsSync(HISTORY_FILE)) return { publishedSlugs: [], lastPublishedAt: null };
  try {
    return JSON.parse(readFileSync(HISTORY_FILE, 'utf8'));
  } catch {
    return { publishedSlugs: [], lastPublishedAt: null };
  }
}

function saveHistory(history) {
  writeFileSync(HISTORY_FILE, JSON.stringify(history, null, 2), 'utf8');
}

function cleanHeadline(text) {
  if (!text) return '';
  return cleanText(text)
    .replace(/\s*[-–|]\s*(Dainik Jagran.*|Jagran.*|Free Press Journal|Dainik Bhaskar|ETV Bharat|The Hitavada|Navbharat Live|News18.*|Amar Ujala|Times of India|The Times of India|DD News|LiveMint|Mint.*|Business Standard|The Print.*|Zee News.*|Hindustan.*).*$/i, '')
    .trim();
}

function cleanText(text) {
  if (!text) return '';
  return text
    .replace(/<[^>]*>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

function formatCaption(article) {
  const title = cleanHeadline(article.title);
  const excerpt = cleanHeadline(article.excerpt || article.content || '');
  const displayExcerpt = (excerpt && excerpt !== title)
    ? excerpt
    : 'संस्कारधानी जबलपुर और मध्य प्रदेश के विकास, नवाचार एवं गौरवशाली उपलब्धियों से जुड़ी विशेष रिपोर्ट।';
  const url = `https://jabalpuriya.com/news/${article.slug}/`;

  return `✨ जबलपुरिया समाचार | Jabalpur Updates

📢 ${title}

🔹 ${displayExcerpt}

📍 पूरी खबर एवं स्थानीय विश्लेषण पढ़ें:
👉 ${url} (Link in Bio)

---
संस्कारधानी जबलपुर और मध्य प्रदेश की सकारात्मक, प्रामाणिक और प्रेरणादायक खबरों के लिए फॉलो करें:
📸 Instagram: @jabalpuriyaofficial
🌐 Website: jabalpuriya.com

#Jabalpur #Sanskaardhani #JabalpurNews #MadhyaPradesh #Bhedaghat #Dhuandhar #Narmada #JabalpurSmartCity #MPNews #Jabalpuriya #JabalpurDiaries`;
}

async function publishToMeta(article, options = {}) {
  const isDryRun = options.dryRun || process.argv.includes('--dry-run');
  const token = process.env.META_PAGE_ACCESS_TOKEN;
  const pageId = process.env.META_PAGE_ID || DEFAULT_PAGE_ID;
  const caption = formatCaption(article);
  const imageUrl = (article.imageUrl && article.imageUrl.startsWith('http')) 
    ? article.imageUrl 
    : DEFAULT_BANNER;

  console.log('----------------------------------------------------');
  console.log(`📌 Target Story: "${article.title}"`);
  console.log(`🔗 Slug: ${article.slug}`);
  console.log(`🖼️ Image URL: ${imageUrl}`);
  console.log(`📝 Caption Length: ${caption.length} chars`);
  console.log('----------------------------------------------------');
  console.log(caption);
  console.log('----------------------------------------------------');

  if (isDryRun) {
    console.log('✅ DRY RUN MODE: No actual API calls sent to Meta.');
    return { success: true, mode: 'dry-run' };
  }

  if (!token) {
    console.error('❌ Error: META_PAGE_ACCESS_TOKEN is missing from environment variables.');
    console.log('💡 Tip: Set META_PAGE_ACCESS_TOKEN or run with --dry-run');
    return { success: false, error: 'MISSING_TOKEN' };
  }

  const results = { instagram: null, facebook: null };

  // 1. Discover or use Instagram Business Account ID
  let igUserId = process.env.INSTAGRAM_ACCOUNT_ID;
  if (!igUserId) {
    console.log(`🔍 Querying Instagram Business Account ID linked to Facebook Page ${pageId}...`);
    try {
      const pageRes = await fetch(
        `https://graph.facebook.com/v19.0/${pageId}?fields=instagram_business_account&access_token=${token}`
      );
      const pageData = await pageRes.json();
      if (pageData.instagram_business_account && pageData.instagram_business_account.id) {
        igUserId = pageData.instagram_business_account.id;
        console.log(`✅ Discovered Instagram Account ID: ${igUserId}`);
      } else {
        console.warn('⚠️ No connected Instagram Business Account found for this Facebook Page.', pageData);
      }
    } catch (err) {
      console.error('❌ Failed to discover Instagram account:', err.message);
    }
  }

  // 2. Publish to Instagram
  if (igUserId) {
    try {
      console.log('🚀 Creating Instagram Media Container...');
      const createRes = await fetch(
        `https://graph.facebook.com/v19.0/${igUserId}/media`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            image_url: imageUrl,
            caption: caption,
            access_token: token
          })
        }
      );
      const createData = await createRes.json();

      if (!createData.id) {
        throw new Error(`Media container creation failed: ${JSON.stringify(createData)}`);
      }

      console.log(`✅ Media container created (ID: ${createData.id}). Waiting 5 seconds before publishing...`);
      await new Promise(r => setTimeout(r, 5000));

      console.log('🚀 Publishing Instagram Media Container...');
      const publishRes = await fetch(
        `https://graph.facebook.com/v19.0/${igUserId}/media_publish`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            creation_id: createData.id,
            access_token: token
          })
        }
      );
      const publishData = await publishRes.json();

      if (publishData.id) {
        console.log(`🎉 Successfully published to Instagram! Post ID: ${publishData.id}`);
        results.instagram = publishData.id;
      } else {
        throw new Error(`Media publish failed: ${JSON.stringify(publishData)}`);
      }
    } catch (err) {
      console.error('❌ Instagram Publishing Error:', err.message);
      results.instagramError = err.message;
    }
  }

  // 3. Publish to Facebook Page
  try {
    console.log(`🚀 Publishing photo post to Facebook Page ${pageId}...`);
    const fbRes = await fetch(
      `https://graph.facebook.com/v19.0/${pageId}/photos`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: imageUrl,
          caption: caption,
          access_token: token
        })
      }
    );
    const fbData = await fbRes.json();
    if (fbData.id || fbData.post_id) {
      console.log(`🎉 Successfully published to Facebook Page! ID: ${fbData.id || fbData.post_id}`);
      results.facebook = fbData.id || fbData.post_id;
    } else {
      console.warn('⚠️ Facebook Page publish response:', fbData);
    }
  } catch (err) {
    console.error('❌ Facebook Publishing Error:', err.message);
    results.facebookError = err.message;
  }

  return results;
}

async function main() {
  const args = process.argv.slice(2);
  const isDryRun = args.includes('--dry-run');
  const isForce = args.includes('--force');
  const slugArg = args.find(a => a.startsWith('--slug='))?.split('=')[1];

  if (!existsSync(NEWS_FILE)) {
    console.error(`❌ News data file not found at ${NEWS_FILE}`);
    process.exit(1);
  }

  const newsData = JSON.parse(readFileSync(NEWS_FILE, 'utf8'));
  const articles = newsData.articles || [];
  const history = loadHistory();

  let targetArticle = null;

  if (slugArg) {
    targetArticle = articles.find(a => a.slug === slugArg);
    if (!targetArticle) {
      console.error(`❌ Article with slug "${slugArg}" not found.`);
      process.exit(1);
    }
  } else {
    // Pick highest scoring unposted positive story
    const candidateArticles = articles.filter(a => {
      if (!isForce && history.publishedSlugs.includes(a.slug)) return false;
      return !isSensitive(a);
    });

    if (candidateArticles.length === 0) {
      console.log('ℹ️ No new unposted positive stories found.');
      return;
    }

    candidateArticles.sort((a, b) => scoreStory(b) - scoreStory(a));
    targetArticle = candidateArticles[0];
  }

  const result = await publishToMeta(targetArticle, { dryRun: isDryRun });

  if (!isDryRun && (result.instagram || result.facebook)) {
    history.publishedSlugs.push(targetArticle.slug);
    history.lastPublishedAt = new Date().toISOString();
    saveHistory(history);
    console.log(`📝 Updated social history with slug: ${targetArticle.slug}`);
  }
}

main().catch(err => {
  console.error('Fatal execution error:', err);
  process.exit(1);
});
