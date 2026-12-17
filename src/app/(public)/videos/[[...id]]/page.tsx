import { sanityFetch } from '@/sanity/lib/sanityFetch'
import VideosClient from '@/components/VideosClient'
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
      const v = await sanityFetch<any>({
        query: `*[_type == "videoPost" && (slug.current == $id || _id == $id)][0] {
          title, summary, date
        }`,
        params: { id: slugOrId },
      })
      if (v) {
        const vTitle = typeof v.title === 'object' ? (v.title?.[lang] || v.title?.en || v.title?.te) : v.title
        const vSummary = typeof v.summary === 'object' ? (v.summary?.[lang] || v.summary?.en || v.summary?.te) : v.summary
        const description = vSummary && vSummary.length > 160 ? vSummary.slice(0, 157).trimEnd() + '...' : (vSummary || '')
        const fullTitle = `${vTitle} | Bhashyam Rama Krishna`
        const canonical = `https://bhashyamramakrishna.in/videos/${slugOrId}`

        return {
          title: fullTitle,
          description,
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
          },
        }
      }
    } catch (e) {
      console.error('Error generating video metadata:', e)
    }
  }

  const title = lang === 'te'
    ? 'వీడియోలు & రీల్స్ | శ్రీ భాష్యం రామకృష్ణ'
    : 'Videos & Reels | Shri Bhashyam Rama Krishna — Rajya Sabha MP'
  const description = lang === 'te'
    ? 'శ్రీ భాష్యం రామకృష్ణ గారి ప్రజా సేవా కార్యక్రమాలు మరియు రాజ్యసభ ప్రసంగ రీల్స్ చూడండి.'
    : 'Watch short-form video highlights, public engagements, and Rajya Sabha moments of Shri Bhashyam Rama Krishna, MP.'

  return {
    title,
    description,
    alternates: { canonical: 'https://bhashyamramakrishna.in/videos' },
    openGraph: {
      title,
      description,
      url: 'https://bhashyamramakrishna.in/videos',
      locale: lang === 'te' ? 'te_IN' : 'en_IN',
      images: [{ url: 'https://bhashyamramakrishna.in/profile.jpg', width: 1200, height: 630 }],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: ['https://bhashyamramakrishna.in/profile.jpg'],
      creator: '@bhashyambrk',
    },
  }
}

export default async function VideosPage({ params }: PageProps) {
  const { id } = await params
  const activeId = id?.[0] || null
  let videos: any[] = []

  try {
    videos =
      (await sanityFetch<any[]>({
        query: `*[_type == "videoPost"] | order(date desc) {
          _id,
          slug,
          title,
          date,
          summary,
          posterImage,
          "videoUrl": coalesce(videoFile.asset->url, videoUrl)
        }`,
      })) || []
  } catch (error) {
    console.warn('Failed to fetch videos:', error instanceof Error ? error.message : error)
  }

  const cookieStore = await cookies()
  const lang = cookieStore.get('user-language')?.value === 'te' ? 'te' : 'en'

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: lang === 'te' ? 'హోమ్' : 'Home', item: 'https://bhashyamramakrishna.in' },
      { '@type': 'ListItem', position: 2, name: lang === 'te' ? 'వీడియోలు' : 'Videos', item: 'https://bhashyamramakrishna.in/videos' },
    ],
  }

  return (
    <>
      <JsonLd schema={breadcrumbSchema} />
      <VideosClient videos={videos} activeId={activeId} />
    </>
  )
}
