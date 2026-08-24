# Best Card

Pick a spending category, see which of your credit cards pays the most.

No build step, no server, no accounts — three static files and `localStorage`.

## Run it

Open `index.html` in a browser (double-click works, `file://` is fine), or serve the folder:

    python3 -m http.server 8123

## How it works

**Optimize** — tap a category. The winning card is shown with its effective rate, followed by every
other card ranked below it. `base` next to a rate means that card has no bonus for the category and
is earning its base rate.

**Settings** — everything is editable:

- **Categories** — rename inline, delete, or add your own. Renaming keeps existing rates attached.
- **Cards** — name, issuer, a rate per category, a base rate for everything else, and free-text notes
  that surface when the card wins (good for caps: "6% up to $6,000/yr").
- **Point value** — cents per point, default `1`. A 4x card at 1.5¢/point ranks as 6%, so transferable
  points and flat cash back compare honestly. Leave it at `1` to rank on raw percentages.
- **Data** — export/import JSON to back up or move between browsers, and reset to defaults.

A blank category rate means "use the base rate" — you only fill in the bonuses.

## Storage

Everything lives under the `bestcard.v1` key in `localStorage`, so data is per-browser and
per-profile. Clearing site data wipes it; export first if you care about it.

## Files

- `index.html` — markup for both views
- `styles.css` — all styling
- `app.js` — state, storage, ranking, rendering
