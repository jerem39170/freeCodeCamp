// Programme TV : TNT et Canal+. Une tâche quotidienne écrit data.json.
// "shows" : "minute titre|minute titre|...", minutes depuis "midnight". Un titre vide est un trou.
const FULL = { maxWidth: "infinity", maxHeight: "infinity" };
const LEFT = { textAlign: "leading", maxWidth: "infinity", frameAlign: "leading" };
const ground = { light: "#FFC79B", dark: "#3C1E01" }, well = { light: "#FFB06E", dark: "#512A01" }, ink = { light: "#321800", dark: "#FEEFE3" };
const gray = { light: "#321800BF", dark: "#FEEFE3B8" }, accent = { light: "#6B3900", dark: "#FFB578" };
const root = { containerBackground: { linear: [ground, ground] }, tint: accent, color: ink, design: "rounded", lineGap: 3, padding: 4, ...FULL };
const settingsOf = ctx => ctx.settings ?? Object.fromEntries(Object.entries(widget.settings).map(([key, s]) => [key, s.default]));
const t = (s, font, weight, o = {}) => Text(String(s), { font, weight, color: ink, lineLimit: 1, ...o });
const second = (s, font = 13, o = {}) => t(s, font, "regular", { color: gray, ...LEFT, ...o });
const MIN = 60000;
// Les chaînes Canal+ n'ont pas de numéro commun à toutes les box : une icône prend la place du numéro.
const ICONS = { "Canal+": "star", "Cinéma": "film-slate", "Grand Écran": "monitor-play", "Box Office": "ticket", "Sport": "trophy", "Sport 360": "medal", "Foot": "soccer-ball", "Docs": "globe", "Kids": "smiley" };

const clean = list => (Array.isArray(list) ? list : []).filter(r => r && typeof r.shows === "string" && r.name).slice(0, 38)
  .map(r => ({ number: String(r.number ?? ""), name: String(r.name), shows: r.shows }));
const parse = shows => shows.split("|").map(x => { const i = x.indexOf(" "); return { at: parseInt(x, 10), title: i < 0 ? "" : x.slice(i + 1).trim() }; }).filter(x => Number.isFinite(x.at));
// L'émission d'une chaîne à une minute donnée, et la suivante.
const slot = (row, minute) => {
  const all = parse(row.shows), i = all.findLastIndex(x => x.at <= minute), cur = i >= 0 && all[i].title && all[i + 1] ? { ...all[i], end: all[i + 1].at } : null;
  const next = all.find(x => x.at > minute && x.title);
  return cur || next ? { row, cur, next } : null;
};
const viewOf = ctx => {
  const s = ctx.state, mine = s.guide && s.pickedFor === s.guide.at;   // un choix vaut pour le programme du jour
  return { canal: mine && s.bouquet ? s.bouquet === "canal" : settingsOf(ctx).defaultView === "Canal+", tonight: !!(mine && s.tonight) };
};

