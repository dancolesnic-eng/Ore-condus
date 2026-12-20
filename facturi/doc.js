/* Desenul facturii (A4, mm) pentru PDF (jsPDF) și previzualizare (canvas).
   Partea de plată respectă Swiss Implementation Guidelines QR-bill v2.3/v2.4 (SIX). */
(function (G) {
'use strict';

const T = {
  de: { title: 'Rechnung', date: 'Rechnungsdatum', sdate: 'Leistungsdatum', due: 'Zahlbar bis', uid: 'UID', vatno: 'MWST-Nr.',
    desc: 'Leistung', qty: 'Menge', unit: 'Einheit', price: 'Ansatz', amt: 'Betrag CHF', sub: 'Zwischentotal',
    vat: r => 'MWST ' + r + ' %', vatIn: r => 'Darin enthalten MWST ' + r + ' %', total: 'Total CHF',
    terms: d => 'Zahlbar innert ' + d + ' Tagen. Bitte verwenden Sie für die Zahlung den QR-Zahlteil.',
    paid: 'Bezahlt am', thanks: 'Vielen Dank für Ihr Vertrauen.', cont: 'Fortsetzung', page: 'Seite', msg: 'Rechnung', tel: 'Tel.',
    qr: { rcpt: 'Empfangsschein', pay: 'Zahlteil', acc: 'Konto / Zahlbar an', ref: 'Referenz', add: 'Zusätzliche Informationen',
      by: 'Zahlbar durch', byBlank: 'Zahlbar durch (Name/Adresse)', cur: 'Währung', amt: 'Betrag', acpt: 'Annahmestelle',
      sep: 'Vor der Einzahlung abzutrennen' } },
  en: { title: 'Invoice', date: 'Invoice date', sdate: 'Service date', due: 'Due date', uid: 'UID', vatno: 'VAT no.',
    desc: 'Service', qty: 'Qty', unit: 'Unit', price: 'Rate', amt: 'Amount CHF', sub: 'Subtotal',
    vat: r => 'VAT ' + r + ' %', vatIn: r => 'Including VAT ' + r + ' %', total: 'Total CHF',
    terms: d => 'Payable within ' + d + ' days. Please use the QR payment part for your payment.',
    paid: 'Paid on', thanks: 'Thank you for your trust.', cont: 'Continued', page: 'Page', msg: 'Invoice', tel: 'Phone',
    qr: { rcpt: 'Receipt', pay: 'Payment part', acc: 'Account / Payable to', ref: 'Reference', add: 'Additional information',
      by: 'Payable by', byBlank: 'Payable by (name/address)', cur: 'Currency', amt: 'Amount', acpt: 'Acceptance point',
      sep: 'Separate before paying in' } },
  fr: { title: 'Facture', date: 'Date de facture', sdate: 'Date de prestation', due: 'Échéance', uid: 'IDE', vatno: 'N° TVA',
    desc: 'Prestation', qty: 'Qté', unit: 'Unité', price: 'Tarif', amt: 'Montant CHF', sub: 'Sous-total',
    vat: r => 'TVA ' + r + ' %', vatIn: r => 'Dont TVA ' + r + ' %', total: 'Total CHF',
    terms: d => 'Payable dans les ' + d + ' jours. Merci d\u2019utiliser la section paiement QR.',
    paid: 'Payée le', thanks: 'Merci de votre confiance.', cont: 'Suite', page: 'Page', msg: 'Facture', tel: 'Tél.',
    qr: { rcpt: 'Récépissé', pay: 'Section paiement', acc: 'Compte / Payable à', ref: 'Référence', add: 'Informations supplémentaires',
      by: 'Payable par', byBlank: 'Payable par (nom/adresse)', cur: 'Monnaie', amt: 'Montant', acpt: 'Point de dépôt',
      sep: 'A détacher avant le versement' } }
};

/* ---------- utilitare ---------- */
const r2 = n => Math.round((+n || 0) * 100) / 100;
function money(n, sep) { // 1'234.50 (factură) sau 1 234.50 (partea de plată)
  const s = r2(n).toFixed(2), [a, b] = s.split('.');
  return a.replace(/\B(?=(\d{3})+(?!\d))/g, sep == null ? '\u2019' : sep) + '.' + b;
}
function dmy(iso) { if (!iso) return ''; const [y, m, d] = iso.split('-'); return d + '.' + m + '.' + y; }
function addDays(iso, n) { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + (+n || 0)); return d.toISOString().slice(0, 10); }

// Text sigur pentru fonturile standard PDF (WinAnsi): diacriticele românești se simplifică.
const WIN = '€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ';
function pdfSafe(s) {
  return String(s == null ? '' : s).replace(/[\u0100-\uFFFF]/g, ch => {
    if (WIN.includes(ch)) return ch;
    const b = ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    return /^[\x00-\xFF]+$/.test(b) ? b : '?';
  }).replace(/[\x00-\x1F]/g, ' ');
}
// Setul de caractere pentru QR (Swiss Payments Standards, latin extins).
function qrSafe(s, max) {
  let t = String(s == null ? '' : s).normalize('NFC')
    .replace(/[șş]/g, 's').replace(/[ȘŞ]/g, 'S').replace(/[țţ]/g, 't').replace(/[ȚŢ]/g, 'T')
    .replace(/[^\x20-\x7E\u00A0-\u017F\u0218-\u021B€]/g, ' ').replace(/\s+/g, ' ').trim();
  return max ? t.slice(0, max) : t;
}

function ibanClean(s) { return String(s || '').replace(/\s+/g, '').toUpperCase(); }
function ibanValid(s) {
  const v = ibanClean(s);
  if (!/^(CH|LI)\d{2}[0-9A-Z]{17}$/.test(v)) return false;
  const r = v.slice(4) + v.slice(0, 4);
  let m = 0;
  for (const ch of r) { const c = /[A-Z]/.test(ch) ? String(ch.charCodeAt(0) - 55) : ch; for (const d of c) m = (m * 10 + +d) % 97; }
  return m === 1;
}
function isQrIban(s) { const v = ibanClean(s); const iid = +v.slice(4, 9); return iid >= 30000 && iid <= 31999; }
function mod10(digits) { // Modulo 10 recursiv (referință QR)
  const t = [0, 9, 4, 6, 8, 2, 7, 1, 3, 5]; let c = 0;
  for (const d of digits) c = t[(c + +d) % 10];
  return String((10 - c) % 10);
}
function qrRef(no) { const base = (String(no).replace(/\D/g, '') || '0').slice(-26).padStart(26, '0'); return base + mod10(base); }
function fmtRef(r) { return r.length === 27 ? r.slice(0, 2) + ' ' + r.slice(2).replace(/(\d{5})(?=\d)/g, '$1 ') : r; }
function fmtIban(s) { return ibanClean(s).replace(/(.{4})(?=.)/g, '$1 '); }

/* ---------- totaluri ---------- */
function totals(inv) {
  const lines = (inv.items || []).map(i => r2((+i.q || 0) * (+i.p || 0)));
  const sum = r2(lines.reduce((a, b) => a + b, 0));
  const rate = +inv.vatRate || 0, mode = inv.vatMode || 'none';
  let vat = 0, total = sum;
  if (mode === 'excl') { vat = r2(sum * rate / 100); total = r2(sum + vat); }
  else if (mode === 'incl') { vat = r2(sum - sum / (1 + rate / 100)); }
  return { lines, sum, vat, total, mode, rate };
}

/* ---------- conținutul codului QR ---------- */
function hasDebtor(c) { return c && (c.company || c.name) && c.zip && c.city; }
function qrPayload(inv, S) {
  const t = totals(inv), c = inv.client || {}, L = T[inv.lang] || T.de;
  const qrr = isQrIban(S.iban);
  const ln = [
    'SPC', '0200', '1', ibanClean(S.iban),
    'S', qrSafe(S.name, 70), qrSafe(S.street, 70), qrSafe(S.nr, 16), qrSafe(S.zip, 16), qrSafe(S.city, 35), (S.country || 'CH').toUpperCase(),
    '', '', '', '', '', '', '',
    t.total > 0 ? t.total.toFixed(2) : '', 'CHF'
  ];
  if (hasDebtor(c)) ln.push('S', qrSafe(c.company || c.name, 70), qrSafe(c.street, 70), qrSafe(c.nr, 16), qrSafe(c.zip, 16), qrSafe(c.city, 35), (c.country || 'CH').toUpperCase());
  else ln.push('', '', '', '', '', '', '');
  ln.push(qrr ? 'QRR' : 'NON', qrr ? qrRef(inv.no) : '', qrSafe(L.msg + ' ' + inv.no, 140), 'EPD');
  return ln.join('\n');
}
function qrMatrix(text) {
  const q = G.qrcode(0, 'M');
  q.addData(text, 'Byte'); q.make();
  const n = q.getModuleCount(), m = [];
  for (let r = 0; r < n; r++) { m.push([]); for (let c = 0; c < n; c++) m[r].push(q.isDark(r, c)); }
  return m;
}

/* ---------- „pictorii": același desen pentru PDF și canvas ---------- */
const PT = 0.352778; // 1 pt în mm
let measureDoc = null;
function measurer() { if (!measureDoc) measureDoc = new G.jspdf.jsPDF({ unit: 'mm', format: 'a4' }); return measureDoc; }
const FACE = { h: 'helvetica', t: 'times' };

function pdfPainter() {
  const doc = new G.jspdf.jsPDF({ unit: 'mm', format: 'a4', compress: true });
  let first = true;
  return {
    doc,
    page() { if (!first) doc.addPage('a4', 'p'); first = false; },
    font(f, st, pt) { doc.setFont(FACE[f], st || 'normal'); doc.setFontSize(pt); },
    color(c) { doc.setTextColor(c); },
    text(s, x, y, o) { o = o || {}; doc.text(pdfSafe(s), x, y, { align: o.align || 'left', charSpace: o.cs || 0 }); },
    line(x1, y1, x2, y2, w, c, dash) { doc.setLineWidth(w); doc.setDrawColor(c || '#000000'); doc.setLineDashPattern(dash || [], 0); doc.line(x1, y1, x2, y2); doc.setLineDashPattern([], 0); },
    rect(x, y, w, h, c) { doc.setFillColor(c); doc.rect(x, y, w, h, 'F'); },
    tri(a, b, c, col) { doc.setFillColor(col); doc.triangle(a[0], a[1], b[0], b[1], c[0], c[1], 'F'); },
    path(ops, sw, col) {
      doc.path(ops.map(o => ({ op: o[0], c: o.slice(1) })));
      if (sw) { doc.setLineWidth(sw); doc.setDrawColor(col); doc.setLineDashPattern([], 0); doc.setLineJoin('round'); doc.setLineCap('round'); doc.stroke(); doc.setLineJoin('miter'); doc.setLineCap('butt'); }
      else { doc.setFillColor(col); doc.fill(); }
    },
    fill(pts, col) { doc.setFillColor(col); const d = []; for (let i = 1; i < pts.length; i++) d.push([pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]]); doc.lines(d, pts[0][0], pts[0][1], [1, 1], 'F', true); },
    poly(pts, w, c) { // un singur traseu continuu, îmbinări și capete rotunjite
      doc.setLineWidth(w); doc.setDrawColor(c); doc.setLineDashPattern([], 0); doc.setLineJoin('round'); doc.setLineCap('round');
      const d = []; for (let i = 1; i < pts.length; i++) d.push([pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]]);
      doc.lines(d, pts[0][0], pts[0][1], [1, 1], 'S', false); doc.setLineJoin('miter'); doc.setLineCap('butt'); },
  };
}
function canvasPainter(holder, px) { // px = pixeli pe mm
  const pages = [];
  let ctx = null, fnt = '', fs = 0, col = '#000';
  const css = { h: 'Helvetica, Arial, "Liberation Sans", sans-serif', t: '"Times New Roman", Times, "Liberation Serif", serif' };
  return {
    pages,
    page() {
      const cv = document.createElement('canvas');
      cv.width = Math.round(210 * px); cv.height = Math.round(297 * px);
      cv.className = 'sheet'; holder.appendChild(cv); pages.push(cv);
      ctx = cv.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
    },
    font(f, st, pt) { fs = pt * PT * px; fnt = (st === 'bold' ? 'bold ' : '') + fs + 'px ' + css[f]; },
    color(c) { col = c; },
    text(s, x, y, o) {
      o = o || {}; s = String(s == null ? '' : s);
      ctx.font = fnt; ctx.fillStyle = col; ctx.textBaseline = 'alphabetic';
      if (o.cs) { // spațiere între litere
        let w = 0; for (const ch of s) w += ctx.measureText(ch).width + o.cs * px; w -= o.cs * px;
        let cx = x * px - (o.align === 'right' ? w : o.align === 'center' ? w / 2 : 0);
        ctx.textAlign = 'left';
        for (const ch of s) { ctx.fillText(ch, cx, y * px); cx += ctx.measureText(ch).width + o.cs * px; }
        return;
      }
      ctx.textAlign = o.align || 'left'; ctx.fillText(s, x * px, y * px);
    },
    line(x1, y1, x2, y2, w, c, dash) {
      ctx.beginPath(); ctx.lineWidth = Math.max(w * px, 0.6); ctx.strokeStyle = c || '#000';
      ctx.setLineDash(dash ? dash.map(d => d * px) : []); ctx.moveTo(x1 * px, y1 * px); ctx.lineTo(x2 * px, y2 * px); ctx.stroke(); ctx.setLineDash([]);
    },
    rect(x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(x * px, y * px, w * px, h * px); },
    path(ops, sw, col) {
      ctx.beginPath();
      ops.forEach(o => { const v = o.slice(1).map(n => n * px); if (o[0] === 'm') ctx.moveTo(v[0], v[1]); else if (o[0] === 'l') ctx.lineTo(v[0], v[1]); else if (o[0] === 'c') ctx.bezierCurveTo(v[0], v[1], v[2], v[3], v[4], v[5]); else ctx.closePath(); });
      if (sw) { ctx.lineWidth = Math.max(sw * px, 0.6); ctx.strokeStyle = col; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.setLineDash([]); ctx.stroke(); ctx.lineCap = 'butt'; }
      else { ctx.fillStyle = col; ctx.fill(); }
    },
    fill(pts, col) { ctx.fillStyle = col; ctx.beginPath(); pts.forEach((q, i) => i ? ctx.lineTo(q[0] * px, q[1] * px) : ctx.moveTo(q[0] * px, q[1] * px)); ctx.closePath(); ctx.fill(); },
    tri(a, b, c, col) { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(a[0] * px, a[1] * px); ctx.lineTo(b[0] * px, b[1] * px); ctx.lineTo(c[0] * px, c[1] * px); ctx.closePath(); ctx.fill(); },
    poly(pts, w, c) { ctx.beginPath(); ctx.lineWidth = Math.max(w * px, 0.6); ctx.strokeStyle = c; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.setLineDash([]); pts.forEach((q, i) => i ? ctx.lineTo(q[0] * px, q[1] * px) : ctx.moveTo(q[0] * px, q[1] * px)); ctx.stroke(); ctx.lineCap = 'butt'; },
  };
}

