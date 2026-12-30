import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, extname, join } from 'node:path'
import { chromium } from 'playwright'
import sharp from 'sharp'

const VIEW = { width: 1440, height: 788 }

export const launch = () =>
  chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: process.env.CHROME_PATH ? ['--no-sandbox'] : [] })

/** Opens a page of the live site and returns a PNG. Throws rather than return a wrong picture. */
export async function capture(browser, site, shot) {
  const context = await browser.newContext({
    viewport: { width: shot.width ?? VIEW.width, height: shot.height ?? VIEW.height },
    isMobile: Boolean(shot.mobile),
    hasTouch: Boolean(shot.mobile),
    deviceScaleFactor: shot.mobile ? 2 : 1,
    reducedMotion: 'reduce',
  })
  try {
    const page = await context.newPage()
    const url = new URL(shot.path, site)
    const response = await page.goto(url.href, { waitUntil: 'load', timeout: 60_000 })
    if (!response?.ok()) throw new Error(`${shot.path} answered ${response?.status() ?? 'nothing'}`)
    await page.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => {})
    const landed = new URL(page.url())
    const trim = (path) => path.replace(/\/+$/, '') || '/'
    if (trim(landed.pathname) !== trim(url.pathname)) throw new Error(`${shot.path} redirected to ${landed.pathname}`)
    if (shot.waitFor) await page.getByText(shot.waitFor).first().waitFor({ timeout: 45_000 })

    // Scroll through once so lazy images and scroll-in sections are present.
    await page.evaluate(async () => {
      for (let y = 0; y < Math.min(document.documentElement.scrollHeight, 15000); y += innerHeight / 2) {
        window.scrollTo(0, y)
        await new Promise((r) => setTimeout(r, 80))
      }
      window.scrollTo(0, 0)
    })
    await page.addStyleTag({ content: 'nextjs-portal{display:none!important}' })
    if (shot.anchor) {
      const target = page.getByText(shot.anchor).first()
      await target.waitFor({ timeout: 10_000 })
      await target.evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 170))
    }
    if (shot.click) await page.getByRole('button', { name: shot.click }).first().click({ timeout: 10_000 })
    await page.waitForTimeout(1500)
    const png = await page.screenshot({ type: 'png' })
    const { channels } = await sharp(png).removeAlpha().stats()
    if (channels.every((c) => c.stdev < 2)) throw new Error(`${shot.path} came out blank`)
    return png
  } finally {
    await context.close()
  }
}

/** Share of the picture that differs visibly, from 0 to 1. */
export async function difference(a, b) {
  const small = (input) => sharp(input).flatten({ background: '#fff' }).resize(320, 176, { fit: 'fill' }).greyscale().raw().toBuffer()
  const [x, y] = await Promise.all([small(a), small(b)])
  let changed = 0
  for (let i = 0; i < x.length; i++) if (Math.abs(x[i] - y[i]) > 24) changed++
  return changed / x.length
}

/** Saves the picture in the format the file already has. Returns false when nothing visibly changed. */
export async function save(root, file, png) {
  const path = join(root, file)
  let format = /\.jpe?g$/i.test(extname(file)) ? 'jpeg' : 'png'
  if (existsSync(path)) {
    const old = await readFile(path)
    format = (await sharp(old).metadata()).format
    if ((await difference(old, png)) < 0.005) return false
  }
  const image = sharp(png).flatten({ background: '#fff' })
  const out = format === 'jpeg' ? image.jpeg({ quality: 84, mozjpeg: true }) : image.png({ compressionLevel: 9 })
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, await out.toBuffer())
  return true
}

/** CSS matrix that maps a w x h rectangle onto four corners (top-left, clockwise). */
export function perspective(w, h, [[x0, y0], [x1, y1], [x2, y2], [x3, y3]]) {
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3
  const dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3
  const det = dx1 * dy2 - dx2 * dy1
  const g = (dx3 * dy2 - dx2 * dy3) / det
  const k = (dx1 * dy3 - dx3 * dy1) / det
  const a = x1 - x0 + g * x1, b = x3 - x0 + k * x3
  const d = y1 - y0 + g * y1, e = y3 - y0 + k * y3
  return [a / w, d / w, 0, g / w, b / h, e / h, 0, k / h, 0, 0, 1, 0, x0, y0, 0, 1]
}

/** Puts fresh screenshots onto the device screens of the original cover photo. */
export async function composeCover(browser, root, site, cover) {
  const base = await readFile(join(root, cover.mockup))
  const { width, height, format } = await sharp(base).metadata()
  const layers = []
  for (const screen of cover.screens) {
    const png = await capture(browser, site, screen)
    const matrix = perspective(screen.width, screen.height, screen.corners).join(',')
    layers.push(
      `<img src="data:image/png;base64,${png.toString('base64')}" style="width:${screen.width}px;height:${screen.height}px;border-radius:${screen.radius ?? 0}px;transform:matrix3d(${matrix})">`,
    )
  }
  const context = await browser.newContext({ viewport: { width, height } })
  try {
    const page = await context.newPage()
    await page.setContent(
      `<style>body{margin:0;overflow:hidden;background:url(data:image/${format};base64,${base.toString('base64')})}img{position:absolute;left:0;top:0;transform-origin:0 0}</style>${layers.join('')}`,
      { waitUntil: 'load' },
    )
    return await page.screenshot({ type: 'png' })
  } finally {
    await context.close()
  }
}
