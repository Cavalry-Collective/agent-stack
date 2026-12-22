/*
 * Records the README demo and writes docs/assets/setup-demo.gif.
 *
 * Nothing here is staged: the real setup server serves the shipped form, and
 * headless Chrome answers it the way a person would, for a made-up project
 * called acme. The server runs in a throwaway copy of this repo with a made-up
 * home folder, so the recording shows no account, profile or repo of the
 * machine it runs on.
 *
 * Run it from a checkout, with a checkout of astack-template-base beside it
 * (or its path in TEMPLATE). It needs playwright and ffmpeg:
 *
 *   npm i --no-save playwright && npx playwright install chromium
 *   TEMPLATE=../astack-template-base node docs/demo/record-setup.mjs
 *
 * Or point PLAYWRIGHT at an installed playwright package folder.
 */
import { execFileSync, spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { assemble, capture, drawPointer, hand, loadChromium, sleep } from './recording.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const REPO = path.resolve(HERE, '../..')
const TEMPLATE = path.resolve(process.env.TEMPLATE || path.join(REPO, '..', 'astack-template-base'))
const SERVER = path.join(REPO, 'plugins/astack/skills/start/assets/server.mjs')
const OUT = process.argv[2] || path.join(REPO, 'docs/assets/setup-demo.gif')
const PORT = 7811

/* ── how it is shot ── */

const VIEWPORT = { width: 1280, height: 800 }  // wide enough that the eight step pills stay on one row
const HOLD_CAP_MS = 700         // the longest any one still frame stays up, before speed-up
const FINAL_HOLD_MS = 2000      // the Confirm page stays up before the GIF loops
const SPEED = 2.5                // played faster than recorded
const TYPE_DELAY = 18           // ms per key

const chromium = loadChromium()

/* ── a throwaway workspace: the template as acme-agents ── */

const WORK = fs.mkdtempSync(path.join(os.tmpdir(), 'setup-demo-'))
const WS = path.join(WORK, 'ws'), HOME = path.join(WORK, 'home'), SITE = path.join(WS, 'acme-agents')
const git = (cwd, ...args) => execFileSync('git', args, { cwd, stdio: 'ignore' })
fs.mkdirSync(path.join(HOME, '.aws'), { recursive: true })
fs.writeFileSync(path.join(HOME, '.aws/config'), '[profile acme]\nregion = ap-southeast-1\n')
const tracked = execFileSync('git', ['ls-files'], { cwd: TEMPLATE, encoding: 'utf8' }).split('\n').filter((f) => f && fs.existsSync(path.join(TEMPLATE, f)))
for (const f of tracked) {
  fs.mkdirSync(path.dirname(path.join(SITE, f)), { recursive: true })
  fs.copyFileSync(path.join(TEMPLATE, f), path.join(SITE, f))
}
git(SITE, 'init', '-q'); git(SITE, 'remote', 'add', 'origin', 'git@github.com:acme/acme-agents.git')

const env = { ...process.env, HOME, AGENT_WORKSPACE: WS, CLOUDSDK_CONFIG: path.join(WORK, 'gcloud'), GH_CONFIG_DIR: path.join(WORK, 'gh'),
  AWS_PROFILE: '', AWS_CONFIG_FILE: '', GH_TOKEN: '', GITHUB_TOKEN: '', UV_CACHE_DIR: process.env.UV_CACHE_DIR || path.join(os.homedir(), '.cache/uv') }
delete env.AWS_CONFIG_FILE; delete env.AWS_PROFILE
const server = spawn('node', [SERVER, '--repo', SITE, '--port', String(PORT), '--out', path.join(WORK, 'choice.json')], { cwd: SITE, env, stdio: ['ignore', 'pipe', 'inherit'] })
const stop = () => { try { server.kill() } catch {} }
process.on('exit', stop)

/* ── drive the form ── */

const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {})
const page = await browser.newPage({ viewport: VIEWPORT, timezoneId: 'Asia/Singapore', locale: 'en-GB' })
await drawPointer(page)
for (let i = 0; ; i++) {
  try { await page.goto(`http://localhost:${PORT}/`); break } catch { if (i > 120) throw new Error('the setup server did not start'); await sleep(500) }
}
await page.waitForFunction("typeof cat !== 'undefined' && cat && document.querySelector('#view').children.length")
// Answering would make the server exit. The demo stops at Confirm.
await page.route('**/choice', (r) => r.abort())

const m = hand(page, { x: VIEWPORT.width / 2, y: VIEWPORT.height - 40 })
await m.moveTo(m.at)
const rec = capture(page, path.join(WORK, 'frames'))
const pause = (ms) => sleep(ms)
const click = async (sel, ms = 350) => { await m.glideTo(sel, ms); await m.click(); await pause(150) }
const type = async (sel, text) => { await click(sel); await page.keyboard.type(text, { delay: TYPE_DELAY }) }
const step = () => page.evaluate(() => step)
const next = async () => {
  const before = await step()
  // On Instructions, Continue walks the tabs before it leaves the step.
  for (let i = 0; i < 5 && (await step()) === before; i++) { await click('#nextBtn', 250); await pause(200) }
  if ((await step()) === before) throw new Error(`still on step ${before}: ${JSON.stringify(await page.evaluate(() => problems().filter((x) => x.step === step)))}`)
}

// A speed run: Continue on every step and keep the defaults. Only the role
// and the chat's home channel have none.
await pause(600)
for (let guard = 0; (await step()) < 7 && guard < 12; guard++) {
  const at = await step()
  if (at === 2) { await click('[data-role="developer"]', 250) }
  if (at === 6) { await type('[data-path="agents.0.chats.slack.homeChannel"]', '#acme-dev') }
  await pause(at === 0 ? 500 : 350)
  await next()
}
await pause(700)
await m.glideTo('#nextBtn', 400)
await pause(900)

await rec.stop()
await browser.close()
stop()
fs.mkdirSync(path.dirname(OUT), { recursive: true })
assemble(rec.frames, OUT, WORK, { holdCapMs: HOLD_CAP_MS, finalHoldMs: FINAL_HOLD_MS, speed: SPEED })
fs.rmSync(WORK, { recursive: true, force: true })
