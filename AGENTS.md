# AGENTS.md: Webshop import

Converts a supplier price list (CSV) into the webshop's import CSV (`webshop_import_minta.csv` is the target format).
Product names and colours are in Hungarian, sizes in EU, and prices are gross HUF ending in …990. Any row that can't be converted with
certainty goes to the "Ellenőrizendő" (review) list with a reason. **Never guess.**

## Map

| File | Role |
|---|---|
| `converter.js` | **All conversion logic** (UMD module, shared by Node and the browser). Config, dictionaries, parsing, validation, output building. |
| `convert.js` | CLI (writes `webshop_import.csv`, `ellenorizendo.csv`, `ellenorizendo_import.csv`): `node convert.js [file.csv] [outDir]`. With no argument it uses the newest CSV in `input/`. |
| `index.html` | Review UI (vanilla JS, no build step). Uses `converter.js` through `window.Converter`. |
| `serve.py` | Local server, standard library only: static files + `/api/inputs`, `/api/input`, `/api/open-input`, `/api/pick-folder`, `/api/export`, `/api/shutdown`. |
| `start.bat` | Starts `serve.py --open`. **Must keep CRLF line endings** (LF breaks cmd parsing). |
| `input/` | Where the user drops supplier files. `output/` is the default export folder. |
| `assets/`, `tools/` | Icon (`tools/make_icon.py`) and shortcut generator (`tools/create_shortcut.ps1`). |

## Conventions
- No dependencies: vanilla JS, standard-library Python. Don't add npm or pip packages for the core flow.
- Everything the user sees (UI, issue messages, CSV review list) is **Hungarian**. Code comments may be Hungarian or English.
- Business rules live only in `converter.js`. The UI and CLI must not duplicate them.
- `serve.py` only writes the whitelisted file names (`ALLOWED_FILES`) and only reads `.csv` files inside `input/`. Keep it that way.
- The page must keep working without the server (opened from `file://`): file picker / drag-and-drop, with download as the fallback.
- EU half sizes are written with a **decimal comma** (`42,5`, via `formatEuSize`). With `42.5`, Hungarian Excel shows the cell as a date ("máj.42").
- A row may go into the import file only if `isExportable(row)` is true. Approval in the UI is the only way a flagged row gets in.
- `ellenorizendo_import.csv` (`buildReviewImport`) holds the not-yet-approved, not-excluded flagged rows in the *same* import format, with suggestions filled in and unknowns left empty. Keep its header identical to `IMPORT_HEADER`. Add any new output file to `ALLOWED_FILES` in `serve.py` and to the export in `index.html`.

## Baseline (regression check)
`node convert.js input/supplier_pricelist.csv` must keep giving **27 rows → 19 importable, 8 for review**.
The flagged rows are CCL-NV-UK9, HTS-BG-9, HTS-BG-10, SLO-CH-7, SLO-CH-8, the duplicate LS15-GR, CS3-WH-LXL and TEE-WH-M.
If a change alters this, it must be intentional and explained.

---

## Playbook: a new input format arrives

### 1. Inspect before coding
Open the new file and write down:
- **Encoding / BOM**: UTF-8? Hungarian Excel exports are often Windows-1250. `parseCSV` assumes UTF-8 text, and the browser's `file.text()` / `fetch().text()` decode as UTF-8.
- **Separator**: `;` `,` or tab. `parseCSV(text, sep)` takes a separator, but `convert()` callers currently always use `;`.
- **Header names** and which column carries each canonical field (table below). Look for new fields too (EAN, category, brand, currency column, gross price).
- **Value conventions**: decimal mark, currency (EUR? HUF? USD?), net or gross price, size system (US/UK/EU/cm/apparel), gender labels, colour language, empty cells, and multi-value cells (e.g. `"38-42"`, `"Black, White"`).
- **Row semantics**: is it one row per variant (like now), one row per product with sizes in columns, or several sheets/files?

