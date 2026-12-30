const SKIP =
  /(^|\/)(node_modules|dist|build|\.next|\.git|coverage|migrations|__tests__|tests?|e2e|\.github|\.claude|\.vscode)\/|\.(test|spec)\.|\.d\.ts$|\.min\.|(^|\/)\.env|(^|\/)env\.example$|(^|\/)(CLAUDE|AGENTS)\.md$/i
const VISUAL = /\.(tsx|jsx|vue|svelte|astro|css|scss|sass|less|html|png|jpe?g|webp|avif|gif|svg|mdx?|woff2?)$/i
const READABLE = /\.(tsx?|jsx?|mjs|vue|svelte|astro|html|mdx?|php|py|rb)$/i

/** Files that can change how the site looks. */
export const visualFiles = (files) =>
  files.filter(
    (f) => !SKIP.test(f) && !/(^|\/)README/i.test(f) && (VISUAL.test(f) || /(^|\/)(content|data)\/|tailwind\.config/i.test(f)),
  )

/** Files worth reading to find user-facing features. */
export const readableFiles = (files) => files.filter((f) => !SKIP.test(f) && READABLE.test(f))

/** Most telling files first, so a very large project is still read sensibly. */
export function byImportance(files) {
  const rank = (f) =>
    /^README/i.test(f) ? 0 : /(^|\/)(page|index|\+page)\.\w+$|(^|\/)(pages|routes|views)\//i.test(f) ? 1 : /components|features|sections/i.test(f) ? 2 : 3
  return [...files].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b))
}
