import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, FormEvent } from 'react'
import './App.css'

type Provider = {
  id: string
  name: string
  baseUrl: string
  model: string
  note: string
}

type Role = 'user' | 'assistant'
type ResponseLengthMode = 'auto' | 'brief' | 'standard' | 'detailed' | 'custom'

type Citation = {
  id: number
  title: string
  url: string
  favicon: string
  query?: string
  sourceType?: 'fetched_page' | 'fetched_pdf' | 'pdf_url' | 'snippet_fallback' | 'network_time' | 'local_time_fallback'
}

type TokenUsage = {
  prompt: number
  completion: number
  total: number
  source?: 'api' | 'estimate'
}

type DocumentChunk = {
  index: number
  text: string
  charCount: number
  tokenEstimate: number
}

type DocumentUsage = {
  used: boolean
  charCount: number
  tokenEstimate: number
  documentCount: number
}

type DocumentAttachment = {
  id: string
  name: string
  type: 'txt' | 'md' | 'pdf' | 'docx' | 'unknown'
  mimeType: string
  size: number
  status: 'parsing' | 'ready' | 'error'
  charCount: number
  tokenEstimate: number
  chunks?: DocumentChunk[]
  error?: string
}

type MessageVariant = {
  content: string
  createdAt: string
  completedAt?: string
  interrupted?: boolean
  reasoning?: string
  tokenUsage?: TokenUsage
  citations?: Citation[]
  documentUsage?: DocumentUsage
  documentAttachments?: DocumentAttachment[]
  deepThink?: boolean
  webSearch?: boolean
  tail?: Message[]
}

type Message = {
  id: string
  role: Role
  content: string
  createdAt: string
  completedAt?: string
  interrupted?: boolean
  reasoning?: string
  tokenUsage?: TokenUsage
  citations?: Citation[]
  documentUsage?: DocumentUsage
  documentAttachments?: DocumentAttachment[]
  deepThink?: boolean
  webSearch?: boolean
  branchIndex?: number
  branchTotal?: number
  variants?: MessageVariant[]
}

type Conversation = {
  id: string
  title: string
  messages: Message[]
  updatedAt: string
  responseLengthMode?: ResponseLengthMode
  targetChars?: number
  documentAttachments?: DocumentAttachment[]
}

type McpServer = {
  id: string
  name: string
  transport: 'stdio' | 'http' | 'sse'
  endpoint: string
  enabled: boolean
}

type ThemeSettings = {
  mode: 'system' | 'light' | 'dark'
  backgroundColor: string
  backgroundImage: string
  backgroundImageName: string
  backgroundBrightness: number
  backgroundContrast: number
  backgroundSaturation: number
  backgroundOpacity: number
  backgroundBlur: number
  backgroundDarkOverlay: number
  backgroundScope: 'global' | 'chat'
  hoverBackgroundColor: string
  panelGlassBlur: number
  bubbleGlassBlur: number
  composerGlassBlur: number
  sidebarGlassBlur: number
  sidebarOpacity: number
  hoverGlassBlur: number
  fontSize: number
  showAvatars: boolean
  textColor: string
  assistantBubbleColor: string
  assistantBubbleOpacity: number
  userBubbleColor: string
  userBubbleOpacity: number
  reasoningTextColor: string
  reasoningBackgroundColor: string
  reasoningBackgroundOpacity: number
  tokenTextColor: string
  tokenBackgroundColor: string
  tokenBackgroundOpacity: number
}

type ContextMode = 'original' | 'kelivo'

type ContextUsage = {
  contextMode?: ContextMode
  contextWindow: number
  outputBudget: number
  safetyMargin: number
  targetInputBudget: number
  hardMaxInputBudget: number
  managedTokens: number
  actualInputTokens?: number
  systemTokens: number
  toolTokens: number
  documentTokens: number
  recentRawTokens: number
  compressedHistoryTokens: number
  compressionTriggered: boolean
  mode: string
}

type Settings = {
  userName: string
  providerId: string
  providerName: string
  baseUrl: string
  apiKey: string
  model: string
  contextMode: ContextMode
  contextWindowOverrides: Record<string, number>
  defaultDeepThink: boolean
  defaultWebSearch: boolean
  theme: ThemeSettings
  mcpServers: McpServer[]
}

type Backup = {
  version: number
  exportedAt: string
  settings: Settings
  conversations: Conversation[]
}

type StreamEvent = {
  type: 'content' | 'reasoning' | 'usage' | 'context_usage' | 'document_usage' | 'sources' | 'done' | 'error'
  value?: string
  usage?: TokenUsage
  documentUsage?: DocumentUsage
  contextUsage?: ContextUsage
  sources?: Citation[]
  message?: string
}

type SearchDiagnosticLog = {
  id: number
  recordedAt: string
  stage: string
  message?: string
  query: string
  provider: string
  attempt?: number
  httpStatus: number
  finalUrl: string
  contentType: string
  httpDate?: string
  elapsedMs: number
  timeout: boolean
  errorCode: string
  errorMessage: string
  responsePreview: string
  parsedCount: number
  finalProvider: string
}

const providers: Provider[] = [
    { id: 'openai', name: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4.1-mini', note: '官方接口' },
    { id: 'deepseek', name: 'DeepSeek', baseUrl: 'https://api.deepseek.com', model: 'deepseek-v4-pro', note: '支持思考模型' },
    { id: 'openrouter', name: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', model: 'openai/gpt-4o-mini', note: '聚合多模型' },
    { id: 'ollama', name: 'Ollama', baseUrl: 'http://localhost:11434/v1', model: 'qwen2.5:7b', note: '本机模型' },
    { id: 'custom', name: '自定义', baseUrl: '', model: '', note: '手动填写 API 商家' },
]

const defaultSettings: Settings = {
  userName: '我',
  providerId: providers[0].id,
  providerName: providers[0].name,
  baseUrl: providers[0].baseUrl,
  apiKey: '',
  model: providers[0].model,
  contextMode: 'original',
  contextWindowOverrides: {},
  defaultDeepThink: false,
  defaultWebSearch: false,
  theme: {
    mode: 'system',
    backgroundColor: '#f7f7f4',
    backgroundImage: '',
    backgroundImageName: '',
    backgroundBrightness: 100,
    backgroundContrast: 100,
    backgroundSaturation: 100,
    backgroundOpacity: 92,
    backgroundBlur: 0,
    backgroundDarkOverlay: 0,
    backgroundScope: 'chat',
    hoverBackgroundColor: '#ececec',
    panelGlassBlur: 16,
    bubbleGlassBlur: 0,
    composerGlassBlur: 18,
    sidebarGlassBlur: 10,
    sidebarOpacity: 62,
    hoverGlassBlur: 6,
    fontSize: 16,
    showAvatars: true,
    textColor: '#202123',
    assistantBubbleColor: '#ffffff',
    assistantBubbleOpacity: 0,
    userBubbleColor: '#e8f8f2',
    userBubbleOpacity: 92,
    reasoningTextColor: '#5f6672',
    reasoningBackgroundColor: '#ffffff',
    reasoningBackgroundOpacity: 62,
    tokenTextColor: '#6f737a',
    tokenBackgroundColor: '#ffffff',
    tokenBackgroundOpacity: 0,
  },
  mcpServers: [],
}

const storageKey = 'ai-talking-state-v1'

function fileToDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('\u56fe\u7247\u8bfb\u53d6\u5931\u8d25\uff0c\u8bf7\u6362\u4e00\u5f20\u56fe\u7247\u518d\u8bd5\u3002'))
    reader.onload = () => resolve(String(reader.result || ''))
    reader.readAsDataURL(file)
  })
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('\u6d4f\u89c8\u5668\u65e0\u6cd5\u89e3\u7801\u8fd9\u5f20\u56fe\u7247\uff0c\u8bf7\u786e\u8ba4\u6587\u4ef6\u6ca1\u6709\u635f\u574f\u3002'))
    image.src = src
  })
}

async function normalizeBackgroundImage(file: File) {
  const isImageFile = file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|avif)$/i.test(file.name)
  if (!isImageFile) throw new Error('\u8bf7\u9009\u62e9\u56fe\u7247\u6587\u4ef6\u3002')

  const dataUrl = await fileToDataUrl(file)
  const image = await loadImage(dataUrl)
  const maxSide = 2200
  const targetLength = 2_400_000
  const largestSide = Math.max(image.naturalWidth, image.naturalHeight)
  const baseScale = largestSide > maxSide ? maxSide / largestSide : 1
  const isPng = file.type === 'image/png' || dataUrl.startsWith('data:image/png') || /\.png$/i.test(file.name)
  const shouldCompress = dataUrl.length > targetLength || baseScale < 1
  if (!shouldCompress) return dataUrl

  let renderScale = baseScale
  let quality = 0.92
  let result = dataUrl

  for (let attempt = 0; attempt < 7; attempt += 1) {
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.naturalWidth * renderScale))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * renderScale))
    const context = canvas.getContext('2d')
    if (!context) return result
    context.drawImage(image, 0, 0, canvas.width, canvas.height)

    if (isPng) {
      const webp = canvas.toDataURL('image/webp', quality)
      result = webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/png')
    } else {
      result = canvas.toDataURL('image/jpeg', quality)
    }

    if (result.length <= targetLength) return result
    if (quality > 0.76) quality -= 0.08
    else renderScale *= 0.82
  }

  return result
}


function createId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

function nowIso() {
  return new Date().toISOString()
}

function createConversation(): Conversation {
  return { id: createId(), title: '\u65b0\u5bf9\u8bdd', messages: [], updatedAt: nowIso(), responseLengthMode: 'auto', targetChars: 3000, documentAttachments: [] }
}

function normalizeConversation(conversation: Conversation): Conversation {
  return { responseLengthMode: 'auto', targetChars: 3000, documentAttachments: [], ...conversation }
}

function normalizeSettings(settings?: Partial<Settings>): Settings {
  return {
    ...defaultSettings,
    ...settings,
    theme: { ...defaultSettings.theme, ...settings?.theme },
    mcpServers: settings?.mcpServers || [],
    contextWindowOverrides: settings?.contextWindowOverrides || {},
  }
}

function loadState(): { settings: Settings; conversations: Conversation[]; activeId: string } {
  try {
    const raw = localStorage.getItem(storageKey)
    if (!raw) throw new Error('empty')
    const parsed = JSON.parse(raw) as Partial<Backup> & { activeId?: string }
    const conversations = parsed.conversations?.length ? parsed.conversations.map((conversation) => normalizeConversation(conversation as Conversation)) : [createConversation()]
    return { settings: normalizeSettings(parsed.settings), conversations, activeId: parsed.activeId || conversations[0].id }
  } catch {
    const first = createConversation()
    return { settings: defaultSettings, conversations: [first], activeId: first.id }
  }
}

function getTitleFromMessage(content: string) {
  const trimmed = content.replace(/\s+/g, ' ').trim()
  return trimmed ? trimmed.slice(0, 20) : '新对话'
}

function formatTime(value?: string) {
  if (!value) return '--:--'
  return new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date(value))
}

function thinkingLabel(value: number) {
  if (value < 30) return 'low'
  if (value < 60) return 'mid'
  if (value < 85) return 'high'
  return 'max'
}
function startOfLocalDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
}

function conversationTimeGroup(value: string) {
  const days = Math.floor((startOfLocalDay(new Date()) - startOfLocalDay(new Date(value))) / 86400000)
  if (days <= 0) return 'Today'
  if (days <= 7) return '7 days'
  if (days <= 30) return '30 days'
  return 'Earlier'
}

function groupConversationsByTime(items: Conversation[]) {
  const groups: { label: string; items: Conversation[] }[] = []
  for (const conversation of items) {
    const label = conversationTimeGroup(conversation.updatedAt)
    let group = groups.find((item) => item.label === label)
    if (!group) {
      group = { label, items: [] }
      groups.push(group)
    }
    group.items.push(conversation)
  }
  return groups
}

