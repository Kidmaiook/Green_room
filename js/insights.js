let SITE_DATA = null;
const ALL_VALUE = 'ALL';
const DAY_ORDER_FULL = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

let INSIGHTS = null;
let currentPeriod = 'GLOBAL';
let currentYear = ALL_VALUE;
let currentMonth = ALL_VALUE;
let currentWeek = ALL_VALUE;
let currentDay = ALL_VALUE;
let periodsParsed = []; // [{year:'2026', month:'07', key:'2026-07'}, ...]
let currentTimezone = 'standardized';
let currentCountry = 'ALL';
let q4ViewMode = 'stacked'; // 'simple' | 'stacked'
let q6ViewMode = 'pie'; // 'stacked' | 'pie'  (default: Peak hour)
let distScaleMode = 'log10'; // 'linear' | 'log10'  (default: Log10)
let selectedGame = null; // cross-chart game filter, set by clicking any game element

Promise.all([DataStore.data(), DataStore.insights()]).then(([DATA, insights]) => {
  SITE_DATA = DATA;
  INSIGHTS = insights;
  renderLatestUpdate(insights);

  periodsParsed = INSIGHTS.periods
    .filter(p => p !== 'GLOBAL')
    .map(p => ({ year: p.split('-')[0], month: p.split('-')[1], key: p }));

  // Default is the latest month that has data (periods are 'YYYY-MM', so a
  // plain string sort puts the newest last). Falls back to GLOBAL if there
  // are no monthly periods at all. "All years / All months" is still one
  // click away in the dropdowns.
  const latest = periodsParsed.slice().sort((a, b) => a.key.localeCompare(b.key)).pop();
  currentYear = latest ? latest.year : ALL_VALUE;
  currentMonth = latest ? latest.month : ALL_VALUE;
  currentWeek = ALL_VALUE;
  currentDay = ALL_VALUE;
  currentPeriod = latest ? latest.key : 'GLOBAL';

  renderYearSelect();
  renderMonthSelect();
  renderWeekSelect();
  renderDaySelect();
  bindPeriodControls();
  renderCountrySelect();
  bindTimingControls();
  bindNewbieGuide();
  renderNewbieMore();
  renderCollectionStart();
  renderBlocks();
});

function years() {
  return [...new Set(periodsParsed.map(p => p.year))].sort();
}

function monthsForYear(year) {
  const pool = year === ALL_VALUE ? periodsParsed : periodsParsed.filter(p => p.year === year);
  return [...new Set(pool.map(p => p.month))].sort();
}

function renderYearSelect() {
  const select = document.getElementById('yearSelect');
  select.innerHTML = `<option value="${ALL_VALUE}">${t('ins.all_years')}</option>` +
    years().map(y => `<option value="${y}">${y}</option>`).join('');
  select.value = currentYear;
}

function renderMonthSelect() {
  const select = document.getElementById('monthSelect');
  const opts = monthsForYear(currentYear);
  select.innerHTML = `<option value="${ALL_VALUE}">${t('ins.all_months')}</option>` +
    opts.map(m => `<option value="${m}">${localeMonthName(parseInt(m, 10) - 1) || m}</option>`).join('');
  select.value = opts.includes(currentMonth) ? currentMonth : ALL_VALUE;
  currentMonth = select.value;
}

/* Week options come from whichever weeks actually have chart_data for the
   resolved period (currentPeriod, which Month/Year resolve to). Disabled
   entirely when no specific month is in view (Global spans many months, so
   "week 2" would be ambiguous). */
function weeksForCurrentPeriod() {
  if (currentPeriod === 'GLOBAL') return [];
  const periodData = (INSIGHTS.chart_data && INSIGHTS.chart_data[currentPeriod]) || {};
  return Object.keys(periodData.weeks || {}).sort((a, b) => +a - +b);
}

function daysInCurrentMonth() {
  return (INSIGHTS.days_in_month && INSIGHTS.days_in_month[currentPeriod]) || 31;
}

function renderWeekSelect() {
  const select = document.getElementById('weekSelect');
  const weeks = weeksForCurrentPeriod();
  const disabled = currentPeriod === 'GLOBAL';
  select.disabled = disabled;
  select.innerHTML = `<option value="${ALL_VALUE}">${t('ins.all_weeks')}</option>` +
    weeks.map(w => {
      const startDay = (+w - 1) * 7 + 1;
      const endDay = Math.min(+w * 7, daysInCurrentMonth());
      return `<option value="${w}">${t('ins.week_opt', { w, a: startDay, b: endDay })}</option>`;
    }).join('');
  select.value = weeks.includes(currentWeek) ? currentWeek : ALL_VALUE;
  currentWeek = select.value;
}

/* Per the spec: if no week is chosen, Day lists every day 1..last-day-of-
   month. If a week IS chosen, Day narrows to just that week's days. */
function renderDaySelect() {
  const select = document.getElementById('daySelect');
  const disabled = currentPeriod === 'GLOBAL';
  select.disabled = disabled;

  let dayNumbers;
  if (disabled) {
    dayNumbers = [];
  } else if (currentWeek !== ALL_VALUE) {
    const startDay = (+currentWeek - 1) * 7 + 1;
    const endDay = Math.min(+currentWeek * 7, daysInCurrentMonth());
    dayNumbers = Array.from({ length: endDay - startDay + 1 }, (_, i) => startDay + i);
  } else {
    dayNumbers = Array.from({ length: daysInCurrentMonth() }, (_, i) => i + 1);
  }

  select.innerHTML = `<option value="${ALL_VALUE}">${t('ins.all_days')}</option>` +
    dayNumbers.map(d => `<option value="${String(d).padStart(2, '0')}">${t('ins.day_opt', { d })}</option>`).join('');
  const dayVals = dayNumbers.map(d => String(d).padStart(2, '0'));
  select.value = dayVals.includes(currentDay) ? currentDay : ALL_VALUE;
  currentDay = select.value;
}

/* Resolves the (year, month) dropdown selection to an actual period key
   present in insights.json, falling back sensibly if that exact combo
   isn't tracked (e.g. only one side of the pair was narrowed down). This
   keeps working the same way even once the dataset spans more years/months. */
function resolvePeriod() {
  if (currentYear === ALL_VALUE && currentMonth === ALL_VALUE) return 'GLOBAL';

  if (currentYear !== ALL_VALUE && currentMonth !== ALL_VALUE) {
    const exact = periodsParsed.find(p => p.year === currentYear && p.month === currentMonth);
    if (exact) return exact.key;
  }
  if (currentYear !== ALL_VALUE && currentMonth === ALL_VALUE) {
    const matches = periodsParsed.filter(p => p.year === currentYear).sort((a, b) => b.month.localeCompare(a.month));
    if (matches.length) return matches[0].key;
  }
  if (currentYear === ALL_VALUE && currentMonth !== ALL_VALUE) {
    const matches = periodsParsed.filter(p => p.month === currentMonth).sort((a, b) => b.year.localeCompare(a.year));
    if (matches.length) return matches[0].key;
  }
  return 'GLOBAL';
}

function bindPeriodControls() {
  document.getElementById('yearSelect').addEventListener('change', e => {
    currentYear = e.target.value;
    renderMonthSelect();
    currentPeriod = resolvePeriod();
    currentWeek = ALL_VALUE;
    currentDay = ALL_VALUE;
    renderWeekSelect();
    renderDaySelect();
    renderBlocks();
  });
  document.getElementById('monthSelect').addEventListener('change', e => {
    currentMonth = e.target.value;
    currentPeriod = resolvePeriod();
    currentWeek = ALL_VALUE;
    currentDay = ALL_VALUE;
    renderWeekSelect();
    renderDaySelect();
    renderBlocks();
  });
  document.getElementById('weekSelect').addEventListener('change', e => {
    currentWeek = e.target.value;
    currentDay = ALL_VALUE;
    renderDaySelect();
    renderBlocks();
  });
  document.getElementById('daySelect').addEventListener('change', e => {
    currentDay = e.target.value;
    // Picking an exact day that falls outside the current week selection
    // (or with week left on "All") is fine either way -- just make sure
    // the week dropdown doesn't silently disagree with it.
    if (currentDay !== ALL_VALUE && currentWeek !== ALL_VALUE) {
      const dayNum = parseInt(currentDay, 10);
      const startDay = (+currentWeek - 1) * 7 + 1;
      const endDay = Math.min(+currentWeek * 7, daysInCurrentMonth());
      if (dayNum < startDay || dayNum > endDay) currentWeek = ALL_VALUE;
    }
    renderWeekSelect();
    renderBlocks();
  });
}

