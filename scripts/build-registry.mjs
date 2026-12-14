// Build script for OpenTUI shadcn registry
// Generates registry JSON files for component distribution

import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import { REGISTRY_NAMESPACE, REGISTRY_URL } from './registry-config.mjs'

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)
const ROOT_DIR = join(__dirname, '..')

// Registry configuration
// The registry `name` is the namespace without its leading `@`: shadcn's
// Registry Health setup check compares the two.
const REGISTRY_CONFIG = {
  name: REGISTRY_NAMESPACE.replace(/^@/, ''),
  description: 'Terminal components for shadcn/ui powered by OpenTUI',
  homepage: 'https://opentui.canadian-ai.app',
  repository: 'https://github.com/canadian-ai/shadcn-opentui',
}

const REGISTRY_SCHEMA = 'https://ui.shadcn.com/schema/registry.json'
const REGISTRY_ITEM_SCHEMA = 'https://ui.shadcn.com/schema/registry-item.json'

// The colours every component is written against (text-terminal-primary,
// bg-terminal-bg, ...). They ship with the `terminal` item, which every other
// item depends on, so a fresh project gets them: without the theme entries
// Tailwind doesn't generate those classes at all.
const TERMINAL_CSS_VARS = {
  theme: {
    'color-terminal-bg': 'var(--terminal-bg)',
    'color-terminal-text': 'var(--terminal-text)',
    'color-terminal-primary': 'var(--terminal-primary)',
    'color-terminal-muted': 'var(--terminal-muted)',
    'color-terminal-success': 'var(--terminal-success)',
    'color-terminal-error': 'var(--terminal-error)',
    'color-terminal-warning': 'var(--terminal-warning)',
    'color-terminal-info': 'var(--terminal-info)',
    'color-terminal-border': 'var(--terminal-border)',
    'color-terminal-cursor': 'var(--terminal-cursor)',
    'color-terminal-highlight-bg': 'var(--terminal-highlight-bg)',
    'color-terminal-shadow': 'var(--terminal-shadow)',
  },
  light: {
    'terminal-bg': '#ffffff',
    'terminal-text': '#1f2328',
    'terminal-primary': '#0969da',
    'terminal-muted': '#656d76',
    'terminal-success': '#1a7f37',
    'terminal-error': '#cf222e',
    'terminal-warning': '#9a6700',
    'terminal-info': '#0969da',
    'terminal-border': '#d0d7de',
    'terminal-cursor': '#1f2328',
    'terminal-highlight-bg': '#0969da22',
    'terminal-shadow': '#1f232812',
  },
  dark: {
    'terminal-bg': 'oklch(0 0 0)',
    'terminal-text': 'oklch(0.75 0.18 160)',
    'terminal-primary': 'oklch(0.75 0.18 160)',
    'terminal-muted': 'oklch(0.75 0.18 160 / 0.6)',
    'terminal-success': 'oklch(0.72 0.22 160)',
    'terminal-error': 'oklch(0.577 0.245 27.325)',
    'terminal-warning': 'oklch(0.7 0.2 80)',
    'terminal-info': 'oklch(0.7 0.2 200)',
    'terminal-border': 'oklch(0.75 0.18 160 / 0.2)',
    'terminal-cursor': 'oklch(0.75 0.18 160)',
    'terminal-highlight-bg': 'oklch(0.75 0.18 160 / 0.2)',
    'terminal-shadow': 'oklch(0.75 0.18 160 / 0.1)',
  },
}

