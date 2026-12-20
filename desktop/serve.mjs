#!/usr/bin/env node
// dist/ 정적 서버(개발 미리보기 전용). node build-desktop.mjs 로 만든 뒤 node serve.mjs → http://localhost:8080
// 브라우저로 열면 Tauri가 없어 bridge가 localStorage 스냅샷으로 동작한다.
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const dist = fileURLToPath(new URL('./dist/', import.meta.url))
const port = Number(process.env.PORT || 8080)
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml' }
http.createServer((req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname)
  const file = path.join(dist, url === '/' ? 'index.html' : url)
  if (!file.startsWith(dist) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end('not found') }
  res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' })
  fs.createReadStream(file).pipe(res)
}).listen(port, () => console.log(`Offidia desktop preview: http://localhost:${port}`))
