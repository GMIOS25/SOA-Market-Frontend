import { env } from '@/lib/env'
import { authFetch } from './auth-fetch'

/*
 * Helper kỹ thuật WebSocket dùng chung cho SVC-CHT (V2-P0-T11.4, ADR-06).
 * - Luôn xin ticket 1 lần qua `POST /v1/chat/ws-ticket` (có Authorization header qua `authFetch`).
 * - TUYỆT ĐỐI không truyền JWT accessToken trong query string `/v1/chat/ws`.
 * - Tự động reconnect với exponential backoff + jitter khi mất kết nối bất thường,
 *   lắng nghe sự kiện `online` & `visibilitychange`, và gọi `onReconnectSync(lastCursor)`
 *   sau khi kết nối lại để client đồng bộ bù qua REST (`after=<cursor>`).
 */

export type WSConnectionState = 'idle' | 'connecting' | 'open' | 'reconnecting' | 'closed'

export type TicketAuthMode = 'query' | 'subprotocol'

export type WSTicketResponse = {
  ticket: string
  expiresInSeconds?: number
}

export type WSClientOptions = {
  ticketPath?: string
  wsPath?: string
  baseUrl?: string
  authMode?: TicketAuthMode
  baseDelayMs?: number
  maxDelayMs?: number
  maxRetries?: number
  jitterRatio?: number
  fetchFn?: (input: Request) => Promise<Response>
  WebSocketCtor?: typeof WebSocket
  randomFn?: () => number
  onMessage?: (event: MessageEvent) => void
  onStateChange?: (state: WSConnectionState) => void
  onReconnectSync?: (lastCursor: string | null) => void | Promise<void>
  onError?: (error: Error) => void
}

const DEFAULT_TICKET_PATH = '/v1/chat/ws-ticket'
const DEFAULT_WS_PATH = '/v1/chat/ws'
const DEFAULT_BASE_DELAY_MS = 1000
const DEFAULT_MAX_DELAY_MS = 30_000
const DEFAULT_MAX_RETRIES = 10
const DEFAULT_JITTER_RATIO = 0.25
const WS_TICKET_SUBPROTOCOL_PREFIX = 'soa-ws-ticket.'

function toWebSocketOrigin(rawBaseUrl: string): string {
  const fallback = typeof window !== 'undefined' ? window.location.origin : 'http://localhost'
  const base = rawBaseUrl.trim() || fallback
  const url = new URL(base, fallback)
  url.protocol = url.protocol === 'https:' || url.protocol === 'wss:' ? 'wss:' : 'ws:'
  url.pathname = ''
  url.search = ''
  url.hash = ''
  return url.toString().replace(/\/+$/, '')
}

function buildWSUrl(baseUrl: string, wsPath: string, ticket: string, authMode: TicketAuthMode): string {
  const origin = toWebSocketOrigin(baseUrl)
  const path = wsPath.startsWith('/') ? wsPath : `/${wsPath}`
  if (authMode === 'subprotocol') {
    return `${origin}${path}`
  }
  return `${origin}${path}?ticket=${encodeURIComponent(ticket)}`
}

export function computeBackoffDelayMs(
  attempt: number,
  options: { baseDelayMs?: number; maxDelayMs?: number; jitterRatio?: number; randomFn?: () => number } = {},
): number {
  const baseDelayMs = options.baseDelayMs ?? DEFAULT_BASE_DELAY_MS
  const maxDelayMs = options.maxDelayMs ?? DEFAULT_MAX_DELAY_MS
  const jitterRatio = options.jitterRatio ?? DEFAULT_JITTER_RATIO
  const randomFn = options.randomFn ?? Math.random
  const exp = Math.min(maxDelayMs, baseDelayMs * 2 ** Math.max(0, attempt))
  const jitter = exp * jitterRatio * randomFn()
  return Math.round(Math.min(maxDelayMs, exp + jitter))
}

