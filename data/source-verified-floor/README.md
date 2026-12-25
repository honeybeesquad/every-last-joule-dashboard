# Source-verified annual floor

How much renewable energy was lost in a calendar year, as counted by the bodies that run or oversee the grids. `<year>.csv` has the rows, `<year>.md` the totals, and `<year>-outside.csv` what is known but not counted, with the reason.

A row is in the count when all of this is true:

- **It is energy lost.** Output that the grid operator, or its market dispatch, turned down. Or water that went past turbines which had room for it.
- **An official body counted it:** the grid operator, the regulator or the official market monitor. A plant owner's own figure counts if the owner reports it to the regulator (Ontario's hydro).
- **It covers the calendar year,** all twelve months.
- **Anyone can check it.** The operator's files can be added up again with a script here, or the total is printed in a public report whose page the row names. The validation page has the source, the formula and what is left out.

These are not in the count:

- Output that owners stop by themselves because the price is too low, whoever counted it. Nobody told those plants to stop.
- Settled deviations from a schedule, orders without a volume, capacity at risk, and a rate times the output.
- Sums made by think tanks, trade bodies, firms and newspapers, unless an official body prints the same figure.
- Fiscal years, and years with missing months.

**A missing row is not a zero.** It means that no such count is known. That is why this is a floor, and why it cannot be compared with the site's 30-day total: the site also shows estimates.

Some rows have ids that are not on the site, because the count covers another area than a region there. `chile-sen-solar` is the solar of Chile's whole national grid, `caiso` California's wind and solar together, `nem-qld-solar` all large solar plants in Queensland.

To make a year again:

```sh
npx tsx scripts/research/operator-calendar-year.ts 2025      # Great Britain, Spain, Poland, Australia: some 150 MB of downloads
node scripts/research/brazil-ons-calendar-year.mjs 2025      # Brazil's wind and solar
node scripts/research/source-verified-floor.mjs 2025         # puts all of it together
```
