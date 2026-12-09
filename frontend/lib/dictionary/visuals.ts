/**
 * Intuitive diagrams for term cards, drawn as inline SVG/CSS by `entrypoints/content/TermVisual.tsx`.
 * One diagram per term, keyed by term id in the data sections of this file (earnings, valuation, health, market).
 * Rules for the content: plain English, US dollars, round numbers that are easy to check by eye,
 * neutral wording (no advice, no "cheap/expensive/undervalued", no predictions).
 * `validate.ts` checks the arithmetic and is run by `npm test -w frontend`.
 */

/** Waterfall: one starting bar, then bars that go down (minus) or up (plus), ending at a result bar. Values are positive magnitudes. */
export interface WaterfallStep {
  label: string;
  value: number;
  /** Text shown on the bar, for example "$100". Defaults to the number. */
  display?: string;
  role: 'start' | 'minus' | 'plus' | 'result';
}
/** One side of a ratio. `weight` (0 to 1) only controls the drawn size, so it should be proportional to the real number. */
export interface Operand {
  label: string;
  value: string;
  weight: number;
}
export interface StackPart {
  label: string;
  value: number;
  display?: string;
}
export interface StackColumn {
  title: string;
  parts: StackPart[];
}

export type Visual =
  | {
      /** "Revenue - costs = profit" style breakdowns. 3 to 5 steps. */
      kind: 'waterfall';
      steps: WaterfallStep[];
      caption?: string;
    }
  | {
      /** A worked example of a formula. "÷" draws two bars and a fraction line; "×" draws a rectangle whose sides are the two operands (area = result). */
      kind: 'ratio';
      op: '÷' | '×';
      a: Operand;
      b: Operand;
      result: { label: string; value: string };
      caption?: string;
    }
  | {
      /** A number line with colored zones, and an optional marker. Zones must be contiguous from min to max. */
      kind: 'scale';
      unit?: string;
      min: number;
      max: number;
      zones: { from: number; to: number; label: string; tone: 'low' | 'mid' | 'high' }[];
      marker?: { value: number; label: string };
      caption?: string;
    }
  | {
      /** Two stacked columns of equal total height, for "A = B + C" (balance sheet and similar). */
      kind: 'stack';
      left: StackColumn;
      right: StackColumn;
      caption?: string;
    }
  | {
      /** A small line chart with 1 or 2 series. Points are plain numbers (only their shape matters). 4 to 12 points per series. */
      kind: 'line';
      series: { label: string; points: number[]; tone: 'main' | 'soft' }[];
      markers?: { series: number; index: number; label: string }[];
      xLabels?: [string, string];
      caption?: string;
    };

// ---------- Validation (run by `npm test -w frontend`) ----------

const EPS = 1e-6;

/** Returns a list of problems (empty when the diagram is consistent). */
export function validateVisual(id: string, v: Visual): string[] {
  const e: string[] = [];
  const bad = (m: string) => e.push(`${id}: ${m}`);
  if (v.caption !== undefined && v.caption.length > 110) bad('caption is longer than 110 characters');
  switch (v.kind) {
    case 'waterfall': {
      const n = v.steps.length;
      if (n < 3 || n > 5) bad('waterfall needs 3 to 5 steps');
      if (v.steps[0]?.role !== 'start') bad('first step must have role "start"');
      if (v.steps[n - 1]?.role !== 'result') bad('last step must have role "result"');
      let run = 0;
      for (const s of v.steps) {
        if (s.value <= 0) bad(`step "${s.label}" must have a positive value`);
        if (s.role === 'start') run = s.value;
        else if (s.role === 'minus') run -= s.value;
        else if (s.role === 'plus') run += s.value;
        else if (Math.abs(run - s.value) > EPS) bad(`result "${s.label}" is ${s.value} but the steps add up to ${run}`);
      }
      break;
    }
    case 'ratio': {
      for (const o of [v.a, v.b]) if (o.weight <= 0 || o.weight > 1) bad(`weight of "${o.label}" must be in (0, 1]`);
      break;
    }
    case 'scale': {
      if (v.zones.length < 2 || v.zones.length > 4) bad('scale needs 2 to 4 zones');
      let at = v.min;
      for (const z of v.zones) {
        if (Math.abs(z.from - at) > EPS) bad(`zone "${z.label}" must start at ${at}`);
        if (z.to <= z.from) bad(`zone "${z.label}" is empty`);
        at = z.to;
      }
      if (Math.abs(at - v.max) > EPS) bad(`zones must end at max (${v.max})`);
      if (v.marker && (v.marker.value < v.min || v.marker.value > v.max)) bad('marker is outside the scale');
      break;
    }
    case 'stack': {
      const sum = (c: StackColumn) => c.parts.reduce((a, p) => a + p.value, 0);
      if (Math.abs(sum(v.left) - sum(v.right)) > EPS) bad(`columns are not equal (${sum(v.left)} vs ${sum(v.right)})`);
      for (const c of [v.left, v.right]) if (c.parts.length < 1 || c.parts.length > 4) bad(`column "${c.title}" needs 1 to 4 parts`);
      break;
    }
    case 'line': {
      if (v.series.length < 1 || v.series.length > 2) bad('line needs 1 or 2 series');
      for (const s of v.series) if (s.points.length < 4 || s.points.length > 12) bad(`series "${s.label}" needs 4 to 12 points`);
      for (const m of v.markers ?? []) {
        const s = v.series[m.series];
        if (!s || m.index < 0 || m.index >= s.points.length) bad(`marker "${m.label}" points outside the series`);
      }
      break;
    }
  }
  return e;
}

