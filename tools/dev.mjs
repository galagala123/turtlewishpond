// 开发：同时启动联机服务（tsx watch，改动自动重启）和 vite，任一个退出就一起退出
import { spawn } from 'node:child_process'

const procs = [
  spawn('npx', ['tsx', 'watch', 'server/index.ts'], { stdio: 'inherit' }),
  spawn('npx', ['vite'], { stdio: 'inherit' }),
]
const stop = () => procs.forEach((p) => p.kill())
for (const p of procs) p.on('exit', stop)
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