// Components to include in the registry
const COMPONENTS = [
  {
    name: 'terminal',
    type: 'registry:ui',
    title: 'Terminal',
    description: 'A fully featured terminal emulator component with command history, autocomplete, and theming.',
    dependencies: ['@ui-sdk/core@0.1.0-beta.24', '@ui-sdk/react@0.1.0-beta.24', 'lucide-react', 'tailwind-merge', 'clsx', 'tailwindcss-animate', 'tailwindcss'],
    registryDependencies: ['utils', 'terminal-types', 'terminal-themes', 'terminal-renderers', 'terminal-theme-selector'],
    cssVars: TERMINAL_CSS_VARS,
    tailwind: {
      config: {
        theme: {
          extend: {
            keyframes: {
              'terminal-blink': {
                '0%, 50%': { opacity: '1' },
                '51%, 100%': { opacity: '0' },
              },
            },
            animation: {
              'terminal-blink': 'terminal-blink 1s infinite',
            },
          },
        },
      },
    },
    css: {
      ".terminal-scrollbar::-webkit-scrollbar": {
        "width": "6px"
      },
      ".terminal-scrollbar::-webkit-scrollbar-track": {
        "background": "transparent"
      },
      ".terminal-scrollbar::-webkit-scrollbar-thumb": {
        "background": "rgba(74, 222, 128, 0.3)",
        "border-radius": "3px"
      },
      ".terminal-scrollbar::-webkit-scrollbar-thumb:hover": {
        "background": "rgba(74, 222, 128, 0.5)"
      },
      ".terminal-scrollbar": {
        "scrollbar-width": "thin",
        "scrollbar-color": "rgba(74, 222, 128, 0.3) transparent"
      },
      ".terminal-cursor": {
        "background-color": "var(--terminal-cursor)",
        "color": "var(--terminal-bg)",
        "animation": "terminal-cursor-blink 1s step-end infinite"
      },
      ".terminal-cursor[data-idle]": {
        "background-color": "transparent",
        "color": "inherit",
        "outline": "1px solid var(--terminal-cursor)",
        "outline-offset": "-1px",
        "animation": "none"
      },
      "@keyframes terminal-cursor-blink": {
        "50%": {
          "background-color": "transparent",
          "color": "inherit"
        }
      },
      "@media (prefers-reduced-motion: reduce)": {
        ".terminal-cursor": {
          "animation": "none"
        }
      }
    },
    files: ['components/ui/terminal.tsx'],
  },
  {
    name: 'terminal-controls',
    type: 'registry:ui',
    title: 'Terminal Controls',
    description: 'Window control buttons (close, minimize, maximize) for the terminal.',
    dependencies: ['class-variance-authority', 'tailwind-merge', 'clsx'],
    files: ['components/ui/terminal-controls.tsx'],
    // `button` is the shadcn/ui button.
    registryDependencies: ['utils', 'button', 'terminal', 'terminal-slider'],
  },
  {
    name: 'terminal-slider',
    type: 'registry:ui',
    title: 'Terminal Slider',
    description: 'An ASCII slider for terminal interfaces, built on the UI SDK Slider so agents can read and set it.',
    dependencies: ['@ui-sdk/core@0.1.0-beta.24', '@ui-sdk/react@0.1.0-beta.24', 'tailwind-merge', 'clsx'],
    files: ['components/ui/terminal-slider.tsx'],
    registryDependencies: ['utils', 'terminal'],
  },
  {
    name: 'terminal-agent',
    type: 'registry:ui',
    title: 'Agent Terminal',
    description:
      'A Terminal that agents can use through the UI SDK agent bridge: run and clear actions, readable output, and approval for risky commands.',
    dependencies: ['@ui-sdk/core@0.1.0-beta.24', '@ui-sdk/react@0.1.0-beta.24'],
    files: ['components/ui/terminal-agent.tsx'],
    registryDependencies: ['terminal'],
  },
  {
    name: 'terminal-frame',
    type: 'registry:ui',
    title: 'Terminal Frame',
    description:
      'Draws a frame captured from a real OpenTUI renderer as plain, accessible DOM text. Renders on the server with no terminal emulator in the browser.',
    dependencies: ['tailwind-merge', 'clsx'],
    registryDependencies: ['utils', 'opentui-captured-frame'],
    files: ['components/ui/terminal-frame.tsx'],
  },
  {
    name: 'opentui-captured-frame',
    type: 'registry:lib',
    title: 'OpenTUI Captured Frame',
    description:
      'Serializes captureSpans() frames from @opentui/core into JSON and converts them to styled rows: colours, palette indexes, attributes, wide characters.',
    dependencies: [],
    registryDependencies: [],
    files: ['lib/opentui/captured-frame.ts'],
  },
  {
    name: 'terminal-session',
    type: 'registry:ui',
    title: 'Terminal Session Blocks',
    description:
      'The blocks of an agent session: the person\'s message, streamed text, an edit block, a data table, an email draft, a task runner and a staggered session container.',
    dependencies: ['tailwind-merge', 'clsx'],
    registryDependencies: ['utils', 'terminal'],
    css: {
      '.terminal-stream-word': {
        'animation-name': 'terminal-stream-word-in',
        'animation-timing-function': 'ease-out',
        'animation-fill-mode': 'both',
      },
      '@keyframes terminal-stream-word-in': {
        from: { opacity: '0.35' },
      },
      '@media (prefers-reduced-motion: reduce)': {
        '.terminal-stream-word': { animation: 'none' },
      },
    },
    files: [
      'components/ui/terminal-message.tsx',
      'components/ui/terminal-stream-text.tsx',
      'components/ui/terminal-edit-block.tsx',
      'components/ui/terminal-js-table.tsx',
      'components/ui/terminal-email-draft.tsx',
      'components/ui/terminal-parallel-tasks.tsx',
      'components/ui/terminal-session-content.tsx',
    ],
  },
  {
    name: 'terminal-generative-ui',
    type: 'registry:ui',
    title: 'Terminal Generative UI',
    description:
      'Lets an agent build the session interface: it streams JSON Patch lines, each naming a component from a catalog you control, and the interface draws as the lines arrive. Status, edits, tables, tasks, approvals and inputs, with actions reported back.',
    dependencies: ['tailwind-merge', 'clsx'],
    registryDependencies: ['utils', 'terminal-session', 'thinking-indicator', 'generative-ui'],
    files: ['components/ui/terminal-generative-ui.tsx'],
  },
  {
    name: 'thinking-indicator',
    type: 'registry:ui',
    title: 'Thinking Indicator',
    description: 'Animated thinking state while the agent works — dot matrix, ASCII spinner, cursor, blob.',
    dependencies: ['lucide-react', 'tailwind-merge', 'clsx'],
    registryDependencies: ['utils', 'terminal'],
    tailwind: {
      config: {
        theme: {
          extend: {
            keyframes: {
              'terminal-think-spin': {
                '0%': { opacity: '0.3' },
                '50%': { opacity: '1' },
                '100%': { opacity: '0.3' },
              },
              'terminal-think-blob': {
                '0%': { borderRadius: '60% 40% 30% 70% / 60% 30% 70% 40%', opacity: '0.4', transform: 'scale(0.85)' },
                '50%': { borderRadius: '30% 60% 70% 40% / 50% 60% 30% 60%', opacity: '0.9', transform: 'scale(1.05)' },
                '100%': { borderRadius: '60% 40% 30% 70% / 60% 30% 70% 40%', opacity: '0.4', transform: 'scale(0.85)' },
              },
            },
            animation: {
              'terminal-think-spin': 'terminal-think-spin 1.6s ease-in-out infinite',
              'terminal-think-blob': 'terminal-think-blob 2.8s ease-in-out infinite',
            },
          },
        },
      },
    },
    css: {},
    files: ['components/ui/terminal-thinking-indicator.tsx'],
  },
]

