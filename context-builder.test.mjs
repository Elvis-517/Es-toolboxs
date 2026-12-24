import assert from 'node:assert/strict'
import { buildManagedMessages, messagesTokens, estimateTokens } from './server.mjs'

const settings = {
  providerId: 'deepseek',
  providerName: 'DeepSeek',
  baseUrl: 'https://api.deepseek.com',
  model: 'deepseek-v4-pro',
  userName: 'Alice',
}
const options = { responseLengthMode: 'auto', deepThink: false, webSearch: false }

function repeated(label, approxTokens) {
  return Array.from({ length: Math.max(1, Math.ceil(approxTokens / 10)) }, (_, index) => `${label}${index} character relation event state conflict foreshadowing`).join('. ')
}

function pair(turn, userTokens = 120, assistantTokens = 220) {
  return [
    { role: 'user', content: repeated(`user-${turn}`, userTokens) },
    { role: 'assistant', content: repeated(`assistant-${turn}`, assistantTokens) },
  ]
}

function transcript(pairCount, userTokens = 120, assistantTokens = 220, currentTokens = 80) {
  const messages = []
  for (let index = 0; index < pairCount; index += 1) messages.push(...pair(index, userTokens, assistantTokens))
  messages.push({ role: 'user', content: repeated('current-user-request', currentTokens) })
  return messages
}

function assertCurrentUserPreserved(source, managed) {
  const current = [...source].reverse().find((message) => message.role === 'user')
  assert.ok(current, 'source has current user')
  assert.ok(managed.messages.some((message) => message.role === 'user' && message.content === current.content), 'current user content is preserved exactly')
}

{
  const messages = transcript(9, 110, 190, 60)
  assert.ok(messagesTokens(messages) < 6000, 'scenario A setup is short')
  const managed = buildManagedMessages(messages, options, settings.model, settings, settings.baseUrl)
  assert.equal(managed.diagnostics.compressionTriggered, false, 'A: short context should stay full')
  assert.equal(managed.messages.length, messages.length + 1, 'A: metadata is injected without compressing')
  assertCurrentUserPreserved(messages, managed)
}

{
  const messages = transcript(30, 900, 1800, 120)
  assert.ok(messagesTokens(messages) > 40000, 'scenario B setup is 40k+ tokens')
  const managed = buildManagedMessages(messages, options, settings.model, settings, settings.baseUrl)
  assert.equal(managed.diagnostics.compressionTriggered, true, 'B: long context compresses')
  assert.ok(managed.diagnostics.targetInputBudget >= 8192, 'B: has economical target budget')
  assert.ok(managed.diagnostics.managedTokens > 7600, 'B: no longer artificially capped at old 5k-7k range')
  assert.ok(managed.diagnostics.managedTokens < messagesTokens(messages), 'B: does not resend full 40k+ history')
  assertCurrentUserPreserved(messages, managed)
}

{
  const tinySettings = { ...settings, contextTargetTokens: 7000 }
  const messages = transcript(24, 900, 2000, 900)
  const managed = buildManagedMessages(messages, options, 'deepseek-8k', tinySettings, settings.baseUrl)
  assert.equal(managed.diagnostics.compressionTriggered, true, 'C: over-window context compresses')
  assert.ok(managed.diagnostics.managedTokens <= managed.diagnostics.hardMaxInputBudget, 'C: respects hard max')
  assertCurrentUserPreserved(messages, managed)
  assert.ok(Array.isArray(managed.diagnostics.truncatedMessages), 'C: truncations are diagnosed if needed')
}

{
  const doc = { role: 'system', content: `User uploaded document snippets.\n[Document: spec.md | Type: md | Chunk: 1]\n${repeated('document', 5000)}` }
  const messages = [doc, ...transcript(24, 700, 1500, 90)]
  const managed = buildManagedMessages(messages, options, settings.model, settings, settings.baseUrl)
  assert.notEqual(managed.diagnostics.mode, 'passthrough', 'D: document system context is budgeted, not passthrough')
  assert.ok(managed.diagnostics.documentTokens > 0, 'D: document tokens are diagnosed')
  assertCurrentUserPreserved(messages, managed)
}

{
  const history = transcript(24, 650, 1400, 90)
  const currentIndex = history.length - 1
  const messages = [
    ...history,
    { role: 'assistant', content: '', tool_calls: [{ id: 'call-1', type: 'function', function: { name: 'web_search', arguments: JSON.stringify({ query: 'test query' }) } }] },
    { role: 'tool', tool_call_id: 'call-1', content: JSON.stringify({ query: 'test query', sources: [{ title: 'A', url: 'https://example.com', text: repeated('tool-source', 5000) }] }) },
    { role: 'system', content: 'Use only tool sources and cite them.' },
  ]
  assert.equal(messages[currentIndex].role, 'user', 'E setup keeps current user before tool protocol tail')
  const managed = buildManagedMessages(messages, options, settings.model, settings, settings.baseUrl)
  assert.notEqual(managed.diagnostics.mode, 'passthrough', 'E: web tool messages are budgeted, not passthrough')
  assert.ok(managed.diagnostics.toolTokens > 0, 'E: tool tokens are diagnosed')
  const tailRoles = managed.messages.slice(-4).map((message) => message.role).join(',')
  assert.equal(tailRoles, 'user,assistant,tool,system', 'E: tool protocol tail order is preserved')
  assert.ok(managed.messages.some((message) => message.role === 'user' && message.content === messages[currentIndex].content), 'E: current user is preserved exactly')
}

assert.ok(estimateTokens('\u4f60\u597d\u4e16\u754c') >= 4, 'CJK token estimate counts Chinese characters')
console.log('context-builder tests passed')
