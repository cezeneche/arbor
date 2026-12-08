import type { Metadata } from 'next'
import { PilotRequestForm } from '@/components/marketing/PilotRequestForm'
import { planNames } from '@/lib/marketing/plans'

export const metadata: Metadata = {
  title: 'Request Arbor pilot access',
  description:
    'Tell Arbor about your organisation, your role and the operational data you need to manage or request. Pilot access is by invitation.',
}

export default async function RequestAccessPage({
  searchParams,
}: {
  searchParams: Promise<{ audience?: string; plan?: string }>
}) {
  const params = await searchParams
  const audience =
    params.audience === 'supplier' || params.audience === 'buyer' || params.audience === 'importer'
      ? params.audience
      : 'general'
  const plans = planNames(audience)
  const plan = params.plan && plans.includes(params.plan) ? params.plan : ''

  return (
    <section className="mk-section mk-section-warm">
      <div className="mk-container mk-request-grid">
        <div className="mk-request-intro">
          <span className="mk-eyebrow">Private pilot</span>
          <h1>Tell us what you need to do with operational data.</h1>
          <p>
            Share a little about your organisation and the documents you handle. This is an expression of
            interest; it does not create an account or reserve a plan.
          </p>
          <div className="mk-request-aside">
            <strong>Already invited?</strong>
            <p>Use your invitation code to create a pilot account. Existing users can sign in.</p>
            <a href="/signup">
              Create your invited account <span aria-hidden="true">→</span>
            </a>
          </div>
        </div>
        <PilotRequestForm initialAudience={audience} initialPlan={plan} />
      </div>
    </section>
  )
}
