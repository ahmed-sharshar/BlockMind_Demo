/* BLOCKMIND project page: every figure is drawn from window.BM (data.js). No dependencies. */
(function () {
  "use strict";
  const BM = window.BM, M = BM.models, S1 = BM.s1, S2 = BM.s2;
  const C = { closed: "#2a78d6", open: "#eb6834", ink: "#15273a", ink2: "#4b5b6b", ink3: "#8592a0", grid: "#e4e9ee",
              line: "#cdd5dd", sun: "#eda100", rain: "#1baf7a", paper: "#ffffff" };
  const NS = "http://www.w3.org/2000/svg";
  const $ = (s, r) => (r || document).querySelector(s);

  function h(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    for (const k in attrs || {}) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k === "class") e.className = v;
      else if (k === "html") e.innerHTML = v;
      else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v);
    }
    for (const kid of kids.flat()) if (kid != null) e.append(kid);
    return e;
  }
  function s(tag, attrs, ...kids) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs || {}) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k.startsWith("on")) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v);
    }
    for (const kid of kids.flat()) if (kid != null) e.append(kid);
    return e;
  }
  const p1 = v => (v == null ? "" : (100 * v).toFixed(1));
  const lin = (d0, d1, r0, r1) => v => r0 + (v - d0) / (d1 - d0) * (r1 - r0);
  const esc = t => String(t).replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
  const cap = t => t.charAt(0).toUpperCase() + t.slice(1);

  // ── models ──────────────────────────────────────────────────────────────────────────────────────────────
  const tags = Object.keys(M);
  const bases = [...new Set(tags.map(t => M[t].base))];
  const cfgsOf = b => tags.filter(t => M[t].base === b);
  const baseName = b => (cfgsOf(b).length > 1 ? M[b].family : M[b].name);
  const cfgName = t => (cfgsOf(M[t].base).length > 1 ? baseName(M[t].base) + ", reasoning " + (M[t].reasoning ? "on" : "off") : M[t].name);
  const col = t => (M[t].open ? C.open : C.closed);
  const s2tags = tags.filter(t => M[t].s2);
  const s2name = t => baseName(M[t].base);
  // developer icons: an <img> beside a name, or an <image> inside a chart
  const iconOf = t => BM.devs[M[t].dev].icon;
  const ico = (t, size) => h("img", { class: "ico", src: iconOf(t), alt: "", width: size || 16, height: size || 16, loading: "lazy" });
  const sico = (t, x, y, size) => s("image", { href: iconOf(t), x: x - size / 2, y: y - size / 2, width: size, height: size, "aria-hidden": "true" });
  // row label in a chart: the name right-aligned, its icon between the name and the plot
  const rowName = (t, x, y, text) => (t ? [sico(t, x - 8, y, 15), s("text", { class: "lab", x: x - 21, y: y + 4, "text-anchor": "end" }, text)]
                                        : [s("text", { class: "lab", x: x, y: y + 4, "text-anchor": "end" }, text)]);

  const state = { follow: null };
  const subs = [], resizers = [];
  const isFollowed = t => state.follow && M[t].base === state.follow;
  function setFollow(b) {
    state.follow = b || null;
    $("#follow").value = b || "";
    renderFollowOut();
    subs.forEach(fn => fn());
  }

  // ── tooltip ─────────────────────────────────────────────────────────────────────────────────────────────
  const tipEl = $("#tip");
  const tip = {
    show(html, ev) {
      tipEl.innerHTML = html; tipEl.classList.add("on");
      const r = tipEl.getBoundingClientRect();
      let x = ev.clientX + 14, y = ev.clientY + 14;
      if (x + r.width > innerWidth - 8) x = ev.clientX - r.width - 14;
      if (y + r.height > innerHeight - 8) y = ev.clientY - r.height - 14;
      tipEl.style.left = Math.max(8, x) + "px"; tipEl.style.top = Math.max(8, y) + "px";
    },
    hide() { tipEl.classList.remove("on"); }
  };
  const hover = (node, html) => {
    node.addEventListener("mousemove", ev => tip.show(typeof html === "function" ? html() : html, ev));
    node.addEventListener("mouseleave", tip.hide);
    return node;
  };

  // ── small UI pieces ─────────────────────────────────────────────────────────────────────────────────────
  function seg(label, options, get, set) {
    const box = h("div", { role: "group", "aria-label": label });
    const draw = () => {
      box.replaceChildren(...options.map(([v, text]) =>
        h("button", { type: "button", "aria-pressed": String(get() === v), onclick: () => { set(v); draw(); } }, text)));
    };
    draw();
    return h("div", { class: "seg" }, h("span", null, label), box);
  }
  function legend(items) {
    return h("div", { class: "legend" }, items.map(([cls, color, text]) =>
      h("span", null, h("i", { class: cls || "", style: color ? `background:${color};border-color:${color}` : null }), text)));
  }
  function sheet(fig, { title, sub, tools, take, unit }) {
    const body = h("div", { class: "sheet-body" });
    fig.replaceChildren(...[
      h("div", { class: "sheet-head" }, h("h3", null, title), sub ? h("p", null, sub) : null),
      tools && tools.length ? h("div", { class: "sheet-tools" }, tools) : null,
      body,
      h("figcaption", { class: "sheet-foot" }, h("span", { class: "take" }, take || ""), h("span", { class: "unit" }, unit || ""))].filter(Boolean));
    return body;
  }
  // Charts are drawn at the width of their sheet (never scaled), with a minimum below which the sheet scrolls sideways.
  const cw = (body, min) => Math.max(min, Math.floor(body.clientWidth - 36));
  function mount(body, svg) {
    const [, , w, ht] = svg.getAttribute("viewBox").split(" ");
    svg.setAttribute("width", w); svg.setAttribute("height", ht);
    body.replaceChildren(svg);
  }
  const modelLegend = extra => legend([["", C.closed, "Closed"], ["", C.open, "Open-weight"], ...(extra || [])]);

  // ── follow a model ──────────────────────────────────────────────────────────────────────────────────────
  function initFollow() {
    const sel = $("#follow");
    sel.append(h("option", { value: "" }, "None"));
    [["Closed", false], ["Open-weight", true]].forEach(([lab, open]) => {
      sel.append(h("optgroup", { label: lab }, bases.filter(b => M[b].open === open).map(b => h("option", { value: b }, baseName(b)))));
    });
    sel.addEventListener("change", () => setFollow(sel.value));
  }
  function arrowVals(b, key) {
    const cs = cfgsOf(b);
    return cs.map(t => p1(S1[t][key][0])).join(" \u2192 ");
  }
  function renderFollowOut() {
    const out = $("#follow-out"), b = state.follow;
    if (!b) { out.hidden = true; return; }
    const two = cfgsOf(b).length > 1, t2 = cfgsOf(b).find(t => M[t].s2);
    const item = (k, v) => h("span", null, h("span", { class: "k" }, k), h("span", { class: "v" }, v));
    const vr = t2 && S2[t2].vs_rule ? (S2[t2].vs_rule[0] >= 0 ? "+" : "\u2212") + Math.abs(100 * S2[t2].vs_rule[0]).toFixed(1) + " points" : "not run";
    out.replaceChildren(
      h("b", null, ico(b, 17), baseName(b)),
      item("Material", arrowVals(b, "material")),
      item("Thermal mass", arrowVals(b, "thermal")),
      item("Porosity", arrowVals(b, "porosity")),
      item("Exposure against the photo-free rule", vr),
      ...(two ? [h("span", { class: "k" }, "Stage 1 values: reasoning off \u2192 on")] : []),
      h("button", { type: "button", onclick: () => setFollow(null) }, "Stop following"));
    out.hidden = false;
  }

  // ── header: facts and material tiles ────────────────────────────────────────────────────────────────────
  function initHeader() {
    const facts = [["90", "homes"], ["1,920", "marked points"], ["107", "catalogue materials"], ["56", "walks across a door"],
                   ["14,000+", "reference answers"], ["17", "models, 10 open-weight"]];
    $("#facts").replaceChildren(...facts.map(([v, k]) => h("div", null, h("dd", null, v), h("dt", null, k))));
    const drawRoster = () => $("#roster").replaceChildren(h("span", { class: "lbl" }, "The models. Choose one to follow it through every figure on the page."),
      ...bases.map(b => h("button", { type: "button", "aria-pressed": String(state.follow === b), title: `${BM.devs[M[b].dev].name}, ${M[b].open ? "open-weight" : "closed"}`,
        onclick: () => setFollow(state.follow === b ? null : b) }, ico(b, 16), baseName(b))));
    drawRoster(); subs.push(drawRoster);
    // Eight catalogue materials as photographs, ordered by how much heat a solid block stores. The bar under each
    // name is its published range on one shared scale, with the two band cut-offs as ticks.
    const cat = Object.fromEntries(BM.catalogue.map(c => [c.id, c]));
    const sw = [["fabric_upholstery", "Upholstery fabric"], ["hardwood_oak", "Oak"], ["plaster_lime", "Lime plaster"],
                ["brick_clay_facing", "Facing brick"], ["ceramic_tile_glazed", "Glazed ceramic tile"], ["concrete_cast_in_place", "Cast concrete"],
                ["stone_granite", "Granite"], ["metal_roofing_galvanized", "Galvanised steel"]];
    const MAX = 4.4, pct = v => (100 * v / MAX).toFixed(2) + "%";
    $("#swatches").replaceChildren(...sw.filter(([id]) => cat[id]).map(([id, name]) => {
      const c = cat[id];
      return h("a", { class: "swatch", href: "#catalogue", title: `${name}: accepted thermal mass ${c.bands.join(" or ")}, ${c.porosity}` },
        h("img", { src: `img/mat/${id}.jpg`, alt: "", width: 480, height: 300, loading: "eager" }),
        h("p", null, name, h("span", null, `${c.lo.toFixed(2)}\u2013${c.hi.toFixed(2)} MJ m\u207B\u00B3 K\u207B\u00B9`),
          h("span", { class: "rng", "aria-hidden": "true" },
            ...BM.cutoffs.map(v => h("i", { class: "cut", style: `left:${pct(v)}` })),
            h("i", { class: "span", style: `left:${pct(c.lo)};width:${pct(c.hi - c.lo)}` })),
          h("span", { class: "band" }, cap(c.bands.join(" or ")) + " thermal mass")));
    }));
  }

  // ── the walk ────────────────────────────────────────────────────────────────────────────────────────────
  const ICON = {
    sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="12" cy="12" r="4.2" fill="currentColor"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/></svg>',
    rain: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.5c3.4 4.6 6 8 6 11.2a6 6 0 1 1-12 0c0-3.2 2.6-6.6 6-11.2z"/></svg>',
    no: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 12h12"/></svg>'
  };
  function initWalk() {
    const root = $("#walk-app");
    const w = { i: 0, frame: 4, agent: "sun", dir: "d2", door: "open" };
    const AG = { sun: "Sun", rain: "Rain" };
    const firstDoorFrame = k => { const f = BM.walks[k].frames.filter(fr => fr.markers.length >= 2); return (f.find(fr => fr.side === "indoor" && fr.i >= 3) || f[0] || BM.walks[k].frames[0]).i; };
    w.frame = firstDoorFrame(0);

    const cellState = (walk, n) => (walk.scenarios[w.dir + "_" + w.door].gold[n] || {})[w.agent];
    const wordFor = v => (v === "hit" ? `${AG[w.agent]} reaches it` : v === "not_hit" ? `No ${w.agent}` : "Not scored");

    function render() {
      const walk = BM.walks[w.i], sc = walk.scenarios[w.dir + "_" + w.door];
      const fr = walk.frames.find(f => f.i === w.frame);
      const tabs = h("div", { class: "walk-tabs", role: "tablist", "aria-label": "Walk" }, BM.walks.map((x, k) =>
        h("button", { type: "button", role: "tab", "aria-selected": String(k === w.i), onclick: () => { w.i = k; w.frame = firstDoorFrame(k); render(); } },
          h("b", null, x.title), h("span", null, `Outside: ${x.outside}. Door: ${x.door}.`))));
      const ctl = h("div", { class: "walk-ctl" },
        seg("Show", [["sun", "Direct sun"], ["rain", "Rain"]], () => w.agent, v => { w.agent = v; render(); }),
        seg("Arriving", [["d1", "From above"], ["d2", "Sideways, at a low angle"]], () => w.dir, v => { w.dir = v; render(); }),
        seg("Door", [["open", "Fully open"], ["sealed", "Closed and sealed"]], () => w.door, v => { w.door = v; render(); }));
      const photo = h("div", { class: "walk-photo" },
        h("img", { src: fr.src, alt: `Photograph ${fr.i} of 12, ${fr.side}, with marked surfaces ${fr.markers.map(m => m.n).join(", ") || "none"}` }),
        h("span", { class: "tag" }, `Photograph ${fr.i} of 12, ${fr.side}`),
        fr.markers.map(m => {
          const v = cellState(walk, m.n), cls = v === "hit" ? w.agent : v === "not_hit" ? "no" : "na";
          return h("span", { class: "halo " + cls, style: `left:${100 * m.x}%;top:${100 * m.y}%` },
            h("b", { html: (v === "hit" ? ICON[w.agent] : "") + esc(wordFor(v)) }));
        }));
      const here = new Set(fr.markers.map(m => String(m.n)));
      const list = h("div", { class: "walk-list" }, h("table", null,
        h("thead", null, h("tr", null, ["", "Surface", "Material", "Side", "Reference answer"].map(t => h("th", { scope: "col" }, t)))),
        h("tbody", null, Object.entries(walk.markers).map(([n, m]) => {
          const v = cellState(walk, n), cls = v === "hit" ? w.agent : v === "not_hit" ? "no" : "na";
          return h("tr", { class: here.has(n) ? "here" : "" },
            h("td", null, h("span", { class: "num" }, n)), h("td", null, cap(m.object)), h("td", null, m.material || "\u2013"), h("td", null, cap(m.side)),
            h("td", null, h("span", { class: "state " + cls }, h("i"), wordFor(v))));
        }))));
      const film = h("div", { class: "film" }, walk.frames.flatMap(f => {
        const b = h("button", { type: "button", class: f.side === "outdoor" ? "out" : "", "aria-current": String(f.i === w.frame),
                                "aria-label": `Photograph ${f.i}, ${f.side}`, onclick: () => { w.frame = f.i; render(); } },
          h("img", { src: f.src, alt: "", loading: "lazy" }), h("span", null, String(f.i)));
        return f.i === 7 ? [h("div", { class: "doorway", title: "The door" }, h("i")), b] : [b];
      }));
      const key = h("div", { class: "film-key" },
        h("span", null, h("i", { style: `background:${C.closed}` }), "Indoors, photographs 1 to 6"),
        h("span", null, h("i", { style: `background:${C.open}` }), "Outdoors, photographs 7 to 12"),
        h("span", null, "Highlighted rows are the surfaces marked in the photograph shown."));

      // what the models said
      const rowsData = s2tags.map(t => {
        let ok = 0, n = 0;
        const cells = Object.keys(walk.markers).map(k => {
          const g = (sc.gold[k] || {})[w.agent], a = ((sc.models[t] || {})[k] || {})[w.agent];
          if (g == null) return [k, "un", a];
          n++; if (a === g) ok++;
          return [k, a === g ? "ok" : "bad", a];
        });
        return { t, ok, n, cells };
      }).sort((a, b) => b.ok - a.ok || (M[a.t].open - M[b.t].open));
      const all = rowsData.filter(r => r.ok === r.n).length;
      const say = a => (a === "hit" ? "hit" : a === "not_hit" ? "not hit" : a === "not_sure" ? "not sure" : "no answer");
      const agree = h("div", { class: "agree" },
        h("h3", null, `What the 14 models answered: ${all} of 14 match the reference on every scored surface`),
        h("p", null, `${AG[w.agent]} ${w.dir === "d1" ? "from above" : "arriving sideways"}, door ${w.door === "open" ? "fully open" : "closed and sealed"}. Each square is one of the eight surfaces; each answer is the majority of three samples.`),
        h("div", { class: "agree-grid" }, rowsData.map(r =>
          h("div", { class: "agree-row" + (isFollowed(r.t) ? " followed" : "") },
            h("span", { class: "nm" }, h("i", { style: `background:${col(r.t)}` }), ico(r.t, 15), s2name(r.t)),
            h("span", { class: "cells" }, r.cells.map(([k, c, a]) =>
              hover(h("b", { class: c }, k), `<b>Surface ${k}: ${esc(cap(walk.markers[k].object))}</b>${esc(s2name(r.t))} said ${say(a)}<br><span>${c === "un" ? "Not scored" : "Reference: " + say((sc.gold[k] || {})[w.agent])}</span>`))),
            h("span", { class: "sc" }, `${r.ok}/${r.n}`)))),
        h("div", { class: "agree-key" },
          h("span", null, h("b", { style: `background:${C.ink}` }), "Matches the reference"),
          h("span", null, h("b", { style: `border:1.5px solid ${C.ink}` }), "Differs"),
          h("span", null, h("b", { style: `background:${C.grid}` }), "Not scored"),
          h("span", null, h("i", { style: `display:inline-block;width:9px;height:9px;border-radius:50%;background:${C.closed};margin-right:6px` }), "Closed"),
          h("span", null, h("i", { style: `display:inline-block;width:9px;height:9px;border-radius:50%;background:${C.open};margin-right:6px` }), "Open-weight")));

      root.replaceChildren(tabs, ctl,
        h("div", { class: "walk-main" }, photo, h("div", { class: "walk-side" }, h("div", { class: "walk-section" }, section(walk)), list)),
        film, key, agree);
    }

    // Schematic section: which side each surface is on, the door state and where the sun or rain arrives from.
    function section(walk) {
      const W = 520, H = 196, gx = 262, gy = 158, top = 34;
      const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Schematic section through the door: indoor surfaces on the left, outdoor surfaces on the right" });
      const defs = s("defs", null,
        s("pattern", { id: "wallhatch", width: 6, height: 6, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" }, s("line", { x1: 0, y1: 0, x2: 0, y2: 6, stroke: C.ink, "stroke-width": 1 })),
        s("marker", { id: "arr", viewBox: "0 0 8 8", refX: 6.5, refY: 4, markerWidth: 7, markerHeight: 7, orient: "auto" }, s("path", { d: "M0,0.6 L7,4 L0,7.4z", fill: w.agent === "sun" ? C.sun : C.rain })));
      svg.append(defs);
      const ac = w.agent === "sun" ? C.sun : C.rain;
      // arriving sun or rain
      if (w.dir === "d1") for (let x = 300; x <= 500; x += 40) svg.append(s("line", { x1: x, y1: 2, x2: x, y2: 26, stroke: ac, "stroke-width": 2.2, "marker-end": "url(#arr)", "stroke-dasharray": w.agent === "rain" ? "5 4" : null }));
      else for (let y = 46; y <= 126; y += 26) svg.append(s("line", { x1: 516, y1: y, x2: 484, y2: y + 13, stroke: ac, "stroke-width": 2.2, "marker-end": "url(#arr)", "stroke-dasharray": w.agent === "rain" ? "5 4" : null }));
      // ground, indoor shell, wall above the door
      svg.append(s("line", { x1: 14, y1: gy, x2: 508, y2: gy, stroke: C.ink, "stroke-width": 1.5 }));
      svg.append(s("rect", { x: 14, y: gy, width: 494, height: 9, fill: "url(#wallhatch)", opacity: 0.55 }));
      svg.append(s("path", { d: `M20,${gy} V${top} H${gx}`, fill: "none", stroke: C.ink, "stroke-width": 1.5 }));
      svg.append(s("rect", { x: gx - 5, y: top, width: 10, height: 34, fill: "url(#wallhatch)", stroke: C.ink, "stroke-width": 1.2 }));
      // the door
      if (w.door === "sealed") svg.append(s("rect", { x: gx - 2.5, y: top + 34, width: 5, height: gy - top - 34, fill: C.paper, stroke: C.ink, "stroke-width": 1.5 }));
      else svg.append(s("line", { x1: gx, y1: top + 34, x2: gx, y2: gy, stroke: C.ink, "stroke-width": 1.2, "stroke-dasharray": "3 4" }),
                      s("path", { d: `M${gx},${gy} l-34,-20`, stroke: C.ink, "stroke-width": 2.4, fill: "none" }),
                      s("path", { d: `M${gx - 39},${gy} A39,39 0 0 1 ${gx - 34},${gy - 20}`, stroke: C.ink3, "stroke-width": 1, fill: "none" }));
      svg.append(s("text", { x: 24, y: 18 }, "Indoors"), s("text", { x: gx + 12, y: top + 14, "text-anchor": "start" }, "Outdoors", s("tspan", { class: "long" }, ": " + walk.outside)),
                 s("text", { x: gx, y: H - 6, "text-anchor": "middle" }, w.door === "sealed" ? "Door closed and sealed" : "Door fully open"));
      // surfaces
      const place = (side, x0, x1) => {
        const ms = Object.entries(walk.markers).filter(([, m]) => m.side === side);
        ms.forEach(([n, m], k) => {
          const x = x0 + (k + 0.5) * (x1 - x0) / ms.length;
          const o = m.object;
          const y = /floor|carpet|rug/.test(o) ? gy - 13 : /ceiling|beam/.test(o) ? top + (side === "indoor" ? 13 : 30) : 98;
          const v = (walk.scenarios[w.dir + "_" + w.door].gold[n] || {})[w.agent];
          const fill = v === "hit" ? ac : v === "not_hit" ? C.paper : C.grid;
          const g = s("g", null,
            s("circle", { cx: x, cy: y, r: 11.5, fill, stroke: v == null ? C.ink3 : C.ink, "stroke-width": 1.6, "stroke-dasharray": v == null ? "3 3" : null }),
            s("text", { x, y: y + 4.3, "text-anchor": "middle", style: `font-weight:700;font-size:12.5px;fill:${C.ink}` }, n));
          hover(g, `<b>Surface ${n}: ${esc(cap(o))}</b>${esc(m.material || "")}<br><span>${wordFor(v)}</span>`);
          svg.append(g);
        });
      };
      place("indoor", 34, gx - 26);
      place("outdoor", gx + 26, 478);
      return svg;
    }
    render();
    subs.push(render);
  }

  // ── chain ───────────────────────────────────────────────────────────────────────────────────────────────
  function initChain() {
    const data = [
      ["Stage 1, from one photograph", "See", "Name the material inside the ring, from 15 options, and say whether it is reflective.",
       "1,920 points on walls, floors, doors, furniture and fittings", b => ["Material", arrowVals(b, "material")]],
      ["Stage 1, the same point", "Know", "Give its thermal mass as low, medium or high, and its porosity. Answers are checked against published ranges.",
       "107 catalogue materials, each with its sources", b => ["Thermal mass", arrowVals(b, "thermal")]],
      ["Stage 2, a walk of twelve photographs", "Reason", "Decide what sun and rain reach on each side of a door, which of two surfaces heats faster, and what a surface now out of view was made of.",
       "56 walks, 15 question families", b => { const t = cfgsOf(b).find(x => M[x].s2); return ["Exposure", t ? p1(S2[t].exposure[0]) : "not run"]; }]];
    const draw = () => $("#links").replaceChildren(...data.map(([stage, name, text, asks, mine]) => {
      const b = state.follow, mv = b ? mine(b) : null;
      return h("li", null, h("p", { class: "stage" }, stage), h("h3", null, name), h("p", null, text), h("p", { class: "asks" }, asks),
        mv ? h("p", { class: "mine" }, h("b", null, mv[1]), `${mv[0]}, ${baseName(b)}`) : null);
    }));
    draw(); subs.push(draw);
  }

  function initPoints() {
    const root = $("#points");
    let cur = 0;
    const norm = v => (v == null ? null : String(v).replace(/_/g, " ").replace("non reflective", "not reflective"));
    function render() {
      const g = BM.gallery[cur];
      const thumbs = h("div", { class: "thumbs" }, BM.gallery.map((x, k) =>
        h("button", { type: "button", "aria-current": String(k === cur), "aria-label": `Point ${k + 1}: ${x.object}, ${x.material}`, onclick: () => { cur = k; render(); } },
          h("img", { src: x.img, alt: "", loading: "lazy" }))));
      const ref = [["Object", g.object], ["Material", g.material], ["Reflectance", norm(g.reflectance)],
                   ["Thermal mass", g.thermal ? g.thermal.join(" or ") : "not scored"], ["Porosity", g.porosity ? norm(g.porosity) : "not scored"]];
      const photo = h("div", { class: "point-photo" },
        h("img", { src: g.img, alt: `Photograph with a red ring on a ${g.object}; reference material: ${g.material}` }));
      const refBox = h("div", { class: "point-ref" }, h("h4", null, "Reference labels"), h("dl", null, ref.flatMap(([k, v]) => [h("dt", null, k), h("dd", null, v)])));
      const ans = h("div", { class: "point-ans" }, refBox);
      const A = Object.entries(g.answers);
      if (!A.length) {
        ans.append(h("h4", null, "How the models answered"), h("p", { class: "ans" }, "This point is in the development split, which is kept apart and never scored."));
      } else {
        ans.append(h("h4", null, `How the ${A.length} configurations answered`));
        const fields = [["Material", "material", [g.material]], ["Reflectance", "reflectance", [g.reflectance]],
                        ["Thermal mass", "thermal_mass", g.thermal], ["Porosity", "porosity", g.porosity ? [g.porosity] : null]];
        fields.forEach(([name, key, gold]) => {
          const cnt = {};
          A.forEach(([, a]) => { const v = norm(a[key]) || "no answer"; cnt[v] = (cnt[v] || 0) + 1; });
          const goldN = gold ? gold.map(norm) : null;
          const order = Object.entries(cnt).sort((a, b) => (goldN && goldN.includes(b[0]) ? 1 : 0) - (goldN && goldN.includes(a[0]) ? 1 : 0) || b[1] - a[1]);
          const right = goldN ? order.filter(([v]) => goldN.includes(v)).reduce((q, [, n]) => q + n, 0) : null;
          ans.append(h("div", { class: "q" },
            h("div", { class: "qh" }, h("b", null, name), h("span", null, goldN ? `${right} of ${A.length} match` : "not scored for this point")),
            h("div", { class: "stack" }, order.map(([v, n]) => hover(h("i", { class: goldN && goldN.includes(v) ? "ok" : "", style: `flex:${n}` }), `<b>${esc(v)}</b>${n} of ${A.length} configurations`))),
            h("p", { class: "ans", html: order.map(([v, n]) => (goldN && goldN.includes(v) ? `<b>${esc(v)} ${n}</b>` : `${esc(v)} ${n}`)).join(", ") })));
        });
        if (state.follow) {
          cfgsOf(state.follow).forEach(t => {
            const a = g.answers[t]; if (!a) return;
            ans.append(h("p", { class: "mine" }, `${cfgName(t)}: ${norm(a.material)}, ${norm(a.reflectance)}, thermal mass ${norm(a.thermal_mass)}, ${norm(a.porosity)}`));
          });
        }
      }
      root.replaceChildren(thumbs, photo, ans);
    }
    render(); subs.push(render);
  }

  // ── chart helpers ───────────────────────────────────────────────────────────────────────────────────────
  function axisX(svg, x, ticks, y0, y1, fmt, title, W) {
    ticks.forEach(t => {
      svg.append(s("line", { class: "grid", x1: x(t), x2: x(t), y1: y0, y2: y1 }), s("text", { x: x(t), y: y1 + 17, "text-anchor": "middle" }, fmt ? fmt(t) : t));
    });
    if (title) svg.append(s("text", { class: "ax", x: W, y: y1 + 38, "text-anchor": "end" }, title));
  }
  const range = (a, b, st) => { const o = []; for (let v = a; v <= b + 1e-9; v += st) o.push(Math.round(v * 1000) / 1000); return o; };

  // ── seeing vs knowing ───────────────────────────────────────────────────────────────────────────────────
  function initKnow() {
    const fig = $("#fig-know"), st = { y: "thermal", x: "material" };
    const NAME = { thermal: "Thermal mass", thermal_tex: "Thermal mass with textiles", porosity: "Porosity", material: "Material", tokens: "Output tokens per answer" };
    const defaults = ["qwen36_35b_a3b_fp8_think", "qwen36_27b_fp8", "internvl35_14b", "kimivl_a3b_instruct_freetext", "llavaov15_8b", "ovis25_9b", "molmo2_8b"];
    function render() {
      const body = sheet(fig, {
        title: `${NAME[st.y]} against ${st.x === "material" ? "material recognition" : "the length of the answer"}`,
        sub: "Each mark is one configuration. A line joins a model with reasoning off to the same model with reasoning on.",
        tools: [seg("Physics", [["thermal", "Thermal mass"], ["thermal_tex", "With textiles"], ["porosity", "Porosity"]], () => st.y, v => { st.y = v; render(); }),
                seg("Against", [["material", "Material accuracy"], ["tokens", "Output tokens"]], () => st.x, v => { st.x = v; render(); }),
                modelLegend([["", C.ink2, "Reasoning on"], ["ring", null, "Reasoning off"], ["dash", null, "Lookup baselines"]])],
        take: st.x === "tokens" ? "Closed models answer in 49 to 315 output tokens. Open-weight models with reasoning on use 431 to 3,129." : st.y === "thermal_tex"
          ? "With textiles counted, the best open-weight configuration scores 67.7% against 92.1% for the best closed model: open-weight models answer for solid fibre, not for the fabric as laid."
          : st.y === "thermal"
          ? "Two open-weight models that name materials equally well are 34 points apart on thermal mass with reasoning off, and 6 points apart with reasoning on."
          : "Every closed model scores above every open-weight configuration on porosity; the closest pair is 1.2 points apart.",
        unit: "Balanced accuracy, %, test split"
      });
      const W = cw(body, 640), H = 500, m = { l: 54, r: 26, t: 16, b: 48 };
      const svg = s("svg", { class: "chart", viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": `${NAME[st.y]} balanced accuracy against ${NAME[st.x]} for 23 configurations` });
      const yv = t => 100 * S1[t][st.y][0];
      const xv = t => (st.x === "material" ? 100 * S1[t].material[0] : S1[t].tokens);
      const ys = tags.map(yv), xs = tags.map(xv);
      const y0 = Math.floor((Math.min(...ys) - 3) / 10) * 10, y1 = 100;
      const y = lin(y0, y1, H - m.b, m.t);
      let x, xt, xf;
      if (st.x === "material") {
        const a = Math.floor((Math.min(...xs) - 2) / 5) * 5, b = Math.ceil((Math.max(...xs) + 2) / 5) * 5;
        x = lin(a, b, m.l, W - m.r); xt = range(a, b, 5); xf = null;
      } else {
        const lg = lin(Math.log10(15), Math.log10(4000), m.l, W - m.r);
        x = v => lg(Math.log10(v)); xt = [20, 50, 100, 200, 500, 1000, 2000]; xf = v => v.toLocaleString("en-US");
      }
      range(y0, y1, 10).forEach(t => svg.append(s("line", { class: "grid", x1: m.l, x2: W - m.r, y1: y(t), y2: y(t) }), s("text", { x: m.l - 8, y: y(t) + 4, "text-anchor": "end" }, t)));
      axisX(svg, x, xt, m.t, H - m.b, xf, st.x === "material" ? "Material, balanced accuracy (%)" : "Output tokens per answer (log scale)", W - m.r);
      svg.append(s("text", { class: "ax", x: m.l, y: m.t - 3 }, `${NAME[st.y]}, balanced accuracy (%)`));
      // baselines
      (st.y === "thermal_tex" ? [] : [["object", "Looked up from the object name, no photograph"], ["lookup", "Looked up from the true material"]]).forEach(([k, lab]) => {
        const v = 100 * BM.s1_base[k][st.y];
        svg.append(s("line", { x1: m.l, x2: W - m.r, y1: y(v), y2: y(v), stroke: C.ink2, "stroke-width": 1.2, "stroke-dasharray": "5 4" }),
                   s("text", { x: st.x === "material" ? m.l + 250 : W - m.r - 6, y: y(v) - 5, "text-anchor": st.x === "material" ? "start" : "end", style: "paint-order:stroke;stroke:#fff;stroke-width:4px" }, `${lab}: ${v.toFixed(1)}`));
      });
      const focus = state.follow ? tags.filter(isFollowed) : null;
      const gl = s("g"), gp = s("g"), gt = s("g");
      svg.append(gl, gp, gt);
      bases.forEach(b => {
        const cs = cfgsOf(b);
        if (cs.length === 2) gl.append(s("line", { x1: x(xv(cs[0])), y1: y(yv(cs[0])), x2: x(xv(cs[1])), y2: y(yv(cs[1])), stroke: col(cs[0]), "stroke-width": 1.6,
                                                 opacity: focus ? (isFollowed(cs[0]) ? 0.9 : 0.1) : 0.5, "data-b": b }));
      });
      const label = (t, strong) => {
        const px = x(xv(t)), py = y(yv(t)), right = px < W - 260;
        gt.append(s("text", { class: "lab", x: px + (right ? 11 : -11), y: py + 4, "text-anchor": right ? "start" : "end", "data-t": t,
                              style: `paint-order:stroke;stroke:#fff;stroke-width:4px;${strong ? "font-weight:700" : ""}` }, cfgName(t)));
      };
      tags.forEach(t => {
        const on = M[t].reasoning, c = col(t), dim = focus && !isFollowed(t);
        const dot = s("circle", { cx: x(xv(t)), cy: y(yv(t)), r: 6.5, fill: on ? c : C.paper, stroke: on ? C.paper : c, "stroke-width": on ? 1.5 : 2.6, class: dim ? "dim" : "", "data-t": t });
        gp.append(dot);
        const hit = s("circle", { class: "hit", cx: x(xv(t)), cy: y(yv(t)), r: 13 });
        hit.addEventListener("mousemove", ev => {
          tip.show(`<b>${esc(cfgName(t))}</b>${NAME[st.y]} ${yv(t).toFixed(1)}<br>Material ${p1(S1[t].material[0])}<br><span>${S1[t].tokens.toLocaleString("en-US")} output tokens per answer</span>`, ev);
          dot.setAttribute("r", 8.5);
        });
        hit.addEventListener("mouseleave", () => { tip.hide(); dot.setAttribute("r", 6.5); });
        gp.append(hit);
      });
      (focus || (st.x === "tokens" ? tags.filter(t => M[t].open && M[t].reasoning) : defaults)).forEach(t => label(t, !!focus));
      if (!focus) {
        const cl = tags.filter(t => !M[t].open), cx = Math.max(...cl.map(t => x(xv(t)))), cy = cl.reduce((q, t) => q + y(yv(t)), 0) / cl.length;
        const top = Math.min(...cl.map(t => y(yv(t)))), mid = cl.reduce((q, t) => q + x(xv(t)), 0) / cl.length;
        gt.append(st.x === "material"
          ? s("text", { class: "lab", x: cx + 14, y: cy + 4, style: `fill:${C.closed};font-weight:700` }, "Seven closed models")
          : s("text", { class: "lab", x: mid, y: top - 12, "text-anchor": "middle", style: `fill:${C.closed};font-weight:700;paint-order:stroke;stroke:#fff;stroke-width:4px` }, "Seven closed models"));
      }
      mount(body, svg);
    }
    render(); subs.push(render);
  }

  // ── knowing vs using ────────────────────────────────────────────────────────────────────────────────────
  function initUse() {
    const fig = $("#fig-use"), st = { p: "porosity", w: "alone" };
    const PROP = () => (st.p === "porosity" ? "Porosity" : "Thermal mass");
    const tools = () => [seg("Physics", [["porosity", "Porosity"], ["thermal", "Thermal mass"]], () => st.p, v => { st.p = v; render(); }),
                         seg("Material name", [["alone", "Instead of the photograph"], ["beside", "Beside the photograph"]], () => st.w, v => { st.w = v; render(); })];
    // the name added to the photograph; the name alone is marked on the same row
    function beside() {
      const rows = tags.filter(t => (S1[t].beside || {})[st.p]).map(t => ({ t, k: S1[t].beside[st.p] })).sort((a, b) => b.k.diff - a.k.diff);
      const sig = rows.filter(r => r.k.q < 0.05 && r.k.diff > 0).length;
      const all = tags.filter(t => S1[t].beside), out = all.filter(t => !S1[t].beside[st.p]).map(cfgName);
      const few = out.length ? ` ${out.join(" and ")}, answers too few points from the photograph to be drawn.` : "";
      const body = sheet(fig, {
        title: `${PROP()} on correctly named materials: the name added to the photograph`,
        sub: "The photograph stays, so only the material's name is new. The tick shows the score from the name alone.",
        tools: [...tools(), legend([["", C.open, "From the photograph"], ["ring", null, "Photograph and name"], ["tick", null, "Name alone"]])],
        take: sig ? `${sig} of ${all.length} open-weight configurations score significantly higher once the name is added (bold differences, false discovery rate 5%).${few}`
                  : `No gain survives correction for multiple tests (${all.length} open-weight configurations, false discovery rate 5%).${few}`,
        unit: "Balanced accuracy, %, clear-cut test points named correctly and answered all three ways"
      });
      const W = cw(body, 620), rh = 25, m = { l: W < 800 ? 232 : 272, r: 70, t: 8, b: 44 }, H = m.t + m.b + rows.length * rh;
      const svg = s("svg", { class: "chart", viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Balanced accuracy from the photograph, from the photograph with the material name, and from the name alone, for each open-weight configuration" });
      const a = Math.floor(100 * Math.min(...rows.flatMap(r => [r.k.photo, r.k.both, r.k.name])) / 10) * 10, x = lin(a, 100, m.l, W - m.r);
      axisX(svg, x, range(a, 100, 10), m.t, H - m.b, null, "Balanced accuracy (%)", W - m.r);
      svg.append(s("text", { class: "ax", x: W - m.r + 12, y: H - m.b + 38 }, "Gain"));
      rows.forEach((r, i) => {
        const yy = m.t + i * rh + rh / 2, c = col(r.t), dim = state.follow && !isFollowed(r.t), strong = r.k.q < 0.05;
        svg.append(s("g", { class: dim ? "dim" : "" },
          rowName(r.t, m.l - 12, yy, cfgName(r.t)),
          s("line", { x1: x(100 * r.k.photo), x2: x(100 * r.k.both), y1: yy, y2: yy, stroke: c, "stroke-width": strong ? 3 : 1.5, opacity: strong ? 0.9 : 0.55 }),
          s("line", { x1: x(100 * r.k.name), x2: x(100 * r.k.name), y1: yy - 8, y2: yy + 8, stroke: C.ink, "stroke-width": 2 }),
          s("circle", { cx: x(100 * r.k.both), cy: yy, r: 5.5, fill: C.paper, stroke: c, "stroke-width": 2.4 }),
          s("circle", { cx: x(100 * r.k.photo), cy: yy, r: 6, fill: c, stroke: C.paper, "stroke-width": 1.5 }),
          s("text", { x: W - m.r + 12, y: yy + 4, style: strong ? `font-weight:800;fill:${C.ink}` : "" }, (r.k.diff >= 0 ? "+" : "\u2212") + Math.abs(100 * r.k.diff).toFixed(1))),
          hover(s("rect", { class: "hit", x: 0, y: yy - rh / 2, width: W, height: rh }),
            `<b>${esc(cfgName(r.t))}</b>From the photograph ${p1(r.k.photo)}<br>Photograph and name ${p1(r.k.both)}<br>Name alone ${p1(r.k.name)}<br><span>${r.k.n} points; 95% interval of the gain ${(100 * r.k.lo).toFixed(1)} to ${(100 * r.k.hi).toFixed(1)}</span>`));
      });
      mount(body, svg);
    }
    function render() {
      if (st.w === "beside") return beside();
      const rows = tags.filter(t => S1[t].kvu[st.p]).map(t => ({ t, k: S1[t].kvu[st.p] })).sort((a, b) => b.k.diff - a.k.diff);
      const sig = rows.filter(r => r.k.q != null && r.k.q < 0.05 && r.k.diff > 0).length;
      const body = sheet(fig, {
        title: `${st.p === "porosity" ? "Porosity" : "Thermal mass"} on correctly named materials: from the photograph, and from the material's name`,
        sub: "The wider the gap, the more of the model's own knowledge goes unused when it has to read the material from the image.",
        tools: [...tools(),
                modelLegend([["", C.ink2, "From the photograph"], ["ring", null, "Material named in text"]])],
        take: `${sig} of ${rows.length} configurations score significantly higher from the name than from the photograph (bold differences, false discovery rate 5%).`,
        unit: "Balanced accuracy, %, clear-cut test points the configuration named correctly"
      });
      const W = cw(body, 620), rh = 23, m = { l: W < 800 ? 232 : 272, r: 70, t: 8, b: 44 }, H = m.t + m.b + rows.length * rh;
      const svg = s("svg", { class: "chart", viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Dumbbell chart of balanced accuracy from the photograph and from the material name for each configuration" });
      const vals = rows.flatMap(r => [r.k.photo, r.k.given]);
      const a = Math.floor(100 * Math.min(...vals) / 10) * 10;
      const x = lin(a, 100, m.l, W - m.r);
      axisX(svg, x, range(a, 100, 10), m.t, H - m.b, null, "Balanced accuracy (%)", W - m.r);
      svg.append(s("text", { class: "ax", x: W - m.r + 12, y: H - m.b + 38 }, "Gain"));
      rows.forEach((r, i) => {
        const yy = m.t + i * rh + rh / 2, c = col(r.t), dim = state.follow && !isFollowed(r.t);
        const strong = r.k.q != null && r.k.q < 0.05;
        const g = s("g", { class: dim ? "dim" : "" },
          rowName(r.t, m.l - 12, yy, cfgName(r.t)),
          s("line", { x1: x(100 * r.k.photo), x2: x(100 * r.k.given), y1: yy, y2: yy, stroke: c, "stroke-width": strong ? 3 : 1.5, opacity: strong ? 0.9 : 0.55 }),
          s("circle", { cx: x(100 * r.k.given), cy: yy, r: 5.5, fill: C.paper, stroke: c, "stroke-width": 2.4 }),
          s("circle", { cx: x(100 * r.k.photo), cy: yy, r: 6, fill: c, stroke: C.paper, "stroke-width": 1.5 }),
          s("text", { x: W - m.r + 12, y: yy + 4, style: strong ? `font-weight:800;fill:${C.ink}` : "" }, (r.k.diff >= 0 ? "+" : "\u2212") + Math.abs(100 * r.k.diff).toFixed(1)));
        const hit = s("rect", { class: "hit", x: 0, y: yy - rh / 2, width: W, height: rh });
        hover(hit, `<b>${esc(cfgName(r.t))}</b>From the photograph ${p1(r.k.photo)}<br>Material named in text ${p1(r.k.given)}<br><span>${r.k.n} points; 95% interval of the gain ${(100 * r.k.lo).toFixed(1)} to ${(100 * r.k.hi).toFixed(1)}</span>`);
        svg.append(g, hit);
      });
      mount(body, svg);
    }
    render(); subs.push(render);
  }

  // ── rows with a value, an interval and reference lines ─────────────────────────────────────────────────
  function dotRows(svg, rows, { W, m, rh, dom, refs, title }) {
    const H = m.t + m.b + rows.length * rh, x = lin(dom[0], dom[1], m.l, W - m.r);
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    axisX(svg, x, range(dom[0], dom[1], dom[2] || 10), m.t, H - m.b, null, title, W - m.r);
    (refs || []).forEach(([v, lab]) => {
      svg.append(s("line", { x1: x(v), x2: x(v), y1: m.t - 4, y2: H - m.b, stroke: C.ink, "stroke-width": 1.4, "stroke-dasharray": "5 4" }),
                 s("text", { class: "lab", x: x(v) + 6, y: H - m.b - 6, style: "paint-order:stroke;stroke:#fff;stroke-width:4px" }, lab));
    });
    rows.forEach((r, i) => {
      const yy = m.t + i * rh + rh / 2, dim = state.follow && r.t && !isFollowed(r.t), human = !r.t;
      const c = human ? C.ink : col(r.t);
      const g = s("g", { class: dim ? "dim" : "" }, rowName(r.t, m.l - 12, yy, r.name));
      if (r.v[1] != null) g.append(s("line", { x1: x(Math.max(dom[0], 100 * r.v[1])), x2: x(Math.min(dom[1], 100 * r.v[2])), y1: yy, y2: yy, stroke: c, "stroke-width": 2, opacity: 0.45 }));
      g.append(human ? s("rect", { x: x(100 * r.v[0]) - 5.5, y: yy - 5.5, width: 11, height: 11, fill: c, transform: `rotate(45 ${x(100 * r.v[0])} ${yy})` })
                     : s("circle", { cx: x(100 * r.v[0]), cy: yy, r: 6, fill: c, stroke: C.paper, "stroke-width": 1.5 }));
      g.append(s("text", { x: W - m.r + 12, y: yy + 4, style: `fill:${C.ink};font-weight:600` }, p1(r.v[0])));
      const hit = s("rect", { class: "hit", x: 0, y: yy - rh / 2, width: W, height: rh });
      hover(hit, `<b>${esc(r.name)}</b>${p1(r.v[0])}${r.v[1] != null ? `<br><span>95% interval ${p1(r.v[1])} to ${p1(r.v[2])}, buildings resampled</span>` : ""}`);
      svg.append(g, hit);
    });
  }

  function initDoor() {
    const fig = $("#fig-door"), st = { set: "exposure" };
    const SETS = { exposure: ["Cases the ray test confirms", "exposure"], exposure_all: ["All labelled cases", "exposure_all"],
                   rule_wrong: ["Cases the rule gets wrong", "rule_wrong"], humans: ["With two further annotators", null] };
    function render() {
      let rows, refs = [], take;
      if (st.set === "humans") {
        const Hh = BM.humans["Exposure, cases the ray test confirms"];
        rows = Object.entries(Hh.models).filter(([t]) => M[t]).map(([t, v]) => ({ t, name: s2name(t), v }));
        rows.push({ name: "Second annotator", v: Hh.A2 }, { name: "Third annotator", v: Hh.A3 });
        take = "On the walks that all three annotators labelled, the closed models score in the same range as the two further annotators.";
      } else {
        rows = s2tags.map(t => ({ t, name: s2name(t), v: S2[t][st.set] }));
        const rule = 100 * BM.s2_base.shortcut[st.set];
        refs = [[rule, st.set === "rule_wrong" ? "The rule scores 0 here" : `Photo-free rule: ${rule.toFixed(1)}`]];
        take = st.set === "rule_wrong"
          ? "These are the cases that need the photographs: a sunlit surface indoors, or a sheltered one outdoors."
          : "Every closed model is right of the rule; four open-weight models are left of it by 18 points or more.";
      }
      rows.sort((a, b) => b.v[0] - a.v[0]);
      const body = sheet(fig, {
        title: "Do sun and rain reach each surface?",
        sub: "Each model's score with its 95% interval, against the rule that says outdoor surfaces are reached and indoor ones are not.",
        tools: [seg("Cases", Object.entries(SETS).map(([k, v]) => [k, v[0]]), () => st.set, v => { st.set = v; render(); }),
                modelLegend(st.set === "humans" ? [["bar", C.ink, "Annotator"]] : [["dash", null, "Photo-free rule"]])],
        take, unit: "Balanced accuracy, %, test split"
      });
      const lo = Math.min(...rows.map(r => 100 * (r.v[1] != null ? r.v[1] : r.v[0])), ...(refs.length ? [refs[0][0]] : []));
      const svg = s("svg", { class: "chart", role: "img", "aria-label": "Exposure balanced accuracy per model with intervals" });
      dotRows(svg, rows, { W: cw(body, 560), m: { l: cw(body, 560) < 800 ? 172 : 240, r: 60, t: 12, b: 44 }, rh: 25, dom: [Math.max(0, Math.floor((lo - 2) / 10) * 10), 100], refs, title: "Balanced accuracy (%)" });
      mount(body, svg);
    }
    render(); subs.push(render);
  }

  // ── heating: about the same; own ordering ───────────────────────────────────────────────────────────────
  function initApply() {
    function tie() {
      const rows = s2tags.filter(t => S2[t].tie).map(t => ({ t, k: S2[t].tie })).sort((a, b) => (b.k.one - b.k.two) - (a.k.one - a.k.two));
      const body = sheet($("#fig-tie"), {
        title: "\u201CAbout the same\u201D where the ranges overlap",
        sub: "Share of such pairs answered \u201Cabout the same\u201D, the reference answer.",
        tools: [legend([["", C.ink2, "Two surfaces of one material"], ["ring", null, "Two different materials"]])],
        take: "Models recognise a tie when the material repeats, not when two materials have overlapping ranges.",
        unit: "Share of pairs, %"
      });
      const W = cw(body, 400), rh = 24, m = { l: 170, r: 20, t: 8, b: 42 }, H = m.t + m.b + rows.length * rh;
      const svg = s("svg", { class: "chart", viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Share of near-tie pairs answered about the same, for one material and for two materials" });
      const x = lin(0, 100, m.l, W - m.r);
      axisX(svg, x, range(0, 100, 20), m.t, H - m.b, null, "Answered \u201Cabout the same\u201D (%)", W - m.r);
      rows.forEach((r, i) => {
        const yy = m.t + i * rh + rh / 2, c = col(r.t), dim = state.follow && !isFollowed(r.t);
        svg.append(s("g", { class: dim ? "dim" : "" },
          rowName(r.t, m.l - 10, yy, s2name(r.t)),
          s("line", { x1: x(100 * r.k.two), x2: x(100 * r.k.one), y1: yy, y2: yy, stroke: c, "stroke-width": 1.6, opacity: 0.6 }),
          s("circle", { cx: x(100 * r.k.two), cy: yy, r: 5.5, fill: C.paper, stroke: c, "stroke-width": 2.4 }),
          s("circle", { cx: x(100 * r.k.one), cy: yy, r: 6, fill: c, stroke: C.paper, "stroke-width": 1.5 })),
          hover(s("rect", { class: "hit", x: 0, y: yy - rh / 2, width: W, height: rh }),
            `<b>${esc(s2name(r.t))}</b>One material: ${p1(r.k.one)}% of ${r.k.n_one} answers<br>Two materials: ${p1(r.k.two)}% of ${r.k.n_two} answers`));
      });
      mount(body, svg);
    }
    function own() {
      const rows = s2tags.filter(t => S2[t].own).map(t => ({ t, k: S2[t].own })).sort((a, b) => b.k.own - a.k.own);
      const body = sheet($("#fig-own"), {
        title: "Heating answers set against the model's own bands",
        sub: "Pairs where the model's Stage 1 thermal-mass bands differ.",
        tools: [legend([["bar", C.ink, "Follows its own bands"], ["bar", "#a9b4bf", "About the same"], ["bar ring", null, "Opposite order"]])],
        take: "Closed models carry their Stage 1 answer into the heating question; four open-weight models often do not.",
        unit: "Share of pairs, %"
      });
      const W = cw(body, 400), rh = 24, m = { l: 170, r: 20, t: 8, b: 42 }, H = m.t + m.b + rows.length * rh;
      const svg = s("svg", { class: "chart", viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Stacked bars: share of pairs ordered by the model's own bands, answered about the same, or in the opposite order" });
      const x = lin(0, 100, m.l, W - m.r);
      axisX(svg, x, range(0, 100, 20), m.t, H - m.b, null, "Share of pairs (%)", W - m.r);
      rows.forEach((r, i) => {
        const yy = m.t + i * rh + 4, bh = rh - 8, dim = state.follow && !isFollowed(r.t);
        const a = 100 * r.k.own, b = 100 * r.k.same, c = 100 * r.k.opp;
        const g = s("g", { class: dim ? "dim" : "" },
          rowName(r.t, m.l - 10, yy + bh / 2, s2name(r.t)),
          s("rect", { x: x(0), y: yy, width: Math.max(0, x(a) - x(0) - 1), height: bh, fill: C.ink }),
          s("rect", { x: x(a) + 1, y: yy, width: Math.max(0, x(a + b) - x(a) - 2), height: bh, fill: "#a9b4bf" }),
          s("rect", { x: x(a + b) + 1.5, y: yy + 0.75, width: Math.max(0, x(a + b + c) - x(a + b) - 2.5), height: bh - 1.5, fill: C.paper, stroke: C.ink, "stroke-width": 1.5 }),
          a > 14 ? s("text", { x: x(0) + 6, y: yy + bh / 2 + 4, style: "fill:#fff;font-weight:600" }, a.toFixed(0)) : null);
        svg.append(g, hover(s("rect", { class: "hit", x: 0, y: yy - 4, width: W, height: rh }),
          `<b>${esc(s2name(r.t))}</b>Follows its own bands ${a.toFixed(1)}%<br>About the same ${b.toFixed(1)}%<br>Opposite order ${c.toFixed(1)}%`));
      });
      mount(body, svg);
    }
    // the rule stated in the question: five measures side by side, one labelled row per model
    function rule() {
      const rows = s2tags.filter(t => S2[t].rule).map(t => ({ t, k: S2[t].rule }));
      const PANELS = [["two", "Near ties, two materials", "Answered \u201Cabout the same\u201D"], ["one", "Near ties, one material", "Answered \u201Cabout the same\u201D"],
                      ["clear", "Clear pairs in the sun", "Answered right"], ["dark", "Clear pairs after dark", "Answered right"], ["all", "All pairs in the sun", "Answered right"]];
      const lost = rows.filter(r => r.k.clear[1] < r.k.clear[0]).length;
      const body = sheet($("#fig-rule"), {
        title: "The same questions with the rule stated",
        sub: "The question now says that \u201Cabout the same\u201D applies when the published ranges of the two materials overlap.",
        tools: [legend([...(rows.some(r => !M[r.t].open) ? [["", C.closed, "Closed"]] : []), ["", C.open, "Open-weight"], ["tick", null, "As asked"], ["", C.ink2, "With the rule stated"]])],
        take: `Every model says \u201Cabout the same\u201D more often for two materials, and ${lost === rows.length ? "every one" : `${lost} of ${rows.length}`} is right on fewer clear pairs: the rule changes how readily a model calls a tie more than how well it finds one.`,
        unit: "Near ties: share of answers, %. Pairs right: balanced accuracy, %"
      });
      const W = cw(body, 300), k = W >= 1000 ? 5 : W >= 620 ? 3 : 1, nl = W < 620 ? 142 : 176, rh = 26, top = 46, bot = 34, gap = 22, right = 30;
      const pw = (W - nl - gap * (k - 1)) / k, bh = top + rows.length * rh + bot, H = Math.ceil(PANELS.length / k) * bh;
      const svg = s("svg", { class: "chart", viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Answers to the heating questions as asked and with the rule stated, for each model" });
      PANELS.forEach(([key, name, sub], p) => {
        const c0 = p % k, y0 = Math.floor(p / k) * bh, x0 = nl + c0 * (pw + gap), x = lin(0, 100, x0 + 6, x0 + pw - right);
        svg.append(s("text", { class: "lab", x: x0 + 6, y: y0 + 16, style: "font-weight:700" }, name), s("text", { class: "ax", x: x0 + 6, y: y0 + 32 }, sub));
        axisX(svg, x, [0, 50, 100], y0 + top, y0 + top + rows.length * rh, null, null, x0 + pw - right);
        rows.forEach((r, i) => {
          const yy = y0 + top + i * rh + rh / 2, c = col(r.t), [a, b] = r.k[key], dim = state.follow && !isFollowed(r.t);
          svg.append(s("g", { class: dim ? "dim" : "" }, c0 === 0 ? rowName(r.t, nl - 8, yy, s2name(r.t)) : [],
            s("line", { x1: x(100 * a), x2: x(100 * b), y1: yy, y2: yy, stroke: c, "stroke-width": 2.4, opacity: 0.55 }),
            s("line", { x1: x(100 * a), x2: x(100 * a), y1: yy - 10, y2: yy + 10, stroke: C.ink, "stroke-width": 2 }),
            s("circle", { cx: x(100 * b), cy: yy, r: 5.5, fill: c, stroke: C.paper, "stroke-width": 1.5 }),
            s("text", { x: x0 + pw, y: yy + 4, "text-anchor": "end", style: `fill:${C.ink};font-weight:600` }, (100 * b).toFixed(0))),
            hover(s("rect", { class: "hit", x: c0 === 0 ? 0 : x0, y: yy - rh / 2, width: c0 === 0 ? x0 + pw : pw, height: rh }),
              `<b>${esc(s2name(r.t))}</b>${name}. ${sub}<br>As asked ${p1(a)}<br>With the rule stated ${p1(b)}`));
        });
      });
      mount(body, svg);
    }
    const both = () => { tie(); own(); rule(); };
    both(); subs.push(both);
  }

  // ── memory ──────────────────────────────────────────────────────────────────────────────────────────────
  function initMemory() {
    const fig = $("#fig-memory");
    const CTX = [["M0", "All twelve photographs"], ["M_full", "Photographs seen so far"], ["M_note", "Its own notes"], ["M_oracle", "Accurate notes"]];
    let hot = null;
    function render() {
      const body = sheet(fig, {
        title: "Naming a surface that is out of view, by what the model is given",
        sub: "One line per model. Point at a line to read it.",
        tools: [modelLegend()],
        take: "For the open-weight models and Claude Sonnet the drop is at the third column: their notes hold less than they saw. Accurate notes lift every model but one to 92% or more.",
        unit: "Surface type, balanced accuracy, %, test split"
      });
      const W = cw(body, 520), H = 420, m = { l: 44, r: 168, t: 16, b: 44 };
      const svg = s("svg", { class: "chart", viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Line chart of out-of-view surface type accuracy under four memory conditions for 14 models" });
      const lo = Math.floor(Math.min(...s2tags.flatMap(t => CTX.map(([k]) => 100 * S2[t].memory[k][0]))) / 10) * 10;
      const y = lin(lo, 100, H - m.b, m.t), x = i => m.l + 30 + i * (W - m.l - m.r - 60) / (CTX.length - 1);
      range(lo, 100, 10).forEach(t => svg.append(s("line", { class: "grid", x1: m.l, x2: W - m.r, y1: y(t), y2: y(t) }), s("text", { x: m.l - 8, y: y(t) + 4, "text-anchor": "end" }, t)));
      CTX.forEach(([, lab], i) => svg.append(s("line", { class: "grid", x1: x(i), x2: x(i), y1: m.t, y2: H - m.b }), s("text", { class: "lab", x: x(i), y: H - m.b + 19, "text-anchor": "middle" }, lab)));
      const focus = hot || (state.follow ? s2tags.find(isFollowed) : null);
      const draw = (t, top) => {
        const pts = CTX.map(([k], i) => [x(i), y(100 * S2[t].memory[k][0])]);
        const d = "M" + pts.map(p => p.join(",")).join(" L");
        const on = focus === t, dim = focus && !on;
        const g = s("g", { class: dim ? "dim" : "" }, s("path", { d, fill: "none", stroke: col(t), "stroke-width": on ? 3.2 : 1.8, "stroke-linejoin": "round", opacity: on ? 1 : 0.75 }),
          pts.map(p => s("circle", { cx: p[0], cy: p[1], r: on ? 5 : 3.2, fill: col(t), stroke: C.paper, "stroke-width": 1.2 })));
        if (on) {
          g.append(sico(t, pts[3][0] + 18, pts[3][1], 15), s("text", { class: "lab", x: pts[3][0] + 30, y: pts[3][1] + 4, style: "font-weight:700" }, s2name(t)));
          pts.forEach((p, i) => g.append(s("text", { x: p[0], y: p[1] - 10, "text-anchor": "middle", style: `fill:${C.ink};font-weight:700;paint-order:stroke;stroke:#fff;stroke-width:4px` }, p1(S2[t].memory[CTX[i][0]][0]))));
        }
        const hit = s("path", { d, fill: "none", stroke: "transparent", "stroke-width": 14, style: "cursor:default" });
        hit.addEventListener("mouseenter", () => { if (hot !== t) { hot = t; render(); } });
        (top ? svg : svg).append(g, hit);
      };
      s2tags.filter(t => t !== focus).forEach(t => draw(t));
      if (focus) draw(focus, true);
      svg.addEventListener("mouseleave", () => { if (hot) { hot = null; render(); } });
      mount(body, svg);
    }
    render(); subs.push(render);

    function reason() {
    const R = BM.reasoning;
    const rows = [["Physical questions", R.physics], ["What passes the door", R.passage], ["Perceptual questions", R.perception]];
    const body = sheet($("#fig-reason"), {
      title: "Where reasoning helps",
      sub: "Reasoning on minus reasoning off, pooled over six open-weight models.",
      take: "Reasoning adds more than four times as much on physical questions as on perceptual ones.",
      unit: "Points of balanced accuracy"
    });
    const W = cw(body, 300), rh = 64, m = { l: 14, r: 64, t: 10, b: 40 }, H = m.t + m.b + rows.length * rh;
    const svg = s("svg", { class: "chart", viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Gain from reasoning by kind of question" });
    const x = lin(0, 30, m.l, W - m.r);
    axisX(svg, x, range(0, 30, 10), m.t, H - m.b, v => "+" + v, "Gain (points)", W - m.r);
    rows.forEach(([name, v], i) => {
      const yy = m.t + i * rh + 24;
      svg.append(s("text", { class: "lab", x: m.l, y: yy - 7, style: "font-size:13.5px" }, name),
        s("rect", { x: x(0), y: yy, width: x(100 * v[0]) - x(0), height: 20, fill: C.open, rx: 0 }),
        s("line", { x1: x(100 * v[1]), x2: x(100 * v[2]), y1: yy + 10, y2: yy + 10, stroke: C.ink, "stroke-width": 1.6 }),
        s("text", { x: x(100 * v[2]) + 8, y: yy + 15, style: `fill:${C.ink};font-weight:700;font-size:14px` }, "+" + (100 * v[0]).toFixed(1)),
        hover(s("rect", { class: "hit", x: 0, y: yy - 22, width: W, height: rh }), `<b>${name}</b>+${(100 * v[0]).toFixed(1)} points<br><span>95% interval +${(100 * v[1]).toFixed(1)} to +${(100 * v[2]).toFixed(1)}</span>`));
    });
    mount(body, svg);
    }
    reason(); resizers.push(reason);
  }

  // ── catalogue ───────────────────────────────────────────────────────────────────────────────────────────
  function initCatalogue() {
    const fig = $("#fig-cat");
    function render() {
    const PC = { "porous": "#13866a", "semi-porous": "#79c2ad", "non-porous": "#9aa6b2" };
    const body = sheet(fig, {
      title: "Published heat-capacity range of every catalogue material",
      sub: "One bar per material, grouped by family. Point at a bar for its name.",
      tools: [legend([["bar", PC.porous, "Porous"], ["bar", PC["semi-porous"], "Semi-porous"], ["bar", PC["non-porous"], "Non-porous"], ["dash", null, "Band cut-offs"]])],
      take: "Textiles and metals each sit inside one band. Brick, concrete, glass and stone straddle the upper cut-off, so their points are scored only where the whole range allows.",
      unit: "Volumetric heat capacity, MJ m\u207B\u00B3 K\u207B\u00B9"
    });
    const groups = {};
    BM.catalogue.forEach(c => (groups[c.group] = groups[c.group] || []).push(c));
    const med = a => { const v = a.map(c => c.pt).sort((p, q) => p - q); return v[Math.floor(v.length / 2)]; };
    const order = Object.entries(groups).sort((a, b) => med(a[1]) - med(b[1]));
    const W = cw(body, 680), m = { l: W < 800 ? 170 : 210, r: 24, t: 30, b: 44 }, bar = 5, gap = 12;
    let H = m.t;
    const lanes = order.map(([g, list]) => { const y0 = H; H += list.length * bar + gap; return { g, list: list.sort((a, b) => a.pt - b.pt), y0 }; });
    H += m.b - gap + 4;
    const svg = s("svg", { class: "chart", viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Range chart of volumetric heat capacity for 107 catalogue materials in 15 families" });
    const x = lin(0, 4.4, m.l, W - m.r), [c1, c2] = BM.cutoffs;
    [[0, c1, "Low"], [c1, c2, "Medium"], [c2, 4.4, "High"]].forEach(([a, b, lab], i) => {
      svg.append(s("rect", { x: x(a), y: m.t - 8, width: x(b) - x(a), height: H - m.b - m.t + 12, fill: i === 1 ? "#f0f3f6" : C.paper }),
                 s("text", { class: "ax", x: (x(a) + x(b)) / 2, y: 14, "text-anchor": "middle" }, lab + " thermal mass"));
    });
    axisX(svg, x, range(0, 4, 0.5), m.t - 8, H - m.b + 4, v => v.toFixed(1), "MJ m\u207B\u00B3 K\u207B\u00B9", W - m.r);
    [c1, c2].forEach(c => svg.append(s("line", { x1: x(c), x2: x(c), y1: m.t - 8, y2: H - m.b + 4, stroke: C.ink, "stroke-width": 1.3, "stroke-dasharray": "5 4" }),
                                     s("text", { class: "lab", x: x(c) + 5, y: H - m.b - 2 }, c.toFixed(2))));
    lanes.forEach(L => {
      svg.append(s("text", { class: "lab", x: m.l - 14, y: L.y0 + L.list.length * bar / 2 + 4, "text-anchor": "end" }, L.g),
                 s("line", { class: "grid", x1: m.l, x2: W - m.r, y1: L.y0 - gap / 2, y2: L.y0 - gap / 2 }));
      L.list.forEach((c, i) => {
        const yy = L.y0 + i * bar + bar / 2;
        const r = s("line", { x1: x(c.lo), x2: Math.max(x(c.hi), x(c.lo) + 4), y1: yy, y2: yy, stroke: PC[c.porosity] || C.ink3, "stroke-width": 3.4, "stroke-linecap": "butt" });
        const hit = s("rect", { class: "hit", x: m.l, y: yy - bar / 2, width: W - m.l - m.r, height: bar });
        hit.addEventListener("mousemove", ev => { r.setAttribute("stroke-width", 5); r.setAttribute("stroke", C.ink);
          tip.show(`<b>${esc(cap(c.name))}</b>${c.lo.toFixed(2)} to ${c.hi.toFixed(2)} MJ m\u207B\u00B3 K\u207B\u00B9<br>${c.porosity}<br><span>Accepted thermal mass: ${c.bands.join(" or ")}</span>`, ev); });
        hit.addEventListener("mouseleave", () => { r.setAttribute("stroke-width", 3.4); r.setAttribute("stroke", PC[c.porosity] || C.ink3); tip.hide(); });
        svg.append(r, hit);
      });
    });
    mount(body, svg);
    }
    render(); resizers.push(render);
  }

  // ── page chrome ─────────────────────────────────────────────────────────────────────────────────────────
  function initChrome() {
    $("#copy").addEventListener("click", ev => {
      const done = () => { ev.target.textContent = "Copied"; setTimeout(() => (ev.target.textContent = "Copy BibTeX"), 1600); };
      if (navigator.clipboard) navigator.clipboard.writeText($("#bib").textContent).then(done, () => {}); 
    });
    const links = [...document.querySelectorAll(".bar-nav a")];
    const map = { walk: "#walk", chain: "#chain", explore: "#explore", know: "#results", use: "#results", door: "#results", apply: "#results", memory: "#results", people: "#results", materials: "#results", settings: "#settings", catalogue: "#catalogue" };
    if ("IntersectionObserver" in window) {
      const io = new IntersectionObserver(es => es.forEach(e => {
        if (e.isIntersecting) links.forEach(a => a.classList.toggle("on", a.getAttribute("href") === map[e.target.id]));
      }), { rootMargin: "-45% 0px -50% 0px" });
      Object.keys(map).forEach(id => { const n = document.getElementById(id); if (n) io.observe(n); });
    }
  }

  let rt = null, lastW = innerWidth;
  addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { if (innerWidth !== lastW) { lastW = innerWidth; subs.concat(resizers).forEach(fn => fn()); } }, 160); });
  initFollow(); initHeader(); initWalk(); initChain(); initPoints(); initKnow(); initUse(); initDoor(); initApply(); initMemory(); initCatalogue();
  window.BMUI = { BM, M, S1, S2, C, h, s, $, p1, lin, esc, cap, tags, bases, cfgsOf, baseName, cfgName, col, s2tags, s2name, state, subs, resizers,
                  isFollowed, setFollow, tip, hover, seg, legend, sheet, cw, mount, modelLegend, axisX, range, ico, sico, rowName, iconOf };
  window.BMChrome = initChrome;
})();
