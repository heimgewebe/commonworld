import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  APPROXIMATE_AGGREGATE_K,
  COMMONS_TYPE_CODES,
  COMMONS_TYPE_COLOR_TOKENS,
  COMMONS_TYPE_LABELS,
  COMMONS_TYPE_VALUES,
  GEOGRAPHIC_IMPRESSION_LEVELS,
  DEFAULT_CAMERA,
  MAX_MAP_ZOOM,
  MAP_GEOMETRY_DIAGNOSTIC_SAMPLE_INTERVAL,
  MAP_GEOMETRY_SAMPLE_INTERVAL_MS,
  DIGITAL_LAYER_TRANSITION_MS,
  DIGITAL_RING_FIELDS,
  DIGITAL_ROOT_PATH,
  DIGITAL_TAXONOMY,
  LAYERS,
  ORBIT_PROFILES,
  bidiIsolateForLocale,
  binaryFragment,
  binaryName,
  buildDigitalPresentationTree,
  cameraFromSearch,
  commonsTypeLabel,
  countryCompositionFeatureCollection,
  deriveCommonsType,
  deriveDigitalProjectPath,
  deriveLayer,
  digitalPresentationTreeConstructionCount,
  digitalPathFromLegacyLayer,
  digitalLayerCamera,
  filterRecords,
  globeHorizonCoordinates,
  hasDigitalPresence,
  mapFailurePolicy,
  mapTileCacheZoomLevels,
  projectedGlobeCircle,
  publicGeographicLocations,
  publicGeographicRepresentationKind,
  publicMapFeatureCollection,
  publicProjectNavigationTarget,
  quantizeSpherePixel,
  representativeGeometryPoint,
  representativeGeometryPoints,
  evidencedRelations,
  geodesicDistanceMeters,
  locationMatchesCountryGeometry,
  recordMatchesCountryGeometry,
  recordMatchesNearby,
  prepareCatalogProjection,
  prepareIntentSearchIndex,
  PUBLIC_MAP_COLLECTION_CACHE_LIMIT,
  recordActivityNotice,
  recordLocationSummaries,
  recordPresentationLabel,
  ribbonRepeatCount,
  RING_ORBIT_MIN_DURATION_S,
  RING_ORBIT_MAX_DURATION_S,
  SPHERE_RING_BUNDLE_CHILD_LIMIT,
  SPHERE_RING_IDENTITY_PREVIEW_LIMIT,
  SPHERE_RING_LABEL_MAX_CHARS,
  sphereRingBundleProjection,
  sphereRingBundleScaleOffsets,
  sphereRingBundleVisibleChildCount,
  sphereRingLabelAssignments,
  sphereRingLabelLength,
  normalizeDigitalPath,
  normalizePresenceFilterValues,
  ringOrbitDirection,
  ringOrbitDuration,
  ringOrbitStartAngle,
  safeExternalHttpsUrl,
  sampledDiagnosticPublicationDue,
  SORT_VALUES,
  sortRecords,
  searchFromState,
  serializeDigitalPath,
  semanticLocationLine,
  semanticZoomLevel,
  sphereDetailLevel,
  sphereLayout,
  sphereOpacityForGlobeRatio,
  sphereRingFontSize,
  sphereRingPrimaryIndices,
  sphereRingStrokeWidth,
  stateFromSearch,
  validateDigitalTaxonomy,
  visibleDigitalNodes,
} from '../../assets/commonworld-core.mjs';
import { wave1LocalePackReady } from '../../assets/commonworld-i18n.mjs';

await wave1LocalePackReady;

function loadPublicCatalogRecords() {
  const manifest = JSON.parse(readFileSync(new URL('../../catalog/catalog.json', import.meta.url), 'utf8'));
  return manifest.project_files.map((relative) => JSON.parse(readFileSync(new URL(`../../catalog/${relative}`, import.meta.url), 'utf8')));
}

test('all six digital presentation layers remain ordered', () => {
  assert.deepEqual(LAYERS.map(({ id }) => id), [
    'knowledge_data',
    'software_infrastructure',
    'media_culture',
    'learning_education',
    'communication_networks',
    'mixed_other',
  ]);
});

test('layer derivation uses catalog themes without overrides', () => {
  assert.equal(deriveLayer({ themes: ['knowledge', 'open-data'], presence: { digital: { available: true } } }), 'knowledge_data');
  assert.equal(deriveLayer({ themes: ['open-data', 'infrastructure'], presence: { digital: { available: true } } }), 'mixed_other');
  assert.equal(deriveLayer({ themes: ['education'], presence: { digital: { available: false } } }), null);
});

test('Commons types follow the proposal vocabulary and derive from explicit theme rules', () => {
  assert.deepEqual(COMMONS_TYPE_LABELS, {
    knowledge: 'Wissen und Daten',
    software: 'Software und Infrastruktur',
    culture: 'Kultur und Medien',
    'food-seeds': 'Saatgut und Ernährung',
    water: 'Wasser und Bewässerung',
    energy: 'Energie',
    'housing-land': 'Boden und Wohnen',
    'health-care': 'Pflege und Gesundheit',
    'tools-repair': 'Werkzeuge, Reparatur und Fertigung',
    'community-network': 'Gemeinschaftsnetz',
    other: 'Andere',
  });
  assert.deepEqual(COMMONS_TYPE_VALUES, [
    'knowledge', 'software', 'culture', 'food-seeds', 'water', 'energy',
    'housing-land', 'health-care', 'tools-repair', 'community-network', 'other',
  ]);
  const cases = [
    [['open-data', 'infrastructure'], 'knowledge'],
    [['open-source', 'open-data'], 'software'],
    [['open-media', 'creative-commons'], 'culture'],
    [['food', 'platform', 'open-source'], 'food-seeds'],
    [['water', 'food'], 'water'],
    [['energy', 'network'], 'energy'],
    [['housing', 'shared-space'], 'housing-land'],
    [['health', 'open-source'], 'health-care'],
    [['open-hardware', 'education'], 'tools-repair'],
    [['communication', 'community-network'], 'community-network'],
    [['commons-governance', 'cooperative-economy'], 'other'],
  ];
  for (const [themes, expected] of cases) assert.equal(deriveCommonsType({ themes }), expected, themes.join(','));
  assert.equal(deriveCommonsType({ commons_type: 'water', themes: ['health'] }), 'water', 'an explicit valid catalog value must win');
  assert.equal(deriveCommonsType({ commons_type: 'invalid', themes: ['health'] }), 'other', 'invalid explicit values fail closed instead of falling back to themes');
  assert.equal(deriveCommonsType({ commons_type: null, themes: ['health'] }), 'other', 'null explicit values fail closed instead of falling back to themes');
  assert.equal(commonsTypeLabel('community-network'), 'Gemeinschaftsnetz');
  assert.equal(commonsTypeLabel({ themes: ['repair'] }), 'Werkzeuge, Reparatur und Fertigung');
});


test('external catalogue links require canonical credential-free HTTPS URLs', () => {
  assert.equal(safeExternalHttpsUrl('https://example.org/path?q=commons'), 'https://example.org/path?q=commons');
  assert.equal(safeExternalHttpsUrl('https://EXAMPLE.org:443/a/../b'), 'https://example.org/b');
  assert.equal(safeExternalHttpsUrl('https://xn--bcher-kva.example.com'), 'https://xn--bcher-kva.example.com/');
  assert.equal(safeExternalHttpsUrl('https://example.org:8443/path'), 'https://example.org:8443/path');
  for (const value of [
    null,
    42,
    '',
    ' https://example.org',
    'https://example.org ',
    '/relative',
    'http://example.org',
    'javascript:alert(1)',
    'data:text/html,<h1>x</h1>',
    'https://user@example.org',
    'https://user:secret@example.org',
    'https://%',
  ]) {
    assert.equal(safeExternalHttpsUrl(value), null, String(value));
  }
});

test('digital ring taxonomy exposes five fields and validates its legacy aliases', () => {
  assert.deepEqual(validateDigitalTaxonomy(), []);
  assert.deepEqual(DIGITAL_RING_FIELDS.map(({ id }) => id), [
    'knowledge_learning_culture',
    'software_tools_production',
    'communication_networks',
    'provision_land_ecology',
    'cooperation_self_organization',
  ]);
  assert.equal(DIGITAL_RING_FIELDS.length, 5);
  assert.deepEqual(digitalPathFromLegacyLayer('knowledge_data'), ['sphere', 'knowledge_learning_culture', 'open_knowledge_data']);
  assert.deepEqual(digitalPathFromLegacyLayer('software_infrastructure'), ['sphere', 'software_tools_production', 'free_software']);
  assert.deepEqual(digitalPathFromLegacyLayer('media_culture'), ['sphere', 'knowledge_learning_culture', 'media_culture']);
  assert.deepEqual(digitalPathFromLegacyLayer('learning_education'), ['sphere', 'knowledge_learning_culture', 'learning_education']);
  assert.deepEqual(digitalPathFromLegacyLayer('communication_networks'), ['sphere', 'communication_networks', 'community_networks']);
  assert.deepEqual(digitalPathFromLegacyLayer('mixed_other'), ['sphere']);
  assert.equal(DIGITAL_TAXONOMY.version, 'digital-ring-bundles-v1');
});

test('digital taxonomy validation rejects duplicate and semantically broadened legacy aliases', () => {
  const duplicate = structuredClone(DIGITAL_TAXONOMY);
  duplicate.legacy_layer_aliases.push(structuredClone(duplicate.legacy_layer_aliases[0]));
  assert(validateDigitalTaxonomy(duplicate).includes('digital taxonomy legacy aliases must be unique'));

  const broadenedMixed = structuredClone(DIGITAL_TAXONOMY);
  broadenedMixed.legacy_layer_aliases.find(({ alias }) => alias === 'mixed_other').target_path = ['sphere', 'knowledge_learning_culture'];
  assert(validateDigitalTaxonomy(broadenedMixed).includes('digital taxonomy legacy mixed_other alias must orient to the unfiltered root'));
});

test('digital ring path derivation is deterministic and handles ambiguity explicitly', () => {
  const digital = (themes, available = true) => ({
    id: 'case',
    title: 'Case',
    themes,
    presence: { digital: { available } },
  });
  assert.equal(deriveDigitalProjectPath(digital(['free-software']))?.pathKey, 'sphere/software_tools_production/free_software');
  assert.equal(deriveDigitalProjectPath(digital(['agrobiodiversity', 'food']))?.pathKey, 'sphere/provision_land_ecology/food_seed_agriculture');
  assert.equal(deriveDigitalProjectPath(digital(['indigenous-knowledge']))?.pathKey, 'sphere/provision_land_ecology/food_seed_agriculture');
  assert.equal(deriveDigitalProjectPath(digital(['energy-democracy']))?.pathKey, 'sphere/provision_land_ecology/energy_cooperatives');
  assert.equal(deriveDigitalProjectPath(digital(['knowledge', 'education']))?.pathKey, 'sphere/knowledge_learning_culture/knowledge_learning_bridge');
  assert.equal(deriveDigitalProjectPath(digital(['open-data', 'open-source']))?.pathKey, 'sphere/software_tools_production/knowledge_software_bridge');
  const unknown = deriveDigitalProjectPath(digital(['future-theme']));
  assert.equal(unknown?.status, 'unclassified');
  assert.equal(unknown?.pathKey, 'sphere/unclassified_future_theme');
  assert.deepEqual(unknown?.unknownThemes, ['future-theme']);
  assert.equal(deriveDigitalProjectPath(digital(['education'], false)), null);
  assert.equal(deriveDigitalProjectPath(digital(['open-source', 'open-data']))?.pathKey, deriveDigitalProjectPath(digital(['open-data', 'open-source']))?.pathKey);
});

test('RTL locale placeholders isolate embedded LTR date tokens', () => {
  assert.equal(bidiIsolateForLocale('2026-07-19', 'en'), '2026-07-19');
  assert.equal(bidiIsolateForLocale('2026-07-19', 'ar'), '⁨2026-07-19⁩');
  const notice = recordActivityNotice({
    activity: { status: 'unknown', observed_at: '2026-07-19' },
    curation: { next_review_at: '2026-08-19' },
  }, 'ar');
  assert.ok(notice.includes('⁨2026-07-19⁩'));
  assert.ok(notice.includes('⁨2026-08-19⁩'));
});

test('unknown activity produces an explicit public notice and active records do not', () => {
  assert.equal(recordActivityNotice({ activity: { status: 'active' } }), '');
  assert.equal(
    recordActivityNotice({
      activity: { status: 'unknown', observed_at: '2026-07-19' },
      curation: { next_review_at: '2026-08-19' },
    }),
    'Aktueller Betriebszustand nicht zeitnah verifiziert. Quellen geprüft am 2026-07-19; priorisierte Nachprüfung 2026-08-19.',
  );
});

