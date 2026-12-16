import { sanityFetch } from '@/sanity/lib/sanityFetch'
import ParliamentaryUpdatesClient from '@/components/ParliamentaryUpdatesClient'
import { cookies } from 'next/headers'
import { Metadata } from 'next'
import JsonLd from '@/components/JsonLd'

export const dynamic = 'force-dynamic'
export const revalidate = 0

interface PageProps {
  params: Promise<{ id?: string[] }>
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params
  const slugOrId = id?.[0]
  const cookieStore = await cookies()
  const lang = cookieStore.get('user-language')?.value === 'te' ? 'te' : 'en'

  if (slugOrId) {
    try {
      const s = await sanityFetch<any>({
        query: `*[_type == "parliamentarySpeech" && (slug.current == $id || _id == $id)][0] {
          title, summary, topic, sessionInfo
        }`,
        params: { id: slugOrId }
      })
      if (s) {
        const sTitle = typeof s.title === 'object' ? (s.title?.[lang] || s.title?.en || s.title?.te) : s.title
        const sSummary = typeof s.summary === 'object' ? (s.summary?.[lang] || s.summary?.en || s.summary?.te) : s.summary
        const description = sSummary && sSummary.length > 160 ? sSummary.slice(0, 157).trimEnd() + '...' : (sSummary || '')
        const fullTitle = `${sTitle} | Bhashyam Rama Krishna — Rajya Sabha Speech`
        const canonical = `https://bhashyamramakrishna.in/parliamentary-speeches/${slugOrId}`

        return {
          title: fullTitle,
          description,
          keywords: [
            'Rajya Sabha speech Andhra Pradesh',
            'Bhashyam Rama Krishna speech',
            'TDP Parliament speech',
            s.topic || 'Parliament of India',
            s.sessionInfo || 'Rajya Sabha MP Andhra Pradesh',
          ],
          alternates: { canonical },
          openGraph: {
            title: fullTitle,
            description,
            url: canonical,
            locale: lang === 'te' ? 'te_IN' : 'en_IN',
            images: [{ url: 'https://bhashyamramakrishna.in/profile.jpg', width: 1200, height: 630 }],
          },
          twitter: {
            card: 'summary_large_image',
            title: fullTitle,
            description,
            images: ['https://bhashyamramakrishna.in/profile.jpg'],
            creator: '@bhashyambrk',
          }
        }
      }
    } catch (e) {
      console.error('Error generating speech metadata:', e)
    }
  }

  const title = lang === 'te'
    ? 'పార్లమెంటరీ ప్రసంగాలు | శ్రీ భాష్యం రామకృష్ణ'
    : 'Parliamentary Speeches by Bhashyam Rama Krishna | Rajya Sabha MP'
  const description = lang === 'te'
    ? 'రాజ్యసభలో శ్రీ భాష్యం రామకృష్ణ గారి అధికారిక ప్రసంగ వీడియోలు చూడండి. యూట్యూబ్‌లో అందుబాటులో ఉన్న ప్రసంగాలు.'
    : 'Watch official Rajya Sabha speech videos of Shri Bhashyam Rama Krishna, TDP MP from Andhra Pradesh, addressing key national and state issues in the Parliament of India.'

  return {
    title,
    description,
    keywords: [
      'Rajya Sabha speech Andhra Pradesh',
      'TDP Parliament speech',
      'Rajya Sabha education debate',
      'Parliament education debate India',
      'TDP Rajya Sabha MP',
      'Andhra Pradesh Parliament news',
      'Public Examinations Bill 2026',
      'Bhashyam Rama Krishna speech'
    ],
    alternates: { canonical: 'https://bhashyamramakrishna.in/parliamentary-speeches' },
    openGraph: {
      title,
      description,
      url: 'https://bhashyamramakrishna.in/parliamentary-speeches',
      locale: lang === 'te' ? 'te_IN' : 'en_IN',
      images: [{ url: 'https://bhashyamramakrishna.in/profile.jpg', width: 1200, height: 630 }],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: ['https://bhashyamramakrishna.in/profile.jpg'],
      creator: '@bhashyambrk',
    }
  }
}

function getYouTubeId(url: string): string | null {
  if (!url) return null
  const shortsMatch = url.match(/(?:youtube\.com\/shorts\/|youtu\.be\/shorts\/)([a-zA-Z0-9_-]{11})/)
  if (shortsMatch) return shortsMatch[1]
  const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|\&v=)([^#\&\?]*).*/
  const match = url.match(regExp)
  return (match && match[2].length === 11) ? match[2] : null
}

export default async function ParliamentarySpeechesPage({ params }: PageProps) {
  const { id } = await params
  const activeId = id?.[0] || null
  let speeches: any[] = []

  try {
    speeches = await sanityFetch<any[]>({
      query: `*[_type == "parliamentarySpeech"] | order(date desc) {
        _id, slug, title, date, sessionInfo, speechUrl,
        duration, summary, topic,
        "documentUrl": document.asset->url
      }`
    }) || []
  } catch (error) {
    console.error('Failed to fetch parliamentary speeches:', error)
  }

  const cookieStore = await cookies()
  const lang = cookieStore.get('user-language')?.value === 'te' ? 'te' : 'en'

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    'itemListElement': [
      { '@type': 'ListItem', 'position': 1, 'name': lang === 'te' ? 'హోమ్' : 'Home', 'item': 'https://bhashyamramakrishna.in' },
      { '@type': 'ListItem', 'position': 2, 'name': lang === 'te' ? 'పార్లమెంటరీ' : 'Parliamentary', 'item': 'https://bhashyamramakrishna.in/parliamentary-updates' },
      { '@type': 'ListItem', 'position': 3, 'name': lang === 'te' ? 'ప్రసంగాలు' : 'Speeches', 'item': 'https://bhashyamramakrishna.in/parliamentary-speeches' },
    ]
  }

  const videoSchemas = speeches
    .filter((s) => s.speechUrl)
    .map((s) => {
      const ytId = getYouTubeId(s.speechUrl)
      if (!ytId) return null
      return {
        '@context': 'https://schema.org',
        '@type': 'VideoObject',
        'name': s.title || 'Parliament Speech',
        'description': s.summary || '',
        'thumbnailUrl': [
          `https://img.youtube.com/vi/${ytId}/maxresdefault.jpg`,
          `https://img.youtube.com/vi/${ytId}/hqdefault.jpg`
        ],
        'uploadDate': s.date ? `${s.date}T09:00:00Z` : new Date().toISOString(),
        'contentUrl': s.speechUrl,
        'embedUrl': `https://www.youtube.com/embed/${ytId}`,
        'publisher': { '@type': 'Person', 'name': 'Shri Bhashyam Rama Krishna' }
      }
    })
    .filter(Boolean)

  return (
    <>
      <JsonLd schema={[breadcrumbSchema, ...videoSchemas]} />
      <ParliamentaryUpdatesClient
        speeches={speeches}
        activeId={activeId}
        initialTab="speeches"
      />
    </>
  )
}
