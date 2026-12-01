#!/usr/bin/env node
'use strict';

/**
 * Ark image proxy for OpenCode.
 *
 * Why: OpenCode's generate_image tool talks the OpenAI image API
 * (POST /v1/images/generations). Volcengine Ark exposes the same shape at
 * /api/v3/images/generations, but its model IDs, size values and response
 * format differ slightly. This proxy accepts the OpenAI-shaped request,
 * normalizes it for Ark, and forwards everything else (chat, responses,
 * models, ...) untouched so an OpenCode provider can point its baseURL here.
 *
 * No third-party dependencies. Node 18+.
 */

const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const os = require('os');

const VERSION = '1.0.0';
const HOST = process.env.ARK_PROXY_HOST || '127.0.0.1';
const PORT = Number(process.env.ARK_PROXY_PORT || 8790);
const ARK_BASE = (process.env.ARK_BASE_URL || 'https://ark.cn-beijing.volces.com/api/v3').replace(/\/+$/, '');
const KEY_FILE = process.env.ARK_KEY_FILE || path.join(os.homedir(), '.config', 'opencode', 'ark.key');
const LOG_DIR = process.env.ARK_PROXY_LOG_DIR || path.join(__dirname, 'logs');
const LOG_FILE = path.join(LOG_DIR, 'ark_proxy.log');
const MAX_BODY = 128 * 1024 * 1024;
const IMAGE_TIMEOUT_MS = Number(process.env.ARK_PROXY_IMAGE_TIMEOUT_MS || 600000);
const PASSTHROUGH_TIMEOUT_MS = Number(process.env.ARK_PROXY_TIMEOUT_MS || 600000);

// OpenCode model ID -> Ark model ID.
const MODEL_ALIASES = {
  'doubao-seedream-5-5': 'doubao-seedream-5-5-261028',
  'doubao-seedream-5-5-261028': 'doubao-seedream-5-5-261028',
  'doubao-seedream-4-0': 'doubao-seedream-4-0-20260415',
  'doubao-seedream-4-0-20260415': 'doubao-seedream-4-0-20260415',
};

// Fields Ark's images/generations endpoint understands. Anything else that
// an OpenAI client sends (quality, n, background, ...) is dropped.
const ARK_IMAGE_FIELDS = [
  'image',
  'seed',
  'guidance_scale',
  'watermark',
  'sequential_image_generation',
  'sequential_image_generation_options',
  'optimize_prompt_options',
];

const startedAt = Date.now();

function log(message) {
  try {
    fs.mkdirSync(LOG_DIR, { recursive: true });
    if (fs.existsSync(LOG_FILE) && fs.statSync(LOG_FILE).size > 5 * 1024 * 1024) {
      fs.renameSync(LOG_FILE, LOG_FILE + '.1');
    }
    fs.appendFileSync(LOG_FILE, `[${new Date().toISOString()}] ${message}\n`, 'utf8');
  } catch {
    /* logging must never break a request */
  }
}

function readKey() {
  const env = (process.env.ARK_API_KEY || '').trim();
  if (env) return env;
  try {
    return fs.readFileSync(KEY_FILE, 'utf8').trim();
  } catch {
    return '';
  }
}

function sendJson(res, status, payload) {
  const text = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(text),
    'X-Ark-Image-Proxy': VERSION,
  });
  res.end(text);
}

function sendError(res, status, message, type = 'proxy_error') {
  sendJson(res, status, { error: { message, type } });
}

function qualityToSize(quality, model) {
  const q = String(quality || '').toLowerCase();
  const isSeedream55 = String(model || '').includes('seedream-5-5');
  if (q === 'low') return '1K';
  if (q === 'high') return isSeedream55 ? '2K' : '4K';
  return isSeedream55 ? '1.5K' : '2K';
}

function normalizeSize(size, quality, model) {
  let s = typeof size === 'string' ? size.trim() : '';
  if (!s || /^auto$/i.test(s)) s = qualityToSize(quality, model);
  if (/^\d+$/.test(s)) s = `${s}x${s}`;
  if (/^\d(?:\.\d)?k$/i.test(s)) {
    const preset = s.toUpperCase();
    // Seedream 5.5 supports 1K / 1.5K / 2K; Seedream 4.0 supports 1K / 2K / 4K.
    if (String(model || '').includes('seedream-5-5')) {
      return ['1K', '1.5K', '2K'].includes(preset) ? preset : '2K';
    }
    return ['1K', '2K', '4K'].includes(preset) ? preset : '2K';
  }
  if (/^\d{2,5}x\d{2,5}$/i.test(s)) return s.toLowerCase();
  return qualityToSize(quality, model);
}

