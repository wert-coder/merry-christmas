# ASCII Christmas 🎄

A little Christmas card you can send. A 3D tree made entirely of text
characters grows, lights up and turns in the snow; then your wish appears
beside it. Make one in a few seconds and share a private link — no account,
no app, no cookies.

[![A Christmas card with a glowing ASCII tree and the greeting Merry Christmas](og.jpg)](https://merry-christmas.wert-coder.workers.dev/)

## Links

- **Live card:** [merry-christmas.wert-coder.workers.dev](https://merry-christmas.wert-coder.workers.dev/)
- **GitHub Pages mirror:** [wert-coder.github.io/merry-christmas](https://wert-coder.github.io/merry-christmas/)
- **How the tree works:** [merry-christmas.wert-coder.workers.dev/about](https://merry-christmas.wert-coder.workers.dev/about)

## Features

### The card

- A 27-second loop drawn on a single canvas: the tree grows tier by tier,
  strings its lights, hangs baubles, snaps on a gold star and turns in the
  snow. There is no caption and no video — every frame is text.
- Shared cards open behind a short gate naming the recipient and sender. Tapping
  “Open the card” starts the animation; **Skip to message** jumps straight to
  the wish.
- The recipient's greeting and wish appear when the star lights, typed out
  beside the tree. There is no sign-off line at the end of the card. Reduced
  motion shows the finished card at once.
- At the end of the card (or after skipping), the recipient sees **Make your own
  card** with the note “Takes a minute. No account.”, an optional **Send one
  back to {From}** link that prefills the To field, and a quieter **Watch
  again** button. Card pages do not show the Share button.
- Optional synthesized sound, off by default and remembered in
  `localStorage` via the 🔊/🔇 toggle. A quiet snow-air bed fades in, low notes
  rise with the tiers, airy sweeps follow the light strings, sparse pentatonic
  bell pings and glassy bauble tinks twinkle, and a warm bell chord with a long
  shimmer rings in the star before calm notes fade out. Everything is generated
  with the Web Audio API — no audio files are loaded. On shared cards it starts
  only from the “Open the card” tap; the home demo stays silent until the sound
  toggle is tapped. Leaving the tab suspends the audio context.

### The card maker

- Fill in **To**, **From** and a wish, or start from one of five complete
  example wishes and make it your own.
- Five plain-language greeting styles: Classic, Casual, Festive, Just the name,
  or No greeting. **From** is optional and is shown when your friend opens the
  card and in link previews; there is no signature line on the card itself.
- A live preview updates as you type, with a 240-character counter.
- One tap copies the link, opens the native share sheet where available, or
  opens the finished card.

### Sharing and privacy

- Cards are saved in Cloudflare KV under a random 10-character id and shared as
  `/c/<id>`. The URL never contains the names or the message.
- Link previews use the title **“{From} sent you a Christmas card 🎄”** (or
  **“Someone sent you a Christmas card 🎄”** when From is blank) and a
  description tailored only with **To**. The wish never appears in metadata.
- Cards are served with `noindex, nofollow`, `Cache-Control: no-store` and
  `Referrer-Policy: no-referrer`, and expire after one year.
- Creating a card returns a one-time delete link. Its token stays in the URL
  fragment and is only sent when the confirmation page posts it; the server
  stores a SHA-256 hash, not the token.
- No accounts, no cookies, no third-party scripts, no public listing. Page
  views are counted in aggregate (`home`, `about`, `card`) through Cloudflare's
  Analytics Engine, without identifiers. Global Privacy Control and Do Not
  Track are respected.

### Accessibility and resilience

- The finished tree is shown as a still frame under `prefers-reduced-motion`.
- With JavaScript off, the card still shows a static ASCII tree and the
  server-rendered wish.
- Visible focus rings, 44px touch targets, a labelled canvas, keyboard access
  to the gate, end-of-card actions and reply link, and a politely announced
  character counter. The main card actions are at least 48px tall and full
  width on narrow screens.
- The tree pauses when the tab is hidden or the canvas is offscreen, and settles
  to 30 fps after sustained slow frames to save battery. Audio is suspended
  while the tab is hidden.

## Routes

| Route | What it does |
| --- | --- |
| `GET /` | Landing page and card maker; renders a legacy `?to`/`msg` link when present |
| `GET /about` | The animation scene by scene, privacy, and how it is made |
| `GET /about.html`, `GET /about/` | 301 redirect to `/about` |
| `GET /c/<id>` | The recipient's card with its saved wish and personalized meta |
| `GET /c/<id>/delete` | One-time delete confirmation page |
| `POST /api/cards` | Validates `{to, from, msg, hi}`, stores the card, returns `{id, url, deleteUrl}` |
| `POST /api/cards/<id>/delete` | Deletes a card when given the one-time token |
| `POST /api/hit` | Records an aggregate page view (`home`, `about` or `card`) |
| `GET /sitemap.xml` | Lists the home and About pages |
| `GET /robots.txt` | Allows public pages, disallows `/c/` and `/api/`, points at the sitemap |
| `GET /og.jpg` | 1200×630 social preview image |

Legacy `?to=…&from=…&msg=…` links still work. The optional `hi` parameter
carries custom greeting wording, for example `hi=Hey+{name},`. The old `bye`
parameter is ignored.

## Run locally

```sh
git clone https://github.com/wert-coder/merry-christmas.git
cd merry-christmas
npx wrangler dev
```

Open <http://localhost:8787>. Wrangler simulates KV, the rate limiter and
Analytics Engine locally, so creating and opening short links works without
deploying. There is no install step; `npx` fetches Wrangler.

Opening `index.html` directly also works for the animation and legacy query
cards. Short links fall back to a query link if the API cannot be reached.

## Deploy

```sh
npx wrangler login
npx wrangler kv namespace create CARDS
# Put the returned id in wrangler.jsonc, then:
npx wrangler deploy
```

The Worker bundles `index.html`, `about.html` and `og.jpg` as modules (see the
`rules` in `wrangler.jsonc`), so there is no build step or static-assets bucket.

The checked-in KV id belongs to the live deployment. When deploying your own
copy, create a namespace and replace it. The rate-limit namespace id and
Analytics Engine dataset can stay as they are, or be changed to your own.

| Binding | Type | Purpose |
| --- | --- | --- |
| `CARDS` | KV namespace | Card JSON, with a one-year TTL |
| `CREATE_LIMIT` | Rate Limiting | 12 card creations per 60 seconds per client |
| `ANALYTICS` | Analytics Engine | Aggregate counts of home, About and card views |

## Project structure

| File | Role |
| --- | --- |
| `index.html` | The whole card: animation, landing page, composer, recipient view |
| `about.html` | About page: what the animation does, privacy, how it is made |
| `worker.js` | Worker: cards API, short links, meta injection, delete, rate limit, page counts |
| `wrangler.jsonc` | Bindings, compatibility date and module rules |
| `og.jpg` | 1200×630 social preview image |

## Notes and limits

- **To** and **From** are capped at 40 characters, the wish at 240, and custom
  greeting wording at 60.
- Card ids use `crypto.getRandomValues`. Cards rest after 365 days.
- The one-time delete link is shown only when the card is created; it cannot be
  recovered later. Deleting requires JavaScript on the confirmation page.
- The drawing code comes from the no-caption v4 tree. Playback, visibility
  handling, the star event and the card UI were added around it.
- The Worker is the canonical share target. Cards created from the GitHub Pages
  mirror are saved through the Worker API too, so they get short links and
  proper previews.
- The only image is the static social preview. Everything else is HTML, CSS,
  JavaScript and text characters.
