// Registry health check
//
// Runs the checks shadcn's Registry Health monitor runs against registries in
// the shadcn Registry Directory (https://ui.shadcn.com/docs/registry/health):
// the registry index, every registry item, and a `shadcn add --dry-run` of
// every item.
//
//   bun run registry:health
//     checks the built registry in public/registry, served on a local port
//
//   bun run registry:health --url "https://opentui.vercel.app/r/{name}.json"
//     checks a deployed registry
//
// Options:
//   --url <template>     registry URL with a {name} placeholder
//   --namespace <name>   registry namespace (default: @shadcn-opentui)
//   --skip-cli           skip the `shadcn add --dry-run` checks
//
// Registry dependencies between items are written as public URLs. The local
// server rewrites them to itself, so a local run checks the built files and
// not the items already deployed.

import { spawn } from 'node:child_process'
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { registryItemSchema, registrySchema } from 'shadcn/schema'
import { REGISTRY_NAMESPACE, REGISTRY_URL } from './registry-config.mjs'

const ROOT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..')
const REGISTRY_DIR = join(ROOT_DIR, 'public', 'registry')

// Values the shadcn monitor uses.
const USER_AGENT = 'shadcn-registry-health/1.0'
const FETCH_TIMEOUT_MS = 10_000
const DRY_RUN_TIMEOUT_MS = 60_000
const DRY_RUN_CONCURRENCY = 4
const DEFAULT_STYLE = 'radix-vega'

function parseArgs(argv) {
  const options = { url: null, namespace: REGISTRY_NAMESPACE, skipCli: false }
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === '--skip-cli') options.skipCli = true
    else if (arg === '--url') options.url = argv[++index]
    else if (arg.startsWith('--url=')) options.url = arg.slice('--url='.length)
    else if (arg === '--namespace') options.namespace = argv[++index]
    else if (arg.startsWith('--namespace=')) options.namespace = arg.slice('--namespace='.length)
    else throw new Error(`Unknown option: ${arg}`)
  }
  if (options.url && !options.url.includes('{name}')) {
    throw new Error('--url must include the {name} placeholder')
  }
  if (!options.namespace || !options.namespace.startsWith('@')) {
    throw new Error('--namespace must start with @')
  }
  return options
}

// Serves public/registry/<name>.json at /r/<name>.json, like the deployed site,
// with the public registry URL replaced by this server's.
function serveLocalRegistry() {
  const publicBase = REGISTRY_URL.slice(0, REGISTRY_URL.indexOf('{name}'))
  const server = createServer(async (request, response) => {
    const match = /^\/r\/([a-z0-9-]+\.json)$/.exec(new URL(request.url, 'http://localhost').pathname)
    try {
      if (!match) throw new Error('not found')
      const body = await readFile(resolve(REGISTRY_DIR, match[1]), 'utf8')
      const localBase = `http://127.0.0.1:${server.address().port}/r/`
      response.writeHead(200, { 'Content-Type': 'application/json' })
      response.end(body.replaceAll(publicBase, localBase))
    } catch {
      response.writeHead(404, { 'Content-Type': 'application/json' })
      response.end(JSON.stringify({ error: 'Component not found' }))
    }
  })
  return new Promise((resolveServer, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      resolveServer({
        url: `http://127.0.0.1:${server.address().port}/r/{name}.json`,
        close: () => new Promise((done) => server.close(done)),
      })
    })
  })
}

function isJsonMediaType(contentType) {
  const mediaType = contentType.split(';', 1)[0].trim().toLowerCase()
  return mediaType === 'application/json' || mediaType === 'text/json' || mediaType.endsWith('+json')
}

function normalizeRegistryName(value) {
  return value.toLowerCase().replaceAll(' ', '').replace(/^@/, '')
}

function describeIssues(error) {
  return error.issues
    .slice(0, 3)
    .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
    .join('; ')
}

async function fetchJson(url) {
  try {
    const response = await fetch(url, {
      headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    })
    const contentType = response.headers.get('content-type') ?? ''
    if (!response.ok) return { ok: false, contentType, failure: `HTTP ${response.status}` }
    try {
      return { ok: true, contentType, json: JSON.parse(await response.text()) }
    } catch {
      return { ok: false, contentType, failure: 'response is not valid JSON' }
    }
  } catch (error) {
    return { ok: false, contentType: '', failure: error.name === 'TimeoutError' ? 'timeout' : error.message }
  }
}

function getCliPath() {
  const require = createRequire(import.meta.url)
  const packagePath = require.resolve('shadcn/package.json')
  const { bin } = require(packagePath)
  return join(dirname(packagePath), typeof bin === 'string' ? bin : bin.shadcn)
}