/* ---------- desenul ---------- */
// Factura e doar alb-negru (cererea lui Dan, 20 dec. 2026).
const INK = '#222222', MUT = '#444444', GOLD = '#000000', RULE = '#777777';  // gri închis: mai puțină cerneală, tot alb-negru

/* Logo COLESNIC LimousinenService (după imaginea lui Dan), fără slogan.
   Coordonatele vin din desenul original (lățime text 367–1637). */
function logo(p, S) {
  // logoul vectorial al lui Dan (font Marcellus, din fișierul SVG), negru, 50 mm lățime
  const L = G.LOGO; if (!L) return;
  const [x0, y0, x1] = L.bb, sc = 50 / (x1 - x0), X = v => 20 + (v - x0) * sc, Y = v => 11 + (v - y0) * sc;
  L.p.forEach(it => p.path(it.o.map(o => o[0] === 'h' ? ['h'] : [o[0]].concat(o.slice(1).map((v, i) => i % 2 ? Y(v) : X(v)))), it.s ? it.s * sc : 0, '#000000'));
}

function draw(p, inv, S) {
  const L = T[inv.lang] || T.de, t = totals(inv), c = inv.client || {};
  const M = measurer();
  const W = (s, f, st, pt) => { M.setFont(FACE[f], st || 'normal'); M.setFontSize(pt); return M.getTextWidth(pdfSafe(s)); };
  const wrap = (s, max, f, st, pt) => {
    const out = [];
    String(s || '').split('\n').forEach(par => {
      let cur = '';
      par.split(/\s+/).filter(Boolean).forEach(w => {
        const tryS = cur ? cur + ' ' + w : w;
        if (W(tryS, f, st, pt) <= max || !cur) cur = tryS; else { out.push(cur); cur = w; }
      });
      out.push(cur);
    });
    return out;
  };
  const vatOn = t.mode !== 'none';
  let pageNo = 1;

  function header(cont) {
    p.page();
    // logo: silueta mașinii, numele firmei, linia cu romb (desen vectorial, auriu)
    logo(p, S);
    const right = [ [S.street, S.nr].filter(Boolean).join(' '), [S.zip, S.city].filter(Boolean).join(' '),
      S.phone ? L.tel + ' ' + S.phone : '', S.email, S.web ].filter(Boolean);
    p.font('h', 'normal', 8.5); p.color(MUT);
    right.forEach((s, i) => p.text(s, 190, 14.5 + i * 3.9, { align: 'right' }));
    if (cont) { p.font('h', 'normal', 8.5); p.color(MUT); p.text(L.title + ' ' + inv.no + ', ' + L.page + ' ' + pageNo, 20, 40); }
  }

  header(false);
  // destinatar, fereastra dreapta (adresa firmei apare doar în antet)
  const rec = [c.company, c.name, [c.street, c.nr].filter(Boolean).join(' '), [[c.country && c.country !== 'CH' ? c.country + '-' : '', c.zip].join(''), c.city].filter(Boolean).join(' ')].filter(s => s && s.trim());
  p.font('h', 'normal', 10.5); p.color(INK);
  let ry = 54;
  rec.forEach(s => wrap(s, 75, 'h', 'normal', 10.5).forEach(l => { p.text(l, 118, ry); ry += 4.6; }));

  // date factură
  const meta = [[L.date, dmy(inv.date)]];
  if (inv.sdate) meta.push([L.sdate, inv.sdate]);
  meta.push([L.due, dmy(addDays(inv.date, inv.days))]);
  meta.push(vatOn ? [L.vatno, S.vatNo || ''] : [L.uid, S.uid || '']);
  let my = 54;
  meta.forEach(([k, v]) => { p.font('h', 'normal', 8.5); p.color(MUT); p.text(k, 20, my); p.font('h', 'normal', 9.5); p.color(INK); p.text(v, 56, my); my += 4.8; });

  // titlu
  let y = 92;
  p.font('h', 'normal', 16); p.color(INK); p.text(L.title + ' ' + (inv.no || ''), 20, y);
  y += 4;
  if (inv.status === 'paid' && inv.paidDate) { p.font('h', 'normal', 8.5); p.color(INK); p.text(L.paid + ' ' + dmy(inv.paidDate), 190, y - 4, { align: 'right' }); }

  // tabel
  const cols = { d: 20, q: 128, u: 131, p: 164, a: 190 };
  function thead() {
    y += 6;
    p.font('h', 'normal', 7.5); p.color(MUT);
    p.text(L.desc, cols.d, y); p.text(L.qty, cols.q, y, { align: 'right' }); p.text(L.unit, cols.u, y);
    p.text(L.price, cols.p, y, { align: 'right' }); p.text(L.amt, cols.a, y, { align: 'right' });
    y += 2.2; p.line(20, y, 190, y, 0.15, MUT); y += 5.2;
  }
  thead();
  const fmtQ = q => { const n = +q || 0; return Number.isInteger(n) ? String(n) : String(r2(n)).replace(/\.?0+$/, ''); };
  (inv.items || []).forEach((it, i) => {
    const dl = wrap(it.d || '', 84, 'h', 'normal', 9.5);
    const need = dl.length * 4.4 + 3;
    if (y + need > 276) { pageNo++; header(true); y = 46; thead(); }
    p.font('h', 'normal', 9.5); p.color(INK);
    dl.forEach((l, k) => p.text(l, cols.d, y + k * 4.4));
    p.text(fmtQ(it.q), cols.q, y, { align: 'right' }); p.text(it.u || '', cols.u, y);
    p.text(money(it.p), cols.p, y, { align: 'right' }); p.text(money(t.lines[i]), cols.a, y, { align: 'right' });
    y += dl.length * 4.4 + 1.2;
    p.line(20, y, 190, y, 0.08, RULE); y += 4.6;
  });

  // totaluri
  const need = (vatOn ? 22 : 12) + 10;
  if (y + need > 280) { pageNo++; header(true); y = 50; }
  y += 1;
  const row = (k, v, bold) => { p.font('h', 'normal', bold ? 11.5 : 9.5); p.color(INK); p.text(k, 164, y, { align: 'right' }); p.text(v, 190, y, { align: 'right' }); y += bold ? 6 : 4.8; };
  if (t.mode === 'excl') { row(L.sub, money(t.sum)); row(L.vat(t.rate), money(t.vat)); }
  y += 1; p.line(120, y - 3.8, 190, y - 3.8, 0.15, MUT); y += 1;
  row(L.total, money(t.total), true);
  if (t.mode === 'incl') { p.font('h', 'normal', 8.5); p.color(MUT); p.text(L.vatIn(t.rate) + ': CHF ' + money(t.vat), 190, y - 1.5, { align: 'right' }); y += 3.5; }

  // observații, condiții
  y += 4;
  const para = (s, st, col) => { p.font('h', st || 'normal', 9); p.color(col || INK); wrap(s, 170, 'h', st || 'normal', 9).forEach(l => { if (y > 282) { pageNo++; header(true); y = 50; } p.text(l, 20, y); y += 4.3; }); y += 2; };
  if (inv.note) para(inv.note);
  if (inv.status !== 'paid') para(L.terms(inv.days), 'normal', MUT);
  const foot = S.footer === T.de.thanks ? L.thanks : S.footer;
  if (foot) para(foot, 'normal', MUT);

  // partea de plată: jos pe pagină, sau pe pagină nouă dacă nu încape
  if (y > 189) { pageNo++; p.page(); }
  slip(p, inv, S, L, t, c);
}

