/* حصالة العائلة — كل المنطق هنا. الإعدادات في config.js */
(() => {
  "use strict";
  const C = window.CONFIG;
  const $ = (id) => document.getElementById(id);
  const DAY = 864e5;
  const PRIORITY = { rent: 1, internet: 2, electric: 3 };
  const DEMO = !String(C.SHEET_ID || "").trim();

  // ---------- أدوات التاريخ ----------
  const sod = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate());
  const today = sod(new Date());
  const parseISO = (s) => {
    const m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(String(s || "").trim());
    return m ? new Date(+m[1], m[2] - 1, +m[3]) : null;
  };
  const addMonths = (dt, n) => {
    const d = new Date(dt.getFullYear(), dt.getMonth() + n, 1);
    d.setDate(Math.min(dt.getDate(), new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
    return d;
  };
  const addDays = (dt, n) => new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() + n);
  const ym = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
  const weekStart = (d) => addDays(sod(d), -d.getDay()); // الأحد
  const daysBetween = (a, b) => Math.round((sod(b) - sod(a)) / DAY);
  const dateFmt = new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", { day: "numeric", month: "long" });
  const monthFmt = new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", { month: "long" });
  const fmtDate = (d) => dateFmt.format(d);
  const money = (n) => Math.round(n).toLocaleString("en-US");

  // ---------- تنظيف النصوص والأرقام ----------
  const normDigits = (s) => String(s ?? "")
    .replace(/[٠-٩]/g, (c) => "٠١٢٣٤٥٦٧٨٩".indexOf(c))
    .replace(/[۰-۹]/g, (c) => "۰۱۲۳۴۵۶۷۸۹".indexOf(c));
  const parseAmount = (s) => {
    const n = parseFloat(normDigits(s).replace(/٫/g, ".").replace(/[^\d.]/g, ""));
    return isFinite(n) ? n : 0;
  };
  const parseDate = (raw) => {
    const s = normDigits(raw).trim();
    if (!s) return null;
    let m = /^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/.exec(s);
    if (m) return new Date(+m[1], m[2] - 1, +m[3]);
    m = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/.exec(s); // صيغة أمريكية M/D/YYYY
    if (m) {
      let mo = +m[1], da = +m[2];
      if (mo > 12) [mo, da] = [da, mo];
      return new Date(+m[3], mo - 1, da);
    }
    m = /Date\((\d+),\s*(\d+),\s*(\d+)/.exec(s);
    if (m) return new Date(+m[1], +m[2], +m[3]);
    const t = Date.parse(s);
    return isNaN(t) ? null : sod(new Date(t));
  };
  // التاريخ مع الوقت (للتصفير)
  const parseStamp = (raw) => {
    const d = parseDate(raw); if (!d) return null;
    const t = /(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM|ص|م)?/i.exec(normDigits(raw).replace(/^\S+/, ""));
    if (t) {
      let h = +t[1]; const ap = (t[4] || "").toUpperCase();
      if ((ap === "PM" || ap === "م") && h < 12) h += 12;
      if ((ap === "AM" || ap === "ص") && h === 12) h = 0;
      d.setHours(h, +t[2], +(t[3] || 0));
    }
    return d;
  };
  const RESET = (() => {
    const m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?/.exec(String(C.RESET_AT || "").trim());
    return m ? new Date(+m[1], m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0)) : null;
  })();
  const normName = (s) => String(s || "").trim()
    .replace(/[ً-ْـ]/g, "").replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/\s+/g, " ");

  const findMember = (raw) => {
    const n = normName(raw);
    if (!n) return null;
    const names = (m) => [m.name, ...(m.aliases || [])].map(normName);
    return C.MEMBERS.find((m) => names(m).includes(n))
      || C.MEMBERS.find((m) => names(m).some((x) => x && (n.includes(x) || x.includes(n))))
      || null;
  };
  const mapItem = (s) => {
    s = String(s || "").trim();
    if (!s || /تلقائي|auto/i.test(s)) return "auto";
    if (/متراكم|متأخر|متاخر/.test(s)) return "arrears";
    if (/إيجار|ايجار|rent/i.test(s)) return "rent";
    if (/كهرب|electric/i.test(s)) return "electric";
    if (/نت|internet|wifi/i.test(s)) return "internet";
    if (/سيار|car/i.test(s)) return "car";
    return "auto";
  };
  const ITEM_LABEL = { rent: "للإيجار", internet: "للنت", electric: "للكهرباء", arrears: "للمتراكم", car: "للسيارة" };

  // ---------- قراءة CSV ----------
  function parseCSV(text) {
    const rows = []; let row = [], f = "", q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; }
        else f += c;
      } else if (c === '"') q = true;
      else if (c === ",") { row.push(f); f = ""; }
      else if (c === "\n" || c === "\r") {
        if (c === "\r" && text[i + 1] === "\n") i++;
        row.push(f); rows.push(row); row = []; f = "";
      } else f += c;
    }
    if (f !== "" || row.length) { row.push(f); rows.push(row); }
    return rows.filter((r) => r.some((x) => x.trim() !== ""));
  }

  function rowsToContribs(rows) {
    if (!rows.length) return [];
    const h = rows[0].map((x) => normDigits(x).trim().toLowerCase());
    const used = new Set();
    const col = (...patterns) => {
      for (const p of patterns) {
        const i = h.findIndex((x, j) => !used.has(j) && p.test(x));
        if (i >= 0) { used.add(i); return i; }
      }
      return -1;
    };
    const amountI = col(/المبلغ|مبلغ|amount|كم/);
    const nameI = col(/الاسم|اسم|name|مين/);
    const dateI = col(/^التاريخ$|^date$/, /timestamp|طابع|تاريخ|date|وقت|time/);
    const itemI = col(/البند|بند|item|category|وين|الهدف/);
    if (amountI < 0 || nameI < 0) throw new Error("columns");
    const start = parseISO(C.START_DATE) || today;
    return rows.slice(1).map((r, idx) => {
      const amount = parseAmount(r[amountI]);
      const rawName = String(r[nameI] || "").trim();
      let date = dateI >= 0 ? parseDate(r[dateI]) : null;
      if (!date) date = today;
      return {
        idx, amount, rawName, member: findMember(rawName),
        item: itemI >= 0 ? mapItem(r[itemI]) : "auto",
        date, calcDate: date < start ? start : date,
        stamp: dateI >= 0 ? parseStamp(r[dateI]) : null
      };
    }).filter((c) => c.amount > 0 && c.rawName && !(RESET && c.stamp && c.stamp < RESET));
  }

  // ---------- الالتزامات ----------
  function buildObligations(start, horizon) {
    const list = [];
    const push = (type, due, amount, label, sub) =>
      list.push({ type, due, amount, label, sub, funded: 0, key: type + "-" + ym(due) });

    // الإيجار: من RENT_NEXT_DUE وكل 3 شهور (ورا وقدّام)
    const base = parseISO(C.RENT_NEXT_DUE);
    if (base) {
      let k = 0;
      while (addMonths(base, (k - 1) * C.RENT_EVERY_MONTHS) >= start) k--;
      for (; ; k++) {
        const d = addMonths(base, k * C.RENT_EVERY_MONTHS);
        if (d > horizon) break;
        push("rent", d, C.RENT_AMOUNT, "الإيجار", "دفعة " + monthFmt.format(d));
      }
    }
    // النت والكهرباء: يوم ثابت كل شهر (ميلادي)
    for (let d = new Date(start.getFullYear(), start.getMonth(), 1); d <= horizon; d = addMonths(d, 1)) {
      const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
      const net = new Date(d.getFullYear(), d.getMonth(), Math.min(C.INTERNET_DUE_DAY, last));
      if (net >= start && net <= horizon) push("internet", net, C.INTERNET_AMOUNT, "النت", "فاتورة " + monthFmt.format(net));
      const el = new Date(d.getFullYear(), d.getMonth(), Math.min(C.ELECTRIC_DUE_DAY, last));
      if (el >= start && el <= horizon) {
        const actual = C.ELECTRIC_ACTUAL && C.ELECTRIC_ACTUAL[ym(el)];
        const known = actual != null && actual !== "";
        push("electric", el, known ? +actual : C.ELECTRIC_BUDGET, "الكهرباء", "فاتورة " + monthFmt.format(el));
        list[list.length - 1].estimated = !known;
      }
    }
    return list.sort((a, b) => a.due - b.due || PRIORITY[a.type] - PRIORITY[b.type]);
  }

  // ---------- التوزيع التلقائي (waterfall) ----------
  function allocate(contribs, obs) {
    const rentDues = obs.filter((o) => o.type === "rent").map((o) => o.due);
    const cycleEnd = (d) => rentDues.find((x) => x >= d) || addMonths(d, C.RENT_EVERY_MONTHS);
    const state = { arrears: 0, car: 0 };
    const fill = (o, amt) => { const t = Math.min(amt, o.amount - o.funded); o.funded += t; return amt - t; };
    const sorted = [...contribs].sort((a, b) => a.calcDate - b.calcDate || a.idx - b.idx);

    for (const c of sorted) {
      let m = c.amount;
      // 1) لو اختار بند معيّن يروح له أول
      if (PRIORITY[c.item]) {
        for (const o of obs) if (o.type === c.item && o.funded < o.amount && m > 0) m = fill(o, m);
      } else if (c.item === "arrears") {
        const t = Math.min(m, C.ARREARS_TOTAL - state.arrears); state.arrears += t; m -= t;
      } else if (c.item === "car") {
        state.car += m; m = 0;
      }
      if (m <= 0) continue;
      // 2) الباقي: التزامات الدورة الحالية بالأقرب موعدًا
      const end = cycleEnd(c.calcDate);
      for (const o of obs) if (o.due <= end && o.funded < o.amount && m > 0) m = fill(o, m);
      // 3) الإيجار المتراكم ثم السيارة
      const t = Math.min(m, C.ARREARS_TOTAL - state.arrears); state.arrears += t; m -= t;
      state.car += m;
    }
    return { ...state, cycleEnd };
  }

  // ---------- بيانات تجريبية ----------
  function demoData() {
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const start = addDays(weekStart(today), -8 * 7);
    const list = [];
    const core = C.MEMBERS.filter((m) => !m.reserve);
    for (let w = 0; w < 8; w++) {
      const ws = addDays(start, w * 7);
      const target = w === 2 ? 300 : 400 + rnd() * 120; // أسبوع واحد ما انقفل
      let sum = 0;
      for (const m of core) {
        if (sum >= target) break;
        if (rnd() < 0.25) continue;
        const a = Math.round((40 + rnd() * 120) / 5) * 5;
        sum += a;
        list.push([fmtISO(addDays(ws, Math.floor(rnd() * 7))), m.name, a, ""]);
      }
    }
    list.push([fmtISO(addDays(start, 10)), "الأم", 1500, "السيارة"]);
    list.push([fmtISO(addDays(start, 30)), "عبود", 600, "السيارة"]);
    list.push([fmtISO(addDays(start, 40)), "عهودة", 300, "الإيجار المتراكم"]);
    // الأسبوع الحالي
    const ws = weekStart(today);
    list.push([fmtISO(ws), "شمولة", 100, ""]);
    list.push([fmtISO(today), "الأم", 120, ""]);
    list.push([fmtISO(today), "شيومة", 50, "النت"]);
    return { start, rows: [["Timestamp", "الاسم", "المبلغ", "البند"], ...list] };
  }
  function fmtISO(d) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }

  // ---------- الشخصيات (SVG) ----------
  function shade(hex, p) {
    const n = parseInt(hex.slice(1), 16); const t = p < 0 ? 0 : 255; p = Math.abs(p);
    const ch = (v) => Math.round(v + (t - v) * p);
    return `rgb(${ch(n >> 16)},${ch((n >> 8) & 255)},${ch(n & 255)})`;
  }
  function heroSVG(m) {
    const c = m ? m.color : "#c8c8c8";
    const kind = m ? m.kind : "boy";
    const girl = kind !== "boy";
    const dk = shade(c, -0.28), lt = shade(c, 0.45);
    const skin = "#f6d3b6", hair = "#5b3a2f", ink = "#3a2a2a";
    const id = "h" + Math.random().toString(36).slice(2, 7);
    return `<svg viewBox="0 0 100 112" class="hero-svg" aria-hidden="true">
      <path d="M27 60 Q50 54 73 60 L86 104 Q50 113 14 104 Z" fill="${dk}"/>
      ${girl ? `<path d="M26 40 C20 66 24 84 34 88 L66 88 C76 84 80 66 74 40 Z" fill="${hair}"/>` : ""}
      ${girl
        ? `<path d="M36 62 H64 Q69 82 75 102 H25 Q31 82 36 62 Z" fill="${c}"/>
           <rect x="33" y="78" width="34" height="5" rx="2.5" fill="${dk}"/>`
        : `<rect x="29" y="62" width="42" height="40" rx="15" fill="${c}"/>
           <rect x="29" y="84" width="42" height="6" fill="${dk}"/>`}
      <rect x="21" y="66" width="11" height="20" rx="5.5" fill="${c}"/>
      <rect x="68" y="66" width="11" height="20" rx="5.5" fill="${c}"/>
      <circle cx="26.5" cy="88" r="5" fill="${skin}"/><circle cx="73.5" cy="88" r="5" fill="${skin}"/>
      <circle cx="50" cy="71" r="6" fill="${lt}" stroke="${dk}" stroke-width="1.5"/>
      <path d="M50 67.5 l1.2 2.4 2.6.4-1.9 1.8.5 2.6-2.4-1.3-2.4 1.3.5-2.6-1.9-1.8 2.6-.4z" fill="${dk}"/>
      <circle cx="50" cy="40" r="22" fill="${skin}"/>
      <clipPath id="${id}"><circle cx="50" cy="40" r="22.5"/></clipPath>
      <path clip-path="url(#${id})" d="M26 46 Q30 40 40 41 Q50 44 60 41 Q70 40 74 46 L74 10 L26 10 Z" fill="${c}"/>
      <path d="M31 27 L29 ${girl ? 13 : 9} L41 20 Z M69 27 L71 ${girl ? 13 : 9} L59 20 Z" fill="${c}"/>
      ${girl ? `<path d="M29 40 Q25 52 28 62 L33 58 Q31 49 32 43 Z M71 40 Q75 52 72 62 L67 58 Q69 49 68 43 Z" fill="${hair}"/>` : ""}
      <ellipse cx="41.5" cy="36" rx="5.4" ry="4.2" fill="#fff"/><ellipse cx="58.5" cy="36" rx="5.4" ry="4.2" fill="#fff"/>
      <circle cx="42.5" cy="36.6" r="2.3" fill="${ink}"/><circle cx="57.5" cy="36.6" r="2.3" fill="${ink}"/>
      <circle cx="43.3" cy="35.6" r=".8" fill="#fff"/><circle cx="58.3" cy="35.6" r=".8" fill="#fff"/>
      ${girl ? `<path d="M36.5 33 l-2.2-1.6 M37.5 31.8 l-1.4-2 M63.5 33 l2.2-1.6 M62.5 31.8 l1.4-2" stroke="${ink}" stroke-width="1.2" stroke-linecap="round"/>` : `<path d="M36 30.5 Q41.5 28.5 47 30.5 M53 30.5 Q58.5 28.5 64 30.5" stroke="${dk}" stroke-width="2" fill="none" stroke-linecap="round"/>`}
      <circle cx="37" cy="51" r="3.2" fill="#f39a9a" opacity=".45"/><circle cx="63" cy="51" r="3.2" fill="#f39a9a" opacity=".45"/>
      ${girl
        ? `<path d="M45 52 Q50 56.5 55 52" stroke="#8a4a3c" stroke-width="2" fill="none" stroke-linecap="round"/>`
        : `<path d="M43 51 Q50 58 57 51 Z" fill="#8a4a3c"/>`}
      ${kind === "mom" ? `<path d="M38 19 L39.5 8 L45 14 L50 5 L55 14 L60.5 8 L62 19 Z" fill="#f2c14e" stroke="#d6a128" stroke-width="1.2" stroke-linejoin="round"/>
        <circle cx="50" cy="13" r="1.7" fill="#ff8fb5"/>` : ""}
      ${kind === "girl" ? `<g transform="translate(50 16)"><path d="M0 0 L-11 -7 L-10 7 Z M0 0 L11 -7 L10 7 Z" fill="#ff8fb5" stroke="#e8689a" stroke-width="1.2" stroke-linejoin="round"/><circle r="3" fill="#e8689a"/></g>` : ""}
    </svg>`;
  }

  const LAST = { left: 0, met: false };
  // ---------- مساعدات العرض ----------
  const daysTxt = (n) => n === 1 ? "يوم واحد" : n === 2 ? "يومين" : n <= 10 ? `${n} أيام` : `${n} يوم`;
  const weeksTxt = (n) => n === 1 ? "أسبوع" : n === 2 ? "أسبوعين" : n <= 10 ? `${n} أسابيع` : `${n} أسبوع`;
  const pct = (a, b) => b > 0 ? Math.max(0, Math.min(100, (a / b) * 100)) : 0;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const bar = (p, cls = "") => `<div class="bar ${cls}" role="progressbar" aria-valuenow="${Math.round(p)}" aria-valuemin="0" aria-valuemax="100"><span style="width:${p}%"></span></div>`;
  const ICON = { rent: "🏠", internet: "📶", electric: "💡" };

  // ---------- الحساب والعرض ----------
  function compute(contribs, start) {
    const firstRent = parseISO(C.RENT_NEXT_DUE) || today;
    const horizon = addMonths(today > firstRent ? today : firstRent, C.RENT_EVERY_MONTHS * 2);
    const obs = buildObligations(start, horizon);
    const alloc = allocate(contribs, obs);

    // الأسابيع
    const weeks = [];
    for (let ws = weekStart(start); ws <= today; ws = addDays(ws, 7)) {
      const we = addDays(ws, 7);
      const inW = contribs.filter((c) => c.date >= ws && c.date < we);
      const total = inW.reduce((s, c) => s + c.amount, 0);
      const sums = {};
      inW.forEach((c) => { if (c.member) sums[c.member.id] = (sums[c.member.id] || 0) + c.amount; });
      weeks.push({ ws, total, sums, met: total >= C.WEEKLY_GOAL, who: new Set(Object.keys(sums)) });
    }
    const cur = weeks[weeks.length - 1] || { ws: weekStart(today), total: 0, sums: {}, met: false, who: new Set() };
    let streak = 0;
    for (let i = weeks.length - 1 - (cur.met ? 0 : 1); i >= 0 && weeks[i].met; i--) streak++;
    let best = 0, run = 0;
    for (const w of weeks) { run = w.met ? run + 1 : 0; best = Math.max(best, run); }
    const closed = weeks.filter((w) => w.met).length;
    const funded = obs.filter((o) => o.funded >= o.amount - 0.01);
    const arrearsDone = alloc.arrears >= C.ARREARS_TOTAL - 0.01;
    const carP = pct(alloc.car, C.CAR_GOAL);
    const level = 1 + closed + funded.length + (arrearsDone ? 1 : 0);

    const reserve = C.MEMBERS.filter((m) => m.reserve || /احتياط/.test(m.note || "")).map((m) => m.id);
    const core = C.MEMBERS.filter((m) => !reserve.includes(m.id));
    const allTogether = weeks.some((w) => core.every((m) => w.who.has(m.id)));

    const badges = [
      { k: "first", i: "🪙", t: "أول قطة", on: contribs.length > 0 },
      { k: "round", i: "🎯", t: "جولة مقفلة", on: closed > 0 },
      { k: "streak3", i: "🔥", t: "3 أسابيع ورا بعض", on: best >= 3 },
      { k: "team", i: "🤝", t: "الكل شارك بأسبوع", on: allTogether },
      { k: "net", i: "📶", t: "النت مسدد", on: funded.some((o) => o.type === "internet") },
      { k: "elec", i: "💡", t: "الكهرباء مسددة", on: funded.some((o) => o.type === "electric") },
      { k: "rent", i: "🏠", t: "الإيجار جاهز", on: funded.some((o) => o.type === "rent") },
      { k: "car25", i: "🚗", t: "ربع السيارة", on: carP >= 25 },
      { k: "car50", i: "🚙", t: "نص السيارة", on: carP >= 50 },
      { k: "car75", i: "🏎️", t: "75% من السيارة", on: carP >= 75 },
      { k: "car100", i: "🏁", t: "السيارة كاملة!", on: carP >= 100 },
      { k: "arrears", i: "🗝️", t: "سددنا المتراكم", on: arrearsDone }
    ];
    return { obs, alloc, weeks, cur, streak, best, closed, funded, arrearsDone, carP, level, badges };
  }

  function render(contribs, S) {
    // المستوى
    const title = S.level >= 20 ? "أساطير الحصالة" : S.level >= 10 ? "أبطال الحصالة" : S.level >= 4 ? "فريق متحمس" : "بدايات الأبطال";
    $("level").innerHTML = `<b>مستوى ${S.level}</b><small>${title}</small>`;

    // جولة الأسبوع
    const cur = S.cur, goal = C.WEEKLY_GOAL;
    const left = Math.max(0, goal - cur.total);
    const daysLeft = 7 - today.getDay();
    const end = S.alloc.cycleEnd(today);
    const need = S.obs.filter((o) => o.due <= end).reduce((s, o) => s + Math.max(0, o.amount - o.funded), 0);
    const wk = Math.max(1, Math.ceil(daysBetween(today, end) / 7));
    const perWeek = Math.ceil(need / wk / 5) * 5;
    const hint = need <= 0
      ? `الإيجار الجاي جاهز 🎉 أي قطة زيادة تروح للمتراكم والسيارة`
      : `عشان الإيجار يكتمل بموعده (${fmtDate(end)}) تحتاجون تقريبًا <b>${money(perWeek)}</b> بالأسبوع`;
    $("round").classList.toggle("done", cur.met);
    LAST.left = left; LAST.met = cur.met;
    const P = pct(cur.total, goal), R = 44, CIRC = 2 * Math.PI * R;
    const n = C.MEMBERS.length;
    const seats = C.MEMBERS.map((m, i) => {
      const a = (-90 + (360 / n) * i) * Math.PI / 180;
      const pos = (r) => `left:${50 + r * Math.cos(a)}%;top:${50 + r * Math.sin(a)}%`;
      const amt = cur.sums[m.id];
      return `
        <div class="hero seat ${amt ? "in" : ""}" data-id="${m.id}" style="--c:${m.color};${pos(39)}" ${m.kind === "boy" ? "data-boy" : ""}>
          ${heroSVG(m)}<span class="nm">${esc(m.name)}</span>
        </div>
        ${amt ? `<span class="pile" style="${pos(19)}">+${money(amt)}</span>` : ""}`;
    }).join("");
    $("round").innerHTML = `
      <div class="round-head">
        <span class="eyebrow">جولة الأسبوع</span>
        <span class="days">${daysLeft === 1 ? "آخر يوم 🔥" : `باقي ${daysTxt(daysLeft)}`}</span>
      </div>
      <div class="round-body">
      <div class="circle" id="circle">
        <div class="mat"></div>
        <div class="pot" id="pot">
          <svg viewBox="0 0 100 100" aria-hidden="true">
            <circle cx="50" cy="50" r="${R}" class="ring-bg"/>
            <circle cx="50" cy="50" r="${R}" class="ring" stroke-dasharray="${CIRC}" stroke-dashoffset="${CIRC * (1 - P / 100)}"/>
          </svg>
          <div class="pot-in">
            ${cur.met ? `<b class="sm">قفلناها!</b><small>🎉</small>` : `<span class="pot-ic">🪙</span>`}
          </div>
        </div>
        ${seats}
      </div>
      </div>
      <div class="gauge" aria-label="ملخص الجولة">
        <div class="g-top">
          <div><b>${money(cur.total)}</b> <span>من ${money(goal)} ريال</span></div>
          <b class="gp">${Math.floor(P)}%</b>
        </div>
        ${bar(P, "thick")}
        <p class="g-note">${cur.met ? "قفلنا جولة الأسبوع مع بعض 🤍" : `باقي <b>${money(left)}</b> ريال ونقفل الجولة 💪`}</p>
      </div>
      <p class="hint">${hint}</p>`;

    // الالتزامات: بطاقة وحدة بأسطر مختصرة
    const shown = [];
    for (const type of ["rent", "internet", "electric"]) {
      const ofType = S.obs.filter((o) => o.type === type);
      ofType.filter((o) => o.due < today && o.funded < o.amount - 0.01).forEach((o) => shown.push(o));
      const next = ofType.find((o) => o.due >= today);
      if (next) shown.push(next);
    }
    shown.sort((a, b) => a.due - b.due);
    $("bills").innerHTML = shown.map((o) => {
      const p = pct(o.funded, o.amount);
      const full = p >= 99.99, late = o.due < today && !full;
      const dd = daysBetween(today, o.due);
      const when = late ? `فات موعده` : dd === 0 ? "اليوم" : `بعد ${daysTxt(dd)}`;
      const st = full ? `<span class="st ok">جاهز ✓</span>`
        : late ? `<span class="st late">ناقص ${money(o.amount - o.funded)}</span>`
        : `<span class="st">باقي ${money(o.amount - o.funded)}</span>`;
      return `<div class="brow ${full ? "full" : ""} ${late ? "late" : ""}">
        <span class="bic" aria-hidden="true">${ICON[o.type]}</span>
        <div class="bmid">
          <div class="bline"><b>${o.label}</b>${st}</div>
          ${bar(p)}
          <small>${fmtDate(o.due)} · ${when}</small>
        </div>
      </div>`;
    }).join("") || `<p class="muted">ما فيه التزامات قريبة.</p>`;

    // الحلم الكبير: السيارة + المتراكم
    const ap = pct(S.alloc.arrears, C.ARREARS_TOTAL);
    $("dream").innerHTML = `
      <div class="dream-head">
        <div><span class="eyebrow">حلمنا الكبير</span><h2>السيارة</h2></div>
        <div class="dream-pct"><b>${Math.floor(S.carP)}%</b><small>${money(S.alloc.car)} من ${money(C.CAR_GOAL)}</small></div>
      </div>
      <button class="road" id="road" type="button" aria-label="السيارة">
        <span class="flag">🏁</span>
        <span class="lane"></span>
        <span class="car" style="--p:${S.carP}">${carSVG()}<span class="beep">بيب بيب!</span></span>
      </button>
      <p class="dream-note">${S.carP >= 100 ? "وصلنا! السيارة جاهزة 🎉🔑" : `باقي <b>${money(C.CAR_GOAL - S.alloc.car)}</b> ريال ونستلم المفتاح 🔑`}</p>
      <div class="mini">
        <div class="bline"><b>🗝️ الإيجار المتراكم</b><span>${S.arrearsDone ? "خلصناه 🎉" : `${money(S.alloc.arrears)} من ${money(C.ARREARS_TOTAL)}`}</span></div>
        ${bar(ap, "coral")}
      </div>`;
    $("road").onclick = (e) => {
      const r = e.currentTarget; r.classList.remove("honk"); void r.offsetWidth; r.classList.add("honk");
    };

    // الإنجازات: سطر بسيط + الشارات المفتوحة بس
    const got = S.badges.filter((b) => b.on), next = S.badges.find((b) => !b.on);
    $("wins").innerHTML = `
      <div class="wins-top">
        <div class="wstat"><span>🔥</span><b>${S.streak}</b><small>${S.streak ? `${S.streak === 1 ? "أسبوع" : weeksTxt(S.streak)} ورا بعض` : "ابدأوا السلسلة"}</small></div>
        <div class="wstat"><span>🎯</span><b>${S.closed}</b><small>جولات قفلناها</small></div>
      </div>
      <div class="got">
        ${got.map((b) => `<button type="button" class="medal" data-t="${b.i} ${b.t}" aria-label="${b.t}">${b.i}</button>`).join("") || `<span class="muted">أول شارة تجي مع أول قطة 🪙</span>`}
      </div>
      ${next ? `<p class="next">الشارة الجاية: <b>${next.i} ${next.t}</b></p>` : `<p class="next">أخذتوا كل الشارات! أساطير 🏆</p>`}
      <details class="all"><summary>كل الشارات (${got.length} من ${S.badges.length})</summary>
        <div class="badges">${S.badges.map((b) => `<div class="badge ${b.on ? "on" : ""}"><span>${b.i}</span><small>${b.t}</small></div>`).join("")}</div>
      </details>`;
    $("wins").querySelectorAll(".medal").forEach((m) => (m.onclick = () => toast(m.dataset.t)));

    // السجل: آخر 5 وزر "شوف الكل"
    const recent = [...contribs].sort((a, b) => b.date - a.date || b.idx - a.idx).slice(0, 30);
    $("log").innerHTML = recent.map((c, i) => `
      <li class="${i >= 5 ? "more" : ""}">
        <span class="av" style="--c:${c.member ? c.member.color : "#ccc"}">${heroSVG(c.member)}</span>
        <div class="who"><b>${esc(c.member ? c.member.name : c.rawName)}</b><small>${fmtDate(c.date)}${ITEM_LABEL[c.item] ? ` · <em>${ITEM_LABEL[c.item]}</em>` : ""}</small></div>
        <span class="amt">${money(c.amount)} <small>ريال</small></span>
      </li>`).join("") || `<li class="empty">ما فيه قطات للحين، كونوا أول ناس 🪙</li>`;
    $("log").classList.remove("open");
    $("log-more").hidden = recent.length <= 5;
    $("log-more").textContent = "شوف الكل";

    $("updated").textContent = "آخر تحديث: " + new Date().toLocaleTimeString("ar-SA-u-nu-latn", { hour: "numeric", minute: "2-digit" });
  }

  function carSVG() {
    return `<svg viewBox="0 0 120 60"><g>
      <path d="M8 40 Q8 30 18 28 L34 26 L46 13 Q50 9 58 9 L86 9 Q94 9 98 16 L106 28 Q114 30 114 40 L114 44 Q114 47 110 47 L12 47 Q8 47 8 44 Z" fill="var(--coral)"/>
      <path d="M40 27 L51 15 Q53 13 57 13 L70 13 L70 27 Z M74 27 L74 13 L85 13 Q90 13 93 18 L98 27 Z" fill="#dff1f6"/>
      <rect x="10" y="34" width="7" height="4" rx="2" fill="#ffe8a3"/>
      <circle cx="32" cy="47" r="9" fill="#2f2f36"/><circle cx="32" cy="47" r="3.5" fill="#cfcfd6"/>
      <circle cx="92" cy="47" r="9" fill="#2f2f36"/><circle cx="92" cy="47" r="3.5" fill="#cfcfd6"/></g></svg>`;
  }

  // ---------- الاحتفال ----------
  function celebrate(S, demo) {
    const keys = [
      ...S.badges.filter((b) => b.on).map((b) => "b-" + b.k),
      ...S.weeks.filter((w) => w.met).map((w) => "w-" + fmtISO(w.ws)),
      ...S.funded.map((o) => "o-" + o.key),
      "lvl-" + S.level
    ];
    const store = "piggy-seen" + (demo ? "-demo" : "");
    const wkKey = "piggy-week" + (demo ? "-demo" : ""), thisWeek = fmtISO(weekStart(today));
    let lastWeek = null;
    try { lastWeek = localStorage.getItem(wkKey); localStorage.setItem(wkKey, thisWeek); } catch {}
    const newWeek = lastWeek && lastWeek !== thisWeek;
    let seen = null;
    try { seen = JSON.parse(localStorage.getItem(store) || "null"); } catch {}
    try { localStorage.setItem(store, JSON.stringify(keys)); } catch {}
    if (!seen) return;
    const fresh = keys.filter((k) => !seen.includes(k));
    if (fresh.some((k) => k.startsWith("w-"))) return party();
    if (newWeek) toast("جولة جديدة بدت! يلا نقفلها مع بعض 💪");
    if (!fresh.length) return;
    const b = S.badges.find((x) => fresh.includes("b-" + x.k));
    const msg = fresh.some((k) => k.startsWith("o-")) ? "قفلنا التزام! كفو عليكم 👏"
      : b ? `شارة جديدة: ${b.i} ${b.t}` : `وصلنا مستوى ${S.level}! 🚀`;
    toast(msg); confetti();
  }
  const WARM = [
    "قفلنا جولة الأسبوع مع بعض 🤍<br>كل قطة منكم فرقت، والله لا يفرق هالجمعة.",
    "يا عيني على هالعيلة! 💚<br>جولة كاملة بتعاوننا، شكرًا لكل واحد فيكم.",
    "مع بعض نقدر 🤍<br>جولة ثانية انقفلت، والحلم يقرب أكثر.",
    "إيد وحدة ما تصفق 👏<br>وإحنا كلنا إيد وحدة. فخورين فيكم!"
  ];
  function party() {
    if ($("add").open) { party.pending = true; return; }
    $("party-heroes").innerHTML = C.MEMBERS.map((m) => `<span class="ph" style="--c:${m.color}">${heroSVG(m)}</span>`).join("");
    $("party-msg").innerHTML = WARM[(Math.random() * WARM.length) | 0];
    const d = $("party"); d.showModal ? d.showModal() : d.setAttribute("open", "");
    confetti(); ding(true);
  }
  $("party").addEventListener("click", (e) => { if (e.target === $("party") || e.target.closest("[data-close]")) $("party").close(); });

  // ---------- صوت العملة ----------
  let actx = null;
  function unlockAudio() {
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state !== "running") actx.resume();
      const b = actx.createBuffer(1, 1, 22050), src = actx.createBufferSource();
      src.buffer = b; src.connect(actx.destination); src.start(0);
    } catch {}
  }
  ["pointerdown", "touchend", "keydown"].forEach((ev) => document.addEventListener(ev, unlockAudio, { passive: true }));
  const soundOn = () => { try { return localStorage.getItem("piggy-sound") !== "off"; } catch { return true; } };
  function ding(big) {
    if (!soundOn()) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === "suspended") actx.resume();
      const notes = big ? [784, 988, 1319, 1568] : [988, 1319];
      notes.forEach((f, i) => {
        const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime + i * 0.09;
        o.type = "triangle"; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
        o.connect(g).connect(actx.destination); o.start(t); o.stop(t + 0.4);
      });
    } catch {}
  }
  function drawSound() { $("sound").textContent = soundOn() ? "🔊 الصوت شغال" : "🔇 الصوت مطفي"; }
  $("sound").addEventListener("click", () => {
    try { localStorage.setItem("piggy-sound", soundOn() ? "off" : "on"); } catch {}
    drawSound(); ding();
  });
  drawSound();

  // العملة تطير من مكان الشخص للحصالة
  function flyCoin(id) {
    const seat = document.querySelector(`.seat[data-id="${id}"]`), pot = $("pot");
    if (!seat || !pot || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const a = seat.getBoundingClientRect(), b = pot.getBoundingClientRect();
    const c = Object.assign(document.createElement("span"), { className: "fly", textContent: "🪙" });
    document.body.appendChild(c);
    const x0 = a.left + a.width / 2, y0 = a.top + a.height / 2, x1 = b.left + b.width / 2, y1 = b.top + b.height / 2;
    c.animate([
      { transform: `translate(${x0}px,${y0}px) scale(.6)`, opacity: 0 },
      { transform: `translate(${(x0 + x1) / 2}px,${Math.min(y0, y1) - 60}px) scale(1.3)`, opacity: 1, offset: .5 },
      { transform: `translate(${x1}px,${y1}px) scale(.8)`, opacity: 1 }
    ], { duration: 900, easing: "cubic-bezier(.4,0,.3,1)" }).onfinish = () => {
      c.remove(); pot.classList.remove("gulp"); void pot.offsetWidth; pot.classList.add("gulp");
    };
  }

  function toast(msg) {
    const t = $("toast"); t.textContent = msg; t.hidden = false;
    clearTimeout(t._h); t._h = setTimeout(() => (t.hidden = true), 3500);
  }
  function confetti() {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const cv = $("confetti"), ctx = cv.getContext("2d");
    const W = (cv.width = innerWidth), H = (cv.height = innerHeight);
    const cols = ["#00463c", "#e6f5c8", "#ff6f59", "#ff8fb5", "#f2c14e", "#9fd2e8"];
    const ps = Array.from({ length: 110 }, () => ({
      x: Math.random() * W, y: -20 - Math.random() * H * 0.4, r: 4 + Math.random() * 5,
      vx: -1.5 + Math.random() * 3, vy: 2 + Math.random() * 3, a: Math.random() * 6, va: -0.2 + Math.random() * 0.4,
      c: cols[(Math.random() * cols.length) | 0]
    }));
    const t0 = performance.now();
    cv.style.display = "block";
    (function tick(t) {
      ctx.clearRect(0, 0, W, H);
      for (const p of ps) {
        p.x += p.vx; p.y += p.vy; p.a += p.va;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.fillStyle = p.c;
        ctx.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); ctx.restore();
      }
      if (t - t0 < 2600) requestAnimationFrame(tick); else { ctx.clearRect(0, 0, W, H); cv.style.display = "none"; }
    })(t0);
  }

  // ---------- التشغيل ----------
  async function load() {
    $("error").hidden = true;
    let rows, start = parseISO(C.START_DATE) || today;
    try {
      if (DEMO) {
        const d = demoData(); rows = d.rows; start = d.start;
        C.START_DATE = fmtISO(start);
        $("demo-banner").hidden = false;
      } else {
        const url = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(C.SHEET_ID.trim())}/gviz/tq?tqx=out:csv&headers=1${C.SHEET_NAME ? "&sheet=" + encodeURIComponent(C.SHEET_NAME) : ""}&t=${Date.now()}`;
        const res = await fetch(url, { cache: "no-store" });
        const txt = await res.text();
        if (!res.ok || /^\s*(<!DOCTYPE|<html)/i.test(txt)) throw new Error("private");
        rows = parseCSV(txt);
      }
      rows = mergePending(rows);
      const contribs = rowsToContribs(rows);
      const S = compute(contribs, start);
      render(contribs, S);
      celebrate(S, DEMO);
      $("round").onclick = (e) => { if (S.cur.met && !e.target.closest(".hero")) party(); };
    } catch (e) {
      console.error(e);
      const el = $("error"); el.hidden = false;
      el.innerHTML = e.message === "columns"
        ? "لقينا الشيت بس ما عرفنا الأعمدة. تأكدي إن فيه عمود <b>الاسم</b> وعمود <b>المبلغ</b>."
        : "ما قدرنا نقرأ الشيت 😕 تأكدي إنه مشارك «أي أحد معه الرابط يقدر يشوف»، وإن SHEET_ID و SHEET_NAME في config.js صحيحة.";
    }
  }

  // ---------- القطات اللي انرسلت وللحين ما وصلت للشيت ----------
  const PKEY = "piggy-pending" + (DEMO ? "-demo" : "");
  const readPending = () => { try { return JSON.parse(localStorage.getItem(PKEY) || "[]"); } catch { return []; } };
  const savePending = (l) => { try { localStorage.setItem(PKEY, JSON.stringify(l)); } catch {} };
  let demoExtra = [];
  function mergePending(rows) {
    if (DEMO) return [...rows, ...demoExtra];
    const now = Date.now(), keep = [], add = [];
    const body = rows.slice(1);
    const h = (rows[0] || []).map((x) => String(x).trim());
    const ni = h.findIndex((x) => /الاسم|اسم/.test(x)), ai = h.findIndex((x) => /المبلغ|مبلغ/.test(x));
    for (const p of readPending()) {
      if (RESET && p.ts < RESET.getTime()) continue;
      const found = ni >= 0 && ai >= 0 && body.some((r) => normName(r[ni]) === normName(p.name) && parseAmount(r[ai]) === p.amount);
      if (found) continue;
      if (now - p.ts > 4 * 60e3) { toast(`قطة ${p.name} (${p.amount}) ما وصلت للشيت 😕 سجّلوها مرة ثانية`); continue; }
      keep.push(p);
      const r = []; r[0] = p.iso;
      if (ni >= 0) r[ni] = p.name; if (ai >= 0) r[ai] = String(p.amount);
      const ii = h.findIndex((x) => /البند|بند/.test(x)); if (ii >= 0) r[ii] = p.item;
      add.push(h.map((_, j) => r[j] ?? ""));
    }
    savePending(keep);
    clearTimeout(mergePending.t);
    if (keep.length) mergePending.t = setTimeout(load, 20e3); // نتأكد بعد شوي إنها وصلت
    return [...rows, ...add];
  }

  // ---------- نافذة "سجّل قطتك" ----------
  const ITEMS = [["", "تلقائي"], ["الإيجار", "🏠 الإيجار"], ["النت", "📶 النت"], ["الكهرباء", "💡 الكهرباء"], ["الإيجار المتراكم", "🗝️ المتراكم"], ["السيارة", "🚗 السيارة"]];
  const formId = (/\/forms\/d\/e\/([^/]+)/.exec(C.FORM_URL || "") || [])[1];
  const canPost = formId && C.FORM_ENTRIES && C.FORM_ENTRIES.name && C.FORM_ENTRIES.amount;
  const dlg = $("add"), sel = { who: null, amount: 0, item: "" };
  try { sel.who = localStorage.getItem("piggy-me"); } catch {}

  function drawForm() {
    $("add-who").innerHTML = C.MEMBERS.map((m) => `
      <button type="button" class="pick ${sel.who === m.id ? "on" : ""}" data-who="${m.id}" style="--c:${m.color}">
        ${heroSVG(m)}<span>${esc(m.name)}</span></button>`).join("");
    $("add-quick").innerHTML = [25, 50, 100, 200].map((n) =>
      `<button type="button" class="chip ${sel.amount === n ? "on" : ""}" data-amt="${n}">${n}</button>`).join("");
    $("add-item").innerHTML = ITEMS.map(([v, t]) =>
      `<button type="button" class="chip ${sel.item === v ? "on" : ""}" data-item="${v}">${t}</button>`).join("");
    const m = C.MEMBERS.find((x) => x.id === sel.who);
    $("add-hello").innerHTML = !m ? "" : LAST.met
      ? `يا عيني عليك يا ${esc(m.name)}! الجولة مقفولة، وأي زيادة تقرّبنا للسيارة 🚗`
      : `يلا يا ${esc(m.name)}! باقي <b>${money(LAST.left)}</b> ونقفل الجولة 💪`;
    const ok = m && sel.amount > 0;
    $("add-go").disabled = !ok;
    $("add-go").textContent = ok ? `حطّ ${money(sel.amount)} ريال في الحصالة` : "اختاروا الاسم والمبلغ";
  }
  function openAdd() {
    $("add-form").hidden = false; $("add-done").hidden = true;
    sel.amount = 0; sel.item = ""; $("add-amt").value = "";
    drawForm();
    dlg.showModal ? dlg.showModal() : dlg.setAttribute("open", "");
  }
  dlg.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (e.target === dlg || (b && b.dataset.close != null)) return dlg.close();
    if (!b) return;
    if (b.dataset.who) { sel.who = b.dataset.who; try { localStorage.setItem("piggy-me", sel.who); } catch {} }
    else if (b.dataset.amt) { sel.amount = +b.dataset.amt; $("add-amt").value = ""; }
    else if (b.dataset.item != null) sel.item = b.dataset.item;
    else return;
    drawForm();
  });
  $("add-amt").addEventListener("input", (e) => { sel.amount = parseAmount(e.target.value); drawForm(); });

  $("add-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const m = C.MEMBERS.find((x) => x.id === sel.who);
    if (!m || !(sel.amount > 0)) return;
    const go = $("add-go"); go.disabled = true; go.textContent = "لحظة…";
    unlockAudio();
    const entry = { name: m.name, amount: Math.round(sel.amount * 100) / 100, item: sel.item, iso: fmtISO(new Date()), ts: Date.now() };
    try {
      if (DEMO) demoExtra.push([entry.iso, entry.name, String(entry.amount), entry.item]);
      else {
        const body = new URLSearchParams();
        body.append(C.FORM_ENTRIES.name, entry.name);
        body.append(C.FORM_ENTRIES.amount, String(entry.amount));
        if (entry.item && C.FORM_ENTRIES.item) body.append(C.FORM_ENTRIES.item, entry.item);
        await fetch(`https://docs.google.com/forms/d/e/${formId}/formResponse`, { method: "POST", mode: "no-cors", body });
        savePending([...readPending(), entry]);
      }
    } catch {
      toast("ما وصلت 😕 تأكدوا من النت وجربوا مرة ثانية"); drawForm(); return;
    }
    $("add-form").hidden = true; $("add-done").hidden = false;
    $("add-done-hero").innerHTML = heroSVG(m);
    $("add-done-msg").innerHTML = `كفو يا ${esc(m.name)}! 🎉<br><b>${money(entry.amount)} ريال</b> دخلت الحصالة`;
    ding(); confetti();
    dlg.dataset.fly = m.id;
    load();
  });
  dlg.addEventListener("close", () => {
    const id = dlg.dataset.fly; delete dlg.dataset.fly;
    if (id) setTimeout(() => flyCoin(id), 150);
    if (party.pending) { party.pending = false; setTimeout(party, 1300); }
  });

  $("cta").addEventListener("click", (e) => {
    e.preventDefault();
    if (canPost || DEMO) openAdd();
    else if (C.FORM_URL) window.open(C.FORM_URL, "_blank", "noopener");
    else toast("رابط الفورم ما انحط للحين في config.js");
  });
  $("refresh").addEventListener("click", load);

  // ---------- الوضع الداكن / الفاتح ----------
  const root = document.documentElement;
  function drawTheme() {
    const dark = root.classList.contains("dark");
    $("theme").textContent = dark ? "☀️" : "🌙";
    $("theme").setAttribute("aria-label", dark ? "الوضع الفاتح" : "الوضع الداكن");
    document.querySelector('meta[name="theme-color"]').content = dark ? "#0d1714" : "#00463c";
  }
  $("theme").addEventListener("click", () => {
    const dark = root.classList.toggle("dark");
    try { localStorage.setItem("piggy-theme", dark ? "dark" : "light"); } catch {}
    drawTheme();
  });
  const mq = matchMedia("(prefers-color-scheme: dark)");
  if (mq.addEventListener) mq.addEventListener("change", (e) => {
    let saved = null; try { saved = localStorage.getItem("piggy-theme"); } catch {}
    if (!saved) { root.classList.toggle("dark", e.matches); drawTheme(); }
  });
  drawTheme();
  $("log-more").addEventListener("click", (e) => {
    const open = $("log").classList.toggle("open");
    e.currentTarget.textContent = open ? "أقل" : "شوف الكل";
  });

  // تضغط على الشخصية: تنط وتشجّع
  const CHEERS = ["يلا يا أبطال! 💪", "قطة قطة ونوصل 🚗", "كفو عليكم 👏", "الحصالة جوعانة 🪙", "فريق ولا أروع 💚", "قربنا! ✨", "أنا جاهز/ة 🦸", "همّتكم 🔥", "يا عيني يا عيني 😍"];
  $("round").addEventListener("click", (e) => {
    const h = e.target.closest(".hero");
    if (!h) return;
    e.stopPropagation();
    const said = h.querySelector(".say") || h.appendChild(Object.assign(document.createElement("span"), { className: "say" }));
    let i; do { i = (Math.random() * CHEERS.length) | 0; } while (i === CHEERS.last && CHEERS.length > 1);
    CHEERS.last = i;
    said.textContent = CHEERS[i].replace("جاهز/ة", h.dataset.boy ? "جاهز" : "جاهزة");
    h.classList.remove("poke"); void h.offsetWidth; h.classList.add("poke");
    clearTimeout(h._t); h._t = setTimeout(() => h.classList.remove("poke"), 1800);
  });
  load();
})();
