# Quick Ledger

Quick Ledger is a minimalist personal finance tracker for recording a transaction in one line. The app runs in a web browser using HTML, CSS, and JavaScript. It stores records in that browser profile with localStorage and uses integer cents for USD amounts.

## Run locally

From this directory, start an optional static file server with Python 3.

```sh
python3 -m http.server 8000
```

Open [Quick Ledger on localhost](http://localhost:8000/). Use the same URL and browser profile for future visits to the same ledger. You can also open `index.html` directly for a quick look. Browsers vary in how they persist data for local files, so use localhost for persistence testing.

## Features

- The entry field focuses on load. Enter `+1500 Salary`, `-5.99 Coffee`, or `12 午餐`, then press Enter or click **Add**. An unsigned amount is an expense. Amounts accept up to two decimal places and descriptions are optional.
- History groups entries by local date, newest first, with signed USD amounts and local times. **Edit** changes the amount and description while keeping the original timestamp. **Undo** reverses the latest add or delete while its notification is visible.
- The fixed summary uses the current local month and year. Income is the sum of positive entries, expenses are the absolute sum of negative entries, and net is income minus expenses.
- Search descriptions and combine the search with a month or year and a transaction type. Filtered totals cover the matching records. The fixed summary continues to cover the current month and year.
- Use **Data tools** to export all records as CSV or JSON. JSON import validates the complete backup and asks for confirmation before replacing the current ledger. Use JSON for a lossless backup. CSV descriptions that could be interpreted as formulas are prefixed with an apostrophe.
- The theme follows the system preference until you set light or dark mode with the header button. The browser saves that preference.
- Clearing site data removes the ledger from that browser. Export a JSON backup to transfer records from localhost to your GitHub Pages URL, another browser profile, or another device.

## Deploy to GitHub Pages

1. Create a course submission repository on GitHub. Use a public repository if the assignment requires a publicly accessible URL.
2. Add the contents of this directory to the repository root, including the hidden `.nojekyll` file. Keep `index.html`, `styles.css`, `ledger.js`, and `app.js` together. Use `main` as the publishing branch, or select your repository's equivalent branch.
3. Open **Settings → Pages**. Under **Build and deployment**, choose **Deploy from a branch**, select `main` and **/(root)**, then save.
4. After deployment finishes, open the URL shown under **Settings → Pages**. A project site typically uses `https://USERNAME.github.io/REPOSITORY/`. Add a test transaction, refresh the page, and confirm it remains before sharing the link.

The site requires no build command or software installation for visitors. See [GitHub's publishing source instructions](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).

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
