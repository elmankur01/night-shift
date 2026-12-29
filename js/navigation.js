// Поиск пути для роботов. Пол поделён на клетки по полметра. От игрока по свободным
// клеткам расходится «волна» расстояний, и робот идёт туда, где число меньше.

const CELL = 0.5;
const MARGIN = 0.05;

// Доля отрезка (0…1), на которой он входит в коробку, или Infinity, если проходит мимо.
export function segmentHitsBox(from, to, box, pad = 0) {
  let enter = 0;
  let exit = 1;
  for (const axis of ['x', 'y', 'z']) {
    const start = from[axis];
    const delta = to[axis] - start;
    const min = box.min[axis] - pad;
    const max = box.max[axis] + pad;
    if (Math.abs(delta) < 1e-9) {
      if (start <= min || start >= max) return Infinity;
      continue;
    }
    const a = (min - start) / delta;
    const b = (max - start) / delta;
    enter = Math.max(enter, Math.min(a, b));
    exit = Math.min(exit, Math.max(a, b));
    if (enter >= exit) return Infinity;
  }
  return enter;
}

export function createNavigation({ colliders, size, radius, height }) {
  const cols = Math.round(size.width / CELL);
  const rows = Math.round(size.depth / CELL);
  const boxes = colliders.filter((box) => box.min.y < height && box.max.y > 0);
  const distance = new Float32Array(cols * rows).fill(Infinity);
  const free = new Uint8Array(cols * rows);
  let goal = -1;

  const centerX = (cell) => (cell % cols + 0.5) * CELL - size.width / 2;
  const centerZ = (cell) => (Math.floor(cell / cols) + 0.5) * CELL - size.depth / 2;

  for (let cell = 0; cell < free.length; cell++) {
    free[cell] = isFree(centerX(cell), centerZ(cell), radius + MARGIN) ? 1 : 0;
  }

  function isFree(x, z, pad) {
    return !boxes.some((box) => x > box.min.x - pad && x < box.max.x + pad
      && z > box.min.z - pad && z < box.max.z + pad);
  }

  // Пройдёт ли робот из точки в точку по прямой, не задев препятствие.
  function isClear(ax, az, bx, bz) {
    const from = { x: ax, y: height / 2, z: az };
    const to = { x: bx, y: height / 2, z: bz };
    return !boxes.some((box) => segmentHitsBox(from, to, box, radius - 0.01) !== Infinity);
  }

  function nearestFreeCell(x, z) {
    let best = -1;
    let bestDistance = Infinity;
    for (let cell = 0; cell < free.length; cell++) {
      if (!free[cell]) continue;
      const d = (centerX(cell) - x) ** 2 + (centerZ(cell) - z) ** 2;
      if (d < bestDistance) {
        bestDistance = d;
        best = cell;
      }
    }
    return best;
  }

  function forNeighbors(cell, visit) {
    const col = cell % cols;
    const row = Math.floor(cell / cols);
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        const c = col + dc;
        const r = row + dr;
        if (c < 0 || r < 0 || c >= cols || r >= rows) continue;
        const next = r * cols + c;
        if (!free[next]) continue;
        // По диагонали — только если не срезаем угол ящика
        if (dr && dc && !(free[row * cols + c] && free[r * cols + col])) continue;
        visit(next, dr && dc ? Math.SQRT2 : 1);
      }
    }
  }

  // Пересчитывается, только когда игрок перешёл в другую клетку.
  function setGoal(x, z) {
    const cell = nearestFreeCell(x, z);
    if (cell === goal) return;
    goal = cell;
    distance.fill(Infinity);
    distance[goal] = 0;
    const queue = [goal];
    for (let i = 0; i < queue.length; i++) {
      const current = queue[i];
      forNeighbors(current, (next, cost) => {
        const d = distance[current] + cost;
        if (d < distance[next] - 1e-4) {
          distance[next] = d;
          queue.push(next);
        }
      });
    }
  }

  function startCell(x, z) {
    const col = Math.floor((x + size.width / 2) / CELL);
    const row = Math.floor((z + size.depth / 2) / CELL);
    let best = -1;
    let bestCost = Infinity;
    for (let r = Math.max(row - 1, 0); r <= Math.min(row + 1, rows - 1); r++) {
      for (let c = Math.max(col - 1, 0); c <= Math.min(col + 1, cols - 1); c++) {
        const cell = r * cols + c;
        if (distance[cell] === Infinity) continue;
        const cx = centerX(cell);
        const cz = centerZ(cell);
        const cost = distance[cell] + Math.hypot(cx - x, cz - z) / CELL;
        if (cost < bestCost && isClear(x, z, cx, cz)) {
          bestCost = cost;
          best = cell;
        }
      }
    }
    return best >= 0 ? best : nearestFreeCell(x, z);
  }

  // Дальняя точка пути, до которой можно дойти по прямой: так робот не идёт зигзагом.
  function nextPoint(x, z) {
    let cell = startCell(x, z);
    let point = { x: centerX(cell), z: centerZ(cell) };
    for (let i = 0; i < 14 && cell !== goal; i++) {
      let next = cell;
      forNeighbors(cell, (candidate) => {
        if (distance[candidate] < distance[next]) next = candidate;
      });
      if (next === cell || !isClear(x, z, centerX(next), centerZ(next))) break;
      cell = next;
      point = { x: centerX(cell), z: centerZ(cell) };
    }
    return point;
  }

  // Случайная свободная точка, из которой робот сможет дойти до игрока.
  function randomPoint() {
    for (let i = 0; i < 60; i++) {
      const cell = Math.floor(Math.random() * free.length);
      if (distance[cell] !== Infinity) return { x: centerX(cell), z: centerZ(cell) };
    }
    return null;
  }

  return { boxes, setGoal, nextPoint, randomPoint };
}
