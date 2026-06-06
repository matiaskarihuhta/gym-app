/* Bodyweight tab: one entry per day + line chart over time */
const WeightView = (() => {

  async function render(view) {
    const today = App.todayISO();
    const all = await DB.getAll('bodyweight');
    all.sort((a, b) => a.date.localeCompare(b.date));
    const todayEntry = all.find(e => e.date === today);
    const latest = all[all.length - 1];

    view.innerHTML = `
      <div class="card">
        <h2>Log today's weight</h2>
        <label for="wDate">Date</label>
        <input type="date" id="wDate" value="${today}" max="${today}">
        <div class="spacer"></div>
        <label for="wVal">Weight (kg)</label>
        <div class="inline-3">
          <input type="number" id="wVal" inputmode="decimal" step="0.1" min="0"
                 placeholder="e.g. 78.5" value="${todayEntry ? todayEntry.weight : ''}">
          <div></div>
          <button class="btn small" id="wSave">Save</button>
        </div>
        <p class="muted" id="wHint" style="margin:10px 0 0;font-size:.8rem">
          ${todayEntry ? 'Saving again overwrites today\'s entry.' : 'Tip: weigh yourself at the same time each day.'}
        </p>
      </div>

      <div class="card">
        <div class="row">
          <h2 class="grow" style="margin:0">Trend</h2>
          ${latest ? `<span class="pill accent">${latest.weight} kg</span>` : ''}
        </div>
        <div class="spacer"></div>
        ${all.length === 0
          ? `<div class="empty"><div class="big">📈</div>No data yet.<br>Log your first weight above.</div>`
          : `<div class="chart-wrap"><canvas id="weightChart"></canvas></div>
             <hr class="sep">
             <div id="wStats"></div>`}
      </div>
    `;

    document.getElementById('wSave').addEventListener('click', () => save(view));
    document.getElementById('wVal').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') save(view);
    });

    if (all.length > 0) {
      Charts.line('weightChart', all.map(e => ({ date: e.date, value: e.weight })),
        { label: 'Weight', unit: ' kg' });
      renderStats(all);
    }
  }

  function renderStats(all) {
    const el = document.getElementById('wStats');
    if (!el) return;
    const first = all[0], last = all[all.length - 1];
    const delta = last.weight - first.weight;
    const sign = delta > 0 ? '+' : '';
    const span = `${all.length} ${all.length === 1 ? 'entry' : 'entries'}`;
    el.innerHTML = `
      <div class="row" style="justify-content:space-between">
        <div><div class="muted" style="font-size:.75rem">Latest</div><div class="big-num">${last.weight}<span style="font-size:1rem"> kg</span></div></div>
        <div><div class="muted" style="font-size:.75rem">Change</div><div class="big-num" style="color:${delta <= 0 ? 'var(--good)' : 'var(--text)'}">${sign}${Math.round(delta * 10) / 10}</div></div>
        <div><div class="muted" style="font-size:.75rem">Logged</div><div class="big-num">${all.length}</div></div>
      </div>
    `;
  }

  async function save(view) {
    const date = document.getElementById('wDate').value;
    const raw = document.getElementById('wVal').value;
    const weight = parseFloat(raw);
    if (!date) return App.toast('Pick a date', true);
    if (!(weight > 0)) return App.toast('Enter a valid weight', true);
    await DB.put('bodyweight', { date, weight: Math.round(weight * 10) / 10 });
    App.toast('Saved ✓');
    render(view);
  }

  return { render };
})();