export class WSClient {
  private readonly ticketPath: string
  private readonly wsPath: string
  private readonly baseUrl: string
  private readonly authMode: TicketAuthMode
  private readonly baseDelayMs: number
  private readonly maxDelayMs: number
  private readonly maxRetries: number
  private readonly jitterRatio: number
  private readonly fetchFn: (input: Request) => Promise<Response>
  private readonly WebSocketCtor: typeof WebSocket
  private readonly randomFn: () => number
  private readonly onMessage?: (event: MessageEvent) => void
  private readonly onStateChange?: (state: WSConnectionState) => void
  private readonly onReconnectSync?: (lastCursor: string | null) => void | Promise<void>
  private readonly onError?: (error: Error) => void

  private state: WSConnectionState = 'idle'
  private socket: WebSocket | null = null
  private lastCursor: string | null = null
  private manualClose = false
  private retryAttempt = 0
  private hasOpenedOnce = false
  private retryTimer: ReturnType<typeof setTimeout> | null = null
  private connectGen = 0
  private listenersAttached = false

  constructor(options: WSClientOptions = {}) {
    this.ticketPath = options.ticketPath ?? DEFAULT_TICKET_PATH
    this.wsPath = options.wsPath ?? DEFAULT_WS_PATH
    this.baseUrl = options.baseUrl ?? env.apiBaseUrl
    this.authMode = options.authMode ?? 'query'
    this.baseDelayMs = options.baseDelayMs ?? DEFAULT_BASE_DELAY_MS
    this.maxDelayMs = options.maxDelayMs ?? DEFAULT_MAX_DELAY_MS
    this.maxRetries = options.maxRetries ?? DEFAULT_MAX_RETRIES
    this.jitterRatio = options.jitterRatio ?? DEFAULT_JITTER_RATIO
    this.fetchFn = options.fetchFn ?? authFetch
    this.WebSocketCtor = options.WebSocketCtor ?? WebSocket
    this.randomFn = options.randomFn ?? Math.random
    this.onMessage = options.onMessage
    this.onStateChange = options.onStateChange
    this.onReconnectSync = options.onReconnectSync
    this.onError = options.onError
  }

  getState(): WSConnectionState {
    return this.state
  }

  getLastCursor(): string | null {
    return this.lastCursor
  }

  setCursor(cursor: string | null): void {
    this.lastCursor = cursor
  }

  connect(): Promise<void> {
    this.manualClose = false
    this.clearRetryTimer()
    this.attachBrowserListeners()
    return this.openConnection(false)
  }

  disconnect(): void {
    this.manualClose = true
    this.connectGen += 1
    this.clearRetryTimer()
    this.detachBrowserListeners()
    const current = this.socket
    this.socket = null
    if (current) {
      current.close(1000, 'client_disconnect')
    }
    this.setState('closed')
  }

  send(data: string | ArrayBufferLike | Blob | ArrayBufferView): boolean {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) {
      return false
    }
    this.socket.send(data)
    return true
  }

  private setState(next: WSConnectionState): void {
    if (this.state === next) return
    this.state = next
    this.onStateChange?.(next)
  }

  private clearRetryTimer(): void {
    if (this.retryTimer !== null) {
      clearTimeout(this.retryTimer)
      this.retryTimer = null
    }
  }

  private async requestTicket(): Promise<string> {
    const fallbackOrigin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost'
    const base = this.baseUrl.trim() || fallbackOrigin
    const ticketUrl = new URL(this.ticketPath, base.endsWith('/') ? base : `${base}/`).toString()
    const res = await this.fetchFn(
      new Request(ticketUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      }),
    )
    if (!res.ok) {
      throw new Error(`Không thể cấp WebSocket ticket (HTTP ${res.status})`)
    }
    const payload = (await res.json()) as Partial<WSTicketResponse>
    if (!payload.ticket || typeof payload.ticket !== 'string') {
      throw new Error('Phản hồi WebSocket ticket không hợp lệ')
    }
    return payload.ticket
  }

  private async openConnection(isReconnect: boolean): Promise<void> {
    const gen = ++this.connectGen
    this.setState(isReconnect ? 'reconnecting' : 'connecting')

    let ticket: string
    try {
      ticket = await this.requestTicket()
    } catch (err) {
      if (this.manualClose || gen !== this.connectGen) return
      const error = err instanceof Error ? err : new Error(String(err))
      this.onError?.(error)
      this.scheduleReconnect()
      return
    }

    if (this.manualClose || gen !== this.connectGen) return

    const url = buildWSUrl(this.baseUrl, this.wsPath, ticket, this.authMode)
    const protocols = this.authMode === 'subprotocol' ? [`${WS_TICKET_SUBPROTOCOL_PREFIX}${ticket}`] : undefined

    let ws: WebSocket
    try {
      ws = protocols ? new this.WebSocketCtor(url, protocols) : new this.WebSocketCtor(url)
    } catch (err) {
      const error = err instanceof Error ? err : new Error(String(err))
      this.onError?.(error)
      this.scheduleReconnect()
      return
    }

    this.socket = ws

    ws.addEventListener('open', () => {
      if (this.manualClose || gen !== this.connectGen) {
        ws.close(1000, 'stale_connection')
        return
      }
      const shouldSync = isReconnect || this.hasOpenedOnce
      this.hasOpenedOnce = true
      this.retryAttempt = 0
      this.setState('open')
      if (shouldSync) {
        void this.onReconnectSync?.(this.lastCursor)
      }
    })

    ws.addEventListener('message', (event) => {
      if (gen !== this.connectGen) return
      this.onMessage?.(event)
    })

    ws.addEventListener('error', () => {
      if (this.manualClose || gen !== this.connectGen) return
      this.onError?.(new Error('Kết nối WebSocket gặp sự cố'))
    })

    ws.addEventListener('close', () => {
      if (gen !== this.connectGen) return
      this.socket = null
      if (this.manualClose) {
        this.setState('closed')
        return
      }
      this.scheduleReconnect()
    })
  }

  private scheduleReconnect(): void {
    if (this.manualClose) {
      this.setState('closed')
      return
    }
    if (this.retryAttempt >= this.maxRetries) {
      this.setState('closed')
      this.onError?.(new Error('Đã vượt quá số lần thử kết nối lại WebSocket'))
      return
    }
    const delayMs = computeBackoffDelayMs(this.retryAttempt, {
      baseDelayMs: this.baseDelayMs,
      maxDelayMs: this.maxDelayMs,
      jitterRatio: this.jitterRatio,
      randomFn: this.randomFn,
    })
    this.retryAttempt += 1
    this.setState('reconnecting')
    this.clearRetryTimer()
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null
      if (!this.manualClose) {
        void this.openConnection(true)
      }
    }, delayMs)
  }

  private readonly handleOnline = (): void => {
    if (this.manualClose || this.state === 'open' || this.state === 'connecting') return
    this.retryAttempt = 0
    this.clearRetryTimer()
    void this.openConnection(true)
  }

  private readonly handleVisibilityChange = (): void => {
    if (typeof document === 'undefined' || document.visibilityState !== 'visible') return
    if (this.manualClose || this.state === 'open' || this.state === 'connecting') return
    this.clearRetryTimer()
    void this.openConnection(true)
  }

  private attachBrowserListeners(): void {
    if (this.listenersAttached) return
    if (typeof window !== 'undefined') {
      window.addEventListener('online', this.handleOnline)
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.handleVisibilityChange)
    }
    this.listenersAttached = true
  }

  private detachBrowserListeners(): void {
    if (!this.listenersAttached) return
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', this.handleOnline)
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange)
    }
    this.listenersAttached = false
  }
}

export function createWSClient(options: WSClientOptions = {}): WSClient {
  return new WSClient(options)
}
