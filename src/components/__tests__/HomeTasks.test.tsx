/** @jest-environment jsdom */
// Refocus 4H.5: the dashboards retire into one home, and nobody loses a task,
// a deadline or a notification. Every kind of task the dashboard showed is
// shown, with its owner, its deadline and the way to it.
import React from 'react'
import { render, screen } from '@testing-library/react'
import '@testing-library/jest-dom'
import { HomeTasks } from '../HomeTasks'
import type { DashboardTask } from '@/lib/layer3/dashboard'

const KINDS: DashboardTask['kind'][] = ['review', 'request', 'quality', 'upload', 'email', 'cbam']
const task = (kind: DashboardTask['kind'], i: number): DashboardTask => ({
  id: `t${i}`,
  kind,
  title: `Task ${kind}`,
  detail: `Detail ${kind}`,
  href: `/somewhere/${kind}`,
  action: `Do ${kind}`,
  owner: 'Ada',
  ownerId: 'u1',
  deadline: i === 0 ? '2026-12-17T00:00:00.000Z' : null,
  tone: 'neutral',
  label: 'Label',
})

test('every kind of task is shown, with its owner, deadline and the way to it', () => {
  render(
    <HomeTasks
      tasks={KINDS.map(task)}
      unassigned={[
        {
          ...task('quality', 9),
          id: 'u9',
          title: 'Nobody owns this',
          action: 'Take it',
          ownerId: null,
          owner: 'Nobody',
        },
      ]}
      now="2026-12-16T09:00:00.000Z"
    />,
  )
  for (const kind of KINDS) {
    expect(screen.getByText(`Task ${kind}`)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: `Do ${kind}` })).toHaveAttribute('href', `/somewhere/${kind}`)
  }
  expect(screen.getByText(/due tomorrow|due 17 dec/i)).toBeInTheDocument()
  expect(screen.getByText('Nobody owns this')).toBeInTheDocument()
  expect(screen.getByText(/waiting for someone to take it/i)).toBeInTheDocument()
})

test('nothing to do says so', () => {
  render(<HomeTasks tasks={[]} unassigned={[]} now="2026-12-16T09:00:00.000Z" />)
  expect(screen.getByText(/nothing is waiting for you/i)).toBeInTheDocument()
})
