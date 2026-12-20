// Generates the original product illustrations (simple flat SVG drawings) used by the demo catalog.
// Run with "npm run images". Output: public/images/products/*.svg and public/images/logo.svg
const fs = require('node:fs');
const path = require('node:path');

const OUT = path.join(__dirname, '..', 'public', 'images', 'products');
fs.mkdirSync(OUT, { recursive: true });

const CREAM = '#f3ede1';
const INK = '#1f3d2b';

function frame(content, background = CREAM) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" width="800" height="800">
  <rect width="800" height="800" fill="${background}"/>
  <ellipse cx="400" cy="690" rx="250" ry="26" fill="#000" opacity="0.08"/>
${content}
</svg>
`;
}

// ---------- Notebooks ----------
function notebook({ cover, band, pattern, label, width = 380, height = 500, spiral = false }) {
  const x = 400 - width / 2;
  const y = 380 - height / 2;
  const page = { x: x + 70, y: y + 70, w: width - 120, h: height - 160 };
  let lines = '';
  if (pattern === 'ruled') {
    for (let ly = page.y + 30; ly < page.y + page.h; ly += 30) lines += `<line x1="${page.x}" y1="${ly}" x2="${page.x + page.w}" y2="${ly}" stroke="#9fb3c8" stroke-width="3"/>`;
    lines += `<line x1="${page.x + 40}" y1="${page.y}" x2="${page.x + 40}" y2="${page.y + page.h}" stroke="#d98c8c" stroke-width="3"/>`;
  } else if (pattern === 'grid') {
    for (let gx = page.x; gx <= page.x + page.w; gx += 24) lines += `<line x1="${gx}" y1="${page.y}" x2="${gx}" y2="${page.y + page.h}" stroke="#b7c6b3" stroke-width="2"/>`;
    for (let gy = page.y; gy <= page.y + page.h; gy += 24) lines += `<line x1="${page.x}" y1="${gy}" x2="${page.x + page.w}" y2="${gy}" stroke="#b7c6b3" stroke-width="2"/>`;
  } else if (pattern === 'dotted') {
    for (let dx = page.x + 12; dx < page.x + page.w; dx += 26) for (let dy = page.y + 12; dy < page.y + page.h; dy += 26) lines += `<circle cx="${dx}" cy="${dy}" r="2.6" fill="#a9a08f"/>`;
  }
  const coverPage = pattern
    ? `<rect x="${page.x}" y="${page.y}" width="${page.w}" height="${page.h}" rx="6" fill="#fffdf8"/>${lines}`
    : `<rect x="${x + 90}" y="${y + 120}" width="${width - 160}" height="90" rx="8" fill="#fffdf8" opacity="0.92"/>
       <text x="${400 + 10}" y="${y + 178}" font-family="Georgia, serif" font-size="44" text-anchor="middle" fill="${INK}">${label}</text>`;
  let rings = '';
  if (spiral) {
    for (let ry = y + 30; ry < y + height - 20; ry += 36) rings += `<rect x="${x - 18}" y="${ry}" width="48" height="12" rx="6" fill="#8d8d8d"/><rect x="${x - 18}" y="${ry}" width="48" height="5" rx="2.5" fill="#cfcfcf"/>`;
  }
  return frame(`
  <rect x="${x + 14}" y="${y + 12}" width="${width}" height="${height}" rx="18" fill="#e4dccb"/>
  <rect x="${x}" y="${y}" width="${width}" height="${height}" rx="18" fill="${cover}"/>
  ${spiral ? '' : `<rect x="${x}" y="${y}" width="44" height="${height}" rx="14" fill="${band}"/>`}
  ${band && !spiral ? `<rect x="${x + width - 70}" y="${y}" width="16" height="${height}" fill="${band}" opacity="0.85"/>` : ''}
  ${coverPage}
  ${rings}`);
}

// ---------- Writing supplies ----------
function pen({ body, accent, label }) {
  return frame(`
  <g transform="rotate(-35 400 400)">
    <rect x="160" y="370" width="420" height="60" rx="26" fill="${body}"/>
    <rect x="200" y="378" width="260" height="10" rx="5" fill="#ffffff" opacity="0.25"/>
    <rect x="470" y="366" width="90" height="68" rx="20" fill="#2f2f2f"/>
    <polygon points="160,374 100,400 160,426" fill="#c9c9c9"/>
    <circle cx="98" cy="400" r="6" fill="${accent}"/>
    <rect x="560" y="380" width="70" height="40" rx="16" fill="${accent}"/>
    <rect x="300" y="346" width="230" height="16" rx="8" fill="#bfbfbf"/>
  </g>
  <text x="400" y="760" font-family="Georgia, serif" font-size="34" text-anchor="middle" fill="${INK}" opacity="0.7">${label}</text>`);
}

function pencil() {
  return frame(`
  <g transform="rotate(-35 400 400)">
    <rect x="200" y="368" width="380" height="64" fill="#f2c14e"/>
    <rect x="200" y="368" width="380" height="20" fill="#f7d27a"/>
    <rect x="200" y="412" width="380" height="20" fill="#d9a32e"/>
    <polygon points="200,368 120,400 200,432" fill="#e8c9a0"/>
    <polygon points="146,390 120,400 146,410" fill="#3b3b3b"/>
    <rect x="580" y="364" width="44" height="72" fill="#b9b9b9"/>
    <rect x="588" y="364" width="6" height="72" fill="#8f8f8f"/><rect x="606" y="364" width="6" height="72" fill="#8f8f8f"/>
    <rect x="624" y="366" width="52" height="68" rx="14" fill="#e88a8a"/>
    <text x="400" y="408" font-family="Arial, sans-serif" font-size="22" font-weight="bold" fill="#5a3d0a">HB</text>
  </g>`);
}

function highlighter() {
  return frame(`
  <g transform="rotate(-35 400 400)">
    <rect x="190" y="350" width="400" height="100" rx="30" fill="#f4e04d"/>
    <rect x="220" y="362" width="300" height="16" rx="8" fill="#ffffff" opacity="0.35"/>
    <rect x="520" y="344" width="110" height="112" rx="26" fill="#2f2f2f"/>
    <polygon points="190,368 130,384 130,416 190,432" fill="#e0ca2f"/>
    <polygon points="130,384 104,394 104,406 130,416" fill="#fff36b"/>
  </g>
  <path d="M120 700 C 260 660, 420 720, 600 680" stroke="#fff36b" stroke-width="38" fill="none" stroke-linecap="round" opacity="0.85"/>`);
}

function fountainPen() {
  return frame(`
  <g transform="rotate(-35 400 400)">
    <rect x="220" y="364" width="360" height="72" rx="30" fill="#1f3d2b"/>
    <rect x="250" y="374" width="250" height="12" rx="6" fill="#ffffff" opacity="0.2"/>
    <rect x="420" y="360" width="16" height="80" fill="#c8a24a"/>
    <rect x="560" y="370" width="70" height="60" rx="24" fill="#1f3d2b"/>
    <rect x="450" y="340" width="150" height="14" rx="7" fill="#c8a24a"/>
    <rect x="190" y="374" width="40" height="52" rx="10" fill="#2b2b2b"/>
    <path d="M190 380 L110 400 L190 420 Z" fill="#d9b85c"/>
    <line x1="180" y1="400" x2="116" y2="400" stroke="#7a5d1a" stroke-width="3"/>
    <circle cx="170" cy="400" r="5" fill="#7a5d1a"/>
  </g>`);
}

// ---------- Planners ----------
function planner({ cover, accent, label, layout }) {
  const x = 210, y = 140, w = 380, h = 500;
  let inner = '';
  const px = x + 50, py = y + 150, pw = w - 100, ph = h - 210;
  if (layout === 'daily') {
    for (let i = 0; i < 7; i++) inner += `<text x="${px + 8}" y="${py + 30 + i * 38}" font-family="Arial" font-size="16" fill="#8a8170">${8 + i * 2}:00</text><line x1="${px + 70}" y1="${py + 26 + i * 38}" x2="${px + pw - 10}" y2="${py + 26 + i * 38}" stroke="#cfc6b4" stroke-width="2"/>`;
  } else if (layout === 'weekly') {
    for (let i = 0; i < 7; i++) inner += `<rect x="${px + 6}" y="${py + 6 + i * 40}" width="${pw - 12}" height="34" rx="5" fill="${i % 2 ? '#f6f1e6' : '#ece4d3'}"/><text x="${px + 16}" y="${py + 29 + i * 40}" font-family="Arial" font-size="15" fill="#6d6555">${['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'][i]}</text>`;
  } else if (layout === 'monthly' || layout === 'academic') {
    const cell = (pw - 12) / 7;
    for (let r = 0; r < 5; r++) for (let c = 0; c < 7; c++) {
      const marked = layout === 'academic' && ((r === 2 && c === 3) || (r === 4 && c === 1));
      inner += `<rect x="${px + 6 + c * cell}" y="${py + 10 + r * 54}" width="${cell - 4}" height="50" rx="4" fill="${marked ? accent : '#efe8da'}"/>`;
    }
  } else {
    inner += `<circle cx="${px + pw / 2}" cy="${py + 100}" r="70" fill="none" stroke="${accent}" stroke-width="8"/>`;
    inner += `<path d="M${px + pw / 2 - 30} ${py + 100} l22 22 l42 -48" stroke="${accent}" stroke-width="10" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
    for (let i = 0; i < 3; i++) inner += `<line x1="${px + 20}" y1="${py + 210 + i * 26}" x2="${px + pw - 20}" y2="${py + 210 + i * 26}" stroke="#cfc6b4" stroke-width="3"/>`;
  }
  return frame(`
  <rect x="${x + 14}" y="${y + 12}" width="${w}" height="${h}" rx="22" fill="#e4dccb"/>
  <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="22" fill="${cover}"/>
  <rect x="${x + 30}" y="${y + 30}" width="${w - 60}" height="${h - 60}" rx="12" fill="#fffdf8"/>
  <rect x="${x + 30}" y="${y + 30}" width="${w - 60}" height="96" rx="12" fill="${accent}"/>
  <text x="400" y="${y + 92}" font-family="Georgia, serif" font-size="40" text-anchor="middle" fill="#fffdf8">${label}</text>
  ${inner}
  <rect x="${x + w - 90}" y="${y + h - 6}" width="22" height="70" fill="#b5503c"/>
  <polygon points="${x + w - 90},${y + h + 64} ${x + w - 79},${y + h + 50} ${x + w - 68},${y + h + 64}" fill="${CREAM}"/>`);
}

