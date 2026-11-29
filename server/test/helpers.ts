import os from 'node:os'
import path from 'node:path'
import { createApp } from '../src/app.js'
import type { Deps } from '../src/context.js'
import { openDb } from '../src/db/index.js'
import { seed } from '../src/db/seed.js'
import { loadEnv } from '../src/env.js'

export function setup(envOverrides: Record<string, string> = {}) {
  const env = loadEnv({ MOCK_PROVIDERS: '1', PUBLIC_BASE_URL: 'http://localhost:5173', PORT: '8787', DATA_DIR: path.join(os.tmpdir(), 'composting-test'), ...envOverrides })
  const db = openDb(':memory:')
  let now = Date.parse('2026-11-29T04:00:00Z') // 北京时间 2026-11-29 12:00
  const deps: Deps = {
    db,
    env,
    now: () => now,
    // 服务端对模拟 Semi / 稻米的调用直接转回应用本身
    fetch: (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input))
      return app.request(url.pathname + url.search, init)
    }) as typeof fetch,
  }
  seed(deps)
  const { app, mock } = createApp(deps)

  class Client {
    cookies = new Map<string, string>()
    async req(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
      const res = await app.request(path, {
        method,
        headers: {
          ...(this.cookies.size ? { Cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ') } : {}),
          ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
          ...headers,
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      })
      for (const c of res.headers.getSetCookie()) {
        const [pair] = c.split(';')
        const i = pair.indexOf('=')
        const value = pair.slice(i + 1)
        if (value) this.cookies.set(pair.slice(0, i), value)
        else this.cookies.delete(pair.slice(0, i))
      }
      return res
    }
    get = (path: string) => this.req('GET', path)
    post = (path: string, body: unknown = {}) => this.req('POST', path, body)
    put = (path: string, body: unknown) => this.req('PUT', path, body)
    patch = (path: string, body: unknown) => this.req('PATCH', path, body)
    del = (path: string) => this.req('DELETE', path)
    async json<T = any>(method: string, path: string, body?: unknown): Promise<T> {
      const res = await this.req(method, path, body)
      return (await res.json()) as T
    }
    /** 把跳转地址里的站点部分去掉，只留路径 */
    local(res: Response) {
      const u = new URL(res.headers.get('Location')!, 'http://localhost:5173')
      return u.pathname + u.search
    }
    /** 走完整的 Semi 授权码流程登录。as 为示例用户 id，留空则用新账号 */
    async login(as = '', next = '/') {
      const start = await this.get(`/auth/semi/start?next=${encodeURIComponent(next)}`)
      const authorize = new URL(start.headers.get('Location')!)
      const decide = await this.get(`/mock/semi/oauth/decide${authorize.search}&as=${as}&handle=${encodeURIComponent('新邻居')}`)
      return this.get(this.local(decide))
    }
  }

  return {
    app,
    db,
    deps,
    env,
    mock: mock!,
    client: () => new Client(),
    async as(userId: string) {
      const c = new Client()
      await c.login(userId)
      return c
    },
    advance(ms: number) {
      now += ms
    },
    setNow(iso: string) {
      now = Date.parse(iso)
    },
  }
}