// Shared modules that components and plugins import. Each is its own item so
// that two items needing the same module install one copy of it.
const SHARED = [
  {
    name: 'generative-ui',
    type: 'registry:lib',
    title: 'Generative UI Engine',
    description:
      'The spec, the JSONL patch stream, the catalog check and the model prompt for generated terminal interfaces. No dependencies; runs in the browser, on a server and under Bun.',
    dependencies: [],
    registryDependencies: [],
    files: ['lib/opentui/generative-ui.ts'],
  },
  {
    name: 'opentui-generative-ui',
    type: 'registry:lib',
    title: 'Generative UI for OpenTUI',
    description:
      'Draws the same generated spec in a real terminal with OpenTUI: every catalog component as native elements, with keyboard answers. For Bun or Node 26.4+.',
    dependencies: ['@opentui/core@^0.9.17', '@opentui/react@^0.9.17'],
    registryDependencies: ['generative-ui'],
    files: ['lib/opentui/generative-ui-opentui.ts'],
  },
  {
    name: 'generative-ui-openapi',
    type: 'registry:lib',
    title: 'Generative UI OpenAPI',
    description:
      'Builds an OpenAPI 3.1 document for your agent endpoint from a catalog: the request, the JSONL patch stream and one schema per component. No dependencies.',
    dependencies: [],
    registryDependencies: ['generative-ui'],
    files: ['lib/opentui/generative-ui-openapi.ts'],
  },
  {
    name: 'terminal-types',
    type: 'registry:lib',
    title: 'Terminal Types',
    description: 'Type definitions shared by the terminal components.',
    dependencies: [],
    registryDependencies: [],
    files: ['lib/types.ts'],
  },
  {
    name: 'terminal-themes',
    type: 'registry:lib',
    title: 'Terminal Themes',
    description: 'Terminal colour themes, the theme provider and theme utilities.',
    dependencies: [],
    registryDependencies: [],
    files: ['lib/opentui/themes.tsx', 'lib/opentui/theme-utils.ts'],
  },
  {
    name: 'terminal-renderers',
    type: 'registry:lib',
    title: 'Terminal Renderers',
    description: 'Renderers that turn command output into terminal lines.',
    dependencies: [],
    registryDependencies: [],
    files: ['lib/opentui/renderers.ts'],
  },
  {
    name: 'terminal-theme-selector',
    type: 'registry:ui',
    title: 'Terminal Theme Selector',
    description: 'Searchable picker for terminal themes.',
    dependencies: ['lucide-react', 'tailwind-merge', 'clsx'],
    registryDependencies: ['utils', 'terminal-themes'],
    files: ['components/ui/terminal-theme-selector.tsx'],
  },
  {
    name: 'opentui-types',
    type: 'registry:lib',
    title: 'OpenTUI Types',
    description: 'Runtime type definitions for OpenTUI: terminal lines, runtime context and commands.',
    dependencies: [],
    registryDependencies: [],
    files: ['lib/opentui/types.ts'],
  },
  {
    name: 'opentui-plugin-types',
    type: 'registry:lib',
    title: 'OpenTUI Plugin Types',
    description: 'Type definitions for OpenTUI plugins.',
    dependencies: [],
    registryDependencies: ['opentui-types'],
    files: ['lib/opentui/plugins/types.ts'],
  },
]