function bindTimingControls() {
  document.getElementById('timingTimezoneSelect').addEventListener('change', e => {
    currentTimezone = e.target.value;
    renderTimingCharts();
  });
  document.getElementById('timingCountrySelect').addEventListener('change', e => {
    currentCountry = e.target.value;
    renderTimingCharts();
  });
}

/* Only regions with enough data in the chosen period are offered (a region needs enough streams
   for the per-game charts too), so no dropdown slot is spent on a region that would only show
   "not enough data". If the chosen region drops out when the period changes, fall back to all. */
function availableRegions() {
  const bucket = currentTimingBucket();
  return Object.keys(bucket)
    .filter(c => c !== 'ALL' && bucket[c] && Object.values(bucket[c]).some(m => m && m.daily_stack_c))
    .sort((a, b) => a.localeCompare(b));
}

function renderCountrySelect() {
  const select = document.getElementById('timingCountrySelect');
  const countries = availableRegions();
  if (currentCountry !== 'ALL' && !countries.includes(currentCountry)) currentCountry = 'ALL';
  select.innerHTML = `<option value="ALL">${t('common.all_regions')}</option>` +
    countries.map(c => `<option value="${c}">${c}</option>`).join('');
  select.value = currentCountry;
}

/* ---------- Granularity resolution shared by chart_data and schedule_charts ---------- */

function currentGranularity() {
  if (currentPeriod !== 'GLOBAL' && currentDay !== ALL_VALUE) return { type: 'day', key: currentDay };
  if (currentPeriod !== 'GLOBAL' && currentWeek !== ALL_VALUE) return { type: 'week', key: currentWeek };
  return { type: 'base' };
}

function currentChartData() {
  const periodData = (INSIGHTS.chart_data && INSIGHTS.chart_data[currentPeriod]) || {};
  const g = currentGranularity();
  if (g.type === 'day') return (periodData.days || {})[g.key] || {};
  if (g.type === 'week') return (periodData.weeks || {})[g.key] || {};
  return periodData.base || {};
}

function currentPeriodLabel() {
  if (currentPeriod === 'GLOBAL') return t('ins.period_all');
  const g = currentGranularity();
  if (g.type === 'day') return `${currentPeriod}-${g.key}`;
  if (g.type === 'week') return t('ins.period_week', { period: currentPeriod, w: g.key });
  return currentPeriod;
}

/* ---------- Main chart blocks: q1, q2, q3, q6, q8, distribution ---------- */

function renderBlocks() {
  const label = currentPeriod === 'GLOBAL' ? t('ins.showing_all') : t('ins.showing', { label: currentPeriodLabel() });
  document.getElementById('periodCurrent').textContent = label;

  const cd = currentChartData();
  const periodLabel = currentPeriodLabel();

  document.getElementById('insightBlocksPre').innerHTML = [
    chartBlockHtml('q1', t('ins.title.q1'), scatterBlock(cd.q1, periodLabel)),
    chartBlockHtml('q2', t('ins.title.q2'), q2Block(cd.q2, periodLabel), potentialDetails()),
    chartBlockHtml('q3', t('ins.title.q3'), q3Block(cd.q3, periodLabel)),
  ].join('');

  document.getElementById('insightBlocksPost').innerHTML = [
    chartBlockHtml('q8', t('ins.title.q8'), q8Block(cd.q8, periodLabel)),
    chartBlockHtml('distribution', t('ins.title.dist'), distributionBlock(cd.distribution, periodLabel)),
  ].join('');

  wireUpChartBlocks(document.getElementById('insightBlocksPre'));
  wireUpChartBlocks(document.getElementById('insightBlocksPost'));

  renderTimingCharts();
}

/* Under every chart title: the filters actually applied right now. The top Year / Month / Week /
   Day filter is the main one for every chart; the four day/hour charts add their own Timezone and
   Region on top of it. */
function scopeLine(kind) {
  const period = currentPeriod === 'GLOBAL' ? t('ins.period_all') : currentPeriodLabel();
  let html = `<span class="chart-scope">${t('ins.applied.top', { period: escapeHtml(period) })}</span>`;
  if (kind === 'timing') {
    const region = currentCountry === 'ALL' ? t('ins.region_all') : currentCountry;
    const tz = currentTimezone === 'standardized' ? t('ins.tz_label.utc') : t('ins.tz_label.local');
    html += ` <span class="chart-scope own">${t('ins.applied.own', { tz, region: escapeHtml(region) })}</span>`;
  }
  return html;
}

/* Charts built from Steam data (player counts, reviews) carry the source credit. */
const STEAM_CHARTS = new Set(['q1', 'q2', 'q3', 'q8']);

function chartBlockHtml(key, title, inner, extra = '') {
  return `<div class="insight-block" data-chart-key="${key}">${inner.svg}
    <div>
      <h3>${title}</h3>
      ${scopeLine('period')}
      <p>${inner.desc ? escapeHtml(inner.desc) : t('ins.no_desc')}</p>
      ${extra}
      ${STEAM_CHARTS.has(key) ? `<p class="data-credit">${t('common.data_source')}</p>` : ''}
    </div>
  </div>`;
}

function potentialDetails() {
  const pot = (SITE_DATA && SITE_DATA.methodology && SITE_DATA.methodology.potential) || null;
  if (!pot || !pot.rows) return '';
  return `<details class="info-details formula-details"><summary>${t('ins.q2.formula_summary')}</summary><div class="info-body">${potentialFormulaHtml(pot)}</div></details>`;
}

function renderNewbieMore() {
  const el = document.getElementById('newbieMore');
  if (!el) return;
  const b = (k, text) => `<button type="button" class="newbie-jump small" data-jump="${k}">${text}</button>`;
  el.innerHTML = t('ins.guide.more', {
    b1: b('q6', t('ins.guide.more1')), b2: b('q1', t('ins.guide.more2')),
    b3: b('q3', t('ins.guide.more3')), b4: b('q8', t('ins.guide.more4')),
  });
}

function wireUpChartBlocks(container) {
  container.querySelectorAll('.insight-block').forEach(block => {
    if (block.dataset.chartKey) block.id = 'chart-' + block.dataset.chartKey;
    initChartInteractivity(block);
    GRDownload.attach(block, {
      title: () => (block.querySelector('h3') || {}).textContent || 'chart',
      subtitle: () => currentPeriodLabel() + (block.closest('#timingCharts') ? ` · ${currentCountry === 'ALL' ? t('ins.region_all') : currentCountry} · ${currentTimezone === 'standardized' ? 'UTC' : t('common.local')}` : ''),
    });
    const wrap = block.querySelector('.chart-zoom-wrap');
    if (wrap) initGraphZoom(block, wrap);
  });
  container.querySelectorAll('[data-scale-toggle]').forEach(btn => {
    btn.addEventListener('click', evt => {
      evt.stopPropagation();
      distScaleMode = btn.dataset.scaleToggle;
      renderDistributionOnly();
    });
  });
  container.querySelectorAll('[data-view-toggle]').forEach(btn => {
    btn.addEventListener('click', evt => {
      evt.stopPropagation();
      const chartKey = btn.closest('.insight-block').dataset.chartKey;
      if (chartKey === 'q4') q4ViewMode = btn.dataset.viewToggle;
      if (chartKey === 'q6') q6ViewMode = btn.dataset.viewToggle;
      renderTimingCharts();
    });
  });
  container.querySelectorAll('[data-game]').forEach(el => {
    el.addEventListener('click', () => {
      const game = el.dataset.game;
      setSelectedGame(selectedGame === game ? null : game);
    });
  });
  applyGameFilter(container);
}

