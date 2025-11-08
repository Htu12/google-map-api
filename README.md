# Google Maps Geocoding via SerpAPI (CSV → latitude/longitude)

This tool reads a CSV file, geocodes an address column using SerpAPI's Google Maps engine, and writes a new CSV with two extra columns: `latitude` and `longitude`. It also saves raw API responses per-row into `Debugs/` for troubleshooting.

The code is minimal and opinionated for a specific input CSV structure (address in the 4th column). You can easily adjust the column index, input/output paths, throttle timing, and normalization rule in `index.js`.

## What it does

- Reads `./nhansu_vii_ttlt.csv`
- Assumes the address is in the 4th column (index 3). See “Change address column” below.
- Normalizes addresses by appending ", Bắc Ninh" if not present
- Calls SerpAPI (Google Maps) to get coordinates
- Appends `latitude,longitude` to each row and writes to `./Result/nhansu_vii_ttlt_geocoded.csv`
- Writes raw responses to `./Debugs/debug_geo_{row}.json` for each processed line
- Throttles requests (`throttleMs = 2000` by default) to respect rate limits

## Requirements

- Node.js 18+ (recommended)
- A SerpAPI account and API key (costs/limits apply)
- Internet connectivity

## Install

```powershell
# From the repository root
npm install
```

## Configure your API key

Put your SerpAPI key into `config.json`:

```json
{
	"API_KEY": "your_api_key_here"
}
```

Do not commit real keys to source control.

## File layout and defaults

Edit these in `index.js` under the `#C` object if needed:

- `pathCsv`: `./nhansu_vii_ttlt.csv` (input)
- `pathApiKey`: `./config.json`
- `outCsv`: `./Result/nhansu_vii_ttlt_geocoded.csv` (output)
- `throttleMs`: `2000` (2 seconds between requests)

## CSV expectations

- Header row required
- Address column is the 4th column (zero-based index 3)
- The current parser uses a simple `line.split(",")`. That means commas inside values are NOT supported unless you pre-clean your data. If your addresses can contain commas, consider switching to a proper CSV parser (e.g., `csv-parse` or `papaparse`) and updating `#getAddressList()` accordingly.

Example (simple):

```
id,name,phone,address
1,Nguyen Van A,0900000000,Phuong ABC Bac Ninh
2,Tran Thi B,0900000001,Duong XYZ Bac Ninh
```

## Run

```powershell
node index.js
```

What you’ll see:

- Logs in the console; non-fatal errors per row are printed but don’t stop the run
- Per-row JSON responses saved to `Debugs/debug_geo_{i}.json`
- Final CSV written to `Result/nhansu_vii_ttlt_geocoded.csv`

## How it works (brief)

- API call: SerpAPI `engine=google_maps` with query `q=<normalized address>`
- Extraction: prefers `place_results.gps_coordinates` and falls back to the first `local_results` item if available
- Normalization: if the address string does not include `Bắc Ninh`, the code appends ", Bắc Ninh"
- Throttling: waits `throttleMs` between rows to avoid rate limiting

## Customization

1) Change address column index:

In `#getAddressList()` inside `index.js`, the code uses `cells[3]`. Change `3` to match your CSV’s address column index.

2) Change normalization rule:

`#normalizeAddress(address)` currently appends ", Bắc Ninh" when missing. Modify or remove as needed.

3) Limit number of rows (for testing):

In `run()`, there is a commented `limit` example. Uncomment and adjust to process only a subset while testing.

4) Adjust throttling:

Increase or decrease `#C.throttleMs` to balance speed and rate limits/costs.

## Troubleshooting

- Error: “Thiếu API_KEY trong config.json” → Ensure `config.json` contains a valid `API_KEY`.
- Error: “CSV không có dữ liệu.” → Ensure your input CSV exists and has a header plus at least one data row.
- Wrong/missing coordinates → Inspect `Debugs/debug_geo_{i}.json` to see the raw response and refine the query/normalization.
- Addresses contain commas → Pre-clean your CSV or switch to a real CSV parser; the current `split(",")` is naïve by design.
- Rate limits or quota → Increase `throttleMs`, reduce test size, or upgrade your SerpAPI plan.

## Notes on costs and rate limits

Each row triggers an API request and consumes credits per SerpAPI pricing. The default throttling is 1 request every 2 seconds; tune based on your plan and limits.

## License

ISC. See `LICENSE`.

## Next ideas

- Use a proper CSV parser to support quoted fields and embedded commas
- Add retries with exponential backoff for transient errors
- Batch runs and checkpointing (resume from last successful row)
- Environment variable support for API key (e.g., `process.env.SERPAPI_KEY`)