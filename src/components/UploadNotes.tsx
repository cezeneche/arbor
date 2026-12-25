// The notes under the upload box on Uploads, one point per line (owner,
// 25 December 2026). What is accepted comes from src/lib/formats.ts.
import { colours, spacing, textStyles } from '@/lib/design-system'

export function UploadNotes({ formats, uploadEmail }: { formats: string; uploadEmail: string | null }) {
  return (
    // Each point marked with an asterisk, as the owner asked.
    <ul
      style={{
        ...textStyles.caption,
        margin: `0 0 ${spacing[4]}`,
        paddingLeft: spacing[3],
        listStyleType: '"*  "',
      }}
    >
      <li>Accepted: {formats}.</li>
      <li>Up to 50 MB each.</li>
      <li>A spreadsheet or export is saved as Declared: it is your own record.</li>
      <li>Only your organisation, and those you give access to, can see your files.</li>
      {uploadEmail && (
        <li>
          Or email them as attachments to <code style={{ color: colours.textSecondary }}>{uploadEmail}</code>.
        </li>
      )}
    </ul>
  )
}
