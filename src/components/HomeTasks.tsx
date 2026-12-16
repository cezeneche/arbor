// Tasks and deadlines on the one home (refocus 4H.5). Everything the
// dashboards asked of a person stays: each task with its owner, its deadline
// and the way to it, and what is waiting for someone to take it.
import Link from 'next/link'
import { colours, spacing, textStyles, typography } from '@/lib/design-system'
import { deadlineLabel, type DashboardTask } from '@/lib/layer3/dashboard'

function TaskRow({ task, now }: { task: DashboardTask; now: Date }) {
  const label = deadlineLabel(task.deadline, now)
  const urgent = label.startsWith('Overdue') || label === 'Due today'
  return (
    <li
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: spacing[3],
        padding: `${spacing[2]} ${spacing[3]}`,
        borderTop: `1px solid ${colours.border}`,
      }}
    >
      <div style={{ minWidth: 0 }}>
        <p style={{ ...textStyles.rowTitle, margin: 0 }}>{task.title}</p>
        <p style={{ ...textStyles.caption, margin: '2px 0 0' }}>
          {task.detail}
          {' · '}
          {task.ownerId ? task.owner : 'Waiting for someone to take it'}
          {task.deadline ? (
            <span style={{ color: urgent ? colours.red : colours.textSecondary }}>{` · ${label}`}</span>
          ) : null}
        </p>
      </div>
      <Link
        href={task.href}
        style={{
          flexShrink: 0,
          fontSize: typography.sizes.sm,
          fontWeight: typography.weights.medium,
          color: colours.navy,
          textDecoration: 'none',
        }}
      >
        {task.action}
      </Link>
    </li>
  )
}

export function HomeTasks({
  tasks,
  unassigned,
  now,
}: {
  /** Yours, by deadline. */
  tasks: DashboardTask[]
  /** Nobody has taken these yet. */
  unassigned: DashboardTask[]
  /** ISO: deadlines are said against it. */
  now: string
}) {
  const at = new Date(now)
  if (tasks.length === 0 && unassigned.length === 0) {
    return (
      <p style={{ ...textStyles.sectionSubtitle, margin: `0 0 ${spacing[4]}` }}>
        Nothing is waiting for you.
      </p>
    )
  }
  const list = (title: string, items: DashboardTask[]) =>
    items.length > 0 && (
      <section aria-label={title} style={{ marginBottom: spacing[4] }}>
        <h2 style={{ ...textStyles.sectionTitle, margin: `0 0 ${spacing[2]}` }}>{title}</h2>
        <ul
          style={{
            listStyle: 'none',
            margin: 0,
            padding: 0,
            border: `1px solid ${colours.border}`,
            borderTop: 'none',
            borderRadius: '8px',
          }}
        >
          {items.map(t => (
            <TaskRow key={t.id} task={t} now={at} />
          ))}
        </ul>
      </section>
    )
  return (
    <>
      {list('Your tasks', tasks)}
      {list('Waiting for someone to take', unassigned)}
    </>
  )
}
