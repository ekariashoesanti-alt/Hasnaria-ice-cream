'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const shell = read('owner-shell-guard.js');
const dashboard = read('owner-dashboard-one-view.js');
const kpis = read('owner-ceo-kpi-v1.js');
const app = read('app.js');
const indexBuilder = read('scripts/build-index-runtime.js');

assert.match(shell, /function ensureCeoKpis\(\)[\s\S]*?return state\.kpiLoad/,
  'KPI runtime loading must be promise-deduplicated');
assert.match(shell, /Promise\.resolve\(kpiReady\)\.then\(function\(\)\{return window\.__HASNARIA_DASHBOARD_ONE_VIEW\.mount\(\)\}/,
  'dashboard mount starts only after KPI runtime is ready');
assert.match(dashboard, /window\.__HASNARIA_CEO_KPI_V1\.mount\(S\.period\);[\s\S]*?var r=await dashboardPack\(\)/,
  'KPI source requests start before the dashboard pack request');
assert.match(dashboard, /function scheduleHpp\(seq\)[\s\S]*?loadHpp\(seq\)[\s\S]*?requestIdleCallback/,
  'expensive HPP coverage read is deferred until browser idle time');
assert.match(kpis, /periodCache[\s\S]*?180000/,
  'KPI data is cached for three minutes by selected period');
assert.match(kpis, /while\(cachedPeriods\.length>6\)/,
  'period cache remains bounded');
assert.match(app, /owner-shell-guard\.js\?v=20/);
assert.match(shell, /owner-dashboard-one-view\.js\?v=13/);
assert.match(shell, /owner-ceo-kpi-v1\.js\?v=8/);
assert.match(indexBuilder, /owner-shell-guard\.js\?v=20/);
console.log('Owner progressive data loading and bounded KPI cache: PASS');
