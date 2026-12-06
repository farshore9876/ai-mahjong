// Draw the game tiles on top of the matching 1024 × 1536 portrait.
const PortraitTiles = (() => {
  const CIRCLES = [
    [[1, 2]], [[0, 0], [2, 4]], [[0, 0], [1, 2], [2, 4]],
    [[0, 0], [2, 0], [0, 4], [2, 4]], [[0, 0], [2, 0], [1, 2], [0, 4], [2, 4]],
    [[0, 0], [2, 0], [0, 2], [2, 2], [0, 4], [2, 4]],
    [[0, 0], [1, 1], [2, 2], [0, 3], [2, 3], [0, 4], [2, 4]],
    [[0, 0], [2, 0], [0, 1], [2, 1], [0, 3], [2, 3], [0, 4], [2, 4]],
    [[0, 0], [1, 0], [2, 0], [0, 2], [1, 2], [2, 2], [0, 4], [1, 4], [2, 4]],
  ];
  const STICKS = [
    [[1, 2]], [[1, 0], [1, 4]], [[1, 0], [0, 4], [2, 4]],
    [[0, 0], [2, 0], [0, 4], [2, 4]],
    [[0, 0], [2, 0], [1, 2], [0, 4], [2, 4]],
    [[0, 0], [1, 0], [2, 0], [0, 4], [1, 4], [2, 4]],
    [[1, 0], [0, 2], [1, 2], [2, 2], [0, 4], [1, 4], [2, 4]],
    [[0, 0], [2, 0], [0, 1.3], [2, 1.3], [0, 2.7], [2, 2.7], [0, 4], [2, 4]],
    CIRCLES[8],
  ];
  const FONT = '"Microsoft YaHei", "Noto Serif SC", "Songti SC", serif';
  const INK = '#282725', GREEN = '#196043', RED = '#a93433', BLUE = '#234b80';
  function roundedRect(ctx, x, y, width, height, radius) {
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(x, y, width, height, radius);
      return;
    }
    const right = x + width, bottom = y + height;
    ctx.moveTo(x + radius, y);
    ctx.arcTo(right, y, right, bottom, radius);
    ctx.arcTo(right, bottom, x, bottom, radius);
    ctx.arcTo(x, bottom, x, y, radius);
    ctx.arcTo(x, y, right, y, radius);
    ctx.closePath();
  }
  function write(ctx, text, size, y, color) {
    ctx.font = `bold ${size}px ${FONT}`;
    ctx.fillStyle = color;
    ctx.fillText(text, 28, y, 43);
  }
  function mark(ctx, tile) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (tile < 9) {
      write(ctx, MJ.CN[tile], 26, 23, INK);
      write(ctx, '萬', 26, 49, RED);
    } else if (tile < 18) {
      const rank = tile - 8;
      const compact = rank >= 8;
      for (const [col, row] of STICKS[rank - 1]) {
        const x = 15 + col * 13, y = 16 + row * 10;
        const height = rank === 1 ? 17 : compact ? 5.4 : 8;
        ctx.strokeStyle = (rank === 5 && col === 1) || (rank === 7 && row === 0) ? RED : GREEN;
        ctx.lineWidth = rank === 1 ? 4.8 : 3.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x, y - height);
        ctx.lineTo(x, y + height);
        ctx.moveTo(x - 3.2, y - height * 0.62);
        ctx.lineTo(x + 3.2, y - height * 0.62);
        ctx.moveTo(x - 3.2, y + height * 0.62);
        ctx.lineTo(x + 3.2, y + height * 0.62);
        ctx.stroke();
      }
    } else if (tile < 27) {
      const rank = tile - 17;
      const radius = rank === 1 ? 14 : rank === 8 || rank === 7 ? 5.3 : 6;
      for (const [col, row] of CIRCLES[rank - 1]) {
        const x = 14 + col * 14, y = 15 + row * 10.5;
        ctx.strokeStyle = rank === 1 || (rank === 5 && col === 1) || (rank >= 7 && row > 2) ? RED
          : (rank === 2 && row === 0) || (rank === 3 && row === 0) ? BLUE : GREEN;
        ctx.lineWidth = rank === 1 ? 3.4 : 2.9;
        for (const r of [radius, radius * 0.4]) {
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    } else if (tile === 33) {
      ctx.strokeStyle = BLUE;
      ctx.lineWidth = 4;
      ctx.beginPath();
      roundedRect(ctx, 12, 15, 32, 43, 4);
      ctx.stroke();
    } else {
      write(ctx, ['東', '南', '西', '北', '中', '發'][tile - 27], 37, 36, tile === 31 ? RED : tile === 32 ? GREEN : INK);
    }
  }
  function vignette(ctx, quad, tile, winner = false) {
    const [ax, ay, bx, by, cx, cy, dx, dy] = quad;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.lineTo(cx, cy);
    ctx.lineTo(dx, dy);
    ctx.closePath();
    ctx.clip();
    const ux = (bx - ax + cx - dx) / 2, uy = (by - ay + cy - dy) / 2;
    const vx = (dx - ax + cx - bx) / 2, vy = (dy - ay + cy - by) / 2;
    ctx.transform(ux / 56, uy / 56, vx / 72, vy / 72, (ax + bx + cx + dx) / 4 - (ux + vx) / 2, (ay + by + cy + dy) / 4 - (uy + vy) / 2);
    const shade = ctx.createLinearGradient(0, 0, 8, 74);
    shade.addColorStop(0, tile == null ? '#397e59' : '#fff9e9');
    shade.addColorStop(1, tile == null ? '#20543c' : '#e9dcc3');
    ctx.fillStyle = shade;
    ctx.fillRect(-24, -24, 104, 120);
    ctx.strokeStyle = winner ? '#e8b653' : tile == null ? '#88a886' : '#fff6e4';
    ctx.lineWidth = winner ? 4 : 2.4;
    ctx.strokeRect(2, 2, 52, 68);
    if (tile != null) mark(ctx, tile);
    ctx.restore();
  }
  function line(ctx, bounds, groups, winningGroup) {
    const [left, top, right, slope, height, bow = 0] = bounds;
    const count = groups.reduce((n, group) => n + group.length, 0);
    const groupGap = 9, gap = 1.8;
    const width = (right - left - (groups.length - 1) * groupGap - (count - groups.length) * gap) / count;
    let x = left;
    for (const [g, group] of groups.entries()) {
      for (const tile of group) {
        const t = (x + width / 2 - left) / (right - left);
        const y = top + slope * t + bow * 4 * t * (1 - t);
        const winning = g === winningGroup;
        ctx.beginPath();
        roundedRect(ctx, x - 1, y, width + 2, height + 8, Math.min(6, width / 4));
        ctx.fillStyle = '#1c4735';
        ctx.fill();
        ctx.strokeStyle = '#302b26';
        ctx.lineWidth = 1;
        ctx.stroke();
        vignette(ctx, [x, y + 2, x + width, y + 2, x + width, y + height, x, y + height], tile, winning);
        x += width + gap;
      }
      x += groupGap - gap;
    }
  }
  function attach(frame, layout, tiles) {
    if (!layout || !tiles) return;
    const base = frame.querySelector('.p-base, .win-pose');
    if (!base) return;
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    const cropTop = layout.cropTop || 0;
    canvas.height = 1536 - cropTop;
    canvas.className = 'p-tiles';
    canvas.setAttribute('role', 'img');
    const faces = tiles.faces || [];
    const groups = (tiles.groups || []).filter(group => group.length);
    const names = [...faces, ...groups.flat()].map(t => t == null ? '牌背' : MJ.tName(t));
    canvas.setAttribute('aria-label', `动作中的牌 · ${names.join('、')}`);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.translate(0, -cropTop);
    if (layout.row && groups.length) line(ctx, layout.row, groups, tiles.winAtEnd ? groups.length - 1 : -1);
    for (const [i, quad] of (layout.faces || []).entries()) {
      if (i < faces.length && !(layout.originalBack && faces[i] == null)) vignette(ctx, quad, faces[i], tiles.winInHand);
    }
    canvas.hidden = !base.complete || !base.naturalWidth;
    if (canvas.hidden) base.addEventListener('load', () => { canvas.hidden = false; }, { once: true });
    frame.append(canvas);
  }
  return { attach };
})();