// ---------- Data: earnings ----------

const EARNINGS_VISUALS: Record<string, Visual> = {
  revenue: {
    kind: 'ratio',
    op: '×',
    a: { label: 'Price per item', value: '$10', weight: 0.7 },
    b: { label: 'Items sold', value: '100', weight: 1 },
    result: { label: 'Revenue', value: '$1,000' },
    caption: 'Revenue is the price of each item times the number of items sold.',
  },
  'net-income': {
    kind: 'waterfall',
    steps: [
      { label: 'Revenue', value: 100, display: '$100', role: 'start' },
      { label: 'Costs', value: 60, display: '−$60', role: 'minus' },
      { label: 'Interest and taxes', value: 15, display: '−$15', role: 'minus' },
      { label: 'Net income', value: 25, display: '$25', role: 'result' },
    ],
    caption: 'Net income is what remains of revenue after all costs, interest, and taxes.',
  },
  'operating-income': {
    kind: 'waterfall',
    steps: [
      { label: 'Revenue', value: 100, display: '$100', role: 'start' },
      { label: 'Running costs', value: 70, display: '−$70', role: 'minus' },
      { label: 'Operating income', value: 30, display: '$30', role: 'result' },
    ],
    caption: 'Operating income is revenue left after the costs of running the business.',
  },
  ebitda: {
    kind: 'waterfall',
    steps: [
      { label: 'Net income', value: 10, display: '$10', role: 'start' },
      { label: 'Interest', value: 3, display: '+$3', role: 'plus' },
      { label: 'Taxes', value: 4, display: '+$4', role: 'plus' },
      { label: 'Depreciation', value: 3, display: '+$3', role: 'plus' },
      { label: 'EBITDA', value: 20, display: '$20', role: 'result' },
    ],
    caption: 'EBITDA adds back interest, taxes, depreciation, and amortization to net income.',
  },
  'gross-margin': {
    kind: 'waterfall',
    steps: [
      { label: 'Revenue', value: 100, display: '$100', role: 'start' },
      { label: 'Cost of goods sold', value: 60, display: '−$60', role: 'minus' },
      { label: 'Gross profit', value: 40, display: '$40', role: 'result' },
    ],
    caption: 'Gross margin = 40 of every 100 dollars',
  },
  'operating-margin': {
    kind: 'ratio',
    op: '÷',
    a: { label: 'Operating income', value: '$30', weight: 0.3 },
    b: { label: 'Revenue', value: '$100', weight: 1 },
    result: { label: 'Operating margin', value: '30%' },
    caption: 'Operating margin is operating income as a share of revenue.',
  },
  'profit-margin': {
    kind: 'ratio',
    op: '÷',
    a: { label: 'Net income', value: '$10', weight: 0.1 },
    b: { label: 'Revenue', value: '$100', weight: 1 },
    result: { label: 'Profit margin', value: '10%' },
    caption: 'Profit margin is net income as a share of revenue.',
  },
  eps: {
    kind: 'ratio',
    op: '÷',
    a: { label: 'Net income', value: '$1,000', weight: 0.8 },
    b: { label: 'Shares outstanding', value: '500', weight: 0.5 },
    result: { label: 'EPS', value: '$2' },
    caption: 'EPS (earnings per share) is net income divided by the number of shares.',
  },
  roe: {
    kind: 'ratio',
    op: '÷',
    a: { label: 'Net income', value: '$20', weight: 0.2 },
    b: { label: 'Shareholders’ equity', value: '$100', weight: 1 },
    result: { label: 'ROE', value: '20%' },
    caption: 'ROE is the profit earned for each dollar shareholders have put into the company.',
  },
  roa: {
    kind: 'ratio',
    op: '÷',
    a: { label: 'Net income', value: '$20', weight: 0.1 },
    b: { label: 'Total assets', value: '$200', weight: 1 },
    result: { label: 'ROA', value: '10%' },
    caption: 'ROA is the profit earned for each dollar of assets the company owns.',
  },
  roic: {
    kind: 'ratio',
    op: '÷',
    a: { label: 'After-tax op. profit', value: '$30', weight: 0.1 },
    b: { label: 'Money invested', value: '$300', weight: 1 },
    result: { label: 'ROIC', value: '10%' },
    caption: 'ROIC is the after-tax operating profit earned on all the money put into the business.',
  },
  'free-cash-flow': {
    kind: 'waterfall',
    steps: [
      { label: 'Operating cash flow', value: 100, display: '$100', role: 'start' },
      { label: 'Equipment & buildings', value: 40, display: '−$40', role: 'minus' },
      { label: 'Free cash flow', value: 60, display: '$60', role: 'result' },
    ],
    caption: 'Free cash flow is what is left after paying for equipment and buildings.',
  },
  'operating-cash-flow': {
    kind: 'waterfall',
    steps: [
      { label: 'Cash from customers', value: 100, display: '$100', role: 'start' },
      { label: 'Running costs paid', value: 70, display: '−$70', role: 'minus' },
      { label: 'Operating cash flow', value: 30, display: '$30', role: 'result' },
    ],
    caption: 'Operating cash flow is the cash that comes in from customers minus the cash paid to run the business.',
  },
};

