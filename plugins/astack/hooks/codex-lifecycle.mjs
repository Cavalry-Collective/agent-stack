import { disarmSetupMonitors } from '../skills/start/assets/codex-monitor.mjs'

const chunks = []
for await (const chunk of process.stdin) chunks.push(chunk)
try {
  const input = JSON.parse(Buffer.concat(chunks).toString('utf8'))
  if (['Interrupt', 'SessionEnd'].includes(input.hook_event_name)) {
    disarmSetupMonitors(input.session_id)
  }
} catch (error) {
  if (!['ENOENT', 'ENOTDIR'].includes(error.code)) {
    console.error(`Agent Stack could not disarm setup monitoring: ${error.message}`)
  }
}
