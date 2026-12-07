import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

// The compact cartographic navigation dataset is independent of catalog
// membership. A country without a published Commons site is still navigable.
// Neither inclusion here nor an empty filter establishes catalog coverage.
const ROOT = process.cwd();
const SOURCE_PATH = path.join(ROOT, 'data/vendor/natural-earth/ne_110m_admin_0_countries.geojson');
const OUTPUT_PATH = path.join(ROOT, 'assets/map/commonworld-country-boundaries.geojson');
const boundaries = JSON.parse(await readFile(SOURCE_PATH, 'utf8'));
const identifiers = new Set();
const features = boundaries.features.map((feature) => {
  const id = feature.properties?.ADM0_A3;
  const name = feature.properties?.NAME_EN || feature.properties?.NAME;
  if (!id || !name || identifiers.has(id) || !['Polygon', 'MultiPolygon'].includes(feature.geometry?.type)) {
    throw new Error('invalid or duplicate cartographic boundary ' + id);
  }
  identifiers.add(id);
  return { type: 'Feature', id, properties: { ADM0_A3: id, NAME: name, NAME_EN: name }, geometry: feature.geometry };
});
if (!features.length) throw new Error('country navigation dataset would be empty');
const output = { type: 'FeatureCollection', features };
await mkdir(path.dirname(OUTPUT_PATH), { recursive: true });
await writeFile(OUTPUT_PATH, JSON.stringify(output) + '\n', 'utf8');
process.stdout.write('commonworld compact country navigation dataset built: ' + features.length + ' countries\n');