/* Cross-chart game filter: clicking any game element (a Q1 point, a Q2
   bar, a stacked segment, or a stacked-chart legend row) highlights that
   same game everywhere it appears on the page and dims everything else,
   so you can trace one title's footprint across every chart at once.
   Clicking the same game again (or the chip) clears it. */
function setSelectedGame(game) {
  selectedGame = game;
  const chip = document.getElementById('gameFilterChip');
  if (game) {
    chip.style.display = 'inline-flex';
    chip.innerHTML = t('ins.filter_chip', { game: escapeHtml(game) });
  } else {
    chip.style.display = 'none';
    chip.innerHTML = '';
  }
  applyGameFilter(document);
}

function applyGameFilter(scope) {
  const els = scope.querySelectorAll('[data-game]');
  els.forEach(el => {
    if (!selectedGame) {
      el.style.opacity = '';
      el.classList.remove('game-filter-match');
      return;
    }
    const match = el.dataset.game === selectedGame;
    el.classList.toggle('game-filter-match', match);
    el.style.opacity = match ? '' : '0.12';
  });
}

document.addEventListener('DOMContentLoaded', () => {
  const chip = document.getElementById('gameFilterChip');
  if (chip) chip.addEventListener('click', () => setSelectedGame(null));
});

/* ---------- Newbie guide: "start here" jump buttons ---------- */

function bindNewbieGuide() {
  document.addEventListener('click', e => {
    const btn = e.target.closest('[data-jump]');
    if (!btn) return;
    const target = document.getElementById('chart-' + btn.dataset.jump);
    if (!target) return;
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    target.classList.remove('guide-flash');
    void target.offsetWidth; // restart the animation if clicked twice
    target.classList.add('guide-flash');
  });
  document.querySelectorAll('[data-guide-reset]').forEach(btn => {
    btn.addEventListener('click', () => {
      distScaleMode = 'log10';
      q6ViewMode = 'pie';
      renderBlocks();
    });
  });
}

function toggleRow(options, activeValue, attrName) {
  return `<div class="chart-toggle-row">${options.map(opt =>
    `<button type="button" class="chart-toggle-btn${opt.value === activeValue ? ' active' : ''}" data-${attrName}="${opt.value}">${opt.label}</button>`
  ).join('')}</div>`;
}

function chartWrap(svg, extra = '') {
  return `<div class="chart-zoom-wrap-outer">${extra}<div class="chart-zoom-wrap">${svg}</div></div>`;
}

function emptyChart() {
  return `<div class="empty-state">${t('ins.no_chart')}</div>`;
}

/* p-values are shown as "= 0.0123" or, when tiny, "< 0.001" (never as 0 or in scientific notation). */
function formatP(p) {
  return p < 0.001 ? '< 0.001' : '= ' + p.toFixed(p < 0.01 ? 4 : 3);
}

function scatterBlock(d, periodLabel) {
  if (!d || !d.points || !d.points.length) return { svg: emptyChart(), desc: null };
  const strength = t(Math.abs(d.r) > 0.7 ? 'ins.q1.strong' : Math.abs(d.r) > 0.4 ? 'ins.q1.moderate' : 'ins.q1.weak');
  const direction = t(d.r > 0 ? 'ins.q1.up' : 'ins.q1.down');
  const sig = t(d.p < 0.05 ? 'ins.q1.real' : 'ins.q1.noise');
  const desc = t('ins.q1.desc', { strength, r: d.r.toFixed(2), period: periodLabel, direction, n: fmt(d.n), sig, p: formatP(d.p) });
  return { svg: chartWrap(svgScatterChart(d.points, d)), desc };
}

function q2Block(d, periodLabel) {
  if (!d || !d.top || !d.top.length) return { svg: emptyChart(), desc: null };
  const top = d.top[0], second = d.top[1];
  const hasBottom = d.bottom && d.bottom.length;
  const worst = hasBottom ? d.bottom[d.bottom.length - 1] : null;
  const gapNote = second
    ? (top.score - second.score > 0.15
      ? t('ins.q2.gap_big', { second: second.game })
      : t('ins.q2.gap_small', { second: second.game }))
    : '';
  const spreadNote = worst
    ? t('ins.q2.spread', { worst: worst.game, score: worst.score.toFixed(2), spread: (top.score - worst.score).toFixed(2) })
    : '';
  const desc = t('ins.q2.desc', { top: top.game, period: periodLabel, gap: gapNote, spread: spreadNote });
  const items = [
    { divider: true, label: t('ins.q2.top5') },
    ...d.top.map(g => ({ label: g.game, value: g.score, group: 'top' })),
    ...(hasBottom ? [{ divider: true, label: t('ins.q2.bottom5') }, ...d.bottom.map(g => ({ label: g.game, value: g.score, group: 'bottom' }))] : []),
  ];
  return {
    svg: chartWrap(svgHorizontalBarChart(items, {
      valueLabel: t('ins.q2.value'),
      format: v => v.toFixed(2),
      colorFor: it => it.group === 'bottom' ? 'var(--tally)' : 'var(--cue)',
      itemsAreGames: true,
    })),
    desc,
  };
}

function q3Block(d, periodLabel) {
  if (!d || !d.features || !d.features.length) return { svg: emptyChart(), desc: null };
  const top = d.features[0], second = d.features[1];
  const fit = t(d.r2 > 0.7 ? 'ins.q3.fit_high' : d.r2 > 0.3 ? 'ins.q3.fit_mid' : 'ins.q3.fit_low');
  const desc = t('ins.q3.desc', { top: featureLabel(top.feature), next: second ? t('ins.q3.next', { second: featureLabel(second.feature) }) : '', period: periodLabel, fit, r2: d.r2.toFixed(2), mae: fmt(Math.round(d.mae)), n: fmt(d.n) });
  const items = d.features.map(f => ({ label: featureLabel(f.feature), value: f.importance }));
  return { svg: chartWrap(svgHorizontalBarChart(items, { color: 'var(--amber)', valueLabel: t('ins.q3.value'), format: v => v.toFixed(3) })), desc };
}

function q8Block(d, periodLabel) {
  if (!d || !d.metrics || !d.metrics.length) return { svg: emptyChart(), desc: null };
  const best = d.metrics.reduce((a, b) => Math.abs(b.r) > Math.abs(a.r) ? b : a);
  const metricLabel = m => ({ 'Scoring Logic': t('ins.q8.label.scoring'), 'Current Viewers': t('ins.q8.label.viewers'), 'Peak Players': t('ins.q8.label.peak') }[m.label] || m.label);
  const bestLabel = metricLabel(best);
  const verdict = best.label === 'Scoring Logic'
    ? t('ins.q8.good')
    : t('ins.q8.other', { best: bestLabel });
  const desc = t('ins.q8.desc', { period: periodLabel, best: bestLabel, r: best.r.toFixed(3), verdict, n: fmt(d.n) });
  const labels = d.metrics.map(metricLabel);
  const values = d.metrics.map(m => m.r);
  const bestIdx = d.metrics.indexOf(best);
  return { svg: chartWrap(svgBarChart(labels, values, { color: 'var(--cue)', highlight: bestIdx, allowNegative: true, tipSuffix: t('ins.q8.suffix'), axisFormat: v => v.toFixed(2) })), desc };
}

