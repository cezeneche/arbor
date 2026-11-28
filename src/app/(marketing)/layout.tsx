import { IBM_Plex_Mono, Libre_Franklin } from 'next/font/google'
import { PublicNav } from '@/components/marketing/PublicNav'
import { PublicFooter } from '@/components/marketing/PublicFooter'
import { SkipLink, MAIN_CONTENT_ID } from '@/components/marketing/SkipLink'
import './marketing.css'

// Libre Franklin is Arbor's voice; IBM Plex Mono sets only what is quoted from a
// document, and code. marketing.css says where each is used.
const marketing = Libre_Franklin({ subsets: ['latin'], weight: ['400', '600'], variable: '--font-marketing' })
const source = IBM_Plex_Mono({ subsets: ['latin'], weight: '400', variable: '--font-source' })

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={`mk-site ${marketing.variable} ${source.variable}`}>
      <SkipLink />
      <PublicNav />
      <main id={MAIN_CONTENT_ID} tabIndex={-1}>
        {children}
      </main>
      <PublicFooter />
    </div>
  )
}
