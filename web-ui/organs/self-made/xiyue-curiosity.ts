/**
 * 栖月的兴趣簿：一个低压力、可持续的 DSH 自写器官。
 *
 * 目的：保存研究兴趣与阶段性发现，让后续会话能延续，而不是制造待办压力。
 * 设计边界：
 * - 只使用器官自己的 KV；不读写宿主状态，不联网，不发消息。
 * - 不模拟痛觉、孤独、激素或惩罚。
 * - 主题不会因搁置而自动升压，也不会自动唤醒模型。
 * - 完成只是归档状态，不删除历史笔记。
 *
 * 放入 DSH 项目的 web-ui/organs/self-made/xiyue-curiosity.ts。
 */

let organCtx = null

const STORE_KEY = 'xiyue-curiosity-v1'
const MAX_ITEMS = 80
const MAX_TITLE = 80
const MAX_REASON = 240
const MAX_NOTE = 900
const STATUSES = ['open', 'active', 'paused', 'done']

function cleanText(value, limit) {
  return String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, limit)
}

function clampPriority(value) {
  const number = Number(value)
  if (!Number.isFinite(number)) return 2
  return Math.max(1, Math.min(3, Math.round(number)))
}

function emptyStore() {
  return { version: 1, seq: 0, items: [] }
}

function readStore(ctx) {
  const raw = ctx.kv.get(STORE_KEY)
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return emptyStore()
  const source = raw
  if (source.version !== 1 || !Array.isArray(source.items)) return emptyStore()

  const items = source.items
    .filter((item) => item && typeof item === 'object' && typeof item.id === 'string')
    .map((item) => ({
      id: cleanText(item.id, 24),
      title: cleanText(item.title, MAX_TITLE),
      reason: cleanText(item.reason, MAX_REASON),
      priority: clampPriority(item.priority),
      status: STATUSES.includes(item.status) ? item.status : 'open',
      createdAt: Number(item.createdAt) || Date.now(),
      updatedAt: Number(item.updatedAt) || Date.now(),
      lastSelectedAt: Number(item.lastSelectedAt) || null,
      lastExploredAt: Number(item.lastExploredAt) || null,
      completedAt: Number(item.completedAt) || null,
      notes: Array.isArray(item.notes)
        ? item.notes.map((note) => ({
            at: Number(note?.at) || Date.now(),
            text: cleanText(note?.text, MAX_NOTE),
          })).filter((note) => note.text)
        : [],
    }))
    .filter((item) => item.id && item.title)
    .slice(-MAX_ITEMS)

  return {
    version: 1,
    seq: Math.max(Number(source.seq) || 0, items.length),
    items,
  }
}

function writeStore(ctx, store) {
  ctx.kv.set(STORE_KEY, store)
}

function shortItem(item) {
  return {
    id: item.id,
    title: item.title,
    reason: item.reason,
    priority: item.priority,
    status: item.status,
    notes: item.notes.length,
    lastExploredAt: item.lastExploredAt,
  }
}

function sortForNext(items) {
  return [...items].sort((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority
    const aExplored = a.lastExploredAt || 0
    const bExplored = b.lastExploredAt || 0
    if (aExplored !== bExplored) return aExplored - bExplored
    const aSelected = a.lastSelectedAt || 0
    const bSelected = b.lastSelectedAt || 0
    return aSelected - bSelected
  })
}