### 2. Classify the change
| Case | What to do |
|---|---|
| **A. Same columns, new values** (new product, colour, size) | Only extend the dictionaries in `converter.js`: `PRODUCT_NAMES`, `COLORS`, `US_TO_EU`/`UK_TO_EU`, `APPAREL_SIZES`, `GENDER_PREFIX`. Unknown values must keep producing an issue, not a fallback. |
| **B. Different column names / order** | Add a **format profile** (step 3). |
| **C. Different meaning** (other currency, gross prices, EU or cm sizes, wide layout) | Profile + normalisation functions (step 3–4). Flag what can't be mapped with certainty. |
| **D. Different output** (the webshop's format changed) | Not an input change: edit `IMPORT_HEADER` / `buildImport` and compare against a new sample from the webshop. |

### 3. Implement format profiles (do this the first time a second format appears)
Right now the supplier's column names are hard-coded. These are the coupling points to update:
- `converter.js` `convert()`: reads `r['Supplier SKU']`, `'Style Name'`, `'Colour'`, `'Gender'`, `'Size'`, `'Net Price (EUR)'`, `'Qty'`, builds `original` from them and groups price suggestions by `'Style Name'|Gender`.
- `convert.js`: prints `original['Supplier SKU']`.
- `converter.js` `buildReview()`: uses `original['Supplier SKU']`.
- `index.html`: search, grouping fallback, the "Eredeti" column and the detail header read `original['Style Name']`, `.Colour`, `.Size`, `['Net Price (EUR)']`, `['Supplier SKU']`.

Refactor like this:
1. Define canonical source fields: `sku, style, color, gender, size, netPrice, currency, qty` (add more only when a format provides them).
2. Add `FORMATS` in `converter.js`, one entry per supplier format:
   ```js
   { id: 'supplier-a-v1', label: 'Supplier A (EN, EUR nettó)',
     sep: ';', detect: header => header.includes('Supplier SKU') && header.includes('Net Price (EUR)'),
     map: { sku: 'Supplier SKU', style: 'Style Name', color: 'Colour', gender: 'Gender', size: 'Size', netPrice: 'Net Price (EUR)', qty: 'Qty' },
     currency: 'EUR', priceIsNet: true, sizeSystem: 'auto' /* US/UK prefix in value */ }
   ```
   You can also use `normalize(rawRecord) => canonical` for formats that need more than renaming (wide layouts, split columns).
3. Detect the format from the header row (and the separator by trying `;` `,` `\t`). **If no profile matches, or more than one does, refuse the whole file with a clear Hungarian message**, never convert it with a best guess.
4. Make `convert()` work on canonical fields. Keep `original` as the untouched raw record (all source columns) so the UI's "Eredeti adat" panel shows exactly what the supplier sent. Replace the UI/CLI reads of specific source columns with canonical fields (`r.src.sku`, …) and show the detected format's `label` in the UI header.
5. Keep the Hungarian dictionaries shared across formats. Per-format overrides only when one supplier really names things differently.

### 4. Rules for normalisation
- **Price**: convert to net EUR first, then the existing `calcPrice()` (×395 ×1.27, rounded **up** to …990). For a non-EUR currency, add an explicit rate to `CONFIG` and ask the user for it if it isn't given. For gross source prices, divide out the VAT explicitly. Malformed numbers (comma decimals, missing decimals, 0, negative) → issue, possibly with a suggestion, never silently fixed.
- **Size**: EU sizes pass through after validation. A cm/mondopoint or unknown system → issue unless a conversion table is added. A mixed system inside one product → issue (as with UK 9 today). Unisex US shoe sizes → issue.
- **Gender / colour / name**: unknown value → issue listing the raw value. Add it to the dictionary only once the Hungarian wording is known.
- **Duplicates**: exact duplicates are excluded and flagged; the same SKU with different data is flagged.
- Every issue message is Hungarian, names the raw value and says why it wasn't converted.

### 5. Verify
1. `node convert.js input/<new file>.csv`: check the counts and read every review reason. Each one must be a genuine ambiguity.
2. `node convert.js input/supplier_pricelist.csv` must still match the **baseline** above.
3. Diff the output header/column order against `webshop_import_minta.csv`. Title only on a product's first variant, options `Szín` / `Méret`, prices ending in 990.
4. `start.bat` (or `python serve.py 8765 --open`): the new file appears in the input dropdown, loads, rows open with original + converted data, approve/export works.
5. Keep a small fixture of the new format next to the old one (e.g. `input/` or a `samples/` folder) so future changes can be regression-checked.

### 6. Document
Add the new format and every judgement call (rates, size tables, how ambiguous values are treated) to `README.md` under "Döntések", in Hungarian, 1–2 sentences each.
