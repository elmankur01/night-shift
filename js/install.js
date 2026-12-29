// Установка игры на главный экран. Обычный скрипт, а не модуль: браузер может
// предложить установку раньше, чем загрузятся модули.
(function () {
  const box = document.getElementById('install');
  const button = document.getElementById('install-button');
  const help = document.getElementById('install-help');
  const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  // iPad называет себя компьютером Mac, но у Mac нет касаний
  const apple = /iPhone|iPad|iPod/.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  let offer = null;

  if (installed) return;
  if (apple) box.hidden = false; // iPhone сам установку не предлагает: показываем, что нажать

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    offer = event;
    box.hidden = false;
  });
  window.addEventListener('appinstalled', () => { box.hidden = true; });

  button.addEventListener('click', () => {
    if (!offer) {
      help.hidden = !help.hidden;
      button.setAttribute('aria-expanded', String(!help.hidden));
      if (!help.hidden) help.scrollIntoView({ block: 'nearest' });
      return;
    }
    // Предложение одноразовое. Если игрок откажется, браузер пришлёт новое позже.
    offer.prompt();
    offer = null;
    box.hidden = true;
  });
})();
