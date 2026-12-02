/*
 * Beszállítói árlista -> webshop import konverter.
 * Ugyanez a fájl fut Node-ban (convert.js) és böngészőben (index.html).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Converter = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ---------------------------------------------------------------- beállítások
  const CONFIG = {
    eurHuf: 395,
    vatPct: 27,
    // Méretre vonatkozó opciónév és színnév a minta szerint
    optColor: 'Szín',
    optSize: 'Méret',
    oneSize: 'Egy méret',
  };

  // Termékneveket fordítjuk: a modellnév marketingnév, a leíró részt magyarítjuk.
  // Kisbetűs kezdés = leíró név (elé kerül a "Férfi"/"Női"), nagybetűs = modellnév marad.
  const PRODUCT_NAMES = {
    'Classic Canvas Low': 'Classic alacsony szárú vászoncipő',
    'Skate Pro Mid': 'Skate Pro középmagas szárú deszkás cipő',
    'Platform Low': 'alacsony szárú platformcipő',
    'Hi-Top Suede': 'magas szárú velúr cipő',
    'Slip-On Checkerboard': 'kockás belebújós cipő',
    'Daypack 24L': 'hátizsák 24 l',
    'Laptop Sleeve 15"': 'laptoptok 15"',
    'Crew Sock 3-Pack': 'zokni (3 pár)',
    'Beanie Knit': 'kötött sapka',
    'Logo Tee': 'logós póló',
  };

  const GENDER_PREFIX = { Men: 'Férfi', Women: 'Női', Unisex: '' };

  const COLORS = {
    black: 'Fekete',
    white: 'Fehér',
    navy: 'Sötétkék',
    grey: 'Szürke',
    gray: 'Szürke',
    burgundy: 'Bordó',
    red: 'Piros',
    blue: 'Kék',
    green: 'Zöld',
    brown: 'Barna',
    beige: 'Bézs',
  };

  // US -> EU cipőméret (canvas/skate cipőknél szokásos táblázat)
  const US_TO_EU = {
    Men: { 6: '38.5', 6.5: '39', 7: '40', 7.5: '40.5', 8: '41', 8.5: '42', 9: '42.5', 9.5: '43', 10: '44', 10.5: '44.5', 11: '45', 11.5: '45.5', 12: '46', 13: '47.5' },
    Women: { 5: '35.5', 5.5: '36', 6: '36.5', 6.5: '37.5', 7: '38', 7.5: '38.5', 8: '39', 8.5: '40', 9: '40.5', 9.5: '41', 10: '42' },
  };
  // UK (férfi) -> EU
  const UK_TO_EU = { 6: '40', 6.5: '40.5', 7: '41', 7.5: '42', 8: '42.5', 8.5: '43', 9: '44', 9.5: '44.5', 10: '45', 10.5: '45.5', 11: '46', 12: '47.5' };

  const APPAREL_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'S/M', 'M/L', 'L/XL'];

  /**
   * EU fél méretek magyar tizedesvesszővel: "42.5" -> "42,5".
   * (A magyar Excel a "42.5"-öt dátumnak – „máj.42” – értelmezi, a webshopban is így szokás.)
   */
  function formatEuSize(s) {
    return typeof s === 'string' && /^\d+[.,]5$/.test(s.trim()) ? s.trim().replace('.', ',') : s;
  }
  [US_TO_EU.Men, US_TO_EU.Women, UK_TO_EU].forEach(t => Object.keys(t).forEach(k => { t[k] = formatEuSize(t[k]); }));
  const sizeNum = s => parseFloat(String(s).replace(',', '.'));

  // ---------------------------------------------------------------- CSV
  function parseCSV(text, sep = ';') {
    text = text.replace(/^﻿/, '');
    const rows = [];
    let row = [], field = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) {
        if (c === '"') {
          if (text[i + 1] === '"') { field += '"'; i++; } else q = false;
        } else field += c;
      } else if (c === '"') q = true;
      else if (c === sep) { row.push(field); field = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(field); field = '';
        if (row.some(v => v !== '')) rows.push(row);
        row = [];
      } else field += c;
    }
    if (field !== '' || row.length) { row.push(field); if (row.some(v => v !== '')) rows.push(row); }
    const header = rows.shift() || [];
    return rows.map((r, idx) => {
      const o = { _line: idx + 2 };
      header.forEach((h, i) => { o[h.trim()] = (r[i] ?? '').trim(); });
      o._raw = r.join(sep);
      return o;
    });
  }

  function toCSV(header, rows, sep = ';') {
    const esc = v => {
      v = v == null ? '' : String(v);
      return /[";\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
    };
    return '﻿' + [header, ...rows].map(r => r.map(esc).join(sep)).join('\r\n') + '\r\n';
  }

  // ---------------------------------------------------------------- segédek
  function slugify(s) {
    return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
      .replace(/"/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  }

  /** Nettó EUR -> bruttó HUF, felfelé kerekítve a következő ...990-re. */
  function calcPrice(netEur) {
    const gross = netEur * CONFIG.eurHuf * (1 + CONFIG.vatPct / 100);
    const g = Math.round(gross * 100) / 100; // lebegőpontos zaj ellen
    return Math.ceil((g + 10) / 1000) * 1000 - 10;
  }

  function translateColor(src) {
    const parts = src.split('/').map(p => p.trim());
    const out = parts.map(p => COLORS[p.toLowerCase()]);
    if (out.some(x => !x)) return null;
    return out.join('/');
  }

  function translateTitle(style, gender) {
    const name = PRODUCT_NAMES[style];
    if (!name) return null;
    const prefix = GENDER_PREFIX[gender];
    if (prefix == null) return null;
    const full = prefix ? prefix + ' ' + name : name;
    return full.charAt(0).toUpperCase() + full.slice(1);
  }

  /** Nettó ár feldolgozása. Csak a "12.34" formátumot fogadjuk el kérdés nélkül. */
  function parseNet(raw) {
    if (raw === '') return { value: null, issue: 'Hiányzó nettó ár.' };
    if (/^\d+\.\d{2}$/.test(raw)) {
      const v = parseFloat(raw);
      if (v <= 0) return { value: null, issue: `A nettó ár ${raw} EUR – 0 ár nem tölthető fel.` };
      return { value: v };
    }
    if (/^\d+,\d{2}$/.test(raw)) {
      const v = parseFloat(raw.replace(',', '.'));
      return { value: null, suggestion: v, issue: `Tizedesvessző a tizedespont helyett („${raw}”) – valószínűleg ${v.toFixed(2)} EUR.` };
    }
    if (/^\d+$/.test(raw)) {
      return { value: null, issue: `Hiányzó tizedesjel („${raw}”) – a ${raw} EUR nem reális, nem tudni, hol a tizedesjel.` };
    }
    return { value: null, issue: `Értelmezhetetlen nettó ár: „${raw}”.` };
  }

  function parseQty(raw) {
    if (raw === '') return { value: null, issue: 'Hiányzó készletmennyiség.' };
    if (/^\d+$/.test(raw)) return { value: parseInt(raw, 10) };
    return { value: null, issue: `Értelmezhetetlen készlet: „${raw}”.` };
  }

  /** Méret: US/UK cipőméret -> EU, OS -> Egy méret, ruhaméret marad. */
  function convertSize(raw, gender) {
    const m = raw.match(/^(US|UK)\s*(\d+(?:\.5)?)$/i);
    if (m) {
      const sys = m[1].toUpperCase(), n = parseFloat(m[2]);
      if (sys === 'US') {
        if (gender === 'Unisex') {
          const eu = US_TO_EU.Men[n];
          return { value: null, suggestion: eu, issue: `Unisex cipő US méretben („${raw}”) – nem egyértelmű, férfi vagy női méretsor; férfi táblázattal EU ${eu}.` };
        }
        const table = US_TO_EU[gender];
        const eu = table && table[n];
        return eu ? { value: eu } : { value: null, issue: `Nincs EU megfelelő a(z) ${gender} ${raw} mérethez.` };
      }
      const eu = UK_TO_EU[n];
      return { value: null, suggestion: eu, issue: `UK méret („${raw}”) a termék többi US mérete között – eltérő méretsor; javasolt EU ${eu ?? '?'}.` };
    }
    if (/^(OS|one size)$/i.test(raw)) return { value: CONFIG.oneSize };
    if (APPAREL_SIZES.includes(raw.toUpperCase())) return { value: raw.toUpperCase() };
    return { value: null, issue: `Ismeretlen méretformátum: „${raw}”.` };
  }

  // ---------------------------------------------------------------- fő konverzió
  /**
   * Visszaad egy sorlistát. Minden sor:
   *  { id, line, original, conv:{handle,title,color,size,sku,netEur,price,qty},
   *    issues:[], needsReview, approved, excluded }
   */
  function convert(records) {
    const seenRaw = new Map();
    const seenSku = new Map();

    const rows = records.map((r, i) => {
      const issues = [];
      const original = {
        'Supplier SKU': r['Supplier SKU'], 'Style Name': r['Style Name'], 'Colour': r['Colour'],
        'Gender': r['Gender'], 'Size': r['Size'], 'Net Price (EUR)': r['Net Price (EUR)'], 'Qty': r['Qty'],
      };
      const conv = { handle: '', title: '', color: '', size: '', sku: r['Supplier SKU'], netEur: null, price: null, qty: null };
      let excluded = false;

      // Duplikátum
      const rawKey = JSON.stringify(original);
      if (seenRaw.has(rawKey)) {
        issues.push(`Pontos duplikátum (a ${seenRaw.get(rawKey)}. sor ismétlése) – importból kihagyva.`);
        excluded = true;
      } else {
        seenRaw.set(rawKey, r._line);
        if (seenSku.has(conv.sku)) issues.push(`A ${conv.sku} cikkszám már szerepelt (${seenSku.get(conv.sku)}. sor) eltérő adatokkal.`);
        seenSku.set(conv.sku, r._line);
      }

      const title = translateTitle(r['Style Name'], r['Gender']);
      if (title) { conv.title = title; conv.handle = slugify(title); }
      else issues.push(`Nincs magyar terméknév ehhez: „${r['Style Name']}” (${r['Gender']}).`);

      const color = translateColor(r['Colour']);
      if (color) conv.color = color; else issues.push(`Ismeretlen szín: „${r['Colour']}”.`);

      const size = convertSize(r['Size'], r['Gender']);
      if (size.issue) issues.push(size.issue);
      conv.size = size.value ?? size.suggestion ?? '';

      const net = parseNet(r['Net Price (EUR)']);
      if (net.issue) issues.push(net.issue);
      conv.netEur = net.value ?? net.suggestion ?? null;

      const qty = parseQty(r['Qty']);
      if (qty.issue) issues.push(qty.issue);
      conv.qty = qty.value;

      conv.price = conv.netEur != null ? calcPrice(conv.netEur) : null;

      return { id: i, line: r._line, raw: r._raw, original, conv, issues, needsReview: issues.length > 0, approved: false, excluded };
    });

    // Árhiba esetén javaslat a termék többi változatának egységes árából
    const byStyle = {};
    rows.forEach(row => {
      const k = row.original['Style Name'] + '|' + row.original.Gender;
      (byStyle[k] = byStyle[k] || []).push(row);
    });
    Object.values(byStyle).forEach(group => {
      const okPrices = [...new Set(group.filter(x => !x.needsReview).map(x => x.conv.netEur))];
      group.forEach(row => {
        if (row.conv.netEur == null && okPrices.length === 1) {
          row.conv.netEur = okPrices[0];
          row.conv.price = calcPrice(okPrices[0]);
          row.issues.push(`Javaslat: a termék többi változata ${okPrices[0].toFixed(2)} EUR – ezt töltöttük be, ellenőrizd.`);
        }
      });
    });

    return rows;
  }

  /** Validálja a szerkesztett/elfogadott sort; hibalistát ad vissza. */
  function validate(conv) {
    const e = [];
    if (!conv.title) e.push('Hiányzó terméknév');
    if (!conv.handle) e.push('Hiányzó handle');
    if (!conv.color) e.push('Hiányzó szín');
    if (!conv.size) e.push('Hiányzó méret');
    if (!conv.sku) e.push('Hiányzó SKU');
    if (!(conv.price > 0) || conv.price % 1000 !== 990) e.push('Az ár nem ...990-re végződik');
    if (!(Number.isInteger(conv.qty) && conv.qty >= 0)) e.push('Érvénytelen készlet');
    return e;
  }

  function isExportable(row) {
    return !row.excluded && (!row.needsReview || row.approved) && validate(row.conv).length === 0;
  }

  const IMPORT_HEADER = ['Handle', 'Title', 'Option1 Name', 'Option1 Value', 'Option2 Name', 'Option2 Value', 'Variant SKU', 'Variant Price', 'Variant Inventory Qty'];

  /** Webshop import CSV: termékenként csoportosítva, Title csak az első változatnál. */
  function buildImport(rows) {
    return importCSV(rows.filter(isExportable));
  }

  /** Még nem jóváhagyott, ellenőrizendő sorok: kihagyott (pl. duplikált) sorok nélkül. */
  function reviewRows(rows) {
    return rows.filter(r => r.needsReview && !r.approved && !r.excluded);
  }

  /**
   * Az ellenőrizendő sorok a webshop importformátumában, a javasolt értékekkel kitöltve
   * (ami nem javasolható, pl. hiányzó készlet, az üresen marad). Javítás után közvetlenül
   * feltölthető; az indoklás az ellenorizendo.csv-ben van, a Variant SKU köti össze a kettőt.
   */
  function buildReviewImport(rows) {
    return importCSV(reviewRows(rows));
  }

  function importCSV(list) {
    const order = [];
    const groups = new Map();
    list.forEach(r => {
      if (!groups.has(r.conv.handle)) { groups.set(r.conv.handle, []); order.push(r.conv.handle); }
      groups.get(r.conv.handle).push(r);
    });
    const sizeKey = s => (isNaN(sizeNum(s)) ? 1000 + APPAREL_SIZES.indexOf(s) : sizeNum(s));
    const out = [];
    order.forEach(h => {
      const g = groups.get(h).slice().sort((a, b) =>
        a.conv.color.localeCompare(b.conv.color, 'hu') || sizeKey(a.conv.size) - sizeKey(b.conv.size));
      g.forEach((r, i) => out.push([
        h, i === 0 ? r.conv.title : '', CONFIG.optColor, r.conv.color, CONFIG.optSize, r.conv.size,
        r.conv.sku, r.conv.price ?? '', r.conv.qty ?? '',
      ]));
    });
    return toCSV(IMPORT_HEADER, out);
  }

  /** Ugyanaz a termék+szín+méret kétszer? (pl. UK9 átváltva ütközik egy US mérettel) */
  function findVariantCollisions(rows) {
    const seen = new Map(), dup = [];
    rows.filter(isExportable).forEach(r => {
      const k = [r.conv.handle, r.conv.color, r.conv.size].join('|');
      if (seen.has(k)) dup.push([seen.get(k), r]); else seen.set(k, r);
    });
    return dup;
  }

  function buildReview(rows) {
    const list = rows.filter(r => r.needsReview && !r.approved);
    return toCSV(
      ['Sor', 'Supplier SKU', 'Eredeti sor', 'Indoklás', 'Javasolt érték (Méret / Ár)', 'Kihagyva'],
      list.map(r => [
        r.line, r.original['Supplier SKU'], r.raw, r.issues.join(' | '),
        [r.conv.size, r.conv.price != null ? r.conv.price + ' Ft' : ''].filter(Boolean).join(' / '),
        r.excluded ? 'igen' : '',
      ])
    );
  }

  return { CONFIG, parseCSV, toCSV, convert, calcPrice, slugify, formatEuSize, validate, isExportable, buildImport, buildReview, buildReviewImport, findVariantCollisions };
});
