import page from "./index.html";
import ogImage from "./og.jpg";

const OG_BYTES = new Uint8Array(ogImage);

const BASE_HEADERS = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "permissions-policy": "camera=(), microphone=(), geolocation=()",
  "content-security-policy":
    "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
};

const ENTITIES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

function esc(value) {
  return String(value).replace(/[&<>"']/g, (char) => ENTITIES[char]);
}

function clean(value, max) {
  if (!value) return "";
  return value
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function renderPage(url) {
  const to = clean(url.searchParams.get("to"), 60);
  const from = clean(url.searchParams.get("from"), 60);
  const msg = clean(url.searchParams.get("msg"), 280);
  const personalized = Boolean(to || msg);

  const title = personalized
    ? to
      ? `A Christmas wish for ${to} 🎄`
      : "A Christmas wish 🎄"
    : "ASCII Christmas Tree 🎄";

  const description = personalized
    ? msg || `A little ASCII Christmas tree${from ? `, sent by ${from}` : ""}. Open the card to watch it grow.`
    : "A little Christmas card made of text characters — watch a 3D ASCII tree grow, light up and spin in the snow. Send one with your own wish.";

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
  if (personalized) {
    html = html.replace("</head>", '<meta name="robots" content="noindex, nofollow">\n</head>');
  }

  return { html, personalized };
}

function withBase(extra) {
  return { ...BASE_HEADERS, ...extra };
}

export default {
  async fetch(request) {
    const url = new URL(request.url);

    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method not allowed", {
        status: 405,
        headers: withBase({ allow: "GET, HEAD", "content-type": "text/plain; charset=utf-8" }),
      });
    }

    if (url.pathname === "/" || url.pathname === "/index.html") {
      const { html, personalized } = renderPage(url);
      return new Response(request.method === "HEAD" ? null : html, {
        headers: withBase({
          "content-type": "text/html; charset=utf-8",
          "cache-control": personalized ? "no-store" : "public, max-age=300",
        }),
      });
    }

    if (url.pathname === "/og.jpg") {
      return new Response(request.method === "HEAD" ? null : OG_BYTES, {
        headers: withBase({
          "content-type": "image/jpeg",
          "cache-control": "public, max-age=86400",
        }),
      });
    }

    if (url.pathname === "/robots.txt") {
      return new Response("User-agent: *\nAllow: /\n", {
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
