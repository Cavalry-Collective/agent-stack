#!/usr/bin/env node
/*
 * Serve the agent setup form, take one answer, write it, exit.
 *
 *   node server.mjs --repo <agents repo> [--port 7798] [--out <repo>/setup/choice.json] [--prefill <json>] [--codex-monitor]
 *
 * --repo is a repo made from astack-template-base (default: the current
 * directory). The form ships here, in the plugin; the files it writes come from
 * that repo's setup/apply.py, so the two agree on SCHEMA.
 *
 * GET /              the form
 * Before it listens, it runs every check once and serves the result as one file:
 * the catalog (presets/ and deploy/), local detection (cloud configs, git remote,
 * chat settings, the integrations scan) and the GitHub CLI account with every
 * owner's repos. The page asks the server nothing else until it sends the answers.
 *
 * GET /start.json    everything above, plus earlier answers (from --prefill or an existing --out)
 * POST /choice       writes the answers to --out and exits 0
 *
 * Ctrl-C exits 1. The server listens on 127.0.0.1 only.
 */
import fs from 'node:fs'
import path from 'node:path'
import http from 'node:http'
import { execFile } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { armSetupMonitor } from './codex-monitor.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const argv = process.argv.slice(2)
const arg = (n, d) => { const i = argv.indexOf(n); return i === -1 ? d : argv[i + 1] }
const ROOT = path.resolve(arg('--repo', process.cwd()))
// The shape of the answers this form writes. setup/apply.py in the repo declares its own.
const SCHEMA = 1
if (!fs.existsSync(path.join(ROOT, 'setup', 'apply.py')) || !fs.existsSync(path.join(ROOT, 'runtime', 'host', 'agents-sync'))) {
  console.error(`${ROOT} is not a repo made from astack-template-base (no setup/apply.py or runtime/host/agents-sync)`)
  process.exit(2)
}
const PORT = Number(arg('--port', 7798))
const OUT = path.resolve(arg('--out', path.join(ROOT, 'setup', 'choice.json')))
const PREFILL = arg('--prefill', fs.existsSync(OUT) ? OUT : null)

// Run one apply.py command and parse its JSON. A failure yields { error }, so one
// missing tool (no gh, no gcloud) never stops the form.
const t0 = Date.now()
function apply(args, timeout = 60000) {
  return new Promise((resolve) => execFile(path.join(ROOT, 'tools', 'py'), [path.join(ROOT, 'setup', 'apply.py'), ...args],
    { cwd: ROOT, encoding: 'utf8', timeout, maxBuffer: 16 << 20 }, (err, stdout) => {
      let out
      try { out = err ? { error: err.message.split('\n')[0] } : JSON.parse(stdout) } catch { out = { error: 'not JSON' } }
      console.log(`  ${out.error ? '✗' : '✓'} ${args.join(' ')} (${((Date.now() - t0) / 1000).toFixed(1)}s)${out.error ? ': ' + out.error : ''}`)
      resolve(out)
    }))
}

console.log('checking this machine before the form opens…')
const [catalog, detect, github] = await Promise.all([apply(['catalog']), apply(['detect']), apply(['github'], 30000)])
if (catalog.error) { console.error('could not read the catalog'); process.exit(2) }
if (catalog.schema !== SCHEMA) {
  console.error(`this form writes schema ${SCHEMA}; ${ROOT} reads schema ${catalog.schema ?? 'none'}. Update the agent-stack plugin or the repo so they match.`)
  process.exit(3)
}
// Every owner's repos, so the repo picker never waits.
const owners = github.error ? [] : [github.login, ...github.orgs].filter((o) => /^[A-Za-z0-9][A-Za-z0-9-]{0,38}$/.test(o))
const repos = Object.fromEntries(await Promise.all(owners.map(async (o) => [o, await apply(['repos', o], 30000)])))
const prefill = PREFILL && fs.existsSync(PREFILL) ? JSON.parse(fs.readFileSync(PREFILL, 'utf8')) : null
const START = JSON.stringify({ catalog, detect, github, repos, prefill })

const send = (res, code, type, body) => {
  res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store' })
  res.end(body)
}

let monitor
if (argv.includes('--codex-monitor')) {
  try {
    monitor = await armSetupMonitor()
    process.on('exit', monitor.disarm)
    console.log('Native setup monitor linked to this Codex chat.')
  } catch {
    console.log('Native setup monitor unavailable. Trust the Agent Stack hooks in a supported local Codex chat, or ask Codex to continue after Send.')
  }
}
let submitted = false

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost')
  if (req.method === 'GET' && (req.url === '/' || req.url === '/index.html')) {
    return send(res, 200, 'text/html; charset=utf-8', fs.readFileSync(path.join(HERE, 'index.html')))
  }
  if (req.method === 'GET' && url.pathname === '/start.json') return send(res, 200, 'application/json', START)
  if (req.method === 'POST' && req.url === '/choice') {
    // Only this page may post. A JSON content type forces a CORS preflight, which
    // this server never answers, so other sites in the browser cannot post here.
    const origin = req.headers.origin
    const allowed = [`http://localhost:${PORT}`, `http://127.0.0.1:${PORT}`]
    if (!allowed.includes(origin) || !String(req.headers['content-type']).startsWith('application/json')) {
      return send(res, 403, 'text/plain', 'forbidden')
    }
    let body = ''
    req.on('data', (c) => { body += c; if (body.length > 1e6) req.destroy() })
    req.on('end', () => {
      if (submitted) return send(res, 409, 'text/plain', 'answers already saved')
      let choice
      try { choice = JSON.parse(body) } catch { return send(res, 400, 'text/plain', 'not JSON') }
      if (!choice?.project?.name || !Array.isArray(choice.agents) || !choice.agents.length) {
        return send(res, 400, 'text/plain', 'project name and at least one agent are required')
      }
      choice.schema = SCHEMA
      try {
        fs.mkdirSync(path.dirname(OUT), { recursive: true })
        fs.writeFileSync(OUT, JSON.stringify(choice, null, 2) + '\n')
      } catch {
        console.error('Could not save setup answers.')
        return send(res, 500, 'text/plain', 'could not save setup answers')
      }
      submitted = true
      send(res, 200, 'application/json', JSON.stringify({ ok: true, path: OUT }))
      console.log(`wrote ${OUT}`)
      if (!monitor) {
        setTimeout(() => process.exit(0), 200)
        return
      }
      monitor.notify().then(notified => {
        if (!notified) console.log('Setup answers saved. Ask Codex to continue.')
      }).catch(() => {
        console.log('Setup answers saved. Codex notification failed. Ask Codex to continue.')
      }).finally(() => server.close())
    })
    return
  }
  send(res, 404, 'text/plain', 'not found')
})

server.listen(PORT, '127.0.0.1', () => console.log(`checks done in ${((Date.now() - t0) / 1000).toFixed(1)}s\nagent setup form: http://localhost:${PORT}/`))
process.on('SIGINT', () => process.exit(1))

process.on('SIGTERM', () => process.exit(1))
