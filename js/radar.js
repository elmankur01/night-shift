// Радар: игрок в центре, верх — куда он смотрит, точки — роботы.
const RANGE = 24;         // метров до края; кто дальше, виден на самом краю
const VIEW_ANGLE = 0.6;   // радиан: половина светлого сектора обзора

export function createRadar({ player, robots }) {
  const canvas = document.getElementById('radar');
  const context = canvas.getContext('2d');

  function dot(x, y, size, color, alpha) {
    context.globalAlpha = alpha;
    context.fillStyle = color;
    context.beginPath();
    context.arc(x, y, size, 0, Math.PI * 2);
    context.fill();
  }

  function update() {
    const size = canvas.clientWidth;
    if (!size) return; // показатели скрыты
    const scale = Math.min(window.devicePixelRatio, 2);
    const pixels = Math.round(size * scale);
    if (canvas.width !== pixels) canvas.width = canvas.height = pixels;
    const center = size / 2;
    const edge = center - 7;
    context.setTransform(scale, 0, 0, scale, 0, 0);
    context.clearRect(0, 0, size, size);

    // Сектор обзора и сам игрок
    context.globalAlpha = 0.13;
    context.fillStyle = '#e9e4d6';
    context.beginPath();
    context.moveTo(center, center);
    context.arc(center, center, center - 2, -Math.PI / 2 - VIEW_ANGLE, -Math.PI / 2 + VIEW_ANGLE);
    context.fill();
    context.globalAlpha = 1;
    context.beginPath();
    context.moveTo(center, center - 6);
    context.lineTo(center + 4.5, center + 4.5);
    context.lineTo(center - 4.5, center + 4.5);
    context.fill();

    const sin = Math.sin(player.yaw);
    const cos = Math.cos(player.yaw);
    for (const robot of robots.list) {
      const x = robot.position.x - player.position.x;
      const z = robot.position.z - player.position.z;
      const distance = Math.hypot(x, z) || 1;
      const far = distance > RANGE;
      const reach = (Math.min(distance, RANGE) / RANGE * edge) / distance;
      const right = (x * cos - z * sin) * reach;
      const forward = (-x * sin - z * cos) * reach;
      // Кто готовится стрелять, тот крупнее и краснее
      const charging = robot.charge > 0;
      dot(center + right, center - forward, charging ? 5 : 3.2, charging ? '#ff4a2e' : '#f2b51d', far ? 0.55 : 1);
    }
  }

  return { update };
}
