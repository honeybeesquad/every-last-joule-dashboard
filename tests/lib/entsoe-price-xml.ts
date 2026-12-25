/**
 * Day-ahead prices in the form that ENTSO-E answers with (document type A44, curve type
 * A03): one TimeSeries a day, which lists a position only where the price changes.
 */

interface SeriesOptions {
  resolution?: "PT15M" | "PT60M";
  currency?: string;
  /** The number of the auction, for an area with more than one. */
  sequence?: number;
  /** A01 for a day-ahead price, A07 for an intraday one. */
  contract?: "A01" | "A07";
}

/** `prices` has the price of each position that is listed, from 1 on. Times are like "2026-12-03T23:00Z". */
export function priceSeries(
  start: string,
  end: string,
  prices: Record<number, number>,
  { resolution = "PT15M", currency = "EUR", sequence = 1, contract = "A01" }: SeriesOptions = {},
): string {
  const points = Object.entries(prices)
    .map(([position, price]) => `<Point><position>${position}</position><price.amount>${price}</price.amount></Point>`);
  return `<TimeSeries>
  <mRID>1</mRID>
  <auction.type>A01</auction.type>
  <businessType>A62</businessType>
  <in_Domain.mRID codingScheme="A01">10Y1001A1001A45N</in_Domain.mRID>
  <out_Domain.mRID codingScheme="A01">10Y1001A1001A45N</out_Domain.mRID>
  <contract_MarketAgreement.type>${contract}</contract_MarketAgreement.type>
  <currency_Unit.name>${currency}</currency_Unit.name>
  <price_Measure_Unit.name>MWH</price_Measure_Unit.name>
  <classificationSequence_AttributeInstanceComponent.position>${sequence}</classificationSequence_AttributeInstanceComponent.position>
  <curveType>A03</curveType>
  <Period>
    <timeInterval><start>${start}</start><end>${end}</end></timeInterval>
    <resolution>${resolution}</resolution>
    ${points.join("")}
  </Period>
</TimeSeries>`;
}

export const priceXml = (...series: string[]): string =>
  `<?xml version="1.0" encoding="utf-8"?><Publication_MarketDocument><type>A44</type>${series.join("")}</Publication_MarketDocument>`;
