const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const esbuild = require('esbuild');
const postcss = require(require.resolve('postcss', { paths: [path.dirname(require.resolve('tailwindcss'))] }));
const tailwind = require('tailwindcss');

async function build() {
  const modules = ['store', 'cloud', 'ui', 'mod1_wallet', 'mod2_cards', 'mod3_ledger', 'mod4_wealth', 'mod5_reports', 'app'];
  const source = modules.map(name => fs.readFileSync('js/' + name + '.js', 'utf8')).join('\n');
  fs.mkdirSync('assets', { recursive: true });
  await esbuild.build({
    stdin: { contents: "const React = require('react'); const ReactDOM = require('react-dom');\n" + source, loader: 'jsx', resolveDir: process.cwd() },
    bundle: true, minify: true, legalComments: 'eof', target: ['safari15', 'chrome96'],
    define: { 'process.env.NODE_ENV': '"production"' }, outfile: 'assets/wealth.js'
  });
  const config = {
    content: ['./index.html', './js/*.js'],
    theme: { extend: { colors: { obsidian: '#000000', surface: '#0B0B0D', card: '#141417', elevated: '#1C1C21' } } }
  };
  const result = await postcss([tailwind(config)]).process('@tailwind base; @tailwind components; @tailwind utilities;', { from: undefined });
  fs.writeFileSync('assets/wealth.css', result.css);
  const scheduler = require.resolve('scheduler/package.json', { paths: [path.dirname(require.resolve('react-dom'))] });
  const packages = ['react', 'react-dom', 'tailwindcss'].map(name => require.resolve(name + '/package.json')).concat(scheduler);
  const licenses = packages.map(file => {
    const dir = path.dirname(file);
    return require(file).name + '\n' + fs.readFileSync(path.join(dir, 'LICENSE'), 'utf8');
  });
  fs.writeFileSync('assets/licenses.txt', licenses.join('\n\n'));

  const html = fs.readFileSync('index.html', 'utf8').replace(/\r\n/g, '\n');
  const hashes = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
    .filter(([,attrs,script]) => !/\bsrc\s*=/i.test(attrs) && script.trim())
    .map(([, ,script]) => "'sha256-" + createHash('sha256').update(script).digest('base64') + "'");
  const policy = ["default-src 'self'", "script-src 'self' " + hashes.join(' '),
    "style-src 'self' 'unsafe-inline'", "img-src 'self' data:", "worker-src 'self'",
    "connect-src 'self' https://api.github.com https://gist.githubusercontent.com https://gist.github.com",
    "object-src 'none'", "base-uri 'self'", "form-action 'none'"].join('; ');
  const clean = html.replace(/^  <meta http-equiv="Content-Security-Policy"[^>]*>\n/m, '');
  const updated = clean.replace(/(<meta charset="[^"]+"\s*\/?>)/i, '$1\n  <meta http-equiv="Content-Security-Policy" content="' + policy + '" />');
  if (updated !== html) fs.writeFileSync('index.html', updated);
}
build().catch(error => { console.error(error); process.exitCode = 1; });
