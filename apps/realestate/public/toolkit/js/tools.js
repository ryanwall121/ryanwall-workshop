/* Stewardship Toolkit: extra tools. Each entry is a spec; index.html builds the form, result panel and table from it.
   calc(v, H) gets parsed values (numbers, strings for select/text/date/month, booleans for checks) and helpers H.
   Return {big, neg, bigl, chips:[[value, label, bad]], stats:[[label, value]], warn:[text], table:{title, head, rows:[[...]], tot:[row indexes]}, copy:[lines]}.
   All text returned is escaped by the renderer. Defaults that are data carry a date and source; the rest are labelled samples or assumptions. */
window.WBTools = (() => {
const pmt = (L, r, n) => !(L > 0) || !(n > 0) ? 0 : r ? L * (r / 1200) / (1 - (1 + r / 1200) ** -n) : L / n;
const balAfter = (L, r, n, k) => { const i = r / 1200, p = pmt(L, r, n); if (!i) return Math.max(0, L - p * k); return Math.max(0, L * (1 + i) ** k - p * ((1 + i) ** k - 1) / i); };
const RATE = '7.21'; const RATE_NOTE = 'Freddie Mac 30-year average, 7.21% on Dec 3, 2026. Use your lender’s quote.';
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const parseDate = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? new Date(+m[1], m[2] - 1, +m[3]) : null; };
const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const dstr = d => `${MON[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
const mstr = (start, k) => { const [y, m] = (start || '').split('-').map(Number); const d = new Date(y || 2027, (m || 1) - 1 + k, 1); return MON[d.getMonth()] + ' ' + d.getFullYear(); };
const span = m => { const y = Math.floor(m / 12), r = Math.round(m % 12); return [y ? y + (y === 1 ? ' year' : ' years') : '', r ? r + (r === 1 ? ' month' : ' months') : ''].filter(Boolean).join(', ') || '0 months'; };
const pc = n => isFinite(n) ? n.toFixed(1) + '%' : '–';
const today = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
const dayDiff = (a, b) => Math.round((b - a) / 864e5);

return [
/* 1. FREEDOM NUMBER */
{id: 'freedom', title: 'Freedom number', nav: 'Freedom number', group: 'Plan',
 verse: '“A good person leaves an inheritance for their children’s children.” Proverbs 13:22 (NIV)',
 intro: 'How many rental doors it takes to replace the income you need, and how long it takes to get there if you keep saving and put each door’s cash flow back to work.',
 groups: [
  {h: 'Your number', f: [
    {id: 'need', l: 'Monthly income to replace', u: '$', v: '5,000', n: 'What your household needs each month, before taxes.'},
    {id: 'passive', l: 'Passive income you already have', u: '$', v: '0', n: 'Per month: rentals you own, pensions, dividends.'}]},
  {h: 'Each door', f: [
    {id: 'cf', l: 'Cash flow per door / mo', u: '$', v: '300', n: 'WealthBuilders’ minimum per property. Use your actual average if you own rentals.'},
    {id: 'price', l: 'Price per door', u: '$', v: '160,000'},
    {id: 'down', l: 'Down payment', u: '%', v: '25', half: 1}, {id: 'close', l: 'Closing and repairs', u: '%', v: '3', half: 1}]},
  {h: 'Your pace', f: [
    {id: 'cash', l: 'Cash ready to invest now', u: '$', v: '50,000'},
    {id: 'save', l: 'You can save / mo', u: '$', v: '2,000'},
    {id: 'grow', l: 'Cash flow growth / yr', u: '%', v: '0', n: 'Your assumption. Rents usually rise over time; 0% keeps it conservative.'},
    {id: 'reinv', l: 'Reinvest rental cash flow into the next door', t: 'check', v: true}]}],
 calc(v, H) {
  if (!(v.need > 0)) return {big: '–', bigl: 'Enter the monthly income you want to replace.'};
  const gap = v.need - v.passive, per = v.price * (v.down + v.close) / 100;
  if (gap <= 0) return {big: 'Free', bigl: 'Your passive income already covers what you need.', stats: [['Passive income', H.usd(v.passive) + '/mo']]};
  if (v.cf <= 0) return {big: '–', neg: 1, bigl: 'Cash flow per door has to be above $0.', warn: ['A door that doesn’t cash flow can’t move you toward freedom.']};
  const doors = Math.ceil(gap / v.cf);
  let bank = v.cash, d = 0, m = 0; const rows = [];
  const cfAt = mo => v.cf * (1 + v.grow / 100) ** Math.floor(mo / 12);
  const done = mo => d * cfAt(mo) + v.passive >= v.need;
  while (!done(m) && m < 600) {
    m++; bank += v.save + (v.reinv ? d * cfAt(m) : 0);
    while (per > 0 && bank >= per && !done(m)) { bank -= per; d++; }
    if (m % 12 === 0) rows.push([m / 12, d, H.usd(d * cfAt(m)), H.usd(bank)]);
  }
  const ok = done(m), last = ok && m % 12 ? [[(m / 12).toFixed(1), d, H.usd(d * cfAt(m)), H.usd(bank)]] : [];
  return {big: ok ? span(m) : '50+ years', neg: !ok, bigl: ok ? `until rentals cover ${H.usd(v.need)} a month` : 'At this pace you don’t get there in 50 years. Save more or raise cash flow per door.',
   chips: [[doors + ' doors', 'needed at ' + H.usd(v.cf) + '/mo each'], [H.usd(doors * per), 'cash needed for all of them']],
   stats: [['Gap to cover', H.usd(gap) + '/mo'], ['Cash per door', H.usd(per)], ['Doors bought in the plan', d], ['Monthly saving', H.usd(v.save)]],
   table: {title: 'Year by year', head: ['Year', 'Doors', 'Rental cash flow / mo', 'Cash on hand'], rows: rows.slice(0, 50).concat(last)},
   link: {href: '/triple-x/#allow-' + Math.round(v.need), text: 'Build the plan in the Triple X Factor planner'},
   copy: [`Freedom number: ${doors} doors at ${H.usd(v.cf)}/mo to replace ${H.usd(gap)}/mo.`, ok ? `Time to get there: ${span(m)}.` : 'Not within 50 years at this pace.']};
 },
 src: ['Buys a door as soon as saved cash covers its down payment and closing, and stops once rental cash flow plus passive income reaches your number. Cash flow is before income tax.',
       'Doors needed uses today’s cash flow; with growth turned on, the plan may finish with fewer.']},

/* 2. MORTGAGE PAYOFF (inside Debt snowball) */
{id: 'mortgage', title: 'Mortgage payoff', mount: 'v-debt',
 intro: 'Once the smaller debts are gone, see what extra payments do to the house.',
 groups: [
  {h: 'Your mortgage', f: [
    {id: 'bal', l: 'Balance today', u: '$', v: '220,000'},
    {id: 'rate', l: 'Interest rate', u: '%', v: '6.5', half: 1}, {id: 'yrs', l: 'Years left', u: 'yr', v: '27', half: 1},
    {id: 'start', l: 'Next payment', t: 'month', v: 'next'}], note: 'Sample loan; use the numbers on your statement. Principal and interest only; escrow for tax and insurance doesn’t change.'},
  {h: 'Extra payments', f: [
    {id: 'extra', l: 'Extra each month', u: '$', v: '200'},
    {id: 'lump', l: 'One-time extra', u: '$', v: '0', half: 1}, {id: 'lumpm', l: 'In payment number', v: '12', half: 1}]}],
 calc(v, H) {
  const n = Math.round(v.yrs * 12), P = pmt(v.bal, v.rate, n), i = v.rate / 1200;
  const run = (ex, lump) => { let b = v.bal, k = 0, int = 0; const yb = []; while (b > 0.005 && k < 1200) { k++; const it = b * i; int += it; b = b + it - Math.min(b + it, P + ex + (k === Math.round(v.lumpm) ? lump : 0)); if (k % 12 === 0) yb.push(b); } return {k, int, yb}; };
  const base = run(0, 0), fast = run(v.extra, v.lump);
  const rows = []; for (let y = 0; y < Math.ceil(base.k / 12); y++) rows.push([mstr(v.start, (y + 1) * 12), H.usd(fast.yb[y] ?? 0), H.usd(base.yb[y] ?? 0)]);
  if (!(P > 0)) return {big: '–', bigl: 'Enter a balance, rate and years left.'};
  if (P <= v.bal * i) return {big: '–', neg: 1, bigl: 'That payment doesn’t cover the interest.'};
  return {big: mstr(v.start, fast.k - 1), bigl: `paid off · ${span(base.k - fast.k)} sooner than ${mstr(v.start, base.k - 1)}`,
   chips: [[H.usd(base.int - fast.int), 'interest saved'], [H.usd(P + v.extra), 'monthly principal and interest with extra']],
   stats: [['Regular payment (P&I)', H.usd(P)], ['Interest, regular schedule', H.usd(base.int)], ['Interest with extra', H.usd(fast.int)], ['Payments left', fast.k + ' instead of ' + base.k]],
   table: {title: 'Balance at year end', head: ['Year', 'With extra', 'Regular'], rows},
   copy: [`Mortgage payoff: ${H.usd(v.bal)} at ${v.rate}%, ${H.usd(v.extra)}/mo extra.`, `Paid off ${mstr(v.start, fast.k - 1)}, ${span(base.k - fast.k)} sooner, ${H.usd(base.int - fast.int)} less interest.`]};
 },
 src: ['Interest is figured monthly at the yearly rate ÷ 12. Ask your servicer to apply extra money to principal.']},

/* 3. SELLER FINANCING */
{id: 'seller', title: 'Seller financing', nav: 'Seller financing', group: 'Buy',
 verse: '“Let no debt remain outstanding, except the continuing debt to love one another.” Romans 13:8 (NIV)',
 intro: 'Compare a note carried by the seller with a bank loan on the same house: payment, cash to close, and the balloon you’ll owe when the note comes due.',
 groups: [
  {h: 'The house', f: [{id: 'price', l: 'Purchase price', u: '$', v: '250,000'}]},
  {h: 'Seller’s terms', f: [
    {id: 'sdown', l: 'Down payment', u: '%', v: '10', half: 1}, {id: 'srate', l: 'Interest rate', u: '%', v: '6', half: 1},
    {id: 'samort', l: 'Payments figured over', u: 'yr', v: '30', half: 1}, {id: 'sball', l: 'Balloon due in', u: 'yr', v: '5', half: 1},
    {id: 'sclose', l: 'Closing costs', u: '%', v: '1.5'}], note: 'Sample terms; everything here is negotiated with the seller.'},
  {h: 'Bank loan to compare', f: [
    {id: 'bdown', l: 'Down payment', u: '%', v: '25', half: 1}, {id: 'brate', l: 'Interest rate', u: '%', v: RATE, half: 1},
    {id: 'bterm', l: 'Term', u: 'yr', v: '30', half: 1}, {id: 'bclose', l: 'Closing costs', u: '%', v: '3', half: 1}], note: RATE_NOTE + ' Investor loans usually price higher.'}],
 calc(v, H) {
  const sL = v.price * (1 - v.sdown / 100), sP = pmt(sL, v.srate, v.samort * 12), bm = Math.round(v.sball * 12);
  const balloon = v.sball > 0 && v.sball < v.samort ? balAfter(sL, v.srate, v.samort * 12, bm) : 0;
  const sInt = sP * Math.min(bm || v.samort * 12, v.samort * 12) - (sL - balloon);
  const bL = v.price * (1 - v.bdown / 100), bP = pmt(bL, v.brate, v.bterm * 12);
  const sCash = v.price * (v.sdown + v.sclose) / 100, bCash = v.price * (v.bdown + v.bclose) / 100;
  const diff = bP - sP;
  return {big: H.usd(Math.abs(bCash - sCash)), neg: bCash < sCash, bigl: bCash >= sCash ? 'less cash to close with the seller’s note' : 'more cash to close with the seller’s note',
   chips: [[H.usd(Math.abs(diff)), diff >= 0 ? 'less per month than the bank' : 'more per month than the bank', diff < 0], [balloon ? H.usd(balloon) : 'None', balloon ? `balloon due in year ${v.sball}` : 'fully paid over the term', !!balloon]],
   stats: [['Seller loan', H.usd(sL)], ['Seller payment (P&I)', H.usd(sP) + '/mo'], ['Interest to the seller' + (balloon ? ' until the balloon' : ''), H.usd(sInt)], ['Cash to close, seller', H.usd(sCash)],
     ['Bank loan', H.usd(bL)], ['Bank payment (P&I)', H.usd(bP) + '/mo'], ['Cash to close, bank', H.usd(bCash)]],
   warn: balloon ? [`Plan the exit now: in year ${v.sball} you must refinance, sell or pay ${H.usd(balloon)}. If rates or values move against you, that is when the deal gets tested.`] : [],
   copy: [`Seller financing on ${H.usd(v.price)}: ${H.usd(sP)}/mo vs bank ${H.usd(bP)}/mo.`, `Cash to close ${H.usd(sCash)} vs ${H.usd(bCash)}.` + (balloon ? ` Balloon ${H.usd(balloon)} in year ${v.sball}.` : '')]};
 },
 src: ['Balloon = loan balance left after the balloon year’s payments on the seller’s amortization schedule.',
       'Seller financing a home someone will live in can fall under federal lending rules (Dodd-Frank, Regulation Z). Use a real estate attorney or title company to write the note and record it.']},

/* 4. 1031 DEADLINES */
{id: 'x1031', title: '1031 exchange deadlines', nav: '1031 deadlines', group: 'Loans and taxes',
 verse: '“Commit to the LORD whatever you do, and he will establish your plans.” Proverbs 16:3 (NIV)',
 intro: 'Selling a rental and buying another? Here are your two hard deadlines and the targets for deferring all the gain.',
 groups: [
  {h: 'The sale', f: [
    {id: 'sold', l: 'Sale closing date', t: 'date', v: 'today'},
    {id: 'salep', l: 'Sale price', u: '$', v: '400,000'},
    {id: 'costs', l: 'Selling costs', u: '$', v: '24,000'},
    {id: 'debt', l: 'Mortgage paid off at closing', u: '$', v: '150,000'}]},
  {h: 'The replacement', f: [
    {id: 'repl', l: 'Replacement price', u: '$', v: '420,000'},
    {id: 'newdebt', l: 'New mortgage', u: '$', v: '194,000'}], note: 'Sample numbers. Your qualified intermediary holds the sale proceeds; touching them ends the exchange.'}],
 calc(v, H) {
  const s = parseDate(v.sold); if (!s) return {big: '–', bigl: 'Enter the sale closing date.'};
  const d45 = addDays(s, 45), d180 = addDays(s, 180), due = new Date(s.getFullYear() + 1, 3, 15), t = today();
  const end = d180 > due ? due : d180, left = x => { const n = dayDiff(t, x); return n < 0 ? 'passed' : n === 0 ? 'today' : n + ' days left'; };
  const netSale = v.salep - v.costs, proceeds = v.salep - v.costs - v.debt, equity = v.repl - v.newdebt;
  const shortV = Math.max(0, netSale - v.repl), shortC = Math.max(0, proceeds - equity);
  const w = [];
  if (d180 > due) w.push(`Day 180 (${dstr(d180)}) falls after your tax return due date (${dstr(due)}). File an extension to keep the full 180 days, or the exchange ends on ${dstr(due)}.`);
  if (shortV || shortC) w.push(`About ${H.usd(Math.max(shortV, shortC))} may be taxable “boot”: ${shortV ? 'the replacement costs less than the net sale price' : ''}${shortV && shortC ? ' and ' : ''}${shortC ? 'less cash goes into the new property than came out of the old one' : ''}. Confirm with your CPA.`);
  return {big: dstr(d45), bigl: `identify replacement property by midnight · ${left(d45)}`,
   chips: [[dstr(end), 'close on the replacement · ' + left(end)], [H.usd(2 * v.salep), '200% rule cap if you list 4+ properties']],
   stats: [['Day 45', dstr(d45)], ['Day 180', dstr(d180)], ['Tax return due (no extension)', dstr(due)], ['Net sale price to match or beat', H.usd(netSale)], ['Cash to reinvest (to the intermediary)', H.usd(proceeds)], ['Cash going into the replacement', H.usd(equity)]],
   warn: w,
   copy: [`1031 exchange: sold ${dstr(s)}.`, `Identify by ${dstr(d45)}; close by ${dstr(end)}.`, `Buy at least ${H.usd(netSale)} and reinvest ${H.usd(proceeds)}.`]};
 },
 src: ['Deadlines: identify within 45 days and receive the replacement within the earlier of 180 days or your tax return due date with extensions (IRC §1031(a)(3); Treas. Reg. §1.1031(k)-1(b)). Days are calendar days, counted from the day after closing, and weekends and holidays don’t move them. Only an IRS disaster postponement does (Rev. Proc. 2018-58).',
       'Identification (Treas. Reg. §1.1031(k)-1(c)(4)): up to 3 properties of any value, or any number if their total is no more than 200% of what you sold; otherwise you must buy at least 95% of what you identified.',
       'Boot here is a rough screen: buy at least the net sale price and put in at least the cash that came out. Real boot math nets debt relief against new debt and added cash. Use a qualified intermediary and a CPA.']},

/* 5. REFINANCE BREAK-EVEN */
{id: 'refi', title: 'Refinance break-even', nav: 'Refinance break-even', group: 'Loans and taxes',
 verse: '“The prudent see danger and take refuge, but the simple keep going and pay the penalty.” Proverbs 27:12 (NIV)',
 intro: 'Is a new rate worth the closing costs? See the new payment and how many months it takes to earn the costs back.',
 groups: [
  {h: 'Current loan', f: [
    {id: 'bal', l: 'Balance today', u: '$', v: '280,000'},
    {id: 'crate', l: 'Interest rate', u: '%', v: '8', half: 1}, {id: 'yleft', l: 'Years left', u: 'yr', v: '28', half: 1}], note: 'Sample loan; use your statement.'},
  {h: 'New loan', f: [
    {id: 'nrate', l: 'New rate', u: '%', v: RATE, half: 1}, {id: 'nterm', l: 'New term', u: 'yr', v: '30', half: 1},
    {id: 'costs', l: 'Closing costs', u: '$', v: '6,000', half: 1}, {id: 'cashout', l: 'Cash out', u: '$', v: '0', half: 1},
    {id: 'roll', l: 'Closing costs paid', t: 'select', o: [['cash', 'In cash at closing'], ['roll', 'Added to the loan']], v: 'cash'}], note: RATE_NOTE}],
 calc(v, H) {
  const cn = Math.round(v.yleft * 12), cP = pmt(v.bal, v.crate, cn);
  const nL = v.bal + v.cashout + (v.roll === 'roll' ? v.costs : 0), nn = v.nterm * 12, nP = pmt(nL, v.nrate, nn);
  const save = cP - nP, be = save > 0 ? v.costs / save : Infinity;
  const cInt = cP * cn - v.bal, nInt = nP * nn - nL;
  const w = [];
  if (v.nterm > v.yleft) w.push(`The new loan runs ${v.nterm} years against ${v.yleft} left on the old one, so part of the lower payment is just a longer payoff. Compare total interest too.`);
  if (v.cashout > 0) w.push('With cash out, the new payment covers a bigger loan, so the savings aren’t apples to apples.');
  return {big: isFinite(be) ? Math.ceil(be) + ' months' : 'Never', neg: !isFinite(be), bigl: isFinite(be) ? `to earn back ${H.usd(v.costs)} in closing costs` : 'The new payment isn’t lower, so the costs never come back.',
   chips: [[H.usd(save), 'saved per month', save <= 0], [H.usd(cInt - nInt), 'less total interest', cInt - nInt < 0]],
   stats: [['Current payment (P&I)', H.usd(cP)], ['New payment (P&I)', H.usd(nP)], ['New loan amount', H.usd(nL)], ['Interest left, current loan', H.usd(cInt)], ['Interest, new loan', H.usd(nInt)]],
   warn: w, copy: [`Refinance: ${H.usd(cP)} → ${H.usd(nP)}/mo, saves ${H.usd(save)}/mo.`, isFinite(be) ? `Break-even ${Math.ceil(be)} months on ${H.usd(v.costs)} costs.` : 'No break-even.']};
 },
 src: ['Break-even = closing costs ÷ monthly payment savings. Stay in the loan past that point and the refinance pays.']},

/* 6. DEAL COMPARISON */
{id: 'compare', title: 'Deal comparison', nav: 'Deal comparison', group: 'Buy',
 verse: '“The heart of the discerning acquires knowledge, for the ears of the wise seek it out.” Proverbs 18:15 (NIV)',
 intro: 'Three rentals side by side on the same loan and expense assumptions, scored against WealthBuilders’ tests.',
 groups: [
  ...['A', 'B', 'C'].map((k, i) => ({h: 'Property ' + k, cls: 'tri', f: [
    {id: 'n' + k, l: 'Name', t: 'text', v: ['Maple duplex side', 'Ranch on 5th', 'Brick 3/2 near school'][i]},
    {id: 'p' + k, l: 'Price', u: '$', v: ['150,000', '185,000', '129,000'][i]},
    {id: 'r' + k, l: 'Rent / mo', u: '$', v: ['1,650', '1,750', '1,600'][i]},
    {id: 't' + k, l: 'Property tax / yr', u: '$', v: ['1,500', '2,000', '1,300'][i]},
    {id: 'i' + k, l: 'Insurance / yr', u: '$', v: ['1,200', '1,350', '1,000'][i]},
    {id: 'h' + k, l: 'HOA / mo', u: '$', v: '0'}]})),
  {h: 'Same for all three', f: [
    {id: 'down', l: 'Down payment', u: '%', v: '25', half: 1}, {id: 'close', l: 'Closing costs', u: '%', v: '3', half: 1},
    {id: 'rate', l: 'Interest rate', u: '%', v: RATE, half: 1}, {id: 'term', l: 'Term', u: 'yr', v: '30', half: 1},
    {id: 'vac', l: 'Vacancy', u: '%', v: '6', half: 1}, {id: 'mgmt', l: 'Management', u: '%', v: '10', half: 1},
    {id: 'rep', l: 'Repairs and CapEx', u: '%', v: '10'}], note: 'Sample properties. ' + RATE_NOTE}],
 calc(v, H) {
  const D = ['A', 'B', 'C'].map(k => {
    const P = v['p' + k], R = v['r' + k], loan = P * (1 - v.down / 100), pi = pmt(loan, v.rate, v.term * 12);
    const fixed = v['t' + k] / 12 + v['i' + k] / 12 + v['h' + k], opex = R * (v.vac + v.mgmt + v.rep) / 100 + fixed;
    const cf = R - opex - pi, cash = P * (v.down + v.close) / 100, noi = (R - opex) * 12;
    const coc = cash > 0 ? cf * 12 / cash * 100 : NaN, rtp = P > 0 ? R / P * 100 : NaN, cap = P > 0 ? noi / P * 100 : NaN;
    const ldscr = pi + fixed > 0 ? R / (pi + fixed) : NaN;
    const tests = (cf >= 300) + (coc >= 10) + (rtp >= 1);
    return {n: v['n' + k] || 'Property ' + k, P, R, cash, pi, cf, coc, rtp, cap, dscr: pi > 0 ? noi / 12 / pi : NaN, ldscr, tests, ok: P > 0};
  }).filter(d => d.ok);
  if (!D.length) return {big: '–', bigl: 'Enter at least one price.'};
  const best = [...D].sort((a, b) => b.cf - a.cf)[0], bestC = [...D].sort((a, b) => (b.coc || -1e9) - (a.coc || -1e9))[0];
  const row = (l, f) => [l, ...D.map(f)];
  return {big: best.n, bigl: `has the highest cash flow: ${H.usd(best.cf)}/mo`, neg: best.cf < 0, mid: best.cf >= 0 && best.cf < 300, good: best.cf >= 300,
   chips: [[pc(bestC.coc), 'best cash-on-cash: ' + bestC.n, bestC.coc < 10], [best.tests + ' of 3', 'WealthBuilders tests passed by ' + best.n, best.tests < 3]],
   table: {title: 'Side by side', head: ['', ...D.map(d => d.n)], tot: [4, 9], rows: [
     row('Price', d => H.usd(d.P)), row('Rent / mo', d => H.usd(d.R)), row('Cash to buy', d => H.usd(d.cash)), row('Mortgage (P&I)', d => H.usd(d.pi)),
     row('Cash flow / mo', d => H.usd(d.cf) + (d.cf >= 300 ? ' ✓' : ' ✕')), row('Cash-on-cash', d => pc(d.coc) + (d.coc >= 10 ? ' ✓' : ' ✕')), row('Rent to price', d => (isFinite(d.rtp) ? d.rtp.toFixed(2) + '%' : '–') + (d.rtp >= 1 ? ' ✓' : ' ✕')),
     row('Cap rate', d => pc(d.cap)), row('Lender DSCR (rent ÷ PITIA)', d => isFinite(d.ldscr) ? d.ldscr.toFixed(2) + '×' : '–'), row('WealthBuilders tests passed', d => d.tests + ' of 3')]},
   copy: D.map(d => `${d.n}: ${H.usd(d.cf)}/mo, ${pc(d.coc)} cash-on-cash, ${d.tests}/3 tests`)};
 },
 src: ['Same math as the Rental deal analyzer. Tests: $300+ monthly cash flow, 10%+ cash-on-cash, rent at least 1% of price (WealthBuilders’ published rules). Lender DSCR = rent ÷ (mortgage + tax + insurance + HOA), the way most DSCR lenders figure it; many want 1.0 to 1.25 or more.']},

/* 7. GIVING PLANNER */
{id: 'giving', title: 'Giving planner', nav: 'Giving planner', group: 'Plan',
 verse: '“Each of you should give what you have decided in your heart to give, not reluctantly or under compulsion, for God loves a cheerful giver.” 2 Corinthians 9:7 (NIV)',
 intro: 'Set a giving goal, step toward it a little each year, and plan what your rentals give too.',
 groups: [
  {h: 'Today', f: [
    {id: 'inc', l: 'Household income / yr', u: '$', v: '90,000'},
    {id: 'cur', l: 'Giving now / mo', u: '$', v: '300'}]},
  {h: 'Your goal', f: [
    {id: 'goal', l: 'Goal, share of income', u: '%', v: '10', n: 'A tithe is a tenth. Set the number you’ve decided on.'},
    {id: 'step', l: 'Step up each year by', u: 'pt', v: '1', n: 'Percentage points of income added per year until you reach the goal.'}]},
  {h: 'From your rentals', f: [
    {id: 'rcf', l: 'Rental cash flow / mo', u: '$', v: '0', half: 1}, {id: 'rpct', l: 'Share you’ll give', u: '%', v: '10', half: 1}]},
  {h: 'Tax picture (2026 rules)', f: [
    {id: 'fs', l: 'Filing status', t: 'select', o: [['mfj', 'Married, joint'], ['s', 'Single']], v: 'mfj'},
    {id: 'item', l: 'I itemize deductions', t: 'check', v: false}]}],
 calc(v, H) {
  const curPct = v.inc > 0 ? v.cur * 12 / v.inc * 100 : 0, goalM = v.inc * v.goal / 1200, rentG = v.rcf * v.rpct / 100;
  const yrs = curPct >= v.goal ? 0 : v.step > 0 ? Math.ceil((v.goal - curPct) / v.step) : Infinity;
  const rows = []; let tot = 0;
  for (let y = 1; y <= Math.max(1, Math.min(isFinite(yrs) ? yrs : 10, 30)); y++) { const p = Math.min(v.goal, curPct + v.step * y); const m = v.inc * p / 1200 + rentG; tot += m * 12; rows.push([y, p.toFixed(1) + '%', H.usd(m), H.usd(m * 12)]); }
  const yearly = (goalM + rentG) * 12, cap = v.fs === 'mfj' ? 2000 : 1000;
  const ded = v.item ? Math.max(0, yearly - v.inc * 0.005) : Math.min(yearly, cap);
  return {big: H.usd(goalM + rentG), bigl: `a month at your ${v.goal}% goal${rentG ? ' plus ' + H.usd(rentG) + ' from rentals' : ''}`,
   chips: [[curPct.toFixed(1) + '%', 'of income given today'], [yrs === 0 ? 'There' : isFinite(yrs) ? yrs + (yrs === 1 ? ' year' : ' years') : '–', yrs === 0 ? 'you’ve reached your goal' : 'to reach it at your step-up pace']],
   stats: [['Gap to goal', H.usd(Math.max(0, goalM - v.cur)) + '/mo'], ['Yearly giving at goal', H.usd(yearly)], ['Deductible, roughly', H.usd(ded) + '/yr']],
   table: yrs === 0 ? null : {title: 'Step-up plan', head: ['Year', 'Share of income', 'Monthly', 'Yearly'], rows},
   copy: [`Giving goal ${v.goal}% = ${H.usd(goalM)}/mo${rentG ? ' + ' + H.usd(rentG) + ' from rentals' : ''}.`, `Today ${curPct.toFixed(1)}%.` + (isFinite(yrs) && yrs ? ` ${yrs} years at +${v.step} pt/yr.` : '')]};
 },
 src: ['Starting in 2026, people who take the standard deduction can deduct up to $1,000 (single) or $2,000 (married, joint) of cash gifts to qualifying charities; gifts to donor-advised funds don’t count. Itemizers can deduct only giving above 0.5% of adjusted gross income, and the 37% bracket’s benefit is capped at 35% (One Big Beautiful Bill Act; <a href="https://fidelitycharitable.org/articles/obbb-tax-reform.html">summary</a>). The deductible figure uses income as a stand-in for AGI. Not tax advice.'], srcHtml: true},

/* 8. HOUSE HACK */
{id: 'hack', title: 'House hack', nav: 'House hack', group: 'Buy',
 verse: '“By wisdom a house is built, and through understanding it is established.” Proverbs 24:3 (NIV)',
 intro: 'Buy a 2-4 unit, live in one, rent the rest. See what you pay to live there, and what it earns once you move out.',
 groups: [
  {h: 'The property', f: [
    {id: 'price', l: 'Purchase price', u: '$', v: '300,000'},
    {id: 'units', l: 'Units', t: 'select', o: [['2', '2 (duplex)'], ['3', '3'], ['4', '4']], v: '2', half: 1},
    {id: 'rent', l: 'Rent per unit / mo', u: '$', v: '1,400', half: 1},
    {id: 'tax', l: 'Property tax / yr', u: '$', v: '3,000', half: 1}, {id: 'ins', l: 'Insurance / yr', u: '$', v: '1,800', half: 1}], note: 'Sample property.'},
  {h: 'The loan', f: [
    {id: 'loan', l: 'Loan type', t: 'select', o: [['fha', 'FHA'], ['conv', 'Conventional']], v: 'fha'},
    {id: 'down', l: 'Down payment', u: '%', v: '3.5', half: 1}, {id: 'rate', l: 'Interest rate', u: '%', v: RATE, half: 1},
    {id: 'close', l: 'Closing costs', u: '%', v: '3', half: 1}, {id: 'pmi', l: 'PMI (conventional) / yr', u: '%', v: '0', half: 1}],
   note: 'FHA: 3.5% down is the minimum with a 580+ credit score; mortgage insurance is set by HUD (see sources). Conventional: enter your PMI quote. ' + RATE_NOTE},
  {h: 'Running it', f: [
    {id: 'vac', l: 'Vacancy', u: '%', v: '6', half: 1}, {id: 'rep', l: 'Repairs and CapEx', u: '%', v: '10', half: 1},
    {id: 'mgmt', l: 'Management after you move out', u: '%', v: '10', half: 1}, {id: 'now', l: 'Your housing cost now / mo', u: '$', v: '1,800', half: 1}]}],
 calc(v, H) {
  const u = +v.units, base = v.price * (1 - v.down / 100), fha = v.loan === 'fha';
  const ltv = v.price > 0 ? base / v.price * 100 : 0;
  const ufmip = fha ? base * 0.0175 : 0, loan = base + ufmip;
  const mipRate = fha ? (base <= 726200 ? (ltv > 95 ? 0.55 : 0.50) : (ltv > 95 ? 0.75 : 0.70)) : v.pmi;
  const mi = base * mipRate / 1200, pi = pmt(loan, v.rate, 360), piti = pi + v.tax / 12 + v.ins / 12 + mi;
  const others = v.rent * (u - 1) * (1 - (v.vac + v.rep) / 100), yourCost = piti - others;
  const allNet = v.rent * u * (1 - (v.vac + v.rep + v.mgmt) / 100), outCF = allNet - piti;
  const cash = v.price * (v.down + v.close) / 100;
  const w = []; if (fha && u >= 3 && v.rent * u * 0.75 < piti) w.push(`FHA’s self-sufficiency test for 3-4 units: 75% of all units’ rent (${H.usd(v.rent * u * 0.75)}) has to cover the full payment (${H.usd(piti)}). This one falls short.`);
  if (fha && v.down < 3.5) w.push('FHA’s minimum down payment is 3.5%.');
  return {big: H.usd(yourCost), neg: yourCost > v.now, bigl: `your monthly cost to live there after the other ${u - 1 === 1 ? 'unit’s' : 'units’'} rent`,
   chips: [[H.usd(v.now - yourCost), 'less than you pay now', v.now - yourCost < 0], [H.usd(outCF), 'monthly cash flow once you move out', outCF < 0 ? true : outCF < 300 ? 'mid' : false]],
   stats: [['Cash to close', H.usd(cash)], ['Loan' + (fha ? ' (with upfront MIP)' : ''), H.usd(loan)], ['Principal and interest', H.usd(pi) + '/mo'], [fha ? 'FHA mortgage insurance (' + mipRate + '%/yr)' : 'PMI', H.usd(mi) + '/mo'], ['Full payment with tax and insurance', H.usd(piti) + '/mo'], ['Net rent from other units', H.usd(others) + '/mo']],
   warn: w, copy: [`House hack ${u} units at ${H.usd(v.price)}: you live for ${H.usd(yourCost)}/mo (now ${H.usd(v.now)}).`, `After move-out: ${H.usd(outCF)}/mo cash flow.`]};
 },
 src: ['FHA mortgage insurance: upfront 1.75% of the base loan (added to the loan) and, on 30-year loans up to $726,200, 0.55% a year when you put down less than 5% (0.50% with 5-10% down), paid for the life of the loan. HUD Mortgagee Letter 2023-05, effective March 20, 2023, still current in HUD Handbook 4000.1 as of late 2026. Monthly MIP here is a first-year figure.',
       'FHA requires you to live in one unit, and its loan limits vary by county and unit count. 3-4 unit FHA loans must pass a self-sufficiency test (75% of total rent covers the payment). Confirm all of this with an FHA lender.']},

/* 9. RENT VS BUY */
{id: 'rentbuy', title: 'Rent vs. buy', nav: 'Rent vs. buy', group: 'Buy',
 verse: '“The simple believe anything, but the prudent give thought to their steps.” Proverbs 14:15 (NIV)',
 intro: 'Same money, two paths. The renter invests the down payment and any monthly difference; the buyer builds equity. Who is ahead, and when?',
 groups: [
  {h: 'Buying', f: [
    {id: 'price', l: 'Home price', u: '$', v: '350,000'},
    {id: 'down', l: 'Down payment', u: '%', v: '10', half: 1}, {id: 'close', l: 'Closing costs', u: '%', v: '3', half: 1},
    {id: 'rate', l: 'Interest rate', u: '%', v: RATE, half: 1}, {id: 'term', l: 'Term', u: 'yr', v: '30', half: 1},
    {id: 'taxp', l: 'Property tax rate', u: '%', v: '1', half: 1}, {id: 'ins', l: 'Insurance / yr', u: '$', v: '1,800', half: 1},
    {id: 'hoa', l: 'HOA / mo', u: '$', v: '0', half: 1}, {id: 'maint', l: 'Upkeep / yr, of value', u: '%', v: '1', half: 1},
    {id: 'pmi', l: 'PMI / yr, under 20% down', u: '%', v: '0', half: 1}, {id: 'sell', l: 'Selling costs', u: '%', v: '8', half: 1}], note: 'Sample home. ' + RATE_NOTE + ' Enter your PMI quote if putting down less than 20%.'},
  {h: 'Renting', f: [
    {id: 'rent', l: 'Rent / mo', u: '$', v: '2,000', half: 1}, {id: 'rins', l: 'Renter’s insurance / mo', u: '$', v: '15', half: 1}]},
  {h: 'Assumptions', f: [
    {id: 'apprec', l: 'Home value growth / yr', u: '%', v: '3', half: 1}, {id: 'rentg', l: 'Rent growth / yr', u: '%', v: '3', half: 1},
    {id: 'ret', l: 'Return on invested savings', u: '%', v: '5', half: 1}, {id: 'yrs', l: 'Years', t: 'select', o: [['5', '5'], ['7', '7'], ['10', '10'], ['15', '15'], ['20', '20'], ['30', '30']], v: '10', half: 1}],
   note: 'Your assumptions, not forecasts. Small changes in growth and return swing the answer, so try a few.'}],
 calc(v, H) {
  ['apprec', 'rentg', 'ret'].forEach(k => { v[k] = Math.max(-99, v[k]); });
  const N = +v.yrs * 12, loan = v.price * (1 - v.down / 100), P = pmt(loan, v.rate, v.term * 12), i = v.rate / 1200, mr = v.ret / 1200;
  let fin = [0, 0], bal = loan, val = v.price, bInv = 0, rInv = v.price * (v.down + v.close) / 100, cross = null; const rows = [];
  for (let m = 1; m <= N; m++) {
    const g = Math.floor((m - 1) / 12), rent = v.rent * (1 + v.rentg / 100) ** g + v.rins;
    const it = bal * i, pay = bal > 0.005 ? Math.min(P, bal + it) : 0; bal = Math.max(0, bal + it - pay);
    const pmi = bal > v.price * 0.8 ? loan * v.pmi / 1200 : 0;
    const own = pay + val * (v.taxp + v.maint) / 1200 + (v.ins / 12 + v.hoa) * (1 + v.rentg / 100) ** g + pmi;
    bInv *= 1 + mr; rInv *= 1 + mr;
    if (own > rent) rInv += own - rent; else bInv += rent - own;
    val *= (1 + v.apprec / 100) ** (1 / 12);
    const bNW = val * (1 - v.sell / 100) - bal + bInv;
    if (cross === null && bNW > rInv) cross = m;
    if (m % 12 === 0) { rows.push([m / 12, H.usd(bNW), H.usd(rInv), H.usd(bNW - rInv)]); fin = [bNW, rInv]; }
  }
  const last = rows[rows.length - 1], d = fin[0] - fin[1];
  return {big: H.usd(Math.abs(d)), neg: d < 0, bigl: `${d >= 0 ? 'Buying' : 'Renting'} comes out ahead after ${v.yrs} years, after selling costs`,
   chips: [[cross ? span(cross) : 'Not within ' + v.yrs + ' yrs', 'until buying pulls ahead', !cross], [H.usd(P), 'mortgage payment (P&I)']],
   stats: [['Cash to buy', H.usd(v.price * (v.down + v.close) / 100)], ['Buyer’s net worth, year ' + v.yrs, last[1]], ['Renter’s net worth, year ' + v.yrs, last[2]]],
   table: {title: 'Net worth by year', head: ['Year', 'Buyer', 'Renter', 'Buyer minus renter'], rows},
   copy: [`Rent vs buy, ${H.usd(v.price)} home vs ${H.usd(v.rent)}/mo rent: ${d >= 0 ? 'buying' : 'renting'} ahead by ${H.usd(Math.abs(d))} after ${v.yrs} years.`]};
 },
 src: ['Each month the cheaper path invests the difference at your return. Buyer’s net worth = home value − selling costs − loan balance + their investments. Renter’s = the invested down payment and closing costs plus monthly differences. Income taxes, including the mortgage interest deduction (which most people taking the standard deduction don’t use), are left out.']},
/* 10. DSCR LOAN */
{id: 'dscr', title: 'DSCR loan calculator', nav: 'DSCR loan calculator', group: 'Loans and taxes',
 verse: '“Suppose one of you wants to build a tower. Won’t you first sit down and estimate the cost to see if you have enough money to complete it?” Luke 14:28 (NIV)',
 intro: 'Will a rental qualify for a DSCR loan, which lenders approve on the property’s rent instead of your paycheck? See the ratio a lender figures, the biggest loan the rent supports, and what the deal really cash flows.',
 groups: [
  {h: 'The property', f: [
    {id: 'purpose', l: 'Loan purpose', t: 'select', o: [['buy', 'Purchase'], ['rt', 'Rate and term refinance'], ['co', 'Cash-out refinance']], v: 'buy'},
    {id: 'units', l: 'Units', t: 'select', o: [['1', '1'], ['2', '2'], ['3', '3'], ['4', '4']], v: '1', half: 1},
    {id: 'price', l: 'Price or value', u: '$', v: '220,000', half: 1},
    {id: 'rent', l: 'Total rent, all units / mo', u: '$', v: '2,200', n: 'Lenders use the appraiser’s market rent or the lease, depending on the program.'},
    {id: 'tax', l: 'Property tax / yr', u: '$', v: '2,200', half: 1}, {id: 'ins', l: 'Insurance / yr', u: '$', v: '1,650', half: 1},
    {id: 'hoa', l: 'HOA / mo', u: '$', v: '0', half: 1}, {id: 'bal', l: 'Current loan balance', u: '$', v: '0', half: 1, n: 'Refinance only.'}], note: 'Sample property.'},
  {h: 'The loan', f: [
    {id: 'ltv', l: 'Loan to value', u: '%', v: '80', half: 1}, {id: 'rate', l: 'Interest rate', u: '%', v: RATE, half: 1},
    {id: 'term', l: 'Loan type', t: 'select', o: [['30', '30-year fixed'], ['40', '40-year fixed'], ['io', '10-yr interest-only, 40-yr']], v: '30'},
    {id: 'orig', l: 'Origination points', u: '%', v: '1', half: 1}, {id: 'close', l: 'Other closing costs', u: '$', v: '5,000', half: 1},
    {id: 'target', l: 'Target DSCR', t: 'select', o: [['1', '1.00'], ['1.1', '1.10'], ['1.2', '1.20'], ['1.25', '1.25']], v: '1.2', n: '1.00 is the usual line for full leverage. A higher target leaves a cushion for rate quotes and vacancies.'}],
   note: RATE_NOTE + ' DSCR loans usually price above the conventional average, so plug in a real quote.'},
  {h: 'Your cash flow (lenders skip these)', f: [
    {id: 'vac', l: 'Vacancy', u: '%', v: '6', half: 1}, {id: 'mgmt', l: 'Management', u: '%', v: '10', half: 1},
    {id: 'rep', l: 'Repairs', u: '%', v: '5', half: 1}, {id: 'capx', l: 'CapEx reserve', u: '%', v: '5', half: 1},
    {id: 'util', l: 'Utilities you pay / mo', u: '$', v: '0'}], note: 'Same defaults as the Rental Deal Analyzer, as a share of rent.'}],
 calc(v, H) {
  if (!(v.price > 0) || !(v.rent > 0)) return {big: '–', bigl: 'Enter a price and the monthly rent.'};
  const io = v.term === 'io', n = (v.term === '40' ? 40 : 30) * 12, ltv = Math.min(100, Math.max(0, v.ltv)), T = +v.target || 1;
  const fixed = v.tax / 12 + v.ins / 12 + v.hoa, varM = v.rent * (v.vac + v.mgmt + v.rep + v.capx) / 100;
  const pay = L => io ? L * v.rate / 1200 : pmt(L, v.rate, n);
  const deal = pct => { const L = v.price * pct / 100, p = pay(L), pitia = p + fixed, buy = v.purpose === 'buy';
    const cash = (buy ? v.price - L : 0) + L * v.orig / 100 + v.close - (buy ? 0 : L - v.bal);
    return {L, p, pitia, d: pitia > 0 ? v.rent / pitia : NaN, cf: v.rent - varM - fixed - v.util - p, cash}; };
  const x = deal(ltv), d = x.d, noi = (v.rent - varM - fixed - v.util) * 12;
  // max loan the rent supports at the target: rent / T covers PITIA
  const room = v.rent / T - fixed, k = io ? v.rate / 1200 : pmt(1, v.rate, n);
  const maxL = room > 0 && k > 0 ? room / k : 0;
  // max price at this LTV, with tax and insurance moving with price
  const per = (v.tax + v.ins) / 12 / v.price, maxP = ltv > 0 && k > 0 ? Math.max(0, (v.rent / T - v.hoa) / (k * ltv / 100 + per)) : NaN;
  const needR = T * x.pitia;
  // sample lender matrix (Windsor DSCR Plus, Feb 24 2026; 740 credit, loan up to $1M)
  const tier = d >= 1 ? 'ge1' : d >= 0.75 ? 'ge75' : 'nr';
  const M = {ge1: {buy: 80, rt: 80, co: 75, io: 75}, ge75: {buy: 75, rt: 75, co: 70, io: 70}, nr: {buy: 75, rt: 75, co: 65, io: 0}};
  const capL = io ? Math.min(M[tier][v.purpose], M[tier].io) : M[tier][v.purpose];
  const tierTxt = tier === 'ge1' ? '1.00 or higher' : tier === 'ge75' ? '0.75 to 0.99' : 'under 0.75 (no-ratio programs)';
  const w = [];
  if (!capL) w.push('Interest-only isn’t offered on no-ratio loans in the sample matrix. Switch to a fixed loan or raise the rent coverage.');
  else if (ltv > capL) w.push(`At a DSCR of ${tierTxt}, the sample lender caps this loan at ${capL}% of value. You’re asking for ${ltv}%.`);
  if (x.L > 0 && x.L < 125000) w.push(`The loan is ${H.usd(x.L)}. Many DSCR programs have a minimum loan amount (the sample matrix starts at $125,000), so ask before you count on it.`);
  if (d >= 1 && x.cf < 300) w.push(`The lender sees ${d.toFixed(2)}× coverage, but after vacancy, management, repairs and CapEx this deal cash flows ${H.usd(x.cf)} a month, ${x.cf < 0 ? 'which is a loss' : 'short of WealthBuilders’ $300 goal'}. Lenders qualify the loan, not the investment.`);
  if (v.purpose !== 'buy' && x.L < v.bal) w.push(`The new loan (${H.usd(x.L)}) doesn’t pay off your current balance (${H.usd(v.bal)}). The gap comes out of your pocket at closing.`);
  if (v.purpose === 'rt' && x.L - v.bal - x.L * v.orig / 100 - v.close > 2000) w.push('A rate and term refinance usually lets you take out only a small amount of cash. To pull equity out, pick cash-out refinance.');
  const rows = [60, 65, 70, 75, 80].concat([60, 65, 70, 75, 80].includes(ltv) || !(ltv > 0) ? [] : [ltv]).sort((a, b) => a - b).map(pc => { const y = deal(pc); return [pc + '%', H.usd(y.L), H.usd(y.p), H.usd(y.pitia), isFinite(y.d) ? y.d.toFixed(2) + '×' : '–', H.usd(y.cf), (y.cash < 0 ? H.usd(-y.cash) + ' back' : H.usd(y.cash))]; });
  const cur = rows.findIndex(r => r[0] === ltv + '%');
  const cashL = x.cash < 0 ? 'Cash back at closing' : 'Cash to close';
  return {big: isFinite(d) ? d.toFixed(2) + '×' : '–', neg: d < 0.75, mid: d >= 0.75 && d < 1, good: d >= 1,
   bigl: `lender DSCR: ${H.usd(v.rent)} rent ÷ ${H.usd(x.pitia)} ${io ? 'interest, tax, insurance and HOA' : 'payment with tax, insurance and HOA (PITIA)'}`,
   chips: [[d >= T ? 'Meets ' + T.toFixed(2) : 'Below ' + T.toFixed(2), d >= T ? 'your target' : `needs ${H.usd(needR)} rent to reach it`, d >= T ? false : d >= 1 ? 'mid' : true],
     [H.usd(x.cf), 'cash flow / mo after vacancy, repairs and CapEx', x.cf < 0 ? true : x.cf < 300 ? 'mid' : false],
     [H.usd(maxL), `largest loan the rent supports at ${T.toFixed(2)}`, maxL < x.L ? 'mid' : false]],
   stats: [['Loan amount', H.usd(x.L)], [io ? 'Interest-only payment' : 'Principal and interest', H.usd(x.p) + '/mo'], ['Tax, insurance and HOA', H.usd(fixed) + '/mo'], ['Full payment (PITIA)', H.usd(x.pitia) + '/mo'],
     ['Origination fee', H.usd(x.L * v.orig / 100)], [cashL, H.usd(Math.abs(x.cash))],
     ...(v.purpose === 'buy' ? [['Highest price at ' + ltv + '% LTV for ' + T.toFixed(2), isFinite(maxP) ? H.usd(maxP) : '–']] : []),
     ['Rent needed for ' + T.toFixed(2), H.usd(needR) + '/mo'], ['Sample lender max LTV at this DSCR', capL ? capL + '%' : 'Not offered'],
     ['Debt coverage on NOI', x.p > 0 ? (noi / (x.p * 12)).toFixed(2) + '×' : '–'], ['Cap rate', pc(noi / v.price * 100)],
     ...(v.purpose === 'buy' ? [['Cash-on-cash return', x.cash > 0 ? pc(x.cf * 12 / x.cash * 100) : '–']] : []), ['Price per unit', H.usd(v.price / (+v.units || 1))]],
   warn: w,
   table: {title: 'Loan size vs. coverage', head: ['Loan to value', 'Loan', io ? 'Interest' : 'P&I', 'PITIA', 'DSCR', 'Cash flow / mo', 'Cash to close'], rows, tot: cur >= 0 ? [cur] : []},
   copy: [`DSCR loan, ${H.usd(v.price)} at ${ltv}% LTV, ${v.rate}%: lender DSCR ${isFinite(d) ? d.toFixed(2) : '–'} (${H.usd(v.rent)} rent ÷ ${H.usd(x.pitia)} PITIA).`, `Largest loan at ${T.toFixed(2)}: ${H.usd(maxL)}. Cash flow after reserves ${H.usd(x.cf)}/mo.`]};
 },
 src: ['Lender DSCR = gross monthly rent ÷ PITIA (principal, interest, property tax, insurance and HOA). On an interest-only loan it’s rent ÷ the interest-only payment plus tax, insurance and HOA. That’s how <a href="https://www.windsormortgage.com/assets/general-uploads/Windsor-DSCR-Plus-Matrix-02242026.pdf" target="_blank" rel="noopener">Windsor Mortgage’s DSCR Plus matrix</a> (effective Feb 24, 2026) defines it, and it matches the Lender DSCR line in the Rental Deal Analyzer.',
       'Sample tiers from that matrix, 740 credit and a loan up to $1 million: DSCR 1.00 or higher, up to 80% of value on a purchase or rate and term refinance and 75% cash-out; 0.75 to 0.99, 75% and 70%; no-ratio, 75% and 65%. Interest-only needs 700 credit and caps at 75% (70% under 1.00). Loans run $125,000 to $2 million with 3 to 6 months of reserves. Every lender’s matrix is different, and lower credit scores get less.',
       'Largest loan = the loan whose payment leaves PITIA at rent ÷ target. Highest price keeps your LTV and assumes tax and insurance rise with price. Rent needed = target × PITIA.',
       'Cash flow subtracts vacancy, management, repairs, CapEx and utilities, which DSCR lenders leave out. WealthBuilders’ test is $300 a month or more per door.',
       'An independent tool. It isn’t a loan offer, and WealthBuilders didn’t make or review it.']}
];
})();
