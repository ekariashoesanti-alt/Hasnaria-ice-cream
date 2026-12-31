const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const sql = fs.readFileSync(
  'supabase/migrations/20261230035217_owner_only_physical_stock_opname_rpc.sql',
  'utf8'
);

test('physical stock opname enforces active Owner role in the private RPC', () => {
  assert.match(sql, /private\.has_role\(ARRAY\['owner'\]::text\[\]\)/);
  assert.match(sql, /Owner role required for physical stock opname/);
});

test('public and private opname RPCs deny anon and grant authenticated', () => {
  for (const schema of ['public', 'private']) {
    assert.match(sql, new RegExp(
      'REVOKE EXECUTE ON FUNCTION ' + schema +
      '\\.resolve_physical_stock_opname\\(uuid,numeric,date,text\\) FROM PUBLIC, anon',
      'i'
    ));
    assert.match(sql, new RegExp(
      'GRANT EXECUTE ON FUNCTION ' + schema +
      '\\.resolve_physical_stock_opname\\(uuid,numeric,date,text\\) TO authenticated',
      'i'
    ));
  }
});

test('generated variance is calculated by PostgreSQL, not inserted by the RPC', () => {
  const insert = sql.match(/INSERT INTO public\.inventory_stock_opname\s*\(([\s\S]*?)\)\s*VALUES/i);
  assert.ok(insert, 'stock opname insert must exist');
  assert.doesNotMatch(insert[1], /\bvariance\b/i);
  assert.match(sql, /'variance', v_opname\.variance/);
});

test('migration has bounded lock and statement timeouts and transactional verification', () => {
  assert.match(sql, /SET LOCAL lock_timeout = '2s'/);
  assert.match(sql, /SET LOCAL statement_timeout = '25s'/);
  assert.match(sql, /VERIFY FAILED: owner-only guard missing/);
  assert.match(sql, /COMMIT;/);
});