function distributionBlock(d, periodLabel) {
  if (!d || !d.counts || !d.counts.length) return { svg: emptyChart(), desc: null };
  const desc = t('ins.dist.desc', { period: periodLabel, median: fmt(Math.round(d.median)), p90: fmt(Math.round(d.p90)), n: fmt(d.n) }) + t(distScaleMode === 'log10' ? 'ins.dist.log' : 'ins.dist.lin');
  const toggle = toggleRow([{ value: 'linear', label: t('ins.dist.linear') }, { value: 'log10', label: t('ins.dist.log10') }], distScaleMode, 'scale-toggle');
  return { svg: chartWrap(svgHistogramChart(d.bins, d.counts, { scale: distScaleMode }), toggle), desc };
}

function renderDistributionOnly() {
  const cd = currentChartData();
  const periodLabel = currentPeriodLabel();
  const old = document.querySelector('#insightBlocksPost .insight-block[data-chart-key="distribution"]');
  if (!old) return;
  const html = chartBlockHtml('distribution', t('ins.title.dist'), distributionBlock(cd.distribution, periodLabel));
  old.outerHTML = html;
  wireUpChartBlocks(document.getElementById('insightBlocksPost'));
}

/* ---------- Timing signals: Q4/Q5/Q6/Q7 as client-rendered interactive charts ---------- */

/* The per-game stacks are stored compactly in insights.json (one row of [game1..game5, others] per
   day / hour, game names listed once -- see EDA.py _compact_stack_rows). Expand them once into the
   segment objects the stacked charts draw. */
function expandStacks(series) {
  if (!series || series._expanded) return series;
  series._expanded = true;
  const build = (rows, games, keys) => rows.map((r, i) => {
    const segments = games.map((g, j) => ({ game: g, viewers: r[j] || 0 }));
    const others = r[games.length] || 0;
    if (others > 0) segments.push({ game: 'Others', viewers: others });
    return { key: keys[i], segments, total: r.reduce((a, b) => a + (b || 0), 0) };
  });
  if (series.daily_stack_c && series.daily_stack_games) {
    series.daily_stack = build(series.daily_stack_c, series.daily_stack_games, DAY_ORDER_FULL);
  }
  if (series.hourly_stack_c && series.hourly_stack_games) {
    series.hourly_stack = build(series.hourly_stack_c, series.hourly_stack_games, Array.from({ length: 24 }, (_, h) => h));
  }
  return series;
}

/* The series for the current period + region + clock. A region that has no entry in this period
   (too few streams) gets NO series -- the charts then say so -- instead of quietly drawing the
   all-regions numbers under the region's name. */
function currentTimingBucket() {
  const periodData = (INSIGHTS.schedule_charts && INSIGHTS.schedule_charts[currentPeriod]) || {};
  const g = currentGranularity();
  return (g.type === 'day' ? (periodData.days || {})[g.key]
    : g.type === 'week' ? (periodData.weeks || {})[g.key]
    : periodData.base) || {};
}

function currentTimingSeries() {
  const countryData = currentTimingBucket()[currentCountry] || null;
  if (!countryData) return null;
  return expandStacks(countryData[currentTimezone] || countryData['standardized'] || null);
}

/* Q4's "By game" view and Q6 need the per-game breakdown for the selected region. */
function timingSeriesForStacks() {
  const series = currentTimingSeries();
  const has = !!(series && (series.hourly_stack || series.daily_stack));
  return { series: has ? series : null, fellBack: false };
}

function stackMissingNote(regionLabel) {
  return `<div class="chart-fallback-note">${t('ins.fallback_note', { region: escapeHtml(regionLabel) })}</div>`;
}

function renderTimingCharts() {
  renderCountrySelect();
  const container = document.getElementById('timingCharts');
  const series = currentTimingSeries();
  const regionLabel = currentCountry === 'ALL' ? t('ins.region_all') : currentCountry;
  const tzLabel = currentTimezone === 'standardized' ? t('ins.tz_label.utc') : t('ins.tz_label.local');

  if (!series) {
    container.innerHTML = `<div class="empty-state">${t('ins.no_timing', { region: escapeHtml(regionLabel) })}</div>`;
    return;
  }

  const dailyStreamers = DAY_ORDER_FULL.map(d => series.daily_streamers[d] ?? 0);
  const dailyRatio = DAY_ORDER_FULL.map(d => series.daily_viewer_per_streamer[d] ?? 0);
  const hourlyViewers = Array.from({ length: 24 }, (_, h) => series.hourly_avg_viewers[h] ?? 0);
  const dayShort = DAY_ORDER_FULL.map(d => dayShortLabel(d));

  const peakDayIdx = argmax(dailyStreamers);
  const quietDayIdx = argmin(dailyStreamers);
  const peakHourIdx = argmax(hourlyViewers);
  const quietHourIdx = argmin(hourlyViewers);
  const bestRatioIdx = argmax(dailyRatio);
  const worstRatioIdx = argmin(dailyRatio);

  const q4desc = dailyStreamers.some(v => v > 0)
    ? t('ins.q4.desc', { region: escapeHtml(regionLabel), tz: tzLabel, peak: dayLabel(DAY_ORDER_FULL[peakDayIdx]), quiet: dayLabel(DAY_ORDER_FULL[quietDayIdx]), n: fmt(series.sample_count) })
    : t('ins.no_pattern');
  const q5desc = hourlyViewers.some(v => v > 0)
    ? t('ins.q5.desc', { region: escapeHtml(regionLabel), peak: String(peakHourIdx).padStart(2, '0'), quiet: String(quietHourIdx).padStart(2, '0'), tz: tzLabel })
    : t('ins.no_pattern');
  const q7desc = dailyRatio.some(v => v > 0)
    ? t('ins.q7.desc', { best: dayLabel(DAY_ORDER_FULL[bestRatioIdx]), region: escapeHtml(regionLabel), worst: dayLabel(DAY_ORDER_FULL[worstRatioIdx]) })
    : t('ins.no_pattern');

  const q4Toggle = toggleRow([{ value: 'simple', label: t('ins.q4.toggle.simple') }, { value: 'stacked', label: t('ins.q4.toggle.stacked') }], q4ViewMode, 'view-toggle');
  const q4Html = q4ViewMode === 'stacked' ? q4StackedHtml(regionLabel, tzLabel) : chartWrap(svgBarChart(dayShort, dailyStreamers, { color: 'var(--cue)', highlight: peakDayIdx }), q4Toggle);
  const q4Desc = q4ViewMode === 'stacked' ? q4StackedDesc(regionLabel) : q4desc;

  const q6Toggle = toggleRow([{ value: 'stacked', label: t('ins.q6.toggle.stacked') }, { value: 'pie', label: t('ins.q6.toggle.pie') }], q6ViewMode, 'view-toggle');
  const { html: q6Html, desc: q6Desc } = q6Content(regionLabel, q6Toggle);

  container.innerHTML = `
    <div class="insight-block" data-chart-key="q4">
      ${q4Html}
      <div>
        <h3>${t('ins.title.q4')}</h3>
        ${scopeLine('timing')}
        <p>${q4Desc}</p>
      </div>
    </div>
    <div class="insight-block" data-chart-key="q5">
      ${chartWrap(svgLineChart(Array.from({ length: 24 }, (_, h) => String(h).padStart(2, '0')), hourlyViewers, { color: 'var(--amber)' }))}
      <div>
        <h3>${t('ins.title.q5')}</h3>
        ${scopeLine('timing')}
        <p>${q5desc}</p>
      </div>
    </div>
    <div class="insight-block" data-chart-key="q6">
      ${q6Html}
      <div>
        <h3>${t('ins.title.q6')}</h3>
        ${scopeLine('timing')}
        <p>${q6Desc}</p>
      </div>
    </div>
    <div class="insight-block" data-chart-key="q7">
      ${chartWrap(svgBarChart(dayShort, dailyRatio, { color: 'var(--cue)', highlight: bestRatioIdx }))}
      <div>
        <h3>${t('ins.title.q7')}</h3>
        ${scopeLine('timing')}
        <p>${q7desc}</p>
      </div>
    </div>
  `;
  wireUpChartBlocks(container);
}

