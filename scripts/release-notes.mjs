#!/usr/bin/env node
// Prints the notes for a release: the summary from CHANGELOG.md, then one line
// per change merged since the last release.
//   node scripts/release-notes.mjs v0.2.0
// No dependencies, and no shell: git is called with an argument list.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const REPO = 'https://github.com/canadian-ai/shadcn-opentui'
// Shown in full up to this many; past it the list folds away so the notes stay short.
const OPEN_LIST_LIMIT = 12

const tag = process.argv[2] ?? ''
if (!/^v\d+\.\d+\.\d+$/.test(tag)) {
  console.error('Usage: node scripts/release-notes.mjs v<MAJOR.MINOR.PATCH>')
  process.exit(1)
}
const version = tag.slice(1)

function git(...args) {
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim()
}

/** The text under "## <version>" in CHANGELOG.md, up to the next "## ". */
function changelogSection(changelog, wanted) {
  const lines = changelog.split('\n')
  const start = lines.findIndex((line) => new RegExp(`^## \\[?v?${wanted.replace(/\./g, '\\.')}\\]?(\\s|$)`).test(line))
  if (start === -1) return null
  const rest = lines.slice(start + 1)
  const end = rest.findIndex((line) => line.startsWith('## '))
  return (end === -1 ? rest : rest.slice(0, end)).join('\n').trim()
}

const summary = changelogSection(readFileSync(join(ROOT, 'CHANGELOG.md'), 'utf8'), version)
if (!summary) {
  console.error(`CHANGELOG.md has no "## ${version}" section with a summary. Add one, a few lines long.`)
  process.exit(1)
}

let previous = ''
try {
  previous = git('describe', '--tags', '--abbrev=0', 'HEAD')
} catch {
  // First release: no earlier tag.
}

// One line per merge to main. Squash merges already carry "(#123)" in the
// title. The registry bot's commits aren't changes anyone made.
const changes = git('log', '--first-parent', '--pretty=format:%h%x09%s', previous ? `${previous}..HEAD` : 'HEAD')
  .split('\n')
  .filter(Boolean)
  .map((line) => {
    const [hash, ...title] = line.split('\t')
    return { hash, title: title.join('\t') }
  })
  .filter((change) => !/^chore: (update registry build|bump version)/.test(change.title))
  .map((change) => `- ${change.title.replace(/\(#(\d+)\)/g, `([#$1](${REPO}/pull/$1))`)} \`${change.hash}\``)

const out = [summary, '']
if (changes.length) {
  const heading = `${changes.length} change${changes.length === 1 ? '' : 's'}${previous ? ` since ${previous}` : ''}`
  if (changes.length > OPEN_LIST_LIMIT) {
    out.push('<details>', `<summary>${heading}</summary>`, '', ...changes, '', '</details>', '')
  } else {
    out.push(`### ${heading}`, '', ...changes, '')
  }
}
if (previous) out.push(`Full diff: ${REPO}/compare/${previous}...${tag}`, '')
out.push(
  `Files are listed with their SHA-256 in \`SHA256SUMS.txt\` and carry a build provenance attestation: \`gh attestation verify registry-${tag}.tar.gz --repo canadian-ai/shadcn-opentui\`.`,
)

process.stdout.write(`${out.join('\n')}\n`)
