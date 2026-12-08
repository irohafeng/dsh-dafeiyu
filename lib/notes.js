/**
 * 「自己的时间」那间夹子：库旁边的活动目录，不是记忆。
 *
 * 这里只碰文件：列、读、往后补一段、整篇覆盖。
 * 记忆的读写仍然在 store.js，两边不混。
 *
 * 为什么要单独一条路：独处醒在会话里，会话的沙箱只放工作目录，
 * 库在旁边那个盘上，模型侧的 write/edit 碰不到；宿主这半不受沙箱管。
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { resolve, sep } from 'node:path'

export const NOTE_DIR = '自己的时间'

export const noteDirOf = (storeDir) => resolve(String(storeDir || ''), NOTE_DIR)

const inside = (root, p) => p === root || p.startsWith(root + sep)

/** 把相对路径落到夹子里；越界（..、绝对路径、盘符）一律拒绝。 */
export function resolveNote(storeDir, rel) {
  const root = noteDirOf(storeDir)
  const raw = String(rel || '').replace(/^[\\/]+/, '')
  if (!raw) throw new Error('要给一个文件名（相对自己的时间/）')
  if (/^[a-zA-Z]:/.test(raw)) throw new Error('只收相对路径：这是自己的目录里的名字')
  const abs = resolve(root, raw)
  if (!inside(root, abs)) throw new Error('不能写到自己的目录外面')
  return { root, abs }
}

const relOf = (root, abs) => abs.slice(root.length + 1).split(sep).join('/')

/** 列：一层，文件和子目录都在（子目录带 /）。 */
export function listNotes(storeDir) {
  const root = noteDirOf(storeDir)
  if (!existsSync(root)) return { dir: root, entries: [] }
  const entries = []
  for (const name of readdirSync(root)) {
    const p = resolve(root, name)
    try {
      const st = statSync(p)
      if (st.isDirectory()) {
        entries.push({ name: name + '/', dir: true, size: 0, mtime: st.mtime })
      } else {
        entries.push({ name, dir: false, size: st.size, mtime: st.mtime })
      }
    } catch {
      /* 读不到的跳过 */
    }
  }
  entries.sort((a, b) => String(a.name).localeCompare(String(b.name)))
  return { dir: root, entries }
}

/** 读一页；没有就是 null。 */
export function readNote(storeDir, rel, maxChars = 200000) {
  const { root, abs } = resolveNote(storeDir, rel)
  if (!existsSync(abs)) return { dir: root, name: relOf(root, abs), text: null }
  const st = statSync(abs)
  if (st.isDirectory()) throw new Error('那是个目录：' + relOf(root, abs))
  const text = readFileSync(abs, 'utf8')
  const cut = text.length > maxChars
  return { dir: root, name: relOf(root, abs), text: cut ? text.slice(0, maxChars) : text, cut, chars: text.length }
}

/** 往后补一段：不覆盖，文件末尾自动留一个空行。 */
export function appendNote(storeDir, rel, text) {
  const { root, abs } = resolveNote(storeDir, rel)
  const body = String(text ?? '')
  if (!body.trim()) throw new Error('要补的内容是空的')
  mkdirSync(root, { recursive: true })
  mkdirSync(resolve(abs, '..'), { recursive: true })
  let prefix = ''
  if (existsSync(abs)) {
    const old = readFileSync(abs, 'utf8')
    if (!old.endsWith('\n')) prefix = '\n'
    if (!old.endsWith('\n\n') && old.trim()) prefix += '\n'
  }
  writeFileSync(abs, prefix + body.replace(/\s+$/, '') + '\n', { encoding: 'utf8', flag: 'a' })
  const st = statSync(abs)
  return { dir: root, name: relOf(root, abs), size: st.size }
}

/** 整篇覆盖。 */
export function writeNote(storeDir, rel, text) {
  const { root, abs } = resolveNote(storeDir, rel)
  const body = String(text ?? '')
  if (!body.trim()) throw new Error('要写的内容是空的')
  mkdirSync(root, { recursive: true })
  mkdirSync(resolve(abs, '..'), { recursive: true })
  writeFileSync(abs, body.replace(/\s+$/, '') + '\n', 'utf8')
  const st = statSync(abs)
  return { dir: root, name: relOf(root, abs), size: st.size }
}
