import type { Metadata } from 'next'
import { pilotRequestHref } from '@/lib/marketing/pilot'
import { MARKETING_PLANS, type MarketingPlan, type PlanAudience } from '@/lib/marketing/plans'

export const metadata: Metadata = {
  title: 'Pilot access and planned pricing | Arbor',
  description:
    'Arbor is in a private pilot with invitation-only access and individually agreed terms. Explore the planned supplier and buyer plans.',
}

function PlanCard({ plan, audience }: { plan: MarketingPlan; audience: PlanAudience }) {
  return (
    <article aria-label={plan.name} className="mk-plan-card">
      <h3 className="mk-plan-name">{plan.name}</h3>
      <div className="mk-plan-price">
        {plan.price}
        {plan.price !== 'Free' && <small> / month</small>}
      </div>
      <p>{plan.description}</p>
      <div className="mk-plan-capacity">
        <strong>{plan.capacity}</strong>
        <span>{plan.detail}</span>
      </div>
      <a className="mk-button mk-button-outline" href={pilotRequestHref(audience, plan.name)}>
        Discuss {plan.name}
      </a>
    </article>
  )
}

export default function PricingPage() {
  return (
    <>
      <section className="mk-page-intro">
        <div className="mk-container">
          <h1>Pilot terms now. These plans after the pilot.</h1>
          <p>
            Arbor is in a private pilot. Access is by invitation, and terms are agreed with each organisation.
            The plans below are what we expect to offer once the pilot ends; none of them can be bought yet.
          </p>
          <a className="mk-button mk-button-navy" href={pilotRequestHref()}>
            Request pilot access
          </a>
        </div>
      </section>

      <section className="mk-section" aria-label="Supplier plans">
        <div className="mk-container">
          <div className="mk-section-head">
            <span className="mk-eyebrow">For suppliers</span>
            <h2>Priced by the size of your company.</h2>
            <p>
              Answering a customer’s request is always free and does not count towards these limits. A paid
              plan is for keeping your own documents and records.
            </p>
          </div>
          <div className="mk-plan-grid mk-plan-grid-supplier">
            {MARKETING_PLANS.supplier.map(plan => (
              <PlanCard key={plan.name} plan={plan} audience="supplier" />
            ))}
          </div>
        </div>
      </section>

      <section className="mk-section mk-section-warm" aria-label="Buyer plans">
        <div className="mk-container">
          <div className="mk-section-head">
            <span className="mk-eyebrow">For buyers</span>
            <h2>Start with the suppliers you need to work with.</h2>
            <p>
              Buyer capacity is counted by distinct connected supplier organisations, not by the number of
              data requests sent to an existing connection.
            </p>
          </div>
          <div className="mk-plan-grid mk-plan-grid-buyer">
            {MARKETING_PLANS.buyer.map(plan => (
              <PlanCard key={plan.name} plan={plan} audience="buyer" />
            ))}
          </div>
        </div>
      </section>

      <section className="mk-section">
        <div className="mk-container mk-editorial-grid">
          <div>
            <span className="mk-eyebrow">For importers</span>
            <h2>CBAM terms are agreed in the pilot.</h2>
          </div>
          <div className="mk-editorial-copy">
            <p>
              Preparing UK and EU CBAM returns is priced separately from the supplier and buyer plans, and
              agreed directly with each importer during the pilot. Tell us what you import and where you file.
            </p>
            <a className="mk-text-link" href={pilotRequestHref('importer')}>
              Request importer pilot access <span aria-hidden="true">→</span>
            </a>
          </div>
        </div>
      </section>

      <section className="mk-section mk-section-sage">
        <div className="mk-container mk-editorial-grid">
          <div>
            <h2>What is an active record?</h2>
          </div>
          <div className="mk-editorial-copy">
            <p>
              An active record is a current stored figure. An electricity bill gives one, the electricity
              used; a gas bill can give more, such as kilowatt hours and cubic metres, so one document may use
              more than one record slot. When a correction supersedes a figure, the previous version is no
              longer active.
            </p>
            <p>
              Upload limits count documents submitted in a calendar month. Where a plan limit applies, Arbor
              blocks a new upload or record write that would exceed it; the existing records remain available.
            </p>
          </div>
        </div>
      </section>

      <section className="mk-close">
        <div className="mk-container mk-close-inner">
          <div>
            <h2>Tell us where you want to start.</h2>
            <p>Say whether you answer data requests or send them, and we will agree pilot terms with you.</p>
          </div>
          <a className="mk-button mk-button-light" href={pilotRequestHref()}>
            Request pilot access
          </a>
        </div>
      </section>
    </>
  )
}
