import { build } from 'esbuild'
import { readFileSync, writeFileSync } from 'node:fs'
const flags = Object.fromEntries(
  ['hk', 'jp', 'us', 'sg', 'de', 'gb', 'kr', 'nl', 'au'].map((country) => [
    country,
    'data:image/svg+xml;base64,' +
      readFileSync(
        'node_modules/flag-icons/flags/4x3/' + country + '.svg',
        'base64',
      ),
  ]),
)
const js = await build({
  entryPoints: ['app.js'],
  bundle: true,
  minify: true,
  write: false,
  define: { FLAGS: JSON.stringify(flags) },
  legalComments: 'inline',
})
const license = ['lucide/LICENSE', 'flag-icons/LICENSE', 'yaml/LICENSE']
  .map((path) => readFileSync('node_modules/' + path, 'utf8'))
  .join('\n')
writeFileSync(
  'Subdeck.html',
  `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; form-action 'none'">
<title>Subdeck · 订阅管理</title><style>${readFileSync('style.css', 'utf8').replaceAll('\r\n', '\n')}</style></head>
<body><div id="app"></div><dialog></dialog><div id="toast" role="status"></div>
<script>${js.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')}</script><!--${license.replaceAll('--', '–')}--></body></html>`,
)
