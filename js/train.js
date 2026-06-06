/* Training tab: program setup, next-day logic, step-by-step logging, progress charts */
const TrainView = (() => {
  let viewEl = null;
  let screen = 'auto';   // 'auto' | 'home' | 'setup' | 'workout' | 'progress' | 'history'
  let editDays = null;   // working copy while editing program
  let draft = null;      // in-progress workout
  let progressSel = { exercise: null, metric: 'top' };

  // ---------- data helpers ----------
  const getProgram = () => DB.getSetting('program');     // { days:[{name, exercises:[]}] }
  const setProgram = (p) => DB.setSetting('program', p);
  const getDraft = () => DB.getSetting('draft');
  const saveDraft = (d) => DB.setSetting('draft', d);
  const clearDraft = () => DB.del('settings', 'draft');

  async function getSessions() {
    const s = await DB.getAll('sessions');
    s.sort((a, b) => (a.id || 0) - (b.id || 0));
    return s;
  }

  function nextDayIndex(program, sessions) {
    if (!sessions.length) return 0;
    const last = sessions[sessions.length - 1];
    const li = typeof last.dayIndex === 'number' ? last.dayIndex : -1;
    return (li + 1) % program.days.length;
  }

  // ---------- entry ----------
  async function render(view) {
    viewEl = view;
    const program = await getProgram();
    if (!program || !program.days || !program.days.length) {
      return renderSetup(true);
    }
    if (screen === 'setup') return renderSetup(false);
    if (screen === 'progress') return renderProgress();
    if (screen === 'history') return renderHistory();
    if (screen === 'workout') {
      if (!draft) draft = await getDraft();
      if (draft) return renderWorkout();
    }
    // default: home (resume draft if one exists)
    if (!draft) draft = await getDraft();
    return renderHome();
  }

  // ---------- SETUP / EDIT PROGRAM ----------
  async function renderSetup(firstRun) {
    if (!editDays) {
      const existing = await getProgram();
      editDays = existing && existing.days
        ? JSON.parse(JSON.stringify(existing.days))
        : [{ name: 'Push', exercises: ['Bench Press', 'Overhead Press'] },
           { name: 'Pull', exercises: ['Deadlift', 'Pull-up'] },
           { name: 'Legs', exercises: ['Squat', 'Leg Press'] }];
    }
    viewEl.innerHTML = `
      <div class="card">
        <h2>${firstRun ? 'Set up your program' : 'Edit program'}</h2>
        <p class="muted" style="margin-top:0;font-size:.85rem">
          Define your training days in order (e.g. Push → Pull → Legs) and the exercises in each.
          The app cycles through them automatically.
        </p>
      </div>
      <div id="daysWrap"></div>
      <button class="btn ghost" id="addDay">+ Add day</button>
      <div class="spacer"></div>
      <button class="btn" id="saveProgram">Save program</button>
      ${firstRun ? '' : '<div class="spacer"></div><button class="btn secondary" id="cancelEdit">Cancel</button>'}
      <div class="spacer"></div>
    `;
    renderDaysEditor();
    document.getElementById('addDay').addEventListener('click', () => {
      editDays.push({ name: '', exercises: [''] });
      renderDaysEditor();
    });
    document.getElementById('saveProgram').addEventListener('click', commitProgram);
    const cancel = document.getElementById('cancelEdit');
    if (cancel) cancel.addEventListener('click', () => { editDays = null; screen = 'home'; render(viewEl); });
  }

  function renderDaysEditor() {
    const wrap = document.getElementById('daysWrap');
    wrap.innerHTML = editDays.map((day, di) => `
      <div class="card" data-di="${di}">
        <div class="inline-3">
          <div>
            <label>Day ${di + 1} name</label>
            <input class="dayName" data-di="${di}" value="${esc(day.name)}" placeholder="Push">
          </div>
          <div></div>
          <button class="btn small danger delDay" data-di="${di}" ${editDays.length <= 1 ? 'disabled' : ''}>✕</button>
        </div>
        <div class="spacer"></div>
        <label>Exercises</label>
        <div class="exList">
          ${day.exercises.map((ex, xi) => `
            <div class="row" style="margin-bottom:8px">
              <input class="exName grow" data-di="${di}" data-xi="${xi}" value="${esc(ex)}" placeholder="Exercise name">
              <button class="btn small secondary delEx" data-di="${di}" data-xi="${xi}">✕</button>
            </div>`).join('')}
        </div>
        <button class="btn small ghost addEx" data-di="${di}">+ Exercise</button>
      </div>
    `).join('');

    // bind inputs (keep working copy in sync)
    wrap.querySelectorAll('.dayName').forEach(i =>
      i.addEventListener('input', e => { editDays[+e.target.dataset.di].name = e.target.value; }));
    wrap.querySelectorAll('.exName').forEach(i =>
      i.addEventListener('input', e => {
        editDays[+e.target.dataset.di].exercises[+e.target.dataset.xi] = e.target.value;
      }));
    wrap.querySelectorAll('.addEx').forEach(b =>
      b.addEventListener('click', e => { editDays[+e.target.dataset.di].exercises.push(''); renderDaysEditor(); }));
    wrap.querySelectorAll('.delEx').forEach(b =>
      b.addEventListener('click', e => {
        const d = editDays[+e.target.dataset.di];
        d.exercises.splice(+e.target.dataset.xi, 1);
        if (!d.exercises.length) d.exercises.push('');
        renderDaysEditor();
      }));
    wrap.querySelectorAll('.delDay').forEach(b =>
      b.addEventListener('click', e => { editDays.splice(+e.target.dataset.di, 1); renderDaysEditor(); }));
  }

  async function commitProgram() {
    const days = editDays
      .map(d => ({
        name: (d.name || '').trim(),
        exercises: d.exercises.map(x => x.trim()).filter(Boolean),
      }))
      .filter(d => d.name && d.exercises.length);
    if (!days.length) return App.toast('Add at least one day with exercises', true);
    await setProgram({ days });
    editDays = null;
    screen = 'home';
    App.toast('Program saved ✓');
    render(viewEl);
  }

  // ---------- HOME ----------
  async function renderHome() {
    const program = await getProgram();
    const sessions = await getSessions();
    const last = sessions[sessions.length - 1];

    if (draft) {
      const day = program.days[draft.dayIndex];
      const logged = draft.exercises.filter(e => e.sets.length).length;
      viewEl.innerHTML = `
        <div class="card">
          <div class="section-title">Workout in progress</div>
          <h2 style="margin-bottom:6px">${esc(draft.dayName)}</h2>
          <p class="muted" style="margin-top:0">${logged}/${day.exercises.length} exercises logged</p>
          <button class="btn" id="resume">Resume workout →</button>
          <div class="spacer"></div>
          <button class="btn secondary" id="discard">Discard workout</button>
        </div>`;
      document.getElementById('resume').addEventListener('click', () => { screen = 'workout'; renderWorkout(); });
      document.getElementById('discard').addEventListener('click', async () => {
        if (!confirm('Discard this in-progress workout?')) return;
        draft = null; await clearDraft(); renderHome();
      });
      return;
    }

    const ni = nextDayIndex(program, sessions);
    const nextDay = program.days[ni];
    viewEl.innerHTML = `
      <div class="card">
        <div class="section-title">Next workout</div>
        <div class="row" style="justify-content:space-between;align-items:baseline">
          <h2 style="margin:0;font-size:1.4rem">${esc(nextDay.name)}</h2>
          <span class="pill accent">Day ${ni + 1}/${program.days.length}</span>
        </div>
        ${last ? `<p class="muted" style="margin:6px 0 0;font-size:.85rem">Last: ${esc(last.dayName)} · ${last.date}</p>` : '<p class="muted" style="margin:6px 0 0;font-size:.85rem">No sessions logged yet.</p>'}
        <hr class="sep">
        <div>${nextDay.exercises.map(e => `<div class="list-item">${esc(e)}</div>`).join('')}</div>
        <div class="spacer"></div>
        <button class="btn" id="startWorkout">Start ${esc(nextDay.name)} →</button>
      </div>

      <div class="row" style="gap:10px">
        <button class="btn secondary" id="goProgress">📊 Progress</button>
        <button class="btn secondary" id="goHistory">🗓 History</button>
      </div>
      <div class="spacer"></div>
      <button class="btn ghost" id="editProgram">Edit program</button>
    `;
    document.getElementById('startWorkout').addEventListener('click', () => startWorkout(program, ni));
    document.getElementById('goProgress').addEventListener('click', () => { screen = 'progress'; renderProgress(); });
    document.getElementById('goHistory').addEventListener('click', () => { screen = 'history'; renderHistory(); });
    document.getElementById('editProgram').addEventListener('click', () => { screen = 'setup'; editDays = null; renderSetup(false); });
  }

  async function startWorkout(program, dayIndex) {
    const day = program.days[dayIndex];
    draft = {
      date: App.todayISO(),
      dayIndex,
      dayName: day.name,
      step: 0,
      exercises: day.exercises.map(name => ({ name, sets: [] })),
    };
    await saveDraft(draft);
    screen = 'workout';
    renderWorkout();
  }

  // ---------- WORKOUT (one exercise at a time) ----------
  async function renderWorkout() {
    if (!draft) { screen = 'home'; return renderHome(); }
    const total = draft.exercises.length;
    const step = Math.max(0, Math.min(draft.step, total - 1));
    draft.step = step;
    const ex = draft.exercises[step];
    const sessions = await getSessions();
    const prev = lastDoneSets(sessions, ex.name); // from previous sessions

    const dots = draft.exercises.map((e, i) =>
      `<span class="dot ${i === step ? 'current' : (e.sets.length ? 'done' : '')}"></span>`).join('');

    viewEl.innerHTML = `
      <div class="exercise-step">
        <div class="row" style="justify-content:space-between;align-items:center">
          <span class="pill">${esc(draft.dayName)}</span>
          <span class="muted" style="font-size:.85rem">Exercise ${step + 1} of ${total}</span>
        </div>
        <div class="progress-dots" style="margin-top:12px">${dots}</div>

        <div class="card">
          <h2>${esc(ex.name)}</h2>
          ${prev ? `<p class="prev-ref">Last time: ${prev}</p>` : '<p class="prev-ref">First time logging this.</p>'}

          <div class="inline-3" style="margin-top:14px">
            <div>
              <label>Weight (kg)</label>
              <input type="number" id="setW" inputmode="decimal" step="0.5" min="0" placeholder="60"
                     value="${suggestWeight(ex)}">
            </div>
            <div>
              <label>Reps</label>
              <input type="number" id="setR" inputmode="numeric" step="1" min="0" placeholder="10">
            </div>
            <button class="btn small" id="addSet">Add</button>
          </div>

          <div class="spacer"></div>
          <div class="row wrap" id="setList">${renderSetTags(ex.sets)}</div>
        </div>

        <div class="row" style="gap:10px">
          <button class="btn secondary grow" id="prevEx" ${step === 0 ? 'disabled' : ''}>← Prev</button>
          ${step < total - 1
            ? `<button class="btn grow" id="nextEx">Next →</button>`
            : `<button class="btn grow" id="finish" style="background:var(--good);color:#06140c">Finish ✓</button>`}
        </div>
        <div class="spacer"></div>
        <button class="btn ghost" id="cancelWorkout">Save &amp; exit</button>
        <div class="spacer"></div>
      </div>
    `;

    const wEl = document.getElementById('setW');
    const rEl = document.getElementById('setR');
    document.getElementById('addSet').addEventListener('click', () => addSet(wEl, rEl, ex));
    rEl.addEventListener('keydown', e => { if (e.key === 'Enter') addSet(wEl, rEl, ex); });
    bindSetRemovers(ex);

    document.getElementById('prevEx')?.addEventListener('click', () => { draft.step--; saveDraft(draft); renderWorkout(); });
    document.getElementById('nextEx')?.addEventListener('click', () => { draft.step++; saveDraft(draft); renderWorkout(); });
    document.getElementById('finish')?.addEventListener('click', finishWorkout);
    document.getElementById('cancelWorkout').addEventListener('click', () => { saveDraft(draft); screen = 'home'; renderHome(); });
  }

  function suggestWeight(ex) {
    if (ex.sets.length) return ex.sets[ex.sets.length - 1].weight;
    return '';
  }

  function renderSetTags(sets) {
    if (!sets.length) return '<span class="muted" style="font-size:.85rem">No sets yet.</span>';
    return sets.map((s, i) =>
      `<span class="set-tag"><b>${s.weight}</b>kg × ${s.reps} <button data-i="${i}" class="rmSet">✕</button></span>`).join('');
  }

  function bindSetRemovers(ex) {
    document.querySelectorAll('.rmSet').forEach(b =>
      b.addEventListener('click', e => {
        ex.sets.splice(+e.target.dataset.i, 1);
        saveDraft(draft);
        document.getElementById('setList').innerHTML = renderSetTags(ex.sets);
        bindSetRemovers(ex);
      }));
  }

  function addSet(wEl, rEl, ex) {
    const w = parseFloat(wEl.value);
    const r = parseInt(rEl.value, 10);
    if (!(w >= 0) || isNaN(w)) return App.toast('Enter a weight', true);
    if (!(r > 0)) return App.toast('Enter reps', true);
    ex.sets.push({ weight: Math.round(w * 10) / 10, reps: r });
    saveDraft(draft);
    rEl.value = '';
    document.getElementById('setList').innerHTML = renderSetTags(ex.sets);
    bindSetRemovers(ex);
    rEl.focus();
  }

  function lastDoneSets(sessions, exName) {
    for (let i = sessions.length - 1; i >= 0; i--) {
      const e = (sessions[i].exercises || []).find(x => x.name === exName && x.sets.length);
      if (e) return e.sets.map(s => `${s.weight}×${s.reps}`).join(', ');
    }
    return null;
  }

  async function finishWorkout() {
    const logged = draft.exercises.filter(e => e.sets.length);
    if (!logged.length) {
      if (!confirm('No sets logged. Save an empty session anyway?')) return;
    }
    const session = {
      date: draft.date,
      dayIndex: draft.dayIndex,
      dayName: draft.dayName,
      exercises: draft.exercises.filter(e => e.sets.length),
    };
    await DB.put('sessions', session);
    draft = null;
    await clearDraft();
    App.toast('Workout saved 💪');
    screen = 'home';
    renderHome();
  }

  // ---------- PROGRESS ----------
  async function renderProgress() {
    const program = await getProgram();
    const sessions = await getSessions();
    const names = [...new Set(program.days.flatMap(d => d.exercises))];
    if (!progressSel.exercise || !names.includes(progressSel.exercise)) progressSel.exercise = names[0];

    viewEl.innerHTML = `
      <button class="btn secondary small" id="backHome">← Back</button>
      <div class="spacer"></div>
      <div class="card">
        <h2>Exercise progress</h2>
        <label>Exercise</label>
        <select id="exSel">
          ${names.map(n => `<option ${n === progressSel.exercise ? 'selected' : ''}>${esc(n)}</option>`).join('')}
        </select>
        <div class="spacer"></div>
        <div class="row" style="gap:8px">
          <button class="btn small ${progressSel.metric === 'top' ? '' : 'secondary'}" id="mTop">Top set</button>
          <button class="btn small ${progressSel.metric === 'vol' ? '' : 'secondary'}" id="mVol">Total volume</button>
        </div>
        <div class="spacer"></div>
        <div id="progBody"></div>
      </div>
    `;
    document.getElementById('backHome').addEventListener('click', () => { screen = 'home'; renderHome(); });
    document.getElementById('exSel').addEventListener('change', e => { progressSel.exercise = e.target.value; drawProgress(sessions); });
    document.getElementById('mTop').addEventListener('click', () => { progressSel.metric = 'top'; renderProgress(); });
    document.getElementById('mVol').addEventListener('click', () => { progressSel.metric = 'vol'; renderProgress(); });
    drawProgress(sessions);
  }

  function drawProgress(sessions) {
    const name = progressSel.exercise;
    const series = [];
    for (const s of sessions) {
      const e = (s.exercises || []).find(x => x.name === name && x.sets.length);
      if (!e) continue;
      const value = progressSel.metric === 'top'
        ? Math.max(...e.sets.map(st => st.weight))
        : e.sets.reduce((a, st) => a + st.weight * st.reps, 0);
      series.push({ date: s.date, value: Math.round(value * 10) / 10 });
    }
    const body = document.getElementById('progBody');
    if (!series.length) {
      Charts.destroy('progChart');
      body.innerHTML = `<div class="empty"><div class="big">📊</div>No logged sets for “${esc(name)}” yet.</div>`;
      return;
    }
    const unit = progressSel.metric === 'top' ? ' kg' : ' kg·reps';
    const label = progressSel.metric === 'top' ? 'Top set' : 'Volume';
    body.innerHTML = `<div class="chart-wrap"><canvas id="progChart"></canvas></div>
      <p class="muted center" style="font-size:.8rem;margin-top:10px">${series.length} session(s) · latest ${series[series.length - 1].value}${unit}</p>`;
    Charts.line('progChart', series, { label, unit, beginAtZero: progressSel.metric === 'vol' });
  }

  // ---------- HISTORY ----------
  async function renderHistory() {
    const sessions = (await getSessions()).slice().reverse();
    viewEl.innerHTML = `
      <button class="btn secondary small" id="backHome">← Back</button>
      <div class="spacer"></div>
      <h2>History</h2>
      ${sessions.length === 0
        ? `<div class="empty"><div class="big">🗓</div>No sessions yet.</div>`
        : sessions.map(s => `
          <div class="card">
            <div class="row" style="justify-content:space-between;align-items:baseline">
              <h2 style="margin:0;font-size:1.05rem">${esc(s.dayName)}</h2>
              <span class="muted" style="font-size:.85rem">${s.date}</span>
            </div>
            <hr class="sep">
            ${(s.exercises || []).map(e => `
              <div style="margin-bottom:8px">
                <div style="font-size:.92rem">${esc(e.name)}</div>
                <div class="muted" style="font-size:.85rem">${e.sets.map(st => `${st.weight}×${st.reps}`).join('  ·  ')}</div>
              </div>`).join('') || '<span class="muted">No sets.</span>'}
            <button class="btn small danger delSession" data-id="${s.id}">Delete session</button>
          </div>`).join('')}
    `;
    document.getElementById('backHome').addEventListener('click', () => { screen = 'home'; renderHome(); });
    viewEl.querySelectorAll('.delSession').forEach(b =>
      b.addEventListener('click', async e => {
        if (!confirm('Delete this session?')) return;
        await DB.del('sessions', +e.target.dataset.id);
        App.toast('Session deleted');
        renderHistory();
      }));
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // Reset transient screen state when leaving the tab
  function reset() { screen = 'auto'; editDays = null; }

  return { render, reset };
})();
