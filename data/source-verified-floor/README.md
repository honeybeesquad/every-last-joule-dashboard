# Source-verified annual floor

How much renewable energy was lost in a calendar year, as counted by the bodies that run or oversee the grids. `<year>.csv` has the rows, `<year>.md` the totals, and `<year>-outside.csv` what is known but not counted, with the reason.

A row is in the count when all of this is true:

- **It is energy lost.** Output that was turned down or switched off, for a limit in the grid, because there was more of it than demand, or because the price was too low. Or water that went past turbines which had room for it.
- **An official body counted it:** the grid operator, the regulator or the official market monitor. A plant owner's own figure counts if the owner reports it to the regulator (Ontario's hydro).
- **It covers the calendar year,** all twelve months.
- **Anyone can check it.** The operator's files can be added up again with a script here, or the total is printed in a public report whose page the row names. The validation page has the source, the formula and what is left out.

These are not in the count:

- Sums made by think tanks, trade bodies, firms, studies and newspapers, unless an official body has the same figure.
- Settled deviations from a schedule, orders without a volume, capacity at risk, and a rate times the output.
- Power that a plant had sold and then bought back. In Spain, wind and solar plants do that when others are turned up for the grid (10.1 TWh in 2025). The grid operator does not call it lost, and most of it was never there.
- Fiscal years, and years with missing months.

**Operators revise their files,** so a count holds for the day in the name of its table. Brazil's first estimate for 2025 was 37.2 TWh of wind and solar in September 2026 and is 28.5 since December.

**Where an operator publishes two figures, the final one counts.** For Brazil's wind and solar that is 23.5 TWh. The difference to the first estimate is in the list of what is outside.

**A missing row is not a zero.** It means that no such count is known. That is why this is a floor, and why it cannot be compared with the site's 30-day total: the site also shows estimates.

**The rows do not all count the same causes.** Most bodies count only what they ordered. Stops because of a low price are in the rows of France and the Netherlands, whose operators estimate them, and in markets where the dispatch itself turns plants down by price: Australia, California, New York and New England. For the other countries they are missing, and what is known about them is in the list of what is outside.

Some rows have ids that are not on the site, because the count covers another area than a region there. `chile-sen-solar` is the solar of Chile's whole national grid, `caiso` California's wind and solar together, `nem-qld-solar` all large solar plants in Queensland.

To make a year again:

```sh
npx tsx scripts/research/operator-calendar-year.ts 2025       # Great Britain, Spain, Poland, Australia: some 150 MB of downloads
node scripts/research/brazil-ons-calendar-year.mjs 2025       # Brazil's wind and solar
npx tsx scripts/research/brazil-ons-hydro-spill.ts 2018 2026  # Brazil's hydro
npx tsx scripts/research/chile-cen-annual-floor.ts 2025       # Chile's wind and solar
node scripts/research/source-verified-floor.mjs 2025          # puts all of it together
```

The published totals (`docs/research/<date>-published-volumes-<year>.csv`), Cyprus's days and the list of what is outside are typed from the reports.