// ---------- Data: valuation ----------

const VALUATION_VISUALS: Record<string, Visual> = {
  'pe-ratio': {
    kind: 'ratio',
    op: '÷',
    a: { label: 'Share price', value: '$100', weight: 1 },
    b: { label: 'EPS (profit per share)', value: '$5', weight: 0.05 },
    result: { label: 'P/E ratio', value: '20' },
    caption: 'You pay $20 for every $1 of yearly profit.',
  },
  'forward-pe': {
    kind: 'ratio',
    op: '÷',
    a: { label: 'Share price', value: '$90', weight: 1 },
    b: { label: 'Next year’s EPS', value: '$6', weight: 0.067 },
    result: { label: 'Forward P/E', value: '15' },
    caption: 'Uses analysts’ estimate of next year’s profit per share, not last year’s actual profit.',
  },
  'pb-ratio': {
    kind: 'ratio',
    op: '÷',
    a: { label: 'Share price', value: '$60', weight: 1 },
    b: { label: 'Book value per share', value: '$20', weight: 0.33 },
    result: { label: 'P/B ratio', value: '3' },
    caption: 'You pay $3 for every $1 of net assets recorded on the balance sheet.',
  },
  'ps-ratio': {
    kind: 'ratio',
    op: '÷',
    a: { label: 'Market cap', value: '$500M', weight: 1 },
    b: { label: 'Yearly revenue', value: '$100M', weight: 0.2 },
    result: { label: 'P/S ratio', value: '5' },
    caption: 'You pay $5 for every $1 of yearly sales. Works even when profit is zero.',
  },
  'peg-ratio': {
    kind: 'ratio',
    op: '÷',
    a: { label: 'P/E ratio', value: '20', weight: 1 },
    b: { label: 'Expected yearly growth', value: '10%', weight: 0.5 },
    result: { label: 'PEG ratio', value: '2' },
    caption: 'P/E divided by the expected growth rate (in percent) of earnings.',
  },
  'market-cap': {
    kind: 'ratio',
    op: '×',
    a: { label: 'Share price', value: '$50', weight: 0.6 },
    b: { label: 'Shares outstanding', value: '100M', weight: 0.8 },
    result: { label: 'Market cap', value: '$5B' },
    caption: 'Share price times the number of shares gives the value the market puts on the company.',
  },
  'enterprise-value': {
    kind: 'waterfall',
    steps: [
      { label: 'Market cap', value: 100, display: '$100', role: 'start' },
      { label: 'Debt', value: 30, display: '$30', role: 'plus' },
      { label: 'Cash', value: 20, display: '$20', role: 'minus' },
      { label: 'Enterprise value', value: 110, display: '$110', role: 'result' },
    ],
    caption: 'Market cap plus debt, minus cash, gives enterprise value.',
  },
  'ev-ebitda': {
    kind: 'ratio',
    op: '÷',
    a: { label: 'Enterprise value', value: '$500M', weight: 1 },
    b: { label: 'EBITDA', value: '$50M', weight: 0.1 },
    result: { label: 'EV/EBITDA', value: '10' },
    caption: 'EBITDA is yearly operating profit before interest, taxes, and depreciation.',
  },
  'book-value': {
    kind: 'stack',
    left: {
      title: 'Assets',
      parts: [
        { label: 'Cash', value: 20, display: '$20' },
        { label: 'Equipment', value: 50, display: '$50' },
        { label: 'Other', value: 30, display: '$30' },
      ],
    },
    right: {
      title: 'Funded by',
      parts: [
        { label: 'Liabilities', value: 60, display: '$60' },
        { label: 'Book value (equity)', value: 40, display: '$40' },
      ],
    },
    caption: 'Assets equal liabilities plus equity. Book value is the equity part.',
  },
  'dividend-yield': {
    kind: 'ratio',
    op: '÷',
    a: { label: 'Yearly dividend/share', value: '$2', weight: 0.02 },
    b: { label: 'Share price', value: '$100', weight: 1 },
    result: { label: 'Dividend yield', value: '2%' },
    caption: 'Yearly dividend per share as a share of the price. A 2% yield pays $2 a year per $100.',
  },
  'payout-ratio': {
    kind: 'ratio',
    op: '÷',
    a: { label: 'Dividends paid', value: '$4', weight: 0.4 },
    b: { label: 'Net income (profit)', value: '$10', weight: 1 },
    result: { label: 'Payout ratio', value: '40%' },
    caption: 'The share of profit paid out as dividends. The rest is kept by the company.',
  },
  'expense-ratio': {
    kind: 'ratio',
    op: '×',
    a: { label: 'Amount invested', value: '$10,000', weight: 0.9 },
    b: { label: 'Expense ratio', value: '0.20%', weight: 0.3 },
    result: { label: 'Yearly fee', value: '$20' },
    caption: 'The fund takes this share of your investment each year.',
  },
  'large-cap': {
    kind: 'scale',
    unit: 'B',
    min: 0,
    max: 16,
    zones: [
      { from: 0, to: 2, label: 'Small', tone: 'low' },
      { from: 2, to: 10, label: 'Mid-cap', tone: 'mid' },
      { from: 10, to: 16, label: 'Large-cap', tone: 'high' },
    ],
    caption: 'Market cap in billions of dollars. Cutoffs vary by source.',
  },
};

