import { NextResponse } from 'next/server'
import { client } from '@/sanity/lib/client'

export async function GET() {
  try {
    const items = await client.fetch(
      `*[_type in ["pressRelease", "parliamentaryUpdate"]] | order(publishedAt desc, date desc)[0...3] {
        _id,
        _type,
        title,
        publishedAt,
        date,
        excerpt,
        summary
      }`
    )
    return NextResponse.json({ items: items || [] })
  } catch (err) {
    console.error('Failed to fetch latest news:', err)
    return NextResponse.json({ items: [] }, { status: 200 })
  }
}