// Same scaffold and command as shadcn's monitor: an empty project that knows
// only this registry, then `shadcn add <namespace>/<item> --dry-run --yes`.
async function runDryRun({ cliPath, namespace, item, registryUrl }) {
  const directory = await mkdtemp(join(tmpdir(), 'shadcn-registry-health-'))
  try {
    await mkdir(join(directory, 'app'), { recursive: true })
    await Promise.all([
      writeFile(
        join(directory, 'components.json'),
        JSON.stringify({
          $schema: 'https://ui.shadcn.com/schema.json',
          style: DEFAULT_STYLE,
          rsc: true,
          tsx: true,
          tailwind: { config: '', css: 'app/globals.css', baseColor: 'neutral', cssVariables: true, prefix: '' },
          iconLibrary: 'lucide',
          aliases: {
            components: '@/components',
            utils: '@/lib/utils',
            ui: '@/components/ui',
            lib: '@/lib',
            hooks: '@/hooks',
          },
          registries: { [namespace]: registryUrl },
        })
      ),
      writeFile(join(directory, 'app/globals.css'), ''),
      writeFile(join(directory, 'package.json'), JSON.stringify({ private: true })),
      writeFile(
        join(directory, 'tsconfig.json'),
        JSON.stringify({ compilerOptions: { baseUrl: '.', paths: { '@/*': ['./*'] }, jsx: 'preserve' } })
      ),
    ])

    return await new Promise((resolveRun) => {
      const child = spawn(
        process.execPath,
        [cliPath, 'add', `${namespace}/${item}`, '--dry-run', '--yes', '--cwd', directory],
        {
          cwd: directory,
          env: {
            PATH: process.env.PATH,
            TMPDIR: tmpdir(),
            XDG_CACHE_HOME: directory,
            XDG_CONFIG_HOME: directory,
            npm_config_userconfig: join(directory, '.npmrc'),
            NODE_ENV: 'production',
            CI: '1',
            NO_COLOR: '1',
          },
          stdio: ['ignore', 'pipe', 'pipe'],
        }
      )
      let output = ''
      let timedOut = false
      const capture = (chunk) => {
        output = `${output}${chunk}`.slice(-4000)
      }
      const timeout = setTimeout(() => {
        timedOut = true
        child.kill('SIGKILL')
      }, DRY_RUN_TIMEOUT_MS)
      child.stdout.on('data', capture)
      child.stderr.on('data', capture)
      child.on('error', (error) => {
        clearTimeout(timeout)
        resolveRun({ success: false, failure: error.message })
      })
      child.on('close', (code) => {
        clearTimeout(timeout)
        const message = output.replace(/\s+/g, ' ').trim()
        resolveRun(
          !timedOut && code === 0
            ? { success: true }
            : { success: false, failure: timedOut ? 'timeout' : `exit ${code}: ${message.slice(-400)}` }
        )
      })
    })
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
}

async function mapWithConcurrency(values, concurrency, task) {
  const results = new Array(values.length)
  let cursor = 0
  async function worker() {
    while (cursor < values.length) {
      const index = cursor
      cursor += 1
      results[index] = await task(values[index])
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, values.length) }, worker))
  return results
}

async function main() {
  const options = parseArgs(process.argv.slice(2))
  const local = options.url ? null : await serveLocalRegistry()
  const registryUrl = options.url ?? local.url
  const urlFor = (name) => registryUrl.replace('{name}', name).replace('{style}', DEFAULT_STYLE)
  const failures = []
  const check = (label, passed, detail = '') => {
    console.log(`${passed ? 'ok  ' : 'FAIL'}  ${label}${!passed && detail ? ` (${detail})` : ''}`)
    if (!passed) failures.push(label)
    return passed
  }

  try {
    console.log(`Registry health: ${options.namespace} at ${options.url ?? 'public/registry (local)'}\n`)

    // Registry index: what the monitor checks hourly, plus the directory
    // requirement that index files carry no `content`.
    console.log('Registry index')
    const index = await fetchJson(urlFor('registry'))
    let itemNames = []
    if (check(`index is online at ${urlFor('registry')}`, index.ok, index.failure)) {
      check('index is served as JSON', isJsonMediaType(index.contentType), index.contentType || 'no content type')
      const parsed = registrySchema.safeParse(index.json)
      if (check('index matches the registry schema', parsed.success, parsed.success ? '' : describeIssues(parsed.error))) {
        itemNames = parsed.data.items.map((item) => item.name)
        const duplicates = itemNames.filter((name, position) => itemNames.indexOf(name) !== position)
        check('item names are unique', duplicates.length === 0, [...new Set(duplicates)].join(', '))
        check(
          `registry name matches ${options.namespace}`,
          normalizeRegistryName(parsed.data.name) === normalizeRegistryName(options.namespace),
          `index name is "${parsed.data.name}"`
        )
        const withContent = parsed.data.items
          .filter((item) => item.files?.some((file) => 'content' in file))
          .map((item) => item.name)
        check('index files carry no content', withContent.length === 0, withContent.join(', '))
      }
    }
    if (options.url) check('registry URL uses HTTPS', registryUrl.startsWith('https://'))

    // Registry items: the monitor samples these daily; here every item is checked.
    console.log(`\nRegistry items (${itemNames.length})`)
    const itemResults = await mapWithConcurrency([...new Set(itemNames)], 8, async (item) => {
      const result = await fetchJson(urlFor(item))
      if (!result.ok) return { item, passed: false, detail: result.failure }
      const parsed = registryItemSchema.safeParse(result.json)
      if (!parsed.success) return { item, passed: false, detail: describeIssues(parsed.error) }
      if (parsed.data.name !== item) return { item, passed: false, detail: `item name is "${parsed.data.name}"` }
      return { item, passed: true }
    })
    for (const { item, passed, detail } of itemResults) check(`${item} is online and valid`, passed, detail)

    // CLI: the monitor dry-runs one item a week; here every item is checked.
    if (options.skipCli) {
      console.log('\nCLI checks skipped (--skip-cli)')
    } else {
      console.log(`\nshadcn add --dry-run (${itemNames.length})`)
      const cliPath = getCliPath()
      const dryRuns = await mapWithConcurrency([...new Set(itemNames)], DRY_RUN_CONCURRENCY, async (item) => ({
        item,
        ...(await runDryRun({ cliPath, namespace: options.namespace, item, registryUrl })),
      }))
      for (const { item, success, failure } of dryRuns) {
        check(`shadcn add ${options.namespace}/${item} --dry-run`, success, failure)
      }
    }
  } finally {
    await local?.close()
  }

  if (failures.length > 0) {
    console.error(`\n${failures.length} registry health check${failures.length === 1 ? '' : 's'} failed.`)
    process.exit(1)
  }
  console.log('\nAll registry health checks passed.')
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
