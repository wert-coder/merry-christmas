# ASCII Christmas — a shareable holiday card

An animated 3D ASCII Christmas tree that grows, lights up and spins in the snow —
plus a little card maker. Write a wish, get a link, and whoever opens it sees
your note above the tree.

**Live (Cloudflare Worker):** https://merry-christmas.wert-coder.workers.dev
**Mirror (GitHub Pages):** https://wert-coder.github.io/merry-christmas/

## What it does

- **The animation** — a 27-second loop drawn entirely with canvas text:
  the tree grows tier by tier, strings its lights, hangs baubles, snaps on a
  gold star, then wipes in `MERRY CHRISTMAS` and starts again.
- **The card maker** — fill in *To*, *From* and a wish (or pick one of the
  preset wishes), then create a share link. There's a live preview beside the
  form, and one tap copies or shares the link.
- **Personalized links** — the wish travels in the URL:
  `?to=Maya&from=Anup&msg=Merry%20Christmas%21`
  The recipient's page shows “Dear Maya,”, the message and “— Anup”, and the
  terminal title changes to `for-maya.ascii`.
- **Custom link previews** — the Cloudflare Worker reads those params and
  injects them into `<title>`, `description` and the Open Graph tags, so
  WhatsApp / iMessage / Discord previews say *“A Christmas wish for Maya”*
  with the wish as the description.
- **A proper social image** — `og.jpg` (1200×630) for large preview cards.
- **Private by default** — no accounts, no database, no analytics. The message
  lives in the link; personalized pages are served with `noindex` and
  `Cache-Control: no-store`.

## URL format

| param | meaning | limit |
| --- | --- | --- |
| `to` | recipient's name | 40 chars in the composer |
| `from` | sender's name | 40 chars in the composer |
| `msg` | the wish | 240 chars in the composer |

All params are optional. A link with only `to` still shows a card; a link with
only `msg` shows “Dear you,”. The Worker caps what it reads from the URL and
escapes everything before putting it in HTML.

## Run locally

```sh
cd merry-christmas
npx wrangler dev
# open http://localhost:8787
```

Or open `index.html` directly in a browser — the animation and card view work
from `file://`; only the copy/share helpers fall back to a prompt.

## Deploy

```sh
npx wrangler deploy
```

The Worker bundles `index.html` and `og.jpg` as modules (see the `rules` in
`wrangler.jsonc`), so there is no static-assets bucket or build step. The
Worker handles `/`, `/og.jpg`, `/robots.txt` and returns 404 for anything else.

## Files

| file | role |
| --- | --- |
| `index.html` | the whole card: animation, layout, composer, personalization |
| `worker.js` | Cloudflare Worker: serves the page, injects per-link meta tags, serves the OG image |
| `wrangler.jsonc` | Worker config and text/data module rules |
| `og.jpg` | 1200×630 social preview image |

## Notes

- The animation JavaScript is unchanged from the original single-file piece;
  the landing page, composer and personalization were added around it.
- The Worker is the canonical share target. The GitHub Pages mirror is a
  fallback; links generated there still point at the Worker so previews work.
- The tree is drawn live at 60 fps in the browser — no video, no images, one
  HTML file. The only image is the static social preview.
