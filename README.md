# ASCII Christmas — a shareable holiday card

An animated 3D ASCII Christmas tree that grows, lights up and spins in the snow —
plus a little card maker. Write a wish, get a short private link, and whoever
opens it gets a clean little greeting card with your note beside the tree.

**Live (Cloudflare Worker):** https://merry-christmas.wert-coder.workers.dev
**Mirror (GitHub Pages):** https://wert-coder.github.io/merry-christmas/
**About the tree:** https://merry-christmas.wert-coder.workers.dev/about

## What it does

- **The card** — a warm, paper-toned page with the tree framed like a print.
  The animation is a 27-second loop drawn entirely with canvas text: the tree
  grows tier by tier, strings its lights, hangs baubles and snaps on a gold
  star, then turns in the snow before fading back to a speck of trunk. There
  is no caption — just the tree. The full scene-by-scene explanation lives on
  the [About page](about.html), not on every card.
- **The card maker** — fill in *To*, *From* and a wish (or pick one of the
  preset wishes) and create a share link. A live greeting preview sits above
  the form, and one tap copies or shares the link.
- **Simple style choices** — one row of plain-language options instead of
  template syntax: *Classic* (“Dear Maya,”), *Casual* (“Hey Maya,”),
  *Festive* (“Merry Christmas, Maya!” with “With love, Anup”), *Just the
  name* (“Maya,”), or *No greeting*. Leave *From* blank if you don't want a
  signature. The preview updates as you tap. Existing cards without saved
  wording still use the classic default.
- **Short private links** — a card is saved in Cloudflare KV under a random
  10-character id and shared as `https://…/c/<id>`. The URL doesn't contain
  the names or the message. Cards expire after a year.
- **A clean recipient view** — the shared page is just the card: the greeting,
  your message, the sign-off, the tree, and a *Send one back* button. The
  nav, composer, explainer and footer links are hidden for recipients; the
  composer only appears if they choose to send one back.
- **Custom link previews** — the Worker reads the saved card and injects the
  recipient's name and wish into `<title>`, description and the Open Graph /
  Twitter tags, so WhatsApp / iMessage / Discord previews say
  *“A Christmas wish for Maya”* with the wish as the description.
- **A proper social image** — `og.jpg` (1200×630) matching the paper-and-ink
  design for large preview cards.
- **Quiet by default** — no accounts, no analytics, no public listing.
  Personalized pages are served with `noindex, nofollow` and
  `Cache-Control: no-store`; messages sit in KV and are readable by anyone
  who has the link.

### Legacy query links

The earlier `?to=…&from=…&msg=…` links still work; the Worker reads those
params and the page renders them as a card. New links use `/c/<id>`.
Optional `hi` and `bye` params carry custom greeting / sign-off wording
(for example `hi=Hey+{name},&bye=With+love,+{from}`).

## Run locally

```sh
cd merry-christmas
npx wrangler dev
# open http://localhost:8787
```

Wrangler simulates the KV namespace locally, so creating and opening short
links works without deploying.

Opening `index.html` directly also works for the animation and legacy query
cards; short links fall back to a query link if the API can't be reached.

## Deploy

```sh
npx wrangler kv namespace create CARDS   # once; put the id in wrangler.jsonc
npx wrangler deploy
```

The Worker bundles `index.html`, `about.html` and `og.jpg` as modules (see
the `rules` in `wrangler.jsonc`), so there is no static-assets bucket or
build step.

Routes handled by `worker.js`:

| route | what it does |
| --- | --- |
| `GET /` | the landing page and card maker; injects meta from a legacy `?to`/`msg` link if present |
| `GET /about` | the About page: the animation scene by scene, privacy, how it's made |
| `POST /api/cards` | validates `{to, from, msg, hi, bye}`, stores the card in KV, returns `{id, url}` |
| `GET /c/<id>` | renders the card with its saved wish and personalized meta |
| `GET /og.jpg` | 1200×630 social preview image |
| `GET /robots.txt` | allows public pages, disallows `/c/` and `/api/` |

## Files

| file | role |
| --- | --- |
| `index.html` | the card: animation, landing page, composer, recipient view |
| `about.html` | About page: what the animation does, privacy, how it's made |
| `worker.js` | Cloudflare Worker: cards API, short links, meta injection, KV reads |
| `wrangler.jsonc` | Worker config, KV binding `CARDS`, text/data module rules |
| `og.jpg` | 1200×630 social preview image |
| `README.md` | this file |

## Notes

- The animation JavaScript is unchanged from the newer no-caption single-file
  piece; the landing page, composer, recipient card view and personalization
  were added around it.
- The Worker is the canonical share target. Links generated from the GitHub
  Pages mirror are created through the Worker API too, so they're short and
  carry proper previews.
- The tree is drawn live at 60 fps in the browser — no video, no images, one
  HTML file. The only image is the static social preview.
