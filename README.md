# Quick Ledger

Quick Ledger is a minimalist personal finance tracker for recording a transaction in one line. The app runs in a web browser using HTML, CSS, and JavaScript. It stores records in that browser profile with localStorage and uses integer cents for USD amounts.

## Features

- The entry field focuses on load. Enter `+1500 Salary`, `-5.99 Coffee`, or `12 午餐`, then press Enter or click **Add**. An unsigned amount is an expense. Amounts accept up to two decimal places and descriptions are optional.
- History groups entries by local date, newest first, with signed USD amounts and local times. **Edit** changes the amount and description while keeping the original timestamp. **Undo** reverses the latest add or delete while its notification is visible.
- The fixed summary uses the current local month and year. Income is the sum of positive entries, expenses are the absolute sum of negative entries, and net is income minus expenses.
- Search descriptions and combine the search with a month or year and a transaction type. Filtered totals cover the matching records. The fixed summary continues to cover the current month and year.
- Use **Data tools** to export all records as CSV or JSON. JSON import validates the complete backup and asks for confirmation before replacing the current ledger. Use JSON for a lossless backup. CSV descriptions that could be interpreted as formulas are prefixed with an apostrophe.
- The theme follows the system preference until you set light or dark mode with the header button. The browser saves that preference.
- Clearing site data removes the ledger from that browser. Export a JSON backup to transfer records from localhost to your GitHub Pages URL, another browser profile, or another device.


## Tests

Run the model tests with Node.js 20 or later. No package installation is required.

```sh
node --test tests/ledger.test.cjs
```

| Browser test | Expected result |
| --- | --- |
| Add `+1500 Salary` with Enter and `-5.99 Coffee` with **Add** | Two rows appear. The input clears and regains focus after each save. In an empty ledger, month and year nets both read $1,494.01. |
| Enter `-1.234 Coffee` | An error appears and no entry is added. |
| Edit Coffee to `-6.25 咖啡` and search for `咖啡` | One matching expense appears with $6.25 in filtered expenses. The original timestamp remains. |
| Delete the expense, then choose **Undo** | The expense and its totals return. Add `-1 Test` and choose **Undo** to reverse an addition. |
| Refresh on the same URL, then filter by the current month and expense type | The saved records remain and only the matching expense is visible. |
| Export a JSON backup and CSV. Add a temporary transaction, then import the JSON backup and confirm | The original ledger returns. CSV has both original rows and preserves Chinese text. |
| Switch color mode, refresh, and try a narrow viewport | The theme persists and the summary stays at the bottom while the ledger scrolls. |

## Source files

- `index.html` contains the page structure, controls, and dialogs.
- `styles.css` defines responsive layout and both color modes.
- `ledger.js` contains parsing, storage, filtering, exact arithmetic, and export logic.
- `app.js` connects the model to the interface and manages browser interaction.
- `tests/ledger.test.cjs` exercises the model with deterministic fixtures and an in-memory storage adapter.