// Plugin components to include in the registry
const PLUGINS = [
  {
    name: 'cli-plugin-types',
    type: 'registry:lib',
    title: 'CLI Plugin Types',
    description: 'Type definitions for the CLI plugin framework supporting Ink v6.6.0+ and Pastel v4.0.0+.',
    dependencies: [],
    registryDependencies: ['opentui-types'],
    files: ['lib/opentui/plugins/cli/types.ts'],
  },
  {
    name: 'cli-terminal-bridge',
    type: 'registry:lib',
    title: 'CLI Terminal Bridge',
    description: 'Bridge between CLI apps and OpenTUI terminal I/O.',
    dependencies: [],
    registryDependencies: ['opentui-types', 'cli-plugin-types'],
    files: ['lib/opentui/plugins/cli/cli-terminal-bridge.ts'],
  },
  {
    name: 'cli-version-negotiator',
    type: 'registry:lib',
    title: 'CLI Version Negotiator',
    description: 'Semver-based version compatibility and feature negotiation for CLI plugins.',
    dependencies: [],
    registryDependencies: ['cli-plugin-types'],
    files: ['lib/opentui/plugins/cli/adapters/version-negotiator.ts'],
  },
  {
    name: 'cli-base-adapter',
    type: 'registry:lib',
    title: 'CLI Base Adapter',
    description: 'Abstract base class for CLI library adapters.',
    dependencies: [],
    registryDependencies: ['cli-plugin-types', 'cli-version-negotiator'],
    files: ['lib/opentui/plugins/cli/adapters/base-adapter.ts'],
  },
  {
    name: 'cli-ink-adapter',
    type: 'registry:lib',
    title: 'Ink v6 Adapter',
    description: 'Adapter for Ink v6.6.0+ CLI components. Bridges Ink apps to OpenTUI terminal.',
    dependencies: ['ink@^6.6.0'],
    registryDependencies: ['cli-plugin-types', 'cli-base-adapter', 'cli-version-negotiator'],
    files: ['lib/opentui/plugins/cli/adapters/ink-adapter.ts'],
  },
  {
    name: 'cli-pastel-adapter',
    type: 'registry:lib',
    title: 'Pastel v4 Adapter',
    description: 'Adapter for Pastel v4.0.0+ CLI components (future implementation).',
    dependencies: [],
    registryDependencies: ['cli-plugin-types', 'cli-base-adapter', 'cli-version-negotiator'],
    files: ['lib/opentui/plugins/cli/adapters/pastel-adapter.ts'],
  },
  {
    name: 'cli-adapters',
    type: 'registry:lib',
    title: 'CLI Adapters',
    description: 'All CLI library adapters (Ink, Pastel) with version negotiation.',
    dependencies: ['ink@^6.6.0'],
    registryDependencies: ['cli-base-adapter', 'cli-ink-adapter', 'cli-pastel-adapter', 'cli-version-negotiator'],
    files: ['lib/opentui/plugins/cli/adapters/index.ts'],
  },
  {
    name: 'cli-app-registry',
    type: 'registry:lib',
    title: 'CLI App Registry',
    description: 'Registry for managing CLI application registration and lookup.',
    dependencies: [],
    registryDependencies: ['cli-plugin-types'],
    files: ['lib/opentui/plugins/cli/cli-app-registry.ts'],
  },
  {
    name: 'cli-plugin-host',
    type: 'registry:lib',
    title: 'CLI Plugin Host',
    description: 'Host for managing CLI app execution, lifecycle, and adapters.',
    dependencies: ['ink@^6.6.0'],
    registryDependencies: ['opentui-types', 'cli-plugin-types', 'cli-app-registry', 'cli-terminal-bridge', 'cli-ink-adapter'],
    files: ['lib/opentui/plugins/cli/cli-plugin-host.ts'],
  },
  {
    name: 'cli-app-builder',
    type: 'registry:lib',
    title: 'CLI App Builder',
    description: 'Fluent API for creating CLI applications with type-safe configuration.',
    dependencies: [],
    registryDependencies: ['cli-plugin-types'],
    files: ['lib/opentui/plugins/cli/create-cli-app.tsx'],
  },
  {
    name: 'cli-plugin',
    type: 'registry:lib',
    title: 'CLI Plugin Framework',
    description: 'Complete CLI plugin framework for OpenTUI. Supports Ink v6.6.0+ and Pastel v4.0.0+ with version negotiation, app registry, and fluent builder API.',
    dependencies: ['ink@^6.6.0'],
    registryDependencies: [
      'opentui-types',
      'opentui-plugin-types',
      'cli-plugin-types',
      'cli-terminal-bridge',
      'cli-adapters',
      'cli-app-registry',
      'cli-plugin-host',
      'cli-app-builder',
    ],
    files: ['lib/opentui/plugins/cli/index.tsx'],
  },
]

