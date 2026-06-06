/* App shell: tab router, toast, service worker registration */
const App = (() => {
  const TABS = {
    weight: { view: () => WeightView, title: 'Bodyweight' },
    train:  { view: () => TrainView,  title: 'Training' },
    data:   { view: () => DataView,   title: 'Backup' },
  };
  let current = null;
  let toastTimer = null;

  function todayISO() {
    const d = new Date();
    const off = d.getTimezoneOffset() * 60000;
    return new Date(d - off).toISOString().slice(0, 10);
  }

  function switchTab(name) {
    if (!TABS[name]) name = 'weight';
    current = name;
    // reset Train sub-screen state so the tab always lands on its home
    if (name === 'train' && TrainView.reset) TrainView.reset();

    document.querySelectorAll('.tab').forEach(t =>
      t.classList.toggle('active', t.dataset.tab === name));
    document.getElementById('title').textContent = TABS[name].title;

    const viewEl = document.getElementById('view');
    viewEl.scrollTop = 0;
    window.scrollTo(0, 0);
    try {
      TABS[name].view().render(viewEl);
    } catch (err) {
      console.error(err);
      viewEl.innerHTML = `<div class="card"><h2>Something went wrong</h2><p class="muted">${err.message}</p></div>`;
    }
    localStorage.setItem('lastTab', name);
  }

  function toast(msg, isError) {
    let el = document.querySelector('.toast');
    if (!el) {
      el = document.createElement('div');
      el.className = 'toast';
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.toggle('err', !!isError);
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
  }

  function init() {
    document.querySelectorAll('.tab').forEach(tab =>
      tab.addEventListener('click', () => switchTab(tab.dataset.tab)));

    DB.open()
      .then(() => switchTab(localStorage.getItem('lastTab') || 'weight'))
      .catch(err => {
        document.getElementById('view').innerHTML =
          `<div class="card"><h2>Storage unavailable</h2><p class="muted">This app needs IndexedDB. ${err.message}</p></div>`;
      });

    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('sw.js').catch(e => console.warn('SW failed', e));
      });
    }
  }

  document.addEventListener('DOMContentLoaded', init);

  return { switchTab, toast, todayISO };
})();
