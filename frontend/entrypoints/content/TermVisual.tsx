import type { CSSProperties } from 'react';
import type { Operand, Visual, WaterfallStep } from '@/lib/dictionary/visuals';

/**
 * Intuitive diagram for a term card. Pure props to JSX (inline SVG and CSS only), so it also works
 * under renderToStaticMarkup. Colors come from --accent (set per category by TermBody).
 * Layout rule: text is always HTML (wraps, never overlaps); SVG is used only for the line chart's strokes.
 */
export function TermVisual({ visual }: { visual: Visual }) {
  return (
    <figure className={`tv tv-k-${visual.kind}`} role="img" aria-label={ariaLabel(visual)}>
      <div className="tv-body" aria-hidden="true">
        {visual.kind === 'waterfall' && <Waterfall steps={visual.steps} />}
        {visual.kind === 'ratio' && <Ratio visual={visual} />}
        {visual.kind === 'scale' && <Scale visual={visual} />}
        {visual.kind === 'stack' && <Stack visual={visual} />}
        {visual.kind === 'line' && <Line visual={visual} />}
      </div>
      {visual.caption && <figcaption className="tv-caption">{visual.caption}</figcaption>}
    </figure>
  );
}

function ariaLabel(v: Visual): string {
  if (v.caption) return v.caption;
  switch (v.kind) {
    case 'waterfall':
      return v.steps.map((s) => `${s.label} ${s.display ?? s.value}`).join(', ');
    case 'ratio':
      return `${v.a.label} ${v.a.value} ${v.op === '÷' ? 'divided by' : 'times'} ${v.b.label} ${v.b.value} equals ${v.result.label} ${v.result.value}`;
    case 'scale':
      return v.zones.map((z) => z.label).join(', ');
    case 'stack':
      return `${v.left.title} equals ${v.right.title}`;
    case 'line':
      return v.series.map((s) => s.label).join(' and ');
  }
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const pct = (n: number) => `${+n.toFixed(2)}%`;

// ---------- Waterfall ----------

const WATERFALL_MIN = 0.06;

function Waterfall({ steps }: { steps: WaterfallStep[] }) {
  // Running level: each bar floats between `lo` and `hi` (as fractions of the tallest level).
  let level = 0;
  const bars = steps.map((s) => {
    let lo = 0;
    let hi = s.value;
    if (s.role === 'start') level = s.value;
    else if (s.role === 'minus') {
      lo = level - s.value;
      hi = level;
      level = lo;
    } else if (s.role === 'plus') {
      lo = level;
      hi = level + s.value;
      level = hi;
    } else level = s.value;
    return { s, lo, hi, out: level };
  });
  const top = Math.max(...bars.map((b) => b.hi), 1e-9);
  return (
    <div className="tv-wf">
      {bars.map(({ s, lo, hi, out }, i) => {
        let bottom = (lo / top) * 100;
        let height = ((hi - lo) / top) * 100;
        if (height < WATERFALL_MIN * 100) {
          height = WATERFALL_MIN * 100;
          bottom = Math.max(0, Math.min(bottom, 100 - height));
        }
        const text = s.display ?? String(s.value);
        const inside = s.role === 'result' && height > 24;
        const next = bars[i + 1];
        return (
          <div key={i} className={`tv-wf-col tv-wf-${s.role}`}>
            <div className="tv-wf-plot">
              <div className="tv-wf-bar" style={{ bottom: pct(bottom), height: pct(height) }}>
                {inside && <span className="tv-wf-in">{text}</span>}
              </div>
              {!inside && (
                <span className="tv-wf-val" style={{ bottom: `calc(${pct(bottom + height)} + 2px)` }}>
                  {text}
                </span>
              )}
              {next && <span className="tv-wf-link" style={{ bottom: pct(clamp((out / top) * 100, 0, 100)) }} />}
            </div>
            <div className="tv-wf-label">{s.label}</div>
          </div>
        );
      })}
    </div>
  );
}

// ---------- Ratio ----------

function Ratio({ visual }: { visual: Extract<Visual, { kind: 'ratio' }> }) {
  const { op, a, b, result } = visual;
  if (op === '×') return <Area a={a} b={b} result={result} />;
  return (
    <div className="tv-ratio">
      <div className="tv-frac">
        <Operand2 operand={a} className="tv-bar-a" />
        <div className="tv-frac-line" />
        <Operand2 operand={b} className="tv-bar-b" />
      </div>
      <div className="tv-eq">=</div>
      <Chip label={result.label} value={result.value} />
    </div>
  );
}

function Operand2({ operand, className }: { operand: Operand; className: string }) {
  return (
    <div className="tv-op">
      <div className="tv-op-text">
        <span className="tv-op-label">{operand.label}</span>
        <span className="tv-op-value">{operand.value}</span>
      </div>
      <div className={`tv-op-bar ${className}`} style={{ width: pct(clamp(operand.weight, 0.08, 1) * 100) }} />
    </div>
  );
}

function Chip({ label, value }: { label: string; value: string }) {
  return (
    <div className="tv-chip">
      <span className="tv-chip-label">{label}</span>
      <span className="tv-chip-value">{value}</span>
    </div>
  );
}

function Area({ a, b, result }: { a: Operand; b: Operand; result: { label: string; value: string } }) {
  const w = clamp(a.weight, 0.45, 1) * 100;
  const h = clamp(b.weight, 0.45, 1) * 100;
  return (
    <div className="tv-area">
      <div className="tv-area-side" style={{ height: '100%' }}>
        <div className="tv-area-b" style={{ height: pct(h) }}>
          <span className="tv-op-label">{b.label}</span>
          <span className="tv-op-value">{b.value}</span>
        </div>
      </div>
      <div className="tv-area-stage">
        <div className="tv-area-rect" style={{ width: pct(w), height: pct(h) }}>
          <Chip label={result.label} value={result.value} />
        </div>
      </div>
      <div className="tv-area-corner" />
      <div className="tv-area-foot">
        <div className="tv-area-a" style={{ width: pct(w) }}>
          <span className="tv-op-label">{a.label}</span>
          <span className="tv-op-value">{a.value}</span>
        </div>
      </div>
    </div>
  );
}

// ---------- Scale ----------

function fmt(n: number, unit?: string) {
  const text = Number.isInteger(n) ? String(n) : String(+n.toFixed(2));
  if (!unit) return text;
  return /^[A-Za-z]{2,}/.test(unit) ? `${text} ${unit}` : `${text}${unit}`;
}

function Scale({ visual }: { visual: Extract<Visual, { kind: 'scale' }> }) {
  const { zones, min, max, marker, unit } = visual;
  const span = max - min || 1;
  const cell = (z: (typeof zones)[number]): CSSProperties => ({ flex: `${Math.max(z.to - z.from, 0)} 1 0` });
  const markerAt = marker ? clamp((marker.value - min) / span, 0, 1) : 0;
  const markerEdge = markerAt < 0.18 ? 'start' : markerAt > 0.82 ? 'end' : 'mid';
  return (
    <div className="tv-scale">
      <div className="tv-scale-row tv-scale-marker-row">
        {zones.map((z, i) => {
          const inZone =
            marker && (marker.value >= z.from && (marker.value < z.to || (i === zones.length - 1 && marker.value <= z.to)));
          const f = inZone ? clamp((marker.value - z.from) / (z.to - z.from || 1), 0, 1) : 0;
          return (
            <div key={i} className="tv-scale-cell" style={cell(z)}>
              {inZone && marker && (
                <div className={`tv-marker tv-marker-${markerEdge}`} style={{ left: pct(f * 100) }}>
                  <span className="tv-marker-label">{marker.label}</span>
                  <span className="tv-marker-tri" />
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div className="tv-scale-row tv-scale-bars">
        {zones.map((z, i) => (
          <div key={i} className={`tv-scale-cell tv-zone tv-zone-${z.tone}`} style={cell(z)} />
        ))}
      </div>
      <div className="tv-scale-row tv-scale-ticks">
        {zones.map((z, i) => (
          <div key={i} className="tv-scale-cell" style={cell(z)}>
            <span className={`tv-tick ${i === 0 ? 'tv-tick-first' : ''}`}>{fmt(z.from, unit)}</span>
            {i === zones.length - 1 && <span className="tv-tick tv-tick-last">{fmt(z.to, unit)}</span>}
          </div>
        ))}
      </div>
      <div className="tv-scale-row tv-scale-names">
        {zones.map((z, i) => (
          <div key={i} className="tv-scale-cell" style={cell(z)}>
            <span className="tv-zone-name">{z.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------- Stack ----------

function Stack({ visual }: { visual: Extract<Visual, { kind: 'stack' }> }) {
  return (
    <div className="tv-stack">
      <StackCol col={visual.left} />
      <div className="tv-stack-eq">=</div>
      <StackCol col={visual.right} />
    </div>
  );
}

function StackCol({ col }: { col: Extract<Visual, { kind: 'stack' }>['left'] }) {
  return (
    <div className="tv-col">
      <div className="tv-col-title">{col.title}</div>
      <div className="tv-col-parts">
        {col.parts.map((p, i) => (
          <div key={i} className={`tv-part tv-part-${Math.min(i, 3)}`} style={{ flex: `${p.value} 1 0` }}>
            <span className="tv-part-label">{p.label}</span>
            <span className="tv-part-value">{p.display ?? p.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------- Line ----------

const LINE_PAD = 0.14;

/** Catmull-Rom spline through the points, as an SVG path in a 0..100 box. */
function smoothPath(pts: [number, number][]): string {
  if (pts.length < 2) return '';
  let d = `M${pts[0][0].toFixed(2)},${pts[0][1].toFixed(2)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${c1[0].toFixed(2)},${c1[1].toFixed(2)} ${c2[0].toFixed(2)},${c2[1].toFixed(2)} ${p2[0].toFixed(2)},${p2[1].toFixed(2)}`;
  }
  return d;
}

function Line({ visual }: { visual: Extract<Visual, { kind: 'line' }> }) {
  const { series, markers, xLabels } = visual;
  const all = series.flatMap((s) => s.points);
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  const range = hi - lo || 1;
  // y in percent from the top of the plot (0 = top).
  const yOf = (v: number) => (1 - (LINE_PAD + ((v - lo) / range) * (1 - 2 * LINE_PAD))) * 100;
  const xOf = (i: number, n: number) => (n > 1 ? (i / (n - 1)) * 100 : 50);
  const lines = series.map((s) => s.points.map((v, i): [number, number] => [xOf(i, s.points.length), yOf(v)]));

  // End labels: keep at least ~30px (about 27% of a 110px plot) apart.
  const order = series.map((_, i) => i).sort((p, q) => lines[p][lines[p].length - 1][1] - lines[q][lines[q].length - 1][1]);
  const labelY: Record<number, number> = {};
  let prev = -Infinity;
  for (const i of order) {
    const y = Math.max(lines[i][lines[i].length - 1][1], prev + 27);
    labelY[i] = y;
    prev = y;
  }
  const over = Math.max(0, ...Object.values(labelY)) - 88;
  if (over > 0) for (const k of Object.keys(labelY)) labelY[+k] -= over;

  return (
    <div className="tv-line">
      <div className="tv-line-chart">
        <div className="tv-line-plot">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" focusable="false">
            <line className="tv-line-base" x1="0" y1="99.5" x2="100" y2="99.5" vectorEffect="non-scaling-stroke" />
            {series.map((s, i) => (
              <path
                key={i}
                className={`tv-path tv-path-${s.tone}`}
                d={smoothPath(lines[i])}
                vectorEffect="non-scaling-stroke"
              />
            ))}
          </svg>
          {series.map((s, i) => {
            const end = lines[i][lines[i].length - 1];
            return <span key={i} className={`tv-dot tv-dot-${s.tone}`} style={{ left: pct(end[0]), top: pct(end[1]) }} />;
          })}
          {markers?.map((m, i) => {
            const pts = lines[m.series];
            const p = pts?.[m.index];
            if (!p) return null;
            const below = p[1] < 34;
            const edge = p[0] < 18 ? 'start' : p[0] > 82 ? 'end' : 'mid';
            return (
              <div
                key={i}
                className={`tv-mk tv-mk-${below ? 'below' : 'above'} tv-mk-${edge}`}
                style={{ left: pct(p[0]), top: pct(p[1]) }}
              >
                <span className="tv-mk-dot" />
                <span className="tv-mk-label">{m.label}</span>
              </div>
            );
          })}
        </div>
        <div className="tv-line-ends">
          {series.map((s, i) => (
            <span key={i} className={`tv-end tv-end-${s.tone}`} style={{ top: pct(labelY[i]) }}>
              {s.label}
            </span>
          ))}
        </div>
      </div>
      {xLabels && (
        <div className="tv-line-x">
          <span>{xLabels[0]}</span>
          <span>{xLabels[1]}</span>
        </div>
      )}
    </div>
  );
}
