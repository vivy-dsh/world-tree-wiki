import { cpSync, copyFileSync, readFileSync, writeFileSync } from 'node:fs'
for (const f of ['index.html', 'style.css']) copyFileSync('web/' + f, 'dist/web/' + f)
cpSync('examples', 'dist/examples', { recursive: true })

cpSync('src/vault', 'dist/src/vault', { recursive: true, filter: (path) => !path.endsWith('ui.js') })
const entry = 'dist/src/client.js'
const client = readFileSync(entry, 'utf8')
const vault = readFileSync('src/vault/ui.js', 'utf8')
writeFileSync(entry, '(function(){\n' + vault + '\n' + client + '\n})();\n')
