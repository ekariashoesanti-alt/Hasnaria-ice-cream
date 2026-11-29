'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const migration = fs.readFileSync(path.join(root, 'supabase/migrations/20261129120000_guard_stock_consumption_on_source_qty_v1.sql'), 'utf8');
const importer = fs.readFileSync(path.join(root, 'sales-import-v2.js'), 'utf8');
const stockUi = fs.readFileSync(path.join(root, 'stock-control-v3.js'), 'utf8');

test('existing sale-item rows default to occurrence-only, without rewriting history', () => {
  assert.match(migration, /add column if not exists qty_is_source boolean not null default false/i);
  assert.match(migration, /Existing rows default false until source evidence is re-imported/i);
  assert.doesNotMatch(migration, /update public\\.sale_items\\s+set qty_is_source/i);
  assert.doesNotMatch(migration, /delete from public\\.sale_items/i);
});

test('the importer marks only explicit positive integer source Qty as stock-eligible', () => {
    assert.match(importer, /qtyIsSource=!!kQty&&qtyRaw!=null&&String\(qtyRaw\)\.trim\(\)!==''&&Number\.isSafeInteger\(qty\)&&qty>0&&name\.indexOf\(','\)<0/);
  assert.match(importer, /qty_is_source:it\.qty_is_source===true/);
});

test('inventory consumption and verified COGS fail closed without source Qty', () => {
  assert.match(migration, /private\\.guard_sale_item_qty_provenance_v1/);
  assert.match(migration, /private\\.is_owner\\(\\)/);
  assert.match(migration, /v_item\.qty_is_source is not true then return/i);
  assert.match(migration, /new\.qty_is_source is not true then/i);
  assert.match(migration, /si\.qty_is_source is true/);
  assert.match(migration, /si\.qty_is_source is true\s+and s\.sold_at between v_from and v_to/);
});

test('read models only forecast source-verified units and expose quantity provenance', () => {
  assert.match(migration, /qty_source_unverified_rows/);
  assert.match(migration, /qty_source_rows/);
  assert.match(migration, /where si\.product_id is not null and si\.qty_is_source is true/i);
  assert.match(migration, /si\.product_id is not null and si\.qty_is_source is true/);
  assert.match(stockUi, /Qty sumber belum terverifikasi/);
  assert.match(stockUi, /sudah memiliki mutasi konsumsi/);
});

test('the monthly SKU report remains a review-only source, not a stock posting path', () => {
  assert.match(migration, /source-verified sales quantity gate/i);
    assert.doesNotMatch(migration, /sales_product_report_lines|stage_sales_product_report_v1/i);
  assert.doesNotMatch(migration, /update public\.sales\s/i);
});
