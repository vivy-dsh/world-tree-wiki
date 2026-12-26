import { cpSync, copyFileSync, readFileSync, writeFileSync } from 'node:fs'
for (const f of ['index.html', 'style.css']) copyFileSync('web/' + f, 'dist/web/' + f)
cpSync('examples', 'dist/examples', { recursive: true })

cpSync('src/vault', 'dist/src/vault', { recursive: true, filter: (path) => !path.endsWith('ui.js') })
const spatial = ['vendor/weknora/communities', 'web/atlas', 'web/decisions', 'web/spatial']
  .map((f) => readFileSync('dist/' + f + '.js', 'utf8'))
  .join('\n')
const css = readFileSync('web/spatial.css', 'utf8')
for (const [path, prefix] of [
  ['dist/web/app.js', spatial],
  ['dist/web/style.css', css],
])
  writeFileSync(path, prefix + '\n' + readFileSync(path, 'utf8'))
const entry = 'dist/src/client.js'
const client = readFileSync(entry, 'utf8')
const vault = readFileSync('src/vault/ui.js', 'utf8')
writeFileSync(
  entry,
  '(function(){\n' + vault + '\n' + spatial + '\n' + client.replace('/* spatial */', css) + '\n})();\n',
)
