# Garment size-set grading calculator

Enter the base-size measurements of a style and a grade increment for each one. You get the full graded
measurement chart across the size set (S–XXL, XS–XXXL or numeric sizes such as 28–40), worked out
exactly and ready to print. Part of **Open MSME**, free open-source tools for micro and small businesses
in India and the Philippines.

## What it does

- You list the sizes smallest first, pick the base size, and add measurements (points of measure: chest,
  waist, body length, sleeve...). Each measurement gets its base-size value and an increment that is either
  **the same every step** or **different per step** (for example +4 cm up to L, then +5 cm).
- The chart walks out from the base: sizes above the base add the increments, sizes below subtract them.
  The base column is marked, and every row shows the grade rule it came from.
- Units: cm (up to 2 decimals) or inch (up to 3 decimals, or fractions in halves to 32nds: `22 1/2`, `3/8`, `¼`).
- Print / Save PDF prints the chart with its style name, unit, base size, size list and the date printed.
- The chart is kept in this browser's local storage and comes back when you reopen the page.

## Who it's for

Pattern makers, tailoring units and dress designers who grade size sets by hand today.

## The named rules it implements

No law, standard or published size chart is built in. The only rules are the tool's own arithmetic and
checks:

| Rule | Source | Checked |
|------|--------|---------|
| value(size) = base ± the sum of the step increments between the base and that size | Ordinary incremental grading arithmetic; the increments are the user's | n/a, nothing looked up |
| A step larger than 20% of the base value triggers a typo warning | This tool's own check, not an industry rule | n/a |
| Letter-size order XXXS … 6XL; XXL = 2XL, XXXL = 3XL, XXXXL = 4XL, XXS = 2XS, XXXS = 3XS | Common naming, used only to warn about order and to refuse a size typed two ways | n/a |

## Install and run

It is a static page: no build, no dependencies, no network calls.

```sh
python3 -m http.server 8137    # then open http://localhost:8137/
node --test                    # runs test/grading.test.cjs
```

## Scope and accuracy

- **Exact, no rounding.** Values are held as whole numbers of 1/100 cm or 1/4000 inch, so 1/32 inch and
  0.001 inch are both exact and long chains of small increments never drift. Each row prints with one
  decimal count (or as fractions when every value is a whole number of 32nds).
- **It refuses rather than guesses.** A blank increment is an error, not 0. A comma is read only as a
  thousands separator (`1,000`, `1,00,000`); `1,5` is refused. A size that works out at 0 or less, a missing
  base size, or an unreadable figure marks the chart INCOMPLETE on screen and on the printout.
- **Context changes.** Changing the size set never moves a per-step increment onto a different step: steps
  that no longer exist are named and ignored, and new steps start blank. Switching cm ↔ inch empties every
  number. Nothing is converted.
- **It does not** supply grade rules, size standards, ease or tolerances; grade the pattern pieces
  themselves (no CAD, nest or marker output); convert units; or export a spreadsheet.
- **Your data.** The chart lives only in this browser's local storage on this device. Anyone who can use this
  browser profile can read it; clearing site data deletes it. Separate devices do not sync. Nothing is sent
  anywhere.

MIT licensed.
