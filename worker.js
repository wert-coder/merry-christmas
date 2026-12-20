import page from "./index.html";
import about from "./about.html";
import ogImage from "./og.jpg";

const OG_BYTES = new Uint8Array(ogImage);

const ID_ALPHABET = "23456789abcdefghjkmnpqrstuvwxyz";
const ID_LENGTH = 10;
const CARD_TTL = 60 * 60 * 24 * 365; // one year
const MAX = { to: 40, from: 40, msg: 240, hi: 60, bye: 60 };

const BASE_HEADERS = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "permissions-policy": "camera=(), microphone=(), geolocation=()",
  "content-security-policy":
    "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
};

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "content-type",
  "access-control-max-age": "86400",
};

const ENTITIES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

function esc(value) {
  return String(value).replace(/[&<>"']/g, (char) => ENTITIES[char]);
}

function normalize(value, max) {
  if (typeof value !== "string") return "";
  return value
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, max);
}

function oneLine(value) {
  return String(value).replace(/\s+/g, " ").trim();
}

const encoder = new TextEncoder();

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

function timingSafeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function randomToken() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function cardHeaders() {
  return {
    "content-type": "text/html; charset=utf-8",
    "cache-control": "no-store",
    "x-robots-tag": "noindex, nofollow",
    "referrer-policy": "no-referrer",
  };
}

function withBase(extra) {
  return { ...BASE_HEADERS, ...extra };
}

function json(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...CORS,
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      ...extra,
    },
  });
}

function methodNotAllowed(allow) {
  return new Response("Method not allowed", {
    status: 405,
    headers: withBase({ allow, "content-type": "text/plain; charset=utf-8" }),
  });
}

async function recordHit(request, env) {
  const contentType = request.headers.get("content-type") || "";
  if (!contentType.includes("application/json")) {
    return new Response(null, { status: 415, headers: withBase({}) });
  }
  let raw;
  try {
    raw = await request.text();
  } catch {
    return new Response(null, { status: 400, headers: withBase({}) });
  }
  if (raw.length > 256) {
    return new Response(null, { status: 413, headers: withBase({}) });
  }
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return new Response(null, { status: 400, headers: withBase({}) });
  }
  const kind = body && body.kind;
  if (kind !== "home" && kind !== "about" && kind !== "card") {
    return new Response(null, { status: 400, headers: withBase({}) });
  }
  if (env.ANALYTICS) {
    try {
      env.ANALYTICS.writeDataPoint({ blobs: [kind], doubles: [1] });
    } catch {
      // Counting is best-effort and must never block the page.
    }
  }
  return new Response(null, {
    status: 204,
    headers: withBase({ "cache-control": "no-store" }),
  });
}

async function readCard(env, id) {
  if (!env.CARDS) return null;
  const raw = await env.CARDS.get(String(id).toLowerCase());
  if (!raw) return null;
  try {
    const card = JSON.parse(raw);
    return {
      to: normalize(card.to, MAX.to),
      from: normalize(card.from, MAX.from),
      msg: normalize(card.msg, MAX.msg),
      hi: typeof card.hi === "string" ? oneLine(normalize(card.hi, MAX.hi)) : null,
      bye: typeof card.bye === "string" ? oneLine(normalize(card.bye, MAX.bye)) : null,
    };
  } catch {
    return null;
  }
}

function generateId() {
  const bytes = new Uint8Array(ID_LENGTH);
  crypto.getRandomValues(bytes);
  let id = "";
  for (let i = 0; i < bytes.length; i += 1) {
    id += ID_ALPHABET[bytes[i] % ID_ALPHABET.length];
  }
  return id;
}

function cardDataScript(card) {
  const payload = { to: card.to || "", from: card.from || "", msg: card.msg || "" };
  if (typeof card.hi === "string") payload.hi = card.hi;
  if (typeof card.bye === "string") payload.bye = card.bye;
  const json = JSON.stringify(payload)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
  return `<script id="cardData" type="application/json">${json}</script>`;
}

