// Builds src/infrastructure/places/airports.json from OurAirports (public domain,
// https://ourairports.com/data/): the airports with scheduled passenger flights and an IATA code.
// Run with `npm run airports` when the list needs refreshing.
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const SOURCE_URL = 'https://davidmegginson.github.io/ourairports-data/airports.csv';
const OUTPUT_PATH = fileURLToPath(
  new URL('../src/infrastructure/places/airports.json', import.meta.url),
);
const PASSENGER_AIRPORT_TYPES = new Set(['large_airport', 'medium_airport', 'small_airport']);
const COORDINATE_DECIMALS = 4;

// Spanish names of cities whose English name (OurAirports' `municipality`) is different, so
// that "Praga" or "Atenas" find their airport. The app shows the Spanish name when there is one.
const SPANISH_CITY_NAMES = {
  Algiers: 'Argel',
  Amsterdam: 'Ámsterdam',
  Athens: 'Atenas',
  Basel: 'Basilea',
  Beijing: 'Pekín',
  Belgrade: 'Belgrado',
  Berlin: 'Berlín',
  Bologna: 'Bolonia',
  Bordeaux: 'Burdeos',
  Brussels: 'Bruselas',
  Bucharest: 'Bucarest',
  Cairo: 'El Cairo',
  'Cape Town': 'Ciudad del Cabo',
  Cologne: 'Colonia',
  Copenhagen: 'Copenhague',
  Dublin: 'Dublín',
  Edinburgh: 'Edimburgo',
  Florence: 'Florencia',
  Frankfurt: 'Fráncfort',
  'Frankfurt am Main': 'Fráncfort',
  Geneva: 'Ginebra',
  Genoa: 'Génova',
  Gothenburg: 'Gotemburgo',
  Hamburg: 'Hamburgo',
  Istanbul: 'Estambul',
  Krakow: 'Cracovia',
  Kraków: 'Cracovia',
  Lisbon: 'Lisboa',
  Ljubljana: 'Liubliana',
  London: 'Londres',
  'Los Angeles': 'Los Ángeles',
  Luxembourg: 'Luxemburgo',
  Marrakesh: 'Marrakech',
  Marseille: 'Marsella',
  'Mexico City': 'Ciudad de México',
  Milan: 'Milán',
  Montreal: 'Montreal',
  Moscow: 'Moscú',
  Mumbai: 'Bombay',
  Munich: 'Múnich',
  Naples: 'Nápoles',
  'New Delhi': 'Nueva Delhi',
  'New Orleans': 'Nueva Orleans',
  'New York': 'Nueva York',
  Nice: 'Niza',
  Philadelphia: 'Filadelfia',
  Porto: 'Oporto',
  Prague: 'Praga',
  Rome: 'Roma',
  Seoul: 'Seúl',
  Singapore: 'Singapur',
  Sofia: 'Sofía',
  Stockholm: 'Estocolmo',
  Tangier: 'Tánger',
  Thessaloniki: 'Salónica',
  Tokyo: 'Tokio',
  Tunis: 'Túnez',
  Turin: 'Turín',
  Venice: 'Venecia',
  Vienna: 'Viena',
  Vilnius: 'Vilna',
  Warsaw: 'Varsovia',
  Zurich: 'Zúrich',
};

/** Splits a CSV text into rows of fields, honouring quoted fields with commas and quotes. */
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let isQuoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (isQuoted) {
      if (character === '"' && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (character === '"') {
        isQuoted = false;
      } else {
        field += character;
      }
    } else if (character === '"') {
      isQuoted = true;
    } else if (character === ',') {
      row.push(field);
      field = '';
    } else if (character === '\n') {
      row.push(field.replace(/\r$/, ''));
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += character;
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

const ENGLISH_CITY_NAME_PATTERNS = Object.entries(SPANISH_CITY_NAMES).map(
  ([englishName, spanishName]) => [new RegExp(`\\b${englishName}\\b`), spanishName],
);

/** Spanish names of the cities an airport's own name mentions: "Athens Eleftherios…" is in Atenas. */
function findSpanishCityNamesIn(airportName) {
  return ENGLISH_CITY_NAME_PATTERNS.filter(([pattern]) => pattern.test(airportName)).map(
    ([, spanishName]) => spanishName,
  );
}

function roundCoordinate(value) {
  return Number(Number(value).toFixed(COORDINATE_DECIMALS));
}

const response = await fetch(SOURCE_URL);
if (!response.ok) {
  throw new Error(`OurAirports answered ${String(response.status)}`);
}
const [header, ...rows] = parseCsv(await response.text());
const column = (name) => header.indexOf(name);
const columns = {
  type: column('type'),
  name: column('name'),
  latitude: column('latitude_deg'),
  longitude: column('longitude_deg'),
  country: column('iso_country'),
  city: column('municipality'),
  scheduledService: column('scheduled_service'),
  iataCode: column('iata_code'),
  keywords: column('keywords'),
};

// One entry per airport, as a tuple to keep the file small: [IATA code, name, city (in Spanish
// when it has its own name), ISO country code, latitude, longitude, other names to search by].
const airports = rows
  .filter(
    (row) =>
      PASSENGER_AIRPORT_TYPES.has(row[columns.type]) &&
      row[columns.scheduledService] === 'yes' &&
      /^[A-Z]{3}$/.test(row[columns.iataCode] ?? ''),
  )
  .map((row) => {
    const city = row[columns.city];
    const spanishCity = SPANISH_CITY_NAMES[city];
    const otherNames = [
      spanishCity === undefined ? '' : city,
      ...findSpanishCityNamesIn(row[columns.name]),
      row[columns.keywords],
    ]
      .filter((names) => names !== '')
      .join(', ');
    return [
      row[columns.iataCode],
      row[columns.name],
      spanishCity ?? city,
      row[columns.country],
      roundCoordinate(row[columns.latitude]),
      roundCoordinate(row[columns.longitude]),
      otherNames,
    ];
  })
  .sort((first, second) => first[0].localeCompare(second[0]));

await writeFile(OUTPUT_PATH, `${JSON.stringify(airports)}\n`);
console.log(`Wrote ${String(airports.length)} airports to ${OUTPUT_PATH}`);