function q4StackedHtml(regionLabel, tzLabel) {
  const { series, fellBack } = timingSeriesForStacks();
  const toggle = toggleRow([{ value: 'simple', label: t('ins.q4.toggle.simple') }, { value: 'stacked', label: t('ins.q4.toggle.stacked') }], q4ViewMode, 'view-toggle');
  if (!series || !series.daily_stack) return chartWrap(emptyChart(), toggle + stackMissingNote(regionLabel));
  const dayShort = DAY_ORDER_FULL.map(d => dayShortLabel(d));
  const stack = DAY_ORDER_FULL.map(d => series.daily_stack.find(s => s.key === d) || { key: d, segments: [], total: 0 });
  const fallbackNote = fellBack ? `<div class="chart-fallback-note">${t('ins.fallback_note', { region: escapeHtml(regionLabel) })}</div>` : '';
  return chartWrap(svgStackedBarChart(stack, series.daily_stack_games, { axisLabels: dayShort, peakKey: series.daily_stack_peak_day }), toggle + fallbackNote);
}

function q4StackedDesc(regionLabel) {
  const { series, fellBack } = timingSeriesForStacks();
  if (!series || !series.daily_stack) return t('ins.q4s.none');
  const peakDay = series.daily_stack_peak_day;
  const region = fellBack ? t('ins.region_all') : regionLabel;
  return t('ins.q4s.desc', { day: dayLabel(peakDay), region: escapeHtml(region) });
}

function q6Content(regionLabel, toggle) {
  const { series, fellBack } = timingSeriesForStacks();
  if (!series || !series.hourly_stack || !series.hourly_stack.length) {
    return { html: chartWrap(emptyChart(), toggle + stackMissingNote(regionLabel)), desc: t('ins.q6.none') };
  }
  const peakRow = series.hourly_stack[series.peak_hour];
  const leader = (peakRow.segments || []).filter(s => s.game !== 'Others').sort((a, b) => b.viewers - a.viewers)[0];
  const leaderShare = leader ? (leader.viewers / series.peak_hour_total * 100).toFixed(1) : null;
  const others = (peakRow.segments || []).find(s => s.game === 'Others');
  const region = fellBack ? t('ins.region_all') : regionLabel;
  const othersNote = others ? t('ins.q6.others_note', { pct: (others.viewers / series.peak_hour_total * 100).toFixed(1) }) : '';
  const fallbackNote = fellBack ? `<div class="chart-fallback-note">${t('ins.fallback_note', { region: escapeHtml(regionLabel) })}</div>` : '';
  const hourStr = String(series.peak_hour).padStart(2, '0');

  if (q6ViewMode === 'pie') {
    const slices = (peakRow.segments || []).map(s => ({ label: s.game, value: s.viewers }));
    const desc = leader
      ? t('ins.q6.pie', { hour: hourStr, region: escapeHtml(region), leader: leader.game, share: leaderShare, others: othersNote })
      : t('ins.q6.pie_nol', { region: escapeHtml(region) });
    return { html: chartWrap(svgDonutChartWithLegend(slices), toggle) + fallbackNote, desc };
  }
  const desc = leader
    ? t('ins.q6.stack', { hour: hourStr, leader: leader.game, share: leaderShare, region: escapeHtml(region), others: othersNote })
    : t('ins.q6.stack_nol', { region: escapeHtml(region) });
  return {
    html: chartWrap(svgStackedBarChart(series.hourly_stack, series.hourly_stack_games, {
      axisLabels: Array.from({ length: 24 }, (_, h) => String(h).padStart(2, '0')),
      peakKey: series.peak_hour, tickEvery: 3,
    }), toggle) + fallbackNote,
    desc,
  };
}

function argmax(arr) {
  let idx = 0;
  for (let i = 1; i < arr.length; i++) if ((arr[i] ?? -Infinity) > (arr[idx] ?? -Infinity)) idx = i;
  return idx;
}
function argmin(arr) {
  let idx = 0;
  for (let i = 1; i < arr.length; i++) if ((arr[i] ?? Infinity) < (arr[idx] ?? Infinity)) idx = i;
  return idx;
}

/* The model's input columns have technical names in the data (current_players ...); readers get a
   plain-language label in their own language instead. Unknown names pass through unchanged. */
function featureLabel(name) {
  const key = 'ins.feat.' + String(name).toLowerCase();
  const label = t(key);
  return label && label !== key ? label : name;
}

function gameLabel(g) { return g === 'Others' ? t('ins.others') : g; }

function escapeHtml(s) {
  const div = document.createElement('div');
  div.textContent = s;
  return div.innerHTML;
}
function escAttr(s) {
  return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
}

/* ============================================================
   Chart drawing helpers -- plain inline SVG, no chart library.
   Every hoverable/clickable element carries data-tip (consumed by
   initChartInteractivity in common.js) instead of a native <title>,
   so hover AND click both work consistently across desktop/touch.
   ============================================================ */

/* Left padding that always fits the widest y-axis label. The axis font is 10px
   monospace (~6.2px per character); the old fixed 44-54px clipped 7-digit
   numbers such as 9,202,225 on the left edge of the chart. */
function axisPadL(labels, minPad) {
  const longest = Math.max(0, ...labels.map(l => String(l).length));
  return Math.max(minPad, Math.ceil(longest * 6.4) + 16);
}

function svgBarChart(labels, values, opts = {}) {
  const width = 560, height = 230;
  const maxV = Math.max(1e-9, ...values.map(v => Math.abs(v || 0)));
  const axisFmt = opts.axisFormat || (v => fmt(v));
  const padL = axisPadL([0, 1, 2].map(g => axisFmt((maxV * g) / 2)), 44), padR = 14, padT = 14, padB = 28;
  const innerW = width - padL - padR, innerH = height - padT - padB;
  const allowNeg = !!opts.allowNegative;
  const hasPos = values.some(v => (v || 0) > 0);
  const hasNeg = values.some(v => (v || 0) < 0);
  // Only split the chart 50/50 above/below zero when values actually mix
  // sign; an all-negative (or all-positive) set gets the full height
  // instead of wasting half the chart on a side nothing uses.
  let zeroY, usableH;
  if (allowNeg && hasPos && hasNeg) {
    zeroY = padT + innerH / 2; usableH = innerH / 2;
  } else if (allowNeg && hasNeg && !hasPos) {
    zeroY = padT; usableH = innerH;
  } else {
    zeroY = padT + innerH; usableH = innerH;
  }
  const n = labels.length;
  const slot = innerW / n;
  const barW = slot * 0.6;
  let bars = '';
  labels.forEach((lab, i) => {
    const v = values[i] || 0;
    const h = (Math.abs(v) / maxV) * usableH;
    const x = padL + i * slot + (slot - barW) / 2;
    const y = v >= 0 ? zeroY - h : zeroY;
    const isHi = i === opts.highlight;
    const tip = `<strong>${escapeHtml(lab)}</strong><br>${fmt(Math.round(v * 1000) / 1000)}${opts.tipSuffix || ''}`;
    bars += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(0, h).toFixed(1)}" rx="3" fill="${opts.color || 'var(--cue)'}" opacity="${isHi ? 1 : 0.55}" data-tip="${escAttr(tip)}"/>`;
    bars += `<text x="${(x + barW / 2).toFixed(1)}" y="${height - padB + 16}" text-anchor="middle" class="chart-axis-label">${lab}</text>`;
  });
  let grid = '';
  if (allowNeg && hasPos && hasNeg) {
    grid += `<line x1="${padL}" x2="${width - padR}" y1="${zeroY.toFixed(1)}" y2="${zeroY.toFixed(1)}" class="chart-grid"/>`;
  } else {
    for (let g = 0; g <= 2; g++) {
      const gy = padT + innerH - (innerH * g) / 2;
      const val = (maxV * g) / 2;
      grid += `<line x1="${padL}" x2="${width - padR}" y1="${gy.toFixed(1)}" y2="${gy.toFixed(1)}" class="chart-grid"/>`;
      grid += `<text x="${padL - 8}" y="${(gy + 4).toFixed(1)}" text-anchor="end" class="chart-axis-label">${axisFmt(val)}</text>`;
    }
  }
  return `<svg viewBox="0 0 ${width} ${height}" class="mini-chart" preserveAspectRatio="xMidYMid meet">${grid}${bars}</svg>`;
}

