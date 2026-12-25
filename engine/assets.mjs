import { cpSync, copyFileSync } from 'node:fs'
for (const f of ['index.html', 'style.css']) copyFileSync('web/' + f, 'dist/web/' + f)
cpSync('examples', 'dist/examples', { recursive: true })
