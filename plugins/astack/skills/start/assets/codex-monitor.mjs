import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { openCodexRpc } from './codex-rpc.mjs'

const THREAD_ID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i
const hooksPath = fileURLToPath(new URL('../../../hooks/codex.json', import.meta.url))

function controlDirectory() {
  const codexHome = process.env.CODEX_HOME || path.join(os.homedir(), '.codex')
  const directory = fs.realpathSync(path.join(codexHome, 'app-server-control'))
  const stat = fs.statSync(directory)
  if (!process.getuid || !stat.isDirectory() || stat.uid !== process.getuid() || (stat.mode & 0o077)) {
    throw new Error('The local Codex control directory is not private to this user.')
  }
  return directory
}

const markerPrefix = threadId => `astack-start-${threadId}-`

export function disarmSetupMonitors(threadId) {
  if (!THREAD_ID.test(threadId || '')) return
  const directory = controlDirectory()
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (entry.isDirectory() && entry.name.startsWith(markerPrefix(threadId))) {
      removeMarker(path.join(directory, entry.name))
    }
  }
}

function removeMarker(marker) {
  try { fs.rmdirSync(marker) } catch (error) { if (error.code !== 'ENOENT') throw error }
}

async function trustedThread(rpc, threadId, cwd) {
  const { data } = await rpc.request('hooks/list', { threadId })
  const enabled = new Set(data.flatMap(group => group.hooks).filter(hook =>
    hook.enabled && hook.sourcePath === hooksPath && hook.handlerType === 'command' &&
    !hook.async && ['trusted', 'managed'].includes(hook.trustStatus)
  ).map(hook => hook.eventName))
  if (!enabled.has('interrupt') || !enabled.has('sessionEnd')) {
    throw new Error('Trust the Agent Stack Interrupt and SessionEnd hooks to enable the setup monitor.')
  }
  return readThread(rpc, threadId, cwd)
}

async function readThread(rpc, threadId, cwd) {
  const { thread } = await rpc.request('thread/read', { threadId, includeTurns: false })
  if (thread?.id !== threadId || !['active', 'idle'].includes(thread.status?.type) ||
      fs.realpathSync(thread.cwd) !== cwd) {
    throw new Error('The originating Codex chat is unavailable in this project.')
  }
  return thread.status
}

export async function armSetupMonitor() {
  const threadId = process.env.CODEX_THREAD_ID
  if (!THREAD_ID.test(threadId || '')) throw new Error('Start the monitor from a local Codex chat.')
  const cwd = fs.realpathSync(process.cwd())
  const directory = controlDirectory()
  const socket = path.join(directory, 'app-server-control.sock')
  const stat = fs.lstatSync(socket)
  if (!stat.isSocket() || stat.uid !== process.getuid()) {
    throw new Error('The local Codex endpoint is not an owner-controlled socket.')
  }

  // Register before the first async check so an interruption during startup
  // can also remove this form's permission to send a notification.
  const marker = fs.mkdtempSync(path.join(directory, markerPrefix(threadId)))
  const disarm = () => removeMarker(marker)
  const armed = () => fs.existsSync(marker)
  let rpc
  try {
    rpc = await openCodexRpc(socket)
    await trustedThread(rpc, threadId, cwd)
    if (!armed()) throw new Error('The setup monitor was interrupted during startup.')
  } catch (error) {
    disarm()
    throw error
  } finally {
    rpc?.close()
  }

  return {
    disarm,
    async notify() {
      if (!armed()) return false
      const client = await openCodexRpc(socket)
      try {
        let status = await trustedThread(client, threadId, cwd)
        // An approval or input request belongs to the owner. Wait briefly
        // for it to finish before starting or steering a regular turn.
        for (let retry = 0; status.activeFlags?.length && retry < 8 && armed(); retry++) {
          await wait(1000)
          status = await readThread(client, threadId, cwd)
        }
        if (!armed() || status.activeFlags?.length) return false
        await client.request('turn/start', {
          threadId,
          input: [],
          toolOutput: {
            namespace: 'astack',
            name: 'setup_answers',
            output: 'Agent Stack saved the setup form. Read setup/choice.json in the agents repo and continue the Start skill. Follow its approval steps.',
          },
        })
        return true
      } finally {
        client.close()
      }
    },
  }
}