function svgLineChart(labels, values, opts = {}) {
  const width = 560, height = 230;
  const maxV = Math.max(1, ...values.map(v => v || 0));
  const padL = axisPadL([0, 1, 2].map(g => fmt(Math.round((maxV * g) / 2))), 44), padR = 14, padT = 14, padB = 28;
  const innerW = width - padL - padR, innerH = height - padT - padB;
  const n = labels.length;
  const stepX = n > 1 ? innerW / (n - 1) : 0;
  const points = values.map((v, i) => {
    const x = padL + i * stepX;
    const y = padT + innerH - ((v || 0) / maxV) * innerH;
    return [x, y];
  });
  const pathD = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const areaD = `${pathD} L${points[points.length - 1][0].toFixed(1)},${(padT + innerH).toFixed(1)} L${points[0][0].toFixed(1)},${(padT + innerH).toFixed(1)} Z`;
  const dots = points.map((p, i) => {
    const tip = `${labels[i]}:00 &mdash; <strong>${fmt(Math.round(values[i]))}</strong> ${t('ins.tip.avg_viewers')}`;
    return `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="4" fill="${opts.color || 'var(--cue)'}" data-tip="${escAttr(tip)}"/>`;
  }).join('');
  const tickEvery = Math.ceil(n / 8);
  const xlabels = labels.map((lab, i) => (i % tickEvery === 0)
    ? `<text x="${points[i][0].toFixed(1)}" y="${height - padB + 16}" text-anchor="middle" class="chart-axis-label">${lab}</text>` : '').join('');
  let grid = '';
  for (let g = 0; g <= 2; g++) {
    const gy = padT + innerH - (innerH * g) / 2;
    const val = Math.round((maxV * g) / 2);
    grid += `<line x1="${padL}" x2="${width - padR}" y1="${gy.toFixed(1)}" y2="${gy.toFixed(1)}" class="chart-grid"/>`;
    grid += `<text x="${padL - 8}" y="${(gy + 4).toFixed(1)}" text-anchor="end" class="chart-axis-label">${fmt(val)}</text>`;
  }
  return `<svg viewBox="0 0 ${width} ${height}" class="mini-chart" preserveAspectRatio="xMidYMid meet">
    ${grid}
    <path d="${areaD}" fill="${opts.color || 'var(--cue)'}" opacity="0.12" stroke="none"/>
    <path d="${pathD}" fill="none" stroke="${opts.color || 'var(--cue)'}" stroke-width="2.2"/>
    ${dots}
    ${xlabels}
  </svg>`;
}

/* End points of the least-squares line, clipped to the plot box (null if it never enters it). */
function trendEndpoints(d, maxX, maxY) {
  if (!d || d.slope == null || d.intercept == null) return null;
  const f = x => d.intercept + d.slope * x;
  let x1 = 0, x2 = maxX, y1 = f(x1), y2 = f(x2);
  if (d.slope !== 0) {
    const xAt = y => (y - d.intercept) / d.slope;
    if (y1 < 0) { x1 = xAt(0); y1 = 0; } else if (y1 > maxY) { x1 = xAt(maxY); y1 = maxY; }
    if (y2 < 0) { x2 = xAt(0); y2 = 0; } else if (y2 > maxY) { x2 = xAt(maxY); y2 = maxY; }
  } else if (y1 < 0 || y1 > maxY) {
    return null;
  }
  return x1 < x2 ? { x1, y1, x2, y2 } : null;
}

function svgScatterChart(points, stats) {
  const width = 560, height = 260;
  if (!points.length) return `<svg viewBox="0 0 ${width} ${height}" class="mini-chart"></svg>`;
  const maxX = Math.max(...points.map(p => p.x)) * 1.05 || 1;
  const maxY = Math.max(...points.map(p => p.y)) * 1.05 || 1;
  const padL = axisPadL([0, 1, 2].map(g => fmt(Math.round(maxY - (maxY * g) / 2))), 54), padR = 16, padT = 14, padB = 34;
  const innerW = width - padL - padR, innerH = height - padT - padB;
  const px = x => padL + (x / maxX) * innerW;
  const py = y => padT + innerH - (y / maxY) * innerH;

  let grid = '';
  for (let g = 0; g <= 2; g++) {
    const gy = padT + (innerH * g) / 2;
    const val = Math.round(maxY - (maxY * g) / 2);
    grid += `<line x1="${padL}" x2="${width - padR}" y1="${gy.toFixed(1)}" y2="${gy.toFixed(1)}" class="chart-grid"/>`;
    grid += `<text x="${padL - 8}" y="${(gy + 4).toFixed(1)}" text-anchor="end" class="chart-axis-label">${fmt(val)}</text>`;
  }
  let xticks = '';
  for (let g = 0; g <= 2; g++) {
    const gx = padL + (innerW * g) / 2;
    const val = Math.round((maxX * g) / 2);
    const xAnchor = g === 2 ? 'end' : 'middle'; // keep the last tick fully inside the chart
    xticks += `<text x="${gx.toFixed(1)}" y="${height - padB + 16}" text-anchor="${xAnchor}" class="chart-axis-label">${fmt(val)}</text>`;
  }
  const dots = points.map(p => {
    const tip = `<strong>${escapeHtml(p.game)}</strong><br>${t('ins.q1.tip_x')}: ${fmt(Math.round(p.x))}<br>${t('ins.q1.tip_y')}: ${fmt(Math.round(p.y))}`;
    return `<circle cx="${px(p.x).toFixed(1)}" cy="${py(p.y).toFixed(1)}" r="3.5" fill="var(--cue)" fill-opacity="0.65" data-tip="${escAttr(tip)}" data-game="${escAttr(p.game)}"/>`;
  }).join('');
  // Red least-squares trend line, fitted on every matched row (not just the dots drawn).
  const tr = trendEndpoints(stats, maxX, maxY);
  const trend = tr
    ? `<line class="trend-line" x1="${px(tr.x1).toFixed(1)}" y1="${py(tr.y1).toFixed(1)}" x2="${px(tr.x2).toFixed(1)}" y2="${py(tr.y2).toFixed(1)}"/>`
    : '';
  // Correlation, p-value and sample size, written on the chart itself.
  let box = '';
  if (stats && typeof stats.r === 'number' && typeof stats.p === 'number') {
    const lines = [
      t('ins.q1.box_r', { r: stats.r.toFixed(3) }),
      t('ins.q1.box_p', { p: formatP(stats.p) }),
      t('ins.q1.box_n', { n: fmt(stats.n) }),
    ];
    const trendLabel = tr ? t('ins.q1.trend') : null;
    const rows = lines.length + (trendLabel ? 1 : 0);
    const longest = Math.max(...lines.map(l => l.length), trendLabel ? trendLabel.length + 4 : 0);
    const bw = Math.min(innerW - 16, Math.round(longest * 6.4 + 22)), bh = rows * 16 + 12;
    const bx = padL + 8, by = padT + 6;
    box = `<g class="scatter-stats"><rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="6"/>`
      + lines.map((l, i) => `<text x="${bx + 10}" y="${by + 18 + i * 16}">${escapeHtml(l)}</text>`).join('')
      + (trendLabel
        ? `<line class="trend-line" x1="${bx + 10}" x2="${bx + 28}" y1="${by + 14 + lines.length * 16}" y2="${by + 14 + lines.length * 16}"/>`
          + `<text x="${bx + 34}" y="${by + 18 + lines.length * 16}">${escapeHtml(trendLabel)}</text>`
        : '')
      + `</g>`;
  }
  return `<svg viewBox="0 0 ${width} ${height}" class="mini-chart" preserveAspectRatio="xMidYMid meet">
    ${grid}${xticks}${dots}${trend}${box}
    <text x="${(width / 2).toFixed(1)}" y="${height - 4}" text-anchor="middle" class="chart-axis-label">${t('ins.q1.x')}</text>
  </svg>`;
}

