import page from "./index.html";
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
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, max);
}

function oneLine(value) {
  return String(value).replace(/\s+/g, " ").trim();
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

function metaFor(card) {
  const to = card ? card.to : "";
  const from = card ? card.from : "";
  const msg = card ? card.msg : "";
  const personalized = Boolean(to || msg);

  const title = personalized
    ? to
      ? `A Christmas wish for ${to} 🎄`
      : "A Christmas wish 🎄"
    : "ASCII Christmas Tree 🎄";

  const description = personalized
    ? oneLine(
        msg || `A little ASCII Christmas tree${from ? `, sent by ${from}` : ""}. Open the card to watch it grow.`,
      ).slice(0, 200)
    : "A little Christmas card made of text characters — watch a 3D ASCII tree grow, light up and spin in the snow. Send one with your own wish.";

  return { title, description, personalized };
}

function renderPage(url, card, isCardPath) {
  const { title, description, personalized } = metaFor(card);
  const root = `${url.origin}/`;
  const image = `${url.origin}/og.jpg`;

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
    `<meta property="og:url" content="${esc(url.href)}">`,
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
    html = html.replace("</head>", '<meta name="robots" content="noindex, nofollow">\n</head>');
  }
  if (isCardPath && card) {
    html = html.replace("</head>", `${cardDataScript(card)}\n</head>`);
  }

  return { html, personalized };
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
  :root{color-scheme:dark}
  *{box-sizing:border-box}
  html,body{height:100%}
  body{
    margin:0;display:grid;place-items:center;padding:28px;
    background:
      radial-gradient(800px 520px at 72% 18%,rgba(32,84,92,.42),transparent 68%),
      radial-gradient(700px 520px at 18% 86%,rgba(48,64,88,.36),transparent 70%),
      radial-gradient(520px 380px at 70% 70%,rgba(255,178,92,.10),transparent 72%),
      linear-gradient(180deg,#05090d,#08141c 60%,#060d12);
    color:#eef4f7;
    font-family:ui-monospace,"SF Mono",Menlo,Consolas,monospace;
    -webkit-font-smoothing:antialiased;
  }
  main{max-width:520px;text-align:center}
  .star{color:#ffd27d;font-size:18px;letter-spacing:.4em;margin:0 0 26px;padding-left:.4em}
  pre{
    margin:0 auto 28px;color:#9fd8ad;font-size:13px;line-height:1.35;
    text-shadow:0 0 26px rgba(120,230,160,.25);
  }
  h1{
    font-family:"Iowan Old Style",Palatino,Georgia,serif;font-weight:400;
    font-size:clamp(2rem,6vw,3rem);line-height:1.05;letter-spacing:-.01em;margin:0 0 18px;
  }
  h1 em{font-style:italic;color:#ffd27d}
  p{font-size:12.5px;line-height:1.8;color:#91a7b1;margin:0 auto 30px;max-width:38em}
  a{
    display:inline-flex;align-items:center;gap:9px;text-decoration:none;
    font-size:12.5px;letter-spacing:.03em;padding:13px 21px;border-radius:999px;
    background:linear-gradient(180deg,#ffe3aa,#f2be6c);color:#1b1204;font-weight:600;
    box-shadow:0 14px 34px -12px rgba(255,186,86,.55);
  }
  a:hover{filter:brightness(1.05)}
  a:focus-visible{outline:2px solid #ffd27d;outline-offset:3px}
</style>
</head>
<body>
<main>
  <p class="star">✦ ✦ ✦</p>
  <pre aria-hidden="true">      *
     /|\\
    / | \\
   /__|__\\
      |</pre>
  <h1>This card has<br><em>melted away.</em></h1>
  <p>The link may be mistyped, or the card has expired. You can send a fresh one instead.</p>
  <a href="/">Make a Christmas card</a>
</main>
</body>
</html>`;
}

async function createCard(request, env, url) {
  if (!env.CARDS) {
    return json({ error: "Cards are not configured yet." }, 503);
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
  try {
    await env.CARDS.put(id, JSON.stringify(card), { expirationTtl: CARD_TTL });
  } catch {
    return json({ error: "Couldn't save the card. Try again." }, 500);
  }

  return json({ id, url: `${url.origin}/c/${id}` }, 201);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const method = request.method;

    if (method === "OPTIONS") {
      if (url.pathname === "/api/cards") {
        return new Response(null, { status: 204, headers: { ...CORS } });
      }
      return new Response(null, { status: 204, headers: { allow: "GET, HEAD, POST, OPTIONS" } });
    }

    if (url.pathname === "/api/cards") {
      if (method === "POST") return createCard(request, env, url);
      return methodNotAllowed("POST, OPTIONS");
    }

    const cardMatch = url.pathname.match(/^\/c\/([a-z0-9]{1,64})\/?$/i);
    if (cardMatch) {
      if (method !== "GET" && method !== "HEAD") return methodNotAllowed("GET, HEAD");
      const card = await readCard(env, cardMatch[1]);
      if (!card) {
        return new Response(method === "HEAD" ? null : notFoundPage(), {
          status: 404,
          headers: withBase({ "content-type": "text/html; charset=utf-8", "cache-control": "no-store" }),
        });
      }
      const { html } = renderPage(url, card, true);
      return new Response(method === "HEAD" ? null : html, {
        headers: withBase({ "content-type": "text/html; charset=utf-8", "cache-control": "no-store" }),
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
      return new Response("User-agent: *\nAllow: /\nDisallow: /c/\nDisallow: /api/\n", {
        headers: withBase({
          "content-type": "text/plain; charset=utf-8",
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