// Read file content and encode for registry
function readComponentFile(filePath) {
  const fullPath = join(ROOT_DIR, filePath)
  if (!existsSync(fullPath)) {
    console.warn(`Warning: File not found: ${filePath}`)
    return null
  }
  return readFileSync(fullPath, 'utf-8')
}

const LOCAL_ITEM_NAMES = new Set([...COMPONENTS, ...SHARED, ...PLUGINS].map((item) => item.name))

// The shadcn CLI resolves a bare registry dependency (`terminal`) against
// shadcn/ui itself, so a dependency on an item from this registry is written
// as that item's URL. A URL resolves however the item is installed: by URL, or
// by namespace (`@shadcn-opentui/terminal`), with or without the namespace in
// the user's components.json. Anything else is left alone: a shadcn/ui item
// such as `button`, a namespaced item, or a URL.
function resolveRegistryDependency(dependency) {
  return LOCAL_ITEM_NAMES.has(dependency)
    ? REGISTRY_URL.replace('{name}', dependency)
    : dependency
}

// A file under lib/ is a `registry:lib` file and keeps its path as its target,
// so relative imports between lib files (`../../types`) still resolve once
// installed. Component files are `registry:ui` and go to the user's `ui`
// alias, next to the shadcn/ui components they import (`./button`).
function toRegistryFile(filePath) {
  const content = readComponentFile(filePath)
  if (!content) throw new Error(`Registry file not found: ${filePath}`)
  if (filePath.startsWith('lib/')) {
    return { path: filePath, content, type: 'registry:lib', target: filePath }
  }
  if (filePath.startsWith('components/ui/')) {
    return { path: filePath, content, type: 'registry:ui' }
  }
  throw new Error(`No registry file type for ${filePath}`)
}