function stripV1Prefix(url) {
  if (url.startsWith('/v1/')) return url.slice(3);
  if (url === '/v1') return '/';
  return url;
}

function upstreamUrl(requestUrl) {
  return new URL(ARK_BASE + stripV1Prefix(requestUrl));
}

function requestArk(pathname, method, headers, bodyBuf, timeoutMs) {
  return new Promise((resolve, reject) => {
    const url = new URL(ARK_BASE + pathname);
    const options = {
      method,
      hostname: url.hostname,
      port: url.port || 443,
      path: url.pathname + url.search,
      headers,
    };
    const req = https.request(options, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        resolve({
          status: res.statusCode || 500,
          headers: res.headers,
          body: Buffer.concat(chunks),
        });
      });
    });
    req.setTimeout(timeoutMs, () => req.destroy(new Error(`upstream timeout after ${timeoutMs}ms`)));
    req.on('error', reject);
    if (bodyBuf) req.write(bodyBuf);
    req.end();
  });
}

function download(url) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const mod = parsed.protocol === 'http:' ? http : https;
    const req = mod.get(parsed, (res) => {
      if (res.statusCode !== 200) {
        res.resume();
        reject(new Error(`download failed: HTTP ${res.statusCode}`));
        return;
      }
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve(Buffer.concat(chunks)));
    });
    req.setTimeout(120000, () => req.destroy(new Error('download timeout')));
    req.on('error', reject);
  });
}

async function handleImageGeneration(req, res, bodyBuf, contentType) {
  const type = String(contentType || '');
  const isMultipart = /^multipart\/form-data/i.test(type);
  let body;
  if (isMultipart) {
    body = multipartToJson(bodyBuf, type);
    if (!body) return sendError(res, 400, 'Unreadable multipart request body.', 'invalid_request_error');
  } else {
    try {
      body = JSON.parse(bodyBuf.toString('utf8'));
    } catch {
      return sendError(res, 400, 'Invalid JSON request body.', 'invalid_request_error');
    }
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return sendError(res, 400, 'Request body must be a JSON object.', 'invalid_request_error');
  }
  if (typeof body.prompt !== 'string' || !body.prompt.trim()) {
    return sendError(res, 400, 'Missing required field: prompt.', 'invalid_request_error');
  }

  const requestedModel = String(body.model || 'doubao-seedream-5-5');
  const arkModel = MODEL_ALIASES[requestedModel] || requestedModel;
  const wantsB64 = String(body.response_format || '').toLowerCase() === 'b64_json';

  const payload = {
    model: arkModel,
    prompt: body.prompt,
    size: normalizeSize(body.size, body.quality, arkModel),
    response_format: 'url',
    watermark: body.watermark === true,
  };
  for (const field of ARK_IMAGE_FIELDS) {
    if (body[field] !== undefined) payload[field] = body[field];
  }
  const refs = collectReferenceImages(body);
  if (!payload.image && refs.length > 0) {
    payload.image = refs.length === 1 ? refs[0] : refs;
  }
  // Ark expects a JSON string for sequential generation mode, not an object.
  if (payload.sequential_image_generation && typeof payload.sequential_image_generation === 'object') {
    payload.sequential_image_generation = payload.sequential_image_generation.mode || 'disabled';
  }

  const key = readKey();
  if (!key) {
    return sendError(res, 500, `Ark API key not found. Put it in ${KEY_FILE} or set ARK_API_KEY.`);
  }

  const dropped = Object.keys(body).filter(
    (k) => !['model', 'prompt', 'size', 'quality', 'response_format', 'watermark'].includes(k) &&
      !ARK_IMAGE_FIELDS.includes(k)
  );
  log(
    `image request from=${req.socket.remoteAddress} model=${requestedModel}->${arkModel} ` +
    `size=${payload.size} response_format=${wantsB64 ? 'b64_json' : 'url'} ` +
    `image=${body.image ? 'yes' : 'no'} refs=${refs.length} prompt_len=${body.prompt.length}` +
    (dropped.length ? ` dropped=${dropped.join(',')}` : '')
  );

  let upstream;
  try {
    upstream = await requestArk(
      '/images/generations',
      'POST',
      {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json; charset=utf-8',
        Accept: 'application/json',
      },
      Buffer.from(JSON.stringify(payload), 'utf8'),
      IMAGE_TIMEOUT_MS
    );
  } catch (err) {
    log(`image upstream error: ${err.message}`);
    return sendError(res, 502, `Ark request failed: ${err.message}`, 'upstream_error');
  }

  let parsed;
  try {
    parsed = JSON.parse(upstream.body.toString('utf8'));
  } catch {
    parsed = null;
  }

  if (upstream.status < 200 || upstream.status >= 300) {
    const detail = parsed && parsed.error ? parsed.error : upstream.body.toString('utf8').slice(0, 2000);
    log(`image upstream HTTP ${upstream.status}: ${JSON.stringify(detail).slice(0, 500)}`);
    return sendJson(res, upstream.status, parsed || { error: { message: String(detail), type: 'upstream_error' } });
  }

  if (!parsed || !Array.isArray(parsed.data) || parsed.data.length === 0) {
    log('image upstream returned no data');
    return sendError(res, 502, 'Ark returned no image data.', 'upstream_error');
  }

  if (wantsB64) {
    try {
      for (const item of parsed.data) {
        if (item && item.url && !item.b64_json) {
          const bytes = await download(item.url);
          item.b64_json = bytes.toString('base64');
          delete item.url;
        }
      }
      parsed.response_format = 'b64_json';
    } catch (err) {
      log(`image download for b64_json failed: ${err.message}`);
      return sendError(res, 502, `Image download failed: ${err.message}`, 'upstream_error');
    }
  }

  log(`image ok model=${arkModel} size=${payload.size} images=${parsed.data.length}`);
  sendJson(res, 200, parsed);
}

