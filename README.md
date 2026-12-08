<p align="center">
  <img src="frontend/assets/logo.png" alt="StockLens Logo" width="128" />
</p>

<h1 align="center">StockLens</h1>

<p align="center">
  <strong>See the bigger picture.</strong>
</p>

<p align="center">
  A Chrome extension that explains investing terms and companies when you hover over them on any web page.
</p>

The extension has two modes:

- **Demo mode** uses data recorded from the real APIs (company data, stock prices, news, and the AI analysis). It needs no API keys and no server. Use this to try the extension.
- **Live mode** calls our backend, which gets fresh data from Finnhub (market data and news) and Anthropic Claude (AI analysis). It needs your own API keys.

We do not share our API keys, for security and because of the data providers' terms.

## Try the demo (no API keys)

Requirements: [Node.js](https://nodejs.org) 20 or later and Google Chrome 140 or later.

1. Get the code and install dependencies:

   ```sh
   git clone https://github.com/ucla-cs188-fall26/informed-stock-purchases.git
   cd informed-stock-purchases
   npm install
   ```

2. Build the demo version of the extension:

   ```sh
   npm run build:demo
   ```

   The extension is written to `frontend/.output/chrome-mv3-demo`.

3. Load it into Chrome:
   1. Open `chrome://extensions`.
   2. Turn on **Developer mode** (top right).
   3. Click **Load unpacked** and select the `frontend/.output/chrome-mv3-demo` folder.

4. Open the demo page, a sample portfolio that mentions several companies and investing terms. Either:
   - Serve it locally (recommended): run `python3 -m http.server 5500 -d demo`, then open <http://localhost:5500/portfolio.html>, or
   - Open `demo/portfolio.html` directly as a file. For this, click **Details** on the extension in `chrome://extensions` and turn on **Allow access to file URLs**.

5. Hover over an underlined company name (for example "Tesla" or "Apple") or an investing term (for example "P/E ratio"):
   - The company card shows the company, its stock price, and **Why it's moving**, a one-line AI estimate of what is behind the recent price move.
   - The **Controversies** tab ranks recent news by how likely it is linked to the price move, with tone and impact gauges and links to the articles.
   - Term cards explain the term in plain language with a small diagram.
   - Drag a card by its header, or click the pin, to keep it on screen. Up to three cards can be pinned.

Demo mode has recorded data for all 51 supported companies, so it also works on other web pages that mention them. Prices and news are from the recording date, which is shown at the bottom of each company card.

To switch between demo and live mode, open the extension's options page (right-click the extension icon, then **Options**).

## Run with live data

Requirements: Node.js 20 or later, Google Chrome 140 or later, a [Finnhub](https://finnhub.io) API key (the free plan works), and an [Anthropic](https://console.anthropic.com) API key.

1. Install dependencies: `npm install`
2. Copy `backend/.env.example` to `backend/.env` and fill in `FINNHUB_API_KEY` and `ANTHROPIC_API_KEY`. Never commit this file.
3. Start the backend on <http://localhost:8787>: `npm run dev:backend`
4. In a second terminal, start the extension in dev mode (opens Chrome with the extension loaded): `npm run dev:frontend`
5. Open any page that mentions "EPS", "market cap", or "Apple", then hover over the underlined word.

To load a production build manually instead, run `npm run build` and load `frontend/.output/chrome-mv3` as in step 3 of the demo.

## Repository layout

| Folder | What it is |
|---|---|
| `frontend/` | Chrome extension (Manifest V3), built with [WXT](https://wxt.dev), React, and TypeScript |
| `backend/` | API server built with [Hono](https://hono.dev). It calls third-party data sources and AI APIs |
| `shared/` | TypeScript types shared by the frontend and backend |
| `demo/` | A sample page for demos and recordings |

## Scripts

| Command | What it does |
|---|---|
| `npm run build:demo` | Builds the demo version of the extension into `frontend/.output/chrome-mv3-demo` |
| `npm run dev:backend` | Runs the backend with auto-reload |
| `npm run dev:frontend` | Runs the extension in dev mode with hot reload |
| `npm run build` | Builds the extension into `frontend/.output/chrome-mv3` |
| `npm run record:demo` | Re-records the demo data (`frontend/lib/demo/demoData.json`) from the live APIs. Needs the API keys and takes about 5 minutes |
| `npm run typecheck` | Type-checks every workspace |
| `npm test -w frontend` | Runs the headless Chrome tests (set `CHROME_PATH` if Chrome is not at the default location) |
