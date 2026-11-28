// dsh-memory 的回归测试：零依赖。
// 盯两个在 Desktop/Windows 上会静默出错的点：
//   P0 多帧 zstd 日志只解第一帧（归档出 0 条却报成功）
//   P1 DSH_HOME 缺失/为空时路径退化成相对路径（写进 cwd）
import { mkdtempSync, writeFileSync, rmSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import * as zlib from 'node:zlib'
import { spawnSync } from 'node:child_process'

const archive = await import('./archive.js')
const { decodeLog, decodeZstdFrames, home } = archive.__test

let pass = 0, fail = 0
const check = (name, ok, detail) => {
  if (ok) { pass++; console.log('ok   ' + name + (detail ? '   [' + detail + ']' : '')) }
  else { fail++; console.log('FAIL ' + name + (detail ? '   [' + detail + ']' : '')) }
}

const box = mkdtempSync(join(tmpdir(), 'mem-test-'))
const frame = (t) => zlib.zstdCompressSync(Buffer.from(t))

// 1. 多帧：逐帧解码必须拿全（不能只用 > 0 断言）
const multi = join(box, 'multi.zst')
writeFileSync(multi, Buffer.concat([
  frame('{"type":"session","version":4}\n'),
  frame('{"type":"user/message","text":"a"}\n'),
  frame('{"type":"assistant/message","text":"b"}\n')
]))
const oldPath = process.env.PATH
process.env.PATH = ''            // 逼它走进程内逐帧，而不是 zstd CLI
const decoded = decodeLog(multi)
process.env.PATH = oldPath
check('多帧日志解出全部 3 行', decoded.text.split('\n').filter((l) => l.trim()).length === 3, 'how=' + decoded.how)
check('走的是逐帧路径', decoded.how === 'node-zstd-frames', decoded.how)

// 2. 尾部半帧要跳过而不是整体失败
const torn = join(box, 'torn.zst')
const one = frame('{"type":"user/message","text":"x"}\n')
writeFileSync(torn, Buffer.concat([one, one.subarray(0, 7)]))
process.env.PATH = ''
const tornOut = decodeLog(torn)
process.env.PATH = oldPath
check('尾部半帧跳过、前面照解', tornOut.text.includes('"text":"x"'), 'how=' + tornOut.how)

// 3. 路径：HOME 在模块加载时就算好了，所以要开子进程、带着空串 DSH_HOME 去验。
const probeCwd = join(box, 'profiles', 'desktop')
mkdirSync(probeCwd, { recursive: true })
const probe = spawnSync(process.execPath, ['--input-type=module', '-e',
  "const m = await import(process.env.PROBE_MODULE); console.log(m.__test.HOME)"
], {
  cwd: probeCwd,
  env: { ...process.env, DSH_HOME: '', PROBE_MODULE: new URL('./archive.js', import.meta.url).href },
  encoding: 'utf8'
})
const probeHome = String(probe.stdout ?? '').trim()
check('空串 DSH_HOME 下 HOME 仍是绝对路径', probeHome.startsWith('/'), probeHome || probe.stderr.slice(0, 120))
check('空串 DSH_HOME 下不会落在 cwd（profile）里', probeHome !== '' && !probeHome.startsWith(probeCwd), probeHome)

// 4. 真实日志对照 zstd CLI（有日志才跑）
const sessions = join(home(), 'sessions')
let realLog = ''
try {
  const { readdirSync, statSync } = await import('node:fs')
  for (const ws of readdirSync(sessions)) {
    let inner = []
    try { inner = readdirSync(join(sessions, ws)) } catch { continue }
    for (const s of inner) {
      const candidate = join(sessions, ws, s, 'session.v4.jsonl.zstd')
      try { if (statSync(candidate).size > 0) { realLog = candidate; break } } catch { /* 下一个 */ }
    }
    if (realLog) break
  }
} catch { /* 没有 sessions */ }

if (realLog && spawnSync('zstd', ['--version']).status === 0) {
  const expected = spawnSync('zstd', ['-dc', realLog], { maxBuffer: 512 * 1024 * 1024 }).stdout.toString('utf8')
  process.env.PATH = ''
  const got = decodeLog(realLog)
  process.env.PATH = oldPath
  check('真实日志：逐帧解码与 zstd CLI 逐字节一致', got.text === expected, 'lines=' + got.text.split('\n').length)
} else {
  console.log('skip 真实日志对照（log=' + (realLog || 'none') + '）')
}

rmSync(box, { recursive: true, force: true })
console.log(`\n${pass} passed, ${fail} failed, ${pass + fail} total`)
process.exit(fail === 0 ? 0 : 1)
