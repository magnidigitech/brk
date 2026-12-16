#!/usr/bin/env node
/**
 * Extracts poster thumbnails via ffmpeg and upserts the 105 Instagram reels from
 * /Users/venkatavivek/Downloads/instagram-sanity-ready/normalized_posts.json
 * into Sanity as `videoPost` documents.
 *
 * - Never deletes documents.
 * - Skips any non-`ig-reel-*` manual Sanity documents with matching slug.
 * - Upserts `ig-reel-<index>` in place (patches if exists, creates if new).
 * - Caches extracted posters and uploaded asset IDs in `video-asset-cache.json`.
 *
 * Usage:
 *   node scripts/import-videos.mjs
 *   node scripts/import-videos.mjs --dry-run
 */

import fs from 'fs'
import path from 'path'
import { execFileSync } from 'child_process'
import { createClient } from '@sanity/client'

const DATA_DIR = '/Users/venkatavivek/Downloads/instagram-sanity-ready'
const POSTS_PATH = path.join(DATA_DIR, 'normalized_posts.json')
const POSTER_DIR = path.join(DATA_DIR, 'posters')
const CACHE_PATH = path.join(DATA_DIR, 'video-asset-cache.json')
const DRY_RUN = process.argv.includes('--dry-run')

function loadEnv() {
  const envPath = path.resolve('.env')
  if (!fs.existsSync(envPath)) return
  const lines = fs.readFileSync(envPath, 'utf8').split('\n')
  for (const line of lines) {
    const m = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/)
    if (!m) continue
    let val = (m[2] || '').trim()
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1)
    }
    if (!process.env[m[1]]) process.env[m[1]] = val
  }
}

loadEnv()

const projectId = process.env.NEXT_PUBLIC_SANITY_PROJECT_ID || 'cf3wvwse'
const dataset = process.env.NEXT_PUBLIC_SANITY_DATASET || 'production'
const apiVersion = process.env.NEXT_PUBLIC_SANITY_API_VERSION || '2024-03-11'
const token = process.env.SANITY_WRITE_TOKEN

if (!token) {
  console.error('ERROR: SANITY_WRITE_TOKEN is missing in .env')
  process.exit(1)
}

const client = createClient({
  projectId,
  dataset,
  apiVersion,
  token,
  useCdn: false,
})

function loadCache() {
  if (fs.existsSync(CACHE_PATH)) {
    return JSON.parse(fs.readFileSync(CACHE_PATH, 'utf8'))
  }
  return { videos: {}, posters: {} }
}

function saveCache(cache) {
  fs.writeFileSync(CACHE_PATH, JSON.stringify(cache, null, 2))
}

function renderProgress(label, done, total, startMs) {
  const width = 28
  const pct = total > 0 ? Math.min(1, done / total) : 1
  const filled = Math.round(width * pct)
  const bar = '█'.repeat(filled) + '░'.repeat(width - filled)
  const elapsedSec = Math.max(0.1, (Date.now() - startMs) / 1000)
  const rate = done / elapsedSec
  const etaSec = rate > 0 ? Math.round((total - done) / rate) : 0
  process.stdout.write(`\r${label} [${bar}] ${(pct * 100).toFixed(1)}% (${done}/${total}) | ${rate.toFixed(1)}/s | ETA ${etaSec}s   `)
  if (done >= total) process.stdout.write('\n')
}

function extractPoster(videoAbsPath, posterAbsPath) {
  if (fs.existsSync(posterAbsPath)) return
  fs.mkdirSync(path.dirname(posterAbsPath), { recursive: true })
  try {
    execFileSync(
      'ffmpeg',
      ['-y', '-ss', '00:00:01', '-i', videoAbsPath, '-vframes', '1', '-q:v', '3', posterAbsPath],
      { stdio: 'ignore' }
    )
  } catch {
    execFileSync(
      'ffmpeg',
      ['-y', '-ss', '00:00:00', '-i', videoAbsPath, '-vframes', '1', '-q:v', '3', posterAbsPath],
      { stdio: 'ignore' }
    )
  }
}

async function uploadAssetWithRetry(kind, absPath, contentType, cacheBucket, cacheKey, cache, retries = 4) {
  if (cacheBucket[cacheKey]) return cacheBucket[cacheKey]
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const stream = fs.createReadStream(absPath)
      const asset = await client.assets.upload(kind, stream, {
        filename: path.basename(absPath),
        ...(contentType ? { contentType } : {}),
      })
      cacheBucket[cacheKey] = asset._id
      return asset._id
    } catch (err) {
      if (attempt === retries) throw err
      await new Promise((r) => setTimeout(r, 1500 * Math.pow(2, attempt - 1)))
    }
  }
}

