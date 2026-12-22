# Axis Concrete Construction

Website redesign for Axis Concrete Construction LLC. Plain HTML, CSS and JavaScript, with no build step.

- `site/index.html`: the page and its styles
- `site/main.js`: menu, before/after, gallery, quote form, scroll effects
- `site/slab.js`: the wet-concrete simulation (WebGL2) used in the hero and the footer
- `site/img`, `site/fonts`: photos from the current Axis site, and the Special Gothic fonts (SIL Open Font License)

## Run it locally

```bash
python3 -m http.server 4173 --directory site
```

## Demo

Every push to `main` deploys to GitHub Pages. The demo copy is marked `noindex`; the files in `site/` are not.

## Before launch

- [ ] Connect the quote form: set `data-endpoint` on `#qf` in `site/index.html` to a form handler that accepts a POST. Until then the form tells visitors nothing was sent.
- [ ] Add phone, email and service area to the page and to the JSON-LD block. None are listed on the current site.
- [ ] Have Axis approve the captions and headlines.
- [ ] Add real customer reviews, if they have some.
- [ ] Redirect the old pages: `/services` to `/#services`, `/our-work` to `/#work`, `/testimonials` to `/#about`, `/contact` to `/#quote`.