// Parse multipart/form-data without third-party deps. OpenCode's image
// provider sends edits as multipart with image files under `image` / `image[]`.
function parseMultipart(buf, boundary) {
  const parts = [];
  const delim = Buffer.from(`--${boundary}`);
  let pos = buf.indexOf(delim);
  while (pos !== -1) {
    pos += delim.length;
    if (buf[pos] === 45 && buf[pos + 1] === 45) break; // closing "--"
    if (buf[pos] === 13 && buf[pos + 1] === 10) pos += 2;
    const next = buf.indexOf(delim, pos);
    if (next === -1) break;
    let end = next;
    if (buf[end - 2] === 13 && buf[end - 1] === 10) end -= 2;
    const part = buf.subarray(pos, end);
    const headerEnd = part.indexOf('\r\n\r\n');
    if (headerEnd !== -1) {
      const headerText = part.subarray(0, headerEnd).toString('utf8');
      const nameMatch = /name="([^"]*)"/i.exec(headerText);
      const filenameMatch = /filename="([^"]*)"/i.exec(headerText);
      const typeMatch = /content-type:\s*([^\r\n]+)/i.exec(headerText);
      parts.push({
        name: nameMatch ? nameMatch[1] : '',
        filename: filenameMatch ? filenameMatch[1] : undefined,
        contentType: typeMatch ? typeMatch[1].trim() : undefined,
        data: part.subarray(headerEnd + 4),
      });
    }
    pos = next;
  }
  return parts;
}

function multipartToJson(buf, contentType) {
  const m = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentType || '');
  if (!m) return null;
  const boundary = (m[1] || m[2] || '').trim();
  if (!boundary) return null;
  const body = {};
  const images = [];
  for (const part of parseMultipart(buf, boundary)) {
    if (part.name === 'mask') continue;
    const isFile = part.filename !== undefined || (part.contentType !== undefined && part.data.length > 0);
    if (isFile) {
      if (part.data.length > 0) {
        const mime = part.contentType || 'image/png';
        images.push(`data:${mime};base64,${part.data.toString('base64')}`);
      }
      continue;
    }
    const value = part.data.toString('utf8');
    if (/^image(\[\])?$/i.test(part.name)) {
      if (value.trim()) images.push(value.trim());
      continue;
    }
    body[part.name] = value;
  }
  if (images.length > 0) body.images = images;
  if (body.n !== undefined) body.n = Number(body.n);
  if (body.watermark !== undefined) body.watermark = body.watermark === 'true';
  return body;
}