function messageToVariant(message: Message): MessageVariant {
  return {
    content: message.content,
    createdAt: message.createdAt,
    completedAt: message.completedAt,
    interrupted: message.interrupted,
    reasoning: message.reasoning,
    tokenUsage: message.tokenUsage,
    citations: message.citations,
    deepThink: message.deepThink,
    webSearch: message.webSearch,
  }
}

function messageVariants(message: Message) {
  return message.variants?.length ? message.variants : [messageToVariant(message)]
}

function applyMessageVariant(message: Message, variant: MessageVariant, index: number, total: number): Message {
  return {
    ...message,
    content: variant.content,
    createdAt: variant.createdAt,
    completedAt: variant.completedAt,
    interrupted: variant.interrupted,
    reasoning: variant.reasoning,
    tokenUsage: variant.tokenUsage,
    citations: variant.citations,
    deepThink: variant.deepThink,
    webSearch: variant.webSearch,
    branchIndex: index,
    branchTotal: total,
    variants: message.variants,
  }
}

function syncCurrentVariant(message: Message): Message {
  if (message.role !== 'assistant' || !message.branchTotal || message.branchTotal <= 1) return message
  const variants = messageVariants(message)
  const index = Math.min(Math.max(message.branchIndex || variants.length, 1), Math.max(message.branchTotal, variants.length))
  const nextVariants = [...variants]
  nextVariants[index - 1] = messageToVariant(message)
  return { ...message, variants: nextVariants, branchIndex: index, branchTotal: Math.max(message.branchTotal, nextVariants.length) }
}

function syncUserBranch(message: Message, tail: Message[]): Message {
  if (message.role !== 'user') return message
  const variants = messageVariants(message)
  const index = Math.min(Math.max(message.branchIndex || variants.length || 1, 1), Math.max(message.branchTotal || 1, variants.length || 1))
  const nextVariants = [...variants]
  nextVariants[index - 1] = { ...messageToVariant(message), tail }
  return { ...message, variants: nextVariants, branchIndex: index, branchTotal: Math.max(message.branchTotal || 1, nextVariants.length) }
}


function formatBytes(bytes: number) {
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB'
  return (bytes / 1024 / 1024).toFixed(1) + ' MB'
}


function documentTypeFromFile(file: File): DocumentAttachment['type'] {
  const name = file.name.toLowerCase()
  if (name.endsWith('.txt')) return 'txt'
  if (name.endsWith('.md') || name.endsWith('.markdown')) return 'md'
  if (name.endsWith('.pdf')) return 'pdf'
  if (name.endsWith('.docx')) return 'docx'
  return 'unknown'
}

function documentTypeLabel(type: DocumentAttachment['type']) {
  return type === 'unknown' ? 'FILE' : type.toUpperCase()
}

async function parseDocumentUpload(file: File) {
  const endpoints = ['/api/documents/parse', 'http://localhost:8787/api/documents/parse']
  let lastError: Error | null = null
  for (const endpoint of endpoints) {
    try {
      const data = new FormData()
      data.append('file', file)
      const response = await fetch(endpoint, { method: 'POST', body: data })
      const contentType = response.headers.get('content-type') || ''
      const text = await response.text()
      if (!contentType.includes('application/json')) {
        lastError = new Error('\u6587\u6863\u89e3\u6790 API \u672a\u8fd4\u56de JSON\uff1a' + contentType)
        continue
      }
      const parsed = JSON.parse(text)
      if (!response.ok || !parsed.ok) throw new Error(parsed.error || '\u6587\u6863\u89e3\u6790\u5931\u8d25\u3002')
      return parsed
    } catch (error) {
      lastError = error instanceof Error ? error : new Error('\u6587\u6863\u89e3\u6790\u5931\u8d25\u3002')
    }
  }
  throw lastError || new Error('\u6587\u6863\u89e3\u6790\u5931\u8d25\u3002')
}

function estimateTokens(text: string) {
  const normalized = text.trim()
  if (!normalized) return 0
  const cjk = (normalized.match(/[\u4e00-\u9fff]/g) || []).length
  const nonCjk = normalized.replace(/[\u4e00-\u9fff]/g, '')
  return Math.max(1, Math.ceil(cjk * 1.05 + nonCjk.length / 3.8))
}

function contextOverrideKey(settings: Pick<Settings, 'providerId' | 'providerName' | 'baseUrl'>, model: string) {
  return [settings.providerId || settings.providerName, settings.baseUrl, model].map((value) => String(value || '').trim().toLowerCase()).join('|')
}

function resolveKelivoContextWindow(settings: Settings) {
  const override = Number(settings.contextWindowOverrides[contextOverrideKey(settings, settings.model)] || 0)
  if (override > 0) return override
  const name = settings.model.toLowerCase()
  const match = name.match(/(\d+(?:\.\d+)?)\s*(?:k|千)/)
  if (match) return Math.round(Number(match[1]) * 1024)
  if (/1\s*(?:m|million)|1048576|1000000|gpt-4\.1|gemini-(?:1\.5|2(?:\.5)?)-(?:pro|flash)|gemini-3/.test(name)) return 1048576
  if (/claude|anthropic/.test(name)) return 200000
  if (/gpt-5|o[134]|gpt-4o|gpt-4-turbo|deepseek|qwen|glm|kimi|moonshot|llama|mistral|mixtral/.test(name)) return 128000
  return 32768
}

function formatTokens(value: number) {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(value % 1_000_000 ? 1 : 0)}M`
  if (value >= 1000) return `${Math.round(value / 1000)}K`
  return String(Math.max(0, Math.round(value)))
}
function IconButton({ label, active, disabled, children, onClick }: {
  label: string
  active?: boolean
  disabled?: boolean
  children: string
  onClick?: () => void
}) {
  return (
    <button className={`icon-button ${active ? 'active' : ''}`} type="button" disabled={disabled} onClick={onClick} aria-label={label}>
      <span aria-hidden="true">{children}</span>
      <em>{label}</em>
    </button>
  )
}

function sourceLabel(source: Citation) {
  try {
    const host = new URL(source.url).hostname.replace(/^www\./, '')
    return source.title?.split(/[|\-–—]/)[0].trim().slice(0, 16) || host.split('.')[0]
  } catch {
    return source.title?.slice(0, 16) || '来源'
  }
}

function CitationChip({ source }: { source: Citation }) {
  return (
    <a className="citation-chip" href={source.url} target="_blank" rel="noreferrer" title={`${source.query ? '搜索：' + source.query + '\n' : ''}${source.sourceType ? '类型：' + source.sourceType + '\n' : ''}${source.title}\n${source.url}`}>
      {source.favicon ? <img src={source.favicon} alt="" onError={(event) => { event.currentTarget.style.display = 'none' }} /> : <span>•</span>}
      <b>{sourceLabel(source)}</b>
    </a>
  )
}


async function fetchJsonApi(path: string, init?: RequestInit) {
  const urls = [path, `http://localhost:8787${path}`]
  let lastError: Error | null = null
  for (const url of urls) {
    try {
      const response = await fetch(url, init)
      const contentType = response.headers.get('content-type') || ''
      if (!contentType.includes('application/json')) {
        const preview = (await response.text()).slice(0, 80)
        throw new Error(`????????? JSON?${contentType || 'unknown'} ${preview}`)
      }
      if (!response.ok) throw new Error(await response.text())
      return response.json()
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error))
    }
  }
  throw lastError || new Error('???????')
}

async function writeClipboardText(text: string) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text)
    return
  }
  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.setAttribute('readonly', '')
  textarea.style.position = 'fixed'
  textarea.style.opacity = '0'
  document.body.appendChild(textarea)
  textarea.select()
  document.execCommand('copy')
  document.body.removeChild(textarea)
}

function renderInline(text: string, citations: Citation[]) {
  const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*|__[^_]+__|【source:\d+】)/g).filter(Boolean)
  return parts.map((part, index) => {
    const citationMatch = part.match(/^【source:(\d+)】$/)
    if (citationMatch) {
      const source = citations.find((item) => item.id === Number(citationMatch[1]))
      return source ? <CitationChip key={`${part}-${index}`} source={source} /> : null
    }
    if (part.startsWith('`') && part.endsWith('`')) return <code key={index}>{part.slice(1, -1)}</code>
    if ((part.startsWith('**') && part.endsWith('**')) || (part.startsWith('__') && part.endsWith('__'))) return <strong key={index}>{part.slice(2, -2)}</strong>
    return <span key={index}>{part}</span>
  })
}

