# Demo pages

Pages for recording the Core Scenario video. The numbers on them are made up.
The extension needs no changes: it finds company names and terms on the page and calls the real backend.

## Run

```bash
npm run dev:backend                      # needs FINNHUB_API_KEY and ANTHROPIC_API_KEY in backend/.env
npm run dev:frontend                     # load the extension in Chrome 140 or later
python3 -m http.server 5500 -d demo      # then open http://localhost:5500/portfolio.html
```

Serve the page over `http://localhost`. A `file://` page needs "Allow access to file URLs" turned on for the extension.

## Before recording

- Edit the `HOLDINGS` block at the bottom of `portfolio.html` (price and previous close) so it matches how the stocks actually moved that day.
  The hover card shows real data, so a mismatch looks odd.
- Hover every company once (and open its "Controversies" tab) so the backend cache is warm.
  News is cached for 12 hours and quotes for 5 minutes, so hover once more right before recording.

## Demo mode

To show the page without API keys or a backend, build the demo version with `npm run build:demo` and load `frontend/.output/chrome-mv3-demo` instead. It uses data recorded with `npm run record:demo`. See the main README for step-by-step instructions.
