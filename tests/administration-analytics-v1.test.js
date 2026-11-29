'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const js=fs.readFileSync('administration-analytics-v1.js','utf8');
const css=fs.readFileSync('administration-analytics-v1.css','utf8');
const admin=fs.readFileSync('administration-v1.js','utf8');
test('Expense analytics V1 is mounted by the existing Operational expense module',()=>{
 assert.match(admin,/administration-analytics-v1\.js\?v=1/);
 assert.match(admin,/administration-analytics-v1\.css\?v=1/);
 assert.match(js,/ui_administration_detail_v1/);
 assert.match(js,/get_ui_period_catalog_fast_v1/);
});
test('Expense analytics separates fixed, variable and investment costs and provides a 12-period trend',()=>{
 assert.match(js,/Biaya Tetap/);
 assert.match(js,/Biaya Variabel/);
 assert.match(js,/Belanja Investasi/);
 assert.match(js,/slice\(-12\)/);
 assert.match(js,/Trend Keseluruhan Pengeluaran/);
});
test('Excel upload reads B OPERASIONAL and keeps estimate separate from source nominal',()=>{
 assert.match(js,/B OPERASIONAL/);
 assert.match(js,/r\[2\]/);
 assert.match(js,/r\[3\]/);
 assert.match(js,/kolom EST dan nominal sumber dipisahkan/);
 assert.match(js,/PENGELUARAN PROMOSI/);
 assert.match(js,/BELANJA INVESTASI/);
});
test('V1 upload is preview-only and cannot write to finance, stock, or source tables',()=>{
 assert.match(js,/Belum disimpan ke database/);
 assert.doesNotMatch(js,/\.from\([^)]*\)\.(?:insert|update|upsert|delete)\s*\(/i);
 assert.doesNotMatch(js,/\.rpc\(['"](?:import|create|update|delete|post)_/i);
});
test('Analytics styles remain scoped to the Operational expenses host',()=>{
 assert.match(css,/#opExpensesHost/);
 assert.doesNotMatch(css,/(^|,)\s*body\s*\{/);
});
