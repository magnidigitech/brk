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
      const q = await sanityFetch<any>({
        query: `*[_type == "parliamentaryQuestion" && (slug.current == $id || _id == $id)][0] {
          title, summary, officialAnswer, ministry, sessionInfo, questionNumber, date
        }`,
        params: { id: slugOrId }
      })
      if (q) {
        const qTitle = typeof q.title === 'object' ? (q.title?.[lang] || q.title?.en || q.title?.te) : q.title
        const qSummary = typeof q.summary === 'object' ? (q.summary?.[lang] || q.summary?.en || q.summary?.te) : q.summary
        const qAnswer = typeof q.officialAnswer === 'object' ? (q.officialAnswer?.[lang] || q.officialAnswer?.en || q.officialAnswer?.te) : q.officialAnswer
        const rawDesc = `${q.ministry ? q.ministry + ' — ' : ''}${qAnswer || qSummary || ''}`.trim()
        const description = rawDesc.length > 160 ? rawDesc.slice(0, 157).trimEnd() + '...' : rawDesc
        const fullTitle = `${qTitle} | Bhashyam Rama Krishna — Rajya Sabha Parliament Question`
        const canonical = `https://bhashyamramakrishna.in/parliamentary-questions/${slugOrId}`

        return {
          title: fullTitle,
          description,
          keywords: [
            'questions asked in parliament',
            'questions asked by Bhashyam Rama Krishna',
            'Andhra Pradesh Rajya Sabha questions',
            'AP govt parliament questions',
            q.ministry || 'Rajya Sabha MP Andhra Pradesh',
            q.sessionInfo || 'Parliament of India',
            q.questionNumber || 'TDP Rajya Sabha MP',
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
      console.error('Error generating question metadata:', e)
    }
  }

  const title = lang === 'te'
    ? 'పార్లమెంటరీ ప్రశ్నలు | శ్రీ భాష్యం రామకృష్ణ — రాజ్యసభ ఎంపీ'
    : 'Parliamentary Questions Asked by Bhashyam Rama Krishna | Rajya Sabha MP, Andhra Pradesh'
  const description = lang === 'te'
    ? 'రాజ్యసభలో ఆంధ్రప్రదేశ్ అభివృద్ధి కోసం శ్రీ భాష్యం రామకృష్ణ గారు అడిగిన ప్రశ్నలు మరియు అధికారిక ప్రభుత్వ సమాధానాలు.'
    : 'Explore starred and unstarred questions asked in Parliament (Rajya Sabha) by Shri Bhashyam Rama Krishna for Andhra Pradesh development, with official ministry replies.'

  return {
    title,
    description,
    keywords: [
      'questions asked in parliament',
      'questions asked by Bhashyam Rama Krishna',
      'Andhra Pradesh parliament questions',
      'AP govt questions in Rajya Sabha',
      'Rajya Sabha MP Andhra Pradesh',
      'Andhra Pradesh Rajya Sabha members',
      'TDP Rajya Sabha MP',
      'Andhra Pradesh Parliament news',
      'Rajya Sabha news Andhra Pradesh',
      'Guntur development news',
      'Bhashyam Rama Krishna questions'
    ],
    alternates: { canonical: 'https://bhashyamramakrishna.in/parliamentary-questions' },
    openGraph: {
      title,
      description,
      url: 'https://bhashyamramakrishna.in/parliamentary-questions',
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

export default async function ParliamentaryQuestionsPage({ params }: PageProps) {
  const { id } = await params
  const activeId = id?.[0] || null
  let questions: any[] = []

  try {
    questions = await sanityFetch<any[]>({
      query: `*[_type == "parliamentaryQuestion"] | order(date desc) {
        _id, slug, title, date, questionNumber, sessionInfo,
        category, ministry, summary, officialAnswer,
        "documentUrl": document.asset->url,
        "image": mainImage
      }`
    }) || []
  } catch (error) {
    console.error('Failed to fetch parliamentary questions:', error)
  }

  const cookieStore = await cookies()
  const lang = cookieStore.get('user-language')?.value === 'te' ? 'te' : 'en'

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    'itemListElement': [
      { '@type': 'ListItem', 'position': 1, 'name': lang === 'te' ? 'హోమ్' : 'Home', 'item': 'https://bhashyamramakrishna.in' },
      { '@type': 'ListItem', 'position': 2, 'name': lang === 'te' ? 'పార్లమెంటరీ' : 'Parliamentary', 'item': 'https://bhashyamramakrishna.in/parliamentary-updates' },
      { '@type': 'ListItem', 'position': 3, 'name': lang === 'te' ? 'ప్రశ్నలు' : 'Questions', 'item': 'https://bhashyamramakrishna.in/parliamentary-questions' },
    ]
  }

  // FAQPage schema — powers Google featured snippets
  const faqSchema = questions.length > 0 ? {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    'mainEntity': questions.slice(0, 20).map((q) => ({
      '@type': 'Question',
      'name': q.title?.[lang] || q.title?.en || q.title || '',
      'acceptedAnswer': {
        '@type': 'Answer',
        'text': q.officialAnswer?.[lang] || q.officialAnswer?.en || q.officialAnswer
          || q.summary?.[lang] || q.summary?.en || q.summary || ''
      }
    }))
  } : null

  return (
    <>
      <JsonLd schema={[breadcrumbSchema, ...(faqSchema ? [faqSchema] : [])]} />
      <ParliamentaryUpdatesClient
        questions={questions}
        activeId={activeId}
        initialTab="questions"
      />
    </>
  )
}
