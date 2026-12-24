import { mkdirSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const MEMORY_SPACE_TYPES = ['global', 'learning', 'project', 'creative']
const moduleRoot = dirname(fileURLToPath(import.meta.url))
const defaultDatabasePath = join(moduleRoot, '..', 'user-data', 'memory', 'universal-memory.sqlite')
const now = () => new Date().toISOString()
const parseMetadata = (value) => { try { return value ? JSON.parse(value) : {} } catch { return {} } }

function normalizeSpaceType(value) {
  const type = String(value || '').toLowerCase()
  if (!MEMORY_SPACE_TYPES.includes(type)) throw new Error('memory spaceType must be global, learning, project, or creative')
  return type
}
function normalizeSource(value) {
  const source = String(value || 'ai_inferred')
  if (!['user_explicit', 'ai_inferred', 'candidate', 'imported'].includes(source)) throw new Error('invalid memory source')
  return source
}
function normalizeConfidence(value) {
  const confidence = Number(value ?? 0.5)
  if (!Number.isFinite(confidence) || confidence < 0 || confidence > 1) throw new Error('confidence must be between 0 and 1')
  return confidence
}
function toMemory(row) {
  if (!row) return null
  return { id: row.id, spaceType: row.space_type, spaceId: row.space_id, kind: row.kind, content: row.content, source: row.source, confidence: row.confidence, status: row.status, confirmedByUser: Boolean(row.confirmed_by_user), createdAt: row.created_at, updatedAt: row.updated_at, invalidatedAt: row.invalidated_at, version: row.version, supersedesId: row.supersedes_id, metadata: parseMetadata(row.metadata_json) }
}

export class MemoryService {
  constructor(databasePath = defaultDatabasePath) {
    mkdirSync(dirname(databasePath), { recursive: true })
    this.databasePath = databasePath
    this.db = new DatabaseSync(databasePath)
    this.db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;')
    this.db.exec(`CREATE TABLE IF NOT EXISTS memories (id TEXT PRIMARY KEY, space_type TEXT NOT NULL, space_id TEXT NOT NULL DEFAULT '', kind TEXT NOT NULL DEFAULT 'fact', content TEXT NOT NULL, source TEXT NOT NULL, confidence REAL NOT NULL, status TEXT NOT NULL DEFAULT 'active', confirmed_by_user INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, invalidated_at TEXT, version INTEGER NOT NULL DEFAULT 1, supersedes_id TEXT, metadata_json TEXT NOT NULL DEFAULT '{}', FOREIGN KEY (supersedes_id) REFERENCES memories(id)); CREATE INDEX IF NOT EXISTS idx_memories_space_status ON memories(space_type, space_id, status, updated_at DESC); CREATE TABLE IF NOT EXISTS memory_versions (id INTEGER PRIMARY KEY AUTOINCREMENT, memory_id TEXT NOT NULL, version INTEGER NOT NULL, action TEXT NOT NULL, snapshot_json TEXT NOT NULL, created_at TEXT NOT NULL, FOREIGN KEY (memory_id) REFERENCES memories(id)); CREATE INDEX IF NOT EXISTS idx_memory_versions_memory ON memory_versions(memory_id, version DESC);`)
  }
  close() { this.db.close() }
  snapshot(memory, action) { this.db.prepare('INSERT INTO memory_versions (memory_id, version, action, snapshot_json, created_at) VALUES (?, ?, ?, ?, ?)').run(memory.id, memory.version, action, JSON.stringify(memory), now()) }
  create(input) {
    const content = String(input?.content || '').trim()
    if (!content) throw new Error('memory content is required')
    const createdAt = now()
    const memory = { id: input?.id || crypto.randomUUID(), spaceType: normalizeSpaceType(input?.spaceType), spaceId: String(input?.spaceId || ''), kind: String(input?.kind || 'fact').trim() || 'fact', content, source: normalizeSource(input?.source), confidence: normalizeConfidence(input?.confidence), status: input?.status === 'candidate' ? 'candidate' : 'active', confirmedByUser: Boolean(input?.confirmedByUser), createdAt, updatedAt: createdAt, invalidatedAt: null, version: 1, supersedesId: input?.supersedesId || null, metadata: input?.metadata && typeof input.metadata === 'object' ? input.metadata : {} }
    this.db.prepare('INSERT INTO memories (id, space_type, space_id, kind, content, source, confidence, status, confirmed_by_user, created_at, updated_at, invalidated_at, version, supersedes_id, metadata_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(memory.id, memory.spaceType, memory.spaceId, memory.kind, memory.content, memory.source, memory.confidence, memory.status, Number(memory.confirmedByUser), memory.createdAt, memory.updatedAt, memory.invalidatedAt, memory.version, memory.supersedesId, JSON.stringify(memory.metadata))
    this.snapshot(memory, 'created'); return memory
  }
  get(id) { return toMemory(this.db.prepare('SELECT * FROM memories WHERE id = ?').get(id)) }
  list(filters = {}) {
    const where = []; const values = []
    if (filters.spaceType) { where.push('space_type = ?'); values.push(normalizeSpaceType(filters.spaceType)) }
    if (filters.spaceId !== undefined) { where.push('space_id = ?'); values.push(String(filters.spaceId)) }
    if (filters.status) { where.push('status = ?'); values.push(String(filters.status)) }
    const limit = Math.min(200, Math.max(1, Number(filters.limit || 100)))
    return this.db.prepare(`SELECT * FROM memories ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY updated_at DESC LIMIT ?`).all(...values, limit).map(toMemory)
  }
  update(id, patch) {
    const current = this.get(id); if (!current) return null
    const next = { ...current, spaceType: patch.spaceType === undefined ? current.spaceType : normalizeSpaceType(patch.spaceType), spaceId: patch.spaceId === undefined ? current.spaceId : String(patch.spaceId), kind: patch.kind === undefined ? current.kind : String(patch.kind || '').trim(), content: patch.content === undefined ? current.content : String(patch.content || '').trim(), source: patch.source === undefined ? current.source : normalizeSource(patch.source), confidence: patch.confidence === undefined ? current.confidence : normalizeConfidence(patch.confidence), status: patch.status === undefined ? current.status : String(patch.status), confirmedByUser: patch.confirmedByUser === undefined ? current.confirmedByUser : Boolean(patch.confirmedByUser), metadata: patch.metadata === undefined ? current.metadata : (patch.metadata && typeof patch.metadata === 'object' ? patch.metadata : {}), updatedAt: now(), version: current.version + 1 }
    if (!next.content) throw new Error('memory content is required')
    this.db.prepare('UPDATE memories SET space_type=?, space_id=?, kind=?, content=?, source=?, confidence=?, status=?, confirmed_by_user=?, updated_at=?, version=?, metadata_json=? WHERE id=?').run(next.spaceType, next.spaceId, next.kind, next.content, next.source, next.confidence, next.status, Number(next.confirmedByUser), next.updatedAt, next.version, JSON.stringify(next.metadata), id)
    this.snapshot(next, 'updated'); return next
  }
  invalidate(id) {
    const current = this.get(id); if (!current) return null
    const invalidatedAt = now(); const next = { ...current, status: 'invalidated', invalidatedAt, updatedAt: invalidatedAt, version: current.version + 1 }
    this.db.prepare('UPDATE memories SET status=?, invalidated_at=?, updated_at=?, version=? WHERE id=?').run(next.status, next.invalidatedAt, next.updatedAt, next.version, id)
    this.snapshot(next, 'invalidated'); return next
  }
  versions(id) { return this.db.prepare('SELECT version, action, snapshot_json, created_at FROM memory_versions WHERE memory_id = ? ORDER BY version DESC, id DESC').all(id).map((row) => ({ version: row.version, action: row.action, createdAt: row.created_at, memory: parseMetadata(row.snapshot_json) })) }
}