const images = {
  'a4-notebook.svg': notebook({ cover: '#2f5d46', band: '#1f3d2b', label: 'A4', width: 400, height: 520 }),
  'a5-notebook.svg': notebook({ cover: '#c97b5a', band: '#9c5a3f', label: 'A5', width: 320, height: 440 }),
  'ruled-notebook.svg': notebook({ cover: '#3e5c7a', band: '#2a4058', pattern: 'ruled' }),
  'graph-notebook.svg': notebook({ cover: '#6b8f71', band: '#4d6b52', pattern: 'grid' }),
  'spiral-notebook.svg': notebook({ cover: '#d9a441', pattern: 'dotted', spiral: true }),
  'blue-ballpoint-pen.svg': pen({ body: '#2c5ea8', accent: '#1d3f73', label: 'blue ink' }),
  'black-ballpoint-pen.svg': pen({ body: '#2a2a2a', accent: '#555555', label: 'black ink' }),
  'hb-pencil.svg': pencil(),
  'highlighter.svg': highlighter(),
  'fountain-pen.svg': fountainPen(),
  'daily-planner.svg': planner({ cover: '#1f3d2b', accent: '#2f5d46', label: 'Daily', layout: 'daily' }),
  'weekly-planner.svg': planner({ cover: '#8c5a7a', accent: '#a86f93', label: 'Weekly', layout: 'weekly' }),
  'monthly-planner.svg': planner({ cover: '#3e5c7a', accent: '#557797', label: 'Monthly', layout: 'monthly' }),
  'academic-planner.svg': planner({ cover: '#7a3e3e', accent: '#a35454', label: 'Academic', layout: 'academic' }),
  'personal-planner.svg': planner({ cover: '#c7925a', accent: '#b0784a', label: 'Personal', layout: 'personal' }),
  // Default images for products imported without an image (A11)
  'default-notebooks.svg': notebook({ cover: '#9a8f7a', band: '#7a705d', label: 'Paperly' }),
  'default-writing-supplies.svg': pen({ body: '#6b8f71', accent: '#1f3d2b', label: 'Paperly' }),
  'default-planners.svg': planner({ cover: '#9a8f7a', accent: '#7a705d', label: 'Paperly', layout: 'personal' }),
};

for (const [name, svg] of Object.entries(images)) {
  fs.writeFileSync(path.join(OUT, name), svg);
}

// Logo: a folded paper sheet with a leaf-like fold, in the brand green
const logo = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
  <rect width="64" height="64" rx="14" fill="${INK}"/>
  <path d="M18 14 h20 l10 10 v26 a2 2 0 0 1 -2 2 h-28 a2 2 0 0 1 -2 -2 v-34 a2 2 0 0 1 2 -2z" fill="#f7f3ea"/>
  <path d="M38 14 v8 a2 2 0 0 0 2 2 h8z" fill="#c9b98f"/>
  <path d="M23 44 C 27 32, 35 28, 42 28 C 41 36, 35 43, 23 44z" fill="#2f5d46"/>
  <path d="M24 43 L 38 31" stroke="#f7f3ea" stroke-width="1.6" stroke-linecap="round"/>
</svg>
`;
fs.writeFileSync(path.join(__dirname, '..', 'public', 'images', 'logo.svg'), logo);
fs.writeFileSync(path.join(__dirname, '..', 'public', 'favicon.svg'), logo);
console.log(`Generated ${Object.keys(images).length} product images and the logo.`);
