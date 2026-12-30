// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { WSClient, computeBackoffDelayMs } from './ws-client'

vi.mock('@/lib/env', () => ({
  env: { apiBaseUrl: 'http://gateway.test' },
}))

class FakeWebSocket {
  static instances: FakeWebSocket[] = []
  static OPEN = 1

  readonly url: string
  readonly protocols?: string | string[]
  readyState = 0
  sent: unknown[] = []
  closedWith: { code?: number; reason?: string } | null = null
  private listeners = new Map<string, Set<(ev: Event) => void>>()

  constructor(url: string, protocols?: string | string[]) {
    this.url = url
    this.protocols = protocols
    FakeWebSocket.instances.push(this)
  }

  addEventListener(type: string, cb: (ev: Event) => void): void {
    let set = this.listeners.get(type)
    if (!set) {
      set = new Set()
      this.listeners.set(type, set)
    }
    set.add(cb)
  }

  removeEventListener(type: string, cb: (ev: Event) => void): void {
    this.listeners.get(type)?.delete(cb)
  }

  send(data: unknown): void {
    this.sent.push(data)
  }

  close(code?: number, reason?: string): void {
    this.readyState = 3
    this.closedWith = { code, reason }
  }

  emitOpen(): void {
    this.readyState = FakeWebSocket.OPEN
    for (const cb of this.listeners.get('open') ?? []) cb(new Event('open'))
  }

  emitClose(): void {
    this.readyState = 3
    for (const cb of this.listeners.get('close') ?? []) cb(new Event('close'))
  }

  emitMessage(data: string): void {
    for (const cb of this.listeners.get('message') ?? []) cb(new MessageEvent('message', { data }))
  }
}

async function flushMicrotasks(): Promise<void> {
  await Promise.resolve()
  await Promise.resolve()
  await Promise.resolve()
}

function socketAt(index: number): FakeWebSocket {
  const ws = FakeWebSocket.instances[index]
  if (!ws) throw new Error(`Missing FakeWebSocket instance at index ${index}`)
  return ws
}