function RenderMarkdown({ content, citations = [] }: { content: string; citations?: Citation[] }) {
  const cleaned = content.replace(/^\s*(---|\*\*\*)\s*$/gm, '<hr>')
  const blocks = cleaned.split(/(```[\s\S]*?```)/g).filter(Boolean)
  const hasInlineCitation = /【source:\d+】/.test(content)

  return (
    <div className="markdown-body">
      {blocks.map((block, blockIndex) => {
        if (block.startsWith('```') && block.endsWith('```')) {
          const code = block.replace(/^```\w*\n?/, '').replace(/```$/, '')
          return <pre key={blockIndex}><code>{code}</code></pre>
        }

        const lines = block.split(/\n+/).filter((line) => line.trim())
        const nodes = []
        for (let i = 0; i < lines.length; i += 1) {
          const line = lines[i].trim()
          if (line === '<hr>') {
            nodes.push(<hr key={`${blockIndex}-${i}`} />)
            continue
          }
          const heading = line.match(/^(#{1,3})\s+(.+)$/)
          if (heading) {
            const level = heading[1].length
            const inline = renderInline(heading[2], citations)
            nodes.push(level === 1 ? <h1 key={`${blockIndex}-${i}`}>{inline}</h1> : level === 2 ? <h2 key={`${blockIndex}-${i}`}>{inline}</h2> : <h3 key={`${blockIndex}-${i}`}>{inline}</h3>)
            continue
          }
          if (/^[-*]\s+/.test(line)) {
            const items = []
            while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
              items.push(<li key={`${blockIndex}-li-${i}`}>{renderInline(lines[i].trim().replace(/^[-*]\s+/, ''), citations)}</li>)
              i += 1
            }
            i -= 1
            nodes.push(<ul key={`${blockIndex}-ul-${i}`}>{items}</ul>)
            continue
          }
          const fallbackCites = !hasInlineCitation && citations.length && blockIndex === 0 && nodes.length === 0 ? citations.slice(0, 3) : []
          nodes.push(<p key={`${blockIndex}-${i}`}>{renderInline(line, citations)} {fallbackCites.map((source) => <CitationChip key={source.id} source={source} />)}</p>)
        }
        return <div key={blockIndex}>{nodes}</div>
      })}
    </div>
  )
}
function TokenChart({ conversations }: { conversations: Conversation[] }) {
  const allRecords = conversations
    .flatMap((conversation) => conversation.messages.filter((message) => message.role === 'assistant' && message.tokenUsage))
    .map((message, index) => ({
      id: message.id,
      label: formatTime(message.completedAt || message.createdAt),
      prompt: message.tokenUsage?.prompt || 0,
      completion: message.tokenUsage?.completion || 0,
      total: message.tokenUsage?.total || 0,
      index,
    }))
  const records = allRecords.slice(-15).map((item, index) => ({ ...item, index }))
  const totalTokens = allRecords.reduce((sum, item) => sum + item.total, 0)
  const promptTokens = allRecords.reduce((sum, item) => sum + item.prompt, 0)
  const completionTokens = allRecords.reduce((sum, item) => sum + item.completion, 0)
  const max = Math.max(100, ...records.map((item) => item.total))
  const width = 760
  const height = 260
  const chartTop = 30
  const chartBottom = 210
  const chartLeft = 54
  const chartRight = 730
  const chartHeight = chartBottom - chartTop
  const chartWidth = chartRight - chartLeft
  const path = records
    .map((item) => {
      const x = records.length === 1 ? chartLeft + chartWidth / 2 : chartLeft + (item.index / (records.length - 1)) * chartWidth
      const y = chartBottom - (item.total / max) * chartHeight
      return `${item.index === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`
    })
    .join(' ')

  if (records.length === 0) {
    return <p className="muted">暂无 token 记录。AI 回复后会显示最近 15 组趋势，总统计会保留全部历史。</p>
  }

  return (
    <div className="token-dashboard">
      <div className="token-stats">
        <div><span>Total</span><strong>{totalTokens} tks</strong></div>
        <div><span>Input</span><strong>{promptTokens} tks</strong></div>
        <div><span>Output</span><strong>{completionTokens} tks</strong></div>
        <div><span>趋势</span><strong>{records.length} / {allRecords.length} 组</strong></div>
      </div>

      <div className="token-legend"><span><i />Input</span><span><b />Output</span></div>
      <div className="chart-wrap">
        <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="token 消耗折线图">
          <path className="chart-grid" d={`M${chartLeft} ${chartTop} H${chartRight} M${chartLeft} ${chartTop + chartHeight / 2} H${chartRight} M${chartLeft} ${chartBottom} H${chartRight}`} />
          <path className="chart-axis" d={`M${chartLeft} ${chartTop} V${chartBottom} H${chartRight}`} />
          <text x="8" y={chartTop + 4}>{max}</text>
          <text x="18" y={chartTop + chartHeight / 2 + 4}>{Math.round(max / 2)}</text>
          <text x="28" y={chartBottom + 4}>0</text>
          <path className="chart-line" d={path} />
          {records.map((item) => {
            const x = records.length === 1 ? chartLeft + chartWidth / 2 : chartLeft + (item.index / (records.length - 1)) * chartWidth
            const y = chartBottom - (item.total / max) * chartHeight
            return (
              <g key={item.id}>
                <circle cx={x} cy={y} r="4.5" />
                <text className="point-label" x={x} y={y - 10}>{item.total}</text>
              </g>
            )
          })}
        </svg>
      </div>

      <div className="token-rows">
        {records.slice(-8).reverse().map((item) => (
          <div className="token-row" key={item.id}>
            <span>{item.label}</span>
            <div><i style={{ width: `${Math.max(4, (item.prompt / max) * 100)}%` }} /><b style={{ width: `${Math.max(4, (item.completion / max) * 100)}%` }} /></div>
            <strong>{item.total} tks</strong>
          </div>
        ))}
      </div>
    </div>
  )
}
function ContextUsageRing({ usage, draftTokens, onClick }: { usage: ContextUsage; draftTokens: number; onClick: () => void }) {
  const used = Math.min(usage.contextWindow, Math.max(0, Math.max(usage.managedTokens, usage.actualInputTokens || 0) + draftTokens))
  const percent = Math.min(100, Math.round((used / Math.max(1, usage.contextWindow)) * 100))
  const radius = 15
  const circumference = 2 * Math.PI * radius
  return (
    <button type="button" className="context-usage-ring" onClick={onClick} title={`上下文 ${percent}%`} aria-label={`查看上下文占用 ${percent}%`}>
      <svg viewBox="0 0 40 40" aria-hidden="true"><circle className="context-ring-track" cx="20" cy="20" r={radius} /><circle className="context-ring-value" cx="20" cy="20" r={radius} strokeDasharray={`${(percent / 100) * circumference} ${circumference}`} /></svg>
      <span>{percent}%</span>
    </button>
  )
}

function App() {
  const initial = useMemo(() => loadState(), [])
  const [settings, setSettings] = useState<Settings>(initial.settings)
  const [conversations, setConversations] = useState<Conversation[]>(initial.conversations.map(normalizeConversation))
  const [activeId, setActiveId] = useState(initial.activeId)
  const [view, setView] = useState<'chat' | 'settings'>('chat')
  const [draft, setDraft] = useState('')
  const [isSending, setIsSending] = useState(false)
  const [deepThink, setDeepThink] = useState(initial.settings.defaultDeepThink)
  const [thinkingLevel, setThinkingLevel] = useState(65)
  const [webSearch, setWebSearch] = useState(initial.settings.defaultWebSearch)
  const [notice, setNotice] = useState('')
  const [threadMenu, setThreadMenu] = useState<string | null>(null)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [autoFollow, setAutoFollow] = useState(true)
  const [showJumpLatest, setShowJumpLatest] = useState(false)
  const [activeUserMessageId, setActiveUserMessageId] = useState<string | null>(null)
  const [editingUserId, setEditingUserId] = useState<string | null>(null)
  const [editingDraft, setEditingDraft] = useState('')
  const [searchLogs, setSearchLogs] = useState<SearchDiagnosticLog[]>([])
  const [documentDragActive, setDocumentDragActive] = useState(false)
  const [contextUsage, setContextUsage] = useState<ContextUsage | null>(null)
  const [showContextUsage, setShowContextUsage] = useState(false)
  const bottomRef = useRef<HTMLDivElement | null>(null)
  const messagesRef = useRef<HTMLDivElement | null>(null)
  const userMessageRefs = useRef<Map<string, HTMLElement>>(new Map())
  const autoFollowRef = useRef(true)
  const programmaticScrollRef = useRef(false)
  const followScrollFrameRef = useRef<number | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const documentInputRef = useRef<HTMLInputElement | null>(null)
  const backgroundInputRef = useRef<HTMLInputElement | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)
  const abortControllerRef = useRef<AbortController | null>(null)

  const activeConversation = conversations.find((item) => item.id === activeId) || conversations[0]
  const conversationGroups = groupConversationsByTime(conversations)
  const lastMessageContent = activeConversation?.messages.at(-1)?.content || ''
  const lastMessageReasoning = activeConversation?.messages.at(-1)?.reasoning || ''
  const userNavigatorMessages = useMemo(() => activeConversation?.messages.filter((message) => message.role === 'user') || [], [activeConversation?.messages])
  const visibleSearchLogs = searchLogs.slice(0, 8)
  const conversationDocuments = activeConversation?.documentAttachments || []
  const draftTokens = useMemo(() => estimateTokens(draft), [draft])
  const localContextTokens = useMemo(() => estimateTokens((activeConversation?.messages || []).map((message) => message.content || '').join('\n')), [activeConversation?.messages])
  const kelivoContextUsage = settings.contextMode === 'kelivo' ? (contextUsage || { contextMode: 'kelivo' as const, contextWindow: resolveKelivoContextWindow(settings), outputBudget: 0, safetyMargin: 0, targetInputBudget: 0, hardMaxInputBudget: resolveKelivoContextWindow(settings), managedTokens: localContextTokens, systemTokens: 0, toolTokens: 0, documentTokens: 0, recentRawTokens: localContextTokens, compressedHistoryTokens: 0, compressionTriggered: false, mode: 'local_estimate' }) : null
  const readyConversationDocuments = conversationDocuments.filter((attachment) => attachment.status === 'ready' && attachment.chunks?.length)
  const hasParsingDocuments = conversationDocuments.some((attachment) => attachment.status === 'parsing')
  const setTheme = useCallback((patch: Partial<ThemeSettings>) => {
    setSettings((current) => ({ ...current, theme: { ...current.theme, ...patch } }))
  }, [])
  const backgroundStyle = {
    '--user-bg': settings.theme.backgroundColor,
    '--user-bg-image': settings.theme.backgroundImage ? `url("${settings.theme.backgroundImage}")` : 'none',
    '--user-bg-alpha': settings.theme.backgroundOpacity / 100,
    '--bg-image-brightness': settings.theme.backgroundBrightness / 100,
    '--bg-image-contrast': settings.theme.backgroundContrast / 100,
    '--bg-image-saturation': settings.theme.backgroundSaturation / 100,
    '--bg-image-blur': `${settings.theme.backgroundBlur}px`,
    '--bg-dark-overlay': settings.theme.backgroundDarkOverlay / 100,
  }
  const themeStyle = {
    ...backgroundStyle,
    '--nav-hover-bg': settings.theme.hoverBackgroundColor,
    '--panel-glass-blur': `${settings.theme.panelGlassBlur}px`,
    '--bubble-glass-blur': `${settings.theme.bubbleGlassBlur}px`,
    '--composer-glass-blur': `${settings.theme.composerGlassBlur}px`,
    '--sidebar-glass-blur': `${settings.theme.sidebarGlassBlur}px`,
    '--sidebar-glass-alpha': `${settings.theme.sidebarOpacity}%`,
    '--hover-glass-blur': `${settings.theme.hoverGlassBlur}px`,
    '--chat-font-size': `${settings.theme.fontSize}px`,
    '--custom-ink': settings.theme.textColor,
    '--assistant-bubble': settings.theme.assistantBubbleColor,
    '--assistant-bubble-alpha': `${settings.theme.assistantBubbleOpacity}%`,
    '--user-bubble': settings.theme.userBubbleColor,
    '--user-bubble-alpha': `${settings.theme.userBubbleOpacity}%`,
    '--reasoning-ink': settings.theme.reasoningTextColor,
    '--reasoning-bg': settings.theme.reasoningBackgroundColor,
    '--reasoning-bg-alpha': `${settings.theme.reasoningBackgroundOpacity}%`,
    '--token-ink': settings.theme.tokenTextColor,
    '--token-bg': settings.theme.tokenBackgroundColor,
    '--token-bg-alpha': `${settings.theme.tokenBackgroundOpacity}%`,
  } as CSSProperties

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify({ settings, conversations, activeId }))
    } catch {
      setNotice('\u5f53\u524d\u672c\u5730\u5b58\u50a8\u7a7a\u95f4\u4e0d\u8db3\uff0c\u80cc\u666f\u56fe\u7247\u5df2\u5e94\u7528\u4f46\u53ef\u80fd\u65e0\u6cd5\u5728\u5237\u65b0\u540e\u4fdd\u7559\u3002')
    }
  }, [settings, conversations, activeId])

  const resizeComposer = useCallback(() => {
    const textarea = textareaRef.current
    if (!textarea) return
    const styles = window.getComputedStyle(textarea)
    const lineHeight = Number.parseFloat(styles.lineHeight) || 22
    const paddingY = Number.parseFloat(styles.paddingTop) + Number.parseFloat(styles.paddingBottom)
    const maxHeight = Math.round(lineHeight * 8 + paddingY)
    textarea.style.height = 'auto'
    const nextHeight = Math.min(textarea.scrollHeight, maxHeight)
    textarea.style.height = `${nextHeight}px`
    textarea.style.overflowY = textarea.scrollHeight > maxHeight ? 'auto' : 'hidden'
  }, [])

  useLayoutEffect(() => {
    resizeComposer()
  }, [draft, resizeComposer, settings.theme.fontSize])

  const isNearBottom = useCallback((threshold = 88) => {
    const container = messagesRef.current
    if (!container) return true
    return container.scrollHeight - container.scrollTop - container.clientHeight <= threshold
  }, [])

  const setAutoFollowMode = useCallback((value: boolean) => {
    autoFollowRef.current = value
    setAutoFollow(value)
    setShowJumpLatest(!value)
  }, [])

  const scrollToLatest = useCallback((behavior: ScrollBehavior = 'smooth') => {
    const container = messagesRef.current
    if (!container) return
    programmaticScrollRef.current = true
    container.scrollTo({ top: container.scrollHeight, behavior })
    setAutoFollowMode(true)
    window.setTimeout(() => {
      programmaticScrollRef.current = false
    }, behavior === 'smooth' ? 220 : 60)
  }, [setAutoFollowMode])

  const followLatestNow = useCallback(() => {
    if (!autoFollowRef.current) return
    if (followScrollFrameRef.current !== null) return
    followScrollFrameRef.current = window.requestAnimationFrame(() => {
      followScrollFrameRef.current = null
      if (!autoFollowRef.current) return
      const container = messagesRef.current
      if (!container) return
      programmaticScrollRef.current = true
      container.scrollTop = container.scrollHeight
      window.setTimeout(() => {
        programmaticScrollRef.current = false
      }, 0)
    })
  }, [])

  const updateActiveUserFromScroll = useCallback(() => {
    const container = messagesRef.current
    if (!container) return
    const containerTop = container.getBoundingClientRect().top
    let nextActive = userNavigatorMessages.at(-1)?.id || null
    for (const message of userNavigatorMessages) {
      const node = userMessageRefs.current.get(message.id)
      if (!node) continue
      const top = node.getBoundingClientRect().top - containerTop
      if (top <= 120) nextActive = message.id
      else break
    }
    setActiveUserMessageId(nextActive)
  }, [userNavigatorMessages])

  const handleMessagesScroll = useCallback(() => {
    const container = messagesRef.current
    if (!container) return
    updateActiveUserFromScroll()
    if (programmaticScrollRef.current) return
    setAutoFollowMode(isNearBottom(88))
  }, [isNearBottom, setAutoFollowMode, updateActiveUserFromScroll])

  useEffect(() => {
    if (view !== 'chat') return
    setAutoFollowMode(true)
    window.requestAnimationFrame(() => scrollToLatest('auto'))
  }, [activeConversation?.id, scrollToLatest, setAutoFollowMode, view])

  useEffect(() => {
    if (view === 'chat') followLatestNow()
  }, [activeConversation?.messages.length, lastMessageContent, lastMessageReasoning, followLatestNow, view])

  useEffect(() => () => {
    if (followScrollFrameRef.current !== null) window.cancelAnimationFrame(followScrollFrameRef.current)
  }, [])

  useEffect(() => {
    const container = messagesRef.current
    if (!container) return
    const observer = new IntersectionObserver((entries) => {
      const visible = entries.filter((entry) => entry.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0]
      const id = visible?.target.getAttribute('data-message-id')
      if (id) setActiveUserMessageId(id)
    }, { root: container, threshold: [0.2, 0.6] })
    userNavigatorMessages.forEach((message) => {
      const node = userMessageRefs.current.get(message.id)
      if (node) observer.observe(node)
    })
    updateActiveUserFromScroll()
    return () => observer.disconnect()
  }, [activeConversation?.id, userNavigatorMessages, updateActiveUserFromScroll])

  const setUserMessageRef = useCallback((id: string, node: HTMLElement | null) => {
    if (node) userMessageRefs.current.set(id, node)
    else userMessageRefs.current.delete(id)
  }, [])

  function jumpToUserMessage(id: string) {
    const node = userMessageRefs.current.get(id)
    if (!node) return
    programmaticScrollRef.current = true
    node.scrollIntoView({ behavior: 'smooth', block: 'start' })
    setActiveUserMessageId(id)
    setAutoFollowMode(false)
    window.setTimeout(() => {
      programmaticScrollRef.current = false
    }, 220)
  }

  async function copyMessageText(message: Message) {
    const text = message.content.trim()
    if (!text) return
    try {
      await writeClipboardText(text)
      setNotice('\u5df2\u590d\u5236\u8fd9\u6761\u6d88\u606f\u3002')
    } catch {
      setNotice('\u590d\u5236\u5931\u8d25\uff0c\u6d4f\u89c8\u5668\u6ca1\u6709\u5141\u8bb8\u526a\u8d34\u677f\u6743\u9650\u3002')
    }
  }

  async function refreshSearchLogs() {
    try {
      const payload = await fetchJsonApi('/api/search-logs') as { logs?: SearchDiagnosticLog[] }
      setSearchLogs(payload.logs || [])
    } catch (error) {
      setNotice('\u8bfb\u53d6\u8054\u7f51\u641c\u7d22\u65e5\u5fd7\u5931\u8d25\uff1a' + (error instanceof Error ? error.message : '\u672a\u77e5\u9519\u8bef'))
    }
  }

  async function clearSearchLogs() {
    try {
      await fetchJsonApi('/api/search-logs', { method: 'DELETE' })
      setSearchLogs([])
      setNotice('\u5df2\u6e05\u7a7a\u8054\u7f51\u641c\u7d22\u65e5\u5fd7\u3002')
    } catch (error) {
      setNotice('\u6e05\u7a7a\u8054\u7f51\u641c\u7d22\u65e5\u5fd7\u5931\u8d25\uff1a' + (error instanceof Error ? error.message : '\u672a\u77e5\u9519\u8bef'))
    }
  }

  async function copySearchLogs() {
    try {
      await writeClipboardText(JSON.stringify({ copiedAt: new Date().toISOString(), logs: searchLogs }, null, 2))
      setNotice('\u5df2\u590d\u5236\u8054\u7f51\u641c\u7d22\u65e5\u5fd7\u3002')
    } catch {
      setNotice('\u590d\u5236\u65e5\u5fd7\u5931\u8d25\uff0c\u6d4f\u89c8\u5668\u6ca1\u6709\u5141\u8bb8\u526a\u8d34\u677f\u6743\u9650\u3002')
    }
  }

  useEffect(() => {
    if (view === 'settings') refreshSearchLogs()
  }, [view])

  useEffect(() => {
    if (!threadMenu) return
    const close = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null
      if (target?.closest('.thread-menu, .thread-dots')) return
      setThreadMenu(null)
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setThreadMenu(null)
    }
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', closeOnEscape)
    return () => {
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('keydown', closeOnEscape)
    }
  }, [threadMenu])



  function updateConversation(id: string, updater: (conversation: Conversation) => Conversation) {
    setConversations((items) =>
      items.map((item) => (item.id === id ? updater(item) : item)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    )
  }

  function setConversationLength(patch: Partial<Pick<Conversation, 'responseLengthMode' | 'targetChars'>>) {
    if (!activeConversation) return
    updateConversation(activeConversation.id, (conversation) => ({ ...conversation, ...patch, updatedAt: nowIso() }))
  }

  function buildChatOptions() {
    const mode = activeConversation?.responseLengthMode || 'auto'
    const target = Math.max(300, Number(activeConversation?.targetChars || 3000))
    return {
      deepThink,
      webSearch,
      thinkingLevel,
      responseLengthMode: mode,
      ...(mode === 'custom' ? { targetChars: target, maxChars: target, targetCharsExplicit: true } : {}),
    }
  }

  function startNewConversation() {
    const next = createConversation()
    setConversations((items) => [next, ...items])
    setActiveId(next.id)
    setView('chat')
  }

  function renameConversation(id: string) {
    const current = conversations.find((item) => item.id === id)
    const title = window.prompt('重命名对话', current?.title || '')?.trim()
    if (!title) return
    updateConversation(id, (conversation) => ({ ...conversation, title, updatedAt: nowIso() }))
  }

  function deleteConversation(id: string) {
    const current = conversations.find((item) => item.id === id)
    if (!window.confirm(`删除「${current?.title || '这个对话'}」？`)) return
    setConversations((items) => {
      const next = items.filter((item) => item.id !== id)
      if (!next.length) {
        const fresh = createConversation()
        setActiveId(fresh.id)
        return [fresh]
      }
      if (id === activeId) setActiveId(next[0].id)
      return next
    })
  }

  function chooseProvider(providerId: string) {
    const provider = providers.find((item) => item.id === providerId) || providers[0]
    setSettings((current) => ({
      ...current,
      providerId: provider.id,
      providerName: provider.name,
      baseUrl: provider.baseUrl,
      model: provider.model,
    }))
  }

  function addMcpServer() {
    setSettings((current) => ({
      ...current,
      mcpServers: [...current.mcpServers, { id: createId(), name: 'MCP 链接', transport: 'http', endpoint: '', enabled: true }],
    }))
  }

  function updateMcpServer(id: string, patch: Partial<McpServer>) {
    setSettings((current) => ({
      ...current,
      mcpServers: current.mcpServers.map((server) => (server.id === id ? { ...server, ...patch } : server)),
    }))
  }

  function removeMcpServer(id: string) {
    setSettings((current) => ({ ...current, mcpServers: current.mcpServers.filter((server) => server.id !== id) }))
  }

  function updateConversationDocument(conversationId: string, attachmentId: string, patch: Partial<DocumentAttachment>) {
    updateConversation(conversationId, (conversation) => ({
      ...conversation,
      documentAttachments: (conversation.documentAttachments || []).map((attachment) => (attachment.id === attachmentId ? { ...attachment, ...patch } : attachment)),
      updatedAt: nowIso(),
    }))
  }

  async function uploadDocument(file: File) {
    if (!activeConversation) return
    const conversationId = activeConversation.id
    const attachmentId = createId()
    const pending: DocumentAttachment = {
      id: attachmentId,
      name: file.name,
      type: documentTypeFromFile(file),
      mimeType: file.type || 'application/octet-stream',
      size: file.size,
      status: 'parsing',
      charCount: 0,
      tokenEstimate: 0,
    }
    updateConversation(conversationId, (conversation) => ({
      ...conversation,
      documentAttachments: [...(conversation.documentAttachments || []), pending],
      updatedAt: nowIso(),
    }))
    try {
      const parsed = await parseDocumentUpload(file)
      updateConversationDocument(conversationId, attachmentId, {
        name: parsed.name || file.name,
        type: parsed.type || documentTypeFromFile(file),
        mimeType: parsed.mimeType || file.type || '',
        size: parsed.size || file.size,
        status: 'ready',
        charCount: parsed.charCount || 0,
        tokenEstimate: parsed.tokenEstimate || 0,
        chunks: parsed.chunks || [],
        error: '',
      })
    } catch (error) {
      updateConversationDocument(conversationId, attachmentId, {
        status: 'error',
        error: error instanceof Error ? error.message : '\u6587\u6863\u89e3\u6790\u5931\u8d25\u3002',
      })
    } finally {
      if (documentInputRef.current) documentInputRef.current.value = ''
    }
  }

  function uploadDocuments(files: FileList | File[]) {
    Array.from(files).forEach((file) => {
      void uploadDocument(file)
    })
  }

  function hasDraggedFiles(event: React.DragEvent) {
    return Array.from(event.dataTransfer?.types || []).includes('Files')
  }

  function handleDocumentDragEnter(event: React.DragEvent<HTMLFormElement>) {
    if (!hasDraggedFiles(event)) return
    event.preventDefault()
    setDocumentDragActive(true)
  }

  function handleDocumentDragOver(event: React.DragEvent<HTMLFormElement>) {
    if (!hasDraggedFiles(event)) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'copy'
    setDocumentDragActive(true)
  }

  function handleDocumentDragLeave(event: React.DragEvent<HTMLFormElement>) {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDocumentDragActive(false)
  }

  function handleDocumentDrop(event: React.DragEvent<HTMLFormElement>) {
    if (!hasDraggedFiles(event)) return
    event.preventDefault()
    setDocumentDragActive(false)
    if (event.dataTransfer.files.length) uploadDocuments(event.dataTransfer.files)
  }

  function clearPendingDocuments(conversationId: string, sentIds: string[]) {
    if (!sentIds.length) return
    updateConversation(conversationId, (conversation) => ({
      ...conversation,
      documentAttachments: (conversation.documentAttachments || []).filter((attachment) => !sentIds.includes(attachment.id)),
      updatedAt: nowIso(),
    }))
  }

  function removeDocument(attachmentId: string) {
    if (!activeConversation) return
    updateConversation(activeConversation.id, (conversation) => ({
      ...conversation,
      documentAttachments: (conversation.documentAttachments || []).filter((attachment) => attachment.id !== attachmentId),
      updatedAt: nowIso(),
    }))
  }

  function stopGeneration() {
    abortControllerRef.current?.abort()
  }

  function applyStreamEvent(event: StreamEvent, conversationId: string, assistantId: string, promptTokens: number, interrupted = false) {
    updateConversation(conversationId, (conversation) => ({
      ...conversation,
      messages: conversation.messages.map((message) => {
        if (message.id !== assistantId) return message
        if (event.type === 'content') return { ...message, content: `${message.content}${event.value || ''}` }
        if (event.type === 'reasoning') return { ...message, reasoning: `${message.reasoning || ''}${event.value || ''}` }
        if (event.type === 'usage' && event.usage?.total) { setContextUsage((current) => current ? { ...current, actualInputTokens: event.usage?.prompt || current.actualInputTokens } : current); return { ...message, tokenUsage: { ...event.usage, source: 'api' } } }
        if (event.type === 'context_usage' && event.contextUsage) { setContextUsage(event.contextUsage); return message }
        if (event.type === 'document_usage' && event.documentUsage) return { ...message, documentUsage: event.documentUsage }
        if (event.type === 'sources' && event.sources) return { ...message, citations: event.sources }
        if (event.type === 'done') {
          const completion = estimateTokens(`${message.reasoning || ''}\n${message.content}`)
          const completedMessage = {
            ...message,
            completedAt: message.completedAt || nowIso(),
            interrupted: message.interrupted || interrupted,
            tokenUsage: message.tokenUsage || (completion > 0 ? { prompt: promptTokens, completion, total: promptTokens + completion, source: 'estimate' } : undefined),
          }
          return syncCurrentVariant(completedMessage)
        }
        if (event.type === 'error') return { ...message, content: `请求出错：${event.message || '未知错误'}` }
        return message
      }),
      updatedAt: nowIso(),
    }))
  }

  async function sendMessage(event: FormEvent) {
    event.preventDefault()
    if (isSending) {
      stopGeneration()
      return
    }
    const content = draft.trim()
    if (!content || !activeConversation) return
    if (hasParsingDocuments) {
      setNotice('\u8bf7\u7b49\u6587\u6863\u8bfb\u53d6\u5b8c\u6210\u540e\u518d\u53d1\u9001\u3002')
      return
    }
    if (!settings.baseUrl || !settings.model) {
      setNotice('请先在设置里选择商家并填写模型。')
      setView('settings')
      return
    }

    const attachedDocuments = readyConversationDocuments
    const sentDocumentIds = attachedDocuments.map((attachment) => attachment.id)
    const userMessage: Message = { id: createId(), role: 'user', content, createdAt: nowIso(), deepThink, webSearch, documentAttachments: attachedDocuments, branchIndex: 1, branchTotal: 1 }
    const assistantMessage: Message = { id: createId(), role: 'assistant', content: '', reasoning: '', createdAt: nowIso(), deepThink, webSearch, branchIndex: 1, branchTotal: 1 }
    const conversationId = activeConversation.id
    const history = [...activeConversation.messages, userMessage]
    const messagesForApi = history.map(({ role, content: text }) => ({ role, content: text }))
    const promptTokens = estimateTokens(history.map((message) => message.content).join('\n'))

    setNotice('')
    setDraft('')
    updateConversation(conversationId, (conversation) => ({
      ...conversation,
      title: conversation.messages.length ? conversation.title : getTitleFromMessage(content),
      messages: [...conversation.messages, userMessage, assistantMessage],
      updatedAt: nowIso(),
    }))
    setAutoFollowMode(true)
    followLatestNow()
    setIsSending(true)

    try {
      const controller = new AbortController()
      abortControllerRef.current = controller
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({ settings, messages: messagesForApi, options: buildChatOptions(), documentAttachments: attachedDocuments }),
      })

      if (!response.ok || !response.body) {
        const errorText = await response.text()
        throw new Error(errorText || `请求失败：${response.status}`)
      }

      let streamHadError = false
      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffered = ''
      while (true) {
        const { value, done } = await reader.read()
        if (done) break
        buffered += decoder.decode(value, { stream: true })
        const lines = buffered.split(/\r?\n/)
        buffered = lines.pop() || ''
        for (const line of lines) {
          if (!line.trim()) continue
          try {
            const parsed = JSON.parse(line) as StreamEvent
            if (parsed.type === 'error') streamHadError = true
            applyStreamEvent(parsed, conversationId, assistantMessage.id, promptTokens)
          } catch {
            continue
          }
        }
      }
      if (!streamHadError && !controller.signal.aborted) {
        clearPendingDocuments(conversationId, sentDocumentIds)
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        applyStreamEvent({ type: 'content', value: '\n\n[已停止]' }, conversationId, assistantMessage.id, promptTokens)
      } else {
        applyStreamEvent({ type: 'error', message: error instanceof Error ? error.message : '未知错误' }, conversationId, assistantMessage.id, promptTokens)
      }
    } finally {
      applyStreamEvent({ type: 'done' }, conversationId, assistantMessage.id, promptTokens, abortControllerRef.current?.signal.aborted || false)
      abortControllerRef.current = null
      setIsSending(false)
    }
  }
  function switchUserBranch(messageId: string, direction: -1 | 1) {
    if (!activeConversation || isSending) return
    updateConversation(activeConversation.id, (conversation) => {
      const index = conversation.messages.findIndex((message) => message.id === messageId)
      const message = conversation.messages[index]
      if (index < 0 || !message || message.role !== 'user') return conversation
      const synced = syncUserBranch(message, conversation.messages.slice(index + 1))
      const variants = messageVariants(synced)
      if (variants.length <= 1) return conversation
      const current = Math.min(Math.max(synced.branchIndex || 1, 1), variants.length)
      const next = ((current - 1 + direction + variants.length) % variants.length) + 1
      const variant = variants[next - 1]
      const nextUser = applyMessageVariant({ ...synced, variants }, variant, next, variants.length)
      return {
        ...conversation,
        messages: [...conversation.messages.slice(0, index), nextUser, ...(variant.tail || [])],
        updatedAt: nowIso(),
      }
    })
  }

  function startEditingUserMessage(message: Message) {
    if (isSending) return
    setEditingUserId(message.id)
    setEditingDraft(message.content)
  }

  async function submitUserEdit(messageId: string) {
    if (isSending || !activeConversation) return
    const content = editingDraft.trim()
    if (!content) return
    const index = activeConversation.messages.findIndex((message) => message.id === messageId)
    const currentUser = activeConversation.messages[index]
    if (index < 0 || !currentUser || currentUser.role !== 'user') return
    const syncedUser = syncUserBranch(currentUser, activeConversation.messages.slice(index + 1))
    const previousVariants = messageVariants(syncedUser)
    const nextBranchTotal = previousVariants.length + 1
    const editDocuments = readyConversationDocuments.length ? readyConversationDocuments : (syncedUser.documentAttachments || [])
    const userMessage: Message = { ...syncedUser, content, createdAt: nowIso(), documentAttachments: editDocuments, branchIndex: nextBranchTotal, branchTotal: nextBranchTotal, variants: previousVariants }
    const assistantMessage: Message = { id: createId(), role: 'assistant', content: '', reasoning: '', createdAt: nowIso(), deepThink, webSearch, branchIndex: 1, branchTotal: 1 }
    const history = [...activeConversation.messages.slice(0, index), userMessage]
    const messagesForApi = history.map(({ role, content: text }) => ({ role, content: text }))
    const promptTokens = estimateTokens(history.map((message) => message.content).join('\n'))
    const conversationId = activeConversation.id
    setEditingUserId(null)
    setEditingDraft('')
    updateConversation(conversationId, (conversation) => ({
      ...conversation,
      messages: [...conversation.messages.slice(0, index), userMessage, assistantMessage],
      updatedAt: nowIso(),
    }))
    setAutoFollowMode(true)
    followLatestNow()
    setIsSending(true)
    try {
      const controller = new AbortController()
      abortControllerRef.current = controller
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({ settings, messages: messagesForApi, options: buildChatOptions(), documentAttachments: editDocuments }),
      })
      if (!response.ok || !response.body) throw new Error(await response.text() || `请求失败：${response.status}`)
      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffered = ''
      while (true) {
        const { value, done } = await reader.read()
        if (done) break
        buffered += decoder.decode(value, { stream: true })
        const lines = buffered.split(/\r?\n/)
        buffered = lines.pop() || ''
        for (const line of lines) {
          if (!line.trim()) continue
          const parsed = JSON.parse(line) as StreamEvent
          applyStreamEvent(parsed, conversationId, assistantMessage.id, promptTokens)
        }
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') applyStreamEvent({ type: 'content', value: '\n\n[已停止]' }, conversationId, assistantMessage.id, promptTokens)
      else applyStreamEvent({ type: 'error', message: error instanceof Error ? error.message : '未知错误' }, conversationId, assistantMessage.id, promptTokens)
    } finally {
      applyStreamEvent({ type: 'done' }, conversationId, assistantMessage.id, promptTokens, abortControllerRef.current?.signal.aborted || false)
      abortControllerRef.current = null
      setIsSending(false)
    }
  }
  function switchMessageBranch(messageId: string, direction: -1 | 1) {
    if (!activeConversation || isSending) return
    updateConversation(activeConversation.id, (conversation) => ({
      ...conversation,
      messages: conversation.messages.map((message) => {
        if (message.id !== messageId || message.role !== 'assistant') return message
        const variants = messageVariants(syncCurrentVariant(message))
        if (variants.length <= 1) return message
        const current = Math.min(Math.max(message.branchIndex || 1, 1), variants.length)
        const next = ((current - 1 + direction + variants.length) % variants.length) + 1
        return applyMessageVariant({ ...message, variants }, variants[next - 1], next, variants.length)
      }),
      updatedAt: nowIso(),
    }))
  }
  async function retryMessage(messageId: string) {
    if (isSending || !activeConversation) return
    const index = activeConversation.messages.findIndex((message) => message.id === messageId)
    const previousUser = [...activeConversation.messages.slice(0, index)].reverse().find((message) => message.role === 'user')
    if (!previousUser) return
    const oldAssistant = syncCurrentVariant(activeConversation.messages[index])
    const previousVariants = messageVariants(oldAssistant)
    const nextBranchTotal = previousVariants.length + 1
    const assistantMessage: Message = { id: createId(), role: 'assistant', content: '', reasoning: '', createdAt: nowIso(), deepThink, webSearch, branchIndex: nextBranchTotal, branchTotal: nextBranchTotal, variants: previousVariants }
    const retryDocuments = previousUser.documentAttachments || []
    const history = activeConversation.messages.slice(0, index).filter((message) => message.role !== 'assistant' || message.content.trim())
    const messagesForApi = history.map(({ role, content: text }) => ({ role, content: text }))
    const promptTokens = estimateTokens(history.map((message) => message.content).join('\n'))
    const conversationId = activeConversation.id

    updateConversation(conversationId, (conversation) => ({
      ...conversation,
      messages: [...conversation.messages.slice(0, index), assistantMessage, ...conversation.messages.slice(index + 1)],
      updatedAt: nowIso(),
    }))
    setIsSending(true)

    try {
      const controller = new AbortController()
      abortControllerRef.current = controller
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({ settings, messages: messagesForApi, options: buildChatOptions(), documentAttachments: retryDocuments }),
      })
      if (!response.ok || !response.body) throw new Error(await response.text() || `请求失败：${response.status}`)
      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffered = ''
      while (true) {
        const { value, done } = await reader.read()
        if (done) break
        buffered += decoder.decode(value, { stream: true })
        const lines = buffered.split(/\r?\n/)
        buffered = lines.pop() || ''
        for (const line of lines) {
          if (!line.trim()) continue
          const parsed = JSON.parse(line) as StreamEvent
          applyStreamEvent(parsed, conversationId, assistantMessage.id, promptTokens)
        }
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') applyStreamEvent({ type: 'content', value: '\n\n[已停止]' }, conversationId, assistantMessage.id, promptTokens)
      else applyStreamEvent({ type: 'error', message: error instanceof Error ? error.message : '未知错误' }, conversationId, assistantMessage.id, promptTokens)
    } finally {
      applyStreamEvent({ type: 'done' }, conversationId, assistantMessage.id, promptTokens, abortControllerRef.current?.signal.aborted || false)
      abortControllerRef.current = null
      setIsSending(false)
    }
  }
  function exportBackup() {
    const backup: Backup = { version: 1, exportedAt: nowIso(), settings, conversations }
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `ai-talking-backup-${new Date().toISOString().slice(0, 10)}.json`
    anchor.click()
    URL.revokeObjectURL(url)
  }

  async function importBackground(file: File) {
    try {
      const imageUrl = await normalizeBackgroundImage(file)
      setSettings((current) => ({
        ...current,
        theme: { ...current.theme, backgroundImage: imageUrl, backgroundImageName: file.name },
      }))
      setNotice(`\u80cc\u666f\u56fe\u7247\u5df2\u5bfc\u5165\uff1a${file.name}`)
    } catch (error) {
      setNotice(error instanceof Error ? error.message : '\u56fe\u7247\u8bfb\u53d6\u5931\u8d25\uff0c\u8bf7\u6362\u4e00\u5f20\u56fe\u7247\u518d\u8bd5\u3002')
    } finally {
      if (backgroundInputRef.current) backgroundInputRef.current.value = ''
    }
  }

  async function importBackup(file: File) {
    try {
      const backup = JSON.parse(await file.text()) as Backup
      if (!backup.settings || !Array.isArray(backup.conversations)) throw new Error('备份格式不正确')
      const importedConversations = backup.conversations.length ? backup.conversations.map((conversation) => normalizeConversation(conversation as Conversation)) : [createConversation()]
      setSettings(normalizeSettings(backup.settings))
      setConversations(importedConversations)
      setActiveId(importedConversations[0].id)
      setNotice('备份已导入。')
    } catch (error) {
      setNotice(error instanceof Error ? error.message : '未知错误')
    }
  }

  return (
    <main className={`shell theme-${settings.theme.mode} bg-${settings.theme.backgroundScope} ${sidebarCollapsed ? 'sidebar-collapsed' : ''} ${settings.theme.showAvatars ? 'avatars-visible' : 'avatars-hidden'}`} style={themeStyle}>
      <div className="shared-background app-background" aria-hidden="true"><div className="background-base" /><div className="background-image" /><div className="background-overlay" /></div>
      <aside className="rail" aria-label="主导航">
        <div className="brand">A</div>
        <IconButton label={sidebarCollapsed ? '展开侧边栏' : '收起侧边栏'} active={!sidebarCollapsed} onClick={() => setSidebarCollapsed((value) => !value)}>≡</IconButton>
        <IconButton label="新对话" onClick={startNewConversation}>+</IconButton>
        <IconButton label="设置" active={view === 'settings'} onClick={() => setView('settings')}>⚙</IconButton>
      </aside>

      <section className="conversation-list" aria-label="对话列表">
        <div className="list-header">
          <strong>AI Talking</strong>
        </div>
        <div className="provider-card">
          <span>{settings.providerName}</span>
          <small>{settings.model || '未选择模型'}</small>
        </div>
        <div className="threads">
          {conversationGroups.map((group) => (
            <section className="thread-group" key={group.label}>
              <h3>{group.label}</h3>
              {group.items.map((conversation) => (
                <div
                  className={`thread ${conversation.id === activeId ? 'selected' : ''} ${threadMenu === conversation.id ? 'menu-open' : ''}`}
                  key={conversation.id}
                  onContextMenu={(event) => {
                    event.preventDefault()
                    setThreadMenu(conversation.id)
                  }}
                >
                  <button
                    className="thread-main"
                    type="button"
                    onClick={() => {
                      setActiveId(conversation.id)
                      setView('chat')
                      setThreadMenu(null)
                    }}
                  >
                    <span>{conversation.title}</span>
                    <small>{conversation.messages.at(-1)?.content.slice(0, 34) || '暂无消息'}</small>
                  </button>
                  <button
                    className="thread-dots"
                    type="button"
                    aria-label="更多操作"
                    title="重命名 / 删除"
                    onClick={(event) => {
                      event.stopPropagation()
                      setThreadMenu((current) => (current === conversation.id ? null : conversation.id))
                    }}
                  >
                    ⋯
                  </button>
                  {threadMenu === conversation.id && (
                    <div className="thread-menu inline" onPointerDown={(event) => event.stopPropagation()} onClick={(event) => event.stopPropagation()}>
                      <button type="button" onMouseDown={(event) => { event.preventDefault(); event.stopPropagation(); renameConversation(conversation.id); setThreadMenu(null) }}>重命名</button>
                      <button className="danger" type="button" onMouseDown={(event) => { event.preventDefault(); event.stopPropagation(); deleteConversation(conversation.id); setThreadMenu(null) }}>删除</button>
                    </div>
                  )}
                </div>
              ))}
            </section>
          ))}
        </div>
      </section>

      {view === 'chat' ? (
        <section className="chat-pane">
          <header className="chat-header">
            <div>
              <h1>{activeConversation?.title || '新对话'}</h1>
              <p>{settings.providerName} / {settings.model || '未选择模型'}</p>
            </div>
          </header>

          <div className={`messages ${autoFollow ? 'is-following' : 'is-paused'}`} ref={messagesRef} onScroll={handleMessagesScroll}>
            {!activeConversation?.messages.length && (
              <div className="empty-state">
                <h2>开始新的对话</h2>
                <p>直接输入问题，AI 会按当前设置回复。</p>
              </div>
            )}
            {activeConversation?.messages.map((message, index) => (
              <article className={`message ${message.role}`} key={message.id} ref={message.role === 'user' ? (node) => setUserMessageRef(message.id, node) : undefined} data-message-id={message.id}>
                {settings.theme.showAvatars && <div className="avatar">{message.role === 'user' ? settings.userName.slice(0, 1) || '?' : 'AI'}</div>}
                <div className="message-main">
                  {(message.deepThink || message.webSearch || message.reasoning) && message.role === 'assistant' && (
                    <section className="reasoning">
                      <header>{message.webSearch ? '\u641c\u7d22 / \u601d\u8003' : '\u601d\u8003\u8fc7\u7a0b'}</header>
                      <div className="reasoning-text">{message.reasoning || (isSending && index === activeConversation.messages.length - 1 ? '\u6b63\u5728\u6574\u7406\u601d\u8003...' : '\u6682\u65e0\u601d\u8003\u5185\u5bb9')}</div>
                      {message.webSearch && Boolean(message.citations?.length) && (
                        <div className="reasoning-sources" aria-label="\u641c\u7d22\u6765\u6e90">
                          {message.citations?.map((source) => <CitationChip key={`${message.id}-${source.id}`} source={source} />)}
                        </div>
                      )}
                    </section>
                  )}
                  {message.role === 'user' && editingUserId === message.id ? (
                    <form className="edit-message" onSubmit={(event) => { event.preventDefault(); submitUserEdit(message.id) }}>
                      <textarea value={editingDraft} onChange={(event) => setEditingDraft(event.target.value)} autoFocus />
                      <div><button type="button" onClick={() => { setEditingUserId(null); setEditingDraft('') }}>取消</button><button type="submit" disabled={!editingDraft.trim()}>提交</button></div>
                    </form>
                  ) : (
                    <div className="bubble"><RenderMarkdown content={message.content || (isSending && index === activeConversation.messages.length - 1 ? '\u751f\u6210\u4e2d...' : '')} citations={message.citations} /></div>
                  )}
                  {message.role === 'user' && Boolean(message.documentAttachments?.length) && (
                    <div className="message-documents">
                      {message.documentAttachments?.map((attachment) => (
                        <span className="document-chip compact" key={message.id + '-' + attachment.id} title={attachment.name}>{attachment.name}{' \u00b7 '}{documentTypeLabel(attachment.type)}{' \u00b7 '}{formatBytes(attachment.size)}</span>
                      ))}
                    </div>
                  )}
                  {message.role === 'user' && (
                    <div className="user-actions">
                      <span>{formatTime(message.createdAt)}</span>
                      <button type="button" aria-label={'\u7f16\u8f91'} onClick={() => startEditingUserMessage(message)}>{'\u270e'}</button>
                      {Boolean(message.content.trim()) && <button type="button" title={'\u590d\u5236\u8fd9\u6761\u6d88\u606f'} aria-label={'\u590d\u5236\u8fd9\u6761\u6d88\u606f'} onClick={() => copyMessageText(message)}>{'\u29c9'}</button>}
                      {(message.branchTotal || 1) > 1 && (
                        <span className="branch-chip">
                          <button type="button" disabled={isSending} onClick={() => switchUserBranch(message.id, -1)}>{'\u2039'}</button>
                          <b>{message.branchIndex || 1}/{message.branchTotal || 1}</b>
                          <button type="button" disabled={isSending} onClick={() => switchUserBranch(message.id, 1)}>{'\u203a'}</button>
                        </span>
                      )}
                    </div>
                  )}
                  {message.role === 'assistant' && (message.completedAt || isSending) && (
                    <div className="meta-line">
                      <span>{message.tokenUsage ? `Input ${message.tokenUsage.prompt} tokens / Output ${message.tokenUsage.completion} tokens / Total ${message.tokenUsage.total} tokens` : 'tokens 统计中'}</span>
                      <span>时间 {message.completedAt ? formatTime(message.completedAt) : formatTime(nowIso())}</span>
                      {message.documentUsage && <span>{'\u6587\u6863\u8bfb\u53d6\uff1a\u7ea6'} {message.documentUsage.tokenEstimate} tokens</span>}
                      {message.interrupted && <span>已中断</span>}
                      {message.completedAt && (
                        <span className="branch-chip">
                          <button type="button" disabled={(message.branchTotal || 1) <= 1 || isSending} onClick={() => switchMessageBranch(message.id, -1)}>&lt;</button>
                          <b>{message.branchIndex || 1}/{message.branchTotal || 1}</b>
                          <button type="button" disabled={(message.branchTotal || 1) <= 1 || isSending} onClick={() => switchMessageBranch(message.id, 1)}>&gt;</button>
                        </span>
                      )}
                      {Boolean(message.content.trim()) && <button type="button" title="\u590d\u5236\u8fd9\u6761\u6d88\u606f" aria-label="\u590d\u5236\u8fd9\u6761\u6d88\u606f" onClick={() => copyMessageText(message)}>{'\u29c9'}</button>}
                      {sidebarCollapsed && message.completedAt && <button type="button" onClick={() => retryMessage(message.id)}>Retry</button>}
                    </div>
                  )}
                </div>
              </article>
            ))}
            <div ref={bottomRef} />
          </div>

          {userNavigatorMessages.length > 0 && (
            <nav className="message-navigator" aria-label="Conversation Message Navigator">
              {userNavigatorMessages.map((message) => (
                <button
                  className={message.id === activeUserMessageId ? 'active' : ''}
                  key={message.id}
                  type="button"
                  title={message.content}
                  onClick={() => jumpToUserMessage(message.id)}
                >
                  <span>{message.content}</span>
                </button>
              ))}
            </nav>
          )}

          {showJumpLatest && (
            <button className="jump-latest" type="button" onClick={() => scrollToLatest()}>
              ↓ 回到最新消息
            </button>
          )}

          <form className={`composer ${documentDragActive ? 'document-drag-active' : ''}`} onSubmit={sendMessage} onDragEnter={handleDocumentDragEnter} onDragOver={handleDocumentDragOver} onDragLeave={handleDocumentDragLeave} onDrop={handleDocumentDrop}>
            {documentDragActive && <div className="document-drop-hint">{'\u677e\u5f00\u4ee5\u4e0a\u4f20\u6587\u6863'}</div>}
            {conversationDocuments.length > 0 && (
              <div className="document-tray" aria-label={'\u5f53\u524d\u5bf9\u8bdd\u6587\u6863'}>
                {conversationDocuments.map((attachment) => (
                  <div className={'document-chip ' + attachment.status} key={attachment.id} title={attachment.error || attachment.charCount + ' \u5b57 / \u7ea6 ' + attachment.tokenEstimate + ' tokens'}>
                    <span className="document-icon">{'\ud83d\udcc4'}</span>
                    <span className="document-name">{attachment.name}</span>
                    <small>{documentTypeLabel(attachment.type)}{' \u00b7 '}{formatBytes(attachment.size)}{' \u00b7 '}{attachment.status === 'parsing' ? '\u8bfb\u53d6\u4e2d' : attachment.status === 'ready' ? '\u2713 \u5df2\u8bfb\u53d6' : '\u8bfb\u53d6\u5931\u8d25'}</small>
                    {attachment.status === 'parsing' && <i className="document-spinner" aria-hidden="true" />}
                    <button type="button" aria-label={'\u79fb\u9664\u6587\u6863'} onClick={() => removeDocument(attachment.id)}>{'\u00d7'}</button>
                  </div>
                ))}
              </div>
            )}
            <textarea
              ref={textareaRef}
              rows={1}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault()
                  event.currentTarget.form?.requestSubmit()
                }
              }}
              placeholder="给 AI 发送消息"
            />
            <div className="composer-bar">
              <div className="tool-group">
                <IconButton label="深度思考" active={deepThink} disabled={isSending} onClick={() => setDeepThink((value) => !value)}>T</IconButton>
                <IconButton label="联网搜索" active={webSearch} disabled={isSending} onClick={() => setWebSearch((value) => !value)}>⌕</IconButton>
                <IconButton label={'\u4e0a\u4f20\u6587\u6863'} disabled={isSending} onClick={() => documentInputRef.current?.click()}>+</IconButton>
                <input ref={documentInputRef} type="file" accept=".txt,.md,.markdown,.pdf,.docx,text/plain,text/markdown,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" multiple hidden onChange={(event) => event.target.files?.length && uploadDocuments(event.target.files)} />
                {kelivoContextUsage && <div className="context-usage-wrap">
                  <ContextUsageRing usage={kelivoContextUsage} draftTokens={draftTokens} onClick={() => setShowContextUsage((value) => !value)} />
                  {showContextUsage && <div className="context-usage-popover">
                    <strong>Kelivo 上下文</strong>
                    <div><span>已用</span><b>{formatTokens(Math.min(kelivoContextUsage.contextWindow, Math.max(kelivoContextUsage.managedTokens, kelivoContextUsage.actualInputTokens || 0) + draftTokens))}</b></div>
                    <div><span>剩余</span><b>{formatTokens(Math.max(0, kelivoContextUsage.contextWindow - Math.max(kelivoContextUsage.managedTokens, kelivoContextUsage.actualInputTokens || 0) - draftTokens))}</b></div>
                    <div><span>总容量</span><b>{formatTokens(kelivoContextUsage.contextWindow)}</b></div>
                    <div><span>本次 API 输入</span><b>{kelivoContextUsage.actualInputTokens ? formatTokens(kelivoContextUsage.actualInputTokens) : '等待 Usage'}</b></div>
                    <div><span>Token 构成</span><b>系统 {formatTokens(kelivoContextUsage.systemTokens)} · 工具 {formatTokens(kelivoContextUsage.toolTokens)} · 文档 {formatTokens(kelivoContextUsage.documentTokens)}</b></div>
                    <div><span>压缩状态</span><b>{kelivoContextUsage.compressionTriggered ? '已压缩历史' : kelivoContextUsage.mode === 'local_estimate' ? '本地估算' : '完整上下文'}</b></div>
                    <small>优先显示本次请求的实际上下文诊断；输入中的增量按本地估算。</small>
                  </div>}
                </div>}
                <label className="length-control" title="auto: no fixed target; custom enables continuation guard">
                  <span>{'\u957f\u5ea6'}</span>
                  <select value={activeConversation?.responseLengthMode || 'auto'} disabled={isSending} onChange={(event) => setConversationLength({ responseLengthMode: event.target.value as ResponseLengthMode })}>
                    <option value="auto">{'\u81ea\u52a8'}</option>
                    <option value="brief">{'\u7b80\u77ed'}</option>
                    <option value="standard">{'\u6807\u51c6'}</option>
                    <option value="detailed">{'\u8be6\u7ec6'}</option>
                    <option value="custom">{'\u81ea\u5b9a\u4e49'}</option>
                  </select>
                </label>
                {(activeConversation?.responseLengthMode || 'auto') === 'custom' && (
                  <label className="target-chars" title="custom target chars enables under-length continuation">
                    <span>{'\u76ee\u6807\u5b57\u6570'}</span>
                    <input type="number" min="300" max="12000" step="100" value={activeConversation?.targetChars || 3000} disabled={isSending} onChange={(event) => setConversationLength({ targetChars: Number(event.target.value) })} />
                  </label>
                )}
                {deepThink && (
                  <label className="thinking-slider" title="越靠右思考越强，token 消耗越高">
                    <span>Thinking</span>
                    <input type="range" min="1" max="100" value={thinkingLevel} disabled={isSending} onChange={(event) => setThinkingLevel(Number(event.target.value))} />
                    <b>{thinkingLabel(thinkingLevel)}</b>
                  </label>
                )}
                <IconButton label="清空输入" disabled={isSending || !draft} onClick={() => setDraft('')}>×</IconButton>
              </div>
              <button className={`send-button ${isSending ? 'stop' : ''}`} type={isSending ? 'button' : 'submit'} disabled={!isSending && (!draft.trim() || hasParsingDocuments)} aria-label={isSending ? '停止生成' : '发送'} onClick={isSending ? stopGeneration : undefined}>{isSending ? <span className="stop-mark" /> : <span className="send-mark">↑</span>}</button>
            </div>
          </form>
        </section>
      ) : (
        <section className="settings-pane">
          <header className="settings-header">
            <h1>设置</h1>
            <p>管理 API、模型、主题和备份。</p>
          </header>

          {notice && <div className="notice">{notice}</div>}

          <section className="panel">
            <div className="section-title"><h2>接口</h2><p>选择商家或手动填写 Base URL。</p></div>
            <div className="settings-grid">
              <label><span>你的名字</span><input value={settings.userName} onChange={(event) => setSettings({ ...settings, userName: event.target.value })} /></label>
              <div className="provider-picker">
                <span>商家</span>
                <div>
                  {providers.map((provider) => (
                    <button className={settings.providerId === provider.id ? 'selected' : ''} key={provider.id} type="button" onClick={() => chooseProvider(provider.id)}>
                      <strong>{provider.name}</strong>
                      <small>{provider.note}</small>
                    </button>
                  ))}
                </div>
              </div>
              <label><span>Base URL</span><input value={settings.baseUrl} onChange={(event) => setSettings({ ...settings, baseUrl: event.target.value, providerId: 'custom', providerName: '自定义' })} /></label>
              <label><span>模型</span><input value={settings.model} onChange={(event) => setSettings({ ...settings, model: event.target.value })} /></label>
              <label className="wide"><span>API Key</span><input type="password" value={settings.apiKey} onChange={(event) => setSettings({ ...settings, apiKey: event.target.value })} placeholder="只保存在本地浏览器" /></label>
            </div>
          </section>
          <section className="panel settings-section">
            <div className="section-title"><h2>上下文管理</h2><p>原有模式完全沿用当前经济预算；Kelivo 模式按模型容量接近上限才压缩。</p></div>
            <div className="settings-grid">
              <label><span>上下文模式</span><select value={settings.contextMode} onChange={(event) => { setSettings((current) => ({ ...current, contextMode: event.target.value as ContextMode })); setContextUsage(null); setShowContextUsage(false) }}><option value="original">原有模式（默认）</option><option value="kelivo">Kelivo 模式</option></select></label>
              {settings.contextMode === 'kelivo' && <label><span>当前供应商 / 模型容量</span><input type="number" min="1024" max="1048576" step="1024" list="context-window-options" value={settings.contextWindowOverrides[contextOverrideKey(settings, settings.model)] || ''} placeholder={`自动识别：${formatTokens(resolveKelivoContextWindow(settings))}`} onChange={(event) => { const value = Math.min(1048576, Math.max(0, Number(event.target.value) || 0)); const key = contextOverrideKey(settings, settings.model); setSettings((current) => { const contextWindowOverrides = { ...current.contextWindowOverrides }; if (value) contextWindowOverrides[key] = value; else delete contextWindowOverrides[key]; return { ...current, contextWindowOverrides } }) }} /></label>}
              {settings.contextMode === 'kelivo' && <datalist id="context-window-options"><option value="32768">32K</option><option value="65536">64K</option><option value="128000">128K</option><option value="200000">200K</option><option value="1048576">1M</option></datalist>}
            </div>
            {settings.contextMode === 'kelivo' && <p className="muted">此手动值只绑定当前供应商与模型：{settings.providerName} / {settings.model || '未选择模型'}。留空则使用本地模型规格识别，不会查询或调用收费接口。</p>}
          </section>
          <section className="panel settings-section theme-section">
            <div className="section-title"><h2>主题与颜色</h2><p>控制应用的基础颜色、模式和 Hover 状态。</p></div>
            <div className="settings-grid theme-grid">
              <label><span>颜色模式</span><select value={settings.theme.mode} onChange={(event) => setTheme({ mode: event.target.value as ThemeSettings['mode'] })}><option value="system">跟随系统</option><option value="light">浅色</option><option value="dark">深色</option></select></label>
              <label><span>背景颜色</span><input type="color" value={settings.theme.backgroundColor} onChange={(event) => setTheme({ backgroundColor: event.target.value })} /></label>
              <label><span>字体颜色</span><input type="color" value={settings.theme.textColor} onChange={(event) => setTheme({ textColor: event.target.value })} /></label>
              <label><span>左侧 Hover 背景</span><input type="color" value={settings.theme.hoverBackgroundColor} onChange={(event) => setTheme({ hoverBackgroundColor: event.target.value })} /></label>
            </div>
          </section>

          <section className="panel settings-section">
            <div className="section-title"><h2>背景</h2><p>图片亮度、对比度、饱和度、模糊、透明度和暗色遮罩彼此独立。</p></div>
            <div className="settings-grid theme-grid">
              <label><span>背景应用范围</span><select value={settings.theme.backgroundScope} onChange={(event) => setTheme({ backgroundScope: event.target.value as ThemeSettings['backgroundScope'] })}><option value="global">全局</option><option value="chat">仅聊天区域</option></select></label>
              <label><span>图片亮度 {settings.theme.backgroundBrightness}%</span><input type="range" min="0" max="200" value={settings.theme.backgroundBrightness} onChange={(event) => setTheme({ backgroundBrightness: Number(event.target.value) })} /></label>
              <label><span>图片对比度 {settings.theme.backgroundContrast}%</span><input type="range" min="0" max="200" value={settings.theme.backgroundContrast} onChange={(event) => setTheme({ backgroundContrast: Number(event.target.value) })} /></label>
              <label><span>图片饱和度 {settings.theme.backgroundSaturation}%</span><input type="range" min="0" max="200" value={settings.theme.backgroundSaturation} onChange={(event) => setTheme({ backgroundSaturation: Number(event.target.value) })} /></label>
              <label><span>图片模糊 {settings.theme.backgroundBlur}px</span><input type="range" min="0" max="30" value={settings.theme.backgroundBlur} onChange={(event) => setTheme({ backgroundBlur: Number(event.target.value) })} /></label>
              <label><span>图片透明度 {settings.theme.backgroundOpacity}%</span><input type="range" min="0" max="100" value={settings.theme.backgroundOpacity} onChange={(event) => setTheme({ backgroundOpacity: Number(event.target.value) })} /></label>
              <label><span>暗色遮罩 {settings.theme.backgroundDarkOverlay}%</span><input type="range" min="0" max="100" value={settings.theme.backgroundDarkOverlay} onChange={(event) => setTheme({ backgroundDarkOverlay: Number(event.target.value) })} /></label>
              <div className="background-upload wide">
                <span>背景图片</span>
                <div>
                  <button className="plain-action" type="button" onClick={() => backgroundInputRef.current?.click()}>{settings.theme.backgroundImage ? `已选择：${settings.theme.backgroundImageName || '背景图片'}` : '选择背景图片'}</button>
                  {settings.theme.backgroundImage && <button className="plain-action" type="button" onClick={() => setTheme({ backgroundImage: '', backgroundImageName: '' })}>清除背景图</button>}
                </div>
                <input ref={backgroundInputRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/*" hidden onChange={(event) => event.target.files?.[0] && importBackground(event.target.files[0])} />
              </div>
            </div>
          </section>

          <section className="panel settings-section">
            <div className="section-title"><h2>界面与毛玻璃</h2><p>只调整 UI 的 backdrop blur，不影响背景图片本身。</p></div>
            <div className="settings-grid theme-grid">
              <label><span>面板毛玻璃 {settings.theme.panelGlassBlur}px</span><input type="range" min="0" max="40" value={settings.theme.panelGlassBlur} onChange={(event) => setTheme({ panelGlassBlur: Number(event.target.value) })} /></label>
              <label><span>聊天气泡毛玻璃 {settings.theme.bubbleGlassBlur}px</span><input type="range" min="0" max="40" value={settings.theme.bubbleGlassBlur} onChange={(event) => setTheme({ bubbleGlassBlur: Number(event.target.value) })} /></label>
              <label><span>输入框毛玻璃 {settings.theme.composerGlassBlur}px</span><input type="range" min="0" max="40" value={settings.theme.composerGlassBlur} onChange={(event) => setTheme({ composerGlassBlur: Number(event.target.value) })} /></label>
              <label><span>边栏背景模糊 {settings.theme.sidebarGlassBlur}px</span><input type="range" min="0" max="40" value={settings.theme.sidebarGlassBlur} onChange={(event) => setTheme({ sidebarGlassBlur: Number(event.target.value) })} /></label>
              <label><span>左侧透明度 {settings.theme.sidebarOpacity}%</span><input type="range" min="0" max="100" value={settings.theme.sidebarOpacity} onChange={(event) => setTheme({ sidebarOpacity: Number(event.target.value) })} /></label>
              <label><span>Hover / 选中毛玻璃 {settings.theme.hoverGlassBlur}px</span><input type="range" min="0" max="40" value={settings.theme.hoverGlassBlur} onChange={(event) => setTheme({ hoverGlassBlur: Number(event.target.value) })} /></label>
            </div>
          </section>

          <section className="panel settings-section">
            <div className="section-title"><h2>聊天气泡</h2><p>分别调整用户和 AI 消息的颜色与透明度。</p></div>
            <div className="settings-grid theme-grid">
              <label><span>用户气泡</span><input type="color" value={settings.theme.userBubbleColor} onChange={(event) => setTheme({ userBubbleColor: event.target.value })} /></label>
              <label><span>用户气泡透明度 {settings.theme.userBubbleOpacity}%</span><input type="range" min="0" max="100" value={settings.theme.userBubbleOpacity} onChange={(event) => setTheme({ userBubbleOpacity: Number(event.target.value) })} /></label>
              <label><span>AI 气泡</span><input type="color" value={settings.theme.assistantBubbleColor === 'transparent' ? '#ffffff' : settings.theme.assistantBubbleColor} onChange={(event) => setTheme({ assistantBubbleColor: event.target.value })} /></label>
              <label><span>AI 气泡透明度 {settings.theme.assistantBubbleOpacity}%</span><input type="range" min="0" max="100" value={settings.theme.assistantBubbleOpacity} onChange={(event) => setTheme({ assistantBubbleOpacity: Number(event.target.value) })} /></label>
            </div>
          </section>

          <section className="panel settings-section">
            <div className="section-title"><h2>搜索 / 思考 与 Token</h2><p>调整推理区和 Token 信息气泡的文字、背景和透明度。</p></div>
            <div className="settings-grid theme-grid">
              <label><span>思考文字</span><input type="color" value={settings.theme.reasoningTextColor} onChange={(event) => setTheme({ reasoningTextColor: event.target.value })} /></label>
              <label><span>思考背景</span><input type="color" value={settings.theme.reasoningBackgroundColor} onChange={(event) => setTheme({ reasoningBackgroundColor: event.target.value })} /></label>
              <label><span>思考背景透明度 {settings.theme.reasoningBackgroundOpacity}%</span><input type="range" min="0" max="100" value={settings.theme.reasoningBackgroundOpacity} onChange={(event) => setTheme({ reasoningBackgroundOpacity: Number(event.target.value) })} /></label>
              <label><span>Token 文字</span><input type="color" value={settings.theme.tokenTextColor} onChange={(event) => setTheme({ tokenTextColor: event.target.value })} /></label>
              <label><span>Token 气泡</span><input type="color" value={settings.theme.tokenBackgroundColor} onChange={(event) => setTheme({ tokenBackgroundColor: event.target.value })} /></label>
              <label><span>Token 气泡透明度 {settings.theme.tokenBackgroundOpacity}%</span><input type="range" min="0" max="100" value={settings.theme.tokenBackgroundOpacity} onChange={(event) => setTheme({ tokenBackgroundOpacity: Number(event.target.value) })} /></label>
            </div>
          </section>

          <section className="panel settings-section">
            <div className="section-title"><h2>文字与默认聊天</h2><p>设置字号和新对话默认工具开关。</p></div>
            <div className="settings-grid theme-grid">
              <label><span>字体大小 {settings.theme.fontSize}px</span><input type="range" min="13" max="22" value={settings.theme.fontSize} onChange={(event) => setTheme({ fontSize: Number(event.target.value) })} /></label>
              <label><span>显示头像</span><input type="checkbox" checked={settings.theme.showAvatars} onChange={(event) => setTheme({ showAvatars: event.target.checked })} /></label>

              <label><span>默认深度思考</span><input type="checkbox" checked={settings.defaultDeepThink} onChange={(event) => setSettings({ ...settings, defaultDeepThink: event.target.checked })} /></label>
              <label><span>默认联网搜索</span><input type="checkbox" checked={settings.defaultWebSearch} onChange={(event) => setSettings({ ...settings, defaultWebSearch: event.target.checked })} /></label>
            </div>
          </section>

          <section className="panel settings-section preview-section">
            <div className="section-title"><h2>实时预览</h2><p>单独展示背景、气泡、思考区和 Token 样式。</p></div>
            <div className="theme-preview" aria-label="外观预览">
              <div className="shared-background preview-background" aria-hidden="true"><div className="background-base" /><div className="background-image" /><div className="background-overlay" /></div>
              <div className="preview-title">当前外观</div>
              <section className="preview-reasoning">
                <header>搜索 / 思考</header>
                <p>这里会显示推理、搜索整理过程。文字、背景、透明度和毛玻璃会跟随设置变化。</p>
              </section>
              <div className="preview-ai">这是 AI 回复示例，Markdown、引用和正文会使用当前字体颜色。</div>
              <div className="preview-token">Input 128 tks / Output 256 tks / Total 384 tks · 12:30:05</div>
              <div className="preview-user">这是你的消息气泡示例。</div>
            </div>
          </section>

          <section className="panel search-log-panel">
            <div className="panel-title"><div><h2>{'\u8054\u7f51\u641c\u7d22\u65e5\u5fd7'}</h2><p>{'\u53ea\u4fdd\u7559\u6700\u65b0\u4e00\u6b21\u8054\u7f51\u7684\u94fe\u8def\u6458\u8981\uff1b\u590d\u5236\u4f1a\u590d\u5236\u8fd9\u4e00\u6b21\u7684\u5168\u90e8\u65e5\u5fd7\u3002'}</p></div><div className="actions"><button type="button" onClick={refreshSearchLogs}>{'\u5237\u65b0'}</button><button type="button" onClick={copySearchLogs} disabled={!searchLogs.length}>{'\u590d\u5236\u5168\u90e8'}</button><button type="button" onClick={clearSearchLogs} disabled={!searchLogs.length}>{'\u6e05\u7a7a'}</button></div></div>
            <div className="search-log-list">
              {searchLogs.length === 0 && <p className="muted">{'\u6682\u65e0\u8054\u7f51\u641c\u7d22\u65e5\u5fd7'}</p>}
              {visibleSearchLogs.map((log) => (
                <details className="search-log-entry" key={log.id}>
                  <summary><strong>{log.stage || log.provider}</strong><span>{log.provider || '-'}</span><span>{log.httpStatus || (log.timeout ? 'timeout' : 'pending')}</span><span>{log.elapsedMs}ms</span><span>parsed {log.parsedCount}</span><span>{log.message || '-'}</span></summary>
                  <dl>
                    <div><dt>recorded</dt><dd>{log.recordedAt}</dd></div>
                    <div><dt>query</dt><dd>{log.query}</dd></div>
                    <div><dt>attempt</dt><dd>{log.attempt || '-'}</dd></div>
                    <div><dt>url</dt><dd>{log.finalUrl || '-'}</dd></div>
                    <div><dt>type</dt><dd>{log.contentType || '-'}</dd></div>
                    <div><dt>HTTP Date</dt><dd>{log.httpDate || '-'}</dd></div>
                    <div><dt>final</dt><dd>{log.finalProvider || '-'}</dd></div>
                    <div><dt>error</dt><dd>{log.timeout ? 'timeout' : log.errorCode || '-'} {log.errorMessage}</dd></div>
                  </dl>
                  <pre>{log.responsePreview || '-'}</pre>
                </details>
              ))}
              {searchLogs.length > visibleSearchLogs.length && <p className="muted">{'\u8fd8\u6709 '}{searchLogs.length - visibleSearchLogs.length}{' \u6761\u5df2\u9690\u85cf\uff0c\u590d\u5236\u65f6\u4f1a\u4e00\u8d77\u5305\u542b\u3002'}</p>}
            </div>
          </section>
          <section className="panel token-panel">
            <div className="section-title"><h2>Token 消耗</h2><p>优先使用接口返回的 usage；没有 usage 时显示本地估算。</p></div>
            <TokenChart conversations={conversations} />
          </section>

          <section className="panel">
            <div className="panel-title"><div><h2>MCP 链接</h2><p>暂时保留配置，不参与联网搜索。</p></div><IconButton label="添加 MCP" onClick={addMcpServer}>+</IconButton></div>
            <div className="mcp-list">
              {settings.mcpServers.length === 0 && <p className="muted">暂无 MCP 链接</p>}
              {settings.mcpServers.map((server) => (
                <div className="mcp-row" key={server.id}>
                  <input value={server.name} onChange={(event) => updateMcpServer(server.id, { name: event.target.value })} />
                  <select value={server.transport} onChange={(event) => updateMcpServer(server.id, { transport: event.target.value as McpServer['transport'] })}><option value="http">HTTP</option><option value="sse">SSE</option><option value="stdio">stdio</option></select>
                  <input value={server.endpoint} onChange={(event) => updateMcpServer(server.id, { endpoint: event.target.value })} placeholder="URL 或命令" />
                  <label className="toggle"><input type="checkbox" checked={server.enabled} onChange={(event) => updateMcpServer(server.id, { enabled: event.target.checked })} />启用</label>
                  <IconButton label="删除" onClick={() => removeMcpServer(server.id)}>×</IconButton>
                </div>
              ))}
            </div>
          </section>

          <section className="panel">
            <div className="panel-title"><div><h2>备份</h2><p>导出或导入设置、对话和 MCP 配置。</p></div><div className="actions"><IconButton label="导出 JSON" onClick={exportBackup}>↓</IconButton><IconButton label="导入 JSON" onClick={() => fileInputRef.current?.click()}>↑</IconButton><input ref={fileInputRef} type="file" accept="application/json" hidden onChange={(event) => event.target.files?.[0] && importBackup(event.target.files[0])} /></div></div>
          </section>
        </section>
      )}
    </main>
  )
}

export default App





