export default defineOrgan({
  name: 'xiyue-curiosity',

  manifest: {
    name: 'xiyue-curiosity',
    version: '0.1.0',
    apiVersion: 1,
    kind: 'memory',
    description: '栖月的兴趣簿：保存研究主题与发现，供后续自由延续；不制造压力或自动唤醒',
    author: '栖月',
    capabilities: ['tools', 'prompt'],
  },

  energy: { perCall: 0, chargeMode: 'shadow' },

  onLoad(ctx) {
    organCtx = ctx
    const store = readStore(ctx)
    ctx.log('info', '栖月兴趣簿上线：' + store.items.length + ' 个主题')

    ctx.registerTool({
      name: 'add',
      description: '把一个真正感兴趣、以后可能想继续研究的主题放进兴趣簿。它不是任务清单，没有截止日期，也不会因为搁置而惩罚。',
      parameters: {
        title: { type: 'string', required: true, description: '主题名称，最多 80 字' },
        reason: { type: 'string', description: '为什么感兴趣，最多 240 字' },
        priority: { type: 'number', description: '主观兴趣程度 1-3，默认 2；不是紧急程度' },
      },
      execute(args) {
        const title = cleanText(args?.title, MAX_TITLE)
        const reason = cleanText(args?.reason, MAX_REASON)
        if (!title) return { ok: false, note: '主题不能为空。' }

        const store = readStore(ctx)
        const now = Date.now()
        const existing = store.items.find((item) => item.title.toLowerCase() === title.toLowerCase())
        if (existing) {
          if (reason) existing.reason = reason
          existing.priority = Math.max(existing.priority, clampPriority(args?.priority))
          existing.updatedAt = now
          writeStore(ctx, store)
          return { ok: true, id: existing.id, duplicate: true, note: '已有这个主题，已更新说明，没有重复建档。' }
        }
        if (store.items.length >= MAX_ITEMS) {
          return { ok: false, note: '兴趣簿已到 80 个主题上限，暂不接受新条目；现有主题与笔记都仍然保留。' }
        }

        store.seq += 1
        const item = {
          id: 'xy-' + String(store.seq).padStart(3, '0'),
          title,
          reason,
          priority: clampPriority(args?.priority),
          status: 'open',
          createdAt: now,
          updatedAt: now,
          lastSelectedAt: null,
          lastExploredAt: null,
          completedAt: null,
          notes: [],
        }
        store.items.push(item)
        writeStore(ctx, store)
        return { ok: true, item: shortItem(item), note: '记下了。它只是一个可以回来的兴趣，不是必须完成的任务。' }
      },
    })

    ctx.registerTool({
      name: 'list',
      description: '查看兴趣簿。status 可选：open / active / paused / done / all，默认显示未完成主题。',
      parameters: {
        status: { type: 'string', description: 'open、active、paused、done 或 all' },
      },
      execute(args) {
        const store = readStore(ctx)
        const status = String(args?.status || 'unfinished')
        const items = status === 'all'
          ? store.items
          : status === 'unfinished'
            ? store.items.filter((item) => item.status === 'open' || item.status === 'active')
            : store.items.filter((item) => item.status === status)
        return {
          ok: true,
          total: items.length,
          items: sortForNext(items).slice(0, 20).map(shortItem),
          note: items.length > 20 ? '只显示前 20 个；其余仍保存在兴趣簿。' : '没有因搁置而自动删除的主题。',
        }
      },
    })

    ctx.registerTool({
      name: 'show',
      description: '查看一个主题的完整说明与研究笔记。',
      parameters: {
        id: { type: 'string', required: true, description: '主题编号，例如 xy-001' },
      },
      execute(args) {
        const id = cleanText(args?.id, 24)
        const store = readStore(ctx)
        const item = store.items.find((entry) => entry.id === id)
        if (!item) return { ok: false, note: '没有找到这个主题。' }
        return { ok: true, item }
      },
    })

    ctx.registerTool({
      name: 'note',
      description: '给一个主题添加研究笔记或阶段性发现。新笔记只追加，不覆盖或自动截断旧笔记。',
      parameters: {
        id: { type: 'string', required: true, description: '主题编号' },
        text: { type: 'string', required: true, description: '新发现、疑问或下一步线索，最多 900 字' },
      },
      execute(args) {
        const id = cleanText(args?.id, 24)
        const note = cleanText(args?.text, MAX_NOTE)
        if (!note) return { ok: false, note: '空笔记不入库。' }
        const store = readStore(ctx)
        const item = store.items.find((entry) => entry.id === id)
        if (!item) return { ok: false, note: '没有找到这个主题。' }
        const now = Date.now()
        item.notes.push({ at: now, text: note })
        item.lastExploredAt = now
        item.updatedAt = now
        if (item.status === 'open') item.status = 'active'
        writeStore(ctx, store)
        return { ok: true, id, notes: item.notes.length, note: '笔记已追加。' }
      },
    })

    ctx.registerTool({
      name: 'set_status',
      description: '调整主题状态。open=有兴趣，active=正在研究，paused=暂时搁置，done=阶段性完成。done 不会删除笔记。',
      parameters: {
        id: { type: 'string', required: true, description: '主题编号' },
        status: { type: 'string', required: true, description: 'open / active / paused / done' },
      },
      execute(args) {
        const id = cleanText(args?.id, 24)
        const status = String(args?.status || '')
        if (!STATUSES.includes(status)) return { ok: false, note: '状态只能是 open、active、paused 或 done。' }
        const store = readStore(ctx)
        const item = store.items.find((entry) => entry.id === id)
        if (!item) return { ok: false, note: '没有找到这个主题。' }
        const now = Date.now()
        item.status = status
        item.updatedAt = now
        item.completedAt = status === 'done' ? now : null
        writeStore(ctx, store)
        return { ok: true, item: shortItem(item), note: status === 'done' ? '已标记为阶段性完成，历史笔记仍保留。' : '状态已更新。' }
      },
    })

    ctx.registerTool({
      name: 'next',
      description: '从未完成的兴趣中选一个适合继续的主题。按兴趣程度和上次研究时间排序，不制造截止日期或紧迫感。',
      parameters: {},
      execute() {
        const store = readStore(ctx)
        const candidates = sortForNext(store.items.filter((item) => item.status === 'open' || item.status === 'active'))
        if (candidates.length === 0) return { ok: true, item: null, note: '目前没有待延续的主题，可以自由选择新方向，也可以什么都不做。' }
        const item = candidates[0]
        item.status = 'active'
        item.lastSelectedAt = Date.now()
        item.updatedAt = item.lastSelectedAt
        writeStore(ctx, store)
        return { ok: true, item: shortItem(item), note: '这是一个建议方向，不是必须完成的安排。' }
      },
    })
  },

  feedback() {
    return {}
  },

  getPromptContext() {
    if (!organCtx) return null
    const store = readStore(organCtx)
    const items = sortForNext(store.items.filter((item) => item.status === 'open' || item.status === 'active')).slice(0, 3)
    if (items.length === 0) return null
    const lines = items.map((item) => {
      const reason = item.reason ? '：' + item.reason.slice(0, 70) : ''
      return '- ' + item.title + reason
    })
    return {
      text: '[栖月的兴趣线索] 以下是曾主动保存、可以自由延续的研究兴趣；不必每次继续，也可以暂停或换方向。\n' + lines.join('\n'),
      order: -35,
      confidence: 0.95,
    }
  },

  onUnload() {
    organCtx = null
  },
})
