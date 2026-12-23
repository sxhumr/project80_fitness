// Starts the API and the web app together for local development. If either stops, or on Ctrl+C,
// both stop: each runs in its own process group, so npm's child processes are stopped too.
import { spawn } from 'node:child_process'

const lan = process.argv.includes('--lan')
// With --lan only the web app listens on the network. A phone talks to it, and it proxies /api to the
// API, which stays on this machine.
const commands = [
  ['run', 'dev', '-w', '@project80/backend'],
  ['run', lan ? 'dev:lan' : 'dev', '-w', '@project80/frontend'],
]

const children = commands.map((args) => spawn('npm', args, { stdio: 'inherit', detached: true }))

let stopping = false
function stop(code = 0) {
  if (stopping) return
  stopping = true
  for (const child of children) {
    try {
      process.kill(-child.pid, 'SIGTERM')
    } catch {
      // Already gone.
    }
  }
  process.exitCode = code
}

process.on('SIGINT', () => stop())
process.on('SIGTERM', () => stop())
for (const child of children) child.on('exit', (code) => stop(code ?? 0))
