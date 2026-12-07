const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const clone = value => JSON.parse(JSON.stringify(value));
const flush = () => new Promise(resolve => setImmediate(resolve));
function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

function harness(file, handlerName) {
  const elements = {}, events = {}, handlers = {}, calls = [], timers = [];
  const control = { safe: true, hidden: false, gate: null, fail: false };
  const data = {
    get_finance_reporting_pack_v1: { periods: [{ period_month: '2026-10-01', period_status: 'closed' }] },
    get_finance_period_pack_v1: { period: '2026-10-01', income_current: { revenue_sales: 10 }, income_previous: {}, position_current: {}, position_previous: {}, position_lines_current: [], position_lines_previous: [], readiness: {} },
    get_finance_management_period_v1: { period: '2026-10-01', previous_period: '2026-09-01', current: { revenue_sales: 10 }, previous: {} },
    get_owner_finance_management_monthly_v2: [{ month: '2026-10-01', sales_revenue: 10, total_purchase_expense: 2, known_cash_in: 10, known_cash_out: 2, net_known_cash_movement: 8, cashflow_data_status: 'classified' }],
    finance_trial_balance_monthly_v1: [],
    finance_accounts: [{ code: '4000', account_type: 'REVENUE' }, { code: '6400', account_type: 'EXPENSE' }, { code: '6500', account_type: 'EXPENSE' }],
    finance_journal_entries: [],
    purchase_inventory_bridge: [{ id: 'p1', purchase_date: '2026-10-05', source_period: '2026-10-01', total_amount: 2, mapping_status: 'exact_name' }],
    financing_payment_resolutions: [],
    owner_cashflow_monthly: [{ month: '2026-10-01', sales_revenue: 10, known_cash_in: 10, known_cash_out: 2, net_known_cash_movement: 8, cashflow_data_status: 'classified' }],
    finance_purchase_expense_bridge_v1: [{ period_month: '2026-10-01', total_amount: 2 }],
    owner_cashflow_monthly_v2: [{ month: '2026-10-01', sales_revenue: 10, known_cash_in: 10, known_cash_out: 2, net_known_cash_movement: 8, cashflow_data_status: 'classified' }],
    get_purchase_control_period_v1: { rows: [{ total_amount: 10, expense_account_code: '6100', expense_category: 'Beban Administrasi' }], control: { finance_link_status: 'MATCH' } },
    ui_finance_alerts: [],
    ui_period_catalog_v1: [{ period_start: '2026-10-01', period_key: '2026-10' }],
    ui_purchase_overview_v1: [{ total_purchase_amount: 10, purchase_rows: 1 }],
    ui_purchase_category_chart_v1: [{ category: 'Beban Administrasi', purchase_rows: 1, amount: 10 }],
    ui_administration_overview_v1: [{ admin_amount: 10, admin_rows: 1, category_count: 1, sync_ok: true }],
    ui_administration_category_chart_v1: [{ category: 'Beban Administrasi', admin_rows: 1, amount: 10 }],
    ui_administration_detail_v1: [],
    offline_ops_history: [],
    expenses: [],
    finance_journal_view_v1: [{ entry_date: '2026-10-01', debit: 10, credit: 0, account_code: '6100' }]
  };
  function element(id) {
    let html = '';
    const attrs = {}, classes = new Set();
    const el = { id, writes: 0, value: '', className: '',
      classList: {
        contains(name) { return (name === 'hidden' && control.hidden) || classes.has(name); },
        add(name) { classes.add(name); },
        remove(name) { classes.delete(name); },
        toggle(name, force) {
          const enabled = force === undefined ? !classes.has(name) : !!force;
          if (enabled) classes.add(name); else classes.delete(name);
          return enabled;
        }
      },
      querySelector: () => null,
      setAttribute(name, value) { attrs[name] = String(value); },
      getAttribute(name) { return Object.hasOwn(attrs, name) ? attrs[name] : null; },
      removeAttribute(name) { delete attrs[name]; },
      hasAttribute(name) { return Object.hasOwn(attrs, name); },
      remove() { delete elements[this.id]; } };
    Object.defineProperty(el, 'innerHTML', {
      get() { return html; },
      set(value) {
        html = value; el.writes++;
        for (const field of ['financeV6Period', 'ad5Period']) {
          if (!value.includes('id="' + field + '"')) continue;
          const selected = value.match(/<option value="([^"]*)" selected/);
          if (selected) elements[field].value = selected[1];
        }
      }
    });
    return el;
  }
  ['ops', 'pembelian', 'administrasi', 'paRoot', 'purchaseFinanceAlignment', 'financeV6Period', 'paPeriod', 'ad5Period',
    'hasnaria-finance-stock-v2-css', 'hasnaria-finance-emkm-css', 'finance-management-v3-css', 'administration-ui5-css'].forEach(id => elements[id] = element(id));
  elements.financeV6Period.value = '2026-10-01';
  elements.paPeriod.value = elements.ad5Period.value = '2026-10';
  const root = element('finance-root'), report = element('finance-report'), adminRoot = element('admin-root');
  let activeRoot = root, activeAdminRoot = adminRoot;
  elements.ops.querySelector = selector => selector === '[data-finance-v6="1"]' ? activeRoot : null;
  root.querySelector = selector => selector === '.fsv2-report' ? report : selector === '[data-fin-view="income"].on' ? {} : null;
  elements.administrasi.querySelector = selector => selector === '.ad5-shell' ? activeAdminRoot : null;
  elements.paRoot.querySelector = selector => selector === '.pa-controls' ? {} : null;
  const client = {
    async rpc(name, args) {
      calls.push({ name, args, kind: 'rpc' });
      assert.match(name, /^get_/, 'report synchronization must never call a mutating RPC');
      assert.ok(name === 'get_ui_period_catalog_fast_v1' || Object.hasOwn(data, name), 'expected read RPC ' + name);
      const payload = clone(name === 'get_ui_period_catalog_fast_v1' ? data.ui_period_catalog_v1 : data[name]);
      if (payload && payload.period && args.p_period) payload.period = args.p_period;
      const failed = control.fail;
      if (control.gate) await control.gate.promise;
      return failed ? { error: new Error('Read unavailable') } : { data: payload };
    },
    from(name) {
      const args = {};
      const query = {
        select() { return this; }, eq(key, value) { args[key] = value; return this; }, neq(key, value) { args['neq_'+key] = value; return this; }, not(key, op, value) { args['not_'+key] = [op, value]; return this; }, in(key, value) { args['in_'+key] = value; return this; }, or(value) { args.or = value; return this; }, gt(key, value) { args['gt_'+key] = value; return this; }, gte(key, value) { args['gte_'+key] = value; return this; }, lt(key, value) { args['lt_'+key] = value; return this; }, lte(key, value) { args['lte_'+key] = value; return this; }, order() { return this; }, limit() { return this; },
        then(resolve, reject) {
          calls.push({ name, args, kind: 'select' });
          const payload = clone(data[name]), failed = control.fail || control.failTable === name, gate = control.gate;
          return (async () => {
            if (gate) await gate.promise;
            return failed ? { error: new Error('Read unavailable') } : { data: payload };
          })().then(resolve, reject);
        }
      };
      return query;
    }
  };
  const document = {
    readyState: 'complete', getElementById: id => elements[id] || null,
    addEventListener(name, callback) { (events[name] ||= []).push(callback); },
    createElement: () => element(''), body: { appendChild(el) { elements[el.id] = el; } }
  };
  const window = { __HASNARIA_CONTEXT: { role: 'owner' }, __HASNARIA_DB: client,
    __HASNARIA_DATA_SYNC: { register(name, callback) { handlers[name] = callback; }, canRefresh: () => control.safe, notify() {} },
    addEventListener(name, callback) { (events[name] ||= []).push(callback); } };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), {
    window, document, console, Date, Intl, Promise, Number, String, Array, JSON,
    setTimeout(callback) { timers.push(callback); return timers.length; }, clearTimeout() {},
    MutationObserver: class { observe() {} }, alert(message) { throw new Error(message); }
  });
  async function settle() {
    for (let i = 0; i < 10; i++) {
      const pending = timers.splice(0); pending.forEach(callback => callback());
      await flush();
    }
  }
  function click(selector, value) {
    const target = { closest: query => query === selector ? target : null,
      getAttribute: () => value, hasAttribute: name => name === 'data-fin-page' && (value === 'reports' || value === 'control') };
    for (const callback of events.click || []) callback({ target });
    if (file === 'administration-v1.js' && typeof elements.administrasi.onclick === 'function') elements.administrasi.onclick({ target });
  }
  return {
    elements, events, data, calls, control, window, settle, click,
    refresh: () => handlers[handlerName]('interval'),
    async start() { if (file === 'administration-v1.js') await window.__HASNARIA_ADMIN_V1.mount(); await settle(); },
    get writes() { return Object.values(elements).concat(root, report, adminRoot).reduce((sum, el) => sum + el.writes, 0); },
    get rendered() { return [root.innerHTML, report.innerHTML, elements.purchaseFinanceAlignment.innerHTML, elements.administrasi.innerHTML].join('\n'); },
    openModal() {
      if (file.startsWith('finance-')) elements.finV6Modal = element('finV6Modal');
      else if (file.startsWith('purchase-')) click('[data-pfa-detail-open]', '1');
      else click('[data-ad5-detail]', '1');
    },
    closeModal() {
      if (file.startsWith('finance-')) delete elements.finV6Modal;
      else if (file.startsWith('purchase-')) click('[data-pfa-detail-close]', '1');
      else click('[data-ad5-close]', '1');
    },
    changePeriod(value) {
      const id = file.startsWith('finance-') ? 'financeV6Period' : file.startsWith('purchase-') ? 'paPeriod' : 'ad5Period';
      const target = elements[id]; target.value = value;
      for (const callback of events.change || []) callback({ target });
      if (file === 'administration-v1.js' && typeof elements.administrasi.onchange === 'function') elements.administrasi.onchange({ target });
    },
    replaceRoot() {
      if (file.startsWith('finance-')) activeRoot = element('new-finance-root');
      else if (file.startsWith('purchase-')) elements.paRoot = element('new-purchase-root');
      else activeAdminRoot = element('new-admin-root');
    }
  };
}

