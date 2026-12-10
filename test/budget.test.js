import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { budgetError, budgetNotice, budgetState } from '../src/budget.js';
import { saveConfig } from '../src/config.js';

const costs = (cost, tokens) => ({ days: [{ day: 'dün', cost: 99, tokens: 1e9 }, { day: 'bugün', cost, tokens }] });

test('budgetState: yalnız bugün sayılır; %80 uyarı, %100 dolu; sınır yoksa hep ok', () => {
  assert.equal(budgetState(costs(5, 1000), {}).level, 'ok');
  assert.equal(budgetState(costs(5, 1000), { usd: 10 }).level, 'ok');
  assert.equal(budgetState(costs(8, 1000), { usd: 10 }).level, 'warn');
  assert.equal(budgetState(costs(10, 1000), { usd: 10 }).level, 'over');
  assert.equal(budgetState(costs(0, 900), { tokens: 1000 }).level, 'warn', 'token sınırı da sayılır (Codex dolar bildirmez)');
  assert.equal(budgetState(costs(1, 2000), { usd: 10, tokens: 1000 }).level, 'over', 'hangisi önce dolarsa');
  assert.match(budgetState(costs(2.5, 1000), { usd: 10 }).text, /Bugün \$2\.50 \/ \$10/);
  assert.equal(budgetState(null, { usd: 1 }).level, 'ok');
});

test('budgetNotice: her eşik günde bir kez; yeni gün sıfırlanır', () => {
  const seen = {};
  const warn = { level: 'warn' }; const over = { level: 'over' };
  assert.equal(budgetNotice(warn, seen, 'd1'), 'warn');
  assert.equal(budgetNotice(warn, seen, 'd1'), null);
  assert.equal(budgetNotice(over, seen, 'd1'), 'over');
  assert.equal(budgetNotice(over, seen, 'd1'), null);
  assert.equal(budgetNotice(over, seen, 'd2'), 'over', 'ertesi gün yine');
  assert.equal(budgetNotice({ level: 'ok' }, seen, 'd2'), null);
});

test('budget ayarları doğrulanarak yazılır', async () => {
  assert.equal(budgetError('dailyBudgetUsd', 12.5), null);
  assert.match(budgetError('dailyBudgetUsd', -1), /pozitif/);
  assert.match(budgetError('dailyBudgetTokens', 1.5), /tam sayı/);
  const dir = await mkdtemp(join(tmpdir(), 'budget-'));
  assert.equal((await saveConfig({ dailyBudgetUsd: 20 }, dir)).ok, true);
  assert.equal((await saveConfig({ dailyBudgetTokens: 'çok' }, dir)).ok, false);
});
