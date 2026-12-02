# Webshop import – beszállítói árlista átalakító

**Beadott eredmények** az `output/` mappában: `webshop_import.csv` (importfájl), `ellenorizendo.csv` (ellenőrizendő lista indoklással),
`ellenorizendo_import.csv` (ugyanezek importformátumban). A döntések összefoglalója lent, a „Döntések” részben.

**Követelmények:** Python 3 (a felülethez; telepítéskor alapból benne lévő tkinter a mappaválasztóhoz) és opcionálisan Node.js (parancssori konverterhez).
Más függőség nincs, a mappa bárhová kicsomagolható.

## Használat

**Parancssor (Node.js):**
```
node convert.js                      # az input mappa legfrissebb .csv-je -> output/
node convert.js valami.csv kimenet   # konkrét fájl és mappa
```
Kimenet (`output/`):
- `webshop_import.csv` – a biztosan átalakított sorok, feltölthető importfájl;
- `ellenorizendo.csv` – az ellenőrizendő sorok az eredeti sorral és indoklással;
- `ellenorizendo_import.csv` – ugyanezek a sorok a webshop importformátumában, a javasolt értékekkel kitöltve (ami nem javasolható, pl. hiányzó készlet, üres). Javítás után közvetlenül feltölthető; a két fájlt a Variant SKU köti össze. A duplikált sor ebben nem szerepel.

**Bemenet:** a beszállítói árlistát (.csv) az `input` mappába kell tenni. A felület és a `node convert.js` is a legfrissebb fájlt
tölti be; a felületen lenyíló listából másik is választható, a **📂 Input mappa** gomb megnyitja a mappát az Intézőben.

**Ellenőrző felület:** dupla kattintás a `start.bat`-ra (vagy a `tools\create_shortcut.ps1`-gyel készíthető ikonos parancsikonra) – elindítja a szervert és megnyitja a böngészőt (http://localhost:8765).
Leállítás: a felület **⏻ Leállítás** gombja, Ctrl+C, vagy a szerverablak bezárása – a port mindhárom esetben felszabadul.
Ha már fut, a `start.bat` csak megnyitja a böngészőt; ha a portot más program foglalja, hibát ír.
A parancsikon abszolút útvonalat tartalmaz: a mappa áthelyezése után (vagy asztali ikonhoz `-Desktop` kapcsolóval) újra kell gyártani:
`powershell -ExecutionPolicy Bypass -File tools\create_shortcut.ps1`. Az ikon forrása: `tools\make_icon.py` → `assets\`.
Szűrés állapot szerint, keresés, termékenként becsukható csoportok; sorra kattintva látszik az eredeti és az átalakított (szerkeszthető) adat.
Az ellenőrizendő sor javítás után „Jóváhagyom” gombbal kerül be az importba. Az **Exportálás** gomb mindhárom kimeneti fájlt
(`webshop_import.csv`, `ellenorizendo.csv`, `ellenorizendo_import.csv`) a kiválasztott mappába írja (alapból `./output`, a **Tallózás…** gomb natív mappaválasztót nyit).
Szerver nélkül (`index.html` közvetlenül megnyitva) Chrome/Edge alatt a böngésző mappaválasztója, máshol letöltés a tartalék.

## Hogyan készült
- `converter.js` – a teljes átalakítási logika (CSV-feldolgozás, fordítótáblák, méret- és árszámítás, validálás, csoportosítás); ugyanazt használja a CLI és a böngészős felület.
- Ár: nettó EUR × 395 × 1,27, **felfelé** kerekítve a következő …990-re (pl. 11 287 Ft → 11 990 Ft).
- EU fél méretek tizedesvesszővel (`42,5`), ahogy magyarul írjuk – a `42.5`-öt a magyar Excel dátumnak („máj.42”) olvasná.
- Változatok termékenként (handle) csoportosítva, színen és méreten belül rendezve; a Title csak az első változatnál szerepel, ahogy a mintában.
- Egy sor csak akkor kerül az importba, ha minden mezője biztosan átalakítható – minden más az ellenőrizendő listára kerül, indoklással és (ha van) javaslattal.
- AI-eszköz: Claude Code (Claude) segítségével készült; az átalakítási szabályokat és a kétes esetek kezelését én határoztam meg és ellenőriztem.

## Döntések (összefoglaló)
Az árat felfelé kerekítettem a következő …990-re, hogy a kerekítés ne csökkentse a margint, a méreteket pedig egy fix US/UK→EU táblázattal váltottam (férfi és női külön), mert a beszállítói lista nem ad meg márka-specifikus táblázatot. Nem találgattam, ezért ellenőrizendő lett: a 0 Ft-os és a tizedesjel nélküli (4590) ár, a tizedesvesszős (8,20) ár, a hiányzó készlet, a többi US méret közé keveredett UK 9-es méret, valamint az unisex cipők US méretei (nem egyértelmű, hogy férfi vagy női méretsor) – javaslatot (pl. a termék többi változatának árát) adok, de importba csak jóváhagyás után kerülnek. A pontosan duplikált LS15-GR sort egyszer importálom, az ismétlést kihagyom és jelzem. A termékneveknél a modellnevet (Classic, Skate Pro) megtartottam, a leíró részt magyarítottam és a nemet („Férfi”/„Női”) a név elé tettem, mert ugyanaz a modell több nemben is létezhet.
