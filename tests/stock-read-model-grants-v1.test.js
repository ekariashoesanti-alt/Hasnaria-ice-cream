'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const sql = fs.readFileSync(path.join(__dirname, '..', 'supabase/migrations/20261129130000_stock_read_models_select_only_v1.sql'), 'utf8');

test('stock audit and BOM impact views grant SELECT only to app roles', () => {
  assert.match(sql, /revoke all privileges on table public\.%I from public, anon, authenticated, service_role/i);
  assert.match(sql, /grant select on table public\.%I to authenticated, service_role/i);
  assert.match(sql, /ui_stock_sales_link_audit_v1/);
  assert.match(sql, /ui_stock_recipe_review_v1/);
  assert.match(sql, /ui_stock_recipe_component_impact_v1/);
  assert.match(sql, /ui_stock_recipe_combined_impact_v1/);
});
