#!/usr/bin/env node
// Használat: node convert.js [árlista.csv] [kimeneti mappa]
// Fájl megadása nélkül az input mappa legfrissebb .csv-jét dolgozza fel.
const fs = require('fs');
const path = require('path');
const C = require('./converter');

function newestInput() {
  const dir = path.join(__dirname, 'input');
  const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.toLowerCase().endsWith('.csv'))
    .map(f => path.join(dir, f)).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs) : [];
  if (!files.length) { console.error('Nincs .csv az input mappában.'); process.exit(1); }
  return files[0];
}
const input = process.argv[2] || newestInput();
console.log('Bemenet: ' + input);
const outDir = process.argv[3] || path.join(__dirname, 'output');
fs.mkdirSync(outDir, { recursive: true });

const rows = C.convert(C.parseCSV(fs.readFileSync(input, 'utf8')));

function write(name, text) {
  const p = path.join(outDir, name);
  try { fs.writeFileSync(p, text, 'utf8'); }
  catch (e) {
    if (e.code === 'EBUSY' || e.code === 'EPERM') {
      console.error(`HIBA: ${p} zárolva van (valószínűleg nyitva van Excelben). Zárd be, és futtasd újra.`);
      process.exit(1);
    }
    throw e;
  }
}
write('webshop_import.csv', C.buildImport(rows));
write('ellenorizendo.csv', C.buildReview(rows));
write('ellenorizendo_import.csv', C.buildReviewImport(rows));

const ok = rows.filter(C.isExportable).length;
const review = rows.filter(r => r.needsReview);
console.log(`${rows.length} beszállítói sor -> ${ok} importálható változat, ${review.length} ellenőrizendő.`);
review.forEach(r => console.log(`  ${r.line}. sor ${r.original['Supplier SKU']}: ${r.issues.join(' | ')}`));
C.findVariantCollisions(rows).forEach(([a, b]) =>
  console.log(`  FIGYELEM: ütköző változat ${a.original['Supplier SKU']} és ${b.original['Supplier SKU']}`));
console.log(`Kimenet: ${outDir}`);
