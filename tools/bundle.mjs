// Builds dist/75hard-preview.html: the whole app in one self-contained file
// (no service worker, no external files except Google Fonts). Usage: node tools/bundle.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const app = f => readFileSync(join(root, 'app', f), 'utf8');
const icon = 'data:image/svg+xml;base64,' + Buffer.from(app('icon.svg')).toString('base64');
const safe = s => s.replace(/<\/script/gi, '<\\/script');
let html = app('index.html')
  .replace(/<link rel="manifest"[^>]*>\n/, '')
  .replace(/<link rel="apple-touch-icon"[^>]*>\n/, '')
  .replace('href="icon.svg"', `href="${icon}"`)
  .replace('<title>75 HARD</title>', '<title>75 HARD</title>\n<meta name="claude:search" content="A dark, mobile-first daily tracker for the 75 Hard fitness challenge. Check off two workouts, a gallon of water, reading, diet and a progress photo each day, run guided workouts and stretch timers, browse recipes and a grocery list, and see a 75-day progress board with charts.">')
  .replace('<link rel="stylesheet" href="styles.css">', () => `<style>\n${app('styles.css')}\n</style>`)
  .replace('<script src="data.js"></script>', () => `<script>\n${safe(app('data.js'))}\n</script>`)
  .replace('<script src="app.js"></script>', () => `<script>\n${safe(app('app.js'))}\n</script>`)
  .replace(/<script>\s*if \('serviceWorker'[\s\S]*?<\/script>\n/, '');
mkdirSync(join(root, 'dist'), { recursive: true });
writeFileSync(join(root, 'dist', '75hard-preview.html'), html);
console.log('wrote dist/75hard-preview.html', html.length, 'bytes');