// ---------- Data: health ----------

const HEALTH_VISUALS: Record<string, Visual> = {
  'balance-sheet': {
    kind: 'stack',
    left: {
      title: 'Assets',
      parts: [
        { label: 'Cash', value: 20, display: '$20' },
        { label: 'Equipment', value: 50, display: '$50' },
        { label: 'Other', value: 30, display: '$30' },
      ],
    },
    right: {
      title: 'Funded by',
      parts: [
        { label: 'Loans', value: 40, display: '$40' },
        { label: 'Bills to pay', value: 20, display: '$20' },
        { label: "Shareholders' equity", value: 40, display: '$40' },
      ],
    },
    caption: 'Illustrative numbers. Assets always equal what funds them: debts plus shareholders’ equity.',
  },
  'debt-to-equity': {
    kind: 'ratio',
    op: '÷',
    a: { label: 'Total debt', value: '$60', weight: 1 },
    b: { label: "Shareholders' equity", value: '$40', weight: 0.67 },
    result: { label: 'D/E', value: '1.5' },
    caption: 'Illustrative numbers: $60 of debt for every $40 of equity.',
  },
  'current-ratio': {
    kind: 'ratio',
    op: '÷',
    a: { label: 'Cash within a year', value: '$150', weight: 1 },
    b: { label: 'Bills due in a year', value: '$100', weight: 0.67 },
    result: { label: 'Current ratio', value: '1.5' },
    caption: 'Illustrative numbers: $1.50 of short-term cash for every $1 of bills due.',
  },
  'shares-outstanding': {
    kind: 'ratio',
    op: '÷',
    a: { label: 'Your shares', value: '10', weight: 0.01 },
    b: { label: 'Shares outstanding', value: '1,000', weight: 1 },
    result: { label: 'Your ownership', value: '1%' },
    caption: 'Illustrative numbers: 10 of 1,000 shares is 1% of the company.',
  },
  goodwill: {
    kind: 'waterfall',
    steps: [
      { label: 'Price paid', value: 100, display: '$100', role: 'start' },
      { label: 'Net assets on paper', value: 70, display: '$70', role: 'minus' },
      { label: 'Goodwill', value: 30, display: '$30', role: 'result' },
    ],
    caption: 'Illustrative numbers. Goodwill is the part of the price not explained by assets on the books.',
  },
  'total-return': {
    kind: 'waterfall',
    steps: [
      { label: 'Price change', value: 8, display: '$8', role: 'start' },
      { label: 'Dividends received', value: 3, display: '$3', role: 'plus' },
      { label: 'Total return', value: 11, display: '$11', role: 'result' },
    ],
    caption: 'Illustrative numbers: a $100 investment that rose $8 and paid $3 in dividends.',
  },
  'bid-ask-spread': {
    kind: 'waterfall',
    steps: [
      { label: 'Asking price', value: 20, display: '$50.10', role: 'start' },
      { label: 'Highest bid', value: 10, display: '$50.00', role: 'minus' },
      { label: 'Spread', value: 10, display: '$0.10', role: 'result' },
    ],
    caption: 'Offset bars for readability; the spread is the gap between the two prices.',
  },
  'capital-gains': {
    kind: 'waterfall',
    steps: [
      { label: 'Sale price', value: 150, display: '$150', role: 'start' },
      { label: 'Purchase price', value: 100, display: '$100', role: 'minus' },
      { label: 'Capital gain', value: 50, display: '$50', role: 'result' },
    ],
  },
  gdp: {
    kind: 'stack',
    left: {
      title: 'GDP',
      parts: [{ label: 'Total output', value: 100 }],
    },
    right: {
      title: 'Spending',
      parts: [
        { label: 'Consumers', value: 60 },
        { label: 'Businesses', value: 18 },
        { label: 'Government', value: 17 },
        { label: 'Net exports', value: 5 },
      ],
    },
    caption: 'Illustrative shares. Net exports = exports minus imports.',
  },
  'compound-interest': {
    kind: 'line',
    series: [
      {
        label: 'Compound interest',
        tone: 'main',
        points: [1000, 1070, 1145, 1225, 1311, 1403, 1501, 1606, 1718, 1838, 1967],
      },
      {
        label: 'Simple interest',
        tone: 'soft',
        points: [1000, 1070, 1140, 1210, 1280, 1350, 1420, 1490, 1560, 1630, 1700],
      },
    ],
    markers: [
      { series: 0, index: 10, label: '$1,967' },
      { series: 1, index: 10, label: '$1,700' },
    ],
    xLabels: ['Today', '10 years'],
    caption: '$1,000 at 7% a year. Compounding earns interest on past interest.',
  },
};

