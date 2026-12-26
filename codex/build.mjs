// Bundles the bar for Codex: node codex/build.mjs, after any change in hooks/. Needs esbuild (npm install --no-save esbuild).
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const { build } = await import(process.env.ESBUILD ? pathToFileURL(process.env.ESBUILD).href : 'esbuild')
for (const language of ['fr', 'en'])
  await build({
    stdin: { contents: `export * from './barre'\nexport { confirmer } from './gestes'\n`, resolveDir: join(here, '../hooks', language), loader: 'ts' },
    outfile: join(here, `bar-${language}.mjs`),
    bundle: true,
    format: 'esm',
    target: 'node20',
    charset: 'utf8',
    jsxFactory: 'h',
    minifySyntax: true,
    minifyWhitespace: true,
    banner: { js: '// Built by codex/build.mjs from hooks/: change it there.\nconst h=(type,props,...children)=>typeof type==="function"?type({...props,children}):{type,props:props??{},children};' },
  })

// The words that tell the model how to fill the bar have one source too.
const text = /const DESCRIPTION = (`[^`]+`)/.exec(readFileSync(join(here, '../hooks/fr/outil.ts'), 'utf8'))[1]
writeFileSync(join(here, 'tool.mjs'), `// Built by codex/build.mjs from hooks/fr/outil.ts: change it there.\nexport const description = ${text.replace("above the user's prompt box", "beside the user's conversation")}\n`)
