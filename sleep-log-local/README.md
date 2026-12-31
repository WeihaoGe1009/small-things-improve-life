# Sleep Time Log

A small, local-first sleep time dashboard. Any LLM may turn your own
description into JSON; the dashboard displays that JSON and calculates
rolling averages. No LLM API, ChatGPT account, server database, or third-party
JavaScript is required.

## Quick start

1. Clone or download this repository.
2. From the repository root, serve the static dashboard on your computer:

   ```sh
   python3 -m http.server 8000 --bind 127.0.0.1
   ```

   On Windows, replace `python3` with `py` or `python` if needed.
3. Open `http://127.0.0.1:8000/dashboard/` in a browser.
4. Copy the prompt in `prompt.md` into your preferred LLM after describing
   your sleep. Paste the resulting JSON into the dashboard, or upload a JSON
   file. `examples/sample.json` is fictional and useful for a first test.

A static web server is recommended because browser storage for `file://`
pages varies. Keep using the same origin (hostname and port) and browser
profile to access saved records.

## What is included

| File | Purpose |
| --- | --- |
| `prompt.md` | Instructions for the LLM, including all categorization and daily calculations |
| `template.json` | Blank daily record |
| `schema.json` | Machine-readable data contract |
| `examples/sample.json` | A fictional, fully populated record |
| `dashboard/index.html` | English-language interface |
| `dashboard/style.css` | Responsive styling |
| `dashboard/app.js` | Offline data storage, display, rolling averages, import and export |
| `dashboard/model.js` | Independent record validation, timeline and rolling-window helpers |

## Data and privacy

- The dashboard stores records in your browser's IndexedDB. No records are
  transferred to the hosting server by the dashboard.
- Import a single record or an exported JSON array. Duplicate dates require
  confirmation before replacement.
- Edit or delete a record, clear all records, or export JSON/CSV.
- Browser data can be lost if you clear site data, change browsers, use a
  different origin, or use a private browsing session. Export JSON regularly.
- The supplied example is fictitious. Do not commit your personal logs,
  exports, credentials, or browser data to a public repository.

## Data model

The recorded interval begins at evening bedtime and ends at the next actual
rise from bed. The date is the date of rising. Timestamps are local times
without a timezone suffix. Durations are minutes, and unknown values are
`null`. Zero is a known or explicitly approximated value, not missing data.

The supplied prompt uses 08:20 as the default boundary for classifying
morning wake events. Users may change that time in the prompt to match their
own routine; the dashboard does not enforce a cutoff. The LLM performs the
categorization and computes daily summary metrics.
The dashboard validates the structure, preserves the supplied values, draws
time intervals using the categorized events, and calculates arithmetic means
over the selected 3-, 7-, or 15-calendar-day window, ending on the selected
date. Null or unrecorded days are excluded from the relevant metric's mean.
No naps, medication, symptom data, original narratives, or sleep scoring
are part of this schema.

## AI Disclaimer

This project was developed with the assistance of generative AI (ChatGPT).
Although automated tests have been performed, the code may contain errors,
limitations, or unintended behavior. Users should review and independently
validate the code and its outputs before relying on them.

LLM-generated records may contain incorrect timestamps, classifications, or
calculations. Check the extracted JSON before importing it, especially when
information is incomplete. The dashboard does not independently verify or
recalculate daily summary metrics.

This project is intended for personal time tracking and data visualization,
not for medical diagnosis, clinical assessment, or treatment recommendations.

## License

MIT. See `LICENSE`.

## Optional development checks

The dashboard does not require Node.js. If Node.js is installed, run
`node --test tests/*.test.js` from the repository root to run the included
model tests. No npm installation is required.
