'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');

const migration=fs.readFileSync(
  'supabase/migrations/20261026_stock_sales_bridge_ledger_coverage.sql',
  'utf8'
);
const sync=migration.slice(
  migration.indexOf('create or replace function private.sync_sale_item_inventory_movement'),
  migration.indexOf('revoke execute on function private.sync_sale_item_inventory_movement')
);

test('sale consumption requires an approved recipe effective on the sale date',()=>{
  assert.match(sync,/rv\.status='verified'/);
  assert.match(sync,/rv\.effective_from<=v_sold_at/);
  assert.match(sync,/if v_approved is null then return; end if;/);
});

test('sale consumption requires every active BOM component to be verified',()=>{
  assert.match(sync,/count\(\*\) filter\(where active\)/);
  assert.match(sync,/count\(\*\) filter\(where active and bom_status='verified'\)/);
  assert.match(sync,/if v_total=0 or v_verified<>v_total then return; end if;/);
  assert.match(sync,/v_rec\.qty_per_sale<=0/);
});

test('sale consumption is idempotent per sale item and inventory SKU',()=>{
  assert.match(sync,/reference_type='sale_item'/);
  assert.match(sync,/reference_id=p_sale_item_id/);
  assert.match(sync,/if v_matches>1 then/);
  assert.match(sync,/SALE_ITEM:'\|\|p_sale_item_id::text\|\|':'\|\|v_rec\.inventory_item_id::text/);
  assert.match(sync,/on conflict \(brand_id,source_key\)/);
});

test('sale item trigger delegates to guarded sync and cannot expose sync to clients',()=>{
  const trigger=fs.readFileSync('supabase/migrations/20261026_stock_sales_bridge_ledger_coverage.sql','utf8');
  assert.match(trigger,/revoke execute on function private\.sync_sale_item_inventory_movement\(uuid\)[\s\S]*from public,anon,authenticated/i);
  assert.match(trigger,/grant execute on function private\.sync_sale_item_inventory_movement\(uuid\)[\s\S]*to service_role/i);
});