function slip(p, inv, S, L, t, c) {
  const Y = 192, Q = L.qr, K = '#000000';
  p.font('h', 'normal', 7); p.color(K); p.text(Q.sep, 105, Y - 1.6, { align: 'center' });
  p.line(0, Y, 210, Y, 0.2, K, [1, 0.8]);
  p.line(62, Y, 62, 297, 0.2, K, [1, 0.8]);
  const iban = ibanValid(S.iban), qrr = iban && isQrIban(S.iban), ref = qrr ? fmtRef(qrRef(inv.no)) : '';
  const cred = [iban ? fmtIban(S.iban) : '— IBAN —', S.name, [S.street, S.nr].filter(Boolean).join(' '), [S.zip, S.city].filter(Boolean).join(' ')];
  const deb = hasDebtor(c) ? [c.company || c.name, [c.street, c.nr].filter(Boolean).join(' '), [(c.country && c.country !== 'CH') ? c.country + '-' : '', c.zip].join('') + ' ' + c.city] : null;
  const corners = (x, y, w, h) => { const a = 3, lw = 0.26; [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]].forEach(([cx, cy, dx, dy]) => { p.line(cx, cy, cx + a * dx, cy, lw, K); p.line(cx, cy, cx, cy + a * dy, lw, K); }); };
  const M = measurer();
  const cut = (s, pt, max) => { M.setFont('helvetica', 'normal'); M.setFontSize(pt); s = pdfSafe(s); while (s && M.getTextWidth(s) > max) s = s.slice(0, -1); return s; };

  // --- Empfangsschein (62 mm)
  let y = Y + 5 + 3.9;
  p.font('h', 'bold', 11); p.text(Q.rcpt, 5, y);
  y = Y + 12 + 2.2;
  const rh = (s) => { p.font('h', 'bold', 6); p.text(s, 5, y); y += 3.175; };
  const rv = (s) => { p.font('h', 'normal', 8); p.text(cut(s, 8, 52), 5, y); y += 3.175; };
  rh(Q.acc); cred.forEach(rv); y += 3.175;
  if (ref) { rh(Q.ref); rv(ref); y += 3.175; }
  if (deb) { rh(Q.by); deb.forEach(rv); } else { rh(Q.byBlank); corners(5, y - 1.5, 52, 20); }
  y = Y + 68 + 2.2;
  p.font('h', 'bold', 6); p.text(Q.cur, 5, y); p.text(Q.amt, 18, y);
  p.font('h', 'normal', 8); p.text('CHF', 5, y + 4); if (t.total > 0) p.text(money(t.total, ' '), 18, y + 4);
  p.font('h', 'bold', 6); p.text(Q.acpt, 57, Y + 82 + 2.2, { align: 'right' });

  // --- Zahlteil (148 mm)
  p.font('h', 'bold', 11); p.text(Q.pay, 67, Y + 5 + 3.9);
  // cod QR 46 × 46 mm, cu crucea elvețiană 7 × 7 mm
  if (iban && t.total > 0) {
    const m = qrMatrix(qrPayload(inv, S)), n = m.length, s = 46 / n, x0 = 67, y0 = Y + 17;
    for (let r = 0; r < n; r++) { let c0 = -1; for (let cc = 0; cc <= n; cc++) { const on = cc < n && m[r][cc]; if (on && c0 < 0) c0 = cc; if (!on && c0 >= 0) { p.rect(x0 + c0 * s, y0 + r * s, (cc - c0) * s + 0.01, s + 0.01, K); c0 = -1; } } }
    const cx = x0 + 23, cy = y0 + 23;
    p.rect(cx - 3.5, cy - 3.5, 7, 7, '#ffffff');
    p.rect(cx - 3.1, cy - 3.1, 6.2, 6.2, K);
    const aw = 6.2 * 6 / 32, al = 6.2 * 20 / 32;
    p.rect(cx - aw / 2, cy - al / 2, aw, al, '#ffffff'); p.rect(cx - al / 2, cy - aw / 2, al, aw, '#ffffff');
  } else {
    corners(67, Y + 17, 46, 46);
    p.font('h', 'normal', 8); p.text(iban ? 'Betrag fehlt' : 'IBAN fehlt', 90, Y + 41, { align: 'center' });
  }
  y = Y + 68 + 2.8;
  p.font('h', 'bold', 8); p.text(Q.cur, 67, y); p.text(Q.amt, 82, y);
  p.font('h', 'normal', 10); p.text('CHF', 67, y + 4.8); if (t.total > 0) p.text(money(t.total, ' '), 82, y + 4.8);

  y = Y + 5 + 2.8;
  const ph = (s) => { p.font('h', 'bold', 8); p.text(s, 118, y); y += 3.88; };
  const pv = (s) => { p.font('h', 'normal', 10); p.text(cut(s, 10, 87), 118, y); y += 3.88; };
  ph(Q.acc); cred.forEach(pv); y += 3.88;
  if (ref) { ph(Q.ref); pv(ref); y += 3.88; }
  ph(Q.add); pv(L.msg + ' ' + inv.no); y += 3.88;
  if (deb) { ph(Q.by); deb.forEach(pv); } else { ph(Q.byBlank); corners(118, y - 2, 65, 25); }
}

G.InvDoc = {
  T, totals, money, dmy, addDays, ibanValid, ibanClean, isQrIban, qrPayload, qrRef, hasDebtor,
  pdf(inv, S) { const p = pdfPainter(); draw(p, inv, S); return p.doc; },
  preview(holder, inv, S, px) { holder.textContent = ''; const p = canvasPainter(holder, px); draw(p, inv, S); return p.pages; },
};
})(window);
