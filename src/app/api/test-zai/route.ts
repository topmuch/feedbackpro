// Diagnostic endpoint — tests z-ai SDK fetch and returns detailed error info
import { NextRequest, NextResponse } from 'next/server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET() {
  const result: Record<string, unknown> = { timestamp: new Date().toISOString() }

  // Check config file
  const fs = await import('fs')
  const path = await import('path')
  const os = await import('os')

  const configPaths = [
    path.join(process.cwd(), '.z-ai-config'),
    path.join(os.default.homedir(), '.z-ai-config'),
    '/etc/.z-ai-config',
  ]

  result.configPaths = {}
  let config: Record<string, unknown> | null = null

  for (const p of configPaths) {
    try {
      const str = fs.readFileSync(p, 'utf8')
      const parsed = JSON.parse(str)
      result.configPaths[p] = {
        exists: true,
        hasBaseUrl: !!parsed.baseUrl,
        hasApiKey: !!parsed.apiKey,
        hasToken: !!parsed.token,
        baseUrl: parsed.baseUrl,
        apiKeyLen: parsed.apiKey?.length,
        tokenLen: parsed.token?.length,
      }
      if (parsed.baseUrl && parsed.apiKey && !config) config = parsed
    } catch (e) {
      result.configPaths[p] = { exists: false, error: (e as Error).message }
    }
  }

  // Check env var
  result.envZaiConfig = process.env.Z_AI_CONFIG ? {
    present: true,
    length: process.env.Z_AI_CONFIG.length,
    first60: process.env.Z_AI_CONFIG.slice(0, 60),
  } : { present: false }

  // DNS test
  try {
    const dns = await import('dns').then(m => m.promises || m.default?.promises)
    const addresses = await dns.resolve('internal-api.z.ai')
    result.dns = { success: true, addresses }
  } catch (e) {
    result.dns = { success: false, error: (e as Error).message }
  }

  // Fetch test
  if (config) {
    try {
      const url = `${config.baseUrl}/chat/completions`
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${config.apiKey}`,
        'X-Z-AI-From': 'Z',
      }
      if (config.chatId) headers['X-Chat-Id'] = config.chatId as string
      if (config.userId) headers['X-User-Id'] = config.userId as string
      if (config.token) headers['X-Token'] = config.token as string

      const controller = new AbortController()
      const timeout = setTimeout(() => controller.abort(), 10000)

      const resp = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          messages: [{ role: 'user', content: 'ping' }],
          thinking: { type: 'disabled' },
        }),
        signal: controller.signal,
      })
      clearTimeout(timeout)

      result.fetch = {
        success: true,
        status: resp.status,
        statusText: resp.statusText,
      }
      if (!resp.ok) {
        const text = await resp.text()
        result.fetch.errorBody = text.slice(0, 300)
      }
    } catch (e) {
      const err = e as Error
      result.fetch = {
        success: false,
        error: err.message,
        name: err.name,
        cause: err.cause ? {
          code: (err.cause as { code?: string }).code,
          message: (err.cause as { message?: string }).message,
        } : null,
      }
    }
  } else {
    result.fetch = { success: false, error: 'No config found' }
  }

  return NextResponse.json(result, { status: 200 })
}
