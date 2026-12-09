import { readFileSync } from 'node:fs'
import { join } from 'node:path'

// Branch pushes built a preview in both Vercel projects, and on 8 December the
// Hobby plan's daily deployment limit stopped production deploys for a day.
// CI checks every pull request, so the refocus branches build no preview
// (owner's instruction, 9 December). main still deploys.
const REPO = join(__dirname, '..', '..', '..')
const git = (file: string) => JSON.parse(readFileSync(join(REPO, file), 'utf8')).git ?? {}

it.each(['vercel.json', 'nucleos/vercel.json'])('%s builds no preview for refocus/* branches', file => {
  expect(git(file).deploymentEnabled?.['refocus/*']).toBe(false)
})

it.each(['vercel.json', 'nucleos/vercel.json'])('%s still deploys main', file => {
  expect(git(file).deploymentEnabled?.main).not.toBe(false)
})
