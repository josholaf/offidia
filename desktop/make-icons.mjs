#!/usr/bin/env node
// README 로고(docs/media/logo.svg)를 그대로 1024×1024 PNG로 그려 src-tauri/icons/icon.png 에 쓴다.
// 새 아이콘을 만들지 않는다: 원본 벡터를 큰 크기로만 렌더링해 선명하게 쓴다(축소는 tauri icon이 한다).
//   node make-icons.mjs            icon.png 다시 그리기
//   node make-icons.mjs --all      + npx tauri icon 으로 .ico 등 전체 크기 다시 만들기
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { Resvg } from '@resvg/resvg-js'

const here = path.dirname(fileURLToPath(import.meta.url))
const svgPath = path.join(here, '..', 'docs', 'media', 'logo.svg')
const iconsDir = path.join(here, 'src-tauri', 'icons')
fs.mkdirSync(iconsDir, { recursive: true })
const rendered = new Resvg(fs.readFileSync(svgPath), { fitTo: { mode: 'width', value: 1024 } }).render()
const png = path.join(iconsDir, 'icon.png')
fs.writeFileSync(png, rendered.asPng())
console.log(`아이콘: ${path.relative(process.cwd(), png)} (README logo.svg → 1024×1024)`)
if (process.argv.includes('--all')) {
  const r = spawnSync('npx', ['tauri', 'icon', png], { cwd: here, stdio: 'inherit', shell: process.platform === 'win32' })
  process.exit(r.status ?? 1)
}