function metaName(value) {
  return String(value == null ? "" : value)
    .replace(/[\u0000-\u001f\u007f-\u009f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 40);
}

function metaFor(card) {
  const personalized = Boolean(card);
  if (!personalized) {
    return {
      title: "A Christmas card made of letters 🎄",
      description:
        "A tree grows in the snow, one letter at a time. Add a few words and send it to someone.",
      personalized,
    };
  }

  const to = metaName(card.to);
  const from = metaName(card.from);
  const title = from
    ? `${from} sent you a Christmas card 🎄`
    : "Someone sent you a Christmas card 🎄";
  let description = "A tree made of letters, and a few words just for you. Takes about 30 seconds.";
  if (!to && !from) {
    description = "A small Christmas card is waiting for you.";
  } else if (to) {
    description = `For ${to}. A tree made of letters, and a few words just for you. Takes about 30 seconds.`;
  }

  return { title, description, personalized };
}

function slug(value) {
  return oneLine(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24);
}

function greetingHtml(to, hi) {
  const template = hi == null ? "Dear {name}," : hi;
  if (!String(template).trim()) return { html: "", empty: true };
  if (!to && template === "Dear {name},") {
    return { html: 'Merry Christmas, <em>dear you</em>,', empty: false };
  }
  const name = to || "you";
  const parts = String(template).split("{name}");
  let out = "";
  for (let i = 0; i < parts.length; i += 1) {
    if (i > 0) out += `<em>${esc(name)}</em>`;
    out += esc(parts[i]);
  }
  return { html: out, empty: false };
}

function signText(from, bye) {
  const template = bye == null ? "— {from}" : bye;
  if (!String(template).trim()) return "";
  if (!from && String(template).includes("{from}")) return "";
  return String(template)
    .replace(/\{from\}/g, from || "")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

function renderCardContent(html, card) {
  const greeting = greetingHtml(card.to, card.hi);
  const sign = signText(card.from, card.bye);
  const wish = card.msg || "Merry Christmas — may your day be warm, bright, and full of the people you love.";
  html = html.replace("<body>", '<body class="is-card">');
  html = html.replace(
    /<h1 id="pageTitle">[\s\S]*?<\/h1>/,
    `<h1 id="pageTitle"${greeting.empty ? " hidden" : ""}>${greeting.html}</h1>`,
  );
  html = html.replace('<div class="wish" id="wish" hidden>', '<div class="wish" id="wish">');
  html = html.replace(
    '<blockquote id="wishMsg"></blockquote>',
    `<blockquote id="wishMsg">${esc(wish)}</blockquote>`,
  );
  html = html.replace(
    /<span id="wishTo">you<\/span>/,
    `<span id="wishTo">${esc(card.to || "you")}</span>`,
  );
  if (sign) {
    html = html.replace(
      /<p class="wish-from" id="wishFromLine"><span id="wishFrom"><\/span><\/p>/,
      `<p class="wish-from" id="wishFromLine"><span id="wishFrom">${esc(sign)}</span></p>`,
    );
  } else {
    html = html.replace(
      /<p class="wish-from" id="wishFromLine">/,
      '<p class="wish-from" id="wishFromLine" hidden>',
    );
  }
  html = html.replace(
    /<p class="eyebrow" id="eyebrow">Christmas 2026<\/p>/,
    '<p class="eyebrow" id="eyebrow">A Christmas card for you</p>',
  );
  html = html.replace(
    /<p class="hint" id="hint">[^<]*<\/p>/,
    '<p class="hint" id="hint">Tap the tree any time to watch it again.</p>',
  );
  html = html.replace(
    /<span id="barName">tree\.ascii<\/span>/,
    `<span id="barName">for-${esc(slug(card.to || "you") || "you")}.ascii</span>`,
  );
  html = html.replace(
    /<a class="btn primary" id="makeOwn" href="#create">Make a card<\/a>/,
    '<a class="btn primary" id="makeOwn" href="#create">Send one back</a>',
  );
  html = html.replace(
    /<a class="brand" id="brand" href="\.\/">/,
    '<a class="brand" id="brand" href="/">',
  );
  return html;
}

function renderPage(url, card, isCardPath) {
  const { title, description, personalized } = metaFor(card);
  const root = `${url.origin}/`;
  const image = `${url.origin}/og.jpg`;
  const pageUrl = isCardPath ? url.href : root;

  let html = page;
  html = html.replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(title)}</title>`);
  html = html.replace(
    /<meta name="description" content="[^"]*">/,
    `<meta name="description" content="${esc(description)}">`,
  );
  html = html.replace(
    /<meta property="og:title" content="[^"]*">/,
    `<meta property="og:title" content="${esc(title)}">`,
  );
  html = html.replace(
    /<meta property="og:description" content="[^"]*">/,
    `<meta property="og:description" content="${esc(description)}">`,
  );
  html = html.replace(
    /<meta property="og:url" content="[^"]*">/,
    `<meta property="og:url" content="${esc(pageUrl)}">`,
  );
  html = html.replace(
    /<link rel="canonical" href="[^"]*">/,
    `<link rel="canonical" href="${esc(root)}">`,
  );
  html = html.replace(
    /<meta property="og:image" content="[^"]*">/,
    `<meta property="og:image" content="${esc(image)}">`,
  );
  html = html.replace(
    /<meta name="twitter:title" content="[^"]*">/,
    `<meta name="twitter:title" content="${esc(title)}">`,
  );
  html = html.replace(
    /<meta name="twitter:description" content="[^"]*">/,
    `<meta name="twitter:description" content="${esc(description)}">`,
  );

  if (personalized) {
    html = html.replace("</head>", '<meta name="robots" content="noindex">\n</head>');
  }
  if (isCardPath && card) {
    html = renderCardContent(html, card);
    html = html.replace('<body class="is-card">', `<body class="is-card">\n${cardDataScript(card)}`);
  }

  return { html, personalized };
}

function renderAbout(url) {
  const root = `${url.origin}/`;
  const canonical = `${url.origin}/about`;
  let html = about;
  html = html.replace(
    /<meta property="og:url" content="[^"]*">/,
    `<meta property="og:url" content="${esc(canonical)}">`,
  );
  html = html.replace(
    /<link rel="canonical" href="[^"]*">/,
    `<link rel="canonical" href="${esc(canonical)}">`,
  );
  html = html.replace(
    /<meta property="og:image" content="[^"]*">/,
    `<meta property="og:image" content="${esc(`${root}og.jpg`)}">`,
  );
  return html;
}

function sitemap(url) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${esc(`${url.origin}/`)}</loc></url>
  <url><loc>${esc(`${url.origin}/about`)}</loc></url>
</urlset>
`;
}

function notFoundPage() {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>This card has melted away 🎄</title>
<style>
  :root{color-scheme:light}
  *{box-sizing:border-box}
  html,body{height:100%}
  body{
    margin:0;display:grid;place-items:center;padding:28px;
    background:
      radial-gradient(800px 520px at 78% 0%,rgba(179,135,63,.14),transparent 70%),
      linear-gradient(180deg,#faf5eb,#f2e9d9);
    color:#202a24;
    font-family:"Avenir Next",Avenir,"Segoe UI",system-ui,-apple-system,sans-serif;
    -webkit-font-smoothing:antialiased;
  }
  main{max-width:520px;text-align:center}
  pre{
    margin:0 auto 26px;padding:22px 18px;border-radius:12px;background:#14251e;color:#d7e4c7;
    font-family:ui-monospace,"SF Mono",Menlo,Consolas,monospace;font-size:13px;line-height:1.3;
    display:inline-block;min-width:180px;text-align:center;box-shadow:0 24px 50px -34px rgba(20,37,30,.8);
  }
  h1{
    font-family:"Iowan Old Style",Palatino,Georgia,serif;font-weight:400;
    font-size:clamp(2rem,6vw,3rem);line-height:1.05;letter-spacing:-.02em;margin:0 0 16px;
  }
  h1 em{font-style:italic;color:#9b3a2d}
  p{font-size:15px;line-height:1.7;color:#6d776d;margin:0 auto 28px;max-width:38em}
  .actions{display:flex;flex-wrap:wrap;gap:12px 18px;justify-content:center;align-items:center}
  a{text-decoration:none}
  .btn{
    display:inline-flex;align-items:center;justify-content:center;padding:12px 19px;border-radius:8px;
    background:#9b3a2d;color:#fff8ec;font-weight:600;font-size:14px;border:1px solid #9b3a2d;
  }
  .btn:hover{background:#7d2b21;border-color:#7d2b21}
  .quiet{color:#6d776d;font-size:13.5px;text-decoration:underline;text-underline-offset:4px}
  .quiet:hover{color:#202a24}
  a:focus-visible{outline:2px solid #b3873f;outline-offset:3px}
</style>
</head>
<body>
<main>
  <pre aria-hidden="true">         *
        /|\\
       / | \\
      /  |  \\
     /___|___\\
         |
        _|_
       |___|</pre>
  <h1>This card has<br><em>melted away.</em></h1>
  <p>The link may be mistyped, or the card has expired. You can send a fresh one instead.</p>
  <div class="actions">
    <a class="btn" href="/">Make a Christmas card</a>
    <a class="quiet" href="/about">About the tree</a>
  </div>
</main>
</body>
</html>`;
}

function deletePage(id) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Delete this card · ASCII Christmas</title>
<style>
  :root{color-scheme:light}
  *{box-sizing:border-box}
  html,body{min-height:100%}
  body{
    margin:0;display:grid;place-items:center;padding:28px;
    background:linear-gradient(180deg,#faf5eb,#f2e9d9);color:#202a24;
    font-family:"Avenir Next",Avenir,"Segoe UI",system-ui,-apple-system,sans-serif;
    -webkit-font-smoothing:antialiased;
  }
  main{max-width:460px;width:100%}
  h1{font-family:"Iowan Old Style",Palatino,Georgia,serif;font-weight:400;font-size:clamp(2rem,6vw,2.7rem);line-height:1.08;letter-spacing:-.02em;margin:0 0 14px}
  h1 em{font-style:italic;color:#9b3a2d}
  p{font-size:15px;line-height:1.7;color:#5c665c;margin:0 0 20px}
  p strong{color:#202a24}
  .note{min-height:1.7em;margin-bottom:18px}
  .note.bad{color:#7d2b21}
  .actions{display:flex;flex-wrap:wrap;gap:12px 20px;align-items:center}
  .btn{
    display:inline-flex;align-items:center;justify-content:center;min-height:44px;
    padding:12px 19px;border-radius:8px;background:#9b3a2d;color:#fff8ec;
    font:600 14px/1.2 inherit;border:1px solid #9b3a2d;cursor:pointer;
  }
  .btn:hover{background:#7d2b21;border-color:#7d2b21}
  .btn:disabled{opacity:.6;cursor:default}
  .quiet{color:#5c665c;font-size:13.5px;text-decoration:underline;text-underline-offset:4px}
  .quiet:hover{color:#202a24}
  a:focus-visible,button:focus-visible{outline:2px solid #8a5a16;outline-offset:3px}
</style>
</head>
<body>
<main>
  <h1>Delete this <em>card?</em></h1>
  <p>This removes the wish and the link for good. Anyone who already opened it won't be able to open it again.</p>
  <p class="note" id="status">This link can only be used once.</p>
  <div class="actions" id="actions">
    <button class="btn" id="go" type="button">Delete the card</button>
    <a class="quiet" href="/">Never mind</a>
  </div>
  <div id="done" hidden>
    <p><strong>The card is gone.</strong></p>
    <p><a class="quiet" href="/">Make a new card</a></p>
  </div>
</main>
<script>
(function(){
  var id=${JSON.stringify(String(id))};
  var token=location.hash.replace(/^#/,"");
  var status=document.getElementById("status");
  var go=document.getElementById("go");
  var actions=document.getElementById("actions");
  var done=document.getElementById("done");
  function say(msg,bad){status.textContent=msg;status.className=bad?"note bad":"note"}
  if(!/^[a-f0-9]{32}$/.test(token)){say("This delete link is incomplete or has already been used.",true);go.hidden=true;return}
  go.addEventListener("click",function(){
    go.disabled=true;say("Deleting…",false);
    fetch("/api/cards/"+id+"/delete",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({token:token})})
      .then(function(r){return r.json().then(function(d){return{ok:r.ok,d:d}},function(){return{ok:r.ok,d:{}}})})
      .then(function(res){
        if(res.ok){
          actions.hidden=true;done.hidden=false;say("",false);
          try{history.replaceState(null,"",location.pathname)}catch(e){}
        }else{
          go.disabled=false;say((res.d&&res.d.error)||"That delete link is no longer valid.",true);
        }
      })
      .catch(function(){go.disabled=false;say("Couldn't reach the server. Try again.",true)});
  });
})();
</script>
</body>
</html>`;
}

async function createCard(request, env, url) {
  if (!env.CARDS) {
    return json({ error: "Cards are not configured yet." }, 503);
  }

  if (env.CREATE_LIMIT) {
    const key = `create:${request.headers.get("cf-connecting-ip") || "unknown"}`;
    try {
      const { success } = await env.CREATE_LIMIT.limit({ key });
      if (!success) {
        return json(
          { error: "That's a lot of cards at once. Wait a minute and try again." },
          429,
          { "retry-after": "60" },
        );
      }
    } catch {
      // If the limiter is unavailable, don't block a card.
    }
  }

  const contentType = request.headers.get("content-type") || "";
  if (!contentType.includes("application/json")) {
    return json({ error: "Send JSON." }, 415);
  }

  const declared = Number(request.headers.get("content-length") || 0);
  if (declared > 4096) {
    return json({ error: "That card is too long." }, 413);
  }

  let raw;
  try {
    raw = await request.text();
  } catch {
    return json({ error: "Couldn't read that request." }, 400);
  }
  if (raw.length > 4096) {
    return json({ error: "That card is too long." }, 413);
  }

  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ error: "Invalid JSON." }, 400);
  }
  if (!body || typeof body !== "object") {
    return json({ error: "Invalid card." }, 400);
  }

  const to = normalize(body.to, MAX.to);
  const from = normalize(body.from, MAX.from);
  const msg = normalize(body.msg, MAX.msg);
  if (!msg) {
    return json({ error: "Write a wish first." }, 400);
  }

  let id = generateId();
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const existing = await env.CARDS.get(id);
    if (!existing) break;
    id = generateId();
  }

  const card = { v: 1, to, from, msg, at: Date.now() };
  if (typeof body.hi === "string") card.hi = oneLine(normalize(body.hi, MAX.hi));
  if (typeof body.bye === "string") card.bye = oneLine(normalize(body.bye, MAX.bye));
  const deleteToken = randomToken();
  card.dh = await sha256Hex(deleteToken);
  try {
    await env.CARDS.put(id, JSON.stringify(card), { expirationTtl: CARD_TTL });
  } catch {
    return json({ error: "Couldn't save the card. Try again." }, 500);
  }

  return json(
    {
      id,
      url: `${url.origin}/c/${id}`,
      deleteUrl: `${url.origin}/c/${id}/delete#${deleteToken}`,
    },
    201,
  );
}

async function deleteCard(request, env, id) {
  if (!env.CARDS) {
    return json({ error: "Cards are not configured yet." }, 503);
  }
  const contentType = request.headers.get("content-type") || "";
  if (!contentType.includes("application/json")) {
    return json({ error: "Send JSON." }, 415);
  }
  let raw;
  try {
    raw = await request.text();
  } catch {
    return json({ error: "Couldn't read that request." }, 400);
  }
  if (raw.length > 1024) {
    return json({ error: "Invalid request." }, 413);
  }
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ error: "Invalid JSON." }, 400);
  }
  const token = body && typeof body.token === "string" ? body.token : "";
  if (!/^[a-f0-9]{32}$/.test(token)) {
    return json({ error: "That delete link is no longer valid." }, 403);
  }
  const key = String(id).toLowerCase();
  const stored = await env.CARDS.get(key);
  if (!stored) {
    return json({ error: "That card has already been deleted or expired." }, 404);
  }
  let card;
  try {
    card = JSON.parse(stored);
  } catch {
    return json({ error: "That card has already been deleted or expired." }, 404);
  }
  const hash = await sha256Hex(token);
  if (!card || !card.dh || !timingSafeEqual(card.dh, hash)) {
    return json({ error: "That delete link is no longer valid." }, 403);
  }
  await env.CARDS.delete(key);
  return json({ ok: true });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const method = request.method;

    if (method === "OPTIONS") {
      if (url.pathname.startsWith("/api/")) {
        return new Response(null, { status: 204, headers: { ...CORS } });
      }
      return new Response(null, { status: 204, headers: { allow: "GET, HEAD, POST, OPTIONS" } });
    }

    const deleteApi = url.pathname.match(/^\/api\/cards\/([a-z0-9]{1,64})\/delete\/?$/i);
    if (deleteApi) {
      if (method === "POST") return deleteCard(request, env, deleteApi[1]);
      return methodNotAllowed("POST, OPTIONS");
    }

    if (url.pathname === "/api/hit") {
      if (method === "POST") return recordHit(request, env);
      return methodNotAllowed("POST, OPTIONS");
    }

    if (url.pathname === "/api/cards") {
      if (method === "POST") return createCard(request, env, url);
      return methodNotAllowed("POST, OPTIONS");
    }

    const deletePageMatch = url.pathname.match(/^\/c\/([a-z0-9]{1,64})\/delete\/?$/i);
    if (deletePageMatch) {
      if (method !== "GET" && method !== "HEAD") return methodNotAllowed("GET, HEAD");
      return new Response(method === "HEAD" ? null : deletePage(deletePageMatch[1]), {
        headers: withBase(cardHeaders()),
      });
    }

    const cardMatch = url.pathname.match(/^\/c\/([a-z0-9]{1,64})\/?$/i);
    if (cardMatch) {
      if (method !== "GET" && method !== "HEAD") return methodNotAllowed("GET, HEAD");
      const card = await readCard(env, cardMatch[1]);
      if (!card) {
        return new Response(method === "HEAD" ? null : notFoundPage(), {
          status: 404,
          headers: withBase(cardHeaders()),
        });
      }
      const { html } = renderPage(url, card, true);
      return new Response(method === "HEAD" ? null : html, {
        headers: withBase(cardHeaders()),
      });
    }

    if (url.pathname === "/" || url.pathname === "/index.html") {
      if (method !== "GET" && method !== "HEAD") return methodNotAllowed("GET, HEAD");
      const to = normalize(url.searchParams.get("to"), MAX.to);
      const from = normalize(url.searchParams.get("from"), MAX.from);
      const msg = normalize(url.searchParams.get("msg"), MAX.msg);
      const legacy = to || msg ? { to, from, msg } : null;
      const { html, personalized } = renderPage(url, legacy, false);
      return new Response(method === "HEAD" ? null : html, {
        headers: withBase({
          "content-type": "text/html; charset=utf-8",
          "cache-control": personalized ? "no-store" : "public, max-age=300",
          ...(personalized
            ? { "x-robots-tag": "noindex, nofollow", "referrer-policy": "no-referrer" }
            : {}),
        }),
      });
    }

    if (url.pathname === "/about.html" || url.pathname === "/about/") {
      return new Response(null, {
        status: 301,
        headers: withBase({ location: `/about${url.search}` }),
      });
    }

    if (url.pathname === "/about") {
      if (method !== "GET" && method !== "HEAD") return methodNotAllowed("GET, HEAD");
      return new Response(method === "HEAD" ? null : renderAbout(url), {
        headers: withBase({
          "content-type": "text/html; charset=utf-8",
          "cache-control": "public, max-age=300",
        }),
      });
    }

    if (url.pathname === "/og.jpg") {
      return new Response(method === "HEAD" ? null : OG_BYTES, {
        headers: withBase({
          "content-type": "image/jpeg",
          "cache-control": "public, max-age=86400",
        }),
      });
    }

    if (url.pathname === "/robots.txt") {
      return new Response(
        `User-agent: *\nAllow: /\nDisallow: /c/\nDisallow: /api/\nSitemap: ${url.origin}/sitemap.xml\n`,
        {
          headers: withBase({
            "content-type": "text/plain; charset=utf-8",
            "cache-control": "public, max-age=86400",
          }),
        },
      );
    }

    if (url.pathname === "/sitemap.xml") {
      return new Response(method === "HEAD" ? null : sitemap(url), {
        headers: withBase({
          "content-type": "application/xml; charset=utf-8",
          "cache-control": "public, max-age=86400",
        }),
      });
    }

    return new Response("Not found", {
      status: 404,
      headers: withBase({ "content-type": "text/plain; charset=utf-8" }),
    });
  },
};