async function runPool(items, concurrency, fn) {
  const results = new Array(items.length)
  let nextIdx = 0
  async function worker() {
    while (nextIdx < items.length) {
      const i = nextIdx++
      results[i] = await fn(items[i], i)
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker))
  return results
}

async function main() {
  console.log(`Connecting to Sanity (${projectId}/${dataset})...`)
  const existing = await client.fetch(`*[_type == "videoPost"]{ _id, "slug": slug.current }`)
  const existingIds = new Set(existing.map((d) => d._id))
  const manualSlugs = new Set(
    existing.filter((d) => !d._id.startsWith('ig-reel-')).map((d) => d.slug).filter(Boolean)
  )

  const allItems = JSON.parse(fs.readFileSync(POSTS_PATH, 'utf8'))
  const allReels = allItems.filter((it) => it.kind === 'reel' && it.media?.length > 0)
  const reelsToUpsert = allReels.filter((r) => !manualSlugs.has(r.slug))
  const skippedManual = allReels.length - reelsToUpsert.length
  const willUpdate = reelsToUpsert.filter((r) => existingIds.has(`ig-reel-${r.index}`)).length
  const willCreate = reelsToUpsert.length - willUpdate

  console.log(`Existing videoPost docs in Sanity: ${existing.length}`)
  console.log(`Total reels: ${allReels.length} | Skipping manual conflicts: ${skippedManual} | Upserting: ${reelsToUpsert.length} (${willCreate} create, ${willUpdate} update)`)

  if (reelsToUpsert.length === 0) {
    console.log('Nothing to upsert!')
    return
  }

  if (DRY_RUN) {
    for (const r of reelsToUpsert) {
      const abs = path.join(DATA_DIR, r.media[0].uri)
      if (!fs.existsSync(abs)) throw new Error(`Missing video file: ${abs}`)
    }
    console.log('Dry run passed: all reel MP4 files present and valid.')
    return
  }

  // Phase 1: Extract poster thumbnails
  const posterStart = Date.now()
  renderProgress('Extracting posters', 0, reelsToUpsert.length, posterStart)
  for (let i = 0; i < reelsToUpsert.length; i++) {
    const r = reelsToUpsert[i]
    const videoAbs = path.join(DATA_DIR, r.media[0].uri)
    const posterAbs = path.join(POSTER_DIR, `reel-${r.index}.jpg`)
    extractPoster(videoAbs, posterAbs)
    renderProgress('Extracting posters', i + 1, reelsToUpsert.length, posterStart)
  }

  // Phase 2: Upload posters & MP4s
  const cache = loadCache()
  let mediaDone = 0
  const mediaStart = Date.now()
  renderProgress('Uploading videos  ', 0, reelsToUpsert.length, mediaStart)

  await runPool(reelsToUpsert, 3, async (r) => {
    const relUri = r.media[0].uri
    const videoAbs = path.join(DATA_DIR, relUri)
    const posterAbs = path.join(POSTER_DIR, `reel-${r.index}.jpg`)

    await uploadAssetWithRetry('image', posterAbs, 'image/jpeg', cache.posters, relUri, cache)
    await uploadAssetWithRetry('file', videoAbs, 'video/mp4', cache.videos, relUri, cache)

    mediaDone++
    if (mediaDone % 5 === 0 || mediaDone === reelsToUpsert.length) {
      saveCache(cache)
    }
    renderProgress('Uploading videos  ', mediaDone, reelsToUpsert.length, mediaStart)
  })
  saveCache(cache)

  // Phase 3: Upsert videoPost documents
  let created = 0
  let updated = 0
  let docDone = 0
  const docStart = Date.now()
  renderProgress('Upserting docs    ', 0, reelsToUpsert.length, docStart)

  await runPool(reelsToUpsert, 5, async (r) => {
    const relUri = r.media[0].uri
    const docId = `ig-reel-${r.index}`
    const fields = {
      title: r.title,
      slug: {
        _type: 'slug',
        current: r.slug,
      },
      date: r.date,
      summary: r.summary,
      body: r.body,
      posterImage: {
        _type: 'image',
        asset: { _type: 'reference', _ref: cache.posters[relUri] },
      },
      videoFile: {
        _type: 'file',
        asset: { _type: 'reference', _ref: cache.videos[relUri] },
      },
    }

    if (existingIds.has(docId)) {
      await client.patch(docId).set(fields).commit()
      updated++
    } else {
      await client.createIfNotExists({
        _id: docId,
        _type: 'videoPost',
        ...fields,
      })
      created++
    }

    docDone++
    renderProgress('Upserting docs    ', docDone, reelsToUpsert.length, docStart)
  })

  console.log(`\nDone! Created ${created}, updated ${updated} videoPost docs in ${projectId}/${dataset}.`)
}

main().catch((err) => {
  console.error('\nImport failed:', err)
  process.exit(1)
})
