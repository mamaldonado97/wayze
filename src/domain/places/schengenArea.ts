// Members on 2026-12-31. Cyprus and Ireland are in the EU but not in the Schengen area.
const SCHENGEN_COUNTRY_CODES: ReadonlySet<string> = new Set(
  'AT BE BG CH CZ DE DK EE ES FI FR GR HR HU IS IT LI LT LU LV MT NL NO PL PT RO SE SI SK'.split(
    ' ',
  ),
);

/** Whether flights between this country (ISO 3166-1 alpha-2) and Spain have no passport control. */
export function isSchengenCountry(countryCode: string): boolean {
  return SCHENGEN_COUNTRY_CODES.has(countryCode);
}
