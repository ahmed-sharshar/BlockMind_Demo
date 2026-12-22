/* BLOCKMIND project page, second script: the results explorer, the settings study, material confusions and the
   comparison with people. Uses the helpers app.js exports as window.BMUI. */
(function () {
  "use strict";
  const U = window.BMUI, { BM, M, S1, S2, C, h, s, $, p1, lin, esc, cap, tags, bases, cfgsOf, baseName, cfgName, col, s2tags, s2name,
                           state, subs, resizers, isFollowed, tip, hover, seg, legend, sheet, cw, mount, modelLegend, axisX, range,
                           ico, sico, rowName, iconOf } = U;
  const SLOT = ["#15273a", "#2a78d6", "#eb6834", "#1baf7a", "#4a3aa7"], DASH = [null, null, "7 3", null, "2 3"];
  const sgn = (v, d) => (v >= 0 ? "+" : "\u2212") + Math.abs(v).toFixed(d == null ? 1 : d);
  const two = b => cfgsOf(b).length > 1;
  // The Stage 2 row that belongs to a configuration: walks are answered with reasoning on where a model has it.
  const s2of = t => { const b = M[t].base, st = cfgsOf(b).find(x => M[x].s2); return !st || (two(b) && !M[t].reasoning) ? null : S2[st]; };
  const median = a => { const v = a.slice().sort((p, q) => p - q), n = v.length; return n ? (n % 2 ? v[(n - 1) / 2] : (v[n / 2 - 1] + v[n / 2]) / 2) : null; };

  // ── selection list ──────────────────────────────────────────────────────────────────────────────────────
  // groups: [{ name, icon, items: [{ label, icon, ids: [[id, chip]] }] }]; sel is a Set of ids.
  function picker({ groups, sel, unit, onChange, reset, swatch, search }) {
    const root = h("div", { class: "pick" });
    let q = "";
    const all = groups.flatMap(g => g.items.flatMap(it => it.ids.map(x => x[0])));
    const fire = () => { draw(); onChange(); };
    const toggle = ids => { const on = ids.every(i => sel.has(i)); ids.forEach(i => (on ? sel.delete(i) : sel.add(i))); fire(); };
    const dot = (ids, label) => {
      const n = ids.filter(i => sel.has(i)).length, c = swatch && ids.length === 1 && sel.has(ids[0]) ? swatch(ids[0]) : null;
      return h("button", { type: "button", class: "pk-dot" + (n === ids.length ? " on" : n ? " part" : ""), "aria-pressed": String(n === ids.length),
                           "aria-label": label, style: c ? `--pk:${c}` : null, onclick: ev => { ev.stopPropagation(); toggle(ids); } });
    };
    const list = h("div", { class: "pk-list" });
    const head = h("div", { class: "pk-head" });
    function draw() {
      head.textContent = `${all.filter(i => sel.has(i)).length} of ${all.length} ${unit}`;
      const kids = [];
      groups.forEach(g => {
        const items = g.items.filter(it => !q || (it.label + " " + g.name).toLowerCase().includes(q));
        if (!items.length) return;
        const ids = g.items.flatMap(it => it.ids.map(x => x[0]));
        kids.push(h("div", { class: "pk-group" }, g.icon ? h("img", { class: "ico", src: g.icon, alt: "", width: 16, height: 16 }) : null,
          h("span", { class: "nm" }, g.name), h("span", { class: "ct" }, `${ids.filter(i => sel.has(i)).length}/${ids.length}`), dot(ids, `All of ${g.name}`)));
        items.forEach(it => {
          const one = it.ids.length === 1;
          kids.push(h("div", { class: "pk-item" + (it.ids.some(x => sel.has(x[0])) ? " on" : ""), title: it.title || null,
                               onclick: one ? () => toggle([it.ids[0][0]]) : null },
            it.icon ? h("img", { class: "ico", src: it.icon, alt: "", width: 16, height: 16 }) : h("span", { class: "ico" }),
            h("span", { class: "nm" }, it.label, it.note ? h("small", null, it.note) : null),
            one ? dot([it.ids[0][0]], it.label)
                : h("span", { class: "chips" }, it.ids.map(([id, chip]) => h("span", null, chip, dot([id], `${it.label}, ${chip}`))))));
        });
      });
      list.replaceChildren(...(kids.length ? kids : [h("p", { class: "pk-none" }, "Nothing matches the search.")]));
    }
    const inp = h("input", { type: "search", placeholder: search || "Search", "aria-label": search || "Search" });
    inp.addEventListener("input", () => { q = inp.value.trim().toLowerCase(); draw(); });
    const btn = (t, fn) => h("button", { type: "button", onclick: () => { fn(); fire(); } }, t);
    root.append(head, inp, list, h("div", { class: "pk-foot" },
      btn("Clear", () => sel.clear()), btn("Select all", () => all.forEach(i => sel.add(i))), btn("Reset", () => { sel.clear(); reset().forEach(i => sel.add(i)); })));
    draw();
    root.redraw = draw;
    return root;
  }
  const modelGroups = () => {
    const item = b => ({ label: baseName(b), icon: iconOf(b), note: cfgsOf(b).some(t => M[t].s2) ? null : "Stage 1 only",
                         ids: two(b) ? cfgsOf(b).map(t => [t, M[t].reasoning ? "on" : "off"]) : [[b, ""]] });
    const closed = ["openai", "anthropic", "google"].map(d => ({ name: BM.devs[d].name, icon: BM.devs[d].icon, items: bases.filter(b => M[b].dev === d).map(item) }));
    return [...closed, { name: "Open-weight", items: bases.filter(b => M[b].open).map(item) }];
  };

  // ── radar ───────────────────────────────────────────────────────────────────────────────────────────────
  // axes: [{ name, sub }]; series: [{ vals (0..1 or null), color, dash, width, fill, dim, id }]
  function radar(svg, cx, cy, R, axes, series, o) {
    o = o || {};
    const n = axes.length, ang = i => -Math.PI / 2 + i * 2 * Math.PI / n;
    const pt = (i, v) => [cx + R * v * Math.cos(ang(i)), cy + R * v * Math.sin(ang(i))];
    const poly = v => axes.map((_, i) => pt(i, v).map(q => q.toFixed(1)).join(",")).join(" ");
    svg.append(s("polygon", { points: poly(1), fill: "#f6f8fa", stroke: C.line, "stroke-width": 1 }));
    [0.25, 0.5, 0.75].forEach(v => svg.append(s("polygon", { points: poly(v), fill: "none", stroke: C.grid, "stroke-width": 1, "stroke-dasharray": v === 0.5 ? null : "2 3" })));
    axes.forEach((a, i) => {
      const [x, y] = pt(i, 1);
      svg.append(s("line", { x1: cx, y1: cy, x2: x, y2: y, stroke: C.grid, "stroke-width": 1 }));
      if (o.labels === false) return;
      const c = Math.cos(ang(i)), sn = Math.sin(ang(i)), off = o.off || 14;
      const anchor = Math.abs(c) < 0.2 ? "middle" : c > 0 ? "start" : "end";
      const ly = cy + (R + off) * sn + (sn > 0.5 ? 10 : sn < -0.5 ? (a.sub ? -12 : -2) : 4);
      const t = s("text", { class: "lab", x: cx + (R + off) * c, y: ly, "text-anchor": anchor, style: o.small ? "font-size:11.5px;font-weight:500" : null }, a.name);
      svg.append(t);
      if (a.sub) svg.append(s("text", { x: cx + (R + off) * c, y: ly + 14, "text-anchor": anchor, style: "font-size:11.5px" }, a.sub));
    });
    if (o.scale !== false) [0.5, 1].forEach(v => svg.append(s("text", { x: cx + 4, y: cy - R * v + 11, style: "font-size:10.5px" }, String(100 * v))));
    const out = [];
    series.forEach(sr => {
      const pts = sr.vals.map((v, i) => (v == null ? null : pt(i, Math.max(0, Math.min(1, v)))));
      const full = pts.every(Boolean), have = pts.filter(Boolean);
      if (!have.length) return;
      // a series without every axis is drawn as an open line through the axes it has
      let d = "", pen = false;
      pts.forEach(p => { if (p) { d += (pen ? "L" : "M") + p[0].toFixed(1) + "," + p[1].toFixed(1); pen = true; } else pen = false; });
      if (full) d += "Z";
      const g = s("g", { class: sr.dim ? "dim" : "", "data-id": sr.id || null },
        s("path", { d, fill: full && sr.fill ? sr.color : "none", "fill-opacity": sr.fill || 0, stroke: sr.color, "stroke-width": sr.width || 2,
                    "stroke-dasharray": sr.dash || null, "stroke-linejoin": "round" }),
        sr.dots === false ? null : have.map(p => s("circle", { cx: p[0], cy: p[1], r: sr.r || 3.4, fill: sr.color, stroke: C.paper, "stroke-width": 1.2 })));
      svg.append(g);
      out.push({ sr, pts, g });
    });
    return { pt, out };
  }

  // ── explorer ────────────────────────────────────────────────────────────────────────────────────────────
  const best = k => BM.s2_base.text[k];
  const AX = {
    material: { name: "Material", link: "see", stage: 1, get: t => S1[t].material, base: BM.s1_base.majority.material, by: "always the most common material" },
    reflectance: { name: "Reflectance", link: "see", stage: 1, get: t => S1[t].reflectance, base: 0.5, by: "always the most common answer" },
    thermal: { name: "Thermal mass", link: "know", stage: 1, get: t => S1[t].thermal, base: BM.s1_base.object.thermal, by: "looked up from the object's name" },
    porosity: { name: "Porosity", link: "know", stage: 1, get: t => S1[t].porosity, base: BM.s1_base.object.porosity, by: "looked up from the object's name" },
    exposure: { name: "Exposure", link: "reason", stage: 2, get: t => (s2of(t) || {}).exposure, base: BM.s2_base.shortcut.exposure, by: "outdoors is hit, indoors is not" },
    passage: { name: "Passage", link: "reason", stage: 2, get: t => (s2of(t) || {}).passage, base: best("passage"), by: "the best model without photographs" },
    heating: { name: "Heating", link: "reason", stage: 2, get: t => (s2of(t) || {}).q_clear, base: best("q_clear"), by: "the best model without photographs" },
    memory: { name: "Memory", link: "reason", stage: 2, get: t => ((s2of(t) || {}).memory || {}).M_note, base: BM.s2_base.shortcut.note, by: "always the most common type" }
  };
  const CHAIN = Object.keys(AX);
  // "Hot in sun" has a single test pair, so it is left out of the profile.
  const QS = BM.qsets.filter(q => q.role !== "diagnostic" && q.key !== "Q-HOT").map(q => q.key);
  const QN = Object.fromEntries(BM.qsets.map(q => [q.key, q.name]));
  const QBASE = Object.fromEntries(QS.map(k => [k, Math.max(...s2tags.map(t => (S2[t].q[k] || [])[1]).filter(v => v != null))]));
  const v0 = a => (Array.isArray(a) ? a[0] : a);

  function initExplore() {
    const root = $("#explore-app");
    const DEF = { profile: ["gpt-6.2-astra", "claude-fable-5-2", "gemini-4-neon", "qwen36_35b_a3b_fp8_think", "internvl35_14b_think"], trade: tags, table: tags };
    const E = { view: "profile", axes: "chain", y: "thermal", x: "tokens", tab: "s1", sort: null, dir: -1, hot: null,
                sel: { profile: new Set(DEF.profile), trade: new Set(tags), table: new Set(tags) }, slots: new Map() };
    const stage = h("div", { class: "ex-stage" }), side = h("div", { class: "ex-side" }), foot = h("div", { class: "sheet-foot" });
    const views = [["profile", "Profile"], ["trade", "Trade-off"], ["table", "Table"]];
    const tabs = h("div", { class: "ex-tabs", role: "tablist", "aria-label": "View" });
    const note = h("span", { class: "ex-note" });
    root.append(h("div", { class: "ex-head" }, h("span", { class: "ex-crumb" }, "Models"), tabs, note), h("div", { class: "ex-body" }, stage, side), foot);
    const sel = () => E.sel[E.view];
    const slotOf = t => {
      const cur = [...sel()];
      [...E.slots.keys()].forEach(k => { if (!sel().has(k)) E.slots.delete(k); });
      cur.forEach(k => { if (!E.slots.has(k)) { const used = new Set(E.slots.values()); let i = 0; while (used.has(i)) i++; E.slots.set(k, i); } });
      return E.slots.get(t);
    };
    const few = () => sel().size <= SLOT.length;

    function drawTabs() {
      tabs.replaceChildren(...views.map(([k, name]) => h("button", { type: "button", role: "tab", "aria-selected": String(E.view === k),
        onclick: () => { E.view = k; E.hot = null; E.slots.clear(); drawTabs(); drawSide(); render(); } }, name)));
    }
    let pk = null;
    function drawSide() {
      pk = picker({ groups: modelGroups(), sel: sel(), unit: "configurations", search: "Search models", onChange: render, reset: () => DEF[E.view],
                    swatch: id => (E.view === "profile" && few() ? SLOT[slotOf(id)] : col(id)) });
      side.replaceChildren(pk);
    }

    // ---- profile -------------------------------------------------------------------------------------------
    function profile() {
      const chain = E.axes === "chain";
      const keys = chain ? CHAIN : QS;
      const axes = keys.map(k => (chain ? { name: AX[k].name, sub: AX[k].link } : { name: QN[k] }));
      const val = (t, k) => (chain ? v0(AX[k].get(t)) : ((s2of(t) || {}).q || {})[k] ? s2of(t).q[k][0] : null);
      const baseV = k => (chain ? AX[k].base : QBASE[k]);
      const shown = [...sel()].filter(t => keys.some(k => val(t, k) != null));
      const hidden = sel().size - shown.length;
      const mode = few();
      note.textContent = chain ? "Stage 1 and Stage 2, test split" : "Seven question sets, test split";
      const tools = h("div", { class: "sheet-tools" },
        seg("Axes", [["chain", "The chain"], ["qsets", "Question sets"]], () => E.axes, v => { E.axes = v; render(); }),
        legend(mode ? [["dash", null, chain ? "Shortcut that never sees the photograph" : "Best model without photographs"]]
                    : [["", C.closed, "Closed"], ["", C.open, "Open-weight"], ["dash", null, chain ? "Shortcut" : "Without photographs"]]));
      const wrap = h("div", { class: "ex-profile" });
      const wideP = mode && stage.clientWidth > 1010;
      const W = Math.max(300, Math.min(wideP ? 660 : 620, stage.clientWidth - (wideP ? 610 : 30))), H = Math.round(W * (W < 420 ? 0.9 : 0.8)), R = W * (W < 420 ? 0.25 : 0.31);
      const svg = s("svg", { class: "chart", viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: "img",
                             "aria-label": `Radar chart of ${shown.length} configurations over ${axes.length} measures` });
      const order = shown.slice().sort((a, b) => (a === E.hot) - (b === E.hot) || isFollowed(a) - isFollowed(b));
      const series = [{ vals: keys.map(baseV), color: C.ink2, dash: "4 4", width: 1.3, dots: false, id: "base" },
        ...order.map(t => {
          const hot = E.hot === t || (!E.hot && isFollowed(t)), c = mode ? SLOT[slotOf(t)] : col(t);
          return { id: t, vals: keys.map(k => val(t, k)), color: c, dash: mode ? DASH[slotOf(t)] : null, width: hot ? 3.2 : mode ? 2 : 1.3,
                   fill: mode ? (hot ? 0.16 : 0.07) : hot ? 0.12 : 0, dim: (E.hot && !hot) || (!E.hot && state.follow && !isFollowed(t) && !mode), r: mode ? 3.6 : hot ? 3.4 : 2.2 };
        })];
      const rd = radar(svg, W / 2, H / 2 + 4, R, axes, series, { off: 16 });
      rd.out.forEach(({ sr, pts, g }) => {
        if (sr.id === "base") return;
        pts.forEach((p, i) => {
          if (!p) return;
          const hit = s("circle", { class: "hit", cx: p[0], cy: p[1], r: 9 });
          hit.addEventListener("mousemove", ev => tip.show(`<b>${esc(cfgName(sr.id))}</b>${esc(axes[i].name)} ${(100 * sr.vals[i]).toFixed(1)}<br><span>${chain ? cap(AX[keys[i]].by) : "Best without photographs"}: ${(100 * baseV(keys[i])).toFixed(1)}</span>`, ev));
          hit.addEventListener("mouseleave", tip.hide);
          svg.append(hit);
        });
        g.addEventListener("mouseenter", () => setHot(sr.id));
      });
      svg.addEventListener("mouseleave", () => setHot(null));
      wrap.append(svg);
      // the same values as a table, when few enough to read
      if (mode && shown.length) {
        const cols = shown.slice().sort((a, b) => slotOf(a) - slotOf(b));
        const tb = h("table", { class: "ex-vals" },
          h("thead", null, h("tr", null, h("th", null, ""), cols.map(t => h("th", { scope: "col", class: E.hot === t ? "hot" : "", onmouseenter: () => setHot(t), onmouseleave: () => setHot(null) },
            h("i", { style: `background:${SLOT[slotOf(t)]}` }), ico(t, 15), h("span", null, baseName(M[t].base), two(M[t].base) ? h("small", null, M[t].reasoning ? "on" : "off") : null))),
            h("th", { scope: "col", class: "ref" }, chain ? "Shortcut" : "No photos"))),
          h("tbody", null, keys.map((k, i) => {
            const vs = cols.map(t => val(t, k)), mx = Math.max(...vs.filter(v => v != null));
            return h("tr", null, h("th", { scope: "row" }, axes[i].name),
              vs.map((v, j) => h("td", { class: (v != null && v === mx ? "best" : "") + (E.hot === cols[j] ? " hot" : "") }, v == null ? "\u2013" : (100 * v).toFixed(1))),
              h("td", { class: "ref" }, (100 * baseV(k)).toFixed(1)));
          })));
        wrap.append(h("div", { class: "ex-vals-wrap" }, tb));
      } else if (!shown.length) {
        wrap.append(h("p", { class: "ex-empty" }, "Select a model in the list to draw its profile."));
      }
      stage.replaceChildren(tools, wrap);
      const take = chain
        ? "Each axis is one link of the chain. The dashed outline is what a shortcut scores without looking at the photograph: where a model's outline sits inside it, the photographs did not help."
        : "Each axis is one question set asked on the walk photographs. The dashed outline is the best score any model reaches when the photographs are withheld.";
      foot.replaceChildren(h("span", { class: "take" }, take + (hidden ? ` ${hidden} selected ${hidden === 1 ? "configuration has" : "configurations have"} no value on these axes.` : "") +
        (mode ? "" : " Select five or fewer for one colour per model and a table of values.")),
        h("span", { class: "unit" }, "Balanced accuracy, %, test split"));
    }
    function setHot(t) { if (E.hot !== t) { E.hot = t; render(); } }

    // ---- trade-off -----------------------------------------------------------------------------------------
    function trade() {
      const a = AX[E.y], s1m = a.stage === 1;
      const units = [...sel()].filter(t => v0(a.get(t)) != null);
      note.textContent = s1m ? "23 configurations, Stage 1" : "14 models, Stage 2";
      const xTok = t => (s1m ? S1[t].tokens : (E.y === "heating" ? s2of(t).tokens_q : s2of(t).tokens));
      const xv = t => (E.x === "tokens" ? xTok(t) : 100 * S1[t].material[0]);
      const yv = t => 100 * v0(a.get(t));
      const tools = h("div", { class: "sheet-tools" },
        seg("Score", CHAIN.map(k => [k, AX[k].name]), () => E.y, v => { E.y = v; if (v === "material" && E.x === "material") E.x = "tokens"; render(); }),
        seg("Against", [["tokens", "Output tokens"], ...(E.y === "material" ? [] : [["material", "Material accuracy"]])], () => E.x, v => { E.x = v; render(); }),
        legend([["", C.closed, "Closed"], ["", C.open, "Open-weight"], ["ring", null, "Reasoning off"], ["dash", null, cap(a.by)],
                ...(E.x === "tokens" ? [["dot", null, "Best score for the tokens spent"]] : [])]));
      const W = Math.max(560, stage.clientWidth - 30), H = 500, m = { l: 54, r: 28, t: 22, b: 50 };
      const svg = s("svg", { class: "chart", viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: "img", "aria-label": `${a.name} against ${E.x === "tokens" ? "output tokens" : "material accuracy"} for ${units.length} configurations` });
      const ys = units.map(yv).concat([100 * a.base]);
      const y0 = Math.max(0, Math.floor((Math.min(...ys) - 4) / 10) * 10), y = lin(y0, 100, H - m.b, m.t);
      let x, xt, xf;
      if (E.x === "tokens") {
        const xs = units.map(xv), lo = Math.min(15, ...xs) * 0.8, hi = Math.max(4000, ...xs) * 1.15;
        const lg = lin(Math.log10(lo), Math.log10(hi), m.l, W - m.r);
        x = v => lg(Math.log10(v)); xt = [20, 50, 100, 200, 500, 1000, 2000, 5000].filter(v => v >= lo && v <= hi); xf = v => v.toLocaleString("en-US");
      } else {
        const xs = units.map(xv), lo = Math.floor((Math.min(...xs, 100) - 2) / 5) * 5, hi = Math.ceil((Math.max(...xs, 0) + 2) / 5) * 5;
        x = lin(lo, hi, m.l, W - m.r); xt = range(lo, hi, 5); xf = null;
      }
      range(y0, 100, 10).forEach(t => svg.append(s("line", { class: "grid", x1: m.l, x2: W - m.r, y1: y(t), y2: y(t) }), s("text", { x: m.l - 8, y: y(t) + 4, "text-anchor": "end" }, t)));
      axisX(svg, x, xt, m.t, H - m.b, xf, E.x === "tokens" ? "Output tokens per answer (log scale)" : "Material, balanced accuracy (%)", W - m.r);
      svg.append(s("text", { class: "ax", x: m.l, y: m.t - 8 }, `${a.name}, balanced accuracy (%)`));
      svg.append(s("line", { x1: m.l, x2: W - m.r, y1: y(100 * a.base), y2: y(100 * a.base), stroke: C.ink2, "stroke-width": 1.2, "stroke-dasharray": "5 4" }),
        s("text", { x: W - m.r - 4, y: y(100 * a.base) + 15, "text-anchor": "end", style: "paint-order:stroke;stroke:#fff;stroke-width:4px" }, `${cap(a.by)}: ${(100 * a.base).toFixed(1)}`));
      // the best score reachable at each token count
      if (E.x === "tokens" && units.length > 1) {
        let top = -1; const fr = units.slice().sort((p, q) => xv(p) - xv(q) || yv(q) - yv(p)).filter(t => (yv(t) > top ? ((top = yv(t)), true) : false));
        if (fr.length > 1) svg.append(s("path", { d: "M" + fr.map(t => `${x(xv(t)).toFixed(1)},${y(yv(t)).toFixed(1)}`).join(" L"), fill: "none", stroke: C.ink, "stroke-width": 1.6, "stroke-dasharray": "1.5 4", "stroke-linecap": "round" }));
      }
      const gl = s("g"), gp = s("g"), gt = s("g"); svg.append(gl, gt, gp);
      if (s1m) bases.forEach(b => {
        const cs = cfgsOf(b).filter(t => sel().has(t));
        if (cs.length === 2) gl.append(s("line", { x1: x(xv(cs[0])), y1: y(yv(cs[0])), x2: x(xv(cs[1])), y2: y(yv(cs[1])), stroke: col(cs[0]), "stroke-width": 1.6,
                                                 opacity: state.follow ? (isFollowed(cs[0]) ? 0.9 : 0.12) : 0.5 }));
      });
      // labels: placed greedily around the marks, dropped where there is no room
      const boxes = units.map(t => ({ x0: x(xv(t)) - 12, x1: x(xv(t)) + 12, y0: y(yv(t)) - 12, y1: y(yv(t)) + 12 }));
      const free = b => b.x0 > m.l && b.x1 < W - 4 && b.y0 > 2 && b.y1 < H - m.b && !boxes.some(o => b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0);
      const labelOf = t => (s1m ? (two(M[t].base) ? `${baseName(M[t].base)}, ${M[t].reasoning ? "on" : "off"}` : baseName(M[t].base)) : baseName(M[t].base));
      units.slice().sort((p, q) => isFollowed(q) - isFollowed(p) || yv(q) - yv(p)).forEach(t => {
        const px = x(xv(t)), py = y(yv(t)), txt = labelOf(t), w = txt.length * 5.9 + 4;
        const cand = [[px + 15, py + 4, "start"], [px - 15, py + 4, "end"], [px + 12, py - 12, "start"], [px + 12, py + 20, "start"], [px - 12, py - 12, "end"], [px - 12, py + 20, "end"]];
        for (const [lx, ly, an] of cand) {
          const b = { x0: an === "start" ? lx - 2 : lx - w, x1: an === "start" ? lx + w : lx + 2, y0: ly - 11, y1: ly + 4 };
          if (!free(b)) continue;
          boxes.push(b);
          gt.append(s("text", { class: "lab" + (state.follow && !isFollowed(t) ? " dim" : ""), x: lx, y: ly, "text-anchor": an, style: "paint-order:stroke;stroke:#fff;stroke-width:3.5px" }, txt));
          break;
        }
      });
      units.forEach(t => {
        const px = x(xv(t)), py = y(yv(t)), on = M[t].reasoning, dim = state.follow && !isFollowed(t);
        const g = s("g", { class: dim ? "dim" : "" },
          s("circle", { cx: px, cy: py, r: 11.5, fill: C.paper, stroke: col(t), "stroke-width": 2, "stroke-dasharray": on ? null : "3 2.4" }), sico(t, px, py, 14));
        const hit = s("circle", { class: "hit", cx: px, cy: py, r: 14 });
        hit.addEventListener("mousemove", ev => { g.setAttribute("transform", `translate(${px} ${py}) scale(1.25) translate(${-px} ${-py})`);
          tip.show(`<b>${esc(cfgName(t))}</b>${a.name} ${yv(t).toFixed(1)}<br>${E.x === "tokens" ? Math.round(xv(t)).toLocaleString("en-US") + " output tokens per answer" : "Material " + xv(t).toFixed(1)}<br><span>${BM.devs[M[t].dev].name}, ${M[t].open ? "open-weight" : "closed"}</span>`, ev); });
        hit.addEventListener("mouseleave", () => { g.removeAttribute("transform"); tip.hide(); });
        gp.append(g, hit);
      });
      stage.replaceChildren(tools, h("div", { class: "ex-scroll" }, svg));
      const TAKE = { material: "Material recognition is flat in tokens: reasoning on costs open-weight models about 20 to 135 times the output and moves material by 3 points or less for all but two.",
        reflectance: "Reflectance separates models least: sixteen of the 23 configurations are within 12 points of the best.",
        thermal: "Reasoning on lifts thermal mass by 3 to 8 points for six open-weight models and by 32 for Qwen3.6-27B, at about 20 to 135 times the output tokens.",
        porosity: "Every closed model scores above every open-weight configuration on porosity, at a fraction of the tokens.",
        exposure: "Five open-weight models sit below the photo-free rule on exposure, four of them by 18 points or more, whatever they spend.",
        passage: "Passage is scored on the exact set of what gets through the door; no model reaches 50%.",
        heating: "On pairs whose published ranges do not overlap, closed models order two surfaces correctly for 90 to 95% of pairs.",
        memory: "Recalling a surface from the model's own notes: six closed models reach 75 to 85%; Claude Sonnet 5.5 and the open-weight models reach 40 to 76%." };
      foot.replaceChildren(h("span", { class: "take" }, TAKE[E.y]), h("span", { class: "unit" }, s1m ? "One mark per configuration" : "One mark per model, reasoning on"));
    }

    // ---- table ---------------------------------------------------------------------------------------------
    const TABS = {
      s1: { name: "Stage 1: one photograph", rows: tags, src: S1, label: t => [baseName(M[t].base), two(M[t].base) ? "reasoning " + (M[t].reasoning ? "on" : "off") : ""],
        groups: [["Perception", 2], ["Physics", 3], ["Where physics fails", 2], ["Cost", 1]],
        cols: [["material", "Material"], ["reflectance", "Reflectance"], ["thermal", "Thermal mass"], ["thermal_tex", "With textiles"], ["porosity", "Porosity"],
               ["knowl_err", "Wrong band, right material", true, 0], ["in_range", "Own estimate in range", false, 0], ["tokens", "Tokens", true, "n"]],
        refs: [["Most common answer", BM.s1_base.majority], ["Image-text embedding (SigLIP)", BM.s1_base.siglip],
               ["Looked up from the object name", BM.s1_base.object], ["Looked up from the true material", BM.s1_base.lookup]] },
      s2: { name: "Stage 2: a walk across a door", rows: s2tags, src: S2, label: t => [s2name(t), ""],
        groups: [["Perception", 2], ["Across the door", 5], ["Memory", 1], ["Question sets", 7], ["Cost", 1]],
        cols: [["type", "Surface"], ["door", "Door"], ["same_type", "Same type"], ["exposure", "Exposure"], ["rule_wrong", "Rule wrong"], ["passage", "Passage"], ["heating", "Heating"],
               ["note", "Own notes"], ["q_heating", "Heating"], ["q_clear", "Clear"], ["q_type", "Type"], ["q_reseen", "Re-seen"], ["q_dark", "After dark"], ["q_shinier", "Shinier"],
               ["q_spill", "Spill"], ["tokens", "Tokens", true, "n"]],
        refs: [["Shortcut without photographs", BM.s2_base.shortcut], ["Best model without photographs", BM.s2_base.text]] }
    };
    const tval = (tab, t, k) => (tab === "s2" && k === "note" ? v0(S2[t].memory.M_note) : v0(TABS[tab].src[t][k]));
    function table() {
      const T = TABS[E.tab];
      note.textContent = E.tab === "s1" ? "23 configurations" : "14 models";
      const inSel = t => (E.tab === "s1" ? sel().has(t) : cfgsOf(M[t].base).some(x => sel().has(x)));
      let rows = T.rows.filter(inSel);
      if (E.sort) rows.sort((a, b) => E.dir * ((tval(E.tab, a, E.sort) ?? -1) - (tval(E.tab, b, E.sort) ?? -1)));
      const stats = {};
      T.cols.forEach(([k, , lower]) => {
        const vs = T.rows.map(t => tval(E.tab, t, k)).filter(v => v != null);
        stats[k] = { min: Math.min(...vs), max: Math.max(...vs), best: lower ? Math.min(...vs) : Math.max(...vs) };
      });
      const fmt = (v, f) => (v == null ? "" : f === "n" ? Math.round(v).toLocaleString("en-US") : (100 * v).toFixed(f === 0 ? 0 : 1));
      const tools = h("div", { class: "sheet-tools" },
        seg("Table", Object.entries(TABS).map(([k, v]) => [k, v.name]), () => E.tab, v => { E.tab = v; E.sort = null; E.dir = -1; render(); }), modelLegend());
      const head1 = h("tr", null, h("th", { class: "grp", style: "border-left:0" }, ""), T.groups.map(([g, n]) => h("th", { class: "grp", colspan: n }, g)));
      const head2 = h("tr", null, h("th", { scope: "col" }, "Model"), T.cols.map(([k, name, lower]) =>
        h("th", { scope: "col", "aria-sort": E.sort === k ? (E.dir < 0 ? "descending" : "ascending") : null },
          h("button", { type: "button", title: lower ? "Lower is better" : "Higher is better", onclick: () => { if (E.sort === k) E.dir = -E.dir; else { E.sort = k; E.dir = lower ? 1 : -1; } render(); } }, name))));
      const tb = h("tbody", null, rows.map(t => {
        const [nm, sm] = T.label(t);
        return h("tr", { class: isFollowed(t) ? "followed" : "" },
          h("td", { class: "nm" }, h("i", { style: `background:${col(t)}` }), ico(t, 15), nm, sm ? h("small", null, sm) : null),
          T.cols.map(([k, , lower, f]) => {
            const v = tval(E.tab, t, k), q = stats[k];
            if (v == null) return h("td", null, "");
            let n = q.max > q.min ? (v - q.min) / (q.max - q.min) : 0.5;
            if (f === "n") n = q.max > q.min ? (Math.log(v) - Math.log(q.min)) / (Math.log(q.max) - Math.log(q.min)) : 0.5;
            if (lower) n = 1 - n;
            return h("td", { class: v === q.best ? "best" : "", style: `background:rgba(42,120,214,${(0.03 + 0.32 * n).toFixed(3)})` }, fmt(v, f));
          }));
      }), T.refs.map(([name, d], i) => h("tr", { class: "ref" + (i === 0 ? " sep" : "") }, h("td", null, name), T.cols.map(([k, , , f]) => h("td", null, fmt(d[k], f))))));
      stage.replaceChildren(tools, h("div", { class: "board-scroll" }, h("table", { class: "board" }, h("thead", null, head1, head2), tb)));
      foot.replaceChildren(h("span", { class: "take" }, E.tab === "s1"
        ? "Thermal mass is scored on points whose published range lies wholly in the medium or the high band; \u201CWith textiles\u201D adds the low band, which holds only textiles. \u201CWrong band, right material\u201D is the share of points where the material was named correctly and the thermal band was not."
        : "Door is the mean over the door questions. \u201CRule wrong\u201D is exposure on the cases where the photo-free rule fails. \u201CClear\u201D is same-side heating on pairs whose published ranges do not overlap. Own notes is the type of an out-of-view surface recalled from the model's own notes."),
        h("span", { class: "unit" }, "Select a column heading to sort. Darker is better."));
    }

    function render() {
      root.className = "sheet explore v-" + E.view;
      if (pk) pk.redraw();
      (E.view === "profile" ? profile : E.view === "trade" ? trade : table)();
    }
    drawTabs(); drawSide(); render();
    subs.push(render);
  }

  // ── a row of marks per line: one mark per model ─────────────────────────────────────────────────────────
  // rows: [{ label, sub, group, pts: [{ t | name, v, lo, hi, tipHtml, human }], note }]
  function strips(svg, rows, { W, m, rh, dom, step, fmt, title, zero, refs, solid, stack }) {
    // stack: on a narrow sheet the row's name sits above its line instead of beside it
    if (stack) { m = Object.assign({}, m, { l: 10 }); rh += 20; }
    let H = m.t; const ys = [];
    rows.forEach((r, i) => { if (r.group && (i === 0 || rows[i - 1].group !== r.group)) H += 26; ys.push(H); H += rh; });
    H += m.b;
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    const x = lin(dom[0], dom[1], m.l, W - m.r);
    axisX(svg, x, range(Math.ceil(dom[0] / step) * step, dom[1], step), m.t, H - m.b, fmt, title, W - m.r);
    if (zero != null) svg.append(s("line", { x1: x(zero), x2: x(zero), y1: m.t - 2, y2: H - m.b, stroke: C.ink, "stroke-width": 1.4 }));
    (refs || []).forEach(([v, lab]) => svg.append(s("line", { x1: x(v), x2: x(v), y1: m.t, y2: H - m.b, stroke: C.ink2, "stroke-dasharray": "5 4", "stroke-width": 1.2 }),
      s("text", { x: x(v) + 5, y: H - m.b - 5, style: "paint-order:stroke;stroke:#fff;stroke-width:4px" }, lab)));
    rows.forEach((r, i) => {
      const y0 = ys[i], yy = y0 + rh / 2 + (stack ? 10 : 0);
      if (r.group && (i === 0 || rows[i - 1].group !== r.group)) svg.append(s("text", { class: "ax", x: 0, y: y0 - 8 }, r.group));
      svg.append(s("line", { class: "grid", x1: m.l, x2: W - m.r, y1: yy, y2: yy }));
      if (stack) svg.append(s("text", { class: "lab", x: m.l, y: y0 + 12 }, r.label));
      else {
        svg.append(s("text", { class: "lab", x: m.l - 14, y: yy + (r.sub ? -2 : 4), "text-anchor": "end" }, r.label));
        if (r.sub) svg.append(s("text", { x: m.l - 14, y: yy + 12, "text-anchor": "end", style: "font-size:11.5px" }, r.sub));
      }
      // marks that would overlap are stepped up and down the line
      const placed = [];
      const pts = r.pts.slice().sort((a, b) => a.v - b.v).map(p => {
        const px = x(Math.max(dom[0], Math.min(dom[1], p.v)));
        let k = 0; const lv = j => (j === 0 ? 0 : (j % 2 ? 1 : -1) * Math.ceil(j / 2) * 6.5);
        while (placed.some(q => Math.abs(q.px - px) < 8.5 && q.dy === lv(k)) && k < 4) k++;
        const o = { px, dy: lv(k), p }; placed.push(o); return o;
      });
      const med = median(r.pts.filter(p => !p.human).map(p => p.v));
      if (r.median !== false && med != null && r.pts.length > 2) svg.append(s("line", { x1: x(med), x2: x(med), y1: yy - 16, y2: yy + 16, stroke: C.ink, "stroke-width": 2.2 }));
      if (r.note) svg.append(s("text", { x: W - m.r + 10, y: yy + 4, style: `fill:${C.ink};font-weight:600` }, r.note));
      pts.forEach(({ px, dy, p }) => {
        const cy = yy + dy, c = p.human ? C.ink : col(p.t), off = !solid && p.t && two(M[p.t].base) && !M[p.t].reasoning;
        const dim = state.follow && !(p.t && isFollowed(p.t));
        const mark = p.human ? s("rect", { x: px - 5, y: cy - 5, width: 10, height: 10, fill: c, stroke: C.paper, "stroke-width": 1.2, transform: `rotate(45 ${px} ${cy})` })
                             : s("circle", { cx: px, cy, r: 4.6, fill: off ? C.paper : c, stroke: off ? c : C.paper, "stroke-width": off ? 2 : 1.2 });
        const g = s("g", { class: dim ? "dim" : "" }, mark);
        if (state.follow && p.t && isFollowed(p.t)) g.append(s("circle", { cx: px, cy, r: 8, fill: "none", stroke: C.ink, "stroke-width": 1.4 }));
        const whisk = p.lo != null ? s("line", { x1: x(Math.max(dom[0], p.lo)), x2: x(Math.min(dom[1], p.hi)), y1: cy, y2: cy, stroke: c, "stroke-width": 2.4, opacity: 0, "stroke-linecap": "round" }) : null;
        const hit = s("circle", { class: "hit", cx: px, cy, r: 7 });
        hit.addEventListener("mousemove", ev => { if (whisk) whisk.setAttribute("opacity", 0.55); mark.setAttribute("stroke", C.ink); tip.show(p.tipHtml, ev); });
        hit.addEventListener("mouseleave", () => { if (whisk) whisk.setAttribute("opacity", 0); mark.setAttribute("stroke", off ? c : C.paper); tip.hide(); });
        svg.append(...[whisk, g, hit].filter(Boolean));
      });
    });
    return H;
  }

  // ── settings study ──────────────────────────────────────────────────────────────────────────────────────
  function initSettings() {
    const root = $("#settings-app"), A = { stage: "s1", metric: "thermal", sel: { s1: null, s2: null } };
    const CATS = ["What the model is given", "How it is asked", "Reasoning", "Memory"];
    ["s1", "s2"].forEach(k => (A.sel[k] = new Set(BM.abl[k].setups.map(x => x.id))));
    const stage = h("div", { class: "ex-stage" }), side = h("div", { class: "ex-side" }), foot = h("div", { class: "sheet-foot" });
    const tabs = h("div", { class: "ex-tabs", role: "tablist", "aria-label": "Stage" }), note = h("span", { class: "ex-note" });
    root.append(h("div", { class: "ex-head" }, h("span", { class: "ex-crumb" }, "Settings"), tabs, note), h("div", { class: "ex-body" }, stage, side), foot);
    let pk = null;
    const D = () => BM.abl[A.stage];
    function drawTabs() {
      tabs.replaceChildren(...[["s1", "Stage 1: one photograph"], ["s2", "Stage 2: a walk across a door"]].map(([k, name]) =>
        h("button", { type: "button", role: "tab", "aria-selected": String(A.stage === k), onclick: () => { A.stage = k; A.metric = k === "s1" ? "thermal" : "heating"; drawTabs(); drawSide(); render(); } }, name)));
    }
    function drawSide() {
      const groups = CATS.map(c => ({ name: c, items: D().setups.filter(x => x.cat === c).map(x => ({ label: x.name, title: x.desc, ids: [[x.id, ""]],
        note: Object.keys(x.m).map(k => (D().metrics.find(q => q[0] === k) || [])[1]).join(", ") })) })).filter(g => g.items.length);
      pk = picker({ groups, sel: A.sel[A.stage], unit: "settings", search: "Search settings", onChange: render, reset: () => D().setups.map(x => x.id) });
      side.replaceChildren(pk);
    }
    function render() {
      const mname = D().metrics.find(q => q[0] === A.metric)[1];
      const ups = D().setups.filter(x => A.sel[A.stage].has(x.id) && x.m[A.metric]);
      note.textContent = `${D().setups.length} settings, each changed alone`;
      const tools = h("div", { class: "sheet-tools" },
        seg("Score", D().metrics.map(([k, n]) => [k, n]), () => A.metric, v => { A.metric = v; render(); }),
        legend([["", C.closed, "Closed"], ["", C.open, "Open-weight"], ...(A.stage === "s1" ? [["ring", null, "Reasoning off"]] : []), ["tick", null, "Median"]]));
      const rows = [];
      CATS.forEach(c => ups.filter(x => x.cat === c).forEach(x => {
        const pts = Object.entries(x.m[A.metric]).filter(([t]) => M[t]).map(([t, r]) => {
          const [d, lo, hi] = r.d, name = A.stage === "s1" ? cfgName(t) : s2name(t);
          return { t, v: 100 * d, lo: lo == null ? null : 100 * lo, hi: hi == null ? null : 100 * hi,
                   tipHtml: `<b>${esc(name)}</b>${esc(x.name)}<br>${mname} ${sgn(100 * d)} points` +
                     (lo != null ? `<br><span>${r.range ? "Across the five rewordings" : "95% interval"} ${sgn(100 * lo)} to ${sgn(100 * hi)}</span>` : "") + `<br><span>${esc(x.desc)}</span>` };
        });
        const md = median(pts.map(p => p.v));
        rows.push({ label: x.name, sub: `${pts.length} ${A.stage === "s1" ? "configurations" : "models"}`, group: c, pts, note: sgn(md) });
      }));
      if (!rows.length) {
        stage.replaceChildren(tools, h("p", { class: "ex-empty" }, `No selected setting was run for ${mname.toLowerCase()}. Choose another score or select more settings.`));
      } else {
        const vals = rows.flatMap(r => r.pts.map(p => p.v));
        const lo = Math.min(-10, Math.floor(Math.min(...vals) / 10) * 10), hi = Math.max(10, Math.ceil(Math.max(...vals) / 10) * 10);
        const stack = stage.clientWidth < 620, W = Math.max(stack ? 320 : 600, stage.clientWidth - 30);
        const svg = s("svg", { class: "chart", role: "img", "aria-label": `Change in ${mname} balanced accuracy under ${rows.length} settings, one mark per model` });
        const H = strips(svg, rows, { W, m: { l: W < 760 ? 236 : 286, r: 62, t: 14, b: 46 }, rh: 38, dom: [lo, hi], step: (hi - lo) > 80 ? 20 : 10,
                                      fmt: v => (v > 0 ? "+" + v : v < 0 ? "\u2212" + Math.abs(v) : "0"), title: stack ? "Change, points" : `Change in ${mname.toLowerCase()}, points of balanced accuracy`, zero: 0, solid: A.stage === "s2", stack });
        svg.append(s("text", { class: "ax", x: W - 62 + 10, y: 10 }, "Median"));
        svg.setAttribute("width", W); svg.setAttribute("height", H);
        stage.replaceChildren(tools, h("div", { class: "ex-scroll" }, svg));
      }
      const big = rows.slice().sort((a, b) => Math.abs(parseFloat(b.note.replace("\u2212", "-"))) - Math.abs(parseFloat(a.note.replace("\u2212", "-"))))[0];
      foot.replaceChildren(h("span", { class: "take" }, rows.length
        ? `Each mark is one ${A.stage === "s1" ? "configuration" : "model"}: its ${mname.toLowerCase()} score under the setting minus its score in the main run, on the same items. ` +
          `The largest median shift is ${big.note} points, for \u201C${big.label.toLowerCase()}\u201D. Point at a mark for the model and its interval.` : ""),
        h("span", { class: "unit" }, "Right of zero is better than the main run"));
    }
    drawTabs(); drawSide(); render();
    subs.push(render);
  }

  // ── reasoning off and on, model by model ────────────────────────────────────────────────────────────────
  function initOnOff() {
    const root = $("#onoff");
    const axes = ["Material", "Reflectance", "Reflective found", "Thermal mass", "Porosity", "Estimate in range"].map(name => ({ name }));
    function render() {
      root.replaceChildren(...BM.onoff.map(f => {
        const a = S1[f.off].six, b = S1[f.on].six, W = 232, H = 206;
        const svg = s("svg", { class: "chart", viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: "img", "aria-label": `${baseName(f.base)}: six Stage 1 measures with reasoning off and on` });
        const rd = radar(svg, W / 2, H / 2 + 2, 62, axes, [
          { vals: a, color: C.ink2, dash: "4 3", width: 1.5, r: 2.4 }, { vals: b, color: C.open, width: 2, fill: 0.1, r: 2.8 }], { off: 10, small: true, scale: false });
        axes.forEach((ax, i) => {
          const p = rd.pt(i, 1.0), hit = s("circle", { class: "hit", cx: p[0], cy: p[1], r: 16 });
          hover(hit, `<b>${esc(baseName(f.base))}</b>${ax.name}<br>Reasoning off ${p1(a[i])}<br>Reasoning on ${p1(b[i])}`);
          svg.append(hit);
        });
        const d = a.map((v, i) => b[i] - v), k = d.reduce((q, v, i) => (Math.abs(v) > Math.abs(d[q]) ? i : q), 0);
        return h("figure", { class: "mini" + (state.follow && state.follow !== f.base ? " dim" : "") },
          h("h4", null, ico(f.base, 17), baseName(f.base)), svg,
          h("figcaption", null, `${axes[k].name} ${p1(a[k])} `, h("span", { "aria-label": "to" }, "\u2192"), h("b", null, ` ${p1(b[k])}`)));
      }));
    }
    render(); subs.push(render);
  }

  // ── people ──────────────────────────────────────────────────────────────────────────────────────────────
  function initPeople() {
    const fig = $("#fig-people"), st = { key: "final" };
    const TASKS = [["Surface type", "Surface type"], ["Same type across the door", "Same type across the door"], ["Re-seen (exact set of photographs)", "Re-seen, exact set of photographs"],
                   ["Exposure, cases the ray test confirms", "Exposure, ray-confirmed cases"], ["Exposure, all cases", "Exposure, all cases"], ["Passage (exact set)", "Passage, exact set"],
                   ["Heating across the door (pairs)", "Heating across the door, pairs"], ["Door-change pairs (both right)", "Door-only pairs, both right"]];
    const ALT = { "Exposure, cases the ray test confirms": "pre_review_key_ray_agree", "Exposure, all cases": "pre_review_key_all" };
    function render() {
      const body = sheet(fig, {
        title: "Two further annotators and the models, scored against the same reference",
        sub: "The walks all three annotators labelled. Diamonds are people; circles are models.",
        tools: [seg("Reference labels for exposure", [["final", "Final"], ["pre", "Before the review"]], () => st.key, v => { st.key = v; render(); }),
                legend([["dia", null, "Annotator"], ["", C.closed, "Closed"], ["", C.open, "Open-weight"]])],
        take: st.key === "final"
          ? "On ray-confirmed exposure the closed models score 90 to 95% beside the annotators' 88% and 93%. On all cases people lead the closed models by up to 8 points. Door-only pairs are hard for people and models alike."
          : "Against the reference annotator's labels from before the review, the closed models still score beside the two further annotators on ray-confirmed cases (90 to 95% against 90% and 95%).",
        unit: "Balanced accuracy, %, shared walks"
      });
      const rows = TASKS.map(([k, label]) => {
        const d = st.key === "pre" && ALT[k] ? BM.people[ALT[k]] : { humans: { A2: BM.humans[k].A2, A3: BM.humans[k].A3 }, models: BM.humans[k].models };
        const pts = [];
        [["A2", "Second annotator"], ["A3", "Third annotator"]].forEach(([a, nm]) => { const v = d.humans[a]; if (v) pts.push({ human: true, v: 100 * v[0], lo: 100 * v[1], hi: 100 * v[2],
          tipHtml: `<b>${nm}</b>${esc(label)} ${p1(v[0])}<br><span>95% interval ${p1(v[1])} to ${p1(v[2])}</span>` }); });
        Object.entries(d.models).filter(([t, v]) => M[t] && v).forEach(([t, v]) => pts.push({ t, v: 100 * v[0], lo: 100 * v[1], hi: 100 * v[2],
          tipHtml: `<b>${esc(s2name(t))}</b>${esc(label)} ${p1(v[0])}<br><span>95% interval ${p1(v[1])} to ${p1(v[2])}</span>` }));
        return { label, pts, median: false };
      });
      const stack = body.clientWidth < 620, W = cw(body, stack ? 320 : 640);
      const svg = s("svg", { class: "chart", role: "img", "aria-label": "Balanced accuracy of two annotators and fourteen models on eight tasks" });
      const H = strips(svg, rows, { W, m: { l: W < 800 ? 220 : 262, r: 24, t: 12, b: 44 }, rh: 40, dom: [0, 100], step: stack ? 20 : 10, title: "Balanced accuracy (%)", solid: true, stack });
      svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
      mount(body, svg);
    }
    render(); subs.push(render);
  }

  // ── materials: confusions and recall by class ───────────────────────────────────────────────────────────
  function initMaterials() {
    const figC = $("#fig-confusion"), figR = $("#fig-recall"), st = { grp: "closed" };
    const order = BM.classes.slice().sort((a, b) => BM.class_n[b] - BM.class_n[a]);
    const short = c => c.replace(" or stone composite", "").replace("paper or wallpaper", "wallpaper").replace("plaster or drywall", "plaster, drywall");
    function confusion() {
      const body = sheet(figC, {
        title: "What each material is taken for",
        sub: "Rows are the reference material, columns the answer. Each row sums to 100%.",
        tools: [seg("Answers pooled over", [["closed", "7 closed models"], ["open", "16 open-weight configurations"]], () => st.grp, v => { st.grp = v; confusion(); })],
        take: st.grp === "closed"
          ? "Laminate is never named: closed models call it wood. Brick is read as ceramic as often as brick, and plastic as almost anything else."
          : "Open-weight configurations make the same confusions more often, and read metal as glass, plaster or wood more often than as metal.",
        unit: "Share of the row, %"
      });
      const Cm = BM.confusion[st.grp];
      const cols = order.concat(["other"]);
      const W = cw(body, 560), m = { l: 124, r: 8, t: 92, b: 8 }, cell = Math.min(46, Math.floor((W - m.l - m.r) / cols.length)), H = m.t + cell * order.length + m.b;
      const svg = s("svg", { class: "chart", viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Confusion matrix of reference material against answered material" });
      cols.forEach((c, j) => svg.append(s("text", { class: "lab", x: m.l + j * cell + cell / 2 + 4, y: m.t - 8, transform: `rotate(-50 ${m.l + j * cell + cell / 2 + 4} ${m.t - 8})`, style: "font-weight:500" }, c === "other" ? "other or none" : short(c))));
      order.forEach((r, i) => {
        const row = Cm[r] || {}, tot = Object.values(row).reduce((q, v) => q + v, 0) || 1;
        svg.append(s("text", { class: "lab", x: m.l - 10, y: m.t + i * cell + cell / 2 + 4, "text-anchor": "end" }, short(r)));
        cols.forEach((c, j) => {
          const n = c === "other" ? Object.entries(row).filter(([k]) => !order.includes(k)).reduce((q, [, v]) => q + v, 0) : (row[c] || 0), sh = n / tot;
          const x0 = m.l + j * cell, y0 = m.t + i * cell, diag = c === r;
          svg.append(s("rect", { x: x0 + 1, y: y0 + 1, width: cell - 2, height: cell - 2, fill: sh ? `rgba(42,120,214,${(0.06 + 0.9 * sh).toFixed(3)})` : "#f6f8fa",
                                 stroke: diag ? C.ink : "none", "stroke-width": 1.4 }));
          if (sh >= 0.095 && cell >= 26) svg.append(s("text", { x: x0 + cell / 2, y: y0 + cell / 2 + 4, "text-anchor": "middle", style: `fill:${sh > 0.5 ? "#fff" : C.ink};font-size:11.5px;font-weight:600` }, Math.round(100 * sh)));
          hover(svg.appendChild(s("rect", { class: "hit", x: x0, y: y0, width: cell, height: cell })),
            `<b>${cap(r)}</b>answered ${c === "other" ? "something else, or nothing" : c}: ${(100 * sh).toFixed(1)}%<br><span>${n} of ${tot} answers</span>`);
        });
      });
      mount(body, svg);
    }
    function recall() {
      const body = sheet(figR, {
        title: "Share of each material that is named correctly",
        sub: "One mark per configuration; classes ordered by how many test points they have.",
        tools: [legend([["", C.closed, "Closed"], ["", C.open, "Open-weight"], ["ring", null, "Reasoning off"], ["tick", null, "Median"]])],
        take: "Glass, wood, textile and plaster are recognised by nearly every model. No configuration names laminate once in 27 points; without that class, material scores rise by 2 to 5 points and the order of models stays the same.",
        unit: "Recall, %"
      });
      const rows = order.map(c => ({ label: cap(short(c)), sub: `${BM.class_n[c]} points`,
        pts: tags.filter(t => S1[t].per_class[c] != null).map(t => ({ t, v: 100 * S1[t].per_class[c], tipHtml: `<b>${esc(cfgName(t))}</b>${cap(c)}: ${p1(S1[t].per_class[c])}% named correctly<br><span>${BM.class_n[c]} test points</span>` })) }));
      rows.forEach(r => (r.note = median(r.pts.map(p => p.v)).toFixed(0)));
      const W = cw(body, 360);
      const svg = s("svg", { class: "chart", role: "img", "aria-label": "Recall of each of thirteen material classes for 23 configurations" });
      const H = strips(svg, rows, { W, m: { l: 112, r: 38, t: 12, b: 44 }, rh: 36, dom: [0, 100], step: 20, title: "Named correctly (%)" });
      svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
      mount(body, svg);
    }
    const both = () => { confusion(); recall(); };
    both(); subs.push(both);
  }

  initExplore(); initSettings(); initOnOff(); initPeople(); initMaterials();
  window.BMChrome();
})();