test('current digital catalog identities derive exactly once without a public rest bucket', () => {
  const records = loadPublicCatalogRecords();
  const digitalRecords = records.filter(hasDigitalPresence);
  assert.ok(digitalRecords.length > 0);
  const derived = new Map(digitalRecords.map((record) => [record.id, deriveDigitalProjectPath(record)]));
  assert.equal(derived.size, digitalRecords.length);
  for (const [identifier, path] of derived) {
    assert.equal(path.status, 'classified', identifier);
    assert.notEqual(path.pathKey, 'sphere', identifier);
    assert.equal(path.pathKey.includes('mixed_other'), false, identifier);
    assert.equal(path.pathKey.includes('unclassified_future_theme'), false, identifier);
  }
  const reversedRecords = [...digitalRecords].reverse();
  const reversedThemes = digitalRecords.map((record) => ({ ...record, themes: [...record.themes].reverse() }));
  const permutedRecords = [...digitalRecords.slice(9), ...digitalRecords.slice(0, 9)];
  const baseline = Object.fromEntries([...derived].map(([identifier, path]) => [identifier, path.pathKey]));
  for (const variant of [reversedRecords, reversedThemes, permutedRecords]) {
    assert.deepEqual(
      Object.fromEntries(variant.map((record) => [record.id, deriveDigitalProjectPath(record).pathKey])),
      baseline,
    );
  }
});

test('digital presentation tree aggregates parent sets as exact disjoint child unions', () => {
  const records = loadPublicCatalogRecords();
  const digitalRecords = records.filter(hasDigitalPresence);
  const tree = buildDigitalPresentationTree(records);
  assert.equal(tree.identityIds.length, digitalRecords.length);
  const rootView = visibleDigitalNodes(tree, DIGITAL_ROOT_PATH);
  assert.equal(rootView.children.length, 5);
  assert.deepEqual(rootView.children.map(({ id }) => id), DIGITAL_RING_FIELDS.map(({ id }) => id));
  const rootUnion = new Set(rootView.children.flatMap(({ identityIds }) => identityIds));
  assert.equal(rootUnion.size, digitalRecords.length);
  assert.deepEqual([...rootUnion].sort(), tree.identityIds);
  for (const node of tree.nodesByPath.values()) {
    const union = new Set();
    for (const child of node.children) {
      for (const identifier of child.identityIds) {
        assert.equal(union.has(identifier), false, `${node.pathKey} duplicates ${identifier}`);
        union.add(identifier);
      }
    }
    if (!node.children.length) {
      for (const identifier of node.directIdentityIds) union.add(identifier);
    }
    assert.deepEqual([...union].sort(), node.identityIds, node.pathKey);
  }
  const knowledgePath = ['sphere', 'knowledge_learning_culture'];
  const knowledgeView = visibleDigitalNodes(tree, knowledgePath);
  assert.deepEqual(knowledgeView.breadcrumb.map(({ id }) => id), ['sphere', 'knowledge_learning_culture']);
  assert(knowledgeView.children.every((node) => node.parentPathKey === serializeDigitalPath(knowledgePath)));
  assert(knowledgeView.children.length < tree.nodesByPath.size, 'progressive disclosure must not return the full recursive tree');
});

test('digital path normalization roundtrips canonical paths and fails closed on traversal', () => {
  const path = ['sphere', 'communication_networks', 'community_networks'];
  const key = serializeDigitalPath(path);
  assert.equal(key, 'sphere/communication_networks/community_networks');
  assert.deepEqual(normalizeDigitalPath(key).path, path);
  assert.deepEqual(normalizeDigitalPath('').path, DIGITAL_ROOT_PATH);
  assert.deepEqual(normalizeDigitalPath('sphere/../catalog').path, DIGITAL_ROOT_PATH);
  assert.equal(normalizeDigitalPath('sphere/../catalog').valid, false);
  assert.equal(normalizeDigitalPath('sphere/communication_networks/../../catalog').valid, false);
  assert.equal(normalizeDigitalPath('sphere/nope').valid, false);
});

test('digital path normalization matches the shared fail-closed parity fixtures', () => {
  const fixtures = JSON.parse(readFileSync(new URL('../fixtures/digital-path-parity.json', import.meta.url), 'utf8'));
  for (const fixture of fixtures) {
    const normalized = normalizeDigitalPath(fixture.value);
    assert.equal(normalized.valid, fixture.valid, fixture.name);
    assert.deepEqual(normalized.path, fixture.path, fixture.name);
  }
  for (const encodedSegment of ['%20', '%09', '%0A']) {
    const encodedWhitespace = stateFromSearch(`?layer=communication_networks&digital_path=sphere/${encodedSegment}/communication_networks`);
    assert.equal(encodedWhitespace.layer, null, encodedSegment);
    assert.deepEqual(encodedWhitespace.digitalPath, DIGITAL_ROOT_PATH, encodedSegment);
  }
});

test('digital tree keeps full identity truth behind repeatable 48-item presentation windows', () => {
  for (const size of [500, 5000, 50000]) {
    const records = Array.from({ length: size }, (_, index) => ({
      id: `synthetic-digital-${String(index).padStart(4, '0')}`,
      title: `Synthetic Digital ${index}`,
      themes: index % 2 === 0 ? ['communication', 'community-network'] : ['open-data', 'infrastructure'],
      presence: { geographic: [], digital: { available: true } },
    }));
    const constructionsBefore = digitalPresentationTreeConstructionCount();
    const tree = buildDigitalPresentationTree(records);
    assert.strictEqual(buildDigitalPresentationTree(records), tree);
    assert(Object.isFrozen(tree));
    assert.equal(digitalPresentationTreeConstructionCount() - constructionsBefore, 1);
    assert.notStrictEqual(buildDigitalPresentationTree([...records]), tree);
    const root = visibleDigitalNodes(tree, DIGITAL_ROOT_PATH);
    const communication = visibleDigitalNodes(tree, ['sphere', 'communication_networks']);
    const community = visibleDigitalNodes(tree, ['sphere', 'communication_networks', 'community_networks']);
    const boundedCommunity = visibleDigitalNodes(tree, ['sphere', 'communication_networks', 'community_networks'], { identityLimit: 48 });
    assert.equal(root.children.length, 2);
    assert(communication.children.length <= 3);
    assert.equal(community.children.length, Math.ceil(size / 2));
    assert.equal(boundedCommunity.children.length, 48);
    assert.equal(tree.nodesByPath.get('sphere/communication_networks/community_networks').identityCount, Math.ceil(size / 2));
    let presented = 0;
    while (presented < Math.ceil(size / 2)) {
      presented = Math.min(presented + 48, Math.ceil(size / 2));
      const continued = visibleDigitalNodes(tree, ['sphere', 'communication_networks', 'community_networks'], { identityLimit: presented });
      assert.equal(continued.children.length, presented);
      assert.equal(new Set(continued.children.map(({ projectId }) => projectId)).size, presented);
    }
    assert.equal(root.children.length < tree.nodesByPath.size, true);
    assert.equal(communication.children.length < tree.nodesByPath.size, true);
  }
});

test('digital presence is derived from the explicit availability flag only', () => {
  assert.equal(hasDigitalPresence({ presence: { digital: { available: true } } }), true);
  assert.equal(hasDigitalPresence({ presence: { digital: { available: false } } }), false);
  assert.equal(hasDigitalPresence({ presence: { digital: { label: 'Nur Beschreibung' } } }), false);
  assert.equal(hasDigitalPresence(null), false);
});

test('binary fragments are stable visual encodings', () => {
  assert.equal(binaryFragment('wikipedia'), binaryFragment('wikipedia'));
  assert.notEqual(binaryFragment('wikipedia'), binaryFragment('wikidata'));
  assert.match(binaryFragment('debian'), /^[01]{12}$/);
});

test('digital ribbons encode the actual UTF-8 Commons names', () => {
  assert.equal(binaryName('A'), '01000001');
  assert.equal(binaryName('ä'), '11000011 10100100');
  assert.equal(binaryName('Debian').split(' ').length, 6);
  assert.equal(ribbonRepeatCount(1), 6);
  assert.equal(ribbonRepeatCount(2), 6);
  assert.equal(ribbonRepeatCount(10), 2);
});


test('ring orbit duration is deterministic, monotonic and bounded', () => {
  assert.equal(ringOrbitDuration(3), ringOrbitDuration(3), 'same entry count must yield the same duration');
  assert.ok(ringOrbitDuration(1) < ringOrbitDuration(3), '1 < 3');
  assert.ok(ringOrbitDuration(3) < ringOrbitDuration(10), '3 < 10');
  for (let count = 1; count < 48; count += 1) {
    assert.ok(ringOrbitDuration(count) <= ringOrbitDuration(count + 1), `monotonic at ${count}`);
  }
  assert.equal(ringOrbitDuration(1), RING_ORBIT_MIN_DURATION_S, 'one entry receives the exact minimum duration');
  assert.equal(RING_ORBIT_MIN_DURATION_S, 72);
  assert.equal(RING_ORBIT_MAX_DURATION_S, 180);
  assert.equal(ringOrbitDuration(10000), RING_ORBIT_MAX_DURATION_S, 'large counts saturate at the cap');
  assert.equal(ringOrbitDuration(100000), ringOrbitDuration(10000), 'cap is flat beyond saturation');
  assert.equal(ringOrbitDuration(0), ringOrbitDuration(1), 'empty rings fall back to the slowest small-ring pace');
  assert.equal(ringOrbitDuration('nonsense'), ringOrbitDuration(1), 'invalid input fails closed to the fallback');
});

test('ring orbit direction and start angle are deterministic presentation parameters', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(ringOrbitDirection), [1, -1, 1, -1, 1, -1]);
  const angles = [0, 1, 2, 3, 4, 5].map(ringOrbitStartAngle);
  assert.deepEqual(angles, [0, 1, 2, 3, 4, 5].map(ringOrbitStartAngle), 'start angles are deterministic');
  assert.equal(new Set(angles).size, 6, 'start angles stay distinct across the six rings');
  assert.ok(angles.every((value) => value >= 0 && value < 360));
});

test('orbital profiles remain distinct semantic paths rather than copied circles', () => {
  assert.ok(ORBIT_PROFILES.length >= DIGITAL_RING_FIELDS.length);
  assert.equal(new Set(ORBIT_PROFILES.map(({ rotation }) => rotation)).size, ORBIT_PROFILES.length);
  assert(ORBIT_PROFILES.every(({ rx, ry }) => rx !== ry));
  assert(ORBIT_PROFILES.every(({ rx, ry }) => rx >= 274 && ry >= 262));
});

test('sphere ring labels stay bounded, accessible and collision-safe', () => {
  const records = [
    { id: 'one', title: 'National Communal Conservancies and Community Forest Alliance' },
    { id: 'two', title: 'National Communal Conservancies and Community Farming Alliance' },
    { id: 'three', title: 'Wikipedia' },
    { id: 'four', title: 'National Commun…·1' },
    { id: 'five', title: 'National Communal Conservancies and Community Forest Alliance' },
    { id: 'one', title: 'National Communal Conservancies and Community Forest Alliance' },
  ];
  const assignments = sphereRingLabelAssignments(records);
  assert.equal(assignments.length, 6);
  assert.ok(assignments.every(({ visibleText }) => sphereRingLabelLength(visibleText) <= SPHERE_RING_LABEL_MAX_CHARS));
  assert.equal(assignments[2].visibleText, 'Wikipedia');
  const firstAssignmentById = new Map();
  for (const assignment of assignments) {
    if (!firstAssignmentById.has(assignment.id)) firstAssignmentById.set(assignment.id, assignment);
  }
  assert.equal(new Set([...firstAssignmentById.values()].map(({ visibleText }) => visibleText)).size, firstAssignmentById.size);
  assert.equal(assignments[0].fullText, records[0].title);
  assert.notEqual(assignments[0].visibleText, assignments[1].visibleText);
  assert.notEqual(assignments[0].visibleText, assignments[4].visibleText, 'distinct projects with the same title need distinct visible labels');
  assert.equal(assignments[0].visibleText, assignments[5].visibleText, 'one project repeated across rings keeps one stable visible label');
  assert.ok(assignments.some(({ visibleText }) => /·[0-9]+$/.test(visibleText)));
});

test('sphere ring labels preserve combining marks and emoji grapheme clusters at the truncation boundary', () => {
  const combiningTitle = `1234567890123456e\u0301 continuation`;
  const emojiTitle = '1234567890123456👨‍👩‍👧‍👦 continuation';
  const [combining, emoji] = sphereRingLabelAssignments([
    { id: 'combining', title: combiningTitle },
    { id: 'emoji', title: emojiTitle },
  ]);
  assert.equal(combining.visibleText, `1234567890123456e\u0301…`);
  assert.equal(emoji.visibleText, '1234567890123456👨‍👩‍👧‍👦…');
  assert.equal(sphereRingLabelLength(combining.visibleText), SPHERE_RING_LABEL_MAX_CHARS);
  assert.equal(sphereRingLabelLength(emoji.visibleText), SPHERE_RING_LABEL_MAX_CHARS);
  assert.equal(combining.fullText, combiningTitle);
  assert.equal(emoji.fullText, emojiTitle);
});

test('sphere ring bundle projection exposes only the current level and its direct children', () => {
  const tree = buildDigitalPresentationTree(loadPublicCatalogRecords());
  const rootView = visibleDigitalNodes(tree, DIGITAL_ROOT_PATH);
  const rootProjection = sphereRingBundleProjection(rootView);
  assert.deepEqual(rootProjection.map(({ node }) => node.id), DIGITAL_RING_FIELDS.map(({ id }) => id));
  assert(rootProjection.every(({ children, allChildren, totalChildCount }) => children.length === 0 && allChildren.length === 0 && totalChildCount === 0));

  const provisionPath = ['sphere', 'provision_land_ecology'];
  const provisionView = visibleDigitalNodes(tree, provisionPath);
  const provisionProjection = sphereRingBundleProjection(provisionView);
  assert.equal(provisionProjection.length, 1);
  assert.equal(provisionProjection[0].node.pathKey, serializeDigitalPath(provisionPath));
  const directProvisionChildren = provisionView.children.filter(({ type, identityCount }) => type !== 'identity' && identityCount > 0);
  assert.equal(provisionProjection[0].totalChildCount, directProvisionChildren.length);
  assert.deepEqual(provisionProjection[0].allChildren.map(({ id }) => id), directProvisionChildren.map(({ id }) => id));
  assert.deepEqual(
    provisionProjection[0].children.map(({ id }) => id),
    directProvisionChildren.slice(0, SPHERE_RING_BUNDLE_CHILD_LIMIT).map(({ id }) => id),
  );
  assert(provisionProjection[0].children.every(({ parentPathKey }) => parentPathKey === serializeDigitalPath(provisionPath)));

  const leafPath = ['sphere', 'communication_networks', 'community_networks'];
  const leafProjection = sphereRingBundleProjection(visibleDigitalNodes(tree, leafPath));
  assert.equal(leafProjection.length, 1);
  assert.equal(leafProjection[0].node.pathKey, serializeDigitalPath(leafPath));
  assert.deepEqual(leafProjection[0].children, []);
  assert.deepEqual(leafProjection[0].allChildren, []);
  assert.equal(leafProjection[0].totalChildCount, 0);
});

test('sphere ring bundles bound static child geometry and responsive detail', () => {
  assert.equal(SPHERE_RING_BUNDLE_CHILD_LIMIT, 4);
  assert.deepEqual(sphereRingBundleScaleOffsets(0), []);
  assert.deepEqual(sphereRingBundleScaleOffsets(8), [-0.018, -0.036, -0.054, -0.072]);
  assert.equal(sphereRingBundleVisibleChildCount(8, 'names'), 4);
  assert.equal(sphereRingBundleVisibleChildCount(8, 'compact'), 2);
  assert.equal(sphereRingBundleVisibleChildCount(8, 'micro'), 1);
  assert.equal(sphereRingBundleVisibleChildCount(1, 'compact'), 1);
  assert.equal(sphereRingBundleVisibleChildCount(0, 'names'), 0);
});

test('sphere ring typography preserves screen-space legibility and balanced emphasis', () => {
  assert.equal(SPHERE_RING_IDENTITY_PREVIEW_LIMIT, 6);
  assert.equal(sphereRingFontSize({ diameter: 640, detailLevel: 'names' }), 15.5);
  assert.ok(sphereRingFontSize({ diameter: 360, detailLevel: 'compact' }) > 20);
  assert.ok(sphereRingStrokeWidth({ diameter: 360 }) > sphereRingStrokeWidth({ diameter: 900 }));
  assert.deepEqual(sphereRingPrimaryIndices(6, 'micro'), [0, 5]);
  assert.deepEqual(sphereRingPrimaryIndices(6, 'compact'), [0, 3, 5]);
  assert.deepEqual(sphereRingPrimaryIndices(6, 'names'), [0, 1, 3, 4, 5]);
  assert.deepEqual(sphereRingPrimaryIndices(3, 'names'), [0, 1, 2]);
});

test('sphere detail levels remain stable for overview and close-up rendering', () => {
  assert.equal(sphereDetailLevel({ diameter: 300 }), 'micro');
  assert.equal(sphereDetailLevel({ diameter: 500 }), 'compact');
  assert.equal(sphereDetailLevel({ diameter: 800 }), 'names');
  assert.equal(sphereDetailLevel({ diameter: 300, sideView: true }), 'close');
  assert(LAYERS.every(({ trackLabel }) => typeof trackLabel === 'string' && trackLabel.length > 0));
  assert(DIGITAL_RING_FIELDS.every(({ trackLabel }) => typeof trackLabel === 'string' && trackLabel.length > 0));
});

test('deep-link state accepts surface, search, identity, filters and clamped camera', () => {
  const state = stateFromSearch('?surface=text&q=open%20data&sort=catalogued&project=debian&view=layers&layer=software_infrastructure&commons_type=software&presence=digital&action=contribute&language=de&ui_lang=de&access=public&freshness=current&curation=listed&lng=999&lat=-999&z=99&p=99', ['debian']);
  assert.equal(state.project, 'debian');
  assert.equal(state.view, 'layers');
  assert.equal(state.surface, 'text');
  assert.equal(state.query, 'open data');
  assert.equal(state.sort, 'catalogued');
  assert.equal(state.layer, 'software_infrastructure');
  assert.deepEqual(state.digitalPath, ['sphere', 'software_tools_production', 'free_software']);
  assert.deepEqual(
    { commons_type: state.commons_type, presence: state.presence, action: state.action, language: state.language, access: state.access, freshness: state.freshness, curation: state.curation },
    { commons_type: 'software', presence: ['digital'], action: 'contribute', language: 'de', access: 'public', freshness: 'current', curation: 'listed' },
  );
  assert.equal(MAX_MAP_ZOOM, 18);
  assert.equal(state.uiLocaleChoice, 'de');
  const serialized = new URLSearchParams(searchFromState(state).slice(1));
  assert.equal(serialized.get('ui_lang'), 'de');
  assert.deepEqual(state.camera, { lng: 180, lat: -85, zoom: MAX_MAP_ZOOM, bearing: 0, pitch: 70 });
});

test('UI locale choice is normalized consistently across parsing and serialization', () => {
  const parsed = stateFromSearch('?ui_lang=%20DE%20');
  assert.equal(parsed.uiLocaleChoice, 'de');

  const serialized = new URLSearchParams(searchFromState({ camera: DEFAULT_CAMERA, uiLocaleChoice: ' EN ' }).slice(1));
  assert.equal(serialized.get('ui_lang'), 'en');
  assert.equal(searchFromState({ camera: DEFAULT_CAMERA, uiLocaleChoice: 'fr' }).includes('ui_lang='), false);
});

test('legacy layer links preserve their exact six-layer filter and URL until explicit path selection', () => {
  const records = loadPublicCatalogRecords();
  for (const { id: layer } of LAYERS) {
    const parsed = stateFromSearch(`?view=layers&layer=${layer}`);
    const expectedIds = records.filter((record) => deriveLayer(record) === layer).map(({ id }) => id);
    assert.equal(parsed.layer, layer);
    assert.deepEqual(filterRecords(records, parsed).map(({ id }) => id), expectedIds, layer);
    const parameters = new URLSearchParams(searchFromState(parsed).slice(1));
    assert.equal(parameters.get('layer'), layer);
    assert.equal(parameters.has('digital_path'), false);
  }

  const communication = filterRecords(records, stateFromSearch('?layer=communication_networks')).map(({ id }) => id);
  assert(communication.includes('mastodon'));
  const software = filterRecords(records, stateFromSearch('?layer=software_infrastructure')).map(({ id }) => id);
  assert(software.includes('openmrs'));
  assert(software.includes('open-food-network-australia'));

  const explicit = stateFromSearch('?layer=communication_networks&digital_path=sphere/software_tools_production/free_software');
  assert.equal(explicit.layer, null);
  assert.deepEqual(explicit.digitalPath, ['sphere', 'software_tools_production', 'free_software']);
  const explicitParameters = new URLSearchParams(searchFromState(explicit).slice(1));
  assert.equal(explicitParameters.has('layer'), false);
  assert.equal(explicitParameters.get('digital_path'), 'sphere/software_tools_production/free_software');

  const invalidExplicit = stateFromSearch('?layer=communication_networks&digital_path=sphere/../catalog');
  assert.equal(invalidExplicit.layer, null);
  assert.deepEqual(invalidExplicit.digitalPath, DIGITAL_ROOT_PATH);
});

test('unknown identities, filters and malformed numbers fail closed', () => {
  const state = stateFromSearch('?project=unknown&layer=unknown&sort=opaque&commons_type=imaginary&presence=space&action=hack&language=../../private&access=secret&freshness=future&curation=hidden&lng=nope', ['debian']);
  assert.equal(state.project, null);
  assert.equal(state.layer, null);
  assert.deepEqual(state.digitalPath, DIGITAL_ROOT_PATH);
  assert.equal(state.surface, 'globe');
  assert.equal(state.sort, 'auto');
  assert.deepEqual(
    { commons_type: state.commons_type, presence: state.presence, action: state.action, language: state.language, access: state.access, freshness: state.freshness, curation: state.curation },
    { commons_type: null, presence: [], action: null, language: null, access: null, freshness: null, curation: null },
  );
  assert.equal(state.camera.lng, DEFAULT_CAMERA.lng);
  assert.deepEqual(cameraFromSearch(''), DEFAULT_CAMERA);
});

test('presence URL state discards unknown values and serializes both axes once in canonical order', () => {
  const parsed = stateFromSearch('?presence=digital&presence=hybrid&presence=geographic&presence=digital');
  assert.deepEqual(parsed.presence, ['geographic', 'digital']);

  const search = searchFromState({
    camera: DEFAULT_CAMERA,
    presence: ['digital', 'geographic', 'digital', 'hybrid'],
  });
  const parameters = new URLSearchParams(search.slice(1));
  assert.deepEqual(parameters.getAll('presence'), ['geographic', 'digital']);
});

test('serialized state roundtrips selection, view, surface, query and filters', () => {
  const search = searchFromState({
    camera: { lng: 13.4049, lat: 52.52, zoom: 3.456, bearing: 4.2, pitch: 25 },
    project: 'debian',
    digitalPath: ['sphere', 'software_tools_production', 'free_software'],
    view: 'layers',
    surface: 'text',
    query: 'freie Software',
    sort: 'reviewed',
    commons_type: 'software',
    presence: ['digital'],
    action: 'learn',
    language: 'unknown',
    access: 'unknown',
    freshness: 'stale',
    curation: 'verified',
  });
  const state = stateFromSearch(search, ['debian']);
  const parameters = new URLSearchParams(search.slice(1));
  assert.equal(parameters.get('digital_path'), 'sphere/software_tools_production/free_software');
  assert.equal(parameters.has('layer'), false);
  assert.equal(state.project, 'debian');
  assert.equal(state.layer, null);
  assert.deepEqual(state.digitalPath, ['sphere', 'software_tools_production', 'free_software']);
  assert.equal(state.view, 'layers');
  assert.equal(state.surface, 'text');
  assert.equal(state.query, 'freie Software');
  assert.equal(state.sort, 'reviewed');
  assert.equal(parameters.get('sort'), 'reviewed');
  assert.deepEqual(
    { commons_type: state.commons_type, presence: state.presence, action: state.action, language: state.language, access: state.access, freshness: state.freshness, curation: state.curation },
    { commons_type: 'software', presence: ['digital'], action: 'learn', language: 'unknown', access: 'unknown', freshness: 'stale', curation: 'verified' },
  );
  assert.equal(state.camera.zoom, 3.46);
});

test('record sorting is stable, transparent and separate from filtering', () => {
  const records = [
    { id: 'zulu', title: 'Zulu', curation: { catalogued_at: '2026-07-10', reviewed_at: '2026-07-27' }, presence: { geographic: [{ id: 'z', mode: 'exact', spatial_role: 'practice_site', geometry_status: 'site_anchor', geometry: { type: 'Point', coordinates: [10, 0] } }], digital: { available: false } } },
    { id: 'alpha', title: 'Alpha', curation: { catalogued_at: '2026-07-20', reviewed_at: '2026-07-21' }, presence: { geographic: [{ id: 'a', mode: 'exact', spatial_role: 'practice_site', geometry_status: 'site_anchor', geometry: { type: 'Point', coordinates: [1, 0] } }], digital: { available: false } } },
    { id: 'beta', title: 'Beta', curation: { catalogued_at: '2026-07-20', reviewed_at: '2026-07-26' }, presence: { geographic: [{ id: 'b', mode: 'exact', spatial_role: 'practice_site', geometry_status: 'site_anchor', geometry: { type: 'Point', coordinates: [2, 0] } }], digital: { available: false } } },
    { id: 'digital', title: 'Digital', curation: { catalogued_at: '2026-07-30', reviewed_at: '2026-07-30' }, presence: { geographic: [], digital: { available: true } } },
  ];
  assert.deepEqual(SORT_VALUES, ['auto', 'catalogued', 'reviewed', 'title']);
  assert.deepEqual(sortRecords(records, { sort: 'catalogued' }).map(({ id }) => id), ['digital', 'alpha', 'beta', 'zulu']);
  assert.deepEqual(sortRecords(records, { sort: 'reviewed' }).map(({ id }) => id), ['digital', 'zulu', 'beta', 'alpha']);
  assert.deepEqual(sortRecords(records, { sort: 'title', locale: 'de' }).map(({ id }) => id), ['alpha', 'beta', 'digital', 'zulu']);
  assert.equal(sortRecords(records, { sort: 'auto' }), records);
  assert.deepEqual(sortRecords(records, { sort: 'auto', nearbyOrigin: [0, 0] }).map(({ id }) => id), ['alpha', 'beta', 'zulu', 'digital']);
  assert.equal(sortRecords(records, { sort: 'auto', query: 'open' }), records);
  assert.deepEqual(records.map(({ id }) => id), ['zulu', 'alpha', 'beta', 'digital']);
});