widget = {
  layout: 2,
  settings: { defaultView: { title: "Chaînes au départ", type: "list", choices: ["TNT", "Canal+"], default: "TNT" } },
  initialState: { guide: null, bouquet: null, tonight: false, pickedFor: null },
  refreshMinutes: 60,
  leftOut: { small: ["bouquet", "moment"], medium: ["moment"] },
  async load(ctx) {
    const d = storage.get("data", null);
    if (!d || typeof d !== "object" || !Number.isFinite(Date.parse(d.midnight))) return;
    ctx.state.guide = { at: String(d.at), midnight: d.midnight, prime: d.prime, tnt: clean(d.tnt), canal: clean(d.canal) };
  },
  timeline(ctx) {
    const [every, n] = { small: [30, 5], extraWide: [30, 5], extraLarge: [20, 7] }[ctx.family] || [15, 9];   // plus de 2 h d'avance, sans trop de mémoire
    const step = every * MIN, first = Math.ceil((ctx.now + 1) / step) * step;
    const list = Array.from({ length: n }, (_, i) => ({ at: first + i * step, state: {} })), made = Date.parse(ctx.state.guide?.at);
    if (made + 49 * 60 * MIN > first + n * step) list.push({ at: made + 49 * 60 * MIN, state: {} });
    return list;
  },
  actions: {
    async bouquet(ctx, { to }) { const v = viewOf(ctx); Object.assign(ctx.state, { bouquet: to, tonight: v.tonight, pickedFor: ctx.state.guide?.at ?? null }); },
    async moment(ctx, { to }) { const v = viewOf(ctx); Object.assign(ctx.state, { bouquet: v.canal ? "canal" : "tnt", tonight: to === "soir", pickedFor: ctx.state.guide?.at ?? null }); },
  },
  extraWide: ctx => widget.render(ctx),
  render(ctx) {
    const f = ctx.family, H = ctx.height, small = f === "small", medium = f === "medium", xl = f === "extraLarge", wide = f === "extraWide";
    const g = ctx.state.guide, view = viewOf(ctx), base0 = g ? Date.parse(g.midnight) : 0;
    const clock = m => new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: ctx.timeZone }).format(new Date(base0 + m * MIN));
    const nowMin = (ctx.now - base0) / MIN, primeMin = g && Number.isFinite(Date.parse(g.prime)) ? (Date.parse(g.prime) - base0) / MIN : 1290;
    const source = g ? (view.canal ? g.canal : g.tnt) : [];
    const slots = (tonight, from = source) => from.map(r => slot(r, tonight ? primeMin : nowMin)).filter(Boolean);
    const base = { ...root, spacing: 0, align: "leading" };

    // Le motif : la touche de télécommande, avec le numéro de la chaîne.
    const key = (r, size, font) => ZStack({ width: size, height: size, background: well, cornerRadius: 10 },
      r.number ? t(r.number, font, "bold") : Icon(ICONS[r.icon || r.name] || "broadcast", { font: small || wide ? 17 : 20, color: ink }));
    const bar = (s, h = 4) => { const v = s.cur ? Math.min(1, Math.max(0, (nowMin - s.cur.at) / (s.cur.end - s.cur.at))) : 0;
      return Progress({ value: v, total: 1, tint: accent, maxWidth: "infinity", height: h, accentable: true }); };
    const title = s => (s.cur || s.next).title;
    const when = (s, tonight) => !s.cur ? "dès " + clock(s.next.at) : tonight ? clock(s.cur.at) + " – " + clock(s.cur.end) : "fin " + clock(s.cur.end);

    const pill = (label, on, action, to, width) => Button({ action, args: { to } }, t(label, 13, "semibold", { color: on ? ground : ink, width, height: 36, background: on ? ink : ground, clip: "capsule", border: { color: on ? ink : { color: ink, opacity: 0.3 }, width: 1 } }));
    const bouquets = [pill("TNT", !view.canal, "bouquet", "tnt", 50), pill("Canal+", view.canal, "bouquet", "canal", 68)];
    const moments = [pill("Maintenant", !view.tonight, "moment", "direct", 94), pill("Ce soir", view.tonight, "moment", "soir", 74)];

    const empty = VStack({ align: "leading", spacing: 6, ...FULL, frameAlign: "leading" }, Icon("television-simple", { font: small ? 34 : 48, style: "duotone", color: ink, fill: well }),
      t(g ? "Programme à venir" : "Programme TV", small ? 15 : 20, "bold", { lineLimit: 2, ...LEFT }),
      g ? HStack({ spacing: 4 }, second("Reçu", 13, { maxWidth: undefined, fixedSize: true }), Text({ date: Date.parse(g.at), style: "relative" }, { font: 13, color: gray, lineLimit: 1, minScale: 0.8 })) : second("Il arrive chaque matin", 13, { lineLimit: 2 }));

    const name = view.canal ? "Canal+" : "TNT";
    if (small) {
      const tnt = g ? g.tnt : [], canal = (g ? g.canal : []).map(c => ({ ...c, icon: c.name, name: c.name === "Canal+" ? c.name : "Canal+ " + c.name }));
      const list = slots(false, view.canal ? [...canal, ...tnt] : [...tnt, ...canal]);   // toutes les chaînes, page après page
      if (!list.length) return VStack(base, empty);
      return VStack({ ...base, padding: { horizontal: 4, bottom: 4 } }, List({ id: "small", spacing: 0 }, Header({ height: 32 }, t("À la TV", 15, "bold", { ...LEFT, minScale: 0.8 })),
        list.map(s => VStack({ align: "leading", spacing: 0, height: H - 68, maxWidth: "infinity", frameAlign: "leading" },
          HStack({ spacing: 8 }, key(s.row, 28, 13), t(s.row.name, 13, "semibold", { lineLimit: 2, minScale: 0.85, ...LEFT })), Spacer({ minLength: 0 }),
          t(title(s), 13, "bold", { lineLimit: 2, minScale: 0.8, ...LEFT }), second(when(s, false), 13, { padding: { vertical: 4 } }), bar(s)))));
    }
    // Une ligne : la touche, le titre, la chaîne et l'heure, la part déjà passée, en 15 pt dans le Très grand.
    const size = xl ? 15 : 13, line = (s, tonight, h) => HStack({ spacing: 12, height: h, maxWidth: "infinity", frameAlign: "leading" }, key(s.row, 36, size),
      VStack({ align: "leading", spacing: xl ? 6 : 4, maxWidth: "infinity", frameAlign: "leading" }, t(title(s), size, "semibold", { ...LEFT, lineLimit: medium ? 1 : 2, minScale: 0.85 }),
        second(s.row.name + " · " + when(s, tonight), size, { minScale: 0.85 }), tonight || medium ? null : bar(s)));
    const rows = (h, head, o = {}, canal = view.canal) => List({ id: (canal ? "canal" : "tnt") + (view.tonight ? "Soir" : "Direct"), spacing: 0 }, Header({ height: 32, ...o }, t(head, medium ? 15 : 17, "bold", { ...LEFT, minScale: 0.75 })),
      slots(!medium && view.tonight, canal ? g.canal : g.tnt).map(s => line(s, !medium && view.tonight, h)));

    if (medium) return ZStack({ ...base, align: "topTrailing", padding: { horizontal: 4, bottom: 4 } }, slots(false).length ? rows((H - 68) / 2, view.canal ? "Sur Canal+" : "Sur la TNT", { padding: { trailing: 80 } }) : empty,
      Button({ action: "bouquet", args: { to: view.canal ? "tnt" : "canal" }, margin: { trailing: -4 } }, t(view.canal ? "TNT" : "Canal+", 13, "semibold", { width: 72, height: 32, clip: "capsule", border: { color: { color: ink, opacity: 0.3 }, width: 1 } })));

    const heads = (canal = view.canal) => (canal ? "Canal+" : "TNT") + (view.tonight ? " ce soir" : " en ce moment");
    const top = { spacing: 8, height: 36, margin: { horizontal: -4 } }, room = H - 16 - 36 - 8 - 32 - 20;
    // iPad : les 2 bouquets côte à côte. Le bouquet choisi est à gauche.
    if (wide) { const day = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: ctx.timeZone }).format(new Date(ctx.now));
      const column = canal => VStack(FULL, slots(view.tonight, canal ? g.canal : g.tnt).length ? rows(room / 4, heads(canal), {}, canal) : empty);
      return VStack({ ...base, spacing: 8, padding: { horizontal: 4, bottom: 4 } }, HStack({ ...top, maxWidth: "infinity" }, bouquets, moments, Spacer(), second(day, 15, { maxWidth: 260, frameAlign: "trailing", textAlign: "trailing", padding: { trailing: 4 } })),
        g ? HStack({ spacing: 32, align: "top", ...FULL }, column(view.canal), column(!view.canal)) : empty); }
    return VStack({ ...base, spacing: 8, padding: { horizontal: 4, bottom: 4 } }, HStack(top, bouquets, moments),
      slots(view.tonight).length ? rows(room / (xl ? 6 : 4), heads()) : empty);
  },
};
