// =============================================================================
// Pulse Analytics — Cloudflare Worker: Edge Ingestion Endpoint
// =============================================================================
// Intercepts POST /collect, anonymizes IP via SHA-256 (GDPR), validates payload,
// and forwards to the Go backend asynchronously using waitUntil().
// =============================================================================

export interface Env {
  BACKEND_URL: string;
  HASH_SALT: string;
}

interface PageviewPayload {
  url: string;
  path: string;
  referrer: string;
  browser: string;
  os: string;
  device_type: string;
  load_time_ms: number;
  session_id?: string;
}

const VALID_DEVICE_TYPES = new Set(["Desktop", "Mobile", "Tablet"]);

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Max-Age": "86400",
};

/**
 * Anonymize an IP address by hashing it with a rotating salt.
 * The raw IP is NEVER stored or forwarded — only the hash.
 */
async function anonymizeIP(ip: string, salt: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(`${salt}:${ip}`);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hashArray = new Uint8Array(hashBuffer);
  // Take first 16 bytes for a shorter, still collision-resistant ID
  return Array.from(hashArray.slice(0, 16))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Validate the incoming payload, returning a cleaned object or null on failure.
 */
function validatePayload(body: unknown): PageviewPayload | null {
  if (!body || typeof body !== "object") return null;
  const p = body as Record<string, unknown>;

  const url = typeof p.url === "string" ? p.url.trim() : "";
  const path = typeof p.path === "string" ? p.path.trim() : "";

  // url and path are mandatory
  if (!url || !path) return null;

  // Clamp load_time_ms to a sane range [0, 60000]
  let loadTime = typeof p.load_time_ms === "number" ? p.load_time_ms : 0;
  loadTime = Math.max(0, Math.min(60000, Math.round(loadTime)));

  let deviceType = typeof p.device_type === "string" ? p.device_type : "Desktop";
  if (!VALID_DEVICE_TYPES.has(deviceType)) deviceType = "Desktop";

  return {
    url,
    path,
    referrer: typeof p.referrer === "string" ? p.referrer.trim().slice(0, 2048) : "",
    browser: typeof p.browser === "string" ? p.browser.trim().slice(0, 256) : "",
    os: typeof p.os === "string" ? p.os.trim().slice(0, 128) : "",
    device_type: deviceType,
    load_time_ms: loadTime,
    session_id: typeof p.session_id === "string" ? p.session_id : undefined,
  };
}

/**
 * Resolve country from Cloudflare's cf object.
 */
function getCountry(request: Request): string {
  // @ts-expect-error — cf is populated at runtime by Cloudflare
  return (request.cf?.country as string) || "";
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    // --- CORS preflight --------------------------------------------------------
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);

    // --- Serve tracker.js snippet ----------------------------------------------
    if (url.pathname === "/tracker.js" && request.method === "GET") {
      return serveTracker(url.origin);
    }

    // --- Collect endpoint -------------------------------------------------------
    if (url.pathname === "/collect" && request.method === "POST") {
      return handleCollect(request, env, ctx);
    }

    // --- Health check -----------------------------------------------------------
    if (url.pathname === "/health") {
      return new Response(JSON.stringify({ status: "ok" }), {
        headers: { "Content-Type": "application/json", ...CORS_HEADERS },
      });
    }

    return new Response("Not Found", { status: 404 });
  },
};

async function handleCollect(
  request: Request,
  env: Env,
  ctx: ExecutionContext
): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON body", 400);
  }

  const payload = validatePayload(body);
  if (!payload) {
    return jsonError("Invalid or missing required fields (url, path)", 422);
  }

  // Anonymize the client IP
  const clientIP =
    request.headers.get("CF-Connecting-IP") ||
    request.headers.get("X-Forwarded-For")?.split(",")[0]?.trim() ||
    "0.0.0.0";

  const sessionId = payload.session_id || (await anonymizeIP(clientIP, env.HASH_SALT));
  const country = getCountry(request);

  const forwardPayload = {
    session_id: sessionId,
    url: payload.url,
    path: payload.path,
    referrer: payload.referrer,
    browser: payload.browser,
    os: payload.os,
    device_type: payload.device_type,
    load_time_ms: payload.load_time_ms,
    country,
  };

  // Fire-and-forget: forward to the Go backend without blocking the response
  ctx.waitUntil(forwardToBackend(env.BACKEND_URL, forwardPayload));

  return new Response(JSON.stringify({ ok: true }), {
    status: 202,
    headers: { "Content-Type": "application/json", ...CORS_HEADERS },
  });
}

async function forwardToBackend(backendUrl: string, payload: object): Promise<void> {
  try {
    const response = await fetch(`${backendUrl}/ingest`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      console.error(`Backend responded ${response.status}: ${await response.text()}`);
    }
  } catch (err) {
    console.error("Failed to forward to backend:", err);
  }
}

function jsonError(message: string, status: number): Response {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { "Content-Type": "application/json", ...CORS_HEADERS },
  });
}

/**
 * Serve the ultra-lightweight client-side tracker snippet.
 * Inlined as a string to keep the Worker self-contained.
 */
function serveTracker(origin: string): Response {
  const script = `(function(){
"use strict";
var e="${origin}/collect";
function d(){
var n=navigator,u=n.userAgent,w=window,p=w.performance;
var b="Unknown",o="Unknown",t="Desktop";
if(/Firefox/i.test(u))b="Firefox";
else if(/Edg/i.test(u))b="Edge";
else if(/Chrome/i.test(u))b="Chrome";
else if(/Safari/i.test(u))b="Safari";
if(/Windows/i.test(u))o="Windows";
else if(/Mac/i.test(u))o="macOS";
else if(/Linux/i.test(u))o="Linux";
else if(/Android/i.test(u))o="Android";
else if(/iOS|iPhone|iPad/i.test(u))o="iOS";
if(/Mobi/i.test(u))t="Mobile";
else if(/Tablet|iPad/i.test(u))t="Tablet";
var lt=0;
if(p&&p.timing){
var ti=p.timing;
lt=ti.loadEventEnd-ti.navigationStart;
if(lt<0)lt=0;
}else if(p&&p.getEntriesByType){
var nav=p.getEntriesByType("navigation");
if(nav.length)lt=Math.round(nav[0].loadEventEnd);
}
var payload={
url:w.location.href,
path:w.location.pathname,
referrer:document.referrer||"",
browser:b,os:o,device_type:t,
load_time_ms:Math.round(lt)
};
try{
if(n.sendBeacon){
n.sendBeacon(e,JSON.stringify(payload));
}else{
var x=new XMLHttpRequest();
x.open("POST",e,true);
x.setRequestHeader("Content-Type","application/json");
x.send(JSON.stringify(payload));
}
}catch(err){}
}
if(document.readyState==="complete"){d();}
else{window.addEventListener("load",d);}
})();`;

  return new Response(script, {
    headers: {
      "Content-Type": "application/javascript; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
      ...CORS_HEADERS,
    },
  });
}
