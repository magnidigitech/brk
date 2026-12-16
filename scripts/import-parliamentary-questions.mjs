#!/usr/bin/env node
/**
 * Upserts the 23 Rajya Sabha parliamentary questions + official PDFs from
 * /Users/venkatavivek/Downloads/Questions/normalized_questions.json
 * into Sanity as `parliamentaryQuestion` documents.
 *
 * - Never deletes documents.
 * - Skips any non-`ig-pq-*` manual Sanity documents with matching slug or questionNumber.
 * - Upserts `ig-pq-<i>` in place (patches if exists, creates if new).
 * - Displays live terminal progress bars.
 *
 * Usage:
 *   node scripts/import-parliamentary-questions.mjs
 *   node scripts/import-parliamentary-questions.mjs --dry-run
 */

import fs from 'fs'
import path from 'path'
import { createClient } from '@sanity/client'

const Q_DIR = '/Users/venkatavivek/Downloads/Questions'
const JSON_PATH = path.join(Q_DIR, 'normalized_questions.json')
const CACHE_PATH = path.join(Q_DIR, 'pq-asset-cache.json')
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
  process.stdout.write(`\r${label} [${bar}] ${(pct * 100).toFixed(1)}% (${done}/${total}) | ${rate.toFixed(1)}/s | ETA ${etaSec}s   `)
  if (done >= total) process.stdout.write('\n')
}

async function uploadPdfWithRetry(filename, cache, retries = 4) {
  if (cache[filename]) return cache[filename]
  const absPath = path.join(Q_DIR, filename)
  if (!fs.existsSync(absPath)) {
    throw new Error(`Missing PDF file: ${absPath}`)
  }

  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const stream = fs.createReadStream(absPath)
      const asset = await client.assets.upload('file', stream, {
        filename,
        contentType: 'application/pdf',
      })
      cache[filename] = asset._id
      return asset._id
    } catch (err) {
      if (attempt === retries) throw err
      await new Promise((r) => setTimeout(r, 1500 * Math.pow(2, attempt - 1)))
    }
  }
}

async function main() {
  console.log(`Connecting to Sanity (${projectId}/${dataset})...`)
  const existing = await client.fetch(`*[_type == "parliamentaryQuestion"]{ _id, "slug": slug.current, questionNumber }`)
  const existingIds = new Set(existing.map((d) => d._id))
  const manualSlugs = new Set(
    existing.filter((d) => !d._id.startsWith('ig-pq-')).map((d) => d.slug).filter(Boolean)
  )
  const manualQNums = new Set(
    existing.filter((d) => !d._id.startsWith('ig-pq-')).map((d) => (d.questionNumber || '').trim().toLowerCase()).filter(Boolean)
  )

  const questions = JSON.parse(fs.readFileSync(JSON_PATH, 'utf8'))
  const toUpsert = questions.filter((q) => {
    const qNum = (q.questionNumber || '').trim().toLowerCase()
    return !manualSlugs.has(q.slug) && (!qNum || !manualQNums.has(qNum))
  })
  const skipped = questions.length - toUpsert.length
  const willUpdate = toUpsert.filter((q) => existingIds.has(`ig-pq-${q.i}`)).length
  const willCreate = toUpsert.length - willUpdate

  console.log(`Existing parliamentaryQuestion docs in Sanity: ${existing.length}`)
  console.log(`PDF questions: ${questions.length} | Skipping manual conflicts: ${skipped} | Upserting: ${toUpsert.length} (${willCreate} create, ${willUpdate} update)`)

  if (toUpsert.length === 0) {
    console.log('Nothing to upsert!')
    return
  }

  if (DRY_RUN) {
    for (const q of toUpsert) {
      if (!fs.existsSync(path.join(Q_DIR, q.filename))) {
        throw new Error(`Missing PDF: ${q.filename}`)
      }
    }
    console.log('Dry run passed: all PDFs present and valid.')
    return
  }

  const cache = loadCache()
  const pdfStart = Date.now()
  renderProgress('Uploading PDFs     ', 0, toUpsert.length, pdfStart)
  for (let i = 0; i < toUpsert.length; i++) {
    await uploadPdfWithRetry(toUpsert[i].filename, cache)
    saveCache(cache)
    renderProgress('Uploading PDFs     ', i + 1, toUpsert.length, pdfStart)
  }

  let created = 0
  let updated = 0
  const docStart = Date.now()
  renderProgress('Upserting questions', 0, toUpsert.length, docStart)

  for (let i = 0; i < toUpsert.length; i++) {
    const q = toUpsert[i]
    const docId = `ig-pq-${q.i}`
    const pdfAssetId = cache[q.filename]

    const fields = {
      title: q.title,
      slug: {
        _type: 'slug',
        current: q.slug,
      },
      date: q.date,
      questionNumber: q.questionNumber,
      sessionInfo: q.sessionInfo,
      category: q.category,
      ministry: q.ministry,
      summary: q.summary,
      officialAnswer: q.officialAnswer,
      document: {
        _type: 'file',
        asset: { _type: 'reference', _ref: pdfAssetId },
      },
    }

    if (existingIds.has(docId)) {
      await client.patch(docId).set(fields).commit()
      updated++
    } else {
      await client.createIfNotExists({
        _id: docId,
        _type: 'parliamentaryQuestion',
        ...fields,
      })
      created++
    }

    renderProgress('Upserting questions', i + 1, toUpsert.length, docStart)
  }

  console.log(`\nDone! Created ${created}, updated ${updated} parliamentaryQuestion docs in ${projectId}/${dataset}.`)
}

main().catch((err) => {
  console.error('\nImport failed:', err)
  process.exit(1)
})
