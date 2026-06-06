/* Data tab: export to JSON file, import from JSON file, danger zone */
const DataView = (() => {

  async function render(view) {
    const dump = await DB.dumpAll();
    const counts = {
      bodyweight: dump.bodyweight.length,
      sessions: dump.sessions.length,
      program: (dump.settings.find(s => s.key === 'program')?.value?.days || []).length,
    };

    view.innerHTML = `
      <div class="card">
        <h2>Backup</h2>
        <p class="muted" style="margin-top:0;font-size:.85rem">
          Your data lives only in this browser. Export regularly — clearing browser data wipes it.
        </p>
        <div class="row" style="justify-content:space-around;text-align:center;margin:6px 0 14px">
          <div><div class="big-num">${counts.bodyweight}</div><div class="muted" style="font-size:.75rem">weigh-ins</div></div>
          <div><div class="big-num">${counts.sessions}</div><div class="muted" style="font-size:.75rem">workouts</div></div>
          <div><div class="big-num">${counts.program}</div><div class="muted" style="font-size:.75rem">days</div></div>
        </div>
        <button class="btn" id="exportBtn">⬇️ Export backup (JSON)</button>
      </div>

      <div class="card">
        <h2>Restore</h2>
        <p class="muted" style="margin-top:0;font-size:.85rem">
          Import a backup file. This <b>replaces</b> all current data.
        </p>
        <input type="file" id="importFile" accept="application/json,.json" class="hidden">
        <button class="btn secondary" id="importBtn">⬆️ Import backup</button>
      </div>

      <div class="card">
        <h2 style="color:var(--danger)">Danger zone</h2>
        <button class="btn danger" id="wipeBtn">Erase all data</button>
      </div>
    `;

    document.getElementById('exportBtn').addEventListener('click', () => exportData(dump));
    document.getElementById('importBtn').addEventListener('click', () => document.getElementById('importFile').click());
    document.getElementById('importFile').addEventListener('change', importData);
    document.getElementById('wipeBtn').addEventListener('click', () => wipe(view));
  }

  function exportData(dump) {
    const payload = {
      app: 'gymlog',
      version: 1,
      exportedAt: new Date().toISOString(),
      data: {
        bodyweight: dump.bodyweight,
        settings: dump.settings.filter(s => s.key !== 'draft'), // don't back up transient draft
        sessions: dump.sessions,
      },
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gymlog-backup-${App.todayISO()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    App.toast('Backup downloaded ✓');
  }

  async function importData(e) {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const data = parsed.data || parsed; // accept raw dump too
      if (!data || (!data.bodyweight && !data.sessions && !data.settings)) {
        throw new Error('Unrecognised file');
      }
      if (!confirm('This will REPLACE all current data with the backup. Continue?')) {
        e.target.value = '';
        return;
      }
      await DB.replaceAll({
        bodyweight: data.bodyweight || [],
        settings: (data.settings || []).filter(s => s.key !== 'draft'),
        sessions: data.sessions || [],
      });
      App.toast('Backup restored ✓');
      App.switchTab('data');
    } catch (err) {
      console.error(err);
      App.toast('Import failed: ' + err.message, true);
    } finally {
      e.target.value = '';
    }
  }

  async function wipe(view) {
    if (!confirm('Erase ALL data permanently? Export a backup first if unsure.')) return;
    if (!confirm('Really erase everything? This cannot be undone.')) return;
    for (const store of DB.STORES) await DB.clear(store);
    App.toast('All data erased');
    render(view);
  }

  return { render };
})();
