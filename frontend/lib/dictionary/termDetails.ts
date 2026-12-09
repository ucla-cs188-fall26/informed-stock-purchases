/**
 * Optional visual details for term cards, keyed by term id (see terms.ts).
 * - formula: how the number is calculated, shown as "<short name> = <formula>".
 * - range: a rough guide to what low and high values mean. Normal levels vary by industry
 *   and over time, so keep these broad and describe both ends neutrally (no buy/sell advice).
 * - flow: a short sequence of steps, shown as a numbered diagram.
 * - compare: two things side by side, to show how they differ.
 * - related: ids of other terms, shown as links on the card.
 * Every term needs at least one of formula, range, flow, or compare (checked by the tests).
 * Ids are checked by the dictionary tests, so a typo fails `npm test -w frontend`.
 */
import { VISUALS, type Visual } from './visuals';

export interface TermDetail {
  formula?: { name: string; expression: string };
  range?: { typical: string; low: string; high: string };
  flow?: string[];
  compare?: [{ title: string; text: string }, { title: string; text: string }];
  related?: string[];
  /** A more intuitive diagram (see visuals.ts). Merged in from visuals.ts at the bottom of this file. */
  visual?: Visual;
}

export const TERM_DETAILS: Record<string, TermDetail> = {
  // Valuation
  'pe-ratio': {
    formula: { name: 'P/E', expression: 'Share price ÷ EPS' },
    range: { typical: 'about 15–25', low: 'Cheaper, or slow growth expected', high: 'Pricier, or fast growth expected' },
    related: ['eps', 'forward-pe', 'peg-ratio', 'growth-stock'],
  },
  'forward-pe': {
    formula: { name: 'Forward P/E', expression: 'Share price ÷ next year’s expected EPS' },
    range: { typical: 'about 15–25', low: 'Cheaper, or slow growth expected', high: 'Pricier, or fast growth expected' },
    related: ['pe-ratio', 'beat-estimates', 'eps'],
  },
  'pb-ratio': {
    formula: { name: 'P/B', expression: 'Share price ÷ book value per share' },
    range: { typical: 'about 1–3', low: 'Priced near or below its assets on paper', high: 'Priced far above its assets on paper' },
    related: ['book-value', 'value-stock', 'pe-ratio'],
  },
  'ps-ratio': {
    formula: { name: 'P/S', expression: 'Market cap ÷ yearly revenue' },
    related: ['revenue', 'market-cap', 'pe-ratio'],
  },
  'peg-ratio': {
    formula: { name: 'PEG', expression: 'P/E ÷ expected yearly growth (%)' },
    range: { typical: 'about 1', low: 'Cheap for its expected growth', high: 'Pricey for its expected growth' },
    related: ['pe-ratio', 'growth-stock'],
  },
  'market-cap': {
    formula: { name: 'Market cap', expression: 'Share price × shares outstanding' },
    related: ['shares-outstanding', 'large-cap', 'enterprise-value'],
  },
  'enterprise-value': {
    formula: { name: 'EV', expression: 'Market cap + debt − cash' },
    related: ['market-cap', 'ev-ebitda'],
  },
  'ev-ebitda': {
    formula: { name: 'EV/EBITDA', expression: 'Enterprise value ÷ EBITDA' },
    related: ['enterprise-value', 'ebitda', 'pe-ratio'],
  },
  'book-value': {
    formula: { name: 'Book value', expression: 'Total assets − total liabilities' },
    related: ['pb-ratio', 'balance-sheet'],
  },
  'intrinsic-value': { flow: ["Estimate the cash the business will make", "Convert it to today’s dollars", "Compare with the market price"], related: ['value-stock', 'free-cash-flow', 'price-target'] },
  'price-target': { flow: ["Analyst studies the company", "Predicts the price about 12 months out", "Price target (an opinion, not a promise)"], related: ['beat-estimates', 'intrinsic-value'] },

  // Earnings and profitability
  eps: {
    formula: { name: 'EPS', expression: 'Net income ÷ shares outstanding' },
    related: ['net-income', 'pe-ratio', 'beat-estimates', 'dilution'],
  },
  revenue: { formula: {"name": "Revenue", "expression": "Price × units sold, for every product and service"}, related: ['net-income', 'gross-margin', 'ps-ratio', 'income-statement'] },
  'net-income': {
    formula: { name: 'Net income', expression: 'Revenue − all costs, interest, and taxes' },
    related: ['revenue', 'eps', 'profit-margin'],
  },
  'operating-income': {
    formula: { name: 'Operating income', expression: 'Revenue − costs of running the business' },
    related: ['operating-margin', 'ebitda', 'net-income'],
  },
  ebitda: { formula: {"name": "EBITDA", "expression": "Net income + interest + taxes + depreciation + amortization"}, related: ['operating-income', 'ev-ebitda'] },
  'gross-margin': {
    formula: { name: 'Gross margin', expression: '(Revenue − cost of goods sold) ÷ revenue' },
    related: ['operating-margin', 'profit-margin', 'moat'],
  },
  'operating-margin': {
    formula: { name: 'Operating margin', expression: 'Operating income ÷ revenue' },
    related: ['operating-income', 'gross-margin', 'profit-margin'],
  },
  'profit-margin': {
    formula: { name: 'Profit margin', expression: 'Net income ÷ revenue' },
    related: ['net-income', 'gross-margin', 'operating-margin'],
  },
  roe: {
    formula: { name: 'ROE', expression: 'Net income ÷ shareholders’ equity' },
    related: ['roa', 'roic', 'debt-to-equity'],
  },
  roa: {
    formula: { name: 'ROA', expression: 'Net income ÷ total assets' },
    related: ['roe', 'roic'],
  },
  roic: {
    formula: { name: 'ROIC', expression: 'After-tax operating profit ÷ money invested in the business' },
    related: ['roe', 'moat'],
  },
  'earnings-report': { flow: ["Quarter ends", "Company reports revenue and profit", "Leaders discuss results on a call", "Stock price reacts"], related: ['earnings-call', 'beat-estimates', 'guidance', '10-q'] },
  'earnings-call': { flow: ["Results are released", "Leaders explain the quarter", "Analysts ask questions"], related: ['earnings-report', 'guidance'] },
  guidance: { compare: [{"title": "Results", "text": "What already happened last quarter"}, {"title": "Guidance", "text": "What the company expects next"}], related: ['earnings-report', 'beat-estimates'] },
  'beat-estimates': { compare: [{"title": "Beat", "text": "Actual results above the average forecast"}, {"title": "Miss", "text": "Actual results below the average forecast"}], related: ['eps', 'earnings-report', 'guidance'] },

  // Cash flow and balance sheet
  'free-cash-flow': {
    formula: { name: 'Free cash flow', expression: 'Operating cash flow − spending on equipment and buildings' },
    related: ['operating-cash-flow', 'dividend', 'buyback'],
  },
  'operating-cash-flow': { formula: {"name": "Operating cash flow", "expression": "Cash in from customers − cash paid to run the business"}, related: ['free-cash-flow', 'net-income', 'cash-flow-statement'] },
  'balance-sheet': { formula: {"name": "Assets", "expression": "Liabilities + shareholders’ equity"}, related: ['book-value', 'debt-to-equity', 'income-statement', 'cash-flow-statement'] },
  'income-statement': { flow: ["Revenue", "− Costs of running the business", "− Interest and taxes", "= Net income"], related: ['revenue', 'net-income', 'balance-sheet'] },
  'cash-flow-statement': { flow: ["Cash from operations", "+ Cash from investing", "+ Cash from financing", "= Change in cash"], related: ['operating-cash-flow', 'free-cash-flow', 'balance-sheet'] },
  'debt-to-equity': {
    formula: { name: 'D/E', expression: 'Total debt ÷ shareholders’ equity' },
    range: { typical: 'often below 1.5', low: 'Little borrowed money', high: 'Relies heavily on borrowed money' },
    related: ['balance-sheet', 'current-ratio', 'roe'],
  },
  'current-ratio': {
    formula: { name: 'Current ratio', expression: 'Assets turning into cash within a year ÷ bills due within a year' },
    range: { typical: 'about 1–2', low: 'May struggle to pay short-term bills', high: 'Plenty of short-term cash' },
    related: ['liquidity', 'debt-to-equity'],
  },
  liquidity: { compare: [{"title": "Very liquid", "text": "Cash, or stock in a large company: easy to sell fast"}, {"title": "Less liquid", "text": "A house, or a rarely traded stock: slow to sell"}], related: ['current-ratio', 'trading-volume', 'bid-ask-spread'] },
  'shares-outstanding': { formula: {"name": "Your ownership", "expression": "Your shares ÷ shares outstanding"}, related: ['market-cap', 'dilution', 'buyback', 'eps'] },
  dilution: { flow: ["You own 1 of 100 shares (1%)", "Company issues 100 new shares", "You now own 1 of 200 (0.5%)"], related: ['shares-outstanding', 'eps', 'buyback'] },
  goodwill: { formula: {"name": "Goodwill", "expression": "Price paid for a company − its net assets on paper"}, related: ['balance-sheet', 'book-value'] },
  moat: { compare: [{"title": "Wide moat", "text": "Hard to copy: strong brand, network, or patents"}, {"title": "No moat", "text": "Rivals can easily compete on price"}], related: ['gross-margin', 'roic', 'blue-chip'] },

  // Dividends and shareholder returns
  dividend: { flow: ["Company earns a profit", "Board approves a dividend", "Cash goes to shareholders"], related: ['dividend-yield', 'payout-ratio', 'ex-dividend-date', 'total-return'] },
  'dividend-yield': {
    formula: { name: 'Dividend yield', expression: 'Yearly dividends per share ÷ share price' },
    range: { typical: 'about 1–4%', low: 'Small payout, or none', high: 'Large payout; check that it can last' },
    related: ['dividend', 'payout-ratio'],
  },
  'payout-ratio': {
    formula: { name: 'Payout ratio', expression: 'Dividends ÷ net income' },
    range: { typical: 'about 30–60%', low: 'Keeps most profit for growth', high: 'Dividend may be hard to keep paying' },
    related: ['dividend', 'dividend-yield', 'net-income'],
  },
  'ex-dividend-date': { compare: [{"title": "Buy before the ex-date", "text": "You get the next dividend"}, {"title": "Buy on or after it", "text": "The seller gets it"}], related: ['dividend'] },
  buyback: { flow: ["Company buys its own shares", "Fewer shares remain", "Each share owns a bigger slice"], related: ['shares-outstanding', 'eps', 'dividend'] },
  'stock-split': { flow: ["1 share at $200", "2-for-1 split", "2 shares at $100 each (same total value)"], related: ['shares-outstanding', 'market-cap'] },
  'total-return': {
    formula: { name: 'Total return', expression: 'Price change + dividends received' },
    related: ['dividend', 'capital-gains', 'compound-interest'],
  },

  // Market and trading
  'bull-market': { compare: [{"title": "Bull market", "text": "Prices up 20% or more from a low"}, {"title": "Bear market", "text": "Prices down 20% or more from a high"}], related: ['bear-market', 'correction', 'all-time-high'] },
  'bear-market': { compare: [{"title": "Bear market", "text": "Prices down 20% or more from a high"}, {"title": "Bull market", "text": "Prices up 20% or more from a low"}], related: ['bull-market', 'correction', 'recession'] },
  correction: { compare: [{"title": "Correction", "text": "Drop of 10% to 20% from a high"}, {"title": "Bear market", "text": "Drop of 20% or more"}], related: ['bear-market', 'volatility'] },
  volatility: { compare: [{"title": "Low volatility", "text": "Small, steady price moves"}, {"title": "High volatility", "text": "Big, fast price swings"}], related: ['beta', 'vix', 'risk-tolerance'] },
  beta: {
    range: { typical: '1 = moves with the market', low: 'Swings less than the market', high: 'Swings more than the market' },
    related: ['volatility', 'sp-500'],
  },
  vix: {
    range: { typical: 'about 12–20', low: 'Investors expect calm', high: 'Investors expect big swings' },
    related: ['volatility', 'sp-500'],
  },
  'trading-volume': { compare: [{"title": "High volume", "text": "Many shares trade; easy to buy or sell"}, {"title": "Low volume", "text": "Few trades; prices can jump"}], related: ['liquidity', 'volatility'] },
  '52-week-high': { compare: [{"title": "52-week low", "text": "Lowest price in the past year"}, {"title": "52-week high", "text": "Highest price in the past year"}], related: ['all-time-high', 'volatility'] },
  'all-time-high': { flow: ["Old record price", "Price climbs above it", "New all-time high"], related: ['52-week-high', 'bull-market'] },
  'short-selling': { flow: ["Borrow a share and sell it at $100", "Price falls to $70", "Buy it back at $70 and return it", "Keep the $30 difference"], related: ['bear-market', 'volatility'] },
  'market-order': { compare: [{"title": "Market order", "text": "Fills right away; the price may vary"}, {"title": "Limit order", "text": "Your price or better; may not fill"}], related: ['limit-order', 'stop-loss', 'bid-ask-spread'] },
  'limit-order': { compare: [{"title": "Limit order", "text": "Your price or better; may not fill"}, {"title": "Market order", "text": "Fills right away; the price may vary"}], related: ['market-order', 'stop-loss'] },
  'stop-loss': { flow: ["You set a stop at $90", "Price falls to $90", "Shares sell automatically"], related: ['limit-order', 'market-order'] },
  'bid-ask-spread': {
    formula: { name: 'Spread', expression: 'Lowest asking price − highest bid' },
    related: ['liquidity', 'market-order', 'limit-order'],
  },
  ipo: { flow: ["Private company", "IPO: sells shares to the public", "Shares trade on a stock exchange"], related: ['sec', 'shares-outstanding'] },
  'blue-chip': { compare: [{"title": "Blue-chip", "text": "Large, stable, long track record"}, {"title": "Young company", "text": "Smaller, changing fast, riskier"}], related: ['large-cap', 'dividend', 'moat'] },
  'growth-stock': { compare: [{"title": "Growth stock", "text": "Fast growth, high P/E, little or no dividend"}, {"title": "Value stock", "text": "Looks cheap, lower P/E, often pays dividends"}], related: ['value-stock', 'pe-ratio', 'peg-ratio'] },
  'value-stock': { compare: [{"title": "Value stock", "text": "Looks cheap, lower P/E, often pays dividends"}, {"title": "Growth stock", "text": "Fast growth, high P/E, little or no dividend"}], related: ['growth-stock', 'pb-ratio', 'intrinsic-value'] },
  'large-cap': {
    range: { typical: 'Mid-cap: $2B–$10B', low: 'Small-cap: under $2B, often riskier', high: 'Large-cap: over $10B, often steadier' },
    related: ['market-cap', 'blue-chip'],
  },

  // Indexes and funds
  'sp-500': { compare: [{"title": "S&P 500", "text": "About 500 large US companies"}, {"title": "Dow Jones", "text": "30 large US companies"}], related: ['index-fund', 'etf', 'dow-jones', 'nasdaq'] },
  nasdaq: { compare: [{"title": "Nasdaq Composite", "text": "Thousands of stocks, heavy in tech"}, {"title": "S&P 500", "text": "About 500 large companies across industries"}], related: ['sp-500', 'dow-jones'] },
  'dow-jones': { compare: [{"title": "Dow Jones", "text": "30 companies, weighted by share price"}, {"title": "S&P 500", "text": "About 500 companies, weighted by market cap"}], related: ['sp-500', 'nasdaq'] },
  etf: { compare: [{"title": "ETF", "text": "Trades all day, like a stock"}, {"title": "Mutual fund", "text": "Priced once a day, after the market closes"}], related: ['index-fund', 'mutual-fund', 'expense-ratio'] },
  'index-fund': { flow: ["An index lists companies (for example, the S&P 500)", "The fund buys all of them", "Your return roughly matches the index"], related: ['etf', 'sp-500', 'expense-ratio', 'diversification'] },
  'mutual-fund': { compare: [{"title": "Mutual fund", "text": "Priced once a day, after the market closes"}, {"title": "ETF", "text": "Trades all day, like a stock"}], related: ['etf', 'index-fund', 'expense-ratio'] },
  'expense-ratio': {
    formula: { name: 'Yearly fee', expression: 'Amount invested × expense ratio' },
    range: { typical: 'under 0.2% for many index funds', low: 'Cheap to own', high: 'Fees take a bigger bite of returns' },
    related: ['index-fund', 'etf', 'mutual-fund'],
  },

  // Personal investing
  diversification: { compare: [{"title": "All in one stock", "text": "One bad result hurts a lot"}, {"title": "Spread across many", "text": "One bad result hurts a little"}], related: ['asset-allocation', 'index-fund', 'risk-tolerance'] },
  'asset-allocation': { compare: [{"title": "More stocks", "text": "More growth, bigger swings"}, {"title": "More bonds and cash", "text": "Steadier, less growth"}], related: ['diversification', 'risk-tolerance', 'bond'] },
  'dollar-cost-averaging': { flow: ["Invest $100 every month", "Price high: you buy fewer shares", "Price low: you buy more shares"], related: ['compound-interest', 'index-fund', 'volatility'] },
  'compound-interest': { flow: ["Invest $1,000 at 7% a year", "After 1 year: $1,070", "After 10 years: about $1,967"], related: ['total-return', 'dollar-cost-averaging'] },
  'capital-gains': { formula: {"name": "Capital gain", "expression": "Sale price − purchase price"}, related: ['total-return', 'roth-ira', '401k'] },
  '401k': { flow: ["Part of each paycheck goes in", "Your employer may add a match", "It grows with tax advantages until retirement"], related: ['ira', 'roth-ira', 'index-fund'] },
  'roth-ira': { compare: [{"title": "Roth IRA", "text": "Pay tax now; qualified withdrawals are tax-free"}, {"title": "Traditional IRA", "text": "Often a tax break now; pay tax when you withdraw"}], related: ['ira', '401k', 'capital-gains'] },
  ira: { compare: [{"title": "Traditional IRA", "text": "Often a tax break now; pay tax when you withdraw"}, {"title": "Roth IRA", "text": "Pay tax now; qualified withdrawals are tax-free"}], related: ['roth-ira', '401k'] },
  'risk-tolerance': { compare: [{"title": "Low tolerance", "text": "Prefers steady, smaller gains"}, {"title": "High tolerance", "text": "Accepts big drops for more growth"}], related: ['asset-allocation', 'diversification', 'volatility'] },

  // Bonds and the economy
  bond: { flow: ["You lend $1,000", "You receive interest each year", "You get $1,000 back at the end date"], related: ['treasury-yield', 'interest-rate', 'asset-allocation'] },
  'treasury-yield': { flow: ["Investors lend to the US government", "The government pays interest (the yield)", "Mortgage and loan rates often follow"], related: ['bond', 'yield-curve', 'interest-rate'] },
  'yield-curve': { compare: [{"title": "Normal", "text": "Long-term rates higher than short-term"}, {"title": "Inverted", "text": "Short-term rates higher; has often come before recessions"}], related: ['treasury-yield', 'recession'] },
  'federal-reserve': { flow: ["Inflation runs too high", "The Fed raises interest rates", "Borrowing costs more and spending slows"], related: ['interest-rate', 'inflation'] },
  'interest-rate': { compare: [{"title": "Rates go down", "text": "Borrowing is cheaper; often helps stocks"}, {"title": "Rates go up", "text": "Borrowing costs more; often hurts stocks"}], related: ['federal-reserve', 'inflation', 'bond'] },
  inflation: { flow: ["$100 of groceries today", "Prices rise 3% this year", "The same groceries cost about $103"], related: ['interest-rate', 'federal-reserve', 'gdp'] },
  recession: { flow: ["People and businesses spend less", "Companies earn less and cut jobs", "The economy shrinks for months"], related: ['gdp', 'bear-market', 'yield-curve'] },
  gdp: { formula: {"name": "GDP", "expression": "Consumer spending + business investment + government spending + (exports − imports)"}, related: ['recession', 'inflation'] },

  // Filings
  sec: { flow: ["Companies file reports with the SEC", "The SEC sets and enforces the rules", "Anyone can read filings for free on EDGAR"], related: ['10-k', '10-q', 'ipo'] },
  '10-k': { compare: [{"title": "10-K", "text": "Once a year; detailed and audited"}, {"title": "10-Q", "text": "Every quarter; shorter and not audited"}], related: ['10-q', 'sec', 'balance-sheet', 'income-statement'] },
  '10-q': { compare: [{"title": "10-Q", "text": "Every quarter; shorter and not audited"}, {"title": "10-K", "text": "Once a year; detailed and audited"}], related: ['10-k', 'earnings-report', 'sec'] },
};

for (const [id, visual] of Object.entries(VISUALS)) {
  const detail = TERM_DETAILS[id];
  if (detail) detail.visual = visual;
}
