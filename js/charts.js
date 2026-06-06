/* Chart.js helpers — shared dark-theme line chart.
   Uses a category x-axis (pre-formatted labels) so no date adapter is needed. */
const Charts = (() => {
  Chart.defaults.color = '#9a9aa6';
  Chart.defaults.font.family = '-apple-system, system-ui, sans-serif';

  const ACCENT = '#5ea6ff';
  const live = new Map(); // canvas id -> Chart instance

  function destroy(id) {
    if (live.has(id)) { live.get(id).destroy(); live.delete(id); }
  }

  function fmtNum(n) {
    if (n == null) return '';
    return Math.round(n * 10) / 10;
  }

  /** Short label like "6 Jun" from an ISO date "YYYY-MM-DD". */
  function shortDate(iso) {
    const d = new Date(iso + 'T00:00:00');
    if (isNaN(d)) return iso;
    return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  }

  /**
   * Render a line chart.
   * series: [{ date:'YYYY-MM-DD', value:number }] (assumed already sorted asc)
   * opts: { label, unit, color, beginAtZero }
   */
  function line(canvasId, series, opts = {}) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    destroy(canvasId);
    const color = opts.color || ACCENT;
    const labels = series.map(p => shortDate(p.date));
    const values = series.map(p => p.value);
    const unit = opts.unit || '';
    const chart = new Chart(canvas, {
      type: 'line',
      data: {
        labels,
        datasets: [{
          label: opts.label || '',
          data: values,
          borderColor: color,
          backgroundColor: color + '22',
          borderWidth: 2,
          pointRadius: values.length > 40 ? 0 : 3,
          pointHoverRadius: 5,
          pointBackgroundColor: color,
          tension: 0.25,
          fill: true,
          spanGaps: true,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { intersect: false, mode: 'index' },
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              title: (items) => series[items[0].dataIndex] ? series[items[0].dataIndex].date : '',
              label: (item) => `${opts.label || ''}: ${fmtNum(item.parsed.y)}${unit}`,
            },
          },
        },
        scales: {
          x: {
            grid: { color: '#26262c' },
            ticks: { maxRotation: 0, autoSkip: true, autoSkipPadding: 16 },
          },
          y: {
            grid: { color: '#26262c' },
            ticks: { callback: (v) => fmtNum(v) + unit },
            beginAtZero: !!opts.beginAtZero,
          },
        },
      },
    });
    live.set(canvasId, chart);
    return chart;
  }

  return { line, destroy, ACCENT };
})();