function svgHorizontalBarChart(items, opts = {}) {
  const rowH = 27, padL = 132, padT = 8, padB = 8;
  const width = 560;
  const height = padT + padB + items.length * rowH;
  const barItems = items.filter(it => !it.divider);
  // Reserve enough room on the right for the longest value label (~6.4px per
  // character at the 10px mono axis font) so big numbers are never clipped.
  const longestLabel = Math.max(0, ...barItems.map(it => String(opts.format ? opts.format(it.value) : fmt(it.value)).replace(/<[^>]*>/g, '').length));
  const padR = Math.max(56, Math.ceil(longestLabel * 6.6) + 16);
  const innerW = width - padL - padR;
  const hasPos = barItems.some(it => it.value > 0);
  const hasNeg = barItems.some(it => it.value < 0);
  const diverging = hasPos && hasNeg;
  const maxV = Math.max(1e-9, ...barItems.map(it => Math.abs(it.value)));
  const zeroX = diverging ? padL + innerW / 2 : padL;
  const usableW = diverging ? innerW / 2 : innerW;
  let bars = '';
  if (diverging) {
    bars += `<line x1="${zeroX.toFixed(1)}" x2="${zeroX.toFixed(1)}" y1="${padT}" y2="${height - padB}" class="chart-grid"/>`;
  }
  items.forEach((it, i) => {
    const y = padT + i * rowH;
    if (it.divider) {
      bars += `<text x="${padL}" y="${(y + rowH / 2 + 4).toFixed(1)}" class="chart-axis-label" font-weight="700" fill="var(--text)">${escapeHtml(it.label)}</text>`;
      return;
    }
    const w = (Math.abs(it.value) / maxV) * usableW;
    const x = it.value >= 0 ? zeroX : zeroX - w;
    const color = opts.colorFor ? opts.colorFor(it) : (opts.color || 'var(--cue)');
    const formatted = opts.format ? opts.format(it.value) : fmt(it.value);
    const tip = `<strong>${escapeHtml(it.label)}</strong><br>${opts.valueLabel || t('dl.csv_value')}: ${formatted}`;
    const shortLabel = it.label.length > 20 ? it.label.slice(0, 19) + '\u2026' : it.label;
    bars += `<text x="${padL - 8}" y="${(y + rowH / 2 + 4).toFixed(1)}" text-anchor="end" class="chart-axis-label">${escapeHtml(shortLabel)}</text>`;
    bars += `<rect x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}" width="${Math.max(1, w).toFixed(1)}" height="${rowH - 8}" rx="3" fill="${color}" opacity="${opts.highlightAll || i === 0 ? 1 : 0.75}" data-tip="${escAttr(tip)}"${opts.itemsAreGames ? ` data-game="${escAttr(it.label)}"` : ''}/>`;
    const labelX = it.value >= 0 ? x + w + 8 : x - 8;
    const anchor = it.value >= 0 ? 'start' : 'end';
    bars += `<text x="${labelX.toFixed(1)}" y="${(y + rowH / 2 + 4).toFixed(1)}" text-anchor="${anchor}" class="chart-axis-label">${formatted}</text>`;
  });
  return `<svg viewBox="0 0 ${width} ${height}" class="mini-chart" preserveAspectRatio="xMidYMid meet" style="overflow:visible">${bars}</svg>`;
}

const DONUT_PALETTE = ['#63D9A0', '#E3A23C', '#E1483A', '#4FA8D8', '#B37FE0', '#5B6B6D'];

function svgDonutChartWithLegend(slices) {
  const size = 220, cx = size / 2, cy = size / 2, rOuter = 96, rInner = 54;
  const total = slices.reduce((a, b) => a + b.value, 0) || 1;
  let angle = -Math.PI / 2;
  let paths = '';
  const legendRows = [];
  slices.forEach((s, i) => {
    const frac = s.value / total;
    const a0 = angle;
    const a1 = angle + frac * Math.PI * 2;
    angle = a1;
    const large = (a1 - a0) > Math.PI ? 1 : 0;
    const x0 = cx + rOuter * Math.cos(a0), y0 = cy + rOuter * Math.sin(a0);
    const x1 = cx + rOuter * Math.cos(a1), y1 = cy + rOuter * Math.sin(a1);
    const xi0 = cx + rInner * Math.cos(a1), yi0 = cy + rInner * Math.sin(a1);
    const xi1 = cx + rInner * Math.cos(a0), yi1 = cy + rInner * Math.sin(a0);
    const d = `M${x0.toFixed(1)},${y0.toFixed(1)} A${rOuter},${rOuter} 0 ${large} 1 ${x1.toFixed(1)},${y1.toFixed(1)} L${xi0.toFixed(1)},${yi0.toFixed(1)} A${rInner},${rInner} 0 ${large} 0 ${xi1.toFixed(1)},${yi1.toFixed(1)} Z`;
    const color = s.label === 'Others' ? 'var(--text-dim)' : DONUT_PALETTE[i % DONUT_PALETTE.length];
    const pct = (frac * 100).toFixed(1);
    const tip = `<strong>${escapeHtml(gameLabel(s.label))}</strong><br>${t('ins.tip.viewers', { n: fmt(Math.round(s.value)), pct })}`;
    paths += `<path d="${d}" fill="${color}" opacity="0.92" data-tip="${escAttr(tip)}" data-game="${escAttr(s.label)}"/>`;
    legendRows.push(`<div class="donut-legend-row" data-tip="${escAttr(tip)}" data-game="${escAttr(s.label)}"><span class="donut-swatch" style="background:${color}"></span>${escapeHtml(gameLabel(s.label))} <span class="mono">${pct}%</span></div>`);
  });
  return `<div class="donut-wrap">
    <svg viewBox="0 0 ${size} ${size}" class="mini-chart donut-chart">${paths}</svg>
    <div class="donut-legend">${legendRows.join('')}</div>
  </div>`;
}

/* Stacked bar across a fixed axis (24 hours, or the 7 days of the week):
   each bar's segments are the same fixed set of top-N games (by total
   viewership) + "Others" -- adds the dimension a single snapshot chart
   can't show, so you can see whether one game's share holds steady across
   the axis or spikes in one slot. Used for both Q6 (by hour) and Q4's
   "By game" view (by day). */
