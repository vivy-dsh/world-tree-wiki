// Included in both browser entries by engine/assets.mjs.
namespace TreeSpace {
  type Page = { id: string; title: string; edges: string[] }
  const key = 'world-tree.graph.mode'
  export function preferred() {
    try {
      return localStorage.getItem(key) !== 'flat'
    } catch {
      return true
    }
  }
  export function remember(space: boolean) {
    try {
      localStorage.setItem(key, space ? 'space' : 'flat')
    } catch {}
  }
  export function layout(pages: Page[], active: string) {
    const hub = pages.find((p) => p.id === active) ?? pages[0]
    const rest = pages.filter((p) => p !== hub)
    const nodes = [hub, ...rest].map((p, i) => {
      // Golden-angle shell with staggered radii. The selected page anchors the camera.
      const y = i ? 1 - (2 * i - 1) / rest.length : 0
      const r = i ? Math.sqrt(1 - y * y) : 0
      const a = i * 2.39996323 + 0.7,
        scale = 0.82 + 0.18 * Math.sin(i * 4)
      return { p, x: scale * r * Math.cos(a), y: scale * y, z: scale * r * Math.sin(a), degree: 0 }
    })
    const index = new Map(nodes.map((n, i) => [n.p.id, i]))
    const edges: number[][] = []
    const seen = new Set<number>()
    nodes.forEach(({ p }, i) => {
      for (const id of p.edges) {
        const j = index.get(id)
        if (j === undefined || i === j) continue
        const pair = Math.min(i, j) * nodes.length + Math.max(i, j)
        if (seen.has(pair)) continue
        seen.add(pair)
        edges.push([i, j])
        nodes[i].degree++
        nodes[j].degree++
      }
    })
    return { nodes, edges }
  }
  export function mount(host: HTMLElement, pages: Page[], active: string, open: (id: string) => void) {
    const { nodes, edges } = layout(pages, active)
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')!
    canvas.tabIndex = 0
    canvas.setAttribute(
      'aria-label',
      '立体关系网，方向键旋转，加减键缩放，左右方括号切换节点，回车打开，Home 复位',
    )
    const bar = document.createElement('div')
    bar.className = 'wt-camera'
    const status = document.createElement('span')
    status.setAttribute('aria-live', 'polite')
    let yaw = 0,
      pitch = 0,
      zoom = 1,
      hot = -1,
      w = 0,
      h = 0
    function project() {
      const cy = Math.cos(yaw),
        sy = Math.sin(yaw),
        cx = Math.cos(pitch),
        sx = Math.sin(pitch)
      const size = Math.min(w * 0.41, h * 0.42) * zoom
      return nodes.map(({ x, y, z, p, degree }, i) => {
        const u = x * cy - z * sy,
          v = x * sy + z * cy
        const depth = y * sx + v * cx,
          k = 3 / (3 - depth)
        return {
          x: w / 2 + size * k * u,
          y: h / 2 + size * k * (y * cx - v * sx),
          depth,
          k,
          i,
          p,
          r: i === 0 ? 10 : k * (4.6 + Math.min(3, degree * 0.6)),
        }
      })
    }
    let points = project()
    const tau = 2 * Math.PI
    function dot(x: number, y: number, r: number, fill: string | CanvasGradient) {
      ctx.beginPath()
      ctx.arc(x, y, r, 0, tau)
      ctx.fillStyle = fill
      ctx.fill()
    }
    function draw() {
      points = project()
      const order = points.slice().sort((a, b) => a.depth - b.depth)
      const bg = ctx.createRadialGradient(w * 0.5, h * 0.47, 0, w * 0.5, h * 0.5, Math.max(w, h) * 0.69)
      bg.addColorStop(0, '#193458')
      bg.addColorStop(0.65, '#101c38')
      bg.addColorStop(1, '#080e20')
      ctx.fillStyle = bg
      ctx.fillRect(0, 0, w, h)
      for (let i = 1; i < 180; i++)
        dot(((i * 0.61803) % 1) * w, ((i * i * 0.317) % 1) * h, i % 4 === 0 ? 0.95 : 0.55, '#bbdcff55')
      const near = new Set<number>()
      for (const [i, j] of edges) {
        const a = points[i],
          b = points[j],
          lit = hot === i || hot === j
        if (lit) near.add(i === hot ? j : i)
        ctx.strokeStyle = lit
          ? '#9bf5ff'
          : hot >= 0
            ? '#7896cc33'
            : i === 0 || j === 0
              ? '#89e8ff99'
              : '#9ebaff65'
        ctx.lineWidth = lit ? 2 : (a.k + b.k) * 0.6
        ctx.beginPath()
        ctx.moveTo(a.x, a.y)
        ctx.lineTo(b.x, b.y)
        ctx.stroke()
      }
      for (const { i, x, y, r, k, depth } of order) {
        const color = !i
          ? '#ffba73'
          : near.has(i) || hot === i
            ? '#b1ffff'
            : depth < -0.2
              ? '#a59aff'
              : '#55ddea'
        ctx.globalAlpha = hot === i || !i || near.has(i) ? 1 : hot >= 0 ? 0.45 : Math.min(1, k * 0.92)
        const glow = ctx.createRadialGradient(x, y, 0, x, y, r * 4)
        glow.addColorStop(0, color + '99')
        glow.addColorStop(1, color + '00')
        dot(x, y, r * 4, glow)
        const ball = ctx.createRadialGradient(x - r * 0.34, y - r * 0.4, 0, x, y, r)
        ball.addColorStop(0, 'white')
        ball.addColorStop(0.5, color)
        ball.addColorStop(1, color + '88')
        dot(x, y, r, ball)
        if (i === hot || !i) {
          ctx.strokeStyle = color
          ctx.lineWidth = 1
          ctx.beginPath()
          ctx.arc(x, y, r + 5, 0, tau)
          ctx.stroke()
        }
      }
      ctx.globalAlpha = 1
      const occupied = points.map((p) => [p.x - p.r - 2, p.y - p.r - 2, p.x + p.r + 2, p.y + p.r + 2])
      const priority = (i: number) => (hot === i ? 4 : !i ? 3 : near.has(i) ? 2 : 0)
      order.reverse().sort((a, b) => priority(b.i) - priority(a.i))
      for (const { i, p, x, y, r, depth } of order) {
        if (x < 0 || x > w || y < 0 || y > h) continue
        ctx.font = (priority(i) ? '600 13' : '12') + 'px "Segoe UI","Microsoft YaHei",sans-serif'
        const chars = Array.from(p.title)
        const max = Math.min(i === hot ? 260 : 130, w - 30)
        let label = chars.slice(0, 36).join('')
        while (label.length && ctx.measureText(label).width > max)
          label = Array.from(label).slice(0, -1).join('')
        if (label !== p.title) label += '…'
        const width = ctx.measureText(label).width + 12
        const left = Math.max(3, Math.min(w - width - 3, x - width / 2))
        const top = [y + r + 7, y - r - 28].find(
          (t) =>
            t >= 2 &&
            t < h - 23 &&
            !occupied.some(([a, b, c, d]) => left < c && left + width > a && t < d && t + 21 > b),
        )
        if (top === undefined && i !== hot && i !== 0) continue
        const t = top ?? Math.max(2, Math.min(h - 24, y + r + 7))
        occupied.push([left, t, left + width, t + 21])
        ctx.fillStyle = i === hot ? '#286585' : '#091329d9'
        ctx.beginPath()
        ctx.roundRect(left, t, width, 21, 6)
        ctx.fill()
        ctx.fillStyle = !i ? '#ffd8a6' : priority(i) || depth >= 0 ? '#ecfaff' : '#b3c5e3'
        ctx.fillText(label, left + 6, t + 15)
      }
    }
    function select(i: number) {
      if (hot === i) return
      hot = i
      canvas.style.cursor = i < 0 ? 'grab' : 'pointer'
      status.textContent = i < 0 ? '拖动旋转 · 滚轮缩放 · 点击打开' : nodes[i].p.title
      draw()
    }
    function hit(e: PointerEvent) {
      const b = canvas.getBoundingClientRect()
      return (
        points
          .filter(
            (p) => Math.hypot(p.x - e.clientX + b.left, p.y - e.clientY + b.top) < Math.max(13, p.r + 5),
          )
          .sort((a, b) => b.depth - a.depth)[0]?.i ?? -1
      )
    }
    function scale(f: number) {
      zoom = Math.min(3, Math.max(0.55, zoom * f))
      draw()
    }
    function reset() {
      yaw = pitch = 0
      zoom = 1
      select(-1)
      draw()
    }
    let drag: { id: number; x: number; y: number; moved: boolean } | undefined
    canvas.onpointerdown = (e) => {
      if (e.button || drag) return
      canvas.setPointerCapture(e.pointerId)
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false }
    }
    canvas.onpointermove = (e) => {
      if (!drag) return select(hit(e))
      if (e.pointerId !== drag.id) return
      const dx = e.clientX - drag.x,
        dy = e.clientY - drag.y
      if (!drag.moved && Math.hypot(dx, dy) < 4) return
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: true }
      select(-1)
      yaw += dx * 0.009
      pitch += dy * 0.009
      draw()
    }
    canvas.onpointerup = (e) => {
      if (drag?.id !== e.pointerId) return
      const i = drag.moved ? -1 : hit(e)
      drag = undefined
      if (i >= 0) open(nodes[i].p.id)
    }
    canvas.onlostpointercapture = (e) => {
      if (drag?.id === e.pointerId) drag = undefined
    }
    canvas.onpointerleave = () => select(-1)
    canvas.onwheel = (e) => {
      if (e.ctrlKey) return
      e.preventDefault()
      scale(Math.exp(-e.deltaY * 0.001))
    }
    canvas.onkeydown = (e) => {
      switch (e.key) {
        case 'ArrowLeft':
          yaw -= 0.15
          break
        case 'ArrowRight':
          yaw += 0.15
          break
        case 'ArrowUp':
          pitch -= 0.15
          break
        case 'ArrowDown':
          pitch += 0.15
          break
        case '+':
        case '=':
          scale(1.2)
          break
        case '-':
          scale(1 / 1.2)
          break
        case 'Home':
          reset()
          break
        case ']':
          select((hot + 1) % nodes.length)
          break
        case '[':
          select(hot <= 0 ? nodes.length - 1 : hot - 1)
          break
        case 'Enter':
          open(nodes[Math.max(0, hot)].p.id)
          break
        default:
          return
      }
      e.preventDefault()
      draw()
    }
    status.textContent = '拖动旋转 · 滚轮缩放 · 点击打开'
    bar.append(status)
    function control(text: string, label: string, click: () => void) {
      const b = document.createElement('button')
      b.type = 'button'
      b.textContent = text
      b.title = label
      b.setAttribute('aria-label', label)
      b.onclick = click
      bar.append(b)
    }
    control('−', '缩小图谱', () => scale(1 / 1.2))
    control('+', '放大图谱', () => scale(1.2))
    control('复位', '复位视角', reset)
    host.replaceChildren(canvas, bar)
    const observer = new ResizeObserver(() => {
      w = canvas.clientWidth
      h = canvas.clientHeight
      if (!w || !h) return
      const ratio = Math.min(devicePixelRatio, 2)
      canvas.width = w * ratio
      canvas.height = h * ratio
      ctx.scale(ratio, ratio)
      draw()
    })
    observer.observe(canvas)
    return () => observer.disconnect()
  }
}
