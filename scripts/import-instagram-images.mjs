#!/usr/bin/env node
/**
 * Upserts Instagram image/carousel posts from
 * /Users/venkatavivek/Downloads/instagram-sanity-ready/normalized_posts.json
 * into Sanity as `dailyUpdate` documents.
 *
 * - Never deletes documents.
 * - Skips any non-`ig-post-*` existing Sanity documents whose slug matches.
 * - Upserts `ig-post-<index>` in place (patches if it already exists, creates if new).
 * - Caches uploaded image asset IDs in `sanity-asset-cache.json` for fast resume.
 * - Displays live terminal progress bars with speed and ETA.
 *
 * Usage:
 *   node scripts/import-instagram-images.mjs
 *   node scripts/import-instagram-images.mjs --dry-run
 */

import fs from 'fs'
import path from 'path'
import crypto from 'crypto'
import { createClient } from '@sanity/client'

const DATA_DIR = '/Users/venkatavivek/Downloads/instagram-sanity-ready'
const POSTS_PATH = path.join(DATA_DIR, 'normalized_posts.json')
const CACHE_PATH = path.join(DATA_DIR, 'sanity-asset-cache.json')
const DRY_RUN = process.argv.includes('--dry-run')
const PARLIAMENTARY_POST_INDICES = new Set([10, 11, 76, 95])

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
  return {}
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
  const line = `\r${label} [${bar}] ${(pct * 100).toFixed(1)}% (${done}/${total}) | ${rate.toFixed(1)}/s | ETA ${etaSec}s   `
  process.stdout.write(line)
  if (done >= total) process.stdout.write('\n')
}