(async () => {
  const purchaseBasisSource = fs.readFileSync(path.join(__dirname, '..', 'finance-purchase-basis-v1.js'), 'utf8');
  const financeSource = fs.readFileSync(path.join(__dirname, '..', 'finance-accuracy-v6.js'), 'utf8');
  const controlLoader = financeSource.slice(financeSource.indexOf('async function fetchManagement'), financeSource.indexOf('async function fetchBudgets'));
  assert.doesNotMatch(controlLoader, /finance_trial_balance_monthly_v1/, 'Finance Control Center avoids the cumulative ledger view');
  assert.match(controlLoader, /from\('purchase_inventory_bridge'\)[\s\S]*?gte\('purchase_date',selected\)/, 'Finance control reads only the selected purchase month');
  assert.doesNotMatch(controlLoader, /\.or\(/, 'Finance control avoids the expensive OR filter on the purchase bridge view');
  assert.match(financeSource, /from\('owner_cashflow_monthly'\)/, 'Finance control KPIs read the cashflow base table');
  assert.match(financeSource, /from\('financing_payment_resolutions'\)/, 'Finance control KPIs read period-filtered financing cash resolutions');
  assert.doesNotMatch(financeSource, /from\('finance_income_statement_purchase_basis_v1'\)|get_owner_finance_management_monthly_v2/, 'Finance control KPIs avoid the slow combined reporting view and RPC');
  assert.doesNotMatch(purchaseBasisSource, /class="fsv2-kpis"/, 'purchase-basis report does not duplicate the Control Finance KPIs');
  assert.match(purchaseBasisSource, /data-finmg-page/, 'purchase-basis report exposes working pagination controls');
  assert.match(purchaseBasisSource, /reportPage=1/, 'purchase-basis pagination resets when the selected period changes');
  assert.match(purchaseBasisSource, /Total Pengeluaran Operasional/, 'profit and loss shows total operational expenses');
  assert.doesNotMatch(purchaseBasisSource, /Total Beban Pembelian/, 'legacy purchase-only total label is removed');
  assert.match(purchaseBasisSource, /total_operating_expense/, 'profit and loss uses the reconciled operational expense total');
  const modules = [
    ['finance-accuracy-v6.js', 'owner-finance-report', 'get_finance_period_pack_v1', x => x.income_current.revenue_sales = 90],
    ['finance-purchase-basis-v1.js', 'owner-finance-management', 'get_finance_management_period_v1', x => x.current.revenue_sales = 90],
    ['purchase-finance-alignment-v1.js', 'owner-purchase-report', 'get_purchase_control_period_v1', x => x.rows[0].total_amount = 90],
    ['administration-v1.js', 'owner-administration-report', 'ui_administration_overview_v1', x => x[0].admin_amount = 90]
  ];
  for (const [file, handlerName, table, change] of modules) {
    if (file === 'finance-accuracy-v6.js') {
      assert.match(fs.readFileSync(path.join(__dirname, '..', 'owner-finance-stock-v3.js'), 'utf8'), /finance-accuracy-v6\.js\?v=21/, 'finance loader cache-busts the current report runtime');
    }
    const h = harness(file, handlerName); await h.start();
    if (file === 'finance-accuracy-v6.js') {
      assert.ok(h.calls.some(x => x.name === 'owner_cashflow_monthly'), 'control dashboard reads monthly cash summary');
      assert.ok(h.calls.some(x => x.name === 'purchase_inventory_bridge'), 'control dashboard reads canonical purchase bridge');
      assert.ok(h.calls.some(x => x.name === 'financing_payment_resolutions'), 'control dashboard reads bounded financing cash resolutions');
      assert.ok(h.calls.some(x => x.name === 'finance_accounts'), 'control dashboard reads chart of accounts');
      assert.ok(h.calls.some(x => x.name === 'finance_journal_entries'), 'control dashboard reads bounded journal rows');
      assert.ok(!h.calls.some(x => x.name === 'finance_trial_balance_monthly_v1'), 'control dashboard does not query the expensive cumulative ledger view');
    }
    if (file === 'finance-accuracy-v6.js') {
      assert.match(h.rendered, /Kontrol Keuangan/, 'Finance exposes a dedicated control-center page');
      assert.match(h.rendered, /Kesehatan Keuangan/, 'control page contains the owner health dashboard');
      assert.doesNotMatch(h.rendered, /Laporan Posisi Keuangan|Laporan Laba Rugi/, 'control page does not mix financial statements into its content');
      h.click('[data-fin-v6-refresh],[data-fin-v6-open],[data-fin-v6-close],[data-fin-page],[data-fin-view],[data-fin-report-page],[data-fin-close-period]', 'reports');
      assert.match(h.rendered, /Laporan Keuangan/, 'second top-level page retains the reports tab label');
      assert.doesNotMatch(h.rendered, /FINANCIAL STATEMENTS|finv7-page-heading/, 'reports page removes the redundant heading panel');
      assert.match(h.rendered, /Posisi Keuangan/, 'financial reports retain the statement sub-tabs');
      assert.doesNotMatch(h.rendered, /Kesehatan Keuangan/, 'reports page does not repeat the control-center dashboard');
      h.click('[data-fin-v6-refresh],[data-fin-v6-open],[data-fin-v6-close],[data-fin-page],[data-fin-view],[data-fin-report-page],[data-fin-close-period]', 'control');
      assert.match(h.rendered, /Kesehatan Keuangan/, 'user can return to the separate control-center page');
      assert.doesNotMatch(h.rendered, /Laporan Laba Rugi/, 'returning to controls does not render report content');
      h.click('[data-fin-v6-refresh],[data-fin-v6-open],[data-fin-v6-close],[data-fin-page],[data-fin-view],[data-fin-report-page],[data-fin-close-period]', 'reports');
    }
    await h.refresh(); await h.settle();
    const initial = h.writes;
    await h.refresh(); await h.settle();
    assert.equal(h.writes, initial, file + ': unchanged payload preserves DOM');
    change(h.data[table]);
    await h.refresh(); await h.settle();
    assert.match(h.rendered, /90/, file + ': changed persisted values reach the existing report');
    const updated = h.writes, requestCount = h.calls.length;
    h.control.safe = false; await h.refresh();
    h.control.safe = true; h.control.hidden = true; await h.refresh();
    h.control.hidden = false; h.window.__HASNARIA_CONTEXT.role = 'staff'; await h.refresh();
    h.window.__HASNARIA_CONTEXT.role = 'owner';
    assert.equal(h.calls.length, requestCount, file + ': drafts, hidden tabs, and non-Owner roles defer reads');
    assert.equal(h.writes, updated);

    h.control.gate = deferred();
    const pending = h.refresh(); await flush();
    const inflightCount = h.calls.length;
    await h.refresh();
    assert.equal(h.calls.length, inflightCount, file + ': overlapping ticks do not duplicate reads');
    h.control.safe = false; h.control.gate.resolve(); await pending;
    assert.equal(h.writes, updated, file + ': a draft opened while fetching prevents rendering');
    h.control.safe = true; h.control.gate = null;

    h.control.fail = true;
    await assert.rejects(h.refresh(), /Read unavailable/);
    assert.equal(h.writes, updated, file + ': failed background read retains the last valid report');
    h.control.fail = false;
    await h.refresh();

    if (file === 'administration-v1.js') {
      assert.match(h.rendered, /Rincian Transaksi Pengeluaran/, 'administration renders transaction details inline without a modal');
      await h.refresh(); await h.settle();
      assert.match(h.rendered, /Rincian Transaksi Pengeluaran/, 'inline transaction details remain visible after refresh');
    } else {
      h.openModal(); await h.settle();
      const modalCount = h.calls.length, modalWrites = h.writes;
      await h.refresh();
      assert.equal(h.calls.length, modalCount, file + ': open detail modal defers reads');
      assert.equal(h.writes, modalWrites);
      h.closeModal(); await h.settle();
    }
    if (file.startsWith('finance-')) {
      for (const modal of ['finP4Modal', 'finP4ActionModal', 'finP5Modal', 'finP5Reopen']) {
        h.elements[modal] = { writes: 0 };
        const before = h.calls.length; await h.refresh();
        assert.equal(h.calls.length, before, file + ': accounting and archive dialogs protect their active forms');
        delete h.elements[modal];
      }
    }

    h.control.gate = deferred();
    const identityRead = h.refresh(); await flush();
    const beforeIdentity = h.writes;
    h.window.__HASNARIA_CONTEXT = { role: 'owner' };
    h.control.gate.resolve(); await identityRead;
    assert.equal(h.writes, beforeIdentity, file + ': a replaced session rejects the old response');
    h.control.gate = deferred();
    const replacedRootRead = h.refresh(); await flush();
    const beforeRoot = h.writes;
    h.replaceRoot(); h.control.gate.resolve(); await replacedRootRead;
    assert.equal(h.writes, beforeRoot, file + ': replaced report shell rejects the old response');

    const periodCalls = h.calls.filter(call => call.args && (call.args.p_period || call.args.period_month));
    assert.ok(periodCalls.length, file + ': synchronization is scoped to the selected month');
    assert.ok(periodCalls.every(call => (call.args.p_period || call.args.period_month) === '2026-10-01'));
    if (file.startsWith('purchase-') || file.startsWith('administration-')) {
      assert.ok(h.calls.some(call => call.name === 'get_ui_period_catalog_fast_v1'), file + ': foreground and sync retain the fast period catalog');
      assert.ok(!h.calls.some(call => call.name === 'ui_period_catalog_v1'), file + ': sync does not regress to the monolithic period view');
    }
    if (file.startsWith('purchase-')) {
      assert.ok(!h.calls.some(call => /^ui_purchase_(overview|category_chart)_v1$/.test(call.name)), 'purchase refresh derives the report from the canonical pack without expensive aggregate reads');
    }

    if (file.startsWith('purchase-') || file.startsWith('administration-')) {
      const missing = harness(file, handlerName); await missing.start();
      missing.data.ui_period_catalog_v1 = [{ period_start: '2026-09-01', period_key: '2026-09' }];
      change(missing.data[table]);
      if (file === 'administration-v1.js') missing.data.expenses = [{ expense_date: '2026-10-01', category: 'Beban Administrasi', amount: 90, notes: 'Biaya uji sinkronisasi', status: 'recorded' }];
      await missing.refresh(); await missing.settle();
      assert.equal(missing.elements[file.startsWith('purchase-') ? 'paPeriod' : 'ad5Period'].value, '2026-10', file + ': catalog removal cannot change the selected month');
      assert.match(missing.rendered, /Oktober 2026/, file + ': refreshed report stays labeled with its snapshot month');
      if (file === 'administration-v1.js') {
        assert.match(missing.rendered, /Rincian Transaksi Pengeluaran/, 'administration keeps the inline detail section visible when its month is absent from the catalog');
      } else {
        assert.match(missing.rendered, /90/, file + ': refreshed data is applied even when the catalog no longer lists its month');
      }
    }
    if (file === 'finance-accuracy-v6.js') {
      const missing = harness(file, handlerName); await missing.start();
      missing.data.get_finance_reporting_pack_v1.periods = [{ period_month: '2026-09-01', period_status: 'closed' }];
      change(missing.data[table]); await missing.refresh(); await missing.settle();
      missing.click('[data-fin-v6-refresh],[data-fin-v6-open],[data-fin-v6-close],[data-fin-page],[data-fin-view],[data-fin-report-page],[data-fin-close-period]', 'reports');
      assert.equal(missing.elements.financeV6Period.value, '2026-10-01', 'Finance catalog removal cannot relabel the selected-month report');
      assert.match(missing.rendered, /Oktober 2026/, 'Finance keeps the selected snapshot month visible');
      assert.match(missing.rendered, /90/, 'Finance still applies refreshed selected-month detail data');
    }

    const race = harness(file, handlerName);
    race.data.ui_period_catalog_v1.push({ period_start: '2026-09-01', period_key: '2026-09' });
    race.data.get_finance_reporting_pack_v1.periods.unshift({ period_month: '2026-09-01', period_status: 'closed' });
    await race.start();
    // Purchase boot starts immediately when the fixture is constructed. Apply
    // the expanded period catalog before simulating a user selecting September.
    await race.refresh(); await race.settle();
    race.control.gate = deferred();
    const oldPeriod = race.refresh(); await flush();
    change(race.data[table]);
    if (file === 'administration-v1.js') race.data.expenses = [{ expense_date: '2026-09-01', category: 'Beban Administrasi', amount: 90, notes: 'Biaya uji periode terpilih', status: 'recorded' }];
    race.changePeriod(file.startsWith('finance-') ? '2026-09-01' : '2026-09');
    race.control.gate.resolve(); await oldPeriod; race.control.gate = null; await race.settle();
    if (file === 'finance-accuracy-v6.js') race.click('[data-fin-v6-refresh],[data-fin-v6-open],[data-fin-v6-close],[data-fin-page],[data-fin-view],[data-fin-report-page],[data-fin-close-period]', 'reports');
    assert.match(race.rendered, /90/, file + ': old-period response cannot overwrite the selected-period load');
    assert.match(race.rendered, /September 2026/, file + ': selected period remains unchanged by an older read');
  }
  const fallback = harness('finance-accuracy-v6.js', 'owner-finance-report');
  fallback.data.get_finance_period_pack_v1 = null;
  fallback.data.finance_trial_balance_monthly_v1 = [
    { period_month: '2026-10-01', account_code: '4000', account_name: 'Penjualan', account_type: 'REVENUE', period_debit: 0, period_credit: 21614500, ending_balance: 21614500 },
    { period_month: '2026-10-01', account_code: '6100', account_name: 'Beban Operasional', account_type: 'EXPENSE', period_debit: 3728963, period_credit: 0, ending_balance: 3728963 },
    { period_month: '2026-10-01', account_code: '1000', account_name: 'Kas dan Bank', account_type: 'ASSET', period_debit: 0, period_credit: 0, ending_balance: 132730514 },
    { period_month: '2026-10-01', account_code: '2000', account_name: 'Utang', account_type: 'LIABILITY', period_debit: 0, period_credit: 0, ending_balance: 25355692 },
    { period_month: '2026-10-01', account_code: '3000', account_name: 'Modal', account_type: 'EQUITY', period_debit: 0, period_credit: 0, ending_balance: 89489285 }
  ];
  fallback.data.finance_p4_period_readiness_v1 = [];
  await fallback.start();
  fallback.click('[data-fin-v6-refresh],[data-fin-v6-open],[data-fin-v6-close],[data-fin-page],[data-fin-view],[data-fin-report-page],[data-fin-close-period]', 'reports');
  assert.match(fallback.rendered, /Rp 21,61 jt/, 'ledger fallback restores October revenue');
  assert.match(fallback.rendered, /Rp 17,89 jt/, 'ledger fallback restores October profit');
  fallback.click('[data-fin-v6-refresh],[data-fin-v6-open],[data-fin-v6-close],[data-fin-page],[data-fin-view],[data-fin-report-page],[data-fin-close-period]', 'control');
  fallback.click('[data-fin-v6-refresh],[data-fin-v6-open],[data-fin-v6-close],[data-fin-page],[data-fin-view],[data-fin-report-page],[data-fin-close-period]', 'reports');
  const positionButton = { closest: () => positionButton, hasAttribute: key => key === 'data-fin-view', getAttribute: () => 'position' };
  for (const handler of fallback.events.click || []) handler({ target: positionButton });
  assert.match(fallback.rendered, /Rp 132,73 jt/, 'ledger fallback restores October assets');
  assert.match(fallback.rendered, /Rp 0/, 'ledger fallback keeps the balance sheet balanced');

  const operational = harness('administration-v1.js', 'owner-administration-report');
  operational.control.failTable = 'ui_administration_detail_v1'; // Legacy view may fail while the canonical operational source remains readable.
  operational.data.offline_ops_history = [
    { source_period: '2026-10-01', source_file: 'old-import', amount: 999, item_name: 'Old', created_at: '2026-11-29T08:00:00Z', raw_data: { item_label: 'Old', category_label: 'Lama', cost_type: 'variable', imported_at: '2026-11-29T08:00:00Z' } },
    { source_period: '2026-10-01', source_file: 'latest-import', amount: 100, item_name: 'Gaji', created_at: '2026-11-30T08:00:00Z', raw_data: { item_label: 'Gaji', category_label: 'Biaya karyawan', cost_type: 'fixed', imported_at: '2026-11-30T08:00:00Z' } },
    { source_period: '2026-10-01', source_file: 'latest-import', amount: 150, item_name: 'Bahan', created_at: '2026-11-30T08:00:00Z', raw_data: { item_label: 'Bahan', category_label: 'Belanja bahan', cost_type: 'variable', imported_at: '2026-11-30T08:00:00Z' } },
    { source_period: '2026-10-01', source_file: 'latest-import', amount: 50, item_name: 'Meja', created_at: '2026-11-30T08:00:00Z', raw_data: { item_label: 'Meja', category_label: 'Investasi', cost_type: 'investment', imported_at: '2026-11-30T08:00:00Z' } }
  ];
  await operational.start();
  assert.doesNotMatch(operational.rendered, /Gagal memuat Administrasi/, 'legacy detail-view failure does not block canonical operational-source reporting');
  assert.match(operational.rendered, /Workbook/, 'operational history explains the workbook source instead of the purchase-to-finance journal flow');
  assert.match(operational.rendered, /TERSIMPAN/, 'operational history status is shown as saved, not needing reconciliation');
  assert.match(operational.rendered, /Rp300/, 'summary selects only the newest import version for the month');
  assert.doesNotMatch(operational.rendered, /Rp1\.299/, 'older import version is not double counted');
  assert.match(operational.rendered, /Rp100/, 'fixed cost is retained');
  assert.match(operational.rendered, /Rp150/, 'variable cost is retained');
  assert.match(operational.rendered, /Rp250/, 'investment is excluded from fixed plus variable cost totals');
  assert.match(operational.rendered, /Investasi terpisah/, 'investment has its own visible monthly structure column');
  assert.match(operational.rendered, /Rp50/, 'investment amount is shown separately from operating costs');
  const legacyOverviewReads = operational.calls.filter(call => call.name === 'ui_administration_overview_v1').length;
  await operational.refresh(); await operational.settle();
  assert.match(operational.rendered, /Rp300/, 'background refresh preserves the operational-source summary instead of reverting cards to legacy zero values');
  assert.equal(operational.calls.filter(call => call.name === 'ui_administration_overview_v1').length, legacyOverviewReads, 'operational-source mode skips the legacy background refresh');
  operational.openModal(); await operational.settle();
  assert.match(operational.rendered, /Rp300/, 'detail totals reconcile to the selected latest import');
  assert.doesNotMatch(operational.rendered, /Old/, 'inline detail table excludes rows from superseded imports');
  assert.match(operational.rendered, /Investasi/, 'inline detail table labels investment rows separately');
  const journal = harness('finance-accuracy-v6.js', 'owner-finance-report'); await journal.start();
  // Use the bound handler with the same attributes as the real detail button.
  const detailTarget = { closest: () => detailTarget, hasAttribute: key => key === 'data-fin-v6-open', getAttribute: () => 'journal' };
  for (const handler of journal.events.click || []) handler({ target: detailTarget });
  await journal.settle();
  journal.closeModal();
  const journalReads = journal.calls.filter(call => call.name === 'finance_journal_view_v1').length;
  await journal.refresh();
  for (const handler of journal.events.click || []) handler({ target: detailTarget });
  await journal.settle();
  assert.equal(journal.calls.filter(call => call.name === 'finance_journal_view_v1').length, journalReads + 1, 'successful read sync invalidates cached journal details');
  console.log('Web report read-only synchronization, DOM preservation, draft/modal, and stale-response tests: PASS');
})().catch(error => { console.error(error); process.exitCode = 1; });
