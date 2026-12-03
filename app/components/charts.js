// Implements: FR-REV-03, FR-HLTH-03
// Tiny SVG chart helpers. No dependencies; render inline SVG strings.

export function lineChart({ data = [], width = 320, height = 120, color = 'var(--accent)', label = '' } = {}) {
  if (!data.length) return '';
  const max = Math.max(...data.map((d) => Number(d.value) || 0), 1);
  const min = Math.min(...data.map((d) => Number(d.value) || 0), 0);
  const range = max - min || 1;
  const step = width / Math.max(data.length - 1, 1);
  const points = data.map((d, i) => {
    const x = i * step;
    const y = height - ((Number(d.value) || 0) - min) / range * (height - 8) - 4;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');
  const area = `0,${height} ` + points + ` ${width},${height}`;
  const labels = data.map((d, i) => {
    if (i % Math.ceil(data.length / 6) !== 0 && i !== data.length - 1) return '';
    const x = i * step;
    return `<text x="${x}" y="${height + 12}" font-size="9" fill="var(--muted)" text-anchor="middle">${escape(d.label)}</text>`;
  }).join('');
  return `<svg viewBox="0 0 ${width} ${height + 18}" width="100%" height="${height + 18}" role="img" aria-label="${escape(label)}">
    <defs>
      <linearGradient id="lc-grad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${color}" stop-opacity="0.35"/>
        <stop offset="100%" stop-color="${color}" stop-opacity="0"/>
      </linearGradient>
    </defs>
    <polygon points="${area}" fill="url(#lc-grad)"/>
    <polyline points="${points}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    ${data.map((d, i) => {
      const x = i * step;
      const y = height - ((Number(d.value) || 0) - min) / range * (height - 8) - 4;
      return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.5" fill="${color}"/>`;
    }).join('')}
    ${labels}
  </svg>`;
}

export function barChart({ data = [], width = 320, height = 120, color = 'var(--accent)', label = '' } = {}) {
  if (!data.length) return '';
  const max = Math.max(...data.map((d) => Number(d.value) || 0), 1);
  const barW = Math.max(4, (width / data.length) * 0.6);
  const gap = (width / data.length);
  const bars = data.map((d, i) => {
    const h = ((Number(d.value) || 0) / max) * (height - 10);
    const x = i * gap + (gap - barW) / 2;
    const y = height - h;
    return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(2, h).toFixed(1)}" rx="3" fill="${d.color || color}" opacity="0.9">
      <title>${escape(d.label)}: ${d.value}</title>
    </rect>
    <text x="${(x + barW / 2).toFixed(1)}" y="${height + 12}" font-size="9" fill="var(--muted)" text-anchor="middle">${escape(String(d.label).slice(0, 6))}</text>`;
  }).join('');
  return `<svg viewBox="0 0 ${width} ${height + 18}" width="100%" height="${height + 18}" role="img" aria-label="${escape(label)}">${bars}</svg>`;
}

function escape(value) {
  return String(value ?? '').replace(/[&<>\"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}