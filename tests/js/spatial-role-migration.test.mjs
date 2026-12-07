import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { geodesicDistanceMeters, isPracticeSiteAnchor, recordMatchesNearby, sortRecords, publicMapFeatureCollection, publicProjectNavigationTarget, referenceNavigationTarget, distinctMapProjectHits, recordLocationSummaries, recordSpatialRoleSummary, recordMatchesCountryGeometry, prepareIntentSearchIndex, hasPublicGeographicContext, filterRecords } from '../../assets/commonworld-core.mjs';

const manifest = JSON.parse(readFileSync(new URL('../../catalog/catalog.json', import.meta.url)));
const records = manifest.project_files.map(path => JSON.parse(readFileSync(new URL('../../catalog/' + path, import.meta.url))));
const byId = new Map(records.map(record => [record.id, record]));

test('all migrated source relationships have explicit independent roles and geometry status', () => {
  assert.equal(records.length, 120);
  assert.equal(records.flatMap(r => r.presence.geographic).length, 106);
  for (const record of records) {
    for (const location of record.presence.geographic) {
      assert.equal(typeof location.spatial_role, 'string', location.id);
      assert.equal(typeof location.geometry_status, 'string', location.id);
      if (location.mode === 'hidden') {
        assert.equal('geometry' in location, false, location.id);
        assert.equal(isPracticeSiteAnchor(location), false, location.id);
      }
    }
    if (!record.presence.geographic.length) assert.equal(typeof record.presence.digital.spatial_role, 'string', record.id);
  }
});

test('real organization and regional anchors do not count as nearby practice', () => {
  for (const id of ['foodsharing', 'acofop-peten-community-forests', 'repair-cafe-international']) {
    const record = byId.get(id);
    const point = record.presence.geographic[0].geometry.coordinates;
    assert.equal(recordMatchesNearby(record, point, 100_000_000), false, id);
  }
});

test('Gängeviertel distance is measured to its site anchor, not an uncertainty disk', () => {
  const record = byId.get('gaengeviertel-genossenschaft');
  const point = record.presence.geographic[0].geometry.coordinates;
  const offset = [point[0], point[1] + 0.001];
  const distance = geodesicDistanceMeters(point, offset);
  assert.equal(recordMatchesNearby(record, point, 0), true);
  assert.equal(recordMatchesNearby(record, offset, 0), false);
  assert.equal(recordMatchesNearby(record, offset, distance + 1), true);
});

test('unknown and coarse practice references are not promoted to nearby sites', () => {
  for (const metadata of [{}, { spatial_role: 'practice_site', geometry_status: 'orientation_only' }]) {
    const record = { presence: { geographic: [{ mode: 'exact', geometry: { type: 'Point', coordinates: [0,0] }, ...metadata }] } };
    assert.equal(recordMatchesNearby(record, [0,0], 0), false);
  }
  assert.equal(byId.get('wikipedia').presence.digital.spatial_role, 'location_independent_digital');
  assert.equal(byId.get('freifunk').presence.digital.spatial_role, 'distributed_network');
});

test('nearby sorting uses the same eligible geometry distance as filtering', () => {
  const practice = byId.get('gaengeviertel-genossenschaft');
  const organization = byId.get('foodsharing');
  const origin = organization.presence.geographic[0].geometry.coordinates;
  assert.equal(sortRecords([organization, practice], { sort: 'auto', nearbyOrigin: origin })[0], practice);
});


test('actual catalogue map uses only 18 source-bound site geometries, never an uncertainty polygon', () => {
  const features = publicMapFeatureCollection(records).features.filter(f => f.properties.project_id);
  assert.equal(features.length, 18);
  assert.equal(features.filter(f => f.geometry.type === 'Polygon').length, 1);
  for (const feature of features) {
    const location = byId.get(feature.properties.project_id).presence.geographic.find(l => l.id === feature.properties.location_id);
    assert.equal(location.geometry_status, 'site_anchor');
    assert.deepEqual(feature.geometry.coordinates, location.geometry.coordinates);
    assert.equal(feature.properties.spatial_role, location.spatial_role);
  }
  const foodsharing = byId.get('foodsharing');
  assert.equal(publicProjectNavigationTarget(publicMapFeatureCollection(records), foodsharing.id), null);
  assert.deepEqual(referenceNavigationTarget(foodsharing).center, foodsharing.presence.geographic[0].geometry.coordinates);
  const whole = { type:'Polygon', coordinates:[[[-180,-89],[180,-89],[180,89],[-180,89],[-180,-89]]] };
  assert.equal(recordMatchesCountryGeometry(foodsharing, whole), false);
});

