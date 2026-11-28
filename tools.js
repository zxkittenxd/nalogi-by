/* ===== Налоги·BY — tools.js =====
 * Расчётные модули дополнительных калькуляторов:
 * больничный (правила с 08.01.2026), отпускные (Инструкция № 47),
 * кредит (аннуитет), вклад (капитализация), НДС (ставки РБ 2026).
 * Чистые функции экспортируются для тестов (node test-tools.js).
 */
const T = {
  fsznRate: 0.01,          // взнос работника в ФСЗН, 1%
  ndflRate: 0.13,          // подоходный налог, базовая ставка
  vacationAvgDays: 29.7,   // среднемесячное число календарных дней (Инструкция № 47)
  sickMonths: 18,          // расчётный период больничного, месяцев (с 2024 г.)
  sickDays: 547,           // ориентировочное число календарных дней за 18 месяцев
  sickRateLow: 0.80,       // стаж менее 10 лет — 80% (правила с 08.01.2026)
  sickRateHigh: 1.00,      // стаж 10 лет и более — 100% с первого дня
  mzp2026: 858             // МЗП с 01.01.2026, руб.
};

/* ---------- Больничный (оценка по правилам с 08.01.2026) ----------
 * avgMonthly — средний месячный доход, с которого платились взносы ФСЗН,
 *              за 18 месяцев до квартала начала болезни;
 * days       — календарные дни нетрудоспособности;
 * opts.stage10 — страховой стаж 10 лет и более;
 * opts.child   — уход за больным ребёнком до 14 лет (100% независимо от стажа);
 * opts.periodDays — календарные дни расчётного периода (по умолчанию ≈547).
 * Точную сумму назначает ФСЗН по данным персучёта; это ориентировочная оценка.
 */
function sickLeave(avgMonthly, days, opts) {
  opts = opts || {};
  avgMonthly = Math.max(0, +avgMonthly || 0);
  days = Math.max(0, Math.floor(+days || 0));
  const periodDays = Math.max(1, Math.floor(+opts.periodDays || T.sickDays));
  const daily = avgMonthly * T.sickMonths / periodDays;
  const rate = (opts.child || opts.stage10) ? T.sickRateHigh : T.sickRateLow;
  const benefit = daily * rate * days;
  return { daily, rate, days, benefit, periodDays, avgMonthly };
}

/* ---------- Отпускные ----------
 * avgMonthly — средний месячный заработок за 12 месяцев до месяца отпуска;
 * days — календарные дни отпуска (без государственных праздников).
 * Среднедневной = avgMonthly / 29,7. Удержания: ФСЗН 1% и подоходный 13%.
 */
function vacationPay(avgMonthly, days) {
  avgMonthly = Math.max(0, +avgMonthly || 0);
  days = Math.max(0, +days || 0);
  const daily = avgMonthly / T.vacationAvgDays;
  const gross = daily * days;
  const fszn = gross * T.fsznRate;
  const base = Math.max(0, gross - fszn);
  const ndfl = base * T.ndflRate;
  const net = gross - fszn - ndfl;
  return { daily, gross, fszn, base, ndfl, net, days };
}

/* ---------- Кредит: аннуитетные платежи ---------- */
function annuity(amount, annualRatePct, months) {
  amount = Math.max(0, +amount || 0);
  months = Math.max(1, Math.floor(+months || 1));
  const r = Math.max(0, +annualRatePct || 0) / 100 / 12;
  const payment = r === 0 ? amount / months : amount * r / (1 - Math.pow(1 + r, -months));
  let balance = amount;
  const schedule = [];
  for (let i = 1; i <= months; i++) {
    const interest = balance * r;
    let principal = payment - interest;
    if (i === months || principal > balance) principal = balance; // последний платёж — точное закрытие
    const pay = principal + interest;
    balance = Math.max(0, balance - principal);
    schedule.push({ i, payment: pay, interest, principal, balance });
  }
  const total = schedule.reduce((s, x) => s + x.payment, 0);
  return { payment, total, overpay: total - amount, schedule, months };
}

/* ---------- Вклад: капитализация и пополнения ----------
 * Пополнение вносится в конце месяца и начинает работать со следующего.
 * capitalize=false — проценты выплачиваются в конце срока (не капитализируются).
 */
function deposit(amount, annualRatePct, months, capitalize, topup) {
  amount = Math.max(0, +amount || 0);
  months = Math.max(1, Math.floor(+months || 1));
  topup = Math.max(0, +topup || 0);
  const r = Math.max(0, +annualRatePct || 0) / 100 / 12;
  let balance = amount, accrued = 0, added = 0;
  for (let i = 1; i <= months; i++) {
    const interest = balance * r;
    if (capitalize) balance += interest;
    else accrued += interest;
    if (i < months && topup > 0) { balance += topup; added += topup; }
  }
  const invested = amount + added;
  const interestTotal = capitalize ? balance - invested : accrued;
  const final = capitalize ? balance : balance + accrued;
  return { final, interest: interestTotal, invested, added, months };
}

/* ---------- НДС: выделить / начислить ---------- */
function vat(amount, ratePct, mode) {
  amount = Math.max(0, +amount || 0);
  const r = Math.max(0, +ratePct || 0) / 100;
  if (mode === 'extract') {
    const v = amount * r / (1 + r);
    return { vat: v, without: amount - v, with: amount, rate: r };
  }
  const v = amount * r;
  return { vat: v, without: amount, with: amount + v, rate: r };
}

/* ---------- Форматирование и UI-хелперы ---------- */
function fmt(n) {
  if (n === null || n === undefined || isNaN(n)) return '—';
  return new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);
}
function fmt0(n) {
  return new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 }).format(Math.round(n));
}
function fillTable(el, rows) {
  if (!el) return;
  el.innerHTML = rows.map(([label, val, cls]) => {
    const trCls = (cls || '').split(' ').filter((c) => c === 'total' || c === 'muted-row').join(' ');
    const tdCls = (cls || '').split(' ').filter((c) => c === 'minus' || c === 'plus').join(' ');
    return `<tr class="${trCls}"><td>${label}</td><td class="${tdCls}">${val}</td></tr>`;
  }).join('');
}
function toast(msg) {
  let t = document.getElementById('toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; document.body.appendChild(t); }
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 1800);
}
function setupCopy(btnId, getText) {
  const btn = document.getElementById(btnId);
  if (!btn) return;
  btn.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(getText()); toast('Скопировано в буфер обмена'); }
    catch (e) { toast('Не удалось скопировать'); }
  });
}
function tableText(tableId) {
  const el = document.getElementById(tableId);
  if (!el) return '';
  return [...el.querySelectorAll('tr')].map((tr) => `${tr.cells[0].textContent}: ${tr.cells[1].textContent}`).join('\n');
}
function readParams(ids) {
  try {
    const q = new URLSearchParams(location.search);
    ids.forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      const v = q.get(id);
      if (v === null) return;
      if (el.type === 'checkbox') el.checked = v === '1';
      else if (el.type === 'radio') { /* пропускаем */ }
      else el.value = v;
    });
    const radio = q.get('radio');
    if (radio) { const r = document.querySelector(`input[type="radio"][value="${radio}"]`); if (r) r.checked = true; }
  } catch (e) { /* noop */ }
}

const api = { T, sickLeave, vacationPay, annuity, deposit, vat, fmt, fmt0, fillTable, toast, setupCopy, tableText, readParams };
if (typeof window !== 'undefined') window.Tools = api;
if (typeof module !== 'undefined' && module.exports) module.exports = api;