test('public catalogue entries expose a stable catalogue date no later than publication', () => {
  const manifest = JSON.parse(readFileSync(new URL('../../catalog/catalog.json', import.meta.url), 'utf8'));
  for (const record of loadPublicCatalogRecords()) {
    assert.match(record.curation.catalogued_at, /^\d{4}-\d{2}-\d{2}$/);
    assert(record.curation.catalogued_at <= manifest.published_at, record.id);
  }
});

test('record filtering keeps one shared search and layer truth', () => {
  const records = [
    { id: 'a', title: 'Offene Karte', summary: 'Weltweite Daten', themes: ['open-data'], actions: ['use'], presence: { digital: { available: true } } },
    { id: 'b', title: 'Freie Schule', summary: 'Lernen', themes: ['education'], actions: ['learn'], presence: { digital: { available: true } } },
    { id: 'c', title: 'Werkstatt vor Ort', summary: 'Stadtteil', themes: ['repair'], actions: ['visit'], presence: { geographic: [{ mode: 'approximate' }] } },
  ];
  assert.deepEqual(filterRecords(records, { query: 'karte' }).map(({ id }) => id), ['a']);
  assert.deepEqual(filterRecords(records, { commons_type: 'knowledge' }).map(({ id }) => id), ['a', 'b']);
  assert.deepEqual(filterRecords(records, { commons_type: 'tools-repair' }).map(({ id }) => id), ['c']);
  assert.deepEqual(filterRecords(records, { digitalPath: DIGITAL_ROOT_PATH }).map(({ id }) => id), ['a', 'b', 'c']);
  assert.deepEqual(filterRecords(records, { digitalPath: ['sphere', 'knowledge_learning_culture', 'learning_education'] }).map(({ id }) => id), ['b']);
  assert.deepEqual(filterRecords(records, { query: 'daten', digitalPath: ['sphere', 'knowledge_learning_culture', 'open_knowledge_data'] }).map(({ id }) => id), ['a']);
  assert.deepEqual(filterRecords(records, {
    query: 'lernen',
    digitalPath: ['sphere', 'knowledge_learning_culture', 'learning_education'],
    presence: ['digital'],
    action: 'learn',
  }).map(({ id }) => id), ['b']);
  assert.deepEqual(filterRecords(records, { layer: 'learning_education' }).map(({ id }) => id), ['b']);
});

test('globe horizon coordinates stay ninety degrees from the current map center', () => {
  const horizon = globeHorizonCoordinates({ lng: 8, lat: 24 });
  assert.equal(horizon.length, 8);
  const radians = Math.PI / 180;
  const center = { lng: 8 * radians, lat: 24 * radians };
  for (const point of horizon) {
    const longitude = point.lng * radians;
    const latitude = point.lat * radians;
    const cosineDistance = Math.sin(center.lat) * Math.sin(latitude)
      + Math.cos(center.lat) * Math.cos(latitude) * Math.cos(longitude - center.lng);
    const distance = Math.acos(Math.max(-1, Math.min(1, cosineDistance))) / radians;
    assert.ok(Math.abs(distance - 89.994) < 0.001);
  }
});

test('projected globe circle uses the rendered horizon rather than MapLibre zoom numbers', () => {
  const center = { x: 195, y: 422 };
  const horizon = [
    { x: 195, y: 250.82 }, { x: 316.04, y: 300.96 }, { x: 366.18, y: 422 }, { x: 316.04, y: 543.04 },
    { x: 195, y: 593.18 }, { x: 73.96, y: 543.04 }, { x: 23.82, y: 422 }, { x: 73.96, y: 300.96 },
  ];
  assert.deepEqual(projectedGlobeCircle({ center, horizon }), { x: 195, y: 422, diameter: 342.36 });
  assert.equal(projectedGlobeCircle({ center, horizon: horizon.slice(0, 3) }), null);
});

test('map tile cache retention scales down on memory-constrained or unknown devices', () => {
  assert.equal(mapTileCacheZoomLevels(2), 2);
  assert.equal(mapTileCacheZoomLevels(4), 2);
  assert.equal(mapTileCacheZoomLevels(8), 5);
  assert.equal(mapTileCacheZoomLevels(undefined), 3);
  assert.equal(mapTileCacheZoomLevels(null), 3);
  assert.equal(mapTileCacheZoomLevels('unknown'), 3);
});

test('sphere pixel quantization suppresses imperceptible subpixel churn', () => {
  assert.equal(quantizeSpherePixel(123.456789), 123.46);
  assert.equal(quantizeSpherePixel(123.461), 123.46);
  assert.equal(quantizeSpherePixel(123.466), 123.47);
  assert.equal(quantizeSpherePixel(undefined), 0);
  assert.equal(quantizeSpherePixel(Number.NaN), 0);
  assert.equal(quantizeSpherePixel(Number.POSITIVE_INFINITY), 0);
  assert.equal(quantizeSpherePixel({}), 0);
});

test('sampled diagnostics use the admitted sample count without a zero-count publication', () => {
  assert.deepEqual(
    Array.from({ length: 9 }, (_, index) => index).filter((sampleCount) => (
      sampledDiagnosticPublicationDue(sampleCount, 4)
    )),
    [1, 4, 8],
  );
  assert.equal(sampledDiagnosticPublicationDue(1, 0), false);
  assert.equal(sampledDiagnosticPublicationDue(-1, 4), false);
});

test('sphere layout follows measured globe geometry and keeps stacked side tracks cropped', () => {
  const normal = sphereLayout({ width: 1000, height: 700, globe: { x: 500, y: 350, diameter: 600 } });
  const rotatedEquivalent = sphereLayout({ width: 1000, height: 700, globe: { x: 498.2, y: 351.4, diameter: 600 } });
  const zoomed = sphereLayout({ width: 1000, height: 700, globe: { x: 500, y: 350, diameter: 900 } });
  const side = sphereLayout({ width: 1000, height: 700, padding: { left: 36, right: 420, top: 36, bottom: 36 }, sideView: true });
  assert.deepEqual(normal, { x: 500, y: 350, diameter: 792, globeDiameter: 600 });
  assert.equal(rotatedEquivalent.diameter, normal.diameter);
  assert(zoomed.diameter > normal.diameter * 1.4);
  assert(normal.diameter * (276 / 320) > normal.globeDiameter, 'innermost digital layer must remain outside the globe');
  assert.deepEqual(side, { x: 80, y: 406, diameter: 2050, globeDiameter: 2050 });
  assert(side.diameter > 1000 * 2, 'side journey must move through a cropped enlargement of the text sphere');
  assert(side.x < 1000 * 0.1 && side.y > 700 * 0.55, 'side journey must approach the enlarged sphere from the left');
  const projected = sphereLayout({ width: 1000, height: 700, padding: { right: 400 }, globe: { x: 301.25, y: 348.5, diameter: 588 } });
  assert.equal(projected.x, 301.25);
  assert.equal(projected.y, 348.5);
  assert.equal(projected.diameter, 776.16);
  assert.equal(projected.globeDiameter, 588);
});

test('digital layer camera performs a bounded journey without changing identity', () => {
  assert.equal(MAP_GEOMETRY_SAMPLE_INTERVAL_MS, 64);
  assert.equal(MAP_GEOMETRY_DIAGNOSTIC_SAMPLE_INTERVAL, 8);
  assert.equal(DIGITAL_LAYER_TRANSITION_MS, 420);
  assert.deepEqual(digitalLayerCamera({ lng: 13.4, lat: 52.5, zoom: 1.2, bearing: 170, pitch: 0 }), {
    center: [13.4, 52.5],
    zoom: 2.25,
    bearing: -162,
    pitch: 58,
    padding: { top: 0, right: 0, bottom: 0, left: 0 },
  });
  assert.equal(digitalLayerCamera({ zoom: MAX_MAP_ZOOM }).zoom, 8, 'digital layer journey must remain bounded after geographic close-up');
});

test('map failure policy preserves the style for isolated errors and replaces it only after provider readback failure', () => {
  assert.deepEqual(mapFailurePolicy(), { degraded: true, replaceStyle: false });
  assert.deepEqual(mapFailurePolicy({ providerReadbackFailed: false }), { degraded: true, replaceStyle: false });
  assert.deepEqual(mapFailurePolicy({ providerReadbackFailed: true }), { degraded: true, replaceStyle: true });
});

test('digital sphere fade follows visible globe scale instead of MapLibre zoom normalization', () => {
  assert.equal(sphereOpacityForGlobeRatio(1.05), 1);
  assert.equal(sphereOpacityForGlobeRatio(1.575), 0.5);
  assert.equal(sphereOpacityForGlobeRatio(2.1), 0);
  assert.ok(sphereOpacityForGlobeRatio(1.4) > sphereOpacityForGlobeRatio(1.8));
});


const presenceAxisRecords = [
  {
    id: 'cltb-le-nid',
    title: 'Le Nid',

    themes: ['housing', 'shared-space'],
    presence: {
      geographic: [
        { id: 'entrance', label: 'Rue Verheyden 121', mode: 'exact', geometry: { type: 'Point', coordinates: [4.3152961, 50.8452417] }, source_ids: ['official', 'registry-point'] },
        { id: 'building', label: 'Gebäude Le Nid', mode: 'exact', geometry: { type: 'Polygon', coordinates: [[[4.31, 50.84], [4.32, 50.84], [4.32, 50.85], [4.31, 50.84]]] }, source_ids: ['official', 'registry-polygon'] },
      ],
      digital: { available: false, source_ids: ['official'] },
    },
    relations: [],
  },
  {
    id: 'freifunk',
    title: 'Freifunk',

    themes: ['communication', 'community-network'],
    presence: { geographic: [], digital: { available: true, reach: 'network', label: 'Community-Netze', source_ids: ['overview'] } },
    relations: [],
  },
  {
    id: 'freifunk-hamburg',
    title: 'Freifunk Hamburg',

    themes: ['communication', 'community-network'],
    presence: {
      geographic: [
        { id: 'community-area', label: 'Community Hamburg', mode: 'approximate', geometry: { type: 'Point', coordinates: [9.9445, 53.5583] }, uncertainty_meters_min: 5000, source_ids: ['api'] },
        { id: 'private-routers', label: 'Private Heimrouter', mode: 'hidden', privacy_note: 'Private Routerstandorte werden nicht veröffentlicht.', source_ids: ['directory'] },
      ],
      digital: { available: true, reach: 'regional', label: 'Hamburger Community-Netz', source_ids: ['api'] },
    },
    relations: [{ type: 'chapter-of', target_id: 'freifunk', source_ids: ['api'], note: 'Lokale Freifunk-Community.' }],
  },
];

test('public geographic truth rejects malformed, hidden and privacy-breaking geometry', () => {
  const validExact = { mode: 'exact', geometry: { type: 'Point', coordinates: [8, 50] } };
  const validApproximate = { mode: 'approximate', geometry: { type: 'Point', coordinates: [8, 50] }, uncertainty_meters_min: 1000 };
  assert.equal(publicGeographicRepresentationKind(validExact), 'exact_anchor');
  assert.equal(publicGeographicRepresentationKind(validApproximate), 'approximate_anchor');
  assert.equal(publicGeographicRepresentationKind({ mode: 'hidden', geometry: validExact.geometry }), null);
  assert.equal(publicGeographicRepresentationKind({ mode: 'exact', geometry: { type: 'Point', coordinates: [181, 50] } }), null);
  assert.equal(publicGeographicRepresentationKind({ mode: 'exact', geometry: { type: 'Point', coordinates: ['8', 50] } }), null);
  assert.equal(publicGeographicRepresentationKind({ mode: 'approximate', geometry: { type: 'Point', coordinates: [8, 50] }, uncertainty_meters_min: 0 }), null);
  assert.equal(publicGeographicRepresentationKind({ mode: 'approximate', geometry: { type: 'Polygon', coordinates: [[[8, 50], [9, 50], [9, 51], [8, 50]]] }, uncertainty_meters_min: 1000 }), null);

  const hiddenOnly = {
    id: 'hidden-only',
    title: 'Hidden only',
    themes: [],
    presence: {
      geographic: [{ id: 'private', mode: 'hidden', label: 'Private place' }],
      digital: { available: false },
    },
  };
  assert.deepEqual(publicGeographicLocations(hiddenOnly), []);
  assert.deepEqual(publicMapFeatureCollection([hiddenOnly]).features, []);
  assert.deepEqual(filterRecords([hiddenOnly], { presence: ['geographic'] }), []);
  assert.equal(recordPresentationLabel(hiddenOnly), 'Commons');
});

