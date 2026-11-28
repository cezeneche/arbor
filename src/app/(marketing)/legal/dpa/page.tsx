import type { Metadata } from 'next'
import { SUB_PROCESSORS, DPA_LAST_UPDATED } from '@/lib/legal/subprocessors'
import { LegalContents } from '@/components/marketing/LegalContents'
import { LegalHeader } from '@/components/marketing/LegalHeader'

export const metadata: Metadata = {
  title: 'Data Processing Agreement | Arbor',
  description: 'The Arbor data processing terms and sub-processor information.',
}

// IMPORTANT: This document must be reviewed by a qualified solicitor before publication.

export default function DpaPage() {
  return (
    <div>
      <LegalHeader title="Data Processing Agreement">
        <p>Document date: 1 June 2026. Sub-processor appendix updated: {DPA_LAST_UPDATED}.</p>
        <p>
          This Data Processing Agreement (&quot;DPA&quot;) forms part of the Terms of Service between Arbor
          [contracting entity to confirm] (&quot;Processor&quot;) and the entity that has agreed to those
          terms (&quot;Customer&quot;, &quot;Controller&quot;). It applies where arbor processes personal data
          on behalf of the Customer in the course of providing the arbor platform service.
        </p>
        <p>
          To keep a review copy, use your browser&apos;s Print command and choose Save as PDF. The approved
          agreement will be provided after legal review.
        </p>
      </LegalHeader>

      <div id="dpa-sections" className="mk-legal-reading mk-legal-container">
        <LegalContents
          sections={[
            { id: 'dpa-scope', label: 'Scope' },
            { id: 'dpa-obligations', label: 'Processor obligations' },
            { id: 'dpa-processors', label: 'Sub-processors' },
            { id: 'dpa-deletion', label: 'Return and deletion' },
            { id: 'dpa-appendix', label: 'Appendix A' },
            { id: 'dpa-contact', label: 'Contact' },
          ]}
        />

        <h2>1. Definitions</h2>
        <p>
          Terms defined in UK GDPR (UK General Data Protection Regulation) and the Data Protection Act 2018
          have the same meaning here. &quot;Personal data&quot;, &quot;processing&quot;, &quot;data
          subject&quot;, &quot;data controller&quot;, and &quot;data processor&quot; are used as defined in
          those instruments.
        </p>
        <p>
          &quot;Services&quot; means the operational data repository platform provided by arbor under the
          Terms of Service, including document ingestion, data extraction, certification, storage, and access
          facilitation.
        </p>

        <h2 id="dpa-scope">2. Scope and subject matter</h2>
        <p>
          arbor processes personal data on behalf of the Customer solely to provide the Services. The nature
          and purpose of processing is the ingestion, AI-powered extraction, storage, certification, and
          controlled sharing of operational data records derived from documents submitted by the Customer.
        </p>
        <p>
          arbor does not process personal data for its own purposes beyond what is necessary to provide the
          Services, comply with legal obligations, and maintain the security of the platform.
        </p>

        <h2>3. Types of personal data and data subjects</h2>
        <h3>Personal data categories</h3>
        <ul>
          {[
            'Identity data: names, job titles, and contact details of individuals named in submitted documents',
            'Company data: business names, addresses, registration numbers in submitted documents',
            'Transaction data: invoice amounts, dates, counterparties in submitted documents',
            'Account data: names, email addresses, and credentials of platform users',
          ].map(item => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        <h3>Data subjects</h3>
        <ul>
          {[
            'Employees and authorised users of the Customer who access the platform',
            'Third parties whose personal data appears incidentally in submitted documents (e.g., named on invoices)',
          ].map(item => (
            <li key={item}>{item}</li>
          ))}
        </ul>

        <h2>4. Duration</h2>
        <p>
          This DPA applies for the duration of the Customer&apos;s use of the Services, commencing when the
          Customer first submits personal data to the platform and ending when all personal data has been
          deleted in accordance with Clause 11.
        </p>

        <h2 id="dpa-obligations">5. Processor obligations</h2>
        <p>arbor shall:</p>
        <ul>
          <li>
            Process personal data only on documented instructions from the Controller, including with regard
            to transfers, unless required to do so by applicable law.
          </li>
          <li>
            Ensure that persons authorised to process personal data have committed to confidentiality or are
            under an appropriate statutory obligation of confidentiality.
          </li>
          <li>
            Implement appropriate technical and organisational measures to ensure a level of security
            appropriate to the risk, as described in Clause 10.
          </li>
          <li>
            Not engage sub-processors without the prior written authorisation of the Controller, except as set
            out in Clause 6.
          </li>
          <li>
            Assist the Controller in responding to data subject requests, to the extent technically feasible,
            taking into account the nature of processing.
          </li>
          <li>
            Notify the Controller promptly, and in any event within 72 hours of becoming aware, of any
            personal data breach affecting the Controller&apos;s data.
          </li>
          <li>Delete or return all personal data on termination of the Services, as set out in Clause 11.</li>
          <li>
            Make available to the Controller all information necessary to demonstrate compliance with this
            DPA, and allow for and contribute to audits conducted by the Controller or a mandated auditor, on
            reasonable prior written notice.
          </li>
        </ul>

        <h2 id="dpa-processors">6. Sub-processors</h2>
        <p>
          The following is an illustrative provider inventory for review. The actual sub-processor list,
          locations, customer authorisation and related agreements must be verified before execution:
        </p>
        <div tabIndex={0} role="region" aria-label="Sub-processors" className="mk-legal-table">
          {SUB_PROCESSORS.map(({ name, activity, location }) => (
            <div key={name} className="mk-legal-row">
              <strong>{name}</strong>
              <span>{activity}</span>
              <span>{location}</span>
            </div>
          ))}
        </div>
        <p>
          arbor will notify the Customer of any intended changes to this list (additions or replacements) by
          email, with at least 14 days&apos; prior notice, giving the Customer opportunity to object. arbor
          will impose equivalent data protection obligations on all sub-processors.
        </p>

        <h2>7. International transfers</h2>
        <p>
          The parties must identify any international transfers and confirm the applicable UK transfer
          safeguards before executing this DPA. Provider locations and transfer terms in this draft have not
          been verified.
        </p>

        <h2>8. Data subject rights</h2>
        <p>
          Where arbor receives a data subject request relating to personal data it processes on behalf of the
          Customer, arbor will promptly forward the request to the Customer and will not respond to the data
          subject directly without the Customer&apos;s authorisation, except as required by law.
        </p>
        <p>
          arbor will, at the Customer&apos;s written request, assist with the fulfilment of data subject
          requests to the extent technically feasible, given the nature of the processing.
        </p>

        <h2>9. Personal data breach notification</h2>
        <p>
          arbor shall notify the Customer without undue delay, and where feasible within 72 hours, after
          becoming aware of a personal data breach affecting data processed under this DPA. Notification will
          include the nature of the breach, the categories and approximate number of data subjects and records
          concerned, the likely consequences, and measures taken or proposed to address the breach.
        </p>

        <h2>10. Technical and organisational measures</h2>
        <p>arbor implements the following technical and organisational measures to protect personal data:</p>
        <ul>
          {[
            'Transport and storage encryption controls, subject to deployment evidence',
            'Access controls limiting database access to authorised personnel only',
            'HMAC-chained audit log for all data record writes',
            'Password hashing using bcrypt with cost factor 12',
            'Role-based access control within the platform',
            'API key scoping to limit access to authorised data only',
            'Separate storage of AI extraction layer from the permanent record store',
            'Regular security review of third-party sub-processors',
          ].map(item => (
            <li key={item}>{item}</li>
          ))}
        </ul>

        <h2 id="dpa-deletion">11. Return and deletion of data</h2>
        <p>On termination of the Services, arbor shall, at the Customer&apos;s election:</p>
        <ul>
          <li>
            Return all personal data to the Customer in a structured, machine-readable format (CSV or JSON),
            or
          </li>
          <li>
            Securely delete personal data and provide written confirmation under the agreed retention and
            deletion schedule, including backup expiry.
          </li>
        </ul>
        <p>
          arbor may retain personal data beyond termination where required to do so by applicable law, for the
          period required by that law only.
        </p>

        <h2>12. Audit rights</h2>
        <p>
          arbor shall make available to the Customer all information reasonably necessary to demonstrate
          compliance with this DPA and shall allow for and contribute to audits and inspections conducted by
          the Customer or its nominated auditor, on reasonable prior written notice of no less than 30 days.
        </p>
        <p>
          arbor may object to an audit on reasonable grounds (including disruption to operations or conflict
          with confidentiality obligations to other customers) and in such case shall work with the Customer
          to agree an alternative approach that satisfies the Customer&apos;s compliance needs.
        </p>

        <h2 id="dpa-appendix">Appendix A — Sub-processors</h2>
        <p>
          arbor engages the following sub-processors to provide the Services. This sample list was last edited
          on {DPA_LAST_UPDATED}; it is not a verified current inventory. Notice terms for changes require
          legal and operational approval.
        </p>
        <ul>
          {SUB_PROCESSORS.map(s => (
            <li key={s.name}>
              <strong>{s.name}</strong> — {s.activity}. Location: {s.location}.
            </li>
          ))}
        </ul>

        <h2>13. Governing law</h2>
        <p>
          This DPA is governed by the laws of England and Wales and is subject to the exclusive jurisdiction
          of the courts of England and Wales.
        </p>

        <h2 id="dpa-contact">14. Contact</h2>
        <p>
          For all data protection queries, contact legal@arbor.io or write to: arbor (registered address to be
          confirmed).
        </p>
      </div>
    </div>
  )
}
