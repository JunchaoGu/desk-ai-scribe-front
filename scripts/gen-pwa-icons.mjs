/**
 * 生成 PWA 图标（无第三方依赖）：pwa-192x192.png（圆角）与 pwa-512x512.png（满幅，maskable）。
 * 图案：深色底 + 迷你打卡墙（绿色热力格 + 一枚品牌蓝）。
 * 用法：node scripts/gen-pwa-icons.mjs
 */
import { deflateSync } from 'node:zlib'
import { writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const OUT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'public')

const BG = [0x0f, 0x12, 0x16]
const CELLS = [
  // 5 列 × 4 行（wall-0 → wall-4 渐变 + 品牌蓝点缀）
  [0x23, 0x2a, 0x36], [0x0e, 0x4d, 0x33], [0x1f, 0x7a, 0x3d], [0x2e, 0xa0, 0x43], [0x39, 0xd3, 0x53],
  [0x0e, 0x4d, 0x33], [0x1f, 0x7a, 0x3d], [0x39, 0xd3, 0x53], [0x23, 0x2a, 0x36], [0x1f, 0x7a, 0x3d],
  [0x2e, 0xa0, 0x43], [0x39, 0xd3, 0x53], [0x0e, 0x4d, 0x33], [0x1f, 0x7a, 0x3d], [0x23, 0x2a, 0x36],
  [0x5b, 0x8c, 0xff], [0x2e, 0xa0, 0x43], [0x39, 0xd3, 0x53], [0x0e, 0x4d, 0x33], [0x1f, 0x7a, 0x3d],
]

/* ---------- PNG 编码 ---------- */

const CRC_TABLE = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

function crc32(buf) {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([len, body, crc])
}

function encodePng(size, pixels) {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // RGBA
  const raw = Buffer.alloc(size * (size * 4 + 1))
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0 // filter: none
    pixels.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4)
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

/* ---------- 绘制 ---------- */

function inRoundedRect(x, y, size, radius) {
  const r = radius
  const inX = x >= r && x < size - r
  const inY = y >= r && y < size - r
  if (inX || inY) return true
  const cx = x < r ? r : size - 1 - r
  const cy = y < r ? r : size - 1 - r
  const dx = x - cx
  const dy = y - cy
  return dx * dx + dy * dy <= r * r
}

function drawIcon(size, roundedRadius) {
  const px = Buffer.alloc(size * size * 4)
  const k = size / 192
  const cell = Math.round(26 * k)
  const gap = Math.round(9 * k)
  const cellRadius = Math.round(7 * k)
  const gridW = 5 * cell + 4 * gap
  const gridH = 4 * cell + 3 * gap
  const ox = Math.round((size - gridW) / 2)
  const oy = Math.round((size - gridH) / 2)

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4
      let color = BG
      let alpha = 255
      if (roundedRadius > 0 && !inRoundedRect(x, y, size, roundedRadius)) alpha = 0
      if (alpha > 0) {
        const gx = Math.floor((x - ox) / (cell + gap))
        const gy = Math.floor((y - oy) / (cell + gap))
        const rx = (x - ox) % (cell + gap)
        const ry = (y - oy) % (cell + gap)
        if (
          gx >= 0 && gx < 5 && gy >= 0 && gy < 4 &&
          rx < cell && ry < cell &&
          inRoundedRect(rx, ry, cell, cellRadius)
        ) {
          color = CELLS[gy * 5 + gx]
        }
      }
      px[i] = color[0]
      px[i + 1] = color[1]
      px[i + 2] = color[2]
      px[i + 3] = alpha
    }
  }
  return encodePng(size, px)
}

mkdirSync(OUT_DIR, { recursive: true })
writeFileSync(join(OUT_DIR, 'pwa-192x192.png'), drawIcon(192, 42))
writeFileSync(join(OUT_DIR, 'pwa-512x512.png'), drawIcon(512, 0))
console.log('PWA icons written to public/')