test('public geographic location validation is memoized per runtime record identity', () => {
  const record = presenceAxisRecords[2];
  assert.strictEqual(publicGeographicLocations(record), publicGeographicLocations(record));
});

test('country deep-link state roundtrips a bounded country code and preserves other deep links', () => {
  const state = stateFromSearch('?country=WST&layer=software_infrastructure&q=open%20data', []);
  assert.equal(state.country, 'WST');
  const search = searchFromState({ camera: DEFAULT_CAMERA, country: 'WST', query: 'open data', layer: 'software_infrastructure' });
  const parameters = new URLSearchParams(search.slice(1));
  assert.equal(parameters.get('country'), 'WST');
  assert.equal(parameters.get('layer'), 'software_infrastructure');
  assert.equal(parameters.get('q'), 'open data');

  const invalid = stateFromSearch('?country=' + encodeURIComponent('not a code!'));
  assert.equal(invalid.country, null);
  assert.equal(searchFromState({ camera: DEFAULT_CAMERA, country: 'not a code!' }).includes('country='), false);
});

test('ephemeral nearby origin and radius are never serialized and default to null on parse', () => {
  const state = stateFromSearch('?lng=8&lat=50&z=3');
  assert.equal(state.nearbyOrigin, null);
  assert.equal(state.nearbyRadiusMeters, null);
  const search = searchFromState({ camera: DEFAULT_CAMERA, nearbyOrigin: [8.5, 51.2], nearbyRadiusMeters: 5000 });
  assert.equal(search.includes('nearby'), false);
  assert.equal(search.includes('8.5'), false);
  assert.equal(search.includes('5000'), false);
});

test('presence filter normalization honors explicit programmatic values', () => {
  assert.deepEqual(normalizePresenceFilterValues('geographic'), ['geographic']);
  assert.deepEqual(normalizePresenceFilterValues(['digital', 'geographic', 'digital', 'hybrid']), ['digital', 'geographic']);
  assert.deepEqual(normalizePresenceFilterValues(null), []);
});

test('selected presence types compose with strict AND semantics', () => {
  const records = [
    { id: 'geographic', presence: { geographic: [{ id: 'g', mode: 'exact', geometry: { type: 'Point', coordinates: [1, 1] } }], digital: { available: false } } },
    { id: 'digital', presence: { geographic: [], digital: { available: true } } },
    { id: 'dual', presence: { geographic: [{ id: 'd', mode: 'approximate', geometry: { type: 'Point', coordinates: [2, 2] }, uncertainty_meters_min: 1000 }], digital: { available: true } } },
  ];
  assert.deepEqual(filterRecords(records, { presence: ['geographic'] }).map(({ id }) => id), ['geographic', 'dual']);
  assert.deepEqual(filterRecords(records, { presence: ['digital'] }).map(({ id }) => id), ['digital', 'dual']);
  assert.deepEqual(filterRecords(records, { presence: ['geographic', 'digital'] }).map(({ id }) => id), ['dual']);
});

test('country and nearby spatial helpers only consult public geographic locations', () => {
  const westland = { type: 'Polygon', coordinates: [[[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]]] };
  const exactPoint = { id: 'a', title: 'Exact point', presence: { geographic: [{ id: 'loc', mode: 'exact', geometry: { type: 'Point', coordinates: [5, 5] } }] } };
  assert.equal(recordMatchesCountryGeometry(exactPoint, westland), true);

  const outsidePoint = { id: 'b', title: 'Outside point', presence: { geographic: [{ id: 'loc', mode: 'exact', geometry: { type: 'Point', coordinates: [50, 50] } }] } };
  assert.equal(recordMatchesCountryGeometry(outsidePoint, westland), false);

  const overlappingPolygon = { id: 'c', title: 'Overlaps', presence: { geographic: [{ id: 'loc', mode: 'exact', geometry: { type: 'Polygon', coordinates: [[[5, 5], [15, 5], [15, 15], [5, 15], [5, 5]]] } }] } };
  assert.equal(recordMatchesCountryGeometry(overlappingPolygon, westland), true);

  const multiPolygon = { id: 'd', title: 'Multi', presence: { geographic: [{ id: 'loc', mode: 'exact', geometry: { type: 'MultiPolygon', coordinates: [[[[50, 50], [51, 50], [51, 51], [50, 51], [50, 50]]], [[[1, 1], [2, 1], [2, 2], [1, 2], [1, 1]]]] } }] } };
  assert.equal(recordMatchesCountryGeometry(multiPolygon, westland), true);

  const onlyHidden = {
    id: 'hidden',
    title: 'Hidden inside country',
    presence: { geographic: [{ id: 'private', mode: 'hidden', label: 'Private', geometry: { type: 'Point', coordinates: [5, 5] } }] },
  };
  assert.equal(recordMatchesCountryGeometry(onlyHidden, westland), false, 'hidden locations must never be consulted for country matching');
  assert.equal(recordMatchesNearby(onlyHidden, [5, 5], 100000), false, 'hidden locations must never be consulted for nearby matching');

  assert.equal(locationMatchesCountryGeometry({ type: 'Point', coordinates: [5, 5] }, westland), true);
  assert.equal(locationMatchesCountryGeometry({ type: 'Point', coordinates: [50, 50] }, westland), false);
});

test('locationMatchesCountryGeometry detects crossing polygons with no contained vertices', () => {
  const horizontalBar = { type: 'Polygon', coordinates: [[[-10, -1], [10, -1], [10, 1], [-10, 1], [-10, -1]]] };
  const verticalBar = { type: 'Polygon', coordinates: [[[-1, -10], [1, -10], [1, 10], [-1, 10], [-1, -10]]] };
  assert.equal(locationMatchesCountryGeometry(horizontalBar, verticalBar), true, 'plus-shaped crossing polygons must be detected as overlapping even without contained vertices');
  assert.equal(locationMatchesCountryGeometry(verticalBar, horizontalBar), true);

  const disjointBar = { type: 'Polygon', coordinates: [[[20, -1], [30, -1], [30, 1], [20, 1], [20, -1]]] };
  assert.equal(locationMatchesCountryGeometry(disjointBar, verticalBar), false);
});

test('country matching does not treat minimum uncertainty as a cross-border extent', () => {
  const country = { type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]] };
  const approximateNearBorder = {
    id: 'approx-border',
    title: 'Approximate border location',
    presence: { geographic: [{
      id: 'loc',
      mode: 'approximate',
      geometry: { type: 'Point', coordinates: [1.05, 0.5] },
      uncertainty_meters_min: 10000,
    }] },
  };
  assert.equal(recordMatchesCountryGeometry(approximateNearBorder, country), false, 'a minimum uncertainty cannot establish presence across a border');

  const approximateFarAway = {
    id: 'approx-far',
    title: 'Approximate far location',
    presence: { geographic: [{
      id: 'loc',
      mode: 'approximate',
      geometry: { type: 'Point', coordinates: [2, 0.5] },
      uncertainty_meters_min: 10000,
    }] },
  };
  assert.equal(recordMatchesCountryGeometry(approximateFarAway, country), false);
});

test('nearby matching uses practice anchors and actual polygon distance, not uncertainty', () => {
  const origin = [8, 50];
  const nearPoint = { id: 'near', title: 'Near exact point', presence: { geographic: [{ id: 'loc', mode: 'exact', spatial_role: 'practice_site', geometry_status: 'site_anchor', geometry: { type: 'Point', coordinates: [8.01, 50] } }] } };
  const nearDistance = geodesicDistanceMeters(origin, [8.01, 50]);
  assert.equal(recordMatchesNearby(nearPoint, origin, nearDistance + 10), true);
  assert.equal(recordMatchesNearby(nearPoint, origin, Math.max(0, nearDistance - 10)), false);

  const insidePolygon = {
    id: 'poly',
    title: 'Origin inside public extent',
    presence: { geographic: [{ id: 'loc', mode: 'exact', spatial_role: 'practice_site', geometry_status: 'site_anchor', geometry: { type: 'Polygon', coordinates: [[[7, 49], [9, 49], [9, 51], [7, 51], [7, 49]]] } }] },
  };
  assert.equal(recordMatchesNearby(insidePolygon, origin, 0), true, 'origin inside a public polygon must match at zero radius');

  const farOrigin = [50, 50];
  assert.equal(recordMatchesNearby(insidePolygon, farOrigin, 1), false);
  assert.equal(recordMatchesNearby(insidePolygon, farOrigin, 5_000_000), true, 'far origin must match once radius exceeds boundary distance');

  const approximate = {
    id: 'approx',
    title: 'Approximate location',
    presence: { geographic: [{ id: 'loc', mode: 'approximate', spatial_role: 'practice_site', geometry_status: 'site_anchor', geometry: { type: 'Point', coordinates: [8, 50] }, uncertainty_meters_min: 5000 }] },
  };
  const centerDistance = geodesicDistanceMeters(origin, [8.05, 50]);
  const approximateFromNearby = { id: 'approx2', title: 'Approximate offset', presence: { geographic: [{ id: 'loc', mode: 'approximate', spatial_role: 'practice_site', geometry_status: 'site_anchor', geometry: { type: 'Point', coordinates: [8.05, 50] }, uncertainty_meters_min: 5000 }] } };
  assert.equal(recordMatchesNearby(approximateFromNearby, origin, centerDistance - 1), false);
  assert.equal(recordMatchesNearby(approximateFromNearby, origin, centerDistance + 1), true);
  assert.equal(recordMatchesNearby(approximate, origin, 0), true, 'origin at the approximate site anchor has zero anchor distance');
});

test('country and nearby filters AND-compose with existing intent filters', () => {
  const westland = { type: 'Polygon', coordinates: [[[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]]] };
  const records = [
    { id: 'match', title: 'Software in Westland', themes: ['free-software'], presence: { geographic: [{ id: 'loc', mode: 'exact', spatial_role: 'practice_site', geometry_status: 'site_anchor', geometry: { type: 'Point', coordinates: [5, 5] } }] } },
    { id: 'wrong-type', title: 'Culture in Westland', themes: ['culture'], presence: { geographic: [{ id: 'loc', mode: 'exact', spatial_role: 'practice_site', geometry_status: 'site_anchor', geometry: { type: 'Point', coordinates: [5, 5] } }] } },
    { id: 'wrong-country', title: 'Software elsewhere', themes: ['free-software'], presence: { geographic: [{ id: 'loc', mode: 'exact', spatial_role: 'practice_site', geometry_status: 'site_anchor', geometry: { type: 'Point', coordinates: [50, 50] } }] } },
  ];
  const byCountryAndType = filterRecords(records, { commons_type: 'software', countryGeometry: westland });
  assert.deepEqual(byCountryAndType.map(({ id }) => id), ['match']);

  const byNearbyAndType = filterRecords(records, { commons_type: 'software', nearbyOrigin: [5, 5], nearbyRadiusMeters: 1000 });
  assert.deepEqual(byNearbyAndType.map(({ id }) => id), ['match']);

  const index = prepareIntentSearchIndex(records);
  const indexed = index.matchingRecords({ filters: { commons_type: 'software', countryGeometry: westland } });
  assert.deepEqual(indexed.map(({ id }) => id), ['match']);
});

test('prepareIntentSearchIndex nearbyOrigin cache key preserves sub-millidegree precision', () => {
  const records = [
    { id: 'near-a', title: 'Close to origin A', presence: { geographic: [{ id: 'loc', mode: 'exact', spatial_role: 'practice_site', geometry_status: 'site_anchor', geometry: { type: 'Point', coordinates: [5, 5] } }] } },
    { id: 'near-b', title: 'Close to origin B', presence: { geographic: [{ id: 'loc', mode: 'exact', spatial_role: 'practice_site', geometry_status: 'site_anchor', geometry: { type: 'Point', coordinates: [5.0009, 5] } }] } },
  ];
  const index = prepareIntentSearchIndex(records);
  const originA = [5, 5];
  const originB = [5.0005, 5];
  const radius = geodesicDistanceMeters(originA, [5.0009, 5]) - 1;

  const resultsA = index.matchingRecords({ filters: { nearbyOrigin: originA, nearbyRadiusMeters: radius } });
  const resultsB = index.matchingRecords({ filters: { nearbyOrigin: originB, nearbyRadiusMeters: radius } });

  assert.deepEqual(resultsA.map(({ id }) => id), ['near-a']);
  assert.deepEqual(resultsB.map(({ id }) => id), ['near-a', 'near-b'], 'origins differing by less than 0.001 degrees must not collide in the search cache');
});


