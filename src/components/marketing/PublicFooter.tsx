import Link from 'next/link'
import { pilotRequestHref } from '@/lib/marketing/pilot'
import { parkedFor } from '@/lib/switches'

export function PublicFooter() {
  const year = new Date().getFullYear()

  return (
    <footer className="mk-footer">
      <div className="mk-site-frame">
        <div className="mk-footer-grid">
          {/* Brand */}
          <div>
            <div className="mk-wordmark">arbor</div>
            <p className="mk-footer-about">Operational data records for manufacturers and their customers.</p>
          </div>

          {/* Product */}
          <div>
            <p className="mk-footer-heading">Product</p>
            <Link href="/how-it-works">How it works</Link>
            {/* Parked with CBAM (refocus 2.3, 2.14). */}
            {!parkedFor('/cbam-compliance') && <Link href="/cbam-compliance">CBAM for importers</Link>}
            <Link href="/pricing">Pricing</Link>
            <Link href="/about">About</Link>
            {/* Parked with benchmarks (refocus 2.6). */}
            {!parkedFor('/institutional') && <Link href="/institutional">Institutional enquiries</Link>}
            <Link href="/docs/api">API guide</Link>
            <a href={pilotRequestHref()}>Request pilot access</a>
            <Link href="/signup">Create your invited account</Link>
            <Link href="/login">Sign in</Link>
          </div>

          {/* Legal */}
          <div>
            <p className="mk-footer-heading">Legal</p>
            <Link href="/legal/terms">Terms of service</Link>
            <Link href="/legal/privacy">Privacy policy</Link>
            <Link href="/legal/dpa">Data processing agreement</Link>
            <Link href="/security">Security</Link>
          </div>

          {/* Contact */}
          <div className="mk-footer-contact">
            <p className="mk-footer-heading">Contact</p>
            <a href="mailto:hello@arbor.io">hello@arbor.io</a>
            <a href="mailto:legal@arbor.io">legal@arbor.io</a>
          </div>
        </div>

        <div className="mk-footer-base">
          <p>© {year} Arbor</p>
          <p>Operational data infrastructure</p>
        </div>
      </div>
    </footer>
  )
}