// OpenCode's openai-compatible image provider can send reference images in two
// shapes: JSON `input_references` (imageInput: "references") or OpenAI-style
// `images` / `image[]`. Ark takes them as `image` (a URL, raw base64, or an
// array of both). Convert data URLs to raw base64 and drop the rest.
function arkImageValue(value, contentType) {
  const s = typeof value === 'string' ? value.trim() : '';
  if (!s) return null;
  if (/^https?:\/\//i.test(s)) return s;
  if (/^data:/i.test(s)) return s;
  // Ark validates `image` as a URL, so raw base64 must be wrapped as a data URL.
  if (/^[A-Za-z0-9+/=\s]+$/.test(s)) {
    return `data:${contentType || 'image/png'};base64,${s.replace(/\s+/g, '')}`;
  }
  return s;
}

function collectReferenceImages(body) {
  const out = [];
  const push = (v) => {
    const img = arkImageValue(v);
    if (img) out.push(img);
  };
  if (Array.isArray(body.input_references)) {
    for (const ref of body.input_references) {
      if (ref && typeof ref === 'object') {
        push(ref.image_url && typeof ref.image_url === 'object' ? ref.image_url.url : ref.image_url ?? ref.url ?? ref.value);
      } else {
        push(ref);
      }
    }
  }
  for (const key of ['images', 'image[]']) {
    if (Array.isArray(body[key])) body[key].forEach(push);
  }
  if (typeof body.mask === 'string') {
    // Ark has no mask parameter; ignore it rather than failing upstream.
  }
  return out;
}

function handlePassthrough(req, res) {
  const key = readKey();
  const target = upstreamUrl(req.url);
  const headers = { ...req.headers };
  delete headers.host;
  delete headers.connection;
  delete headers['content-length'];
  if (!headers.authorization && key) headers.authorization = `Bearer ${key}`;

  const upstream = https.request(
    {
      method: req.method,
      hostname: target.hostname,
      port: target.port || 443,
      path: target.pathname + target.search,
      headers,
    },
    (upRes) => {
      res.writeHead(upRes.statusCode || 502, upRes.headers);
      upRes.pipe(res);
    }
  );
  upstream.setTimeout(PASSTHROUGH_TIMEOUT_MS, () => upstream.destroy(new Error('upstream timeout')));
  upstream.on('error', (err) => {
    log(`passthrough error ${req.method} ${req.url}: ${err.message}`);
    if (!res.headersSent) sendError(res, 502, `Ark request failed: ${err.message}`, 'upstream_error');
    else res.destroy();
  });
  req.pipe(upstream);
}

const server = http.createServer((req, res) => {
  const pathname = (req.url || '').split('?')[0];

  if (req.method === 'GET' && (pathname === '/health' || pathname === '/v1/health')) {
    return sendJson(res, 200, {
      ok: true,
      version: VERSION,
      pid: process.pid,
      port: PORT,
      baseURL: ARK_BASE,
      keyLoaded: Boolean(readKey()),
      upstream: 'volcengine-ark',
      uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
    });
  }

  if (
    req.method === 'POST' &&
    (pathname === '/v1/images/generations' || pathname === '/images/generations' ||
      pathname === '/v1/images/edits' || pathname === '/images/edits')
  ) {
    const chunks = [];
    let total = 0;
    let tooBig = false;
    req.on('data', (chunk) => {
      if (tooBig) return;
      total += chunk.length;
      if (total > MAX_BODY) {
        tooBig = true;
        sendError(res, 413, 'Request body too large.', 'invalid_request_error');
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (tooBig) return;
      handleImageGeneration(req, res, Buffer.concat(chunks), req.headers['content-type']).catch((err) => {
        log(`image handler error: ${err.stack || err.message}`);
        if (!res.headersSent) sendError(res, 500, `Proxy error: ${err.message}`);
      });
    });
    return;
  }

  handlePassthrough(req, res);
});

server.headersTimeout = 650000;
server.requestTimeout = 0;
server.keepAliveTimeout = 65000;

server.on('clientError', (err, socket) => {
  if (socket.writable) socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
});

server.listen(PORT, HOST, () => {
  const line = `ark image proxy ${VERSION} listening on http://${HOST}:${PORT} -> ${ARK_BASE}`;
  console.log(line);
  log(line);
});

process.on('uncaughtException', (err) => log(`uncaughtException: ${err.stack || err.message}`));
process.on('unhandledRejection', (err) => log(`unhandledRejection: ${err && err.stack ? err.stack : err}`));
