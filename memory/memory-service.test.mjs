import assert from 'node:assert/strict'
import { existsSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { MemoryService } from './memory-service.mjs'
const path = join(tmpdir(), `memory-${process.pid}.sqlite`)
for (const suffix of ['', '-wal', '-shm']) if (existsSync(path + suffix)) rmSync(path + suffix)
const service = new MemoryService(path)
const memory = service.create({ spaceType: 'creative', spaceId: 'novel-a', content: '林月是主角。', source: 'user_explicit', confidence: 1 })
assert.equal(service.list({ spaceType: 'creative', spaceId: 'novel-a' }).length, 1)
assert.equal(service.update(memory.id, { content: '林月是调查记者。' }).version, 2)
assert.equal(service.versions(memory.id).length, 2)
assert.equal(service.invalidate(memory.id).status, 'invalidated')
service.close(); for (const suffix of ['', '-wal', '-shm']) if (existsSync(path + suffix)) rmSync(path + suffix)
console.log('memory service tests passed')