test('public geometry representative points are deterministic and fail closed', () => {
  assert.deepEqual(representativeGeometryPoint({ type: 'Point', coordinates: [4, 50] }), [4, 50]);
  assert.deepEqual(representativeGeometryPoint({
    type: 'Polygon',
    coordinates: [[[0, 0], [2, 0], [2, 2], [0, 2], [0, 0]]],
  }), [1, 1]);
  assert.deepEqual(representativeGeometryPoint({
    type: 'Polygon',
    coordinates: [[[0, 0], [4, 0], [4, 1], [1, 1], [1, 4], [0, 4], [0, 0]]],
  }), [0, 0], 'concave polygon centroid outside the public extent must fall back to a public boundary point');
  assert.deepEqual(representativeGeometryPoint({
    type: 'Polygon',
    coordinates: [
      [[0, 0], [6, 0], [6, 6], [0, 6], [0, 0]],
      [[2, 2], [4, 2], [4, 4], [2, 4], [2, 2]],
    ],
  }), [0, 0], 'polygon centroid inside a private hole must not become an aggregate representative');

  assert.deepEqual(representativeGeometryPoint({
    type: 'MultiPolygon',
    coordinates: [
      [[[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]],
      [[[4, 4], [8, 4], [8, 8], [4, 8], [4, 4]]],
    ],
  }), [6, 6]);
  assert.deepEqual(representativeGeometryPoints({
    type: 'MultiPolygon',
    coordinates: [
      [[[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]],
      [[[4, 4], [8, 4], [8, 8], [4, 8], [4, 4]]],
    ],
  }), [[0.5, 0.5], [6, 6]]);
  assert.equal(representativeGeometryPoint({ type: 'Point', coordinates: [181, 0] }), null);
  assert.equal(representativeGeometryPoint({ type: 'Polygon', coordinates: [] }), null);
  assert.equal(representativeGeometryPoint({ type: 'LineString', coordinates: [[0, 0], [1, 1]] }), null);
  assert.equal(representativeGeometryPoint(null), null);
});

test('country compositions derive proportional type segments only from published public geometry', () => {
  const boundaries = {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: { ADM0_A3: 'WST', NAME: 'Westland' },
        geometry: { type: 'Polygon', coordinates: [[[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]]] },
      },
      {
        type: 'Feature',
        properties: { ADM0_A3: 'EST', NAME: 'Eastland' },
        geometry: { type: 'Polygon', coordinates: [[[10, 0], [20, 0], [20, 10], [10, 10], [10, 0]]] },
      },
    ],
  };
  const records = [
    { id: 'knowledge-a', commons_type: 'knowledge', presence: { geographic: [{ id: 'ka', mode: 'exact', geometry: { type: 'Point', coordinates: [1, 1] } }], digital: { available: false } } },
    { id: 'water-a', commons_type: 'water', presence: { geographic: [{ id: 'wa', mode: 'exact', geometry: { type: 'Point', coordinates: [2, 2] } }], digital: { available: false } } },
    { id: 'water-b', commons_type: 'water', presence: { geographic: [{ id: 'wb', mode: 'exact', geometry: { type: 'Point', coordinates: [3, 3] } }], digital: { available: false } } },
    { id: 'energy-a', commons_type: 'energy', presence: { geographic: [{ id: 'ea', mode: 'exact', geometry: { type: 'Point', coordinates: [11, 1] } }], digital: { available: false } } },
    { id: 'hidden-a', commons_type: 'culture', presence: { geographic: [{ id: 'ha', mode: 'hidden', geometry: { type: 'Point', coordinates: [4, 4] } }], digital: { available: false } } },
  ];

  const collection = countryCompositionFeatureCollection(records, boundaries);
  assert.equal(collection.features.length, 2);
  const west = collection.features.find(({ properties }) => properties.country_id === 'WST');
  const east = collection.features.find(({ properties }) => properties.country_id === 'EST');
  assert.equal(west.properties.composition_key, 'knowledge:1|water:2');
  assert.equal(west.properties.dominant_commons_type, 'water');
  assert.equal(west.properties.documented_identity_count, 3);
  assert.equal(west.properties.commons_type_count, 2);
  assert.equal(west.properties.interactive, false);
  assert.equal(west.properties.density_claim, false);
  assert.equal(east.properties.composition_key, 'energy:1');
  assert.equal(east.properties.dominant_commons_type, 'energy');
  assert.equal(collection.features.some(({ properties }) => properties.composition_key.includes('culture')), false);

  const filtered = countryCompositionFeatureCollection(records, boundaries, ['water-a']);
  assert.equal(filtered.features.length, 1);
  assert.equal(filtered.features[0].properties.country_id, 'WST');
  assert.equal(filtered.features[0].properties.composition_key, 'water:1');
  assert.equal(filtered.features[0].properties.dominant_commons_type, 'water');
  assert.strictEqual(filtered, countryCompositionFeatureCollection(records, boundaries, new Set(['water-a'])));

  const coastalRecords = [
    {
      id: 'coastal-approximate', commons_type: 'water',
      presence: { geographic: [{ id: 'coast-a', mode: 'approximate', geometry: { type: 'Point', coordinates: [-0.1, 5] }, uncertainty_meters_min: 20_000 }], digital: { available: false } },
    },
    {
      id: 'coastal-exact', commons_type: 'knowledge',
      presence: { geographic: [{ id: 'coast-e', mode: 'exact', geometry: { type: 'Point', coordinates: [-0.1, 6] } }], digital: { available: false } },
    },
  ];
  const coastal = countryCompositionFeatureCollection(coastalRecords, boundaries);
  assert.equal(coastal.features.length, 0, 'uncertainty cannot assign a point to another country');
});

test('public map derivation preserves local identity and emits non-interactive unassessed aggregates', () => {
  const collection = publicMapFeatureCollection(presenceAxisRecords);
  assert.equal(collection.type, 'FeatureCollection');
  assert.equal(new Set(collection.features.map(({ id }) => id)).size, collection.features.length);
  const localFeatures = collection.features.filter(({ properties }) => properties.project_id);
  assert.equal(localFeatures.length, 3);
  assert.deepEqual(localFeatures.map(({ properties }) => properties.project_id), ['cltb-le-nid', 'cltb-le-nid', 'freifunk-hamburg']);
  assert.deepEqual(localFeatures.map(({ properties }) => properties.representation_kind), ['exact_anchor', 'public_extent', 'approximate_anchor']);
  assert.deepEqual(localFeatures.map(({ properties }) => properties.commons_type), ['housing-land', 'housing-land', 'community-network']);
  assert.deepEqual(localFeatures.map(({ properties }) => properties.commons_type_label), ['Boden und Wohnen', 'Boden und Wohnen', 'Gemeinschaftsnetz']);

  const impressions = collection.features.filter(({ properties }) => properties.representation_kind === 'aggregate_impression');
  const summaries = collection.features.filter(({ properties }) => properties.representation_kind === 'aggregate_summary');
  const privacyNotices = collection.features.filter(({ properties }) => properties.representation_kind === 'aggregate_privacy_notice');
  assert.equal(impressions.length, 3);
  assert.equal(summaries.length, 3);
  assert.equal(privacyNotices.length, 3);
  assert.deepEqual(new Set(impressions.map(({ properties }) => properties.semantic_level)), new Set(['planet', 'macroregion', 'region']));
  assert.deepEqual(new Set(impressions.map(({ properties }) => properties.commons_type)), new Set(['housing-land']));
  assert(impressions.every(({ properties }) => properties.aggregate_only === true));
  assert(impressions.every(({ properties }) => properties.interactive === false));
  assert(impressions.every(({ properties }) => properties.coverage_state === 'unassessed'));
  assert(impressions.every(({ properties }) => properties.density_claim === false));
  assert(impressions.every(({ properties }) => properties.documented_identity_count === 1));
  assert(impressions.every(({ properties }) => properties.bucket_identity_count === 1));
  assert(impressions.every(({ properties }) => properties.project_id === undefined));
  assert(summaries.every(({ properties }) => properties.project_id === undefined));
  assert(summaries.every(({ properties }) => properties.bucket_identity_count === 1));
  assert(privacyNotices.every(({ properties }) => properties.minimum_group_size === APPROXIMATE_AGGREGATE_K));
  assert(privacyNotices.every(({ properties }) => properties.commons_type === undefined));
  assert(privacyNotices.every(({ properties }) => properties.project_id === undefined));
  assert.equal(collection.features.some(({ properties }) => properties.location_id === 'private-routers'), false);

  const approximate = localFeatures.find(({ properties }) => properties.representation_kind === 'approximate_anchor');
  assert.equal(approximate.properties.uncertainty_meters_min, 5000);
  assert.equal(approximate.geometry.type, 'Point');
  assert.deepEqual(approximate.geometry.coordinates, [9.9445, 53.5583]);
});

