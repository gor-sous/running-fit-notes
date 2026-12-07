# running-fit-notes

A small static site in Korean that compares official running-gear size charts (Nike Asia, Lululemon, Adidas, Decathlon) and maps waist/hip measurements to brand sizes. Numbers come from brand pages; each article lists its sources and the date they were checked.

This is a public example. It has no paid product links, ads, or visitor-tracking code.

## Run it locally

```bash
npm install
npm run preview
```

Then open http://localhost:4173. `npm run build` writes the site to `_site/`.

## GitHub Pages

The workflow in `.github/workflows/pages.yml` builds the site and deploys it. After you create this repository, turn on Pages with **Source: GitHub Actions**.

The workflow sets `BASE_PATH=/running-fit-notes` so asset and article links work at `https://gor-sous.github.io/running-fit-notes/`. If you later serve the site at the domain root, clear `BASE_PATH` and set `baseUrl` in `site.config.json` to that origin.

## Content

- `content/posts/` — size-guide and comparison articles
- `content/pages/` — about, contact, editorial policy, privacy
- `content/tool-size-finder.html` — client-side size calculator (values never leave the browser)
- `build.mjs` — Markdown to static HTML
- `static/` — CSS, fonts, and AI-generated images (not product photos)

Images in this repository were generated and have no camera metadata.
