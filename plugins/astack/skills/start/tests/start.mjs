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
import { execFileSync, spawn } from 'node:child_process'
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

function serve(repo, port) {
  const child = spawn('node', [SERVER, '--repo', repo, '--port', String(port)], { env, stdio: ['ignore', 'pipe', 'pipe'] })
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

  const form = serve(REPO, port)
  await form.ready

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

  assert.equal((await post({ 'content-type': 'application/json', origin: base })).status, 200)
  assert.equal(await form.exited, 0)

  const written = JSON.parse(fs.readFileSync(path.join(REPO, 'setup/choice.json'), 'utf8'))
  assert.equal(written.schema, 1)

  const py = (...args) => execFileSync(path.join(REPO, 'tools/py'), args, { cwd: REPO, env, encoding: 'utf8' })
  py('setup/apply.py', 'apply', 'setup/choice.json')
  assert.match(py('runtime/render.py', '--check'), /ok ada/)
  console.log('start flow: ok')
} finally {
  fs.rmSync(WORK, { recursive: true, force: true })
}