// ---------- Data: market ----------

const MARKET_VISUALS: Record<string, Visual> = {
  beta: {
    kind: 'scale',
    min: 0,
    max: 2,
    zones: [
      { from: 0, to: 0.7, label: 'Swings less', tone: 'low' },
      { from: 0.7, to: 1.3, label: 'About 1: moves with market', tone: 'mid' },
      { from: 1.3, to: 2, label: 'Swings more', tone: 'high' },
    ],
    caption: 'Beta of 1 means a stock tends to move with the overall market.',
  },
  vix: {
    kind: 'scale',
    min: 0,
    max: 50,
    zones: [
      { from: 0, to: 12, label: 'Very calm', tone: 'low' },
      { from: 12, to: 20, label: 'Typical', tone: 'mid' },
      { from: 20, to: 50, label: 'Stressed', tone: 'high' },
    ],
    caption: 'A rough guide of the VIX, the market\'s expected-swings gauge.',
  },
  'yield-curve': {
    kind: 'line',
    series: [
      { label: 'Normal', points: [3.0, 3.6, 4.0, 4.3, 4.5], tone: 'main' },
      { label: 'Inverted', points: [5.0, 4.6, 4.3, 4.0, 3.8], tone: 'soft' },
    ],
    xLabels: ['Short-term bonds', 'Long-term bonds'],
    caption: 'Normal: longer bonds pay more. Inverted: shorter bonds pay more.',
  },
  volatility: {
    kind: 'line',
    series: [
      { label: 'Low volatility', points: [50, 51, 50, 52, 51, 53, 52, 53, 54, 53], tone: 'soft' },
      { label: 'High volatility', points: [50, 58, 44, 62, 41, 60, 45, 65, 48, 63], tone: 'main' },
    ],
    xLabels: ['Earlier', 'Later'],
  },
  '52-week-high': {
    kind: 'line',
    series: [
      { label: 'Price', points: [50, 55, 60, 58, 66, 72, 64, 60, 55, 62, 68, 65], tone: 'main' },
    ],
    markers: [
      { series: 0, index: 0, label: '52-week low' },
      { series: 0, index: 5, label: '52-week high' },
    ],
    xLabels: ['1 year ago', 'Today'],
  },
  'bull-market': {
    kind: 'line',
    series: [
      { label: 'Price', points: [100, 95, 100, 108, 115, 120, 126, 132], tone: 'main' },
    ],
    markers: [
      { series: 0, index: 1, label: 'Low' },
      { series: 0, index: 7, label: 'Up 20%+ from the low' },
    ],
    xLabels: ['Earlier', 'Later'],
    caption: 'A bull market is a rise of 20% or more from a recent low.',
  },
  'bear-market': {
    kind: 'line',
    series: [
      { label: 'Price', points: [100, 110, 118, 120, 108, 100, 94, 90], tone: 'main' },
    ],
    markers: [
      { series: 0, index: 3, label: 'High' },
      { series: 0, index: 7, label: 'Down 20%+ from high' },
    ],
    xLabels: ['Earlier', 'Later'],
    caption: 'A bear market is a fall of 20% or more from a recent high.',
  },
  correction: {
    kind: 'line',
    series: [
      { label: 'Price', points: [100, 106, 110, 104, 98, 94, 99, 104], tone: 'main' },
    ],
    markers: [
      { series: 0, index: 2, label: 'High' },
      { series: 0, index: 5, label: 'Down 10-20%' },
    ],
    xLabels: ['Earlier', 'Later'],
    caption: 'A correction is a drop of 10% to 20% from a recent high.',
  },
  'all-time-high': {
    kind: 'line',
    series: [
      { label: 'Price', points: [80, 86, 92, 88, 84, 90, 86, 89, 91, 103], tone: 'main' },
    ],
    markers: [
      { series: 0, index: 2, label: 'Old record' },
      { series: 0, index: 9, label: 'New all-time high' },
    ],
    xLabels: ['Earlier', 'Later'],
  },
};

// ---------- All diagrams, keyed by term id ----------

export const VISUALS: Record<string, Visual> = {
  ...EARNINGS_VISUALS,
  ...VALUATION_VISUALS,
  ...HEALTH_VISUALS,
  ...MARKET_VISUALS,
};
