import { dirname } from "node:path"
import { fileURLToPath } from "node:url"
import { createRequire } from "node:module"
import { FlatCompat } from "@eslint/eslintrc"

const require = createRequire(import.meta.url)

// Bun installs packages in isolation, so Next's plugins resolve from
// eslint-config-next's own folder, not from the project root.
const compat = new FlatCompat({
  baseDirectory: dirname(fileURLToPath(import.meta.url)),
  resolvePluginsRelativeTo: dirname(require.resolve("eslint-config-next/package.json")),
})

const config = [
  {
    ignores: [
      ".next/**",
      "node_modules/**",
      "public/**",
      "generated/**",
      "graphify-out/**",
      "test/artifacts/**",
      "lib/opentui-codegen/generated/**",
      "packages/**",
      "next-env.d.ts",
    ],
  },
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    rules: {
      // Docs pages are prose; React renders ' and " in text as they are.
      "react/no-unescaped-entities": "off",
      "@typescript-eslint/no-unused-vars": [
        "error",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_",
          destructuredArrayIgnorePattern: "^_",
          ignoreRestSiblings: true,
        },
      ],
    },
  },
  {
    // Tests build partial fixtures and poke at internals.
    files: ["test/**"],
    rules: { "@typescript-eslint/no-explicit-any": "off" },
  },
]

export default config