describe('WSClient (V2-P0-T11.4)', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    FakeWebSocket.instances = []
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('fetches a single-use ticket via POST /v1/chat/ws-ticket and never puts JWT in URL', async () => {
    const fetchFn = vi.fn(async (req: Request) => {
      expect(req.method).toBe('POST')
      expect(req.url).toBe('http://gateway.test/v1/chat/ws-ticket')
      return new Response(JSON.stringify({ ticket: 'opaque-ticket-123' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    })
    const onMessage = vi.fn()
    const client = new WSClient({
      fetchFn,
      WebSocketCtor: FakeWebSocket as unknown as typeof WebSocket,
      onMessage,
    })

    await client.connect()
    expect(FakeWebSocket.instances).toHaveLength(1)
    const ws = socketAt(0)
    expect(ws.url).toBe('ws://gateway.test/v1/chat/ws?ticket=opaque-ticket-123')
    expect(ws.url).not.toContain('token=')
    expect(ws.url).not.toContain('Bearer')

    ws.emitOpen()
    expect(client.getState()).toBe('open')
    ws.emitMessage('{"type":"pong"}')
    expect(onMessage).toHaveBeenCalledTimes(1)

    client.disconnect()
  })

  it('supports subprotocol ticket mode without query string secrets', async () => {
    const fetchFn = vi.fn(async () =>
      new Response(JSON.stringify({ ticket: 'subproto-abc' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    )
    const client = new WSClient({
      authMode: 'subprotocol',
      fetchFn,
      WebSocketCtor: FakeWebSocket as unknown as typeof WebSocket,
    })

    await client.connect()
    const ws = socketAt(0)
    expect(ws.url).toBe('ws://gateway.test/v1/chat/ws')
    expect(ws.protocols).toEqual(['soa-ws-ticket.subproto-abc'])
    client.disconnect()
  })

  it('reconnects with exponential backoff and invokes onReconnectSync with latest cursor', async () => {
    let ticketNo = 0
    const fetchFn = vi.fn(async () =>
      new Response(JSON.stringify({ ticket: `t-${++ticketNo}` }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    )
    const onReconnectSync = vi.fn()
    const client = new WSClient({
      fetchFn,
      WebSocketCtor: FakeWebSocket as unknown as typeof WebSocket,
      baseDelayMs: 500,
      maxDelayMs: 4000,
      jitterRatio: 0,
      randomFn: () => 0,
      onReconnectSync,
    })

    await client.connect()
    socketAt(0).emitOpen()
    expect(onReconnectSync).not.toHaveBeenCalled()

    client.setCursor('msg-cursor-42')
    socketAt(0).emitClose()
    expect(client.getState()).toBe('reconnecting')

    await vi.advanceTimersByTimeAsync(499)
    expect(FakeWebSocket.instances).toHaveLength(1)

    await vi.advanceTimersByTimeAsync(1)
    await flushMicrotasks()
    expect(FakeWebSocket.instances).toHaveLength(2)
    expect(socketAt(1).url).toContain('ticket=t-2')

    socketAt(1).emitOpen()
    expect(onReconnectSync).toHaveBeenCalledTimes(1)
    expect(onReconnectSync).toHaveBeenCalledWith('msg-cursor-42')

    client.disconnect()
  })

  it('suppresses reconnect and removes browser listeners on manual disconnect', async () => {
    const fetchFn = vi.fn(async () =>
      new Response(JSON.stringify({ ticket: 't-clean' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    )
    const removeWindowSpy = vi.spyOn(window, 'removeEventListener')
    const removeDocSpy = vi.spyOn(document, 'removeEventListener')
    const client = new WSClient({
      fetchFn,
      WebSocketCtor: FakeWebSocket as unknown as typeof WebSocket,
      baseDelayMs: 100,
      jitterRatio: 0,
    })

    await client.connect()
    const ws = socketAt(0)
    ws.emitOpen()
    client.disconnect()
    ws.emitClose()

    await vi.advanceTimersByTimeAsync(1000)
    expect(FakeWebSocket.instances).toHaveLength(1)
    expect(client.getState()).toBe('closed')
    expect(removeWindowSpy).toHaveBeenCalledWith('online', expect.any(Function))
    expect(removeDocSpy).toHaveBeenCalledWith('visibilitychange', expect.any(Function))
  })

  it('reports ticket fetch errors without leaking credentials and retries', async () => {
    const fetchFn = vi
      .fn<() => Promise<Response>>()
      .mockResolvedValueOnce(new Response('unauthorized', { status: 401 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ticket: 't-recovered' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
    const onError = vi.fn()
    const client = new WSClient({
      fetchFn,
      WebSocketCtor: FakeWebSocket as unknown as typeof WebSocket,
      baseDelayMs: 200,
      jitterRatio: 0,
      onError,
    })

    await client.connect()
    expect(onError).toHaveBeenCalledTimes(1)
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ message: expect.stringContaining('401') }))
    expect(client.getState()).toBe('reconnecting')

    await vi.advanceTimersByTimeAsync(200)
    await flushMicrotasks()
    expect(FakeWebSocket.instances).toHaveLength(1)
    expect(socketAt(0).url).toContain('ticket=t-recovered')
    client.disconnect()
  })

  it('computes bounded backoff delay with jitter', () => {
    expect(computeBackoffDelayMs(0, { baseDelayMs: 1000, jitterRatio: 0 })).toBe(1000)
    expect(computeBackoffDelayMs(2, { baseDelayMs: 1000, jitterRatio: 0 })).toBe(4000)
    expect(computeBackoffDelayMs(10, { baseDelayMs: 1000, maxDelayMs: 5000, jitterRatio: 0.5, randomFn: () => 1 })).toBe(5000)
  })
})