async function uploadImageWithRetry(relUri, cache, retries = 4) {
  if (cache[relUri]) return cache[relUri]

  const absPath = path.join(DATA_DIR, relUri)
  if (!fs.existsSync(absPath)) {
    throw new Error(`Missing image file: ${absPath}`)
  }

  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const stream = fs.createReadStream(absPath)
      const asset = await client.assets.upload('image', stream, {
        filename: path.basename(absPath),
      })
      cache[relUri] = asset._id
      return asset._id
    } catch (err) {
      if (attempt === retries) throw err
      const waitMs = 1500 * Math.pow(2, attempt - 1)
      await new Promise((r) => setTimeout(r, waitMs))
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
  const existing = await client.fetch(`*[_type == "dailyUpdate"]{ _id, "slug": slug.current }`)
  const existingIds = new Set(existing.map((d) => d._id))
  const manualSlugs = new Set(
    existing.filter((d) => !d._id.startsWith('ig-post-')).map((d) => d.slug).filter(Boolean)
  )

  const existingParl = await client.fetch(`*[_type == "parliamentaryUpdate"]{ _id, "slug": slug.current }`)
  const existingParlIds = new Set(existingParl.map((d) => d._id))
  const manualParlSlugs = new Set(
    existingParl.filter((d) => !d._id.startsWith('ig-parl-')).map((d) => d.slug).filter(Boolean)
  )

  const allItems = JSON.parse(fs.readFileSync(POSTS_PATH, 'utf8'))
  const allPosts = allItems.filter((it) => it.kind === 'post')

  // Skip posts that collide with manually-created Sanity docs; upsert ig-post-* docs
  const postsToUpsert = allPosts.filter((p) => !manualSlugs.has(p.slug))
  const skippedManual = allPosts.length - postsToUpsert.length
  const willUpdateCount = postsToUpsert.filter((p) => existingIds.has(`ig-post-${p.index}`)).length
  const willCreateCount = postsToUpsert.length - willUpdateCount

  const uniqueUris = new Set()
  for (const p of postsToUpsert) {
    const imgs = (p.media || []).filter((m) => m.type === 'image')
    for (const m of imgs) uniqueUris.add(m.uri)
  }

  console.log(`Existing dailyUpdate docs in Sanity: ${existing.length}`)
  console.log(
    `Instagram posts: ${allPosts.length} | Skipping manual conflicts: ${skippedManual} | Upserting: ${postsToUpsert.length} (${willCreateCount} create, ${willUpdateCount} update)`
  )
  console.log(`Unique images needed: ${uniqueUris.size}`)

  if (postsToUpsert.length === 0) {
    console.log('Nothing to upsert!')
    return
  }

  if (DRY_RUN) {
    for (const u of uniqueUris) {
      if (!fs.existsSync(path.join(DATA_DIR, u))) {
        throw new Error(`Dry-run missing file: ${u}`)
      }
    }
    console.log('Dry run passed: all files present and valid.')
    return
  }

  // Phase 1: Upload images (skips any already cached in sanity-asset-cache.json)
  const cache = loadCache()
  const uriList = Array.from(uniqueUris)
  let uploadedCount = 0
  const imgStart = Date.now()
  renderProgress('Uploading images', 0, uriList.length, imgStart)

  await runPool(uriList, 6, async (uri) => {
    await uploadImageWithRetry(uri, cache)
    uploadedCount++
    if (uploadedCount % 25 === 0 || uploadedCount === uriList.length) {
      saveCache(cache)
    }
    renderProgress('Uploading images', uploadedCount, uriList.length, imgStart)
  })
  saveCache(cache)

  // Phase 2: Upsert documents in place (patch existing ig-post-*, createIfNotExists for new)
  let doneCount = 0
  let created = 0
  let updated = 0
  const docStart = Date.now()
  renderProgress('Upserting posts ', 0, postsToUpsert.length, docStart)

  await runPool(postsToUpsert, 5, async (post) => {
    const imgs = (post.media || []).filter((m) => m.type === 'image')
    if (imgs.length === 0) {
      doneCount++
      renderProgress('Upserting posts ', doneCount, postsToUpsert.length, docStart)
      return
    }

    const docId = `ig-post-${post.index}`
    const mainAssetId = cache[imgs[0].uri]
    const slideAssets = imgs.slice(1).map((m) => ({
      _type: 'image',
      _key: crypto.randomBytes(5).toString('hex'),
      asset: { _type: 'reference', _ref: cache[m.uri] },
    }))

    const fields = {
      title: post.title,
      slug: {
        _type: 'slug',
        current: post.slug,
      },
      date: post.date,
      summary: post.summary,
      mainImage: {
        _type: 'image',
        asset: { _type: 'reference', _ref: mainAssetId },
      },
      body: post.body,
    }

    if (existingIds.has(docId)) {
      let p = client.patch(docId).set(fields)
      if (slideAssets.length > 0) {
        p = p.set({ images: slideAssets })
      } else {
        p = p.unset(['images'])
      }
      await p.commit()
      updated++
    } else {
      await client.createIfNotExists({
        _id: docId,
        _type: 'dailyUpdate',
        ...fields,
        ...(slideAssets.length > 0 ? { images: slideAssets } : {}),
      })
      created++
    }

    doneCount++
    renderProgress('Upserting posts ', doneCount, postsToUpsert.length, docStart)
  })

  // Phase 3: Upsert New Delhi / Parliament image posts into parliamentaryUpdate
  const parlPosts = allPosts.filter(
    (p) => PARLIAMENTARY_POST_INDICES.has(p.index) && !manualParlSlugs.has(p.slug)
  )
  let parlCreated = 0
  let parlUpdated = 0
  for (const post of parlPosts) {
    const imgs = (post.media || []).filter((m) => m.type === 'image')
    if (imgs.length === 0) continue

    const parlId = `ig-parl-${post.index}`
    const mainAssetId = cache[imgs[0].uri]
    const slideAssets = imgs.slice(1).map((m) => ({
      _type: 'image',
      _key: crypto.randomBytes(5).toString('hex'),
      asset: { _type: 'reference', _ref: cache[m.uri] },
    }))

    const parlFields = {
      title: post.title,
      slug: {
        _type: 'slug',
        current: post.slug,
      },
      date: post.date,
      summary: post.summary,
      mainImage: {
        _type: 'image',
        asset: { _type: 'reference', _ref: mainAssetId },
      },
    }

    if (existingParlIds.has(parlId)) {
      let p = client.patch(parlId).set(parlFields)
      if (slideAssets.length > 0) {
        p = p.set({ images: slideAssets })
      } else {
        p = p.unset(['images'])
      }
      await p.commit()
      parlUpdated++
    } else {
      await client.createIfNotExists({
        _id: parlId,
        _type: 'parliamentaryUpdate',
        ...parlFields,
        ...(slideAssets.length > 0 ? { images: slideAssets } : {}),
      })
      parlCreated++
    }
  }

  console.log(`\nDone! dailyUpdate: ${created} created, ${updated} updated | parliamentaryUpdate: ${parlCreated} created, ${parlUpdated} updated (${projectId}/${dataset}).`)
}

main().catch((err) => {
  console.error('\nImport failed:', err)
  process.exit(1)
})
