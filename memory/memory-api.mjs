import { MemoryService } from './memory-service.mjs'
const service = new MemoryService()
const reply = (res, status, body) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(body)) }
async function body(req) { let text = ''; for await (const part of req) text += part; return text ? JSON.parse(text) : {} }
export async function handleMemoryApi(req, res, pathname) {
  try {
    const parts = pathname.slice('/api/memory'.length).split('/').filter(Boolean)
    if (req.method === 'GET' && !parts.length) return reply(res, 200, { memories: service.list(Object.fromEntries(new URL(req.url, 'http://localhost').searchParams)) })
    if (req.method === 'POST' && !parts.length) return reply(res, 201, { memory: service.create(await body(req)) })
    if (parts[1] === 'versions' && req.method === 'GET') return reply(res, 200, { versions: service.versions(parts[0]) })
    if (parts[1] === 'invalidate' && req.method === 'POST') { const memory = service.invalidate(parts[0]); return reply(res, memory ? 200 : 404, memory ? { memory } : { error: 'memory not found' }) }
    if (parts.length === 1 && req.method === 'GET') { const memory = service.get(parts[0]); return reply(res, memory ? 200 : 404, memory ? { memory } : { error: 'memory not found' }) }
    if (parts.length === 1 && req.method === 'PATCH') { const memory = service.update(parts[0], await body(req)); return reply(res, memory ? 200 : 404, memory ? { memory } : { error: 'memory not found' }) }
    reply(res, 404, { error: 'memory route not found' })
  } catch (error) { reply(res, 400, { error: error instanceof Error ? error.message : 'memory api failed' }) }
}
