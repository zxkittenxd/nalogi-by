/* Тесты дополнительных калькуляторов — node test-tools.js */
const { sickLeave, vacationPay, annuity, deposit, vat } = require('./tools.js');

let pass = 0, fail = 0;
function eq(name, actual, expected, tol = 0.011) {
  const ok = Math.abs(actual - expected) <= tol;
  if (ok) { pass++; console.log(`  ✓ ${name}: ${actual}`); }
  else { fail++; console.error(`  ✗ ${name}: получено ${actual}, ожидалось ${expected}`); }
}

console.log('--- Больничный (правила с 08.01.2026) ---');
// 2000 руб./мес × 18 / 547 = 65.8135...; стаж < 10 лет → 80%
let s = sickLeave(2000, 10, { stage10: false });
eq('среднедневной 2000×18/547', s.daily, 2000 * 18 / 547);
eq('10 дней, стаж <10 → 80%', s.benefit, 2000 * 18 / 547 * 0.8 * 10);
s = sickLeave(2000, 10, { stage10: true });
eq('10 дней, стаж ≥10 → 100%', s.benefit, 2000 * 18 / 547 * 10);
s = sickLeave(2000, 10, { stage10: false, child: true });
eq('уход за ребёнком → 100% независимо от стажа', s.benefit, 2000 * 18 / 547 * 10);
s = sickLeave(0, 10, {});
eq('нулевой доход → 0', s.benefit, 0);
s = sickLeave(2000, 0, {});
eq('0 дней → 0', s.benefit, 0);
s = sickLeave(2000, 10, { periodDays: 548 });
eq('свой период 548 дней', s.daily, 2000 * 18 / 548);

console.log('--- Отпускные ---');
// 2000 / 29.7 × 24 = 1616.1616; ФСЗН 16.1616; база 1600; НДФЛ 208; net 1392
let v = vacationPay(2000, 24);
eq('среднедневной 2000/29.7', v.daily, 67.34006734, 0.001);
eq('начислено за 24 дня', v.gross, 1616.161616, 0.001);
eq('ФСЗН 1%', v.fszn, 16.161616, 0.001);
eq('НДФЛ 13%', v.ndfl, 208.0, 0.001);
eq('на руки', v.net, 1392.0, 0.001);
v = vacationPay(0, 24);
eq('нулевой заработок → 0', v.net, 0);

console.log('--- Кредит (аннуитет) ---');
// 10 000 руб., 12% годовых, 12 мес: платёж ≈ 888.49, переплата ≈ 661.85
let a = annuity(10000, 12, 12);
eq('платёж 10k/12%/12мес', a.payment, 888.4879, 0.01);
eq('переплата', a.overpay, 661.8548, 0.05);
eq('итого выплат', a.total, 10661.8548, 0.05);
eq('строк графика', a.schedule.length, 12, 0);
eq('остаток после последнего платежа', a.schedule[11].balance, 0, 0.001);
a = annuity(1200, 0, 12);
eq('0% → платёж 100', a.payment, 100);
eq('0% → переплата 0', a.overpay, 0);
a = annuity(10000, 12, 1);
eq('1 месяц → выплата с процентами', a.total, 10100, 0.01);

console.log('--- Вклад ---');
// 1000 руб., 12%, 12 мес, капитализация: 1000×1.01^12 = 1126.825
let d = deposit(1000, 12, 12, true, 0);
eq('капитализация: итог', d.final, 1126.825030, 0.01);
eq('капитализация: проценты', d.interest, 126.825030, 0.01);
d = deposit(1000, 12, 12, false, 0);
eq('без капитализации: проценты 120', d.interest, 120);
eq('без капитализации: итог 1120', d.final, 1120);
d = deposit(1000, 12, 2, true, 100);
// м1: 10 → 1010 + 100 = 1110; м2: 11.10 → 1121.10
eq('пополнение: итог', d.final, 1121.10, 0.001);
eq('пополнение: внесено', d.invested, 1100, 0.001);
eq('пополнение: проценты', d.interest, 21.10, 0.001);
d = deposit(0, 12, 12, true, 0);
eq('нулевая сумма → 0', d.final, 0);

console.log('--- НДС ---');
let n = vat(1200, 20, 'extract');
eq('выделить 20% из 1200 → 200', n.vat, 200);
eq('без НДС → 1000', n.without, 1000);
n = vat(1000, 20, 'add');
eq('начислить 20% на 1000 → 200', n.vat, 200);
eq('с НДС → 1200', n.with, 1200);
n = vat(110, 10, 'extract');
eq('выделить 10% из 110 → 10', n.vat, 10);
n = vat(125, 25, 'extract');
eq('выделить 25% из 125 → 25', n.vat, 25);
n = vat(1000, 0, 'add');
eq('0% → 0', n.vat, 0);

console.log(`\nИТОГ: ${pass} пройдено, ${fail} провалено`);
process.exit(fail ? 1 : 0);
