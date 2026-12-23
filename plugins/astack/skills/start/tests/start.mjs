#!/usr/bin/env node
/*
 * The start flow, end to end, against a real copy of astack-template-base:
 * the form server refuses a folder that is not the template, serves the form and
 * its checks for one that is, takes one answer from the page's own origin only,
 * stamps the schema, and the template's apply.py turns that answer into agents
 * that render.
 *
 *   TEMPLATE=../astack-template-base node plugins/astack/skills/start/tests/start.mjs
 *
 * It runs with a made-up home folder, so no real cloud, git or GitHub account
 * reaches the form.
 */
import assert from 'node:assert/strict'
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { once } from 'node:events'
import http from 'node:http'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const SERVER = path.resolve(HERE, '../assets/server.mjs')
const TEMPLATE = path.resolve(process.env.TEMPLATE || path.resolve(HERE, '../../../../../../astack-template-base'))
assert.ok(fs.existsSync(path.join(TEMPLATE, 'setup/apply.py')), `no template at ${TEMPLATE}; set TEMPLATE`)

const WORK = fs.mkdtempSync(path.join(os.tmpdir(), 'astack-start-'))
const REPO = path.join(WORK, 'acme-agents')
fs.cpSync(TEMPLATE, REPO, { recursive: true, filter: (src) => !/[/\\](\.git|node_modules|__pycache__)$/.test(src) })
fs.mkdirSync(path.join(WORK, 'home'))
const env = { ...process.env, HOME: path.join(WORK, 'home'), AGENT_WORKSPACE: path.join(WORK, 'none'),
  CLOUDSDK_CONFIG: path.join(WORK, 'gcloud'), GH_CONFIG_DIR: path.join(WORK, 'gh'), GH_TOKEN: '', GITHUB_TOKEN: '' }
delete env.AWS_PROFILE; delete env.AWS_CONFIG_FILE