test('separate MultiPolygon components contribute to each spatial bucket without multiplying identity inside one bucket', () => {
  const record = {
    id: 'distributed-public-extent',
    commons_type: 'housing-land',
    title: 'Distributed public extent',
    presence: {
      geographic: [{
        id: 'distributed-extent',
        mode: 'exact',
        geometry: {
          type: 'MultiPolygon',
          coordinates: [
            [[[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]],
            [[[60, 20], [61, 20], [61, 21], [60, 21], [60, 20]]],
          ],
        },
      }],
      digital: { available: false },
    },
  };
  const collection = publicMapFeatureCollection([record]);
  const local = collection.features.filter(({ properties }) => properties.project_id === record.id);
  const impressions = collection.features.filter(({ properties }) => properties.representation_kind === 'aggregate_impression');
  assert.equal(local.length, 1, 'the published MultiPolygon remains one local geometry');
  assert.equal(impressions.length, 6, 'two separated components appear in all three semantic grid levels');
  assert(impressions.every(({ properties }) => properties.documented_identity_count === 1));
  assert.equal(new Set(impressions.map(({ properties }) => properties.bucket_key)).size, 6);
});

test('aggregate buckets deduplicate one identity per type and exclude hidden locations', () => {
  const records = [
    {
      id: 'knowledge-a',
      commons_type: 'knowledge',
      title: 'Knowledge A',
      presence: {
        geographic: [
          { id: 'a-1', mode: 'exact', geometry: { type: 'Point', coordinates: [1, 1] } },
          { id: 'a-2', mode: 'exact', geometry: { type: 'Point', coordinates: [2, 2] } },
        ],
        digital: { available: false },
      },
    },
    {
      id: 'knowledge-b',
      commons_type: 'knowledge',
      title: 'Knowledge B',
      presence: {
        geographic: [{ id: 'b-1', mode: 'exact', geometry: { type: 'Point', coordinates: [3, 3] } }],
        digital: { available: false },
      },
    },
    {
      id: 'hidden-c',
      commons_type: 'knowledge',
      title: 'Hidden C',
      presence: {
        geographic: [{ id: 'c-1', mode: 'hidden', geometry: { type: 'Point', coordinates: [4, 4] } }],
        digital: { available: false },
      },
    },
  ];
  const collection = publicMapFeatureCollection(records);
  const knowledgeImpressions = collection.features.filter(({ properties }) => (
    properties.representation_kind === 'aggregate_impression'
    && properties.commons_type === 'knowledge'
  ));
  assert.equal(knowledgeImpressions.length, 4);
  assert.deepEqual(
    knowledgeImpressions.map(({ properties }) => properties.semantic_level),
    ['planet', 'macroregion', 'region', 'region'],
  );
  const byBucket = new Map();
  for (const impression of knowledgeImpressions) {
    const current = byBucket.get(impression.properties.bucket_key) ?? [];
    current.push(impression);
    byBucket.set(impression.properties.bucket_key, current);
  }
  assert([...byBucket.values()].every((features) => features.length === 1));
  assert.deepEqual(
    knowledgeImpressions.map(({ properties }) => properties.documented_identity_count),
    [2, 2, 1, 2],
  );
  assert.deepEqual(
    knowledgeImpressions.map(({ properties }) => properties.bucket_identity_count),
    [2, 2, 1, 2],
  );
  assert.equal(collection.features.some(({ properties }) => properties.project_id === 'hidden-c'), false);
});

test('public project navigation targets use only published geometry and keep digital Commons coordinate-free', () => {
  const collection = publicMapFeatureCollection(presenceAxisRecords);
  const leNid = publicProjectNavigationTarget(collection, 'cltb-le-nid');
  assert.equal(leNid.kind, 'bounds');
  assert.deepEqual(leNid.bounds, [[4.31, 50.84], [4.32, 50.85]]);
  const hamburg = publicProjectNavigationTarget(collection, 'freifunk-hamburg');
  assert.equal(hamburg.kind, 'point');
  assert.deepEqual(hamburg.center, [9.9445, 53.5583]);
  assert.equal(hamburg.zoom, 10);
  assert.equal(publicProjectNavigationTarget(collection, 'freifunk'), null);
  assert.equal(publicProjectNavigationTarget(collection, 'private-routers'), null);
  const aggregateOnly = { features: collection.features.filter(({ properties }) => properties.aggregate_only) };
  assert.equal(publicProjectNavigationTarget(aggregateOnly, 'cltb-le-nid'), null);
  assert(Object.isFrozen(leNid));
  assert(Object.isFrozen(leNid.bounds));
});

test('ordinary polygon navigation retains non-crossing numeric bounds', () => {
  const collection = publicMapFeatureCollection([{
    id: 'ordinary-extent',
    title: 'Ordinary extent',
    presence: {
      geographic: [{
        id: 'ordinary-area',
        mode: 'exact',
        geometry: { type: 'Polygon', coordinates: [[[10, -5], [20, -5], [20, 5], [10, 5], [10, -5]]] },
      }],
      digital: { available: false },
    },
  }]);
  assert.deepEqual(publicProjectNavigationTarget(collection, 'ordinary-extent'), {
    kind: 'bounds',
    bounds: [[10, -5], [20, 5]],
  });
});

test('explicit wrapped bbox focuses an intentional short antimeridian crossing', () => {
  const collection = publicMapFeatureCollection([{
    id: 'short-antimeridian-extent',
    title: 'Short antimeridian extent',
    presence: {
      geographic: [{
        id: 'crossing-area',
        mode: 'exact',
        geometry: {
          type: 'Polygon',
          coordinates: [[[170, -10], [-170, -10], [-170, 10], [170, 10], [170, -10]]],
          bbox: [170, -10, -170, 10],
        },
      }],
      digital: { available: false },
    },
  }]);
  const feature = collection.features.find(({ properties }) => properties.project_id === 'short-antimeridian-extent');
  assert.deepEqual(feature.geometry.bbox, [170, -10, -170, 10]);
  assert.deepEqual(publicProjectNavigationTarget(collection, 'short-antimeridian-extent'), {
    kind: 'bounds',
    bounds: [[170, -10], [-170, 10]],
  });
});

test('multiple explicit wrapped bboxes combine without expanding to near-global focus', () => {
  const collection = publicMapFeatureCollection([{
    id: 'multi-antimeridian-extent',
    title: 'Multi antimeridian extent',
    presence: {
      geographic: [
        {
          id: 'western-crossing-area',
          mode: 'exact',
          geometry: {
            type: 'Polygon',
            coordinates: [[[170, -10], [-175, -10], [-175, 0], [170, 0], [170, -10]]],
            bbox: [170, -10, -175, 0],
          },
        },
        {
          id: 'eastern-crossing-area',
          mode: 'exact',
          geometry: {
            type: 'Polygon',
            coordinates: [[[175, 0], [-170, 0], [-170, 10], [175, 10], [175, 0]]],
            bbox: [175, 0, -170, 10],
          },
        },
      ],
      digital: { available: false },
    },
  }]);
  assert.deepEqual(publicProjectNavigationTarget(collection, 'multi-antimeridian-extent'), {
    kind: 'bounds',
    bounds: [[170, -10], [-170, 10]],
  });
});

test('explicit unwrapped bbox preserves an intentional extent wider than 180 degrees', () => {
  const collection = publicMapFeatureCollection([{
    id: 'explicit-wide-extent',
    title: 'Explicit wide extent',
    presence: {
      geographic: [{
        id: 'wide-area',
        mode: 'exact',
        geometry: {
          type: 'Polygon',
          coordinates: [[[170, -10], [-170, -10], [-170, 10], [170, 10], [170, -10]]],
          bbox: [-170, -10, 170, 10],
        },
      }],
      digital: { available: false },
    },
  }]);
  assert.deepEqual(publicProjectNavigationTarget(collection, 'explicit-wide-extent'), {
    kind: 'bounds',
    bounds: [[-170, -10], [170, 10]],
  });
});

test('multiple explicit bounds cannot shrink an intentionally wide declared extent', () => {
  const collection = publicMapFeatureCollection([{
    id: 'multi-wide-extent',
    title: 'Multi wide extent',
    presence: {
      geographic: [
        {
          id: 'wide-area',
          mode: 'exact',
          geometry: {
            type: 'Polygon',
            coordinates: [[[-170, -10], [170, -10], [170, 0], [-170, 0], [-170, -10]]],
            bbox: [-170, -10, 170, 0],
          },
        },
        {
          id: 'companion-area',
          mode: 'exact',
          geometry: {
            type: 'Polygon',
            coordinates: [[[160, 0], [175, 0], [175, 10], [160, 10], [160, 0]]],
            bbox: [160, 0, 175, 10],
          },
        },
      ],
      digital: { available: false },
    },
  }]);
  assert.deepEqual(publicProjectNavigationTarget(collection, 'multi-wide-extent'), {
    kind: 'bounds',
    bounds: [[-170, -10], [175, 10]],
  });
});

test('ambiguous legacy geometry wider than 180 degrees retains its unwrapped interpretation', () => {
  const collection = publicMapFeatureCollection([{
    id: 'legacy-wide-extent',
    title: 'Legacy wide extent',
    presence: {
      geographic: [{
        id: 'wide-area',
        mode: 'exact',
        geometry: {
          type: 'Polygon',
          coordinates: [[[170, -10], [-170, -10], [-170, 10], [170, 10], [170, -10]]],
        },
      }],
      digital: { available: false },
    },
  }]);
  assert.deepEqual(publicProjectNavigationTarget(collection, 'legacy-wide-extent'), {
    kind: 'bounds',
    bounds: [[-170, -10], [170, 10]],
  });
});

test('map filtering uses the same visible identity set without multiplying dual presence identities', () => {
  const visible = new Set(['freifunk-hamburg']);
  const collection = publicMapFeatureCollection(presenceAxisRecords, visible);
  assert.strictEqual(collection, publicMapFeatureCollection(presenceAxisRecords, ['freifunk-hamburg']));
  const localFeatures = collection.features.filter(({ properties }) => properties.project_id);
  assert.equal(localFeatures.length, 1);
  assert.equal(localFeatures[0].properties.project_id, 'freifunk-hamburg');
  const impressions = collection.features.filter(({ properties }) => properties.representation_kind === 'aggregate_impression');
  const summaries = collection.features.filter(({ properties }) => properties.representation_kind === 'aggregate_summary');
  const privacyNotices = collection.features.filter(({ properties }) => properties.representation_kind === 'aggregate_privacy_notice');
  assert.equal(impressions.length, 0);
  assert.equal(summaries.length, 0);
  assert.equal(privacyNotices.length, 3);
  assert(privacyNotices.every(({ properties }) => properties.commons_type === undefined));
  assert(privacyNotices.every(({ properties }) => properties.bucket_identity_count === undefined));
  assert(collection.features.filter(({ properties }) => properties.project_id).every(({ properties }) => properties.project_id === 'freifunk-hamburg'));
});

test('catalog projection precomputes 250 approximate Commons and keeps its filter cache bounded', () => {
  assert.equal(PUBLIC_MAP_COLLECTION_CACHE_LIMIT, 64);
  const records = Array.from({ length: 250 }, (_, index) => ({
    id: 'regional-common-' + String(index).padStart(4, '0'),
    title: 'Regional Common ' + index,
    presence: {
      geographic: [{
        id: 'area-' + index,
        label: 'Region ' + index,
        mode: 'approximate',
        geometry: { type: 'Point', coordinates: [8 + index / 1000, 50 + index / 1000] },
        uncertainty_meters_min: 5000,
      }],
      digital: { available: true },
    },
    relations: [],
  }));
  const projection = prepareCatalogProjection(records);
  const all = projection.publicMapFeatureCollection();
  const allLocal = all.features.filter(({ properties }) => properties.project_id);
  const allImpressions = all.features.filter(({ properties }) => properties.representation_kind === 'aggregate_impression');
  const allSummaries = all.features.filter(({ properties }) => properties.representation_kind === 'aggregate_summary');
  assert.equal(allLocal.length, 250);
  assert.equal(allImpressions.length, 3);
  assert.equal(allSummaries.length, 3);
  assert(allImpressions.every(({ properties }) => properties.documented_identity_count === 250));
  assert(allImpressions.every(({ properties }) => properties.bucket_identity_count === 250));
  assert(Object.isFrozen(records));
  assert(Object.isFrozen(records[0].presence.geographic[0].geometry.coordinates));
  assert(Object.isFrozen(all));
  assert(Object.isFrozen(all.features));
  assert(Object.isFrozen(allLocal[0].geometry.coordinates[0]));
  assert.strictEqual(all, projection.publicMapFeatureCollection());
  assert.strictEqual(all, publicMapFeatureCollection(records));
  assert.deepEqual(
    all.features.filter(({ properties }) => properties.aggregate_only).map(({ id }) => id),
    projection.publicMapFeatureCollection().features.filter(({ properties }) => properties.aggregate_only).map(({ id }) => id),
  );

  const visibleIds = records.filter((_, index) => index % 5 === 0).map(({ id }) => id);
  const subset = projection.publicMapFeatureCollection(visibleIds);
  const subsetLocal = subset.features.filter(({ properties }) => properties.project_id);
  const subsetImpressions = subset.features.filter(({ properties }) => properties.representation_kind === 'aggregate_impression');
  const subsetPrivacyNotices = subset.features.filter(({ properties }) => properties.representation_kind === 'aggregate_privacy_notice');
  assert.equal(subsetLocal.length, 50);
  assert.equal(subsetImpressions.length, 0);
  assert.equal(subsetPrivacyNotices.length, 3);
  assert.strictEqual(subset, projection.publicMapFeatureCollection([...visibleIds].reverse()));

  const firstFiltered = projection.publicMapFeatureCollection([records[0].id]);
  for (let index = 1; index <= PUBLIC_MAP_COLLECTION_CACHE_LIMIT; index += 1) {
    projection.publicMapFeatureCollection([records[index].id]);
  }
  assert.notStrictEqual(firstFiltered, projection.publicMapFeatureCollection([records[0].id]));
});

test('approximate aggregate release requires five identities and exposes no member ids', () => {
  assert.equal(APPROXIMATE_AGGREGATE_K, 5);
  const makeRecords = (count, uncertaintyMetersMin = 5000) => Array.from({ length: count }, (_, index) => ({
    id: 'approx-' + index,
    commons_type: 'water',
    title: 'Approximate ' + index,
    presence: {
      geographic: [{
        id: 'approx-location-' + index,
        mode: 'approximate',
        geometry: { type: 'Point', coordinates: [8 + index / 10000, 50 + index / 10000] },
        uncertainty_meters_min: uncertaintyMetersMin,
      }],
      digital: { available: false },
    },
  }));
  const four = publicMapFeatureCollection(makeRecords(4));
  assert.equal(four.features.filter(({ properties }) => properties.representation_kind === 'aggregate_impression').length, 0);
  assert.equal(four.features.filter(({ properties }) => properties.representation_kind === 'aggregate_summary').length, 0);
  assert.equal(four.features.filter(({ properties }) => properties.representation_kind === 'aggregate_privacy_notice').length, 3);
  const five = publicMapFeatureCollection(makeRecords(5));
  const impressions = five.features.filter(({ properties }) => properties.representation_kind === 'aggregate_impression');
  assert.equal(impressions.length, 3);
  assert(impressions.every(({ properties }) => properties.documented_identity_count === 5));
  assert.equal(JSON.stringify(five).includes('approx-0'), true, 'local features retain public project identity');
  const aggregateOnly = five.features.filter(({ properties }) => properties.aggregate_only);
  assert.equal(JSON.stringify(aggregateOnly).includes('approx-0'), false, 'aggregate output must not expose member ids');
});

test('filtered approximate aggregates release only the complete reference cohort', () => {
  const records = Array.from({ length: 10 }, (_, index) => ({
    id: 'difference-' + index,
    commons_type: 'water',
    title: 'Difference ' + index,
    presence: {
      geographic: [{
        id: 'difference-location-' + index,
        mode: 'approximate',
        geometry: { type: 'Point', coordinates: [8 + index / 10000, 50 + index / 10000] },
        uncertainty_meters_min: 5000,
      }],
      digital: { available: false },
    },
  }));
  const projection = prepareCatalogProjection(records);
  const complete = projection.publicMapFeatureCollection(records.map(({ id }) => id));
  const completeImpressions = complete.features.filter(({ properties }) => properties.representation_kind === 'aggregate_impression');
  assert.equal(completeImpressions.length, 3);
  assert(completeImpressions.every(({ properties }) => properties.documented_identity_count === 10));

  const overlappingSelections = [
    records.slice(0, 5).map(({ id }) => id),
    records.slice(2, 7).map(({ id }) => id),
    records.slice(0, 9).map(({ id }) => id),
  ];
  for (const visibleIds of overlappingSelections) {
    const filtered = projection.publicMapFeatureCollection(visibleIds);
    assert.equal(filtered.features.filter(({ properties }) => properties.representation_kind === 'aggregate_impression').length, 0);
    assert.equal(filtered.features.filter(({ properties }) => properties.representation_kind === 'aggregate_summary').length, 0);
    const notices = filtered.features.filter(({ properties }) => properties.representation_kind === 'aggregate_privacy_notice');
    assert.equal(notices.length, 3);
    assert(notices.every(({ properties }) => properties.differencing_protected === true));
    assert(notices.every(({ properties }) => properties.bucket_identity_count === undefined));
    assert.equal(JSON.stringify(notices).includes('difference-'), false);
  }
});

test('privacy suppression stays type-internal and public notices remain bucket-neutral', () => {
  const exactRecord = (id, commonsType, longitude) => ({
    id,
    commons_type: commonsType,
    title: id,
    presence: {
      geographic: [{ id: id + '-location', mode: 'exact', geometry: { type: 'Point', coordinates: [longitude, 50] } }],
      digital: { available: false },
    },
  });
  const records = [
    exactRecord('exact-knowledge', 'knowledge', 8),
    exactRecord('exact-water', 'water', 8.001),
    {
      id: 'approximate-water',
      commons_type: 'water',
      title: 'Approximate water',
      presence: {
        geographic: [{
          id: 'approximate-water-location',
          mode: 'approximate',
          geometry: { type: 'Point', coordinates: [8.002, 50] },
          uncertainty_meters_min: 5000,
        }],
        digital: { available: false },
      },
    },
  ];
  const collection = publicMapFeatureCollection(records);
  const impressions = collection.features.filter(({ properties }) => properties.representation_kind === 'aggregate_impression');
  assert.equal(impressions.length, 6);
  assert(impressions.every(({ properties }) => properties.privacy_withheld === undefined));
  const summaries = collection.features.filter(({ properties }) => properties.representation_kind === 'aggregate_summary');
  assert.equal(summaries.length, 3);
  assert(summaries.every(({ properties }) => properties.privacy_withheld === true));
  const notices = collection.features.filter(({ properties }) => properties.representation_kind === 'aggregate_privacy_notice');
  assert.equal(notices.length, 3);
  assert(notices.every(({ properties }) => properties.commons_type === undefined));
});

test('aggregate type offsets stay circular and latitude-invariant in Web Mercator', () => {
  const types = ['knowledge', 'software', 'water', 'tools-repair'];
  const projectedRadiiAtLatitude = (latitude) => {
    const records = types.map((commonsType, index) => ({
      id: 'mercator-' + latitude + '-' + index,
      commons_type: commonsType,
      title: 'Mercator ' + commonsType,
      presence: {
        geographic: [{
          id: 'mercator-location-' + latitude + '-' + index,
          mode: 'exact',
          geometry: { type: 'Point', coordinates: [0, latitude] },
        }],
        digital: { available: false },
      },
    }));
    const planetFeatures = publicMapFeatureCollection(records).features.filter(
      ({ properties }) => properties.semantic_level === 'planet',
    );
    const center = planetFeatures.find(
      ({ properties }) => properties.representation_kind === 'aggregate_summary',
    ).geometry.coordinates;
    const byType = new Map(planetFeatures
      .filter(({ properties }) => properties.representation_kind === 'aggregate_impression')
      .map((feature) => [feature.properties.commons_type, feature.geometry.coordinates]));
    const east = byType.get('software');
    const north = byType.get('water');
    const mercatorY = (value) => Math.log(Math.tan(Math.PI / 4 + value * Math.PI / 360));
    return {
      horizontal: Math.abs((east[0] - center[0]) * Math.PI / 180),
      vertical: Math.abs(mercatorY(north[1]) - mercatorY(center[1])),
    };
  };

  const equatorial = projectedRadiiAtLatitude(0);
  const polar = projectedRadiiAtLatitude(75);
  for (const radii of [equatorial, polar]) {
    assert(Math.abs(radii.horizontal - radii.vertical) / Math.max(radii.horizontal, radii.vertical) < 1e-9);
  }
  assert(Math.abs(equatorial.horizontal - polar.horizontal) / equatorial.horizontal < 1e-9);
});

test('coarser buckets may release while fine approximate aggregates remain withheld', () => {
  const records = Array.from({ length: 5 }, (_, index) => ({
    id: 'coarsen-' + index,
    commons_type: 'energy',
    title: 'Coarsen ' + index,
    presence: {
      geographic: [{
        id: 'coarsen-location-' + index,
        mode: 'approximate',
        geometry: { type: 'Point', coordinates: [0.01 * index, 0.01 * index] },
        uncertainty_meters_min: 300000,
      }],
      digital: { available: false },
    },
  }));
  const collection = publicMapFeatureCollection(records);
  const impressions = collection.features.filter(({ properties }) => properties.representation_kind === 'aggregate_impression');
  const privacyNotices = collection.features.filter(({ properties }) => properties.representation_kind === 'aggregate_privacy_notice');
  assert.deepEqual(impressions.map(({ properties }) => properties.semantic_level), ['planet', 'macroregion']);
  assert.deepEqual(privacyNotices.map(({ properties }) => properties.semantic_level), ['region']);
});

test('Commons type palette and non-colour codes match the active visual contract exactly', () => {
  assert.deepEqual(Object.keys(COMMONS_TYPE_COLOR_TOKENS), COMMONS_TYPE_VALUES);
  assert.deepEqual(Object.keys(COMMONS_TYPE_CODES), COMMONS_TYPE_VALUES);
  assert.equal(new Set(Object.values(COMMONS_TYPE_COLOR_TOKENS)).size, COMMONS_TYPE_VALUES.length);
  assert.equal(new Set(Object.values(COMMONS_TYPE_CODES)).size, COMMONS_TYPE_VALUES.length);
  const visualContract = JSON.parse(readFileSync(new URL('../../contracts/commonworld/visual-semantics.contract.json', import.meta.url), 'utf8'));
  const active = visualContract.classification_profiles.profiles.find(({ id }) => id === visualContract.classification_profiles.active_public_geographic_profile);
  assert.deepEqual(active.values.map(({ id }) => id), COMMONS_TYPE_VALUES);
  assert.deepEqual(Object.fromEntries(active.values.map(({ id, fill_seed_dark_surface }) => [id, fill_seed_dark_surface])), COMMONS_TYPE_COLOR_TOKENS);
  assert.deepEqual(Object.fromEntries(active.values.map(({ id, code }) => [id, code])), COMMONS_TYPE_CODES);
  assert.deepEqual(GEOGRAPHIC_IMPRESSION_LEVELS.map(({ id }) => id), ['planet', 'macroregion', 'region']);
});

test('digital layer filtering excludes geographic-only identities but retains dual presence identities', () => {
  assert.deepEqual(
    filterRecords(presenceAxisRecords, { digitalPath: ['sphere', 'communication_networks', 'community_networks'] }).map(({ id }) => id),
    ['freifunk', 'freifunk-hamburg'],
  );
  assert.deepEqual(
    filterRecords(presenceAxisRecords, { layer: 'communication_networks' }).map(({ id }) => id),
    ['freifunk', 'freifunk-hamburg'],
  );
  assert.deepEqual(
    filterRecords(presenceAxisRecords, { digitalPath: ['sphere', 'software_tools_production'] }).map(({ id }) => id),
    [],
  );
});

test('only evidenced relations to known identities are projected', () => {
  const records = structuredClone(presenceAxisRecords);
  records[2].relations.push({ type: 'cooperates-with', target_id: 'missing', source_ids: ['api'] });
  const relations = evidencedRelations(records);
  assert.strictEqual(relations, prepareCatalogProjection(records).relations);
  assert.deepEqual(relations, [{
    source_project_id: 'freifunk-hamburg',
    source_title: 'Freifunk Hamburg',
    target_project_id: 'freifunk',
    target_title: 'Freifunk',
    relation_type: 'chapter-of',
    evidenced: true,
  }]);

  const compactRecords = structuredClone(presenceAxisRecords);
  compactRecords[2].relations = [{ type: 'chapter-of', target_id: 'freifunk', evidenced: true }];
  assert.deepEqual(evidencedRelations(compactRecords), relations);
  assert.equal('source_ids' in relations[0], false);
  assert.equal('note' in relations[0], false);
});

test('semantic zoom remains presentation logic from planet to focus', () => {
  assert.equal(semanticZoomLevel(1.15), 'planet');
  assert.equal(semanticZoomLevel(2.2), 'macroregion');
  assert.equal(semanticZoomLevel(4.2), 'region');
  assert.equal(semanticZoomLevel(6.2), 'local');
  assert.equal(semanticZoomLevel(1.15, 'freifunk-hamburg'), 'focus');
  const recordsWithMalformedGeometry = [...presenceAxisRecords, {
    id: 'malformed-location',
    presence: {
      geographic: [{ mode: 'exact', geometry: { type: 'Point', coordinates: [true, false] } }],
      digital: { available: false },
    },
  }];
  assert.deepEqual(semanticLocationLine({ zoom: 4.2, records: recordsWithMalformedGeometry }), {
    level: 'region',
    crumbs: ['Erde', 'Region'],
    summary: '2 räumlich belegte Commons · öffentliche Flächen und ungefähre Orte',
  });
  assert.deepEqual(semanticLocationLine({ zoom: 1.15, records: presenceAxisRecords, selectedProjectId: 'freifunk' }), {
    level: 'focus',
    crumbs: ['Erde', 'Commons', 'Freifunk'],
    contentCrumbIndex: 2,
    summary: 'Digital · Ortsunabhängige digitale Präsenz',
  });
  assert.deepEqual(semanticLocationLine({ zoom: 1.15, records: presenceAxisRecords, selectedProjectId: 'freifunk-hamburg' }), {
    level: 'focus',
    crumbs: ['Erde', 'Commons', 'Freifunk Hamburg'],
    contentCrumbIndex: 2,
    summary: 'Vor Ort · Digital · 1 öffentlicher Ort · 1 verborgener Ort',
  });
  assert.deepEqual(semanticLocationLine({
    zoom: 1.15,
    records: [presenceAxisRecords[0]],
    selectedProjectId: 'freifunk-hamburg',
    selectedRecord: presenceAxisRecords[2],
  }), {
    level: 'focus',
    crumbs: ['Erde', 'Commons', 'Freifunk Hamburg'],
    contentCrumbIndex: 2,
    summary: 'Vor Ort · Digital · 1 öffentlicher Ort · 1 verborgener Ort',
  });
  const candidateRecord = { ...presenceAxisRecords[2], title: 'Freifunk Hamburg', _content_locale: 'en', _title_locale: 'en' };
  assert.deepEqual(semanticLocationLine({
    zoom: 1.15,
    records: [candidateRecord],
    selectedProjectId: 'freifunk-hamburg',
    locale: 'ar',
  }), {
    level: 'focus',
    crumbs: ['الأرض', 'Commons', 'Freifunk Hamburg'],
    contentCrumbIndex: 2,
    contentLocale: 'en',
    summary: 'في الموقع + رقمي · موقع عام واحد · موقع مخفي واحد',
  });
});

test('candidate runtime labels use candidate UI vocabulary over English catalog content', () => {
  assert.equal(commonsTypeLabel('community-network', 'es'), 'Red Comunitaria');
  assert.equal(recordPresentationLabel(presenceAxisRecords[0], 'es'), 'En el sitio');
  assert.equal(
    recordPresentationLabel(presenceAxisRecords[1], 'es'),
    'Digital · Comunicación y Redes › Redes Comunitarias',
  );
  assert.deepEqual(recordLocationSummaries(presenceAxisRecords[2], 'es'), [
    'Community Hamburg · aproximada, con al menos 5 km de incertidumbre',
    'Private Heimrouter · ubicación oculta',
  ]);
  assert.equal(commonsTypeLabel('community-network', 'ar'), 'شبكة مجتمعية');
  assert.equal(recordPresentationLabel(presenceAxisRecords[0], 'ar'), 'في الموقع');
});

test('presentation and location labels explain geographic, digital and dual presence truth', () => {
  assert.equal(recordPresentationLabel(presenceAxisRecords[0]), 'Vor Ort');
  assert.equal(recordPresentationLabel(presenceAxisRecords[1]), 'Digital · Kommunikation und Netze › Gemeinschaftsnetze');
  assert.equal(recordPresentationLabel(presenceAxisRecords[2]), 'Vor Ort · Digital · Kommunikation und Netze › Gemeinschaftsnetze');
  assert.deepEqual(recordLocationSummaries(presenceAxisRecords[0]), [
    'Rue Verheyden 121 · exakter öffentlicher Punkt',
    'Gebäude Le Nid · öffentliche Fläche',
  ]);
  assert.deepEqual(recordLocationSummaries(presenceAxisRecords[2]), [
    'Community Hamburg · ungefähr, mindestens 5 km Unschärfe',
    'Private Heimrouter · Ort verborgen',
  ]);
});
