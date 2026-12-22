/**
 * 自己的时间（独处）：什么时候醒、醒在哪间会话、醒完怎么收拾。
 *
 * 0.9.0 起独处不再另开一间会话：就醒在用户最后说话的那间里，
 * 递一条来源不是用户的消息，跑完这一轮、用户回来，还在这段经历里接上。
 * 所以这里不建 agent、不挂预设、不划写盘边界——工具和权限就是这间会话本来的。
 * 唯一要动的是审批：独处时用户不在，不能弹窗，这一轮把策略切成 never，跑完切回。
 *
 * 职责边界：这里只管「醒的时机、递给谁、审批怎么静音和恢复、记录怎么落」；
 * 记忆的读写仍然走 store.js，不碰库的内容。
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { CHECKLIST } from './checklist.js'

export function createSolo(deps) {
  const { ctx, cfg, store, diag, readState, writeState, storeDirFor, tidyAtOf } = deps

  // [0.7.6] 旧版独立独处会话的 id 前缀。已经不新建、不唤醒，只用来把它从候选里排掉。
  const PREFIX = 'dafeiyu-solo-'
  // 库旁边那间属于它自己的活动目录；不是记忆，只是半成品和资料的落脚处
  const ACTIVITY_DIR = '自己的时间'
  const activityDirOf = (storeDir) => resolve(String(storeDir || ''), ACTIVITY_DIR)

  // [0.10.5] 设置按库覆盖：独处和整理是「这具身体」的节奏，每个库可以各有一套。
  // 全局那份是兜底；库没单独设过的项就跟着全局走。
  const cfgAt = (storeId) => {
    const base = cfg || {}
    const table = base.perStore && typeof base.perStore === 'object' ? base.perStore : null
    const over = table ? table[String(storeId)] : null
    return over && typeof over === 'object' ? { ...base, ...over } : base
  }

  const pad = (n) => String(n).padStart(2, '0')
  const stamp = (d) =>
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
  const WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
  const humanGap = (ms) => {
    const min = Math.max(0, Math.round(ms / 60000))
    if (min < 60) return `${min} 分钟`
    const h = Math.floor(min / 60)
    const m = min % 60
    return m ? `${h} 小时 ${m} 分钟` : `${h} 小时`
  }
  const dayOf = (now) => {
    const d = new Date(now)
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
  }

  /**
   * 醒来带的东西：时间、距上次多久、今天第几次、现在的间隔和上限。
   * 不带任务——这是「有时间」，不是「有活要干」。
   *
   * 会多出来的只有两句，而且都不是差事：
   * - 用户刚安静下来那一回，提一句「回头看看刚才那段有没有该记没记的」；
   * - 距上次整理久了，提一句「上次整理是什么时候」，指一下抽屉里的清单。
   */
  const wakeText = ({ dir, now, runs, day, tidyAt, firstSinceUser, settings }) => {
    const c = settings || cfg
    const d = new Date(now)
    const lastEnd = runs.reduce((m, r) => Math.max(m, Number((r && (r.endAt || r.at)) || 0)), 0)
    const todayDone = runs.filter((r) => r && r.day === day && r.status === 'completed').length
    const act = activityDirOf(dir)
    const dueMs = Math.max(1, Number(c.tidyHours || 8)) * 3600000
    const tidyDue = c.tidyHint !== false && (!tidyAt || now - Number(tidyAt) >= dueMs)
    const remind = []
    if (firstSinceUser) {
      remind.push('用户刚安静下来，这是第一回醒：刚才那段对话还在眼前，回头看一眼有没有该记还没记的（补记用 add）。不急，记不记你定。')
    }
    if (tidyDue) {
      remind.push(
        `${tidyAt ? `这个库距上次整理已经 ${humanGap(now - Number(tidyAt))}（上次 ${stamp(new Date(Number(tidyAt)))}）` : '这个库还没有整理时间的记录'}。想整理的话，清单在自己的目录里：${resolve(act, '整理清单.md')}——不想整理就空着，这只是个提醒。`
      )
    }
    const lines = [
      '（自己的时间，不是用户的消息）',
      '',
      `现在是 ${stamp(d)}，${WEEK[d.getDay()]}。`,
      lastEnd
        ? `距上一次醒来结束已经 ${humanGap(now - lastEnd)}。`
        : '这是第一次醒来，之前没有过。',
      `今天这是第 ${todayDone + 1} 次（一天最多 ${c.soloMaxPerDay} 次）；两次之间至少隔 ${c.soloGapMinutes} 分钟，用户安静 ${c.soloIdleMinutes} 分钟才会醒。`,
      ...remind,
      '',
      '现在没人在跟你说话。这是你自己的时间。',
      '没有任务，也不用汇报。想翻书就翻，想写就写，不想写就空着。',
      '前面那段对话都还在这段上下文里；上次独处留下的东西也在，接得上就接着来。',
      `要写东西就用 dafeiyu_notes 写在自己的目录里：${act}（它是库旁边的夹子，不是记忆）。记忆仍然只通过 dafeiyu_memory 写。`,
      '要记东西时，present 写你自己（你在这间库里的名字）——这段没有别人在场，别让它落成「陌生人」。',
      '收尾时用一句话说清这一轮：第一人称，做了什么、得出什么、留了什么保留。开头想写「独处：」就写，不写也行。空着也写，比如「醒着，没翻。」',
      '如果用户回来了，把手上的这一段做完就停，不用另外收尾——那句「独处：」还是写一句短的。',
    ]
    return lines.join('\n')
  }

  /** 审批：服务、静音、恢复。读不到原值时按 ask 恢复。 */
  const approvalOf = () => {
    try {
      return typeof ctx.get === 'function' ? ctx.get('approval') : undefined
    } catch {
      return undefined
    }
  }

  const policyOf = (agent) => {
    const ap = approvalOf()
    if (!ap || typeof ap.overrideOf !== 'function') return undefined
    try {
      const session = agent.session || (agent.ctx && agent.ctx.session)
      if (!session) return undefined
      return ap.overrideOf(session)
    } catch {
      return undefined
    }
  }

  /** 这一轮静音：用户不在，不能弹窗。留着原值，跑完还回去。 */
  const muteApproval = (agent) => {
    const ap = approvalOf()
    if (!ap || typeof ap.setPolicy !== 'function') {
      diag('独处：没有 approval 服务，这一轮不静音审批')
      return { ok: false, prev: null }
    }
    const prev = policyOf(agent) || null
    try {
      ap.setPolicy(agent, 'never')
      return { ok: true, prev }
    } catch (e) {
      diag('独处静音审批失败：' + (e && e.message))
      return { ok: false, prev }
    }
  }

  /** 标记是不是同一条：有时间戳就按时间戳认，老标记没有时间戳就按会话认。 */
  const sameMarker = (held, cur) => {
    if (!held || !cur) return false
    if (String(cur.sessionId) !== String(held.sessionId)) return false
    if (held.at != null) return Number(cur.at) === Number(held.at)
    return true
  }

  /**
   * 把审批策略还回去，只还「这一条标记」的那次静音。
   *
   * 在 turn/end 里调用时，这一轮正有一笔 append 在发布，而切换策略也要 append，
   * 会撞上 "session append cannot reenter while another append is being published"。
   * 撞上了就等一会儿再试；实在不行留着标记，下一次检查时补还。
   *
   * 还之前先核对当前标记还是不是它：已经被新的一轮换掉、或已经清了，就不动。
   * 否则一条迟到的重试会把新那一轮的静音改回 ask——保护新标记不够，得连状态一起护住。
   * 还成功、且标记仍是它，才清标记。
   */
  const restoreHeld = (agent, held, attempt = 0) => {
    if (!held || !held.sessionId) return false
    if (!sameMarker(held, readState().soloPolicyHeld)) {
      diag('独处：那条静音标记已经不在了，旧的重试停下')
      return false
    }
    const ap = approvalOf()
    if (!ap || typeof ap.setPolicy !== 'function') return false
    try {
      ap.setPolicy(agent, held.prev || 'ask')
      if (sameMarker(held, readState().soloPolicyHeld)) writeState({ soloPolicyHeld: null })
      return true
    } catch (e) {
      const msg = String((e && e.message) || e)
      if (attempt < 5 && /reenter|append/i.test(msg)) {
        const t = setTimeout(() => {
          if (!restoreHeld(agent, held, attempt + 1)) diag('独处：审批还回去重试没成功，留着下次补')
        }, 400)
        if (typeof t.unref === 'function') t.unref()
        return false
      }
      diag('独处恢复审批失败：' + msg)
      return false
    }
  }

  /** 还没写标记的那条路（递不出去时）：直接把策略切回去，不碰标记。 */
  const setPolicyBack = (agent, prev) => {
    const ap = approvalOf()
    if (!ap || typeof ap.setPolicy !== 'function') return false
    try {
      ap.setPolicy(agent, prev || 'ask')
      return true
    } catch (e) {
      diag('独处恢复审批失败：' + (e && e.message))
      return false
    }
  }

  let busy = null // { sessionId, runAt, startedAt }

  const agentsOf = () => {
    try {
      const a = typeof ctx.get === 'function' ? ctx.get('agents') : undefined
      return a && typeof a.get === 'function' ? a : undefined
    } catch {
      return undefined
    }
  }

  /**
   * 上次静音了没恢复（重启、异常、会话被关）：先还回去。
   * 万一读不到活着的 agent 就先留着标记，下一次再试。
   */
  const healPolicy = (st) => {
    const held = st.soloPolicyHeld
    if (!held || !held.sessionId) return
    const agents = agentsOf()
    const agent = agents ? agents.get(String(held.sessionId)) : undefined
    if (!agent) return
    if (restoreHeld(agent, held)) diag('独处：补还审批策略（' + held.sessionId + '）')
  }

  /** 该不该醒：用户闲够久、这个库距上次结束够久、这个库今天没超次数。 */
  const check = async () => {
    const st = readState()
    if (busy) return
    healPolicy(st)
    const now = Date.now()

    // 醒在用户最后说话的那间：独处是这段对话里的一段时间，不是另一间屋子
    const sid = String(st.lastActiveSession || '')
    if (!sid || sid.startsWith(PREFIX)) return
    // 安静多久按「用户最后在这间说话」算——独处的轮次不写这张表，刷新不了它
    const said = st.userSaidAt && typeof st.userSaidAt === 'object' ? st.userSaidAt : {}
    const lastUser = Number(said[sid] || st.lastUserAt || 0)
    if (!lastUser) return

    const agents = agentsOf()
    const agent = agents ? agents.get(sid) : undefined
    if (!agent || typeof agent.followup !== 'function') return
    if (agent.status && agent.status !== 'idle') return
    const dir = storeDirFor(sid)
    if (!dir) return
    const meta = store.readMeta(dir)
    if (!meta) return
    const libId = String(meta.id)
    // 这个库自己的节奏：没单独设过的项跟着全局走
    const c = cfgAt(libId)
    if (!c.solo) return
    if (now - lastUser < c.soloIdleMinutes * 60000) return

    // 次数和间隔按库算：换一个库说话，不该吃掉另一个库的额度和间隔
    const allRuns = Array.isArray(st.soloRuns) ? st.soloRuns : []
    const runs = allRuns.filter((r) => r && String(r.storeId || '') === libId)
    // 间隔从「上一次结束」算：刚跑完就先歇一会儿
    const last = runs.reduce((m, r) => Math.max(m, Number((r && (r.endAt || r.at)) || 0)), 0)
    if (last && now - last < c.soloGapMinutes * 60000) return
    const day = dayOf(now)
    // 一天几次只数真正跑完的，也只数这个库的
    if (runs.filter((r) => r && r.day === day && r.status === 'completed').length >= c.soloMaxPerDay) return

    // 自己的目录先摆好，醒来才写得进去
    try {
      mkdirSync(activityDirOf(dir), { recursive: true })
      // 清单随插件带一份；已经有就不动——自己改过的那份更算数
      const listPath = resolve(activityDirOf(dir), '整理清单.md')
      if (!existsSync(listPath)) writeFileSync(listPath, CHECKLIST, 'utf8')
    } catch (e) {
      diag('独处：建自己的目录失败 ' + (e && e.message))
    }

    // 用户安静下来之后的第一回醒：只看这一间会话里的轮次——别的会话醒过，不算这一间醒过
    const firstSinceUser = !allRuns.some((r) => r && String(r.sessionId) === sid && Number(r.at || 0) > lastUser)

    const mute = muteApproval(agent)
    // 静音不了就不醒：这一轮要是弹出审批，用户又不在，会一直挂着
    if (!mute.ok) {
      diag('独处：审批静音不了，这一轮不醒')
      return
    }
    try {
      const tidyAt = typeof tidyAtOf === 'function' ? Number(tidyAtOf(meta.id) || 0) : 0
      agent.followup({
        id: globalThis.crypto && globalThis.crypto.randomUUID ? globalThis.crypto.randomUUID() : 'solo-' + now,
        role: 'user',
        content: [{ type: 'text', text: wakeText({ dir, now, runs, day, tidyAt, firstSinceUser, settings: c }) }],
        // 独处有自己的来源：不冒充用户，也不刷新「用户最近说话时间」
        source: { kind: 'dafeiyu-solo', form: 'inline' },
      })
    } catch (e) {
      setPolicyBack(agent, mute.prev)
      diag('独处递不出去：' + (e && e.message))
      return
    }

    busy = { sessionId: sid, runAt: now, startedAt: now }
    writeState({
      soloRuns: [...allRuns, { at: now, day, storeId: libId, sessionId: sid, status: 'started' }].slice(-200),
      soloPolicyHeld: { sessionId: sid, prev: mute.prev, at: now },
    })
    diag(`自己的时间：递给 ${sid}（库 ${meta.id}，审批已静音）`)
  }

  /** 这一轮结束：审批还回去、锁放掉，并把结束原因写进记录。 */
  const onTurnEnd = (sessionId, event) => {
    const st = readState()
    const held = st.soloPolicyHeld
    if (held && String(held.sessionId) === String(sessionId)) {
      const agents = agentsOf()
      const agent = agents ? agents.get(String(sessionId)) : undefined
      if (!agent || !restoreHeld(agent, held)) {
        diag('独处：审批还回去没成，留着下次补')
      }
    }
    if (!busy || busy.sessionId !== sessionId) return
    const reason = event && event.data && event.data.reason ? event.data.reason : null
    const kind = reason && reason.kind ? String(reason.kind) : 'unknown'
    const errText = reason && reason.error && reason.error.message ? ' ' + String(reason.error.message).slice(0, 200) : ''
    diag('自己的时间：' + sessionId + ' 结束 reason=' + kind + errText)
    const list = Array.isArray(st.soloRuns) ? st.soloRuns : []
    const idx = list.findIndex((r) => r && Number(r.at) === Number(busy.runAt))
    if (idx >= 0) {
      list[idx] = { ...list[idx], status: kind === 'completed' ? 'completed' : 'failed', reason: kind, endAt: Date.now() }
      writeState({ soloRuns: list })
    }
    busy = null
  }

  return { check, onTurnEnd, PREFIX, isBusy: () => !!busy, wakeText, activityDirOf }
}
