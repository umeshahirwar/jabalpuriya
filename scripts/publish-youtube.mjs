#!/usr/bin/env node

/**
 * Jabalpuriya.com - Direct YouTube Data API v3 Shorts Publisher
 *
 * Publishes bilingual YouTube Shorts (Hindi female voiceover + English subtitles)
 * directly to @JabalpuriyaOfficial without third-party SaaS platforms.
 *
 * Quota & Rate-Limit Protection:
 * - YouTube Data API v3 free tier = 10,000 units/day.
 * - 1 video upload (`videos.insert`) = 1,600 units (16% of daily quota).
 * - Enforces MAX_UPLOADS_PER_DAY = 1 so free limits are NEVER exceeded.
 *
 * Usage:
 *   node scripts/publish-youtube.mjs --dry-run
 *   node scripts/publish-youtube.mjs --privacy=private
 *   node scripts/publish-youtube.mjs --privacy=public --slug=<article-slug>
 */

import { readFileSync, writeFileSync, existsSync, statSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { generateShort } from './create-news-short.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT_DIR = join(__dirname, '..');
const HISTORY_FILE = join(ROOT_DIR, 'src', 'data', 'social-history.json');
const MAX_UPLOADS_PER_DAY = 1; // Strict guard: max 1,600 units/day out of 10,000 free units

function loadHistory() {
  if (!existsSync(HISTORY_FILE)) {
    return { publishedSlugs: [], youtubeSlugs: [], youtubeUploads: [] };
  }
  try {
    const data = JSON.parse(readFileSync(HISTORY_FILE, 'utf8'));
    return {
      publishedSlugs: data.publishedSlugs || [],
      lastPublishedAt: data.lastPublishedAt || null,
      youtubeSlugs: data.youtubeSlugs || [],
      youtubeUploads: data.youtubeUploads || []
    };
  } catch {
    return { publishedSlugs: [], youtubeSlugs: [], youtubeUploads: [] };
  }
}

function saveHistory(history) {
  writeFileSync(HISTORY_FILE, JSON.stringify(history, null, 2), 'utf8');
}

function getTodayIST() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

function countUploadsToday(history) {
  const today = getTodayIST();
  return (history.youtubeUploads || []).filter(entry => entry.dateIST === today).length;
}

async function getAccessToken() {
  const clientId = process.env.YOUTUBE_CLIENT_ID;
  const clientSecret = process.env.YOUTUBE_CLIENT_SECRET;
  const refreshToken = process.env.YOUTUBE_REFRESH_TOKEN;

  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error(
      'Missing YouTube OAuth credentials. Please set YOUTUBE_CLIENT_ID, YOUTUBE_CLIENT_SECRET, and YOUTUBE_REFRESH_TOKEN.'
    );
  }

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token'
    })
  });

  const data = await res.json();
  if (!res.ok || !data.access_token) {
    throw new Error(`OAuth token refresh failed: ${JSON.stringify(data)}`);
  }
  return data.access_token;
}

async function uploadToYouTube(metadata, privacyStatus = 'private') {
  const accessToken = await getAccessToken();
  const videoBuffer = readFileSync(metadata.mp4Path);
  const fileSize = statSync(metadata.mp4Path).size;

  const snippetAndStatus = {
    snippet: {
      title: metadata.title,
      description: metadata.description,
      tags: metadata.tags,
      categoryId: '25', // News & Politics
      defaultLanguage: 'hi',
      defaultAudioLanguage: 'hi'
    },
    status: {
      privacyStatus,
      selfDeclaredMadeForKids: false
    }
  };

  console.log(`🚀 Initializing YouTube resumable upload (${(fileSize / (1024 * 1024)).toFixed(2)} MB)...`);
  const initRes = await fetch(
    'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Length': String(fileSize),
        'X-Upload-Content-Type': 'video/mp4'
      },
      body: JSON.stringify(snippetAndStatus)
    }
  );

  if (!initRes.ok) {
    const errText = await initRes.text();
    throw new Error(`YouTube upload initialization failed (${initRes.status}): ${errText}`);
  }

  const uploadUrl = initRes.headers.get('location');
  if (!uploadUrl) {
    throw new Error('YouTube API did not return a resumable upload Location header.');
  }

  console.log('📤 Uploading MP4 video stream to YouTube...');
  const uploadRes = await fetch(uploadUrl, {
    method: 'PUT',
    headers: {
      'Content-Length': String(fileSize),
      'Content-Type': 'video/mp4'
    },
    body: videoBuffer
  });

  const uploadData = await uploadRes.json();
  if (!uploadRes.ok || !uploadData.id) {
    throw new Error(`YouTube video upload failed (${uploadRes.status}): ${JSON.stringify(uploadData)}`);
  }

  return uploadData;
}

async function main() {
  const args = process.argv.slice(2);
  const isDryRun = args.includes('--dry-run');
  const isForce = args.includes('--force');
  const slugArg = args.find(a => a.startsWith('--slug='))?.split('=')[1];
  const privacyArg = args.find(a => a.startsWith('--privacy='))?.split('=')[1] || 'private';

  if (!['private', 'unlisted', 'public'].includes(privacyArg)) {
    throw new Error(`Invalid privacy value "${privacyArg}". Use private, unlisted, or public.`);
  }

  const history = loadHistory();
  const uploadsToday = countUploadsToday(history);

  if (!isDryRun && !isForce && uploadsToday >= MAX_UPLOADS_PER_DAY) {
    console.log(`🛡️ Rate-limit protection active: Already uploaded ${uploadsToday}/${MAX_UPLOADS_PER_DAY} Short(s) today (${getTodayIST()} IST). Skipping to protect free YouTube API quota.`);
    return;
  }

  // Step 1: Render bilingual Short locally
  const metadata = await generateShort({ slug: slugArg, force: isForce || isDryRun });

  console.log('\n----------------------------------------------------');
  console.log(`📺 YouTube Title: ${metadata.title}`);
  console.log(`🔒 Privacy Status: ${privacyArg}`);
  console.log(`⏱️ Duration: ${metadata.durationSeconds}s`);
  console.log(`🗣️ Hindi Voiceover Beats:`);
  metadata.beats.forEach((b, i) => {
    console.log(`   ${i + 1}. [HI] ${b.hiVoice}`);
    console.log(`      [EN] ${b.enSub}`);
  });
  console.log('----------------------------------------------------');

  if (isDryRun) {
    console.log('✅ DRY RUN MODE: Video rendered and verified locally. No YouTube API quota used.');
    return;
  }

  // Step 2: Upload via YouTube Data API v3
  const video = await uploadToYouTube(metadata, privacyArg);
  console.log(`🎉 Published to YouTube! Video ID: ${video.id}`);
  console.log(`🔗 Watch/Edit URL: https://studio.youtube.com/video/${video.id}/edit`);

  // Step 3: Record upload in history
  if (!history.youtubeSlugs.includes(metadata.slug)) {
    history.youtubeSlugs.push(metadata.slug);
  }
  history.youtubeUploads.push({
    videoId: video.id,
    slug: metadata.slug,
    title: metadata.title,
    privacyStatus: privacyArg,
    dateIST: getTodayIST(),
    uploadedAt: new Date().toISOString()
  });
  saveHistory(history);
  console.log(`📝 Recorded upload in ${HISTORY_FILE}`);
}

main().catch(err => {
  console.error('❌ YouTube Publisher Error:', err.message);
  process.exit(1);
});
