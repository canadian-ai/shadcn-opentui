// Where the registry is published. Shared by the registry build and the
// registry health check.

// Namespace the shadcn CLI uses for this registry: `shadcn add @shadcn-opentui/terminal`.
export const REGISTRY_NAMESPACE = '@shadcn-opentui'

// Public URL of a registry item. `{name}` is the item name, and `registry` is
// the registry index: https://opentui.canadian-ai.app/r/registry.json
export const REGISTRY_URL = 'https://opentui.canadian-ai.app/r/{name}.json'