test('overlapping hit targets retain every unique known Commons identity', () => {
  const feature = project_id => ({properties:{project_id}});
  assert.deepEqual(distinctMapProjectHits([feature('a'),feature('a'),feature('b'),feature('foreign'),null], new Set(['a','b'])), ['a','b']);
});

test('typed labels distinguish withheld locations, references and digital networks', () => {
  assert.match(recordSpatialRoleSummary(byId.get('foodsharing'),'de'), /Organisationsbezug/);
  assert.match(recordSpatialRoleSummary(byId.get('freifunk'),'de'), /Verteiltes Netzwerk/);
  assert.match(recordSpatialRoleSummary(byId.get('wikipedia'),'de'), /Ortsunabhängig/);
  assert.match(recordLocationSummaries(byId.get('great-lakes-commons'),'de')[0], /Bezug ohne öffentliche Geometrie/);
});


test('public text-only regional references remain discoverable without publishing hidden sites', () => {
  const record = {id:'synthetic-region', title:'Test common', presence:{geographic:[
    {id:'region', mode:'hidden', geometry_status:'reference_only', spatial_role:'regional_reference', label:'Publicreferenceunique'},
    {id:'protected', mode:'hidden', geometry_status:'withheld', spatial_role:'practice_site', label:'Protectedlabelunique'},
    {id:'unverified', mode:'hidden', geometry_status:'unverified_geometry', spatial_role:'practice_site', label:'Unverifiedlabelunique'},
  ],digital:{available:false}}};
  assert.equal(hasPublicGeographicContext(record),true);
  const index=prepareIntentSearchIndex([record]);
  assert.deepEqual(index.search({query:'Publicreferenceunique'}).map(r=>r.id),[record.id]);
  assert.deepEqual(index.search({query:'Protectedlabelunique'}),[]);
  assert.deepEqual(index.search({query:'Unverifiedlabelunique'}),[]);
  assert.equal(publicMapFeatureCollection([record]).features.length,0);
  assert.equal(recordMatchesNearby(record,[0,0],500000),false);
  assert.equal(hasPublicGeographicContext(byId.get('great-lakes-commons')),true);
  assert.equal(hasPublicGeographicContext(byId.get('wikipedia')),false);
});


test('explicit presence queries cannot confuse digital networks or orientation references with site roles', () => {
  const index = prepareIntentSearchIndex(records);
  const independent = records.filter(record => record.presence.digital?.available && record.presence.digital.spatial_role === 'location_independent_digital');
  const practices = records.filter(record => record.presence.geographic.some(isPracticeSiteAnchor));
  const dual = practices.filter(record => record.presence.digital?.available);
  const ids = values => values.map(value => value.id).sort();
  for (const [query, expected] of [
    ['ortsunabhängig', independent],
    ['location independent', independent],
    ['vor ort', practices],
    ['on site', practices],
    ['vor ort und digital', dual],
    ['on site and digital', dual],
  ]) {
    assert.deepEqual(ids(index.matchingRecords({query})), ids(expected), query);
    assert.deepEqual(ids(filterRecords(records, {query})), ids(expected), 'linear fallback: ' + query);
  }
  assert.equal(independent.length, 19);
  assert(!independent.some(record => record.id === 'open-food-network-australia'));
  assert(!practices.some(record => record.id === 'freifunk-hamburg'));
  assert(!practices.some(record => record.id === 'great-lakes-commons'));
  const onlyNetwork = prepareIntentSearchIndex([byId.get('freifunk-hamburg')]);
  assert.deepEqual(onlyNetwork.matchingRecords({query:'vor ort und digital'}), []);
  assert.deepEqual(onlyNetwork.matchingRecords({query:'ortsunabhängig'}), []);
});
