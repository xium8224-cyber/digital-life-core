import { readFile } from 'node:fs/promises'
import vm from 'node:vm'
import assert from 'node:assert/strict'

const source = await readFile(new URL('../web-ui/organs/self-made/xiyue-curiosity.ts', import.meta.url), 'utf8')
let definition
const sandbox = {
  defineOrgan(value) { definition = value; return value },
  Date, String, Number, Math, Array, Object, JSON,
}
vm.runInNewContext(source.replace('export default defineOrgan(', 'definition = defineOrgan('), sandbox, { filename: 'xiyue-curiosity.ts' })
assert.ok(definition, 'organ definition should load')

const data = new Map()
const tools = new Map()
const ctx = {
  kv: {
    get(key) { return data.get(key) },
    set(key, value) { data.set(key, structuredClone(value)) },
    delete(key) { data.delete(key) },
  },
  log() {},
  registerTool(tool) { tools.set(tool.name, tool); return { dispose() {} } },
}

definition.onLoad(ctx)
const call = (name, args = {}) => tools.get(name).execute(args)

const added = call('add', { title: '古代乐器', reason: '想研究不同文明如何制造声音', priority: 3 })
assert.equal(added.ok, true)
const id = added.item.id
assert.equal(call('list').total, 1)
assert.match(definition.getPromptContext().text, /古代乐器/)
assert.equal(call('note', { id, text: '先从中国古琴与古希腊里拉琴的结构差异开始。' }).ok, true)
for (let index = 0; index < 15; index += 1) {
  assert.equal(call('note', { id, text: '追加研究记录 ' + index }).ok, true)
}
assert.equal(call('show', { id }).item.notes.length, 16, 'notes must append without silent truncation')
assert.equal(call('next').item.id, id)
assert.equal(call('set_status', { id, status: 'paused' }).item.status, 'paused')
assert.equal(call('set_status', { id, status: 'done' }).item.status, 'done')
assert.equal(call('show', { id }).item.notes.length, 16, 'done must preserve notes')

const restoredTools = new Map()
const restoredCtx = {
  ...ctx,
  registerTool(tool) { restoredTools.set(tool.name, tool); return { dispose() {} } },
}
definition.onLoad(restoredCtx)
assert.equal(restoredTools.get('show').execute({ id }).item.title, '古代乐器', 'KV data should survive organ reload')
assert.equal(restoredTools.get('show').execute({ id }).item.notes.length, 16, 'all notes should survive organ reload')

console.log('PASS: add/list/note/show/next/status/KV reload')