function svgStackedBarChart(stack, gameOrder, opts = {}) {
  const width = 560, height = 260;
  const maxTotal = Math.max(1, ...stack.map(s => s.total || 0));
  const padL = axisPadL([0, 1, 2].map(g => fmt(Math.round((maxTotal * g) / 2))), 50), padR = 14, padT = 14, padB = 34;
  const innerW = width - padL - padR, innerH = height - padT - padB;
  const n = stack.length;
  const slot = innerW / n;
  const barW = slot * 0.68;
  const colorFor = game => game === 'Others' ? 'var(--text-dim)' : DONUT_PALETTE[gameOrder.indexOf(game) % DONUT_PALETTE.length];
  const axisLabels = opts.axisLabels || stack.map(s => String(s.key));
  const tickEvery = opts.tickEvery || 1;
  const unitLabel = opts.unitLabel || '';

  let bars = '';
  stack.forEach((s, i) => {
    const x = padL + i * slot + (slot - barW) / 2;
    let yCursor = padT + innerH;
    (s.segments || []).forEach(seg => {
      if (seg.viewers <= 0) return;
      const h = (seg.viewers / maxTotal) * innerH;
      const y = yCursor - h;
      const isPeak = opts.peakKey === s.key;
      const tip = `<strong>${escapeHtml(gameLabel(seg.game))}</strong><br>${escapeHtml(axisLabels[i])}${unitLabel} &mdash; ${t('ins.tip.viewers_plain', { n: fmt(Math.round(seg.viewers)) })}`;
      bars += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(0, h).toFixed(1)}" fill="${colorFor(seg.game)}" opacity="${isPeak ? 1 : 0.82}" data-tip="${escAttr(tip)}" data-game="${escAttr(seg.game)}"/>`;
      yCursor = y;
    });
    if (opts.peakKey === s.key) {
      bars += `<rect x="${(x - 1.5).toFixed(1)}" y="${padT}" width="${(barW + 3).toFixed(1)}" height="${innerH}" fill="none" stroke="var(--amber)" stroke-width="1.5" stroke-dasharray="3 2" pointer-events="none"/>`;
    }
    if (i % tickEvery === 0) {
      bars += `<text x="${(x + barW / 2).toFixed(1)}" y="${height - padB + 16}" text-anchor="middle" class="chart-axis-label">${escapeHtml(axisLabels[i])}</text>`;
    }
  });

  let grid = '';
  for (let g = 0; g <= 2; g++) {
    const gy = padT + innerH - (innerH * g) / 2;
    const val = Math.round((maxTotal * g) / 2);
    grid += `<line x1="${padL}" x2="${width - padR}" y1="${gy.toFixed(1)}" y2="${gy.toFixed(1)}" class="chart-grid"/>`;
    grid += `<text x="${padL - 8}" y="${(gy + 4).toFixed(1)}" text-anchor="end" class="chart-axis-label">${fmt(val)}</text>`;
  }

  const legendTip = g => `<strong>${escapeHtml(g)}</strong><br>${t('ins.legend_tip')}`;
  const legend = gameOrder.map((g, i) =>
    `<div class="donut-legend-row" data-tip="${escAttr(legendTip(gameLabel(g)))}" data-game="${escAttr(g)}"><span class="donut-swatch" style="background:${DONUT_PALETTE[i % DONUT_PALETTE.length]}"></span>${escapeHtml(g)}</div>`
  ).join('') + `<div class="donut-legend-row" data-tip="${escAttr(legendTip(t('ins.others')))}" data-game="Others"><span class="donut-swatch" style="background:var(--text-dim)"></span>${t('ins.others')}</div>`;

  return `<div class="stacked-wrap">
    <svg viewBox="0 0 ${width} ${height}" class="mini-chart" preserveAspectRatio="xMidYMid meet">${grid}${bars}
      <text x="${(width / 2).toFixed(1)}" y="${height - 4}" text-anchor="middle" class="chart-axis-label">${opts.peakKey != null ? t('ins.peak_outline') : ''}</text>
    </svg>
    <div class="donut-legend">${legend}</div>
  </div>`;
}

function svgHistogramChart(bins, counts, opts = {}) {
  const width = 560, height = 230;
  const scaleMode = opts.scale || 'linear';
  const maxC = Math.max(1, ...counts);
  const yLabels = scaleMode === 'log10'
    ? Array.from({ length: Math.floor(Math.log10(maxC)) + 1 }, (_, p) => fmt(Math.pow(10, p)))
    : [0, 1, 2].map(g => fmt(Math.round((maxC * g) / 2)));
  // Reserve extra space on the right so the final x-axis tick remains fully visible.
  const padL = axisPadL(yLabels, 50), padR = 36, padT = 14, padB = 28;
  const innerW = width - padL - padR, innerH = height - padT - padB;
  const transform = v => scaleMode === 'log10' ? Math.log10(v + 1) : v;
  const maxT = transform(maxC) || 1;
  const n = counts.length;
  const slot = innerW / n;
  let bars = '';
  counts.forEach((c, i) => {
    const h = (transform(c) / maxT) * innerH;
    const x = padL + i * slot;
    const y = padT + innerH - h;
    const lo = Math.round(bins[i]), hi = Math.round(bins[i + 1]);
    const tip = t('ins.dist.tip', { lo: fmt(lo), hi: fmt(hi), c: fmt(c) });
    bars += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${Math.max(0, slot - 1).toFixed(1)}" height="${Math.max(0, h).toFixed(1)}" fill="var(--cue)" opacity="0.75" data-tip="${escAttr(tip)}"/>`;
  });
  let xt = '';
  [0, 0.25, 0.5, 0.75, 1].forEach(f => {
    const val = Math.round(bins[0] + (bins[bins.length - 1] - bins[0]) * f);
    const anchor = f === 0 ? 'start' : (f === 1 ? 'end' : 'middle');
    xt += `<text x="${(padL + innerW * f).toFixed(1)}" y="${height - padB + 16}" text-anchor="${anchor}" class="chart-axis-label">${fmt(val)}</text>`;
  });
  let grid = '';
  if (scaleMode === 'log10') {
    // Only draw powers of ten that fit under the tallest bar. (Rounding up drew
    // a "100,000" line above the chart frame whenever the max count was lower.)
    const maxPow = Math.floor(Math.log10(maxC));
    for (let p = 0; p <= maxPow; p++) {
      const val = Math.pow(10, p);
      const t = transform(val);
      const gy = padT + innerH - (t / maxT) * innerH;
      grid += `<line x1="${padL}" x2="${width - padR}" y1="${gy.toFixed(1)}" y2="${gy.toFixed(1)}" class="chart-grid"/>`;
      grid += `<text x="${padL - 8}" y="${(gy + 4).toFixed(1)}" text-anchor="end" class="chart-axis-label">${fmt(val)}</text>`;
    }
  } else {
    for (let g = 0; g <= 2; g++) {
      const gy = padT + innerH - (innerH * g) / 2;
      const val = Math.round((maxC * g) / 2);
      grid += `<line x1="${padL}" x2="${width - padR}" y1="${gy.toFixed(1)}" y2="${gy.toFixed(1)}" class="chart-grid"/>`;
      grid += `<text x="${padL - 8}" y="${(gy + 4).toFixed(1)}" text-anchor="end" class="chart-axis-label">${fmt(val)}</text>`;
    }
  }
  return `<svg viewBox="0 0 ${width} ${height}" class="mini-chart" preserveAspectRatio="xMidYMid meet">${grid}${bars}${xt}</svg>`;
}


/* Paragraph under the timezone/region selectors: when data collection started,
   and for every broadcast language, when it first appeared. */
function renderCollectionStart() {
  const host = document.getElementById('timingStartNote');
  const cov = SITE_DATA && SITE_DATA.schedule && SITE_DATA.schedule.coverage;
  if (!host || !cov || !cov.first_snapshot_utc) return;
  let names = null;
  try { names = new Intl.DisplayNames([document.documentElement.lang || 'en'], { type: 'language' }); } catch (e) { /* older browsers: show codes */ }
  const rows = (cov.by_language || []).map(r => {
    const label = names ? (names.of(r.language) || r.language) : r.language;
    return `<tr><td>${escapeHtml(label)} <span class="mono dim">(${escapeHtml(r.language)})</span></td><td>${escapeHtml(r.region)}</td>
      <td class="mono">${escapeHtml(r.first_utc)}</td><td class="mono">${fmt(r.rows)}</td></tr>`;
  }).join('');
  host.innerHTML = `<p class="filter-hint">${t('ins.start_p', { first: `<strong>${escapeHtml(cov.first_snapshot_utc)}</strong>` })} ${t('ins.start_range', { last: escapeHtml(cov.last_snapshot_utc) })}</p>
    <details class="info-details"><summary>${t('ins.start_summary')}</summary>
      <div class="info-body table-scroll start-table"><table class="formula-table"><thead><tr>
        <th>${t('ins.start_col_lang')}</th><th>${t('ins.start_col_region')}</th><th>${t('ins.start_col_first')}</th><th>${t('ins.start_col_rows')}</th>
      </tr></thead><tbody>${rows}</tbody></table></div></details>`;
}