// Generate registry item for a component
function generateRegistryItem(component) {
  const files = component.files.map(toRegistryFile)

  return {
    $schema: REGISTRY_ITEM_SCHEMA,
    name: component.name,
    type: component.type,
    title: component.title,
    description: component.description,
    dependencies: component.dependencies,
    registryDependencies: (component.registryDependencies ?? []).map(resolveRegistryDependency),
    tailwind: component.tailwind,
    cssVars: component.cssVars,
    css: component.css,
    files,
  }
}

// The registry index lists items without file contents: the CLI downloads each
// item from its own `/r/<name>.json`, and the shadcn registry directory rejects
// an index whose files carry `content`.
function toIndexItem({ $schema, files, ...item }) {
  return {
    ...item,
    files: files.map(({ content, ...file }) => file),
  }
}

// Generate the full registry
function generateRegistry() {
  const allItems = [...COMPONENTS, ...SHARED, ...PLUGINS]
  
  const registry = {
    $schema: REGISTRY_SCHEMA,
    name: REGISTRY_CONFIG.name,
    description: REGISTRY_CONFIG.description,
    homepage: REGISTRY_CONFIG.homepage,
    repository: REGISTRY_CONFIG.repository,
    items: allItems.map(generateRegistryItem),
  }

  return registry
}

// Main build function
function build() {
  console.log('Building OpenTUI registry...')

  // Create output directory
  const outputDir = join(ROOT_DIR, 'public', 'registry')
  if (!existsSync(outputDir)) {
    mkdirSync(outputDir, { recursive: true })
  }

  // Generate main registry
  const registry = generateRegistry()

  // Write the registry index. `/r/registry.json` is the URL the shadcn CLI and
  // shadcn's Registry Health monitor read (the `{name}` placeholder of the
  // registry URL replaced with `registry`).
  const registryIndex = { ...registry, items: registry.items.map(toIndexItem) }
  const registryIndexPath = join(outputDir, 'registry.json')
  writeFileSync(registryIndexPath, JSON.stringify(registryIndex, null, 2))
  console.log(`Generated: ${registryIndexPath}`)

  // Legacy index with inline file contents, kept for existing consumers.
  const registryPath = join(outputDir, 'index.json')
  writeFileSync(registryPath, JSON.stringify(registry, null, 2))
  console.log(`Generated: ${registryPath}`)

  // Write individual component files
  for (const item of registry.items) {
    const componentPath = join(outputDir, `${item.name}.json`)
    writeFileSync(componentPath, JSON.stringify(item, null, 2))
    console.log(`Generated: ${componentPath}`)
  }

  // Generate registry manifest
  const manifest = {
    version: '1.0.0',
    components: COMPONENTS.map((c) => c.name),
    shared: SHARED.map((s) => s.name),
    plugins: PLUGINS.map((p) => p.name),
    generatedAt: new Date().toISOString(),
  }
  const manifestPath = join(outputDir, 'manifest.json')
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2))
  console.log(`Generated: ${manifestPath}`)

  console.log('\nRegistry build complete!')
  console.log(`Total components: ${registry.items.length}`)
}

// Run build
build()
