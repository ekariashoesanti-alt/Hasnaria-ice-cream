const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { buildStrictIndexRuntime } = require('../scripts/build-index-runtime');
const { inventoryStyleBlocks } = require('../scripts/style-csp-inventory');

const root = path.resolve(__dirname, '..');
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'hasnaria-strict-index-'));

try {
  const result = buildStrictIndexRuntime(path.join(root, 'index.html'), out);
  const html = result.html;

  if (/<script\b(?![^>]*\bsrc\s*=)[^>]*>/i.test(html)) throw new Error('inline script survived production index build');
  if (/\son[a-z]+\s*=/i.test(html)) throw new Error('inline event handler survived production index build');
  if (!html.includes('/auth-bootstrap.js')) throw new Error('auth bootstrap script missing');
  if (!html.includes('/password-reset-bootstrap.js')) throw new Error('password reset bootstrap script missing');
  if (!html.includes('/owner-shell-guard.js?v=19')) throw new Error('owner shell guard missing from production index');
  if (html.indexOf('/owner-shell-guard.js?v=19') > html.indexOf('/app.js')) throw new Error('owner shell guard must load before app runtime');
  if (!html.includes('/owner-green.css?v=15')) throw new Error('Owner green palette missing from production index');
  if (html.indexOf('/owner-green.css?v=15') < html.indexOf('/erp.css')) throw new Error('Owner green palette must load after ERP stylesheet');

  const ownerPalette = fs.readFileSync(path.join(root, 'owner-green.css'), 'utf8');
  const ownerShell = fs.readFileSync(path.join(root, 'owner-ui-modern.css'), 'utf8');
  const ownerBase = fs.readFileSync(path.join(root, 'owner-green-base.css'), 'utf8');
  if (!ownerShell.includes('background:#0b6a5b!important')) throw new Error('Desktop Owner sidebar must match sampled Hasnaria Terrace green');
  if (!ownerBase.includes('background:#0b6a5b!important')) throw new Error('Shared app sidebar must match sampled Hasnaria Terrace green');
  if (!html.includes('/assets/hasnaria-terrace-logo-clean.svg')) throw new Error('Hasnaria Terrace sidebar logo asset missing');
  const cleanLogo = fs.readFileSync(path.join(root, 'assets', 'hasnaria-terrace-logo-clean.svg'), 'utf8');
  if (!cleanLogo.includes('viewBox=\"0 0 1719 878\"')) throw new Error('Clean vector logo viewBox missing');
  if (!cleanLogo.includes('fill=\"#FFFFFF\"') || !cleanLogo.includes('fill=\"#FFD900\"')) throw new Error('Logo brand colors missing');
  if (!ownerPalette.includes('--hasnaria-green:#125644')) throw new Error('Hasnaria shell must use the approved #125644 brand green');
  if (!ownerPalette.includes('--hasnaria-accent:#125644')) throw new Error('Hasnaria controls must use the approved brand green');
  if (!ownerPalette.includes('--hasnaria-green-bg:#f7faf9')) throw new Error('Hasnaria workspace must use the green-white background system');
  if (!ownerPalette.includes('--hasnaria-green-ink:#143c30')) throw new Error('Hasnaria text must use dark green ink');

  // First paint must never show the old Sales entry/table or a false empty report.
  const core = fs.readFileSync(path.join(root, 'core-app.js'), 'utf8');
  if (!core.includes('if (role !== "owner") $("sales").innerHTML')) throw new Error('Owner still paints legacy Sales UI');
  if (!ownerPalette.includes('body.hasnaria-owner-erp #sales:not(.hidden) > :not(.sale-board)')) {
    throw new Error('Critical Sales legacy first-paint CSS gate missing');
  }
  if (!ownerPalette.includes(':not(:has(> .sale-board))::before')) {
    throw new Error('Canonical Sales initial loading placeholder missing');
  }
  if (html.indexOf('/owner-green.css?v=15') >= html.indexOf('/app.js')) {
    throw new Error('First-paint Sales CSS must load before core app');
  }
  const salesMarkup = fs.readFileSync(path.join(root, 'sales-board.part1.js'), 'utf8');
  if (!salesMarkup.includes('STATE.loading || (!STATE.fetched && !STATE.error)')) {
    throw new Error('Sales must show loading until first data request has resolved');
  }

  for (const name of ['auth-bootstrap.js', 'password-reset-bootstrap.js']) {
    const file = path.join(out, name);
    if (!fs.existsSync(file)) throw new Error(`${name} was not emitted`);
    const checked = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
    if (checked.status !== 0) throw new Error(checked.stderr || checked.stdout || `${name} syntax check failed`);
  }

  const auth = fs.readFileSync(path.join(out, 'auth-bootstrap.js'), 'utf8');
  if (!auth.includes('window.hasnariaGoogle')) throw new Error('Google OAuth function missing');
  if (!auth.includes("addEventListener('click'")) throw new Error('Google button event binding missing');

  const reset = fs.readFileSync(path.join(out, 'password-reset-bootstrap.js'), 'utf8');
  if (!reset.includes('resetPasswordForEmail')) throw new Error('password reset flow missing');

  const ownerGuard = fs.readFileSync(path.join(root, 'owner-shell-guard.js'), 'utf8');
  if (!ownerGuard.includes('__HASNARIA_OWNER_SHELL_BOOTSTRAPPED')) throw new Error('owner shell guard must be idempotent before static + fallback loading');

  const styleBlocks = inventoryStyleBlocks(root);
  if (styleBlocks.length < 6) throw new Error(`expected at least 6 unique inline style blocks, found ${styleBlocks.length}`);

  console.log('strict index runtime test: PASS');
  console.log('style CSP hash inventory:');
  for (const block of styleBlocks) console.log(`${block.hash}  ${block.source}#${block.index}`);
} finally {
  fs.rmSync(out, { recursive: true, force: true });
}