const CODEX_FIXTURE = fs.mkdtempSync('/tmp/astack-rpc-')
const control = path.join(CODEX_FIXTURE, 'app-server-control')
fs.mkdirSync(control, { mode: 0o700 })
const threadId = '01234567-0123-0123-0123-0123456789ab'
const lifecycle = path.resolve(HERE, '../../../hooks/codex-lifecycle.mjs')
const hooks = ['interrupt', 'sessionEnd'].map(eventName => ({
  eventName, sourcePath: path.join(path.dirname(lifecycle), 'codex.json'),
  enabled: true, handlerType: 'command', trustStatus: 'trusted',
}))
const wakes = []
const sockets = new Set()
const appServer = http.createServer()
appServer.on('upgrade', (request, socket) => {
  sockets.add(socket)
  socket.on('close', () => sockets.delete(socket))
  const accept = createHash('sha1')
    .update(request.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
    .digest('base64')
  socket.write('HTTP/1.1 101 Switching Protocols\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n' +
    `Sec-WebSocket-Accept: ${accept}\r\n\r\n`)
  let buffer = Buffer.alloc(0)
  socket.on('data', chunk => {
    buffer = Buffer.concat([buffer, chunk])
    while (buffer.length >= 6) {
      const extended = (buffer[1] & 127) === 126
      if (extended && buffer.length < 8) return
      const length = extended ? buffer.readUInt16BE(2) : buffer[1] & 127
      const offset = extended ? 4 : 2
      if (buffer.length < offset + 4 + length) return
      const payload = Buffer.from(buffer.subarray(offset + 4, offset + 4 + length))
      for (let i = 0; i < payload.length; i++) payload[i] ^= buffer[offset + i % 4]
      buffer = buffer.subarray(offset + 4 + length)
      const { id, method, params } = JSON.parse(payload)
      if (method === 'initialized') continue
      const result = {
        initialize: {},
        'hooks/list': { data: [{ hooks }] },
        'thread/read': { thread: { id: threadId, cwd: fs.realpathSync(process.cwd()), status: { type: 'idle' } } },
        'turn/start': {},
      }[method]
      if (method === 'turn/start') {
        assert.equal(JSON.parse(fs.readFileSync(path.join(REPO, 'setup/choice.json'), 'utf8')).schema, 1)
        wakes.push(params)
      }
      const reply = Buffer.from(JSON.stringify({ id, result }))
      const header = reply.length < 126 ? Buffer.from([0x81, reply.length]) : Buffer.alloc(4)
      if (reply.length >= 126) {
        header[0] = 0x81
        header[1] = 126
        header.writeUInt16BE(reply.length, 2)
      }
      socket.write(Buffer.concat([header, reply]))
    }
  })
})
const codexEnv = { ...env, CODEX_HOME: CODEX_FIXTURE, CODEX_THREAD_ID: threadId }

function serve(repo, port, codex = false) {
  const args = [SERVER, '--repo', repo, '--port', String(port)]
  if (codex) args.push('--codex-monitor')
  const child = spawn('node', args, { env: codex ? codexEnv : env, stdio: ['ignore', 'pipe', 'pipe'] })
  let log = ''
  child.stdout.on('data', (d) => { log += d }); child.stderr.on('data', (d) => { log += d })
  const exited = new Promise((resolve) => child.on('exit', (code) => resolve(code)))
  const ready = new Promise((resolve, reject) => {
    const tick = setInterval(() => { if (log.includes('agent setup form:')) { clearInterval(tick); resolve() } }, 100)
    exited.then((code) => { clearInterval(tick); reject(new Error(`server exited ${code}: ${log}`)) })
  })
  ready.catch(() => {}) // a refused start is awaited through `exited`
  return { ready, exited, log: () => log }
}

const port = 7900 + Math.floor(Math.random() * 90)
const base = `http://localhost:${port}`
try {
  // A folder that is not the template is refused before anything runs.
  fs.mkdirSync(path.join(WORK, 'not-a-template'))
  const refused = serve(path.join(WORK, 'not-a-template'), port)
  assert.equal(await refused.exited, 2)
  assert.match(refused.log(), /not a repo made from astack-template-base/)

  appServer.listen(path.join(control, 'app-server-control.sock'))
  await once(appServer, 'listening')
  const form = serve(REPO, port, true)
  await form.ready
  assert.match(form.log(), /Native setup monitor linked/)

  const page = await fetch(`${base}/`)
  assert.equal(page.status, 200)
  assert.match(await page.text(), /Set up an agent/)

  const start = await (await fetch(`${base}/start.json`)).json()
  assert.equal(start.catalog.schema, 1)
  assert.ok(start.catalog.roles.some((r) => r.id === 'developer'))

  const choice = {
    project: { name: 'acme', githubOrg: 'acme-inc', ownerMention: '', timezone: 'Asia/Singapore' },
    deploy: { mode: 'aws-docker', region: 'eu-central-1', awsProfile: 'acme', instanceType: 't4g.small', spot: true,
      budgetUsd: 20, budgetEmail: '', repoUrl: 'ssh://git@ssh.github.com:443/acme-inc/acme-agents.git' },
    model: start.catalog.models[0],
    agents: [{ name: 'ada', displayName: 'Ada', role: 'developer', chats: { slack: { homeChannel: 'C0HOME' } },
      integrations: [], env: {}, tasks: [], customJobs: [] }],
  }
  const post = (headers) => fetch(`${base}/choice`, { method: 'POST', headers, body: JSON.stringify(choice) })

  // Another site in the same browser cannot post an answer.
  assert.equal((await post({ 'content-type': 'application/json', origin: 'https://evil.example' })).status, 403)
  assert.deepEqual(wakes, [])

  assert.equal((await post({ 'content-type': 'application/json', origin: base })).status, 200)
  assert.equal(await form.exited, 0)
  assert.equal(wakes.length, 1)
  assert.equal(wakes[0].threadId, threadId)
  assert.deepEqual(wakes[0].input, [])
  assert.equal(wakes[0].toolOutput.name, 'setup_answers')

  const written = JSON.parse(fs.readFileSync(path.join(REPO, 'setup/choice.json'), 'utf8'))
  assert.equal(written.schema, 1)

  const py = (...args) => execFileSync(path.join(REPO, 'tools/py'), args, { cwd: REPO, env, encoding: 'utf8' })
  py('setup/apply.py', 'apply', 'setup/choice.json')
  assert.match(py('runtime/render.py', '--check'), /ok ada/)
  const interrupted = serve(REPO, port, true)
  await interrupted.ready
  assert.match(interrupted.log(), /Native setup monitor linked/)
  const hook = spawnSync(process.execPath, [lifecycle], {
    env: codexEnv, encoding: 'utf8',
    input: JSON.stringify({ hook_event_name: 'Interrupt', session_id: threadId }),
  })
  assert.equal(hook.status, 0, hook.stderr)
  assert.equal((await post({ 'content-type': 'application/json', origin: base })).status, 200)
  assert.equal(await interrupted.exited, 0)
  assert.match(interrupted.log(), /Ask Codex to continue/)
  assert.equal(wakes.length, 1)

  hooks[0].trustStatus = 'untrusted'
  const untrusted = serve(REPO, port, true)
  await untrusted.ready
  assert.match(untrusted.log(), /Trust the Agent Stack/)
  assert.equal((await post({ 'content-type': 'application/json', origin: base })).status, 200)
  assert.equal(await untrusted.exited, 0)
  assert.equal(wakes.length, 1)
  console.log('start flow: ok')
} finally {
  for (const socket of sockets) socket.destroy()
  if (appServer.listening) await new Promise(resolve => appServer.close(resolve))
  fs.rmSync(CODEX_FIXTURE, { recursive: true, force: true })
  fs.rmSync(WORK, { recursive: true, force: true })
}
