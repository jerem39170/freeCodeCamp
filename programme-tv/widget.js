// Programme TV : TNT et Canal+, sur 7 jours. Une tâche quotidienne écrit data.json.
// "parts" : du texte compressé (deflate, base64) en morceaux. 1 ligne par chaîne : "1 TF1<tab>minute titre|minute titre|...|minute". Une lettre collée à la minute dit le genre.
// Les minutes partent de "midnight". Un titre vide est un trou. Aujourd'hui est complet, les 6 jours suivants ont leur soirée.
const FULL = { maxWidth: "infinity", maxHeight: "infinity" };
const LEFT = { textAlign: "leading", maxWidth: "infinity", frameAlign: "leading" };
const ground = "#0E0E10", sheen = "#29292C", well = "#38383C", ink = "#F4F2F0";   // le noir satiné du fond d'écran, clair ou sombre
const gray = "#F4F2F0B8", accent = "#D99A66";   // et son filet cuivré
const root = { containerBackground: { linear: [sheen, ground], from: "topTrailing", to: "bottomLeading" }, tint: accent, color: ink, design: "rounded", lineGap: 3, padding: 4, ...FULL };
const settingsOf = ctx => ctx.settings ?? Object.fromEntries(Object.entries(widget.settings).map(([key, s]) => [key, s.default]));
const t = (s, font, weight, o = {}) => Text(String(s), { font, weight, color: ink, lineLimit: 1, ...o });
const second = (s, font = 13, o = {}) => t(s, font, "regular", { color: gray, ...LEFT, ...o });
const MIN = 60000;
// Les chaînes Canal+ n'ont pas de numéro commun à toutes les box : une icône prend la place du numéro.
const ICONS = { "Canal+": "star", "Cinéma": "film-slate", "Séries": "film-strip", "Premier League": "soccer-ball", "Ligue 1": "soccer-ball", "Grand Écran": "monitor-play", "Box Office": "ticket", "Sport": "trophy", "Sport 360": "medal", "Foot": "soccer-ball", "Docs": "globe", "Kids": "smiley" };

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const bytesOf = s => { const out = []; let n = 0, v = 0; for (const c of s) { const i = B64.indexOf(c); if (i < 0) continue; v = (v << 6 | i) & 0xFFFFFF; n += 6; if (n >= 8) { n -= 8; out.push(v >> n & 255); } } return out; };
// Décompression deflate (RFC 1951).
const inflate = src => {
  let p = 0, hold = 0, n = 0; const out = [];
  const bits = k => { while (n < k) { if (p >= src.length) throw new Error("programme incomplet"); hold |= src[p++] << n; n += 8; } const v = hold & (1 << k) - 1; hold >>>= k; n -= k; return v; };
  const tree = lens => { const count = Array(16).fill(0), at = [0, 0], syms = []; lens.forEach(l => { if (l) count[l]++; }); for (let i = 1; i < 15; i++) at[i + 1] = at[i] + count[i]; lens.forEach((l, i) => { if (l) syms[at[l]++] = i; }); return { count, syms }; };
  const read = t => { let code = 0, first = 0, i = 0; for (let l = 1; l < 16; l++) { code |= bits(1); const c = t.count[l]; if (code - c < first) return t.syms[i + code - first]; i += c; first = first + c << 1; code <<= 1; } throw new Error("programme illisible"); };
  const LEN = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258], LX = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
  for (let last = 0; !last;) {
    last = bits(1); const type = bits(2); let lit, dist;
    if (type === 0) { hold = n = 0; let len = src[p] | src[p + 1] << 8; p += 4; if (!(p + len <= src.length)) throw new Error("programme incomplet"); while (len--) out.push(src[p++]); continue; }
    if (type === 1) { lit = tree(Array.from({ length: 288 }, (_, i) => i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8)); dist = tree(Array(30).fill(5)); }
    else {
      const nl = bits(5) + 257, nd = bits(5) + 1, nc = bits(4) + 4, cl = Array(19).fill(0), lens = [];
      for (let i = 0; i < nc; i++) cl[[16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15][i]] = bits(3);
      const t = tree(cl);
      while (lens.length < nl + nd) { const s = read(t); if (s < 16) lens.push(s); else { const v = s === 16 ? lens[lens.length - 1] : 0; let k = s === 16 ? 3 + bits(2) : s === 17 ? 3 + bits(3) : 11 + bits(7); while (k--) lens.push(v); } }
      lit = tree(lens.slice(0, nl)); dist = tree(lens.slice(nl, nl + nd));
    }
    for (;;) {
      const s = read(lit); if (s < 256) { out.push(s); continue; } if (s === 256) break;
      let len = LEN[s - 257] + bits(LX[s - 257]); const d = read(dist), x = d < 4 ? 0 : (d >> 1) - 1, back = d < 4 ? d + 1 : (2 + (d & 1) << x) + 1 + bits(x);
      if (!(back <= out.length)) throw new Error("programme illisible");
      while (len--) out.push(out[out.length - back]);
    }
  }
  return out;
};
const utf8 = b => { let s = ""; for (let i = 0; i < b.length;) { const c = b[i++]; const k = c < 128 ? 0 : c < 224 ? 1 : c < 240 ? 2 : 3; let v = k ? c & 63 >> k : c; for (let j = 0; j < k; j++) v = v << 6 | b[i++] & 63; s += String.fromCodePoint(v); } return s; };
const rowsOf = text => { const tnt = [], canal = []; for (const l of text.split("\n")) { const [head, shows] = l.split("\t"), m = /^(\d+) (.+)$/.exec(head); if (shows) (m ? tnt : canal).push({ number: m ? m[1] : "", name: m ? m[2] : head === "Canal+" ? head : "Canal+ " + head, icon: head, shows }); } return { tnt: tnt.slice(0, 30), canal: canal.slice(0, 32) }; };
const GENRES = [[null, "Tout", 40], ["F", "Films", 48], ["E", "Séries", 54], ["S", "Sport", 49], ["I", "Infos", 46], ["J", "Enfants", 58]];
// Les chaînes d'un seul genre, pour les émissions que la source ne classe pas.
const ONLY = { Kids: "J", Gulli: "J", "BFM TV": "I", CNews: "I", LCI: "I", Franceinfo: "I", Sport: "S", "Sport 360": "S", Foot: "S", "Premier League": "S", "Ligue 1": "S" };
const genreOf = (row, show) => { const own = ONLY[row.number ? row.name : row.icon]; return !show.genre || own === "J" && show.genre === "E" ? own : show.genre; };
const parse = shows => shows.split("|").map(x => { const i = x.indexOf(" "); return { at: parseInt(x, 10), genre: /^\d+([A-Z])/.exec(x)?.[1], title: i < 0 ? "" : x.slice(i + 1).replace(/\s*\(.*$/, "").trim() }; }).filter(x => Number.isFinite(x.at));
// L'émission d'une chaîne à une minute donnée, et la suivante.
const slot = (row, minute, evening, genre) => {
  const all = parse(row.shows), i = all.findLastIndex(x => x.at <= minute), cur = i >= 0 && all[i].title && all[i + 1] ? { ...all[i], end: all[i + 1].at } : null;
  const fits = x => !genre || genreOf(row, x) === genre;
  const next = evening ? null : all.find(x => x.at > minute && x.at < minute + 720 && x.title && fits(x)), on = cur && fits(cur) ? cur : null;
  return on || next ? { row, cur: on, next } : null;
};
const comingUp = (row, minute, genre) => { const all = parse(row.shows);
  return all.map((x, i) => ({ ...x, end: all[i + 1]?.at })).filter(x => x.title && x.end > minute && x.at < minute + 720 && genreOf(row, x) === genre).map(x => x.at <= minute ? { row, cur: x, next: null } : { row, cur: null, next: x }); };
const viewOf = ctx => {
  const s = ctx.state, mine = s.guide && s.pickedFor === s.guide.at;   // un choix vaut pour le programme du jour
  return { canal: mine && s.bouquet ? s.bouquet === "canal" : settingsOf(ctx).defaultView === "Canal+", day: mine && Number.isInteger(s.pickedDay) ? s.pickedDay : null, genre: mine && s.genre || null };   // day : null = maintenant, 0 = la soirée du jour des données
};

widget = {
  layout: 2,
  settings: { defaultView: { title: "Chaînes au départ", type: "list", choices: ["TNT", "Canal+"], default: "TNT" } },
  initialState: { guide: null, bouquet: null, pickedDay: null, pickedFor: null, genre: null, filters: false, refreshed: 0 },
  refreshMinutes: 60,
  leftOut: { small: ["bouquet", "moment", "refresh", "filters", "genre"], medium: ["moment", "refresh", "filters", "genre"] },
  async load(ctx) {
    const d = storage.get("data", null);
    if (!d || typeof d !== "object" || !Number.isFinite(Date.parse(d.midnight))) return;
    if (!Array.isArray(d.parts) || !d.parts.length) { ctx.state.guide = { at: String(d.at), midnight: d.midnight, text: "" }; return; }
    const text = utf8(inflate(bytesOf(d.parts.join(""))));
    ctx.state.guide = { at: String(d.at), midnight: d.midnight, text };
  },
  timeline(ctx) {
    const [every, n] = { small: [30, 5], extraWide: [30, 5], extraLarge: [20, 7] }[ctx.family] || [15, 9];   // plus de 2 h d'avance, sans trop de mémoire
    const step = every * MIN, first = Math.ceil((ctx.now + 1) / step) * step;
    const list = Array.from({ length: n }, (_, i) => ({ at: first + i * step, state: {} })), made = Date.parse(ctx.state.guide?.at);
    if (made + 49 * 60 * MIN > first + n * step) list.push({ at: made + 49 * 60 * MIN, state: {} });
    return list;
  },
  actions: {
    async bouquet(ctx, { to }) { const v = viewOf(ctx); Object.assign(ctx.state, { bouquet: to, genre: v.genre, pickedDay: v.day, pickedFor: ctx.state.guide?.at ?? null }); },
    async moment(ctx, { day }) { const v = viewOf(ctx); Object.assign(ctx.state, { bouquet: v.canal ? "canal" : "tnt", genre: v.genre, pickedDay: day, pickedFor: ctx.state.guide?.at ?? null }); },
    async filters(ctx) { ctx.state.filters = !ctx.state.filters; },
    async genre(ctx, { to }) { const v = viewOf(ctx); Object.assign(ctx.state, { bouquet: v.canal ? "canal" : "tnt", genre: to, pickedDay: v.day, pickedFor: ctx.state.guide?.at ?? null }); },
    async refresh(ctx) { await widget.load(ctx); ctx.state.refreshed = ctx.now; },
  },
  extraWide: ctx => widget.render(ctx),
  render(ctx) {
    const f = ctx.family, H = ctx.height, small = f === "small", medium = f === "medium", xl = f === "extraLarge", wide = f === "extraWide";
    const s0 = ctx.state.guide, g = s0 ? { ...s0, ...rowsOf(s0.text) } : null, view = viewOf(ctx), base0 = g ? Date.parse(g.midnight) : 0, ZONE = "Europe/Paris";   // l'heure des chaînes
    const clock = m => new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: ZONE }).format(new Date(base0 + m * MIN));
    const nowMin = (ctx.now - base0) / MIN, evening = view.day !== null && !small && !medium, today = Math.max(0, Math.floor(nowMin / 1440));
    const source = g ? (view.canal ? g.canal : g.tnt) : [];
    const genre = small || medium ? null : view.genre, kind = GENRES.find(x => x[0] === genre)[1];
    // Un filtre : tout ce qui passe dans ce genre, puis ce qui vient dans les 12 heures, par heure.
    const slots = (from = source) => genre && !evening ? from.flatMap(row => comingUp(row, nowMin, genre)).sort((a, b) => (a.cur ? 0 : a.next.at) - (b.cur ? 0 : b.next.at)).slice(0, wide ? 12 : 27)
      : from.map(r => slot(r, evening ? view.day * 1440 + 1290 : nowMin, evening, genre)).filter(Boolean);
    const date = (k, o) => new Intl.DateTimeFormat("fr-FR", { ...o, timeZone: ZONE }).format(new Date(base0 + (k * 1440 + 720) * MIN));
    const old = g && !(ctx.now - Date.parse(g.at) < 49 * 60 * MIN), stamp = old ? "Reçu le " + date(0, { day: "numeric", month: "numeric" }) : "";   // des passages ont manqué : on le dit
    const base = { ...root, spacing: 0, align: "leading" };

    // Le motif : la touche de télécommande, avec le numéro de la chaîne.
    const key = (r, size, font) => ZStack({ width: size, height: size, background: well, cornerRadius: 10 },
      r.number ? t(r.number, font, "bold") : Icon(ICONS[r.icon] || "broadcast", { font: 17, color: ink }));
    const bar = (s, h = 4) => { const v = s.cur ? Math.min(1, Math.max(0, (nowMin - s.cur.at) / (s.cur.end - s.cur.at))) : 0;
      return Progress({ value: v, total: 1, tint: accent, maxWidth: "infinity", height: h, accentable: true }); };
    const title = s => (s.cur || s.next).title;
    const when = s => !s.cur ? "dès " + clock(s.next.at) : evening ? clock(s.cur.at) + " – " + clock(s.cur.end) : "fin " + clock(s.cur.end);

    const pill = (label, on, action, args, width, spoken) => Button({ action, args, label: spoken }, t(label, 13, "semibold", { color: on ? ground : ink, width, height: 36, background: on ? ink : ground, clip: "capsule", border: { color: on ? ink : { color: ink, opacity: 0.3 }, width: 1 } }));
    const bouquets = [pill("TNT", !view.canal, "bouquet", { to: "tnt" }, 52, view.canal ? "Voir la TNT" : "TNT, affichée"), pill("Canal+", view.canal, "bouquet", { to: "canal" }, 70, view.canal ? "Canal+, affiché" : "Voir Canal+")], direct = pill("Direct", !evening, "moment", { day: null }, 64, evening ? "Voir maintenant" : "Maintenant, affiché");
    const again = Button({ action: "refresh" }, Icon("arrow-clockwise", { label: "Actualiser", font: 17, color: gray, width: 32, height: 32, effect: { value: ctx.state.refreshed || 0 } }));
    // L'entonnoir met les genres à la place des jours.
    const open = !!ctx.state.filters, funnel = Button({ action: "filters", label: open ? "Revenir aux jours" : genre ? "Changer le filtre" : "Filtrer par genre" }, Icon("funnel", { font: 17, style: genre ? "fill" : "bold", color: open ? ground : genre ? accent : ink, width: 44, height: 36, background: open ? ink : well, clip: "capsule" }));
    const mark = (on, c) => Capsule({ fill: c, width: on ? 18 : 4, height: 3, label: on ? "affiché" : "non affiché" });
    const kinds = HStack({ spacing: 3, height: 40 }, GENRES.map(([to, word, width]) => { const on = genre === to, c = on ? ground : ink;
      return Button({ action: "genre", args: { to } }, VStack({ spacing: 5, width, height: 40, background: on ? ink : well, cornerRadius: 10 }, t(word, 13, "semibold", { color: c }), mark(on, c))); }));
    // 7 jours : la soirée de chacun.
    const week = HStack({ spacing: 6, height: 40 }, Array.from({ length: 7 }, (_, i) => { const k = today + i, on = evening && view.day === k, c = on ? ground : ink;
      return Button({ action: "moment", args: { day: k }, hidden: k > 6 }, VStack({ spacing: 0, width: 39, height: 40, background: on ? ink : well, cornerRadius: 10 }, t(date(k, { weekday: "short" }).replace(".", ""), 13, "regular", { color: c }), t(date(k, { day: "numeric" }), 13, "bold", { color: c }), mark(on, c))); }));
    const strip = open ? kinds : week;

    const empty = VStack({ align: "leading", spacing: 6, ...FULL, frameAlign: "leading" }, Icon("television-simple", { font: small ? 34 : 48, style: "duotone", color: ink, fill: well }),
      t(genre ? "Rien dans ce genre" : g ? "Programme à venir" : "Programme TV", small ? 15 : 20, "bold", { lineLimit: 2, ...LEFT }),
      g ? HStack({ spacing: 4 }, second("Reçu", 13, { maxWidth: undefined, fixedSize: true }), Text({ date: Date.parse(g.at), style: "relative" }, { font: 13, color: gray, lineLimit: 1, minScale: 0.8 })) : second("Il arrive chaque matin", 13, { lineLimit: 2 }));

    const name = view.canal ? "Canal+" : "TNT";
    if (small) {
      const tnt = g ? g.tnt : [], canal = g ? g.canal : [];
      const list = slots(view.canal ? [...canal, ...tnt] : [...tnt, ...canal]);   // toutes les chaînes, page après page
      if (!list.length) return VStack(base, empty);
      return VStack({ ...base, padding: { horizontal: 4, bottom: 4 } }, List({ id: "small", spacing: 0 }, Header({ height: 32 }, t(old ? stamp.slice(8) : "À la TV", 15, "bold", { ...LEFT, minScale: 0.8 })),
        list.map(s => VStack({ align: "leading", spacing: 0, height: H - 68, maxWidth: "infinity", frameAlign: "leading" },
          HStack({ spacing: 8 }, key(s.row, 28, 13), t(s.row.name, 13, "semibold", { lineLimit: 2, minScale: 0.85, ...LEFT })), Spacer({ minLength: 0 }),
          t(title(s), 13, "bold", { lineLimit: 2, minScale: 0.7, ...LEFT }), second(when(s), 13, { padding: { vertical: 4 } }), bar(s)))));
    }
    // Une ligne : la touche, la chaîne et l'heure, le titre, la part déjà passée. 9 lignes avec la barre dans le Très grand, 10 le soir.
    const size = 13, line = (s, h) => HStack({ spacing: 12, height: h, maxWidth: "infinity", frameAlign: "leading" }, key(s.row, xl ? 32 : 36, size),
      VStack({ align: "leading", spacing: xl && !evening ? 3 : 4, maxWidth: "infinity", frameAlign: "leading" }, HStack({ spacing: 8, align: "baseline" }, t(s.row.name, size, "bold", { color: accent, ...(wide || medium ? LEFT : evening && s.row.name.length > 18 ? { minScale: 0.87 } : {}) }), wide || medium ? null : Spacer({ minLength: 0 }), t(when(s), size, "regular", { color: gray, fixedSize: true })),
        t(title(s), size, "semibold", { ...LEFT, minScale: 0.85 }), evening || !xl && !wide ? null : bar(s, xl ? 3 : 4)));
    const rows = (h, head, o = {}, canal = view.canal) => List({ id: (canal ? "canal" : "tnt") + (evening ? view.day : "Direct") + (genre || ""), spacing: 0 }, Header({ height: 32, ...o }, t(head, medium ? 15 : 17, "bold", { ...LEFT, minScale: 0.75 })),
      slots(canal ? g.canal : g.tnt).map(s => line(s, h)));

    if (medium) return ZStack({ ...base, align: "topTrailing", padding: { horizontal: 4, bottom: 4 } }, slots().length ? rows((H - 68) / 2, (view.canal ? "Canal+ " : "TNT ") + stamp.slice(8), { padding: { trailing: 80 } }) : empty,
      Button({ action: "bouquet", args: { to: view.canal ? "tnt" : "canal" }, margin: { trailing: -4 } }, t(view.canal ? "TNT" : "Canal+", 13, "semibold", { width: 72, height: 32, clip: "capsule", border: { color: { color: ink, opacity: 0.3 }, width: 1 } })));

    const said = old ? " · " + (genre ? stamp.slice(8) : stamp.toLowerCase()) : !evening ? " en ce moment" : view.day === today ? " ce soir" : " " + date(view.day, { weekday: "long" }) + (genre ? "" : " soir"), heads = (canal = view.canal) => (genre ? kind + " · " : "") + (canal ? "Canal+" : "TNT") + (genre && !old && !evening ? "" : said);
    const page = { ...base, spacing: 8, padding: { horizontal: 4, bottom: 4 } }, top = { spacing: 8, height: 36, margin: { horizontal: -4 }, maxWidth: "infinity" };
    // iPad : les 2 bouquets côte à côte. Le bouquet choisi est à gauche.
    if (wide) { const h = (H - 16 - 40 - 8 - 32 - 20) / 4, column = canal => VStack(FULL, slots(canal ? g.canal : g.tnt).length ? rows(h, heads(canal), {}, canal) : empty);
      return VStack(page, HStack({ ...top, height: 40 }, bouquets, direct, g ? funnel : null, g ? strip : null, Spacer(), again), g ? HStack({ spacing: 32, align: "top", ...FULL }, column(view.canal), column(!view.canal)) : empty); }
    return VStack(page, HStack(top, bouquets, direct, g ? funnel : null, Spacer(), again), g ? HStack({ margin: { horizontal: -4 } }, strip) : null,
      slots().length ? rows((H - 16 - 36 - 8 - 40 - 8 - 32 - 20) / (!xl ? 4 : evening ? 9 : 8.75), heads()) : empty);
  },
};
