// Forwards to api.anthropic.com and writes each call's token usage to a file,
// so cost and latency are measured without changing Arbor's code.
import http from 'node:http'
import { appendFileSync, writeFileSync } from 'node:fs'
const out = process.env.USAGE_FILE
writeFileSync(out, '')
http.createServer((req, res) => {
  const chunks = []
  req.on('data', c => chunks.push(c)).on('end', async () => {
    const body = Buffer.concat(chunks)
    const started = Date.now()
    const headers = { ...req.headers, host: 'api.anthropic.com' }
    for (const h of ['content-length', 'connection', 'accept-encoding', 'transfer-encoding']) delete headers[h]
    try {
      const r = await fetch('https://api.anthropic.com' + req.url, { method: req.method, headers, body: req.method === 'POST' ? body : undefined })
      const text = await r.text()
      try {
        const j = JSON.parse(text), q = JSON.parse(body.toString())
        appendFileSync(out, JSON.stringify({ t: started, ms: Date.now() - started, status: r.status, model: q.model, max_tokens: q.max_tokens, stop_reason: j.stop_reason, usage: j.usage, error: j.error?.message }) + '\n')
      } catch {}
      res.writeHead(r.status, { 'content-type': r.headers.get('content-type') ?? 'application/json' }).end(text)
    } catch (e) {
      appendFileSync(out, JSON.stringify({ t: started, status: 0, error: String(e) }) + '\n')
      res.writeHead(502).end('{}')
    }
  })
}).listen(Number(process.env.PROXY_PORT ?? 8787), '127.0.0.1')
