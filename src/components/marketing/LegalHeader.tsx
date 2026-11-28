// The opening of every legal page: what it is, that it is a draft, and its date.
import { LegalDraftNotice } from './LegalDraftNotice'

export function LegalHeader({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <header className="mk-legal-header">
      <div className="mk-legal-container">
        <span className="mk-eyebrow">Legal</span>
        <h1>{title}</h1>
        <LegalDraftNotice />
        {children}
      </div>
    </header>
  )
}
