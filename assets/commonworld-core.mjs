import { FALLBACK_LOCALE, documentDirection, normalizeLocale, taxonomyLabel, text as i18nText } from './commonworld-i18n.mjs?v=d14c432688c5';

export const DEFAULT_CAMERA = Object.freeze({
  lng: 8,
  lat: 24,
  zoom: 1.15,
  bearing: 0,
  pitch: 0,
});

export const MAX_MAP_ZOOM = 18;
export const MAP_GEOMETRY_SAMPLE_INTERVAL_MS = 64;
export const MAP_GEOMETRY_DIAGNOSTIC_SAMPLE_INTERVAL = 8;
export const DIGITAL_LAYER_TRANSITION_MS = 420;

export function mapTileCacheZoomLevels(deviceMemory) {
  const memoryGb = Number(deviceMemory);
  if (!Number.isFinite(memoryGb) || memoryGb <= 0) return 3;
  return memoryGb <= 4 ? 2 : 5;
}
const DIGITAL_LAYER_MAX_ZOOM = 8;

export const LAYERS = Object.freeze([
  Object.freeze({ id: 'knowledge_data', label: 'Wissen und offene Daten', trackLabel: 'Wissen', themes: ['knowledge', 'open-data', 'research', 'documentation'] }),
  Object.freeze({ id: 'software_infrastructure', label: 'Freie Software und Infrastruktur', trackLabel: 'Software', themes: ['free-software', 'open-source', 'infrastructure', 'platform'] }),
  Object.freeze({ id: 'media_culture', label: 'Offene Medien und Kultur', trackLabel: 'Medien', themes: ['open-media', 'culture', 'archives', 'creative-commons'] }),
  Object.freeze({ id: 'learning_education', label: 'Freies Lernen und Bildung', trackLabel: 'Lernen', themes: ['education', 'open-educational-resources', 'learning'] }),
  Object.freeze({ id: 'communication_networks', label: 'Kommunikation und Netze', trackLabel: 'Netze', themes: ['communication', 'community-network', 'federation', 'protocol'] }),
  Object.freeze({ id: 'mixed_other', label: 'Gemischte und weitere digitale Commons', trackLabel: 'Weitere', themes: [] }),
]);

export const DIGITAL_TAXONOMY_VERSION = 'digital-ring-bundles-v1';
export const DIGITAL_ROOT_ID = 'sphere';
export const DIGITAL_ROOT_PATH = Object.freeze([DIGITAL_ROOT_ID]);
const DIGITAL_UNCLASSIFIED_NODE_ID = 'unclassified_future_theme';
const DIGITAL_ID_PATTERN = /^[a-z][a-z0-9_-]{0,95}$/;


const normalizedLocale = (locale = FALLBACK_LOCALE) => normalizeLocale(locale, FALLBACK_LOCALE);
const localizedValue = (locale, key, german, variables = {}) =>
  i18nText(normalizedLocale(locale), key, german, variables);
const digitalNodeLabel = (node, locale = FALLBACK_LOCALE) =>
  taxonomyLabel(node?.id ?? '', normalizedLocale(locale), node?.label_de ?? node?.id ?? '');

const deepFreeze = (value) => {
  if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value;
  Object.freeze(value);
  for (const child of Object.values(value)) deepFreeze(child);
  return value;
};

export const DIGITAL_TAXONOMY = deepFreeze({
  schema_version: 1,
  kind: 'commonworld_digital_ring_bundle_taxonomy',
  version: DIGITAL_TAXONOMY_VERSION,
  version_rule: 'Minor versions may add explicit themes and child nodes; existing stable ids, parent paths and legacy aliases remain valid until a new major version.',
  levels: ['sphere', 'field', 'network', 'identity'],
  root_id: DIGITAL_ROOT_ID,
  unknown_theme_node_id: DIGITAL_UNCLASSIFIED_NODE_ID,
  nodes: [
    { id: DIGITAL_ROOT_ID, parent_id: null, type: 'sphere', label_de: 'Digitale Commons-Sphäre', order: 0, themes: [] },
    { id: 'knowledge_learning_culture', parent_id: DIGITAL_ROOT_ID, type: 'field', label_de: 'Wissen, Lernen und Kultur', order: 0, themes: [] },
    { id: 'software_tools_production', parent_id: DIGITAL_ROOT_ID, type: 'field', label_de: 'Software, Werkzeuge und Produktion', order: 1, themes: [] },
    { id: 'communication_networks', parent_id: DIGITAL_ROOT_ID, type: 'field', label_de: 'Kommunikation und Netze', order: 2, themes: [] },
    { id: 'provision_land_ecology', parent_id: DIGITAL_ROOT_ID, type: 'field', label_de: 'Versorgung, Land und Ökologie', order: 3, themes: [] },
    { id: 'cooperation_self_organization', parent_id: DIGITAL_ROOT_ID, type: 'field', label_de: 'Kooperation und Selbstorganisation', order: 4, themes: [] },
    { id: DIGITAL_UNCLASSIFIED_NODE_ID, parent_id: DIGITAL_ROOT_ID, type: 'diagnostic', label_de: 'Unklassifizierte neue Themen', order: 90, themes: [] },

    { id: 'open_knowledge_data', parent_id: 'knowledge_learning_culture', type: 'network', label_de: 'Offenes Wissen und Daten', order: 0, themes: ['knowledge', 'open-data', 'open-knowledge', 'documentation', 'research', 'citizen-science'] },
    { id: 'learning_education', parent_id: 'knowledge_learning_culture', type: 'network', label_de: 'Lernen und Bildung', order: 1, themes: ['education', 'learning', 'open-educational-resources', 'digital-literacy', 'environmental-education'] },
    { id: 'media_culture', parent_id: 'knowledge_learning_culture', type: 'network', label_de: 'Medien, Archive und Kultur', order: 2, themes: ['archives', 'creative-commons', 'cultural-heritage', 'culture', 'music', 'open-media', 'public-domain'] },
    { id: 'knowledge_learning_bridge', parent_id: 'knowledge_learning_culture', type: 'interface', label_de: 'Wissens- und Lernbrücke', order: 3, themes: [] },

    { id: 'free_software', parent_id: 'software_tools_production', type: 'network', label_de: 'Freie Software und Infrastruktur', order: 0, themes: ['free-software', 'open-source', 'software-infrastructure', 'infrastructure'] },
    { id: 'open_hardware_production', parent_id: 'software_tools_production', type: 'network', label_de: 'Offene Hardware und Produktion', order: 1, themes: ['appropriate-technology', 'distributed-manufacturing', 'open-hardware'] },
    { id: 'shared_platforms_tools', parent_id: 'software_tools_production', type: 'network', label_de: 'Plattformen und geteilte Werkzeuge', order: 2, themes: ['platform', 'shared-tools', 'tool-sharing', 'repair', 'circular-economy', 'skills', 'shared-space'] },
    { id: 'knowledge_software_bridge', parent_id: 'software_tools_production', type: 'interface', label_de: 'Daten- und Softwarebrücke', order: 3, themes: [] },

    { id: 'community_networks', parent_id: 'communication_networks', type: 'network', label_de: 'Gemeinschaftsnetze', order: 0, themes: ['communication', 'community-network', 'rural-infrastructure', 'digital-equity'] },
    { id: 'federated_protocols', parent_id: 'communication_networks', type: 'network', label_de: 'Föderation und Protokolle', order: 1, themes: ['federation', 'protocol'] },
    { id: 'network_coordination', parent_id: 'communication_networks', type: 'network', label_de: 'Vernetzte Koordination', order: 2, themes: ['network'] },

    { id: 'food_seed_agriculture', parent_id: 'provision_land_ecology', type: 'network', label_de: 'Saatgut, Ernährung und Landwirtschaft', order: 0, themes: ['agriculture', 'agrobiodiversity', 'food', 'indigenous-knowledge', 'seeds'] },
    { id: 'water_irrigation', parent_id: 'provision_land_ecology', type: 'network', label_de: 'Wasser und Bewässerung', order: 1, themes: ['water', 'irrigation'] },
    { id: 'renewable_energy', parent_id: 'provision_land_ecology', type: 'network', label_de: 'Erneuerbare Energie', order: 2, themes: ['energy', 'renewable-energy'] },
    { id: 'health_software', parent_id: 'provision_land_ecology', type: 'interface', label_de: 'Offene Gesundheitsversorgung', order: 3, themes: ['health'] },
    { id: 'land_ecology', parent_id: 'provision_land_ecology', type: 'network', label_de: 'Land, Stadtgrün und Ökologie', order: 4, themes: ['biodiversity', 'climate-resilience', 'community-land', 'environment', 'fisheries', 'forest', 'forest-conservation', 'land-commons', 'marine-conservation', 'urban-gardening'] },
    { id: 'food_distribution_platforms', parent_id: 'provision_land_ecology', type: 'interface', label_de: 'Ernährungsplattformen', order: 5, themes: [] },
    { id: 'energy_cooperatives', parent_id: 'provision_land_ecology', type: 'interface', label_de: 'Energiegenossenschaften', order: 6, themes: ['energy-democracy'] },
    { id: 'watershed_food_systems', parent_id: 'provision_land_ecology', type: 'interface', label_de: 'Wasser- und Ernährungssysteme', order: 7, themes: [] },

    { id: 'cooperative_governance', parent_id: 'cooperation_self_organization', type: 'network', label_de: 'Gemeinschaftliche Governance und Genossenschaften', order: 0, themes: ['commons-governance', 'community-maintenance', 'community-ownership', 'cooperative', 'cooperative-economy', 'customary-governance', 'volunteer-community'] },
    { id: 'civic_technology', parent_id: 'cooperation_self_organization', type: 'interface', label_de: 'Civic Tech und Selbstorganisation', order: 1, themes: ['civic-tech'] },
    { id: 'mutual_local_self_help', parent_id: 'cooperation_self_organization', type: 'network', label_de: 'Nachbarschaft und gegenseitige Hilfe', order: 2, themes: ['care', 'mutual-aid', 'neighbourhood'] },
  ],
  compound_rules: [
    { id: 'food_seed_system', all_themes: ['seeds', 'food', 'agriculture'], target_node_id: 'food_seed_agriculture', reason: 'seed, food and agriculture evidence forms one provision bundle' },
    { id: 'open_data_infrastructure', all_themes: ['open-data', 'infrastructure'], target_node_id: 'knowledge_software_bridge', reason: 'open data whose public utility is infrastructure' },
    { id: 'community_network_infrastructure', all_themes: ['communication', 'community-network'], target_node_id: 'community_networks', reason: 'digital communication commons organized as community networks' },
    { id: 'food_platform', all_themes: ['food', 'platform'], target_node_id: 'food_distribution_platforms', reason: 'food commons mediated by an open platform' },
    { id: 'energy_cooperative', all_themes: ['energy', 'cooperative-economy'], target_node_id: 'energy_cooperatives', reason: 'energy provision organized cooperatively' },
    { id: 'community_owned_energy', all_themes: ['energy', 'community-ownership'], target_node_id: 'energy_cooperatives', reason: 'energy provision held through community ownership' },
    { id: 'water_food', all_themes: ['water', 'food'], target_node_id: 'watershed_food_systems', reason: 'water governance tied to food and agriculture' },
    { id: 'open_source_hardware_production', all_themes: ['open-source', 'open-hardware', 'distributed-manufacturing'], target_node_id: 'open_hardware_production', reason: 'open source ecology combines software, hardware and distributed production' },
    { id: 'health_open_software', all_themes: ['health', 'open-source'], target_node_id: 'health_software', reason: 'health provision implemented as open software' },
    { id: 'civic_tech_open_data', all_themes: ['civic-tech', 'open-data'], target_node_id: 'civic_technology', reason: 'civic technology coordinates data, code and governance' },
    { id: 'community_maintained_water', all_themes: ['water', 'community-maintenance'], target_node_id: 'water_irrigation', reason: 'water infrastructure whose upkeep is organized as a community responsibility' },
    { id: 'community_stewarded_marine_ecosystem', all_themes: ['marine-conservation', 'community-ownership', 'customary-governance'], target_node_id: 'land_ecology', reason: 'customary community ownership organizes stewardship of a marine ecosystem' },
    { id: 'community_conservation_governance', all_themes: ['climate-resilience', 'community-land', 'commons-governance'], target_node_id: 'cooperative_governance', reason: 'community conservation resilience is organized through shared governance' },
    { id: 'community_forest_open_data', all_themes: ['forest', 'open-data'], target_node_id: 'open_knowledge_data', reason: 'community forest knowledge is maintained as a shared public data resource' },
  ],
  tie_rules: [
    { id: 'knowledge_learning_same_field', candidate_node_ids: ['learning_education', 'open_knowledge_data'], target_node_id: 'knowledge_learning_bridge', reason: 'equal knowledge and learning themes share the knowledge field' },
    { id: 'knowledge_software_cross_field', candidate_node_ids: ['free_software', 'open_knowledge_data'], target_node_id: 'knowledge_software_bridge', reason: 'equal data and software evidence becomes an explicit interface bundle' },
    { id: 'food_water_same_field', candidate_node_ids: ['food_seed_agriculture', 'water_irrigation'], target_node_id: 'watershed_food_systems', reason: 'equal food and water evidence shares the provision field' },
    { id: 'community_owned_energy_governance', candidate_node_ids: ['cooperative_governance', 'energy_cooperatives'], target_node_id: 'energy_cooperatives', reason: 'when community-owned energy and cooperative governance score equally, the provision-specific energy cooperative bundle is the narrower public path' },
  ],
  same_field_tie_fallbacks: {
    knowledge_learning_culture: 'knowledge_learning_bridge',
    software_tools_production: 'knowledge_software_bridge',
    provision_land_ecology: 'watershed_food_systems',
  },
  legacy_layer_aliases: [
    { alias: 'knowledge_data', target_path: ['sphere', 'knowledge_learning_culture', 'open_knowledge_data'], reason: 'legacy six-layer knowledge/data links' },
    { alias: 'software_infrastructure', target_path: ['sphere', 'software_tools_production', 'free_software'], reason: 'legacy six-layer software/infrastructure links' },
    { alias: 'media_culture', target_path: ['sphere', 'knowledge_learning_culture', 'media_culture'], reason: 'legacy six-layer media/culture links' },
    { alias: 'learning_education', target_path: ['sphere', 'knowledge_learning_culture', 'learning_education'], reason: 'legacy six-layer learning links' },
    { alias: 'communication_networks', target_path: ['sphere', 'communication_networks', 'community_networks'], reason: 'legacy six-layer communication links' },
    { alias: 'mixed_other', target_path: ['sphere'], broad_alias_without_filter: true, reason: 'legacy broad fallback cannot be a durable public bundle' },
  ],
});

export const DIGITAL_RING_FIELDS = Object.freeze(
  DIGITAL_TAXONOMY.nodes
    .filter((node) => node.parent_id === DIGITAL_ROOT_ID && node.type === 'field')
    .sort((left, right) => left.order - right.order)
    .map((node) => Object.freeze({
      id: node.id,
      label: node.label_de,
      trackLabel: node.label_de.split(',')[0],
      path: Object.freeze([DIGITAL_ROOT_ID, node.id]),
    })),
);

export const ORBIT_PROFILES = Object.freeze([
  Object.freeze({ rx: 316, ry: 300, rotation: -8 }),
  Object.freeze({ rx: 310, ry: 282, rotation: 20 }),
  Object.freeze({ rx: 304, ry: 268, rotation: 43 }),
  Object.freeze({ rx: 298, ry: 288, rotation: -31 }),
  Object.freeze({ rx: 292, ry: 274, rotation: 63 }),
  Object.freeze({ rx: 286, ry: 294, rotation: -62 }),
  Object.freeze({ rx: 280, ry: 262, rotation: 78 }),
  Object.freeze({ rx: 274, ry: 284, rotation: -77 }),
]);

const finite = (value, fallback) => {
  if (value === null || value === undefined || value === '') return fallback;
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
};
const clamp = (value, minimum, maximum) => Math.min(maximum, Math.max(minimum, value));
const rounded = (value, digits) => Number(value.toFixed(digits));

export function safeExternalHttpsUrl(value) {
  if (typeof value !== 'string' || value.trim() !== value) return null;
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return null;
    return parsed.href;
  } catch {
    return null;
  }
}

export function hasDigitalPresence(record) {
  return record?.presence?.digital?.available === true;
}

export const UNKNOWN_ACTIVITY_DISCLOSURE = 'Aktueller Betriebszustand nicht zeitnah verifiziert';
const FIRST_STRONG_ISOLATE = '⁨';
const POP_DIRECTIONAL_ISOLATE = '⁩';

export function bidiIsolateForLocale(value, locale = FALLBACK_LOCALE) {
  const text = String(value ?? '');
  return documentDirection(locale) === 'rtl'
    ? `${FIRST_STRONG_ISOLATE}${text}${POP_DIRECTIONAL_ISOLATE}`
    : text;
}

export function recordActivityNotice(record, locale = FALLBACK_LOCALE) {
  if (record?.activity?.status !== 'unknown') return '';
  const observedAt = bidiIsolateForLocale(
    record?.activity?.observed_at ?? localizedValue(locale, 'unknown', 'unbekannt'),
    locale,
  );
  const nextReviewAt = bidiIsolateForLocale(
    record?.curation?.next_review_at ?? localizedValue(locale, 'open_date', 'offen'),
    locale,
  );
  return localizedValue(
    locale,
    'activity_unknown_runtime',
    `${UNKNOWN_ACTIVITY_DISCLOSURE}. Quellen geprüft am {observed}; priorisierte Nachprüfung {next}.`,
    { observed: observedAt, next: nextReviewAt },
  );
}

export function deriveLayer(record) {
  if (!hasDigitalPresence(record)) return null;
  const themes = new Set(Array.isArray(record.themes) ? record.themes : []);
  const scores = LAYERS.filter((layer) => layer.id !== 'mixed_other').map((layer) => ({
    id: layer.id,
    score: layer.themes.reduce((total, theme) => total + (themes.has(theme) ? 1 : 0), 0),
  }));
  const maximum = Math.max(0, ...scores.map(({ score }) => score));
  const winners = scores.filter(({ score }) => score === maximum && score > 0);
  return winners.length === 1 ? winners[0].id : 'mixed_other';
}

function digitalNodeMap(taxonomy = DIGITAL_TAXONOMY) {
  return new Map((taxonomy.nodes ?? []).map((node) => [node.id, node]));
}

function digitalChildrenByParent(taxonomy = DIGITAL_TAXONOMY) {
  const children = new Map();
  for (const node of taxonomy.nodes ?? []) {
    if (node.parent_id === null || node.parent_id === undefined) continue;
    if (!children.has(node.parent_id)) children.set(node.parent_id, []);
    children.get(node.parent_id).push(node);
  }
  for (const values of children.values()) {
    values.sort((left, right) => left.order - right.order || left.id.localeCompare(right.id));
  }
  return children;
}

function digitalThemeMap(taxonomy = DIGITAL_TAXONOMY) {
  const map = new Map();
  for (const node of taxonomy.nodes ?? []) {
    for (const theme of Array.isArray(node.themes) ? node.themes : []) {
      map.set(theme, node.id);
    }
  }
  return map;
}

function digitalParentPath(nodeId, taxonomy = DIGITAL_TAXONOMY) {
  const nodes = digitalNodeMap(taxonomy);
  const path = [];
  let current = nodes.get(nodeId);
  const seen = new Set();
  while (current) {
    if (seen.has(current.id)) return null;
    seen.add(current.id);
    path.unshift(current.id);
    if (current.parent_id === null || current.parent_id === undefined) break;
    current = nodes.get(current.parent_id);
  }
  return path[0] === taxonomy.root_id ? Object.freeze(path) : null;
}

export function serializeDigitalPath(path = DIGITAL_ROOT_PATH) {
  const parts = Array.isArray(path) ? path : String(path ?? '').split('/');
  const cleaned = parts.map((part) => String(part ?? '').trim()).filter(Boolean);
  return cleaned.length ? cleaned.join('/') : DIGITAL_ROOT_ID;
}

export function digitalPathFromLegacyLayer(layerId, taxonomy = DIGITAL_TAXONOMY) {
  const alias = (taxonomy.legacy_layer_aliases ?? []).find((entry) => entry.alias === layerId);
  return alias ? Object.freeze([...alias.target_path]) : null;
}

export function normalizeDigitalPath(value = '', { taxonomy = DIGITAL_TAXONOMY } = {}) {
  const root = Object.freeze([taxonomy.root_id ?? DIGITAL_ROOT_ID]);
  const fail = (reason) => Object.freeze({
    valid: false,
    reason,
    path: root,
    pathKey: serializeDigitalPath(root),
    nodeId: root[0],
  });
  const isArray = Array.isArray(value);
  const serialized = isArray ? null : String(value ?? '');
  // Only an absent/empty value denotes the root; every explicit slash must separate two canonical segments.
  if (!isArray && serialized === '') {
    return Object.freeze({ valid: true, reason: 'root', path: root, pathKey: serializeDigitalPath(root), nodeId: root[0] });
  }
  const parts = isArray ? value.map((part) => String(part ?? '')) : serialized.split('/');
  if (!parts.length || parts.some((part) => part.length === 0 || part !== part.trim())) return fail('empty-or-whitespace-segment');
  if (parts.some((part) => part === '.' || part === '..' || !DIGITAL_ID_PATTERN.test(part))) return fail('invalid-segment');
  if (parts[0] !== (taxonomy.root_id ?? DIGITAL_ROOT_ID)) return fail('wrong-root');

  const nodes = digitalNodeMap(taxonomy);
  let current = nodes.get(parts[0]);
  if (!current) return fail('missing-root');
  for (const part of parts.slice(1)) {
    const next = nodes.get(part);
    if (!next || next.parent_id !== current.id) return fail('unknown-child');
    current = next;
  }
  const path = Object.freeze([...parts]);
  return Object.freeze({
    valid: true,
    reason: 'matched',
    path,
    pathKey: serializeDigitalPath(path),
    nodeId: current.id,
  });
}

function explicitFieldIds(taxonomy = DIGITAL_TAXONOMY) {
  return (taxonomy.nodes ?? [])
    .filter((node) => node.parent_id === taxonomy.root_id && node.type === 'field')
    .sort((left, right) => left.order - right.order)
    .map((node) => node.id);
}

export function validateDigitalTaxonomy(taxonomy = DIGITAL_TAXONOMY) {
  const errors = [];
  if (taxonomy.schema_version !== 1) errors.push('digital taxonomy schema_version must be 1');
  if (taxonomy.kind !== 'commonworld_digital_ring_bundle_taxonomy') errors.push('digital taxonomy kind mismatch');
  if (taxonomy.version !== DIGITAL_TAXONOMY_VERSION) errors.push('digital taxonomy version mismatch');
  if (!Array.isArray(taxonomy.levels) || taxonomy.levels.join('>') !== 'sphere>field>network>identity') errors.push('digital taxonomy levels must be sphere > field > network > identity');
  const nodes = Array.isArray(taxonomy.nodes) ? taxonomy.nodes : [];
  if (!nodes.length) errors.push('digital taxonomy nodes must be a non-empty array');
  const nodeIds = nodes.map((node) => node?.id);
  if (new Set(nodeIds).size !== nodeIds.length) errors.push('digital taxonomy node ids must be unique');
  const nodeMap = digitalNodeMap(taxonomy);
  const roots = nodes.filter((node) => node.parent_id === null);
  if (roots.length !== 1 || roots[0]?.id !== taxonomy.root_id || roots[0]?.type !== 'sphere') errors.push('digital taxonomy must have exactly one sphere root');
  for (const node of nodes) {
    if (!DIGITAL_ID_PATTERN.test(node.id ?? '')) errors.push(`digital taxonomy node id is not stable ASCII: ${node.id}`);
    if (!['sphere', 'field', 'network', 'interface', 'diagnostic'].includes(node.type)) errors.push(`digital taxonomy node has invalid type: ${node.id}`);
    if (typeof node.label_de !== 'string' || !node.label_de.trim()) errors.push(`digital taxonomy node lacks German label: ${node.id}`);
    if (!Number.isInteger(node.order) || node.order < 0) errors.push(`digital taxonomy node lacks stable order: ${node.id}`);
    if (node.parent_id !== null && !nodeMap.has(node.parent_id)) errors.push(`digital taxonomy node has missing parent: ${node.id}`);
  }
  for (const [parentId, children] of digitalChildrenByParent(taxonomy)) {
    const orders = children.map((node) => node.order);
    if (new Set(orders).size !== orders.length) errors.push(`digital taxonomy sibling order is not unique below ${parentId}`);
  }
  for (const node of nodes) {
    const seen = new Set();
    let current = node;
    while (current?.parent_id !== null && current?.parent_id !== undefined) {
      if (seen.has(current.id)) {
        errors.push(`digital taxonomy contains a cycle at ${node.id}`);
        break;
      }
      seen.add(current.id);
      current = nodeMap.get(current.parent_id);
    }
  }
  const fieldIds = explicitFieldIds(taxonomy);
  if (fieldIds.join('|') !== 'knowledge_learning_culture|software_tools_production|communication_networks|provision_land_ecology|cooperation_self_organization') {
    errors.push('digital taxonomy must expose exactly the five canonical main fields');
  }

  const themeOwners = new Map();
  for (const node of nodes) {
    for (const theme of Array.isArray(node.themes) ? node.themes : []) {
      if (themeOwners.has(theme)) errors.push(`digital taxonomy theme has multiple owners: ${theme}`);
      themeOwners.set(theme, node.id);
    }
  }
  const compoundThemes = new Set();
  for (const rule of taxonomy.compound_rules ?? []) {
    if (!DIGITAL_ID_PATTERN.test(rule.id ?? '')) errors.push(`digital taxonomy compound rule id is invalid: ${rule.id}`);
    if (!nodeMap.has(rule.target_node_id)) errors.push(`digital taxonomy compound rule targets missing node: ${rule.id}`);
    const allThemes = Array.isArray(rule.all_themes) ? rule.all_themes : [];
    if (!allThemes.length) errors.push(`digital taxonomy compound rule has no themes: ${rule.id}`);
    for (const theme of allThemes) {
      if (!themeOwners.has(theme)) errors.push(`digital taxonomy compound rule references unknown theme: ${rule.id}:${theme}`);
      compoundThemes.add(theme);
    }
  }
  const tieKeys = new Set();
  for (const rule of taxonomy.tie_rules ?? []) {
    if (!DIGITAL_ID_PATTERN.test(rule.id ?? '')) errors.push(`digital taxonomy tie rule id is invalid: ${rule.id}`);
    if (!nodeMap.has(rule.target_node_id)) errors.push(`digital taxonomy tie rule targets missing node: ${rule.id}`);
    const candidates = Array.isArray(rule.candidate_node_ids) ? [...rule.candidate_node_ids].sort() : [];
    if (candidates.length < 2 || candidates.some((id) => !nodeMap.has(id))) errors.push(`digital taxonomy tie rule candidates are invalid: ${rule.id}`);
    const key = candidates.join('|');
    if (tieKeys.has(key)) errors.push(`digital taxonomy duplicate tie rule candidate set: ${key}`);
    tieKeys.add(key);
  }
  const aliases = Array.isArray(taxonomy.legacy_layer_aliases) ? taxonomy.legacy_layer_aliases : [];
  const aliasIds = aliases.map((alias) => alias?.alias);
  if (new Set(aliasIds).size !== aliasIds.length) errors.push('digital taxonomy legacy aliases must be unique');
  for (const alias of aliases) {
    if (!LAYERS.some(({ id }) => id === alias.alias)) errors.push(`digital taxonomy legacy alias is not an old layer id: ${alias.alias}`);
    const normalized = normalizeDigitalPath(alias.target_path, { taxonomy });
    if (!normalized.valid) errors.push(`digital taxonomy legacy alias target is invalid: ${alias.alias}`);
    if (typeof alias.reason !== 'string' || !alias.reason.trim()) errors.push(`digital taxonomy legacy alias lacks reason: ${alias.alias}`);
    if (alias.alias === 'mixed_other' && (normalized.pathKey !== taxonomy.root_id || alias.broad_alias_without_filter !== true)) {
      errors.push('digital taxonomy legacy mixed_other alias must orient to the unfiltered root');
    }
  }
  for (const layer of LAYERS) {
    if (!aliases.some((alias) => alias.alias === layer.id)) errors.push(`digital taxonomy missing legacy alias for ${layer.id}`);
  }
  if (!nodeMap.has(taxonomy.unknown_theme_node_id)) errors.push('digital taxonomy unknown-theme diagnostic node is missing');
  return Object.freeze(errors);
}

function candidateFieldId(nodeId, taxonomy = DIGITAL_TAXONOMY) {
  const nodes = digitalNodeMap(taxonomy);
  let current = nodes.get(nodeId);
  while (current && current.parent_id !== null && current.parent_id !== taxonomy.root_id) current = nodes.get(current.parent_id);
  return current?.type === 'field' ? current.id : null;
}

function addCandidate(candidates, nodeId, score, matchedThemes, source) {
  const existing = candidates.get(nodeId);
  if (!existing || existing.score < score) {
    const previousThemes = existing ? [...existing.matchedThemes] : [];
    const previousSources = existing ? [...existing.sources] : [];
    candidates.set(nodeId, { nodeId, score, matchedThemes: new Set([...previousThemes, ...matchedThemes]), sources: new Set([...previousSources, source]) });
    return;
  }
  if (source.startsWith('theme:') && [...existing.sources].every((entry) => entry.startsWith('theme:'))) {
    existing.score += score;
    for (const theme of matchedThemes) existing.matchedThemes.add(theme);
    existing.sources.add(source);
    return;
  }
  if (existing.score === score) {
    for (const theme of matchedThemes) existing.matchedThemes.add(theme);
    existing.sources.add(source);
  }
}

function freezeDerivation(result) {
  return Object.freeze({
    ...result,
    path: result.path ? Object.freeze([...result.path]) : null,
    unknownThemes: Object.freeze([...(result.unknownThemes ?? [])]),
    matchedThemes: Object.freeze([...(result.matchedThemes ?? [])]),
    candidateNodeIds: Object.freeze([...(result.candidateNodeIds ?? [])]),
  });
}

export function deriveDigitalProjectPath(record, { taxonomy = DIGITAL_TAXONOMY } = {}) {
  if (!hasDigitalPresence(record)) return null;
  const rawThemes = Array.isArray(record?.themes) ? record.themes : [];
  const themes = Object.freeze([...new Set(rawThemes.filter((theme) => typeof theme === 'string'))].sort());
  const themeMap = digitalThemeMap(taxonomy);
  const unknownThemes = themes.filter((theme) => !themeMap.has(theme));
  const candidates = new Map();

  for (const theme of themes) {
    const nodeId = themeMap.get(theme);
    if (nodeId) addCandidate(candidates, nodeId, 1, [theme], `theme:${theme}`);
  }
  const themeSet = new Set(themes);
  for (const rule of taxonomy.compound_rules ?? []) {
    const allThemes = Array.isArray(rule.all_themes) ? rule.all_themes : [];
    if (allThemes.length && allThemes.every((theme) => themeSet.has(theme))) {
      addCandidate(candidates, rule.target_node_id, allThemes.length + 1, allThemes, `compound:${rule.id}`);
    }
  }
  if (candidates.size === 0) {
    const path = digitalParentPath(taxonomy.unknown_theme_node_id, taxonomy) ?? DIGITAL_ROOT_PATH;
    return freezeDerivation({
      status: 'unclassified',
      reason: 'no-known-digital-theme',
      path,
      pathKey: serializeDigitalPath(path),
      nodeId: taxonomy.unknown_theme_node_id,
      matchedThemes: [],
      unknownThemes,
      candidateNodeIds: [],
    });
  }

  const maximum = Math.max(...[...candidates.values()].map(({ score }) => score));
  let winners = [...candidates.values()].filter(({ score }) => score === maximum);
  if (winners.length > 1) {
    const winnerIds = winners.map(({ nodeId }) => nodeId).sort();
    const exactTie = (taxonomy.tie_rules ?? []).find((rule) => {
      const candidatesForRule = [...(rule.candidate_node_ids ?? [])].sort();
      return candidatesForRule.length === winnerIds.length && candidatesForRule.every((id, index) => id === winnerIds[index]);
    });
    if (exactTie) {
      const matched = [...new Set(winners.flatMap(({ matchedThemes }) => [...matchedThemes]))].sort();
      winners = [{ nodeId: exactTie.target_node_id, score: maximum, matchedThemes: new Set(matched), sources: new Set([`tie:${exactTie.id}`]) }];
    } else {
      const fields = [...new Set(winnerIds.map((nodeId) => candidateFieldId(nodeId, taxonomy)).filter(Boolean))];
      const fallback = fields.length === 1 ? taxonomy.same_field_tie_fallbacks?.[fields[0]] : null;
      if (fallback) {
        const matched = [...new Set(winners.flatMap(({ matchedThemes }) => [...matchedThemes]))].sort();
        winners = [{ nodeId: fallback, score: maximum, matchedThemes: new Set(matched), sources: new Set([`same-field:${fields[0]}`]) }];
      }
    }
  }
  if (winners.length !== 1) {
    const path = digitalParentPath(taxonomy.unknown_theme_node_id, taxonomy) ?? DIGITAL_ROOT_PATH;
    return freezeDerivation({
      status: 'unclassified',
      reason: 'unresolved-theme-tie',
      path,
      pathKey: serializeDigitalPath(path),
      nodeId: taxonomy.unknown_theme_node_id,
      matchedThemes: [],
      unknownThemes,
      candidateNodeIds: winners.map(({ nodeId }) => nodeId).sort(),
    });
  }
  const winner = winners[0];
  const path = digitalParentPath(winner.nodeId, taxonomy) ?? DIGITAL_ROOT_PATH;
  return freezeDerivation({
    status: unknownThemes.length ? 'classified_with_unknown_theme_diagnostic' : 'classified',
    reason: [...winner.sources].sort().join('+'),
    path,
    pathKey: serializeDigitalPath(path),
    nodeId: winner.nodeId,
    matchedThemes: [...winner.matchedThemes].sort(),
    unknownThemes,
    candidateNodeIds: [winner.nodeId],
  });
}

export function digitalPathContainsRecord(path, record, { taxonomy = DIGITAL_TAXONOMY } = {}) {
  const normalized = normalizeDigitalPath(path, { taxonomy });
  if (!normalized.valid || normalized.path.length === 1) return true;
  if (!hasDigitalPresence(record)) return false;
  const derived = deriveDigitalProjectPath(record, { taxonomy });
  if (!derived?.path) return false;
  return normalized.path.every((segment, index) => derived.path[index] === segment);
}

function freezeDigitalTreeNode(node) {
  node.identityIds = Object.freeze([...node.identityIds].sort());
  node.directIdentityIds = Object.freeze([...node.directIdentityIds].sort());
  node.children = Object.freeze(node.children);
  node.identityCount = node.identityIds.length;
  node.directIdentityCount = node.directIdentityIds.length;
  node.childIdentityCount = new Set(node.children.flatMap((child) => child.identityIds)).size;
  return Object.freeze(node);
}

const digitalTreeCache = new WeakMap();
let digitalTreeConstructionCount = 0;

export function digitalPresentationTreeConstructionCount() {
  return digitalTreeConstructionCount;
}

export function buildDigitalPresentationTree(records = [], { taxonomy = DIGITAL_TAXONOMY, locale = FALLBACK_LOCALE } = {}) {
  const sourceRecords = Array.isArray(records) ? records : [];
  const localeKey = normalizedLocale(locale);
  let treesByTaxonomy = digitalTreeCache.get(sourceRecords);
  let treesByLocale = treesByTaxonomy?.get(taxonomy);
  const cached = treesByLocale?.get(localeKey);
  if (cached) return cached;
  digitalTreeConstructionCount += 1;
  const nodeMap = digitalNodeMap(taxonomy);
  const pathById = new Map();
  for (const node of taxonomy.nodes ?? []) {
    pathById.set(node.id, digitalParentPath(node.id, taxonomy));
  }
  const treeNodes = new Map();
  for (const node of taxonomy.nodes ?? []) {
    const path = pathById.get(node.id);
    if (!path) continue;
    const pathKey = serializeDigitalPath(path);
    const parentPath = node.parent_id === null ? null : pathById.get(node.parent_id);
    treeNodes.set(pathKey, {
      id: node.id,
      nodeId: node.id,
      type: node.type,
      label: digitalNodeLabel(node, localeKey),
      order: node.order,
      path,
      pathKey,
      parentId: node.parent_id,
      parentPathKey: parentPath ? serializeDigitalPath(parentPath) : null,
      themes: Object.freeze([...(node.themes ?? [])]),
      identityIds: new Set(),
      directIdentityIds: new Set(),
      children: [],
    });
  }
  const diagnostics = [];
  const recordsById = new Map();
  for (const record of sourceRecords) {
    if (!record?.id || recordsById.has(record.id)) continue;
    recordsById.set(record.id, record);
    const derived = deriveDigitalProjectPath(record, { taxonomy });
    if (!derived) continue;
    const parentPathKey = derived.pathKey;
    const parent = treeNodes.get(parentPathKey);
    if (!parent) continue;
    const identityPath = Object.freeze([...derived.path, record.id]);
    const identityPathKey = serializeDigitalPath(identityPath);
    const identityNode = {
      id: record.id,
      nodeId: record.id,
      type: 'identity',
      label: record.title ?? record.id,
      order: 0,
      path: identityPath,
      pathKey: identityPathKey,
      parentId: parent.id,
      parentPathKey,
      projectId: record.id,
      themes: Object.freeze([]),
      identityIds: new Set([record.id]),
      directIdentityIds: new Set([record.id]),
      children: [],
      derivation: derived,
    };
    treeNodes.set(identityPathKey, identityNode);
    parent.children.push(identityNode);
    parent.directIdentityIds.add(record.id);
    for (let index = 1; index <= derived.path.length; index += 1) {
      treeNodes.get(serializeDigitalPath(derived.path.slice(0, index)))?.identityIds.add(record.id);
    }
    if (derived.status !== 'classified') diagnostics.push(Object.freeze({ projectId: record.id, status: derived.status, unknownThemes: derived.unknownThemes, candidateNodeIds: derived.candidateNodeIds }));
  }
  for (const node of treeNodes.values()) {
    if (node.type === 'identity') continue;
    const staticChildren = (digitalChildrenByParent(taxonomy).get(node.id) ?? [])
      .map((child) => treeNodes.get(serializeDigitalPath(pathById.get(child.id))))
      .filter(Boolean);
    const identityChildren = node.children
      .filter((child) => child.type === 'identity')
      .sort((left, right) => left.label.localeCompare(right.label, localeKey) || left.id.localeCompare(right.id));
    node.children = [...staticChildren, ...identityChildren];
  }
  const frozenNodes = new Map();
  const orderedNodes = [...treeNodes.values()].sort((left, right) => left.pathKey.localeCompare(right.pathKey));
  for (const node of orderedNodes) frozenNodes.set(node.pathKey, freezeDigitalTreeNode(node));
  const rootPathKey = serializeDigitalPath([taxonomy.root_id]);
  const tree = Object.freeze({
    taxonomyVersion: taxonomy.version,
    rootPath: Object.freeze([taxonomy.root_id]),
    rootPathKey,
    nodesByPath: frozenNodes,
    recordsById,
    identityIds: frozenNodes.get(rootPathKey)?.identityIds ?? Object.freeze([]),
    diagnostics: Object.freeze(diagnostics),
  });
  if (!treesByTaxonomy) {
    treesByTaxonomy = new WeakMap();
    digitalTreeCache.set(sourceRecords, treesByTaxonomy);
  }
  if (!treesByLocale) {
    treesByLocale = new Map();
    treesByTaxonomy.set(taxonomy, treesByLocale);
  }
  treesByLocale.set(localeKey, tree);
  return tree;
}

export function visibleDigitalNodes(tree, currentPath = DIGITAL_ROOT_PATH, { includeEmpty = false, identityLimit = Infinity } = {}) {
  const rootPathKey = tree?.rootPathKey ?? serializeDigitalPath(DIGITAL_ROOT_PATH);
  const normalized = normalizeDigitalPath(currentPath);
  const requested = normalized.valid ? normalized.pathKey : rootPathKey;
  const current = tree?.nodesByPath?.get(requested) ?? tree?.nodesByPath?.get(rootPathKey) ?? null;
  if (!current) return Object.freeze({ current: null, parent: null, breadcrumb: Object.freeze([]), children: Object.freeze([]) });
  const breadcrumb = current.path
    .map((_, index) => tree.nodesByPath.get(serializeDigitalPath(current.path.slice(0, index + 1))))
    .filter(Boolean);
  let children = current.children.filter((child) => includeEmpty || child.identityCount > 0 || child.type === 'identity');
  if (
    children.length
    && children.every((child) => child.type === 'identity')
    && Number.isFinite(identityLimit)
    && identityLimit >= 0
  ) {
    children = children.slice(0, identityLimit);
  }
  return Object.freeze({
    current,
    parent: current.parentPathKey ? tree.nodesByPath.get(current.parentPathKey) ?? null : null,
    breadcrumb: Object.freeze(breadcrumb),
    children: Object.freeze(children),
  });
}

export function digitalPathLabel(path, { taxonomy = DIGITAL_TAXONOMY, includeRoot = false, locale = FALLBACK_LOCALE } = {}) {
  const normalized = normalizeDigitalPath(path, { taxonomy });
  const nodes = digitalNodeMap(taxonomy);
  const labels = normalized.path
    .map((nodeId) => nodes.get(nodeId))
    .filter((node) => node && (includeRoot || node.id !== taxonomy.root_id))
    .map((node) => digitalNodeLabel(node, locale));
  return labels.join(' › ');
}

export function recordDigitalPathLabel(record, { taxonomy = DIGITAL_TAXONOMY, locale = FALLBACK_LOCALE } = {}) {
  const derived = deriveDigitalProjectPath(record, { taxonomy });
  if (!derived) return '';
  return digitalPathLabel(derived.path, { taxonomy, locale });
}


export function binaryName(value) {
  return [...new TextEncoder().encode(String(value ?? ''))]
    .map((byte) => byte.toString(2).padStart(8, '0'))
    .join(' ');
}

export function ribbonRepeatCount(recordCount, minimumSegments = 12) {
  const count = Number.isInteger(recordCount) && recordCount > 0 ? recordCount : 1;
  const minimum = Number.isInteger(minimumSegments) && minimumSegments > 0 ? minimumSegments : 12;
  return clamp(Math.ceil(minimum / count), 2, 6);
}

export const RING_ORBIT_MIN_DURATION_S = 72;
export const RING_ORBIT_MAX_DURATION_S = 180;
export const SPHERE_RING_IDENTITY_PREVIEW_LIMIT = 6;
export const SPHERE_RING_LABEL_MAX_CHARS = 18;
export const SPHERE_RING_BUNDLE_CHILD_LIMIT = 4;
const SPHERE_RING_BUNDLE_SCALE_STEP = 0.018;
const SPHERE_RING_BUNDLE_VISIBLE_CHILD_COUNTS = Object.freeze({ micro: 1, compact: 2, names: 4, close: 2 });

function normalizedSphereRingBundleChildCount(totalChildren) {
  const count = Number.isInteger(totalChildren) && totalChildren > 0 ? totalChildren : 0;
  return clamp(count, 0, SPHERE_RING_BUNDLE_CHILD_LIMIT);
}

export function sphereRingBundleScaleOffsets(totalChildren) {
  const count = normalizedSphereRingBundleChildCount(totalChildren);
  return Object.freeze(Array.from({ length: count }, (_, index) => rounded(-(index + 1) * SPHERE_RING_BUNDLE_SCALE_STEP, 3)));
}

export function sphereRingBundleVisibleChildCount(totalChildren, detailLevel = 'names') {
  const count = normalizedSphereRingBundleChildCount(totalChildren);
  const requested = SPHERE_RING_BUNDLE_VISIBLE_CHILD_COUNTS[detailLevel] ?? SPHERE_RING_BUNDLE_VISIBLE_CHILD_COUNTS.names;
  return clamp(requested, 0, count);
}

export function sphereRingBundleProjection(view, { nodeLimit = 8, childLimit = SPHERE_RING_BUNDLE_CHILD_LIMIT } = {}) {
  const current = view?.current ?? null;
  if (!current) return Object.freeze([]);
  const directBundles = [...(view?.children ?? [])]
    .filter((child) => child?.type !== 'identity' && child?.identityCount > 0)
    .sort((left, right) => left.order - right.order || left.id.localeCompare(right.id));
  const visibleNodeLimit = Number.isInteger(nodeLimit) && nodeLimit > 0 ? nodeLimit : 8;
  const visibleChildLimit = clamp(
    Number.isInteger(childLimit) ? childLimit : SPHERE_RING_BUNDLE_CHILD_LIMIT,
    0,
    SPHERE_RING_BUNDLE_CHILD_LIMIT,
  );
  const rootOverview = current.id === DIGITAL_ROOT_ID && current.path?.length === DIGITAL_ROOT_PATH.length;
  const visibleNodes = rootOverview ? directBundles.slice(0, visibleNodeLimit) : [current];
  const subordinateBundles = Object.freeze(rootOverview ? [] : directBundles);
  return Object.freeze(visibleNodes.map((node) => Object.freeze({
    node,
    children: Object.freeze(subordinateBundles.slice(0, visibleChildLimit)),
    allChildren: subordinateBundles,
    totalChildCount: subordinateBundles.length,
  })));
}

const normalizedSphereRingTitle = (record) => String(record?.title ?? record?.id ?? '').trim().replace(/\s+/gu, ' ');
function createSphereRingGraphemeSegmenter() {
  if (typeof Intl === 'undefined' || typeof Intl.Segmenter !== 'function') return null;
  try {
    return new Intl.Segmenter('und', { granularity: 'grapheme' });
  } catch {
    return null;
  }
}

const sphereRingGraphemeSegmenter = createSphereRingGraphemeSegmenter();

function sphereRingLabelSegments(value) {
  const text = String(value ?? '');
  if (!sphereRingGraphemeSegmenter) return Array.from(text);
  return [...sphereRingGraphemeSegmenter.segment(text)].map(({ segment }) => segment);
}

export function sphereRingLabelLength(value) {
  return sphereRingLabelSegments(value).length;
}

function boundedSphereRingLabel(value, maximumCharacters, suffix = '') {
  const characters = sphereRingLabelSegments(value);
  const suffixCharacters = sphereRingLabelSegments(suffix);
  const available = maximumCharacters - suffixCharacters.length;
  if (available < 1) throw new RangeError('sphere ring label suffix exceeds the label budget');
  if (characters.length <= available) return `${characters.join('')}${suffix}`;
  const visibleCharacters = Math.max(1, available - 1);
  return `${characters.slice(0, visibleCharacters).join('')}…${suffix}`;
}

export function sphereRingLabelAssignments(records, maximumCharacters = SPHERE_RING_LABEL_MAX_CHARS) {
  if (!Number.isInteger(maximumCharacters) || maximumCharacters < 4) throw new RangeError('sphere ring label budget must be an integer of at least four characters');
  const entries = (Array.isArray(records) ? records : []).map((record) => ({
    id: String(record?.id ?? ''),
    fullText: normalizedSphereRingTitle(record),
  }));
  const assignmentKey = ({ id, fullText }) => id || `title:${fullText}`;
  const uniqueEntries = new Map();
  for (const entry of entries) {
    const key = assignmentKey(entry);
    if (!uniqueEntries.has(key)) uniqueEntries.set(key, entry);
  }
  const orderedEntries = [...uniqueEntries.entries()].sort(([, left], [, right]) => {
    if (left.fullText < right.fullText) return -1;
    if (left.fullText > right.fullText) return 1;
    if (left.id < right.id) return -1;
    if (left.id > right.id) return 1;
    return 0;
  });
  const visibleByKey = new Map();
  const usedVisibleTexts = new Set();
  for (const [key, { fullText }] of orderedEntries) {
    let visibleText = boundedSphereRingLabel(fullText, maximumCharacters);
    let suffixIndex = 1;
    while (usedVisibleTexts.has(visibleText)) {
      visibleText = boundedSphereRingLabel(fullText, maximumCharacters, `·${suffixIndex}`);
      suffixIndex += 1;
    }
    visibleByKey.set(key, visibleText);
    usedVisibleTexts.add(visibleText);
  }
  return entries.map((entry) => Object.freeze({
    id: entry.id,
    fullText: entry.fullText,
    visibleText: visibleByKey.get(assignmentKey(entry)) ?? boundedSphereRingLabel(entry.fullText, maximumCharacters),
  }));
}
const RING_ORBIT_SATURATION_COUNT = 48;
const SPHERE_VIEWBOX_SIZE = 640;
const SPHERE_RING_SCREEN_FONT_TARGETS = Object.freeze({ micro: 13.5, compact: 14.5, names: 15.5, close: 16 });
const SPHERE_RING_PRIMARY_COUNTS = Object.freeze({ micro: 2, compact: 3, names: 5, close: 2 });

export function ringOrbitDuration(entryCount) {
  const count = Number.isInteger(entryCount) && entryCount > 0 ? entryCount : 1;
  const boundedCount = clamp(count, 1, RING_ORBIT_SATURATION_COUNT);
  const scale = boundedCount === 1 ? 0 : Math.log(boundedCount) / Math.log(RING_ORBIT_SATURATION_COUNT);
  const seconds = RING_ORBIT_MIN_DURATION_S + (RING_ORBIT_MAX_DURATION_S - RING_ORBIT_MIN_DURATION_S) * scale;
  return rounded(clamp(seconds, RING_ORBIT_MIN_DURATION_S, RING_ORBIT_MAX_DURATION_S), 2);
}

export function ringOrbitDirection(ringIndex) {
  const index = Number.isInteger(ringIndex) && ringIndex >= 0 ? ringIndex : 0;
  return index % 2 === 0 ? 1 : -1;
}

export function ringOrbitStartAngle(ringIndex) {
  const index = Number.isInteger(ringIndex) && ringIndex >= 0 ? ringIndex : 0;
  return (index * 61) % 360;
}
export function binaryFragment(identifier, length = 12) {
  let hash = 2166136261;
  for (const character of String(identifier)) {
    hash ^= character.codePointAt(0);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  let bits = hash.toString(2).padStart(32, '0');
  while (bits.length < length) bits += bits;
  return bits.slice(0, length);
}


export function quantizeSpherePixel(value) {
  return rounded(finite(value, 0), 2);
}

export function sampledDiagnosticPublicationDue(sampleCount, interval) {
  if (!Number.isInteger(sampleCount) || sampleCount < 1) return false;
  if (!Number.isInteger(interval) || interval < 1) return false;
  return sampleCount === 1 || sampleCount % interval === 0;
}

export function sphereDetailLevel({ diameter, sideView = false } = {}) {
  if (sideView) return 'close';
  const size = Math.max(0, finite(diameter, 0));
  if (size < 360) return 'micro';
  if (size < 620) return 'compact';
  return 'names';
}

export function sphereRingFontSize({ diameter, detailLevel = 'names' } = {}) {
  const sphereDiameter = Math.max(1, finite(diameter, 1));
  const targetCssPixels = SPHERE_RING_SCREEN_FONT_TARGETS[detailLevel] ?? SPHERE_RING_SCREEN_FONT_TARGETS.names;
  return rounded(clamp((targetCssPixels * SPHERE_VIEWBOX_SIZE) / sphereDiameter, 9.5, 26), 2);
}

export function sphereRingStrokeWidth({ diameter } = {}) {
  const sphereDiameter = Math.max(1, finite(diameter, 1));
  return rounded(clamp((1.65 * SPHERE_VIEWBOX_SIZE) / sphereDiameter, 1.2, 3.2), 2);
}

export function sphereRingPrimaryIndices(totalRings, detailLevel = 'names') {
  const total = Number.isInteger(totalRings) && totalRings > 0 ? totalRings : 0;
  if (total === 0) return Object.freeze([]);
  const requested = SPHERE_RING_PRIMARY_COUNTS[detailLevel] ?? SPHERE_RING_PRIMARY_COUNTS.names;
  const count = clamp(requested, 1, total);
  if (count === total) return Object.freeze(Array.from({ length: total }, (_, index) => index));
  if (count === 1) return Object.freeze([0]);
  const indices = Array.from({ length: count }, (_, index) => Math.round((index * (total - 1)) / (count - 1)));
  return Object.freeze([...new Set(indices)]);
}


export function cameraFromSearch(search = '') {
  const parameters = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  return {
    lng: clamp(finite(parameters.get('lng'), DEFAULT_CAMERA.lng), -180, 180),
    lat: clamp(finite(parameters.get('lat'), DEFAULT_CAMERA.lat), -85, 85),
    zoom: clamp(finite(parameters.get('z'), DEFAULT_CAMERA.zoom), 0, MAX_MAP_ZOOM),
    bearing: clamp(finite(parameters.get('b'), DEFAULT_CAMERA.bearing), -180, 180),
    pitch: clamp(finite(parameters.get('p'), DEFAULT_CAMERA.pitch), 0, 70),
  };
}

export function normalizeQuery(value) {
  return String(value ?? '').trim().replace(/\s+/g, ' ').slice(0, 120);
}

export const COMMONS_TYPE_VALUES = Object.freeze([
  'knowledge',
  'software',
  'culture',
  'food-seeds',
  'water',
  'energy',
  'housing-land',
  'health-care',
  'tools-repair',
  'community-network',
  'other',
]);

export const COMMONS_TYPE_LABELS = Object.freeze({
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


export const COMMONS_TYPE_LABELS_EN = Object.freeze({
  knowledge: 'Knowledge and Data',
  software: 'Software and Infrastructure',
  culture: 'Culture and Media',
  'food-seeds': 'Seeds and Food',
  water: 'Water and Irrigation',
  energy: 'Energy',
  'housing-land': 'Land and Housing',
  'health-care': 'Care and Health',
  'tools-repair': 'Tools, Repair and Making',
  'community-network': 'Community Network',
  other: 'Other',
});

export const COMMONS_TYPE_COLOR_TOKENS = Object.freeze({
  knowledge: '#56B4E9',
  software: '#0072B2',
  culture: '#CC79A7',
  'food-seeds': '#009E73',
  water: '#2EC4B6',
  energy: '#E69F00',
  'housing-land': '#B7A36A',
  'health-care': '#D55E00',
  'tools-repair': '#F0C808',
  'community-network': '#8A7FDB',
  other: '#9CA3AF',
});

export const COMMONS_TYPE_CODES = Object.freeze({
  knowledge: 'WD',
  software: 'SI',
  culture: 'KM',
  'food-seeds': 'SE',
  water: 'WB',
  energy: 'EN',
  'housing-land': 'BW',
  'health-care': 'PG',
  'tools-repair': 'WR',
  'community-network': 'GN',
  other: 'AN',
});

const COMMONS_TYPE_THEME_RULES = Object.freeze([
  Object.freeze({ type: 'health-care', themes: Object.freeze(['health']) }),
  Object.freeze({ type: 'energy', themes: Object.freeze(['energy', 'renewable-energy']) }),
  Object.freeze({ type: 'water', themes: Object.freeze(['water', 'irrigation']) }),
  Object.freeze({ type: 'food-seeds', themes: Object.freeze(['seeds', 'food', 'agriculture']) }),
  Object.freeze({ type: 'housing-land', themes: Object.freeze(['housing', 'community-land', 'shared-space', 'urban-gardening', 'biodiversity']) }),
  Object.freeze({ type: 'tools-repair', themes: Object.freeze(['open-hardware', 'distributed-manufacturing', 'shared-tools', 'tool-sharing', 'repair', 'circular-economy', 'skills']) }),
  Object.freeze({ type: 'community-network', themes: Object.freeze(['communication', 'community-network', 'federation', 'protocol', 'rural-infrastructure', 'digital-equity']) }),
  Object.freeze({ type: 'culture', themes: Object.freeze(['open-media', 'culture', 'archives', 'creative-commons']) }),
  Object.freeze({ type: 'software', themes: Object.freeze(['free-software', 'open-source', 'software-infrastructure', 'platform', 'civic-tech']) }),
  Object.freeze({ type: 'knowledge', themes: Object.freeze(['knowledge', 'open-data', 'open-knowledge', 'documentation', 'research', 'education', 'learning', 'open-educational-resources', 'digital-literacy', 'environmental-education']) }),
  Object.freeze({ type: 'software', themes: Object.freeze(['infrastructure']) }),
]);

export function deriveCommonsType(record) {
  const explicitType = record?.commons_type;
  if (explicitType !== undefined) return COMMONS_TYPE_VALUES.includes(explicitType) ? explicitType : 'other';
  const themes = new Set(Array.isArray(record?.themes) ? record.themes.filter((theme) => typeof theme === 'string') : []);
  const matched = COMMONS_TYPE_THEME_RULES.find((rule) => rule.themes.some((theme) => themes.has(theme)));
  return matched?.type ?? 'other';
}

const COMMONS_TYPE_LABEL_KEYS = Object.freeze({
  knowledge: 'type_knowledge',
  software: 'type_software',
  culture: 'type_culture',
  'food-seeds': 'type_food_seeds',
  water: 'type_water',
  energy: 'type_energy',
  'housing-land': 'type_housing_land',
  'health-care': 'type_health_care',
  'tools-repair': 'type_tools_repair',
  'community-network': 'type_community_network',
  other: 'type_other',
});

export function commonsTypeLabel(recordOrType, locale = FALLBACK_LOCALE) {
  const type = typeof recordOrType === 'string' ? recordOrType : deriveCommonsType(recordOrType);
  const normalizedType = COMMONS_TYPE_VALUES.includes(type) ? type : 'other';
  return localizedValue(
    locale,
    COMMONS_TYPE_LABEL_KEYS[normalizedType],
    COMMONS_TYPE_LABELS[normalizedType] ?? COMMONS_TYPE_LABELS.other,
  );
}


export const SORT_VALUES = Object.freeze(['auto', 'catalogued', 'reviewed', 'title']);

export const INTENT_FILTER_VALUES = Object.freeze({
  commons_type: COMMONS_TYPE_VALUES,
  presence: Object.freeze(['geographic', 'digital']),
  action: Object.freeze(['visit', 'use', 'borrow', 'learn', 'contribute', 'volunteer', 'donate', 'contact', 'replicate']),
  access: Object.freeze(['public', 'membership', 'restricted', 'unknown']),
  freshness: Object.freeze(['current', 'stale', 'unknown']),
  curation: Object.freeze(['listed', 'verified', 'featured', 'stale', 'unknown']),
});

export function normalizePresenceFilterValues(value) {
  const values = Array.isArray(value) ? value : (value ? [value] : []);
  return [...new Set(values.filter((entry) => INTENT_FILTER_VALUES.presence.includes(entry)))];
}

const filterParameter = (parameters, name) => {
  const value = parameters.get(name);
  return INTENT_FILTER_VALUES[name]?.includes(value) ? value : null;
};

const sortParameter = (parameters) => {
  const value = parameters.get('sort');
  return SORT_VALUES.includes(value) ? value : 'auto';
};

const languageFilterParameter = (parameters) => {
  const value = parameters.get('language');
  return value === 'unknown' || /^[a-z]{2,3}(?:-[A-Z]{2})?$/.test(value ?? '') ? value : null;
};

const normalizeUiLocaleChoice = (value) => {
  const normalized = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return ['auto', 'en', 'de'].includes(normalized) ? normalized : null;
};

const uiLocaleChoiceParameter = (parameters) => normalizeUiLocaleChoice(parameters.get('ui_lang'));

const COUNTRY_CODE_PATTERN = /^[A-Za-z0-9_-]{1,16}$/;

const countryFilterParameter = (parameters) => {
  const value = parameters.get('country');
  return typeof value === 'string' && COUNTRY_CODE_PATTERN.test(value) ? value : null;
};

function normalizedPresenceFilters(values) {
  const requested = new Set(Array.isArray(values) ? values : []);
  return INTENT_FILTER_VALUES.presence.filter((value) => requested.has(value));
}

export function stateFromSearch(search = '', knownProjectIds = []) {
  const parameters = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const known = new Set(knownProjectIds);
  const project = parameters.get('project');
  const layer = parameters.get('layer');
  const requestedDigitalPath = parameters.get('digital_path');
  const hasExplicitDigitalPath = parameters.has('digital_path');
  const normalizedDigitalPath = hasExplicitDigitalPath ? normalizeDigitalPath(requestedDigitalPath) : null;
  const validLayer = LAYERS.some((entry) => entry.id === layer) ? layer : null;
  const digitalPath = hasExplicitDigitalPath
    ? normalizedDigitalPath.path
    : (digitalPathFromLegacyLayer(layer) ?? DIGITAL_ROOT_PATH);
  const presence = normalizedPresenceFilters(parameters.getAll('presence'));
  return {
    camera: cameraFromSearch(search),
    project: project && known.has(project) ? project : null,
    layer: hasExplicitDigitalPath ? null : validLayer,
    digitalPath,
    view: parameters.get('view') === 'layers' ? 'layers' : 'globe',
    surface: parameters.get('surface') === 'text' ? 'text' : 'globe',
    query: normalizeQuery(parameters.get('q')),
    sort: sortParameter(parameters),
    commons_type: filterParameter(parameters, 'commons_type'),
    presence: Object.freeze(presence),
    action: filterParameter(parameters, 'action'),
    language: languageFilterParameter(parameters),
    uiLocaleChoice: uiLocaleChoiceParameter(parameters),
    access: filterParameter(parameters, 'access'),
    freshness: filterParameter(parameters, 'freshness'),
    curation: filterParameter(parameters, 'curation'),
    country: countryFilterParameter(parameters),
    nearbyOrigin: null,
    nearbyRadiusMeters: null,
  };
}

const serializedNumber = (value, digits) => rounded(value, digits).toString();

export function searchFromState(state) {
  const parameters = new URLSearchParams();
  const camera = state?.camera ?? DEFAULT_CAMERA;
  parameters.set('lng', serializedNumber(clamp(finite(camera.lng, DEFAULT_CAMERA.lng), -180, 180), 4));
  parameters.set('lat', serializedNumber(clamp(finite(camera.lat, DEFAULT_CAMERA.lat), -85, 85), 4));
  parameters.set('z', serializedNumber(clamp(finite(camera.zoom, DEFAULT_CAMERA.zoom), 0, MAX_MAP_ZOOM), 2));
  if (Math.abs(finite(camera.bearing, 0)) >= 0.05) parameters.set('b', serializedNumber(clamp(finite(camera.bearing, 0), -180, 180), 1));
  if (Math.abs(finite(camera.pitch, 0)) >= 0.05) parameters.set('p', serializedNumber(clamp(finite(camera.pitch, 0), 0, 70), 1));
  if (state?.view === 'layers') parameters.set('view', 'layers');
  if (state?.surface === 'text') parameters.set('surface', 'text');
  const legacyLayer = LAYERS.some(({ id }) => id === state?.layer) ? state.layer : null;
  if (legacyLayer) {
    parameters.set('layer', legacyLayer);
  } else {
    const normalizedDigitalPath = normalizeDigitalPath(state?.digitalPath ?? DIGITAL_ROOT_PATH);
    if (normalizedDigitalPath.valid && normalizedDigitalPath.path.length > 1) parameters.set('digital_path', normalizedDigitalPath.pathKey);
  }
  if (state?.project) parameters.set('project', state.project);
  const query = normalizeQuery(state?.query);
  if (query) parameters.set('q', query);
  if (SORT_VALUES.includes(state?.sort) && state.sort !== 'auto') parameters.set('sort', state.sort);
  for (const name of ['commons_type', 'action', 'access', 'freshness', 'curation']) {
    const value = state?.[name];
    if (INTENT_FILTER_VALUES[name].includes(value)) parameters.set(name, value);
  }
  if (typeof state?.country === 'string' && COUNTRY_CODE_PATTERN.test(state.country)) {
    parameters.set('country', state.country);
  }
  for (const presence of normalizedPresenceFilters(state?.presence)) {
    parameters.append('presence', presence);
  }
  const language = state?.language;
  if (language === 'unknown' || /^[a-z]{2,3}(?:-[A-Z]{2})?$/.test(language ?? '')) {
    parameters.set('language', language);
  }
  const uiLocaleChoice = normalizeUiLocaleChoice(state?.uiLocaleChoice);
  if (uiLocaleChoice) {
    parameters.set('ui_lang', uiLocaleChoice);
  }
  return '?' + parameters.toString();
}

export const INTENT_SEARCH_RESULT_LIMIT = 50;
export const INTENT_SEARCH_CACHE_LIMIT = 128;

const ACTION_INTENT_TERMS = Object.freeze({
  use: Object.freeze(['nutzen', 'verwenden', 'ausprobieren', 'use', 'using', 'try']),
  learn: Object.freeze(['lernen', 'wissen', 'bildung', 'informieren', 'learn', 'knowledge', 'education']),
  contribute: Object.freeze(['mitmachen', 'beitragen', 'beteiligen', 'contribute', 'participate', 'join']),
  volunteer: Object.freeze(['ehrenamt', 'ehrenamtlich', 'helfen', 'volunteer', 'help']),
  donate: Object.freeze(['spenden', 'unterstützen', 'donate', 'support']),
  visit: Object.freeze(['besuchen', 'vor ort', 'visit', 'on site']),
  contact: Object.freeze(['kontakt', 'kontaktieren', 'contact']),
  replicate: Object.freeze(['nachmachen', 'übertragen', 'gründen', 'replicate', 'start one']),
  borrow: Object.freeze(['ausleihen', 'leihen', 'borrow', 'lend']),
});

const THEME_INTENT_TERMS = Object.freeze({
  knowledge: Object.freeze(['wissen', 'knowledge']),
  'open-data': Object.freeze(['offene daten', 'freie daten', 'open data']),
  research: Object.freeze(['forschung', 'research']),
  documentation: Object.freeze(['dokumentation', 'documentation']),
  'free-software': Object.freeze(['freie software', 'free software']),
  'open-source': Object.freeze(['open source', 'quelloffen']),
  infrastructure: Object.freeze(['infrastruktur', 'infrastructure']),
  platform: Object.freeze(['plattform', 'platform']),
  'open-media': Object.freeze(['offene medien', 'freie medien']),
  culture: Object.freeze(['kultur', 'culture']),
  archives: Object.freeze(['archive', 'archiv']),
  'creative-commons': Object.freeze(['creative commons', 'freie inhalte']),
  education: Object.freeze(['bildung', 'education']),
  'open-educational-resources': Object.freeze(['freie bildungsmaterialien', 'offene lernmaterialien']),
  learning: Object.freeze(['lernen', 'learning']),
  communication: Object.freeze(['kommunikation', 'communication']),
  'community-network': Object.freeze(['gemeinschaftsnetz', 'community netz']),
  federation: Object.freeze(['föderation', 'föderiert']),
  protocol: Object.freeze(['protokoll']),
  housing: Object.freeze(['wohnen', 'wohnraum', 'housing']),
  'community-land': Object.freeze(['gemeinschaftsland', 'gemeinschaftlicher boden']),
  'shared-space': Object.freeze(['gemeinschaftsraum', 'gemeinsamer raum']),
  agriculture: Object.freeze(['landwirtschaft', 'agriculture']),
  seeds: Object.freeze(['saatgut', 'seeds']),
  food: Object.freeze(['ernährung', 'lebensmittel', 'food']),
  water: Object.freeze(['wasser', 'water']),
  irrigation: Object.freeze(['bewässerung', 'irrigation']),
  energy: Object.freeze(['energie', 'energy']),
  'renewable-energy': Object.freeze(['erneuerbare energie']),
  health: Object.freeze(['gesundheit', 'health']),
  'open-knowledge': Object.freeze(['offenes wissen']),
  'software-infrastructure': Object.freeze(['software infrastruktur']),
  'open-hardware': Object.freeze(['offene hardware']),
  'distributed-manufacturing': Object.freeze(['verteilte produktion']),
  'commons-governance': Object.freeze(['commons governance', 'selbstverwaltung']),
  'cooperative-economy': Object.freeze(['kooperative ökonomie', 'genossenschaftlich']),
  'community-ownership': Object.freeze(['gemeinschaftseigentum']),
  cooperative: Object.freeze(['genossenschaft']),
  'civic-tech': Object.freeze(['civic tech', 'digitale selbstorganisation']),
  network: Object.freeze(['netzwerk', 'network']),
  'rural-infrastructure': Object.freeze(['ländliche infrastruktur']),
  'digital-equity': Object.freeze(['digitaler zugang']),
  'digital-literacy': Object.freeze(['digitale bildung']),
});

const PRESENCE_INTENT_TERMS = Object.freeze({
  digital: Object.freeze(['digital', 'online']),
  geographic: Object.freeze(['geografisch', 'räumlich', 'geographic', 'spatial']),
});
const COMBINED_PRESENCE_INTENT_TERMS = Object.freeze(['beides', 'both']);

// Role-specific vocabulary is not a synonym for generic digital or
// geographic presence. A distributed network may depend strongly on place.
const INDEPENDENT_DIGITAL_INTENT_TERMS = Object.freeze([
  'ortsunabhängig', 'location independent', 'ortsunabhängiges digitales Commons',
  'location-independent digital commons',
]);
const PRACTICE_SITE_INTENT_TERMS = Object.freeze(['vor ort', 'on site', 'Praxisort', 'practice site', 'lokal', 'local']);
const PRACTICE_AND_DIGITAL_INTENT_TERMS = Object.freeze(['vor ort und digital', 'on site and digital']);

function hasPracticeSite(record) {
  return publicGeographicLocations(record).some(isPracticeSiteAnchor);
}

function hasLocationIndependentDigitalRole(record) {
  return hasDigitalPresence(record) && record?.presence?.digital?.spatial_role === 'location_independent_digital';
}

// A pure explicit presence query has the same meaning regardless of aliases,
// token availability and ranking. Ordinary descriptive queries remain free text.
function recordMatchesExplicitPresenceIntent(record, normalizedQuery) {
  if (['ortsunabhangig', 'location independent', 'ortsunabhangiges digitales commons', 'location independent digital commons'].includes(normalizedQuery)) {
    return hasLocationIndependentDigitalRole(record);
  }
  if (['vor ort', 'on site', 'praxisort', 'practice site'].includes(normalizedQuery)) return hasPracticeSite(record);
  if (['vor ort und digital', 'on site and digital'].includes(normalizedQuery)) {
    return hasPracticeSite(record) && hasDigitalPresence(record);
  }
  return true;
}

const FIELD_WEIGHTS = Object.freeze({
  title: 120,
  location: 100,
  action: 85,
  presence: 70,
  commonsType: 68,
  theme: 65,
  digital: 55,
  summary: 45,
  link: 35,
});

export function normalizeSearchText(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .normalize('NFKD')
    .replace(/\p{M}+/gu, '')
    .replace(/&/g, ' und ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

export function searchTokens(value) {
  const normalized = normalizeSearchText(value);
  return normalized ? normalized.split(' ') : [];
}

function validPosition(value) {
  return Array.isArray(value)
    && value.length === 2
    && value.every((number) => Number.isFinite(number))
    && value[0] >= -180 && value[0] <= 180
    && value[1] >= -90 && value[1] <= 90;
}

function validLinearRing(value) {
  return Array.isArray(value)
    && value.length >= 4
    && value.every(validPosition)
    && value[0][0] === value.at(-1)[0]
    && value[0][1] === value.at(-1)[1];
}

function validGeometryCoordinates(type, coordinates) {
  if (type === 'Point') return validPosition(coordinates);
  if (type === 'Polygon') return Array.isArray(coordinates) && coordinates.length > 0 && coordinates.every(validLinearRing);
  if (type === 'MultiPolygon') {
    return Array.isArray(coordinates)
      && coordinates.length > 0
      && coordinates.every((polygon) => Array.isArray(polygon) && polygon.length > 0 && polygon.every(validLinearRing));
  }
  return false;
}

function geometryCoordinatePairs(type, coordinates) {
  if (!validGeometryCoordinates(type, coordinates)) return [];
  if (type === 'Point') return [coordinates];
  if (type === 'Polygon') return coordinates.flat();
  return coordinates.flat(2);
}

function longitudeInsideNavigationBounds(longitude, west, east) {
  return west <= east
    ? longitude >= west && longitude <= east
    : longitude >= west || longitude <= east;
}

function validPublicExtentBbox(geometry) {
  if (geometry?.type !== 'Polygon' && geometry?.type !== 'MultiPolygon') return false;
  const bbox = geometry?.bbox;
  if (!Array.isArray(bbox) || bbox.length !== 4 || !bbox.every(Number.isFinite)) return false;
  const [west, south, east, north] = bbox;
  if (west < -180 || west > 180 || east < -180 || east > 180) return false;
  if (south < -90 || south > 90 || north < -90 || north > 90) return false;
  if (west === east || south > north) return false;
  const positions = geometryCoordinatePairs(geometry.type, geometry.coordinates);
  return positions.length > 0 && positions.every(([longitude, latitude]) => (
    longitudeInsideNavigationBounds(longitude, west, east) && latitude >= south && latitude <= north
  ));
}

export function publicGeographicRepresentationKind(location) {
  if (!location || typeof location !== 'object' || location.mode === 'hidden') return null;
  const type = location?.geometry?.type;
  const coordinates = location?.geometry?.coordinates;
  if (!validGeometryCoordinates(type, coordinates)) return null;
  if (location.mode === 'approximate') {
    return type === 'Point' && Number.isFinite(location.uncertainty_meters_min) && location.uncertainty_meters_min > 0
      ? (location.geometry_status === 'orientation_only' ? 'reference_anchor' : 'approximate_anchor')
      : null;
  }
  if (location.mode !== 'exact') return null;
  if (type === 'Point') return location.geometry_status === 'orientation_only' ? 'reference_anchor' : 'exact_anchor';
  if (type === 'Polygon' || type === 'MultiPolygon') return 'public_extent';
  return null;
}

// Catalog record facts are immutable for one runtime boot; cache validation by record identity.
const publicGeographicLocationsCache = new WeakMap();

export function publicGeographicLocations(record) {
  if (!record || typeof record !== 'object') return [];
  const cached = publicGeographicLocationsCache.get(record);
  if (cached) return cached;
  const locations = record?.presence?.geographic;
  const publicLocations = Object.freeze(Array.isArray(locations)
    ? locations.filter((location) => publicGeographicRepresentationKind(location) !== null)
    : []);
  publicGeographicLocationsCache.set(record, publicLocations);
  return publicLocations;
}

// Public textual context is not site geometry. Only an explicitly published
// reference may be searched, never withheld or unverified location details.
export function publicSpatialReferenceLocations(record) {
  const locations = record?.presence?.geographic;
  return Array.isArray(locations) ? locations.filter(location =>
    location?.mode === 'hidden' && location.geometry_status === 'reference_only'
      && ['regional_reference', 'bioregional_reference', 'distributed_network'].includes(location.spatial_role)
      && !location.geometry && !location.uncertainty_meters_min) : [];
}

export function hasPublicGeographicContext(record) {
  return publicGeographicLocations(record).length > 0 || publicSpatialReferenceLocations(record).length > 0;
}

function spatialGeometryPolygons(geometry) {
  if (geometry?.type === 'Polygon') return [geometry.coordinates];
  if (geometry?.type === 'MultiPolygon') return Array.isArray(geometry.coordinates) ? geometry.coordinates : [];
  return [];
}

function anyVertexInsideGeometry(polygons, testGeometry) {
  for (const polygon of polygons) {
    for (const ring of Array.isArray(polygon) ? polygon : []) {
      for (const vertex of Array.isArray(ring) ? ring : []) {
        if (countryGeometryContainsPoint(testGeometry, vertex)) return true;
      }
    }
  }
  return false;
}

function segmentsIntersect([ax, ay], [bx, by], [cx, cy], [dx, dy]) {
  const orientation = (px, py, qx, qy, rx, ry) => Math.sign((qx - px) * (ry - py) - (qy - py) * (rx - px));
  const onSegment = (px, py, qx, qy, rx, ry) =>
    Math.min(px, rx) <= qx && qx <= Math.max(px, rx) && Math.min(py, ry) <= qy && qy <= Math.max(py, ry);

  const o1 = orientation(ax, ay, bx, by, cx, cy);
  const o2 = orientation(ax, ay, bx, by, dx, dy);
  const o3 = orientation(cx, cy, dx, dy, ax, ay);
  const o4 = orientation(cx, cy, dx, dy, bx, by);

  if (o1 !== o2 && o3 !== o4) return true;
  if (o1 === 0 && onSegment(ax, ay, cx, cy, bx, by)) return true;
  if (o2 === 0 && onSegment(ax, ay, dx, dy, bx, by)) return true;
  if (o3 === 0 && onSegment(cx, cy, ax, ay, dx, dy)) return true;
  if (o4 === 0 && onSegment(cx, cy, bx, by, dx, dy)) return true;
  return false;
}

function ringEdges(ring) {
  const edges = [];
  if (!Array.isArray(ring)) return edges;
  for (let index = 0; index < ring.length - 1; index += 1) {
    const start = ring[index];
    const end = ring[index + 1];
    if (Array.isArray(start) && Array.isArray(end)) edges.push([start, end]);
  }
  return edges;
}

function polygonEdgesIntersect(polygonsA, polygonsB) {
  const edgesA = polygonsA.flatMap((polygon) => (Array.isArray(polygon) ? polygon : []).flatMap(ringEdges));
  const edgesB = polygonsB.flatMap((polygon) => (Array.isArray(polygon) ? polygon : []).flatMap(ringEdges));
  for (const [a1, a2] of edgesA) {
    for (const [b1, b2] of edgesB) {
      if (segmentsIntersect(a1, a2, b1, b2)) return true;
    }
  }
  return false;
}

export function locationMatchesCountryGeometry(locationGeometry, countryGeometry) {
  if (!locationGeometry || !countryGeometry) return false;
  if (locationGeometry.type === 'Point') {
    return countryGeometryContainsPoint(countryGeometry, locationGeometry.coordinates);
  }
  if (locationGeometry.type === 'Polygon' || locationGeometry.type === 'MultiPolygon') {
    const locationPolygons = spatialGeometryPolygons(locationGeometry);
    const countryPolygons = spatialGeometryPolygons(countryGeometry);
    if (anyVertexInsideGeometry(locationPolygons, countryGeometry)) return true;
    if (anyVertexInsideGeometry(countryPolygons, locationGeometry)) return true;
    if (polygonEdgesIntersect(locationPolygons, countryPolygons)) return true;
    return false;
  }
  return false;
}

export function recordMatchesCountryGeometry(record, countryGeometry) {
  if (!countryGeometry) return false;
  return publicGeographicLocations(record).some((location) => {
    const kind = publicGeographicRepresentationKind(location);
    // A reference point is not an assertion of presence in its country.
    if (kind === 'reference_anchor') return false;
    return locationMatchesCountryGeometry(location.geometry, countryGeometry);
  });
}

export function isPracticeSiteAnchor(location) {
  return location?.spatial_role === 'practice_site'
    && location.geometry_status === 'site_anchor'
    && publicGeographicRepresentationKind(location) !== null;
}

function locationDistanceMeters(location, origin) {
  if (!isPracticeSiteAnchor(location)) return Number.POSITIVE_INFINITY;
  if (location.geometry.type === 'Point') {
    // A minimum precision floor is neither an extent nor a maximum error.
    // Distance to an approximate site is distance to its published anchor.
    return geodesicDistanceMeters(origin, location.geometry.coordinates);
  }
  return countryGeometryDistanceMeters(location.geometry, origin);
}

export function recordMatchesNearby(record, origin, radiusMeters) {
  if (!Array.isArray(origin) || origin.length !== 2 || !origin.every(Number.isFinite)) return false;
  if (!Number.isFinite(radiusMeters) || radiusMeters < 0) return false;
  return publicGeographicLocations(record).some((location) => locationDistanceMeters(location, origin) <= radiusMeters);
}

function vocabularyValues(value, vocabulary) {
  return [value, ...(vocabulary[value] ?? [])];
}

function recordSearchFields(record) {
  const fields = [];
  const append = (field, reason, values) => {
    const clean = values.flat().filter((value) => typeof value === 'string' && value.trim());
    if (clean.length) fields.push({ field, reason, values: clean });
  };
  append('title', 'Name', [record?.title]);
  append('summary', 'Beschreibung', [record?.summary]);
  append('theme', 'Thema', (record?.themes ?? []).flatMap((theme) => vocabularyValues(theme, THEME_INTENT_TERMS)));
  append('commonsType', 'Commons-Art', [commonsTypeLabel(record)]);
  append('action', 'Möglichkeit', (record?.actions ?? []).flatMap((action) => vocabularyValues(action, ACTION_INTENT_TERMS)));

  const geographicLocations = publicGeographicLocations(record);
  const publicReferences = publicSpatialReferenceLocations(record);
  const isGeographic = geographicLocations.length > 0 || publicReferences.length > 0;
  const isDigital = hasDigitalPresence(record);
  const axes = [];
  if (isGeographic) axes.push('geographic');
  if (isDigital) axes.push('digital');
  const presenceTerms = axes.flatMap((axis) => vocabularyValues(axis, PRESENCE_INTENT_TERMS));
  if (isGeographic && isDigital) presenceTerms.push(...COMBINED_PRESENCE_INTENT_TERMS);
  if (hasLocationIndependentDigitalRole(record)) presenceTerms.push(...INDEPENDENT_DIGITAL_INTENT_TERMS);
  if (hasPracticeSite(record)) {
    presenceTerms.push(...PRACTICE_SITE_INTENT_TERMS);
    if (isDigital) presenceTerms.push(...PRACTICE_AND_DIGITAL_INTENT_TERMS);
  }
  append('presence', 'Präsenz', presenceTerms);

  append('location', 'Ort', [...geographicLocations, ...publicReferences].map(({ label }) => label));
  const spatialRoles = [...geographicLocations, ...publicReferences];
  if (!spatialRoles.length && record?.presence?.digital?.spatial_role) spatialRoles.push(record.presence.digital);
  append('presence', 'Präsenz', spatialRoles.flatMap(location => [spatialRoleLabel(location, 'de'), spatialRoleLabel(location, 'en')]));
  append('digital', 'Digitale Präsenz', [record?.presence?.digital?.label, record?.presence?.digital?.reach]);
  append('link', 'Offizieller Link', (record?.links ?? []).map(({ label, type }) => [label, type]));
  return fields;
}

function recordLanguageValues(record) {
  if (Array.isArray(record?.languages)) return record.languages.filter((value) => typeof value === 'string');
  return Array.isArray(record?.languages?.codes) ? record.languages.codes.filter((value) => typeof value === 'string') : [];
}

function recordAccessValue(record) {
  if (typeof record?.access === 'string') return record.access;
  return typeof record?.access?.type === 'string' ? record.access.type : null;
}

function recordFreshness(record, today) {
  if (record?.curation?.state === 'stale') return 'stale';
  const nextReview = record?.curation?.next_review_at;
  const activity = record?.activity?.status;
  if (typeof nextReview !== 'string' || typeof activity !== 'string') return 'unknown';
  if (nextReview < today || !['active', 'seasonal'].includes(activity)) return 'stale';
  return 'current';
}

export function recordMatchesIntentFilters(record, filters = {}, today = new Date().toISOString().slice(0, 10)) {
  if (filters.layer) {
    if (deriveLayer(record) !== filters.layer) return false;
  } else if (filters.digitalPath && !digitalPathContainsRecord(filters.digitalPath, record)) return false;

  if (Array.isArray(filters.presence) && filters.presence.length > 0) {
    const wantsGeographic = filters.presence.includes('geographic');
    const wantsDigital = filters.presence.includes('digital');
    if (wantsGeographic && !hasPublicGeographicContext(record)) return false;
    if (wantsDigital && !hasDigitalPresence(record)) return false;
  }

  if (filters.commons_type && deriveCommonsType(record) !== filters.commons_type) return false;
  if (filters.action && !(record?.actions ?? []).includes(filters.action)) return false;
  if (filters.language) {
    const languages = recordLanguageValues(record);
    if (filters.language === 'unknown' ? languages.length !== 0 : !languages.includes(filters.language)) return false;
  }
  if (filters.access) {
    const access = recordAccessValue(record);
    if (filters.access === 'unknown' ? access !== null : access !== filters.access) return false;
  }
  if (filters.freshness && recordFreshness(record, today) !== filters.freshness) return false;
  if (filters.curation && record?.curation?.state !== filters.curation) return false;
  if (filters.countryGeometry && !recordMatchesCountryGeometry(record, filters.countryGeometry)) return false;
  if (filters.nearbyOrigin && !recordMatchesNearby(record, filters.nearbyOrigin, filters.nearbyRadiusMeters)) return false;
  return true;
}

function lowerBound(values, target) {
  let low = 0;
  let high = values.length;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (values[middle] < target) low = middle + 1;
    else high = middle;
  }
  return low;
}

function freezeSearchResult(result) {
  return Object.freeze({
    ...result,
    reasons: Object.freeze([...result.reasons]),
  });
}

export function prepareIntentSearchIndex(records, { cacheLimit = INTENT_SEARCH_CACHE_LIMIT, searchAliasesById = new Map() } = {}) {
  const sourceRecords = Array.isArray(records) ? records : [];
  const recordsById = new Map(sourceRecords.map((record) => [record.id, record]));
  const postings = new Map();
  const normalizedTitles = new Map();
  const boundedCacheLimit = Math.max(1, Number.isInteger(cacheLimit) ? cacheLimit : INTENT_SEARCH_CACHE_LIMIT);
  const cache = new Map();
  let fullCatalogueScanCount = 0;

  for (const record of sourceRecords) {
    normalizedTitles.set(record.id, normalizeSearchText(record.title));
    const alias = searchAliasesById?.get?.(record.id);
    const searchFields = recordSearchFields(record);
    if (alias) searchFields.push({ field: 'summary', reason: 'translation-alias', values: [alias] });
    for (const { field, reason, values } of searchFields) {
      const weight = FIELD_WEIGHTS[field] ?? 1;
      const uniqueTokens = new Set(values.flatMap(searchTokens));
      for (const token of uniqueTokens) {
        let byProject = postings.get(token);
        if (!byProject) {
          byProject = new Map();
          postings.set(token, byProject);
        }
        const previous = byProject.get(record.id);
        if (!previous || previous.score < weight) byProject.set(record.id, Object.freeze({ score: weight, reason }));
      }
    }
  }

  const sortedTerms = Object.freeze([...postings.keys()].sort());

  const postingsForToken = (token) => {
    const exact = postings.get(token);
    if (exact) return exact;
    if (token.length < 2) return null;
    const combined = new Map();
    for (let index = lowerBound(sortedTerms, token); index < sortedTerms.length; index += 1) {
      const term = sortedTerms[index];
      if (!term.startsWith(token)) break;
      for (const [identifier, match] of postings.get(term)) {
        const previous = combined.get(identifier);
        if (!previous || previous.score < match.score) combined.set(identifier, match);
      }
    }
    return combined.size ? combined : null;
  };

  const search = ({ query = '', filters = {}, limit = INTENT_SEARCH_RESULT_LIMIT, all = false, today = new Date().toISOString().slice(0, 10) } = {}) => {
    const normalizedQuery = normalizeSearchText(query);
    const boundedLimit = all ? Infinity : Math.max(1, Math.min(200, Number.isInteger(limit) ? limit : INTENT_SEARCH_RESULT_LIMIT));
    const cacheKey = JSON.stringify([normalizedQuery, filters, all ? 'all' : boundedLimit, today]);
    if (cache.has(cacheKey)) return cache.get(cacheKey);

    const queryGroups = [];
    for (const token of [...new Set(searchTokens(normalizedQuery))]) {
      const group = postingsForToken(token);
      if (group) queryGroups.push(group);
    }

    let candidates = null;
    if (normalizedQuery && queryGroups.length === 0) candidates = new Map();
    else if (queryGroups.length) {
      candidates = new Map([...queryGroups[0]].map(([identifier, match]) => [identifier, { score: match.score, reasons: new Set([match.reason]) }]));
      for (const group of queryGroups.slice(1)) {
        for (const [identifier, candidate] of candidates) {
          const match = group.get(identifier);
          if (!match) candidates.delete(identifier);
          else {
            candidate.score += match.score;
            candidate.reasons.add(match.reason);
          }
        }
      }
    }

    if (candidates === null) fullCatalogueScanCount += 1;
    const selectedRecords = candidates === null
      ? sourceRecords.map((record) => ({ record, score: 0, reasons: new Set() }))
      : [...candidates].map(([identifier, candidate]) => ({ record: recordsById.get(identifier), ...candidate }));

    const results = selectedRecords
      .filter(({ record }) => record && recordMatchesExplicitPresenceIntent(record, normalizedQuery) && recordMatchesIntentFilters(record, filters, today))
      .map(({ record, score, reasons }) => {
        const title = normalizedTitles.get(record.id) ?? '';
        const phraseBonus = normalizedQuery && title === normalizedQuery ? 300 : (normalizedQuery && title.startsWith(normalizedQuery) ? 160 : 0);
        return freezeSearchResult({ id: record.id, record, score: score + phraseBonus, reasons: [...reasons] });
      })
      .sort((left, right) => right.score - left.score || left.record.title.localeCompare(right.record.title, 'de') || left.id.localeCompare(right.id));

    if (Number.isFinite(boundedLimit)) results.splice(boundedLimit);

    const frozen = Object.freeze(results);
    cache.set(cacheKey, frozen);
    if (cache.size > boundedCacheLimit) cache.delete(cache.keys().next().value);
    return frozen;
  };

  return Object.freeze({
    indexedRecordCount: sourceRecords.length,
    indexedTermCount: postings.size,
    cacheLimit: boundedCacheLimit,
    recordsById,
    search,
    matchingRecords(options = {}) {
      return Object.freeze(search({ ...options, all: options.all !== false }).map(({ record }) => record));
    },
    cacheSize() {
      return cache.size;
    },
    fullCatalogueScanCount() {
      return fullCatalogueScanCount;
    },
  });
}

function compareRecordTitles(left, right, locale = FALLBACK_LOCALE) {
  return String(left?.title ?? '').localeCompare(String(right?.title ?? ''), normalizedLocale(locale), { sensitivity: 'base' })
    || String(left?.id ?? '').localeCompare(String(right?.id ?? ''));
}

function descendingRecordDate(left, right, field) {
  const leftDate = String(left?.curation?.[field] ?? '');
  const rightDate = String(right?.curation?.[field] ?? '');
  return rightDate.localeCompare(leftDate);
}

function nearestRecordDistance(record, origin) {
  let nearest = Number.POSITIVE_INFINITY;
  for (const location of publicGeographicLocations(record)) {
    nearest = Math.min(nearest, locationDistanceMeters(location, origin));
  }
  return nearest;
}

export function sortRecords(records, state = {}) {
  const source = Array.isArray(records) ? records : [];
  const requested = SORT_VALUES.includes(state.sort) ? state.sort : 'auto';
  const hasQuery = Boolean(normalizeSearchText(normalizeQuery(state.query)));
  const nearbyOrigin = Array.isArray(state.nearbyOrigin) && state.nearbyOrigin.length === 2 && state.nearbyOrigin.every(Number.isFinite)
    ? state.nearbyOrigin
    : null;
  const effective = requested === 'auto'
    ? (hasQuery ? 'relevance' : (nearbyOrigin ? 'distance' : 'source'))
    : requested;
  if (effective === 'relevance' || effective === 'source') return source;
  const locale = state.locale ?? FALLBACK_LOCALE;
  return [...source].sort((left, right) => {
    if (effective === 'distance') {
      const leftDistance = nearestRecordDistance(left, nearbyOrigin);
      const rightDistance = nearestRecordDistance(right, nearbyOrigin);
      if (leftDistance < rightDistance) return -1;
      if (leftDistance > rightDistance) return 1;
    }
    if (effective === 'catalogued' || effective === 'distance') {
      const dateOrder = descendingRecordDate(left, right, 'catalogued_at');
      if (dateOrder) return dateOrder;
    }
    if (effective === 'reviewed') {
      const dateOrder = descendingRecordDate(left, right, 'reviewed_at');
      if (dateOrder) return dateOrder;
    }
    return compareRecordTitles(left, right, locale);
  });
}

export function filterRecords(records, state = {}) {
  if (state.searchIndex?.matchingRecords) {
    const matching = state.searchIndex.matchingRecords({
      query: state.query,
      filters: {
        layer: state.layer ?? null,
        digitalPath: state.digitalPath ?? null,
        commons_type: state.commons_type ?? null,
        presence: state.presence ?? null,
        action: state.action ?? null,
        language: state.language ?? null,
        access: state.access ?? null,
        freshness: state.freshness ?? null,
        curation: state.curation ?? null,
        countryGeometry: state.countryGeometry ?? null,
        nearbyOrigin: state.nearbyOrigin ?? null,
        nearbyRadiusMeters: state.nearbyRadiusMeters ?? null,
      },
      all: true,
      today: state.today,
    });
    return matching;
  }
  const query = normalizeSearchText(normalizeQuery(state.query));
  const matching = (Array.isArray(records) ? records : []).filter((record) => {
    if (!recordMatchesExplicitPresenceIntent(record, query) || !recordMatchesIntentFilters(record, state, state.today)) return false;
    if (!query) return true;
    return recordSearchFields(record).some(({ values }) => normalizeSearchText(values.join(' ')).includes(query));
  });
  return matching;
}

export function spatialRoleLabel(location, locale = FALLBACK_LOCALE) {
  const labels = {
    practice_site: ['Praxisort', 'Practice site'],
    organization_site: ['Organisationsort', 'Organization site'],
    regional_reference: ['Regionaler Bezug', 'Regional context'],
    bioregional_reference: ['Bioregionaler Bezug', 'Bioregional context'],
    distributed_network: ['Verteiltes Netzwerk', 'Distributed network'],
    location_independent_digital: ['Ortsunabhängiges digitales Commons', 'Location-independent digital commons'],
  };
  const role = location?.spatial_role;
  if (!labels[role]) return null;
  const language = normalizedLocale(locale) === 'de' ? 0 : 1;
  if (location.geometry_status === 'orientation_only' && ['practice_site', 'organization_site'].includes(role)) {
    return localizedValue(locale, 'spatial_' + role + '_reference', language === 0 ? (role === 'practice_site' ? 'Praxisbezug (Orientierung)' : 'Organisationsbezug (Orientierung)') : (role === 'practice_site' ? 'Practice context (orientation)' : 'Organization context (orientation)'));
  }
  return localizedValue(locale, 'spatial_' + role, labels[role][language]);
}

export function recordSpatialRoleSummary(record, locale = FALLBACK_LOCALE) {
  const locations = Array.isArray(record?.presence?.geographic) ? record.presence.geographic : [];
  const labels = locations.map(location => {
    const role = spatialRoleLabel(location, locale);
    if (!role) return null;
    const status = {
      reference_only: 'Bezug ohne öffentliche Geometrie',
      withheld: 'Standortangaben nicht veröffentlicht',
      unverified_geometry: 'Keine verifizierte Geometrie',
    }[location.geometry_status];
    return status ? role + ' · ' + localizedValue(locale, 'spatial_' + location.geometry_status, status) : role;
  }).filter(Boolean);
  if (!locations.length) {
    const digital = spatialRoleLabel(record?.presence?.digital, locale);
    if (digital) labels.push(digital);
  }
  return [...new Set(labels)].join(' · ');
}

export function recordPresentationLabel(record, locale = FALLBACK_LOCALE) {
  const isGeo = publicGeographicLocations(record).length > 0;
  const isDigital = hasDigitalPresence(record);
  const pathLabel = recordDigitalPathLabel(record, { locale });
  const digitalPresenceLabel = localizedValue(locale, 'presence_digital', 'Digital');
  const digitalLabel = `${digitalPresenceLabel}${pathLabel ? ` · ${pathLabel}` : ''}`;

  const roles = recordSpatialRoleSummary(record, locale);
  if (roles) return isDigital ? `${roles} · ${digitalLabel}` : roles;
  if (isGeo && isDigital) return `${localizedValue(locale, 'presence_geographic', 'Vor Ort')} · ${digitalLabel}`;
  if (isGeo) return localizedValue(locale, 'presence_geographic', 'Vor Ort');
  if (isDigital) return digitalLabel;
  return 'Commons';
}



function cloneCoordinates(value) {
  return Array.isArray(value) ? value.map(cloneCoordinates) : value;
}

const EARTH_RADIUS_METERS = 6371008.8;
export const PUBLIC_MAP_COLLECTION_CACHE_LIMIT = 64;
const EMPTY_CATALOG_RECORDS = Object.freeze([]);
const catalogProjectionCache = new WeakMap();

function freezeCatalogSnapshot(value) {
  if (!value || typeof value !== 'object') return value;
  const pending = [value];
  const seen = new WeakSet();
  while (pending.length > 0) {
    const current = pending.pop();
    if (!current || typeof current !== 'object' || seen.has(current)) continue;
    seen.add(current);
    for (const child of Object.values(current)) {
      if (child && typeof child === 'object') pending.push(child);
    }
    Object.freeze(current);
  }
  return value;
}

export function geodesicDistanceMeters(origin, destination) {
  if (!Array.isArray(origin) || origin.length !== 2 || !origin.every(Number.isFinite)) return Number.NaN;
  if (!Array.isArray(destination) || destination.length !== 2 || !destination.every(Number.isFinite)) return Number.NaN;
  const radians = Math.PI / 180;
  const originLatitude = origin[1] * radians;
  const destinationLatitude = destination[1] * radians;
  const latitudeDelta = (destination[1] - origin[1]) * radians;
  const longitudeDelta = (destination[0] - origin[0]) * radians;
  const haversine = Math.sin(latitudeDelta / 2) ** 2
    + Math.cos(originLatitude) * Math.cos(destinationLatitude) * Math.sin(longitudeDelta / 2) ** 2;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.sqrt(clamp(haversine, 0, 1)));
}

function publicGeometry(location) {
  const geometry = {
    type: location.geometry.type,
    coordinates: cloneCoordinates(location.geometry.coordinates),
  };
  if (validPublicExtentBbox(location.geometry)) geometry.bbox = [...location.geometry.bbox];
  return geometry;
}

function publicMapFeature(record, location) {
  const representationKind = publicGeographicRepresentationKind(location);
  if (!representationKind || representationKind === 'reference_anchor') return null;
  const commonsType = deriveCommonsType(record);
  return Object.freeze({
    type: 'Feature',
    id: record.id + ':' + location.id,
    geometry: freezeCatalogSnapshot(publicGeometry(location)),
    properties: Object.freeze({
      project_id: record.id,
      location_id: location.id,
      title: record.title ?? record.id,
      location_label: location.label ?? record.title ?? record.id,
      location_mode: location.mode,
      representation_kind: representationKind,
      spatial_role: location.spatial_role ?? 'unclassified',
      commons_type: commonsType,
      commons_type_label: commonsTypeLabel(commonsType),
      commons_type_code: COMMONS_TYPE_CODES[commonsType],
      uncertainty_meters_min: location.mode === 'approximate' ? finite(location.uncertainty_meters_min, 0) : 0,
    }),
  });
}

export const GEOGRAPHIC_IMPRESSION_LEVELS = Object.freeze([
  Object.freeze({ id: 'planet', gridDegrees: 30, offsetRatio: 0.09 }),
  Object.freeze({ id: 'macroregion', gridDegrees: 10, offsetRatio: 0.09 }),
  Object.freeze({ id: 'region', gridDegrees: 4, offsetRatio: 0.08 }),
]);
export const APPROXIMATE_AGGREGATE_K = 5;
export const APPROXIMATE_BUCKET_DIAMETER_FACTOR = 2;

function coordinatePair(value) {
  if (!Array.isArray(value) || value.length < 2) return null;
  const longitude = Number(value[0]);
  const latitude = Number(value[1]);
  if (!Number.isFinite(longitude) || !Number.isFinite(latitude)) return null;
  if (longitude < -180 || longitude > 180 || latitude < -90 || latitude > 90) return null;
  return [longitude, latitude];
}

function pointOnSegment(point, start, end, epsilon = 1e-10) {
  const cross = (point[1] - start[1]) * (end[0] - start[0])
    - (point[0] - start[0]) * (end[1] - start[1]);
  if (Math.abs(cross) > epsilon) return false;
  const squaredLength = (end[0] - start[0]) ** 2 + (end[1] - start[1]) ** 2;
  if (squaredLength <= epsilon ** 2) {
    return Math.hypot(point[0] - start[0], point[1] - start[1]) <= epsilon;
  }
  const dot = (point[0] - start[0]) * (end[0] - start[0])
    + (point[1] - start[1]) * (end[1] - start[1]);
  if (dot < -epsilon) return false;
  return dot <= squaredLength + epsilon;
}

function pointInRing(point, ring) {
  if (!validPosition(point) || !validLinearRing(ring)) return false;
  let inside = false;
  for (let currentIndex = 1; currentIndex < ring.length; currentIndex += 1) {
    const current = ring[currentIndex];
    const previous = ring[currentIndex - 1];
    if (pointOnSegment(point, previous, current)) return true;
    const intersects = (current[1] > point[1]) !== (previous[1] > point[1])
      && point[0] < ((previous[0] - current[0]) * (point[1] - current[1]))
        / (previous[1] - current[1]) + current[0];
    if (intersects) inside = !inside;
  }
  return inside;
}

function pointInPolygonCoordinates(point, coordinates) {
  const rings = Array.isArray(coordinates) ? coordinates : [];
  if (!pointInRing(point, rings[0])) return false;
  return rings.slice(1).every((hole) => !pointInRing(point, hole));
}

function ringCentroid(ring) {
  const points = Array.isArray(ring) ? ring.map(coordinatePair).filter(Boolean) : [];
  if (points.length === 0) return null;
  if (points.length === 1) return points[0];
  const usable = points.length > 2
    && points[0][0] === points.at(-1)[0]
    && points[0][1] === points.at(-1)[1]
    ? points.slice(0, -1)
    : points;
  if (usable.length === 0) return null;

  let twiceArea = 0;
  let centroidLongitude = 0;
  let centroidLatitude = 0;
  for (let index = 0; index < usable.length; index += 1) {
    const current = usable[index];
    const next = usable[(index + 1) % usable.length];
    const cross = current[0] * next[1] - next[0] * current[1];
    twiceArea += cross;
    centroidLongitude += (current[0] + next[0]) * cross;
    centroidLatitude += (current[1] + next[1]) * cross;
  }
  if (Math.abs(twiceArea) > 1e-12) {
    return coordinatePair([
      centroidLongitude / (3 * twiceArea),
      centroidLatitude / (3 * twiceArea),
    ]);
  }
  return null;
}

function polygonRepresentativePoint(coordinates) {
  const rings = Array.isArray(coordinates) ? coordinates : [];
  const outer = Array.isArray(rings[0]) ? rings[0].map(coordinatePair).filter(Boolean) : [];
  if (outer.length === 0) return null;
  const centroid = ringCentroid(outer);
  if (centroid && pointInPolygonCoordinates(centroid, rings)) return centroid;
  return outer[0];
}

function ringAbsoluteArea(ring) {
  const points = Array.isArray(ring) ? ring.map(coordinatePair).filter(Boolean) : [];
  if (points.length < 3) return 0;
  let twiceArea = 0;
  for (let index = 0; index < points.length; index += 1) {
    const current = points[index];
    const next = points[(index + 1) % points.length];
    twiceArea += current[0] * next[1] - next[0] * current[1];
  }
  return Math.abs(twiceArea) / 2;
}

export function representativeGeometryPoint(geometry) {
  if (!geometry || typeof geometry !== 'object') return null;
  if (geometry.type === 'Point') return coordinatePair(geometry.coordinates);
  if (geometry.type === 'Polygon') return polygonRepresentativePoint(geometry.coordinates);
  if (geometry.type === 'MultiPolygon') {
    const candidates = (Array.isArray(geometry.coordinates) ? geometry.coordinates : [])
      .map((polygon) => ({
        point: polygonRepresentativePoint(polygon),
        area: ringAbsoluteArea(polygon?.[0]),
      }))
      .filter(({ point }) => point)
      .sort((left, right) => right.area - left.area);
    return candidates[0]?.point ?? null;
  }
  return null;
}

export function representativeGeometryPoints(geometry) {
  if (!geometry || typeof geometry !== 'object') return Object.freeze([]);
  if (geometry.type !== 'MultiPolygon') {
    const point = representativeGeometryPoint(geometry);
    return Object.freeze(point ? [Object.freeze(point)] : []);
  }
  const points = [];
  const seen = new Set();
  for (const polygon of Array.isArray(geometry.coordinates) ? geometry.coordinates : []) {
    const point = polygonRepresentativePoint(polygon);
    if (!point) continue;
    const key = point[0] + ',' + point[1];
    if (seen.has(key)) continue;
    seen.add(key);
    points.push(Object.freeze(point));
  }
  return Object.freeze(points);
}

function countryGeometryContainsPoint(geometry, point) {
  if (!geometry || !point) return false;
  if (geometry.type === 'Polygon') return pointInPolygonCoordinates(point, geometry.coordinates);
  if (geometry.type === 'MultiPolygon') {
    return (Array.isArray(geometry.coordinates) ? geometry.coordinates : [])
      .some((polygon) => pointInPolygonCoordinates(point, polygon));
  }
  return false;
}

const COUNTRY_APPROXIMATE_COAST_SNAP_MAX_METERS = 150000;

function localMetersFromPoint(coordinate, origin) {
  const latitudeRadians = origin[1] * Math.PI / 180;
  let longitudeDelta = coordinate[0] - origin[0];
  while (longitudeDelta > 180) longitudeDelta -= 360;
  while (longitudeDelta < -180) longitudeDelta += 360;
  return [
    longitudeDelta * Math.cos(latitudeRadians) * 111320,
    (coordinate[1] - origin[1]) * 110540,
  ];
}

function pointToRingDistanceMeters(point, ring) {
  if (!Array.isArray(ring) || ring.length < 2) return Number.POSITIVE_INFINITY;
  let minimum = Number.POSITIVE_INFINITY;
  for (let index = 1; index < ring.length; index += 1) {
    const start = localMetersFromPoint(ring[index - 1], point);
    const end = localMetersFromPoint(ring[index], point);
    const deltaX = end[0] - start[0];
    const deltaY = end[1] - start[1];
    const lengthSquared = deltaX * deltaX + deltaY * deltaY;
    const projection = lengthSquared > 0
      ? Math.max(0, Math.min(1, -(start[0] * deltaX + start[1] * deltaY) / lengthSquared))
      : 0;
    const closestX = start[0] + projection * deltaX;
    const closestY = start[1] + projection * deltaY;
    minimum = Math.min(minimum, Math.hypot(closestX, closestY));
  }
  return minimum;
}

function countryGeometryDistanceMeters(geometry, point) {
  if (countryGeometryContainsPoint(geometry, point)) return 0;
  const polygons = geometry?.type === 'Polygon'
    ? [geometry.coordinates]
    : (geometry?.type === 'MultiPolygon' ? geometry.coordinates : []);
  let minimum = Number.POSITIVE_INFINITY;
  for (const polygon of Array.isArray(polygons) ? polygons : []) {
    for (const ring of Array.isArray(polygon) ? polygon : []) {
      minimum = Math.min(minimum, pointToRingDistanceMeters(point, ring));
    }
  }
  return minimum;
}

function countryFeatureIdentifier(feature, index) {
  const properties = feature?.properties ?? {};
  return String(
    feature?.id
    ?? properties.ADM0_A3
    ?? properties.ISO_A3
    ?? properties.GU_A3
    ?? properties.SOV_A3
    ?? properties.NAME_EN
    ?? properties.NAME
    ?? `country-${index}`
  );
}

function countryFeatureName(feature, identifier) {
  const properties = feature?.properties ?? {};
  return String(properties.NAME_EN ?? properties.NAME_LONG ?? properties.NAME ?? identifier);
}

function countryBoundaryEntries(countryBoundaries) {
  const features = Array.isArray(countryBoundaries?.features) ? countryBoundaries.features : [];
  return features
    .map((feature, index) => Object.freeze({
      id: countryFeatureIdentifier(feature, index),
      name: countryFeatureName(feature, countryFeatureIdentifier(feature, index)),
      geometry: feature?.geometry,
    }))
    .filter(({ geometry }) => geometry?.type === 'Polygon' || geometry?.type === 'MultiPolygon');
}

function countryCompositionPatternKey(segments) {
  return segments.map(([type, count]) => `${type}:${count}`).join('|');
}

function aggregateBucket(point, level) {
  const longitudeIndex = Math.min(
    Math.ceil(360 / level.gridDegrees) - 1,
    Math.max(0, Math.floor((point[0] + 180) / level.gridDegrees)),
  );
  const latitudeIndex = Math.min(
    Math.ceil(180 / level.gridDegrees) - 1,
    Math.max(0, Math.floor((point[1] + 90) / level.gridDegrees)),
  );
  return {
    key: `${level.id}:${longitudeIndex}:${latitudeIndex}`,
    center: [
      -180 + (longitudeIndex + 0.5) * level.gridDegrees,
      -90 + (latitudeIndex + 0.5) * level.gridDegrees,
    ],
  };
}

function aggregateBucketEffectiveDiameterMeters(center, level) {
  const half = level.gridDegrees / 2;
  const horizontal = geodesicDistanceMeters(
    [clamp(center[0] - half, -180, 180), center[1]],
    [clamp(center[0] + half, -180, 180), center[1]],
  );
  const vertical = geodesicDistanceMeters(
    [center[0], clamp(center[1] - half, -90, 90)],
    [center[0], clamp(center[1] + half, -90, 90)],
  );
  return Math.min(horizontal, vertical);
}

function buildAggregateBuckets(projectIds, recordsById, representativeLocationsByProjectId, level) {
  const buckets = new Map();
  for (const projectId of projectIds) {
    const record = recordsById.get(projectId);
    if (!record) continue;
    const commonsType = deriveCommonsType(record);
    const projectBuckets = new Map();
    for (const representative of representativeLocationsByProjectId.get(projectId) ?? []) {
      const bucket = aggregateBucket(representative.point, level);
      const current = projectBuckets.get(bucket.key) ?? {
        center: bucket.center,
        hasPublicGeometry: false,
        maximumUncertaintyMeters: 0,
      };
      if (representative.representationKind === 'approximate_anchor') {
        current.maximumUncertaintyMeters = Math.max(
          current.maximumUncertaintyMeters,
          finite(representative.uncertaintyMetersMin, 0),
        );
      } else {
        current.hasPublicGeometry = true;
      }
      projectBuckets.set(bucket.key, current);
    }

    for (const [bucketKey, projectBucket] of projectBuckets) {
      let bucket = buckets.get(bucketKey);
      if (!bucket) {
        bucket = { center: projectBucket.center, contributorsByType: new Map() };
        buckets.set(bucketKey, bucket);
      }
      const contributors = bucket.contributorsByType.get(commonsType) ?? new Map();
      contributors.set(projectId, Object.freeze({
        hasPublicGeometry: projectBucket.hasPublicGeometry,
        maximumUncertaintyMeters: projectBucket.maximumUncertaintyMeters,
      }));
      bucket.contributorsByType.set(commonsType, contributors);
    }
  }
  return buckets;
}

function screenCircularOffsetCoordinates(center, angle, offset) {
  const latitudeRadians = center[1] * Math.PI / 180;
  const projectedRadius = offset * Math.PI / 180;
  const centerMercatorY = Math.log(Math.tan(Math.PI / 4 + latitudeRadians / 2));
  const latitude = (2 * Math.atan(Math.exp(
    centerMercatorY + Math.sin(angle) * projectedRadius,
  )) - Math.PI / 2) * 180 / Math.PI;
  return [
    ((center[0] + Math.cos(angle) * offset + 540) % 360) - 180,
    clamp(latitude, -89.999, 89.999),
  ];
}

function generateAggregateFeatures(visibleProjectIds, buckets, level) {
  const visibleIds = visibleProjectIds instanceof Set
    ? visibleProjectIds
    : new Set(Array.isArray(visibleProjectIds) ? visibleProjectIds : []);
  const features = [];
  for (const bucketKey of [...buckets.keys()].sort()) {
    const bucket = buckets.get(bucketKey);
    const presentTypes = COMMONS_TYPE_VALUES.filter((type) => bucket.contributorsByType.has(type));
    const offset = level.gridDegrees * level.offsetRatio;
    const effectiveDiameterMeters = aggregateBucketEffectiveDiameterMeters(bucket.center, level);
    const releasedBucketIdentityIds = new Set();
    const releasedByType = new Map();
    let privacyWithheld = false;

    for (const commonsType of presentTypes) {
      const contributors = bucket.contributorsByType.get(commonsType);
      const publicIds = [];
      const approximateIds = [];
      let referenceApproximateCount = 0;
      let maximumUncertaintyMeters = 0;
      for (const [projectId, contributor] of contributors) {
        if (!contributor.hasPublicGeometry) referenceApproximateCount += 1;
        if (!visibleIds.has(projectId)) continue;
        if (contributor.hasPublicGeometry) publicIds.push(projectId);
        else {
          approximateIds.push(projectId);
          maximumUncertaintyMeters = Math.max(
            maximumUncertaintyMeters,
            contributor.maximumUncertaintyMeters,
          );
        }
      }
      if (publicIds.length === 0 && approximateIds.length === 0) continue;
      const completeApproximateCohortSelected = approximateIds.length === referenceApproximateCount;
      const approximateReleaseAllowed = approximateIds.length === 0 || (
        approximateIds.length >= APPROXIMATE_AGGREGATE_K
        && completeApproximateCohortSelected
        && effectiveDiameterMeters >= APPROXIMATE_BUCKET_DIAMETER_FACTOR * maximumUncertaintyMeters
      );
      const releasedIds = approximateReleaseAllowed
        ? [...publicIds, ...approximateIds]
        : publicIds;
      if (approximateIds.length > 0 && !approximateReleaseAllowed) privacyWithheld = true;
      if (releasedIds.length === 0) continue;
      releasedByType.set(commonsType, Object.freeze(releasedIds));
      for (const projectId of releasedIds) releasedBucketIdentityIds.add(projectId);
    }

    const releasedTypes = presentTypes.filter((type) => releasedByType.has(type));
    for (let index = 0; index < releasedTypes.length; index += 1) {
      const commonsType = releasedTypes[index];
      const angle = -Math.PI / 2 + 2 * Math.PI * index / releasedTypes.length;
      const coordinates = screenCircularOffsetCoordinates(bucket.center, angle, offset);
      features.push(Object.freeze({
        type: 'Feature',
        id: 'aggregate:' + bucketKey + ':' + commonsType,
        geometry: freezeCatalogSnapshot({ type: 'Point', coordinates }),
        properties: Object.freeze({
          representation_kind: 'aggregate_impression',
          semantic_level: level.id,
          bucket_key: bucketKey,
          aggregate_only: true,
          interactive: false,
          display_basis: 'public_geometry_grid_bucket_center',
          coverage_state: 'unassessed',
          density_claim: false,
          commons_type: commonsType,
          commons_type_label: commonsTypeLabel(commonsType),
          commons_type_code: COMMONS_TYPE_CODES[commonsType],
          coverage_pattern_label: '··',
          documented_identity_count: releasedByType.get(commonsType).length,
          bucket_identity_count: releasedBucketIdentityIds.size,
        }),
      }));
    }

    if (releasedBucketIdentityIds.size > 0) {
      features.push(Object.freeze({
        type: 'Feature',
        id: 'aggregate:' + bucketKey + ':summary',
        geometry: freezeCatalogSnapshot({ type: 'Point', coordinates: [...bucket.center] }),
        properties: Object.freeze({
          representation_kind: 'aggregate_summary',
          semantic_level: level.id,
          bucket_key: bucketKey,
          aggregate_only: true,
          interactive: false,
          coverage_state: 'unassessed',
          density_claim: false,
          bucket_identity_count: releasedBucketIdentityIds.size,
          privacy_withheld: privacyWithheld,
        }),
      }));
    }

    if (privacyWithheld) {
      features.push(Object.freeze({
        type: 'Feature',
        id: 'aggregate:' + bucketKey + ':privacy-withheld',
        geometry: freezeCatalogSnapshot({
          type: 'Point',
          coordinates: [
            clamp(bucket.center[0] + offset * 0.58, -179.999, 179.999),
            clamp(bucket.center[1] - offset * 0.58, -89.999, 89.999),
          ],
        }),
        properties: Object.freeze({
          representation_kind: 'aggregate_privacy_notice',
          semantic_level: level.id,
          bucket_key: bucketKey,
          aggregate_only: true,
          interactive: false,
          coverage_state: 'unassessed',
          privacy_withheld: true,
          minimum_group_size: APPROXIMATE_AGGREGATE_K,
          differencing_protected: true,
          notice_label: 'Ungefähre Ortsbezüge werden nach Kleingruppen- und Differenzschutz nicht gezählt',
        }),
      }));
    }
  }
  return features;
}

function featureCollection(features) {
  return Object.freeze({ type: 'FeatureCollection', features: Object.freeze(features) });
}

function buildEvidencedRelations(records, recordsById) {
  const relations = [];
  for (const record of records) {
    for (const relation of Array.isArray(record?.relations) ? record.relations : []) {
      const target = recordsById.get(relation?.target_id);
      const sourceIds = Array.isArray(relation?.source_ids) ? relation.source_ids : [];
      const evidenced = relation?.evidenced === true || sourceIds.length > 0;
      if (!target || !evidenced) continue;
      relations.push(Object.freeze({
        source_project_id: record.id,
        source_title: record.title ?? record.id,
        target_project_id: target.id,
        target_title: target.title ?? target.id,
        relation_type: relation.type,
        evidenced: true,
      }));
    }
  }
  return Object.freeze(relations);
}

function buildCatalogProjection(records) {
  const recordsById = new Map(records.filter((record) => record?.id).map((record) => [record.id, record]));
  const projectIds = records.filter((record) => record?.id).map((record) => record.id);
  const featuresByProjectId = new Map();
  const representativeLocationsByProjectId = new Map();
  const allLocalFeatures = [];

  for (const record of records) {
    if (!record?.id) continue;
    const projectFeatures = [];
    const representativeLocations = [];
    const locations = Array.isArray(record?.presence?.geographic) ? record.presence.geographic : [];
    for (const location of locations) {
      if (!location || location.mode === 'hidden' || !location.geometry) continue;
      const feature = publicMapFeature(record, location);
      if (!feature) continue;
      projectFeatures.push(feature);
      allLocalFeatures.push(feature);
      for (const representativePoint of representativeGeometryPoints(location.geometry)) {
        representativeLocations.push(Object.freeze({
          point: representativePoint,
          representationKind: feature.properties.representation_kind,
          uncertaintyMetersMin: feature.properties.uncertainty_meters_min,
        }));
      }
    }
    featuresByProjectId.set(record.id, Object.freeze(projectFeatures));
    representativeLocationsByProjectId.set(record.id, Object.freeze(representativeLocations));
  }

  const aggregateBucketsByLevel = new Map(GEOGRAPHIC_IMPRESSION_LEVELS.map((level) => [
    level.id,
    buildAggregateBuckets(projectIds, recordsById, representativeLocationsByProjectId, level),
  ]));
  const countryProjectionCache = new WeakMap();

  function countryProjectionFor(countryBoundaries) {
    if (!countryBoundaries || typeof countryBoundaries !== 'object') return null;
    const cached = countryProjectionCache.get(countryBoundaries);
    if (cached) return cached;
    const countryEntries = countryBoundaryEntries(countryBoundaries);
    const contributorsByCountry = new Map(countryEntries.map((entry) => [entry.id, {
      entry,
      contributorsByType: new Map(),
    }]));

    for (const projectId of projectIds) {
      const record = recordsById.get(projectId);
      if (!record) continue;
      const matchedCountryIds = new Set();
      for (const representative of representativeLocationsByProjectId.get(projectId) ?? []) {
        const directMatches = countryEntries.filter((entry) => countryGeometryContainsPoint(entry.geometry, representative.point));
        if (directMatches.length > 0) {
          for (const entry of directMatches) matchedCountryIds.add(entry.id);
          continue;
        }

      }
      const commonsType = deriveCommonsType(record);
      for (const countryId of matchedCountryIds) {
        const country = contributorsByCountry.get(countryId);
        if (!country) continue;
        const contributors = country.contributorsByType.get(commonsType) ?? new Set();
        contributors.add(projectId);
        country.contributorsByType.set(commonsType, contributors);
      }
    }

    const state = Object.freeze({
      countries: Object.freeze([...contributorsByCountry.values()].filter(({ contributorsByType }) => contributorsByType.size > 0)),
      collections: new Map(),
    });
    countryProjectionCache.set(countryBoundaries, state);
    return state;
  }

  function countryCompositionFor(countryBoundaries, visibleProjectIds = null) {
    const state = countryProjectionFor(countryBoundaries);
    if (!state) return featureCollection([]);
    const requested = visibleProjectIds === null || visibleProjectIds === undefined
      ? null
      : (visibleProjectIds instanceof Set ? visibleProjectIds : new Set(Array.isArray(visibleProjectIds) ? visibleProjectIds : []));
    const key = requested === null
      ? '*'
      : 'ids:' + projectIds.filter((identifier) => requested.has(identifier)).join('\u001f');
    const cached = state.collections.get(key);
    if (cached) {
      state.collections.delete(key);
      state.collections.set(key, cached);
      return cached;
    }
    const features = [];
    for (const { entry, contributorsByType } of state.countries) {
      const segments = COMMONS_TYPE_VALUES
        .map((type) => [
          type,
          [...(contributorsByType.get(type) ?? [])].filter((projectId) => requested === null || requested.has(projectId)).length,
        ])
        .filter(([, count]) => count > 0);
      if (segments.length === 0) continue;
      const compositionKey = countryCompositionPatternKey(segments);
      const dominantCommonsType = segments.reduce((best, current) => current[1] > best[1] ? current : best, segments[0])[0];
      features.push(Object.freeze({
        type: 'Feature',
        id: `country-composition:${entry.id}`,
        geometry: freezeCatalogSnapshot(entry.geometry),
        properties: Object.freeze({
          representation_kind: 'country_composition',
          semantic_level: 'country',
          country_id: entry.id,
          country_name: entry.name,
          aggregate_only: true,
          interactive: false,
          display_basis: 'published_public_geometry_with_low_resolution_country_lookup',
          coverage_state: 'unassessed',
          density_claim: false,
          composition_key: compositionKey,
          composition_pattern: `commonworld-country-${compositionKey.replace(/[^a-z0-9]+/gi, '-')}`,
          dominant_commons_type: dominantCommonsType,
          documented_identity_count: segments.reduce((sum, [, count]) => sum + count, 0),
          commons_type_count: segments.length,
        }),
      }));
    }
    const collection = featureCollection(features);
    while (state.collections.size >= PUBLIC_MAP_COLLECTION_CACHE_LIMIT) {
      const oldest = state.collections.keys().next().value;
      if (oldest === undefined) break;
      state.collections.delete(oldest);
    }
    state.collections.set(key, collection);
    return collection;
  }

  function aggregatesFor(visibleIds) {
    return GEOGRAPHIC_IMPRESSION_LEVELS.flatMap((level) => (
      generateAggregateFeatures(visibleIds, aggregateBucketsByLevel.get(level.id), level)
    ));
  }

  const collections = new Map([[
    '*',
    featureCollection([...aggregatesFor(projectIds), ...allLocalFeatures]),
  ]]);
  const relations = buildEvidencedRelations(records, recordsById);

  function collectionFor(visibleProjectIds = null) {
    if (visibleProjectIds === null || visibleProjectIds === undefined) return collections.get('*');
    const requested = visibleProjectIds instanceof Set
      ? visibleProjectIds
      : new Set(Array.isArray(visibleProjectIds) ? visibleProjectIds : []);
    const visibleIds = projectIds.filter((identifier) => requested.has(identifier));
    const key = 'ids:' + visibleIds.join('\u001f');
    const cached = collections.get(key);
    if (cached) {
      collections.delete(key);
      collections.set(key, cached);
      return cached;
    }
    const localFeatures = visibleIds.flatMap((identifier) => featuresByProjectId.get(identifier) ?? []);
    const collection = featureCollection([...aggregatesFor(visibleIds), ...localFeatures]);
    while (collections.size >= PUBLIC_MAP_COLLECTION_CACHE_LIMIT) {
      const oldest = [...collections.keys()].find((candidate) => candidate !== '*');
      if (!oldest) break;
      collections.delete(oldest);
    }
    collections.set(key, collection);
    return collection;
  }

  return Object.freeze({
    recordsById,
    relations,
    publicMapFeatureCollection: collectionFor,
    countryCompositionFeatureCollection: countryCompositionFor,
  });
}

export function prepareCatalogProjection(records) {
  const values = Array.isArray(records) ? records : EMPTY_CATALOG_RECORDS;
  let projection = catalogProjectionCache.get(values);
  if (!projection) {
    freezeCatalogSnapshot(values);
    projection = buildCatalogProjection(values);
    catalogProjectionCache.set(values, projection);
  }
  return projection;
}

export function publicMapFeatureCollection(records, visibleProjectIds = null) {
  return prepareCatalogProjection(records).publicMapFeatureCollection(visibleProjectIds);
}

export function countryCompositionFeatureCollection(records, countryBoundaries, visibleProjectIds = null) {
  return prepareCatalogProjection(records).countryCompositionFeatureCollection(countryBoundaries, visibleProjectIds);
}

function combinedExplicitNavigationBounds(explicitBounds, coordinates) {
  if (explicitBounds.length === 0) return null;
  const coordinateIsCovered = ([longitude, latitude]) => explicitBounds.some(([[west, south], [east, north]]) => (
    longitudeInsideNavigationBounds(longitude, west, east)
    && latitude >= south
    && latitude <= north
  ));
  if (!coordinates.every(coordinateIsCovered)) return null;

  const segments = [];
  let south = Infinity;
  let north = -Infinity;
  for (const [[west, boundSouth], [east, boundNorth]] of explicitBounds) {
    south = Math.min(south, boundSouth);
    north = Math.max(north, boundNorth);
    const span = west <= east ? east - west : east + 360 - west;
    const start = ((west % 360) + 360) % 360;
    const end = start + span;
    if (end <= 360) segments.push([start, end]);
    else {
      segments.push([start, 360]);
      segments.push([0, end - 360]);
    }
  }
  segments.sort((left, right) => left[0] - right[0] || left[1] - right[1]);
  const merged = [];
  for (const [start, end] of segments) {
    const previous = merged.at(-1);
    if (!previous || start > previous[1]) merged.push([start, end]);
    else previous[1] = Math.max(previous[1], end);
  }

  if (merged.length === 1 && merged[0][0] === 0 && merged[0][1] === 360) {
    return [[-180, south], [180, north]];
  }

  let largestGap = -1;
  let coverStart = merged[0][0];
  for (let index = 0; index < merged.length; index += 1) {
    const gapStart = merged[index][1];
    const nextStart = index + 1 < merged.length ? merged[index + 1][0] : merged[0][0] + 360;
    const gap = nextStart - gapStart;
    if (gap > largestGap) {
      largestGap = gap;
      coverStart = nextStart % 360;
    }
  }
  const span = 360 - largestGap;
  if (span >= 360) return [[-180, south], [180, north]];
  const west = coverStart > 180 ? coverStart - 360 : coverStart;
  const unwrappedEast = west + span;
  const east = unwrappedEast > 180 ? unwrappedEast - 360 : unwrappedEast;
  return [[west, south], [east, north]];
}

export function publicProjectNavigationTarget(publicMapData, projectId) {
  const features = Array.isArray(publicMapData?.features) ? publicMapData.features : [];
  const coordinates = [];
  const explicitBounds = [];
  let approximate = false;
  const collect = (value) => {
    if (!Array.isArray(value)) return;
    if (value.length >= 2 && Number.isFinite(Number(value[0])) && Number.isFinite(Number(value[1]))) {
      coordinates.push([Number(value[0]), Number(value[1])]);
      return;
    }
    for (const nested of value) collect(nested);
  };
  for (const feature of features) {
    if (feature?.properties?.project_id !== projectId) continue;
    approximate ||= feature.properties.location_mode === 'approximate';
    collect(feature?.geometry?.coordinates);
    if (validPublicExtentBbox(feature?.geometry)) {
      const [west, south, east, north] = feature.geometry.bbox;
      explicitBounds.push([[west, south], [east, north]]);
    }
  }
  if (coordinates.length === 0) return null;
  const distinctExplicitBounds = explicitBounds.filter((bounds, index) => explicitBounds.findIndex((candidate) => (
    candidate[0][0] === bounds[0][0]
    && candidate[0][1] === bounds[0][1]
    && candidate[1][0] === bounds[1][0]
    && candidate[1][1] === bounds[1][1]
  )) === index);
  const combinedExplicitBounds = combinedExplicitNavigationBounds(distinctExplicitBounds, coordinates);
  if (combinedExplicitBounds) {
    return Object.freeze({
      kind: 'bounds',
      bounds: Object.freeze(combinedExplicitBounds.map((corner) => Object.freeze(corner))),
    });
  }
  let west = coordinates[0][0];
  let east = coordinates[0][0];
  let south = coordinates[0][1];
  let north = coordinates[0][1];
  for (const [longitude, latitude] of coordinates.slice(1)) {
    west = Math.min(west, longitude);
    east = Math.max(east, longitude);
    south = Math.min(south, latitude);
    north = Math.max(north, latitude);
  }
  if (west === east && south === north) {
    return Object.freeze({ kind: 'point', center: Object.freeze([west, south]), zoom: approximate ? 10 : 15 });
  }
  return Object.freeze({
    kind: 'bounds',
    bounds: Object.freeze([
      Object.freeze([west, south]),
      Object.freeze([east, north]),
    ]),
  });
}

// Explicit orientation coordinates are camera anchors, not site geometry.
// A network with multiple anchors has no implied midpoint.
export function referenceNavigationTarget(record, locationId = null) {
  const references = publicGeographicLocations(record).filter(location =>
    location.geometry_status === 'orientation_only' &&
    location.geometry?.type === 'Point' &&
    (!locationId || location.id === locationId));
  if (references.length !== 1) return null;
  const location = references[0];
  return Object.freeze({ kind: 'point', center: Object.freeze([...location.geometry.coordinates]), zoom: location.spatial_role === 'organization_site' ? 8 : 5 });
}

export function distinctMapProjectHits(features, knownIds = null) {
  return [...new Set((Array.isArray(features) ? features : [])
    .map(feature => feature?.properties?.project_id)
    .filter(id => typeof id === 'string' && id && (!knownIds || knownIds.has(id))))];
}

export function evidencedRelations(records) {
  return prepareCatalogProjection(records).relations;
}

function formattedUncertainty(meters) {
  const value = Math.max(0, finite(meters, 0));
  if (value >= 1000 && value % 1000 === 0) return `${value / 1000} km`;
  return `${Math.round(value)} m`;
}

export function recordLocationSummaries(record, locale = FALLBACK_LOCALE) {
  const locations = Array.isArray(record?.presence?.geographic) ? record.presence.geographic : [];
  return locations.map((location) => {
    const label = location?.label ?? localizedValue(locale, 'location', 'Ort');
    const role = spatialRoleLabel(location, locale);
    const typedLabel = role ? `${label} · ${role}` : label;
    const german = normalizedLocale(locale) === 'de';
    if (location?.mode === 'hidden') {
      const status = {
        reference_only: ['Bezug ohne öffentliche Geometrie', 'Context without public geometry'],
        withheld: ['Standortangaben nicht veröffentlicht', 'Location details not published'],
        unverified_geometry: ['Keine verifizierte Geometrie', 'No verified geometry'],
      }[location.geometry_status];
      return `${typedLabel} · ${status ? localizedValue(locale, 'spatial_' + location.geometry_status, status[german ? 0 : 1]) : localizedValue(locale, 'location_hidden', 'Ort verborgen')}`;
    }
    if (location?.geometry_status === 'orientation_only') {
      const orientation = localizedValue(locale, 'spatial_orientation_only', german ? 'Orientierungsanker, kein belegter Standort' : 'Orientation anchor, not a verified site');
      const precision = location.mode === 'approximate'
        ? ' · ' + localizedValue(locale, 'location_approximate', 'ungefähr, mindestens {uncertainty} Unschärfe', { uncertainty: formattedUncertainty(location.uncertainty_meters_min) })
        : '';
      return `${typedLabel} · ${orientation}${precision}`;
    }
    if (location?.mode === 'approximate') return `${typedLabel} · ${localizedValue(
      locale,
      'location_approximate',
      'ungefähr, mindestens {uncertainty} Unschärfe',
      { uncertainty: formattedUncertainty(location.uncertainty_meters_min) },
    )}`;
    const type = location?.geometry?.type;
    if (type === 'Polygon' || type === 'MultiPolygon') return `${typedLabel} · ${localizedValue(locale, 'public_area', 'öffentliche Fläche')}`;
    return `${typedLabel} · ${localizedValue(locale, 'exact_public_point', 'exakter öffentlicher Punkt')}`;
  });
}

export function semanticZoomLevel(zoom, selectedProjectId = null) {
  if (selectedProjectId) return 'focus';
  const value = clamp(finite(zoom, DEFAULT_CAMERA.zoom), 0, MAX_MAP_ZOOM);
  if (value < 1.8) return 'planet';
  if (value < 3.4) return 'macroregion';
  if (value < 5.5) return 'region';
  return 'local';
}

function spatialIdentityCount(records) {
  return (Array.isArray(records) ? records : []).filter((record) => publicGeographicLocations(record).length > 0).length;
}

function focusSpatialSummary(record, locale = FALLBACK_LOCALE) {
  const locations = Array.isArray(record?.presence?.geographic) ? record.presence.geographic : [];
  const publicLocations = publicGeographicLocations(record);
  const isGeo = publicLocations.length > 0;
  const isDigital = hasDigitalPresence(record);
  const typedRoles = recordSpatialRoleSummary(record, locale);
  if (typedRoles) return isDigital ? `${typedRoles} · ${localizedValue(locale, 'presence_digital', 'Digital')}` : typedRoles;
  if (isDigital && locations.length === 0) return `${localizedValue(locale, 'presence_digital', 'Digital')} · ${localizedValue(locale, 'location_independent_digital', 'Ortsunabhängige digitale Präsenz')}`;

  const visible = publicLocations.length;
  const hidden = locations.filter((location) => location?.mode === 'hidden').length;

  let presenceLabel = 'Commons';
  if (isGeo && isDigital) presenceLabel = localizedValue(locale, 'presence_both', 'Vor Ort · Digital');
  else if (isGeo) presenceLabel = localizedValue(locale, 'presence_geographic', 'Vor Ort');
  else if (isDigital) presenceLabel = 'Digital';
  else if (hidden > 0) presenceLabel = localizedValue(locale, 'hidden_locations', '{count} verborgene Orte', { count: hidden });

  if (visible === 0) return `${presenceLabel} · ${hidden === 1
    ? localizedValue(locale, 'hidden_location_one', '1 verborgener Ort')
    : localizedValue(locale, 'hidden_locations', '{count} verborgene Orte', { count: hidden })}`;

  const publicLabel = visible === 1
    ? localizedValue(locale, 'one_public_location', '1 öffentlicher Ort')
    : localizedValue(locale, 'public_locations', '{count} öffentliche Orte', { count: visible });
  const hiddenLabel = hidden === 1
    ? localizedValue(locale, 'hidden_location_one', '1 verborgener Ort')
    : localizedValue(locale, 'hidden_locations', '{count} verborgene Orte', { count: hidden });
  return hidden ? `${presenceLabel} · ${publicLabel} · ${hiddenLabel}` : `${presenceLabel} · ${publicLabel}`;
}

export function semanticLocationLine({
  zoom = DEFAULT_CAMERA.zoom,
  records = [],
  selectedProjectId = null,
  selectedRecord = null,
  locale = FALLBACK_LOCALE,
} = {}) {
  const selected = selectedProjectId
    ? (selectedRecord?.id === selectedProjectId
      ? selectedRecord
      : (Array.isArray(records) ? records : []).find(({ id }) => id === selectedProjectId))
    : null;
  const level = semanticZoomLevel(zoom, selected?.id ?? null);
  if (selected) {
    const contentLocale = typeof selected._title_locale === 'string' && selected._title_locale.trim()
      ? selected._title_locale
      : null;
    return {
      level,
      crumbs: [localizedValue(locale, 'earth', 'Erde'), 'Commons', selected.title ?? selected.id],
      contentCrumbIndex: 2,
      ...(contentLocale ? { contentLocale } : {}),
      summary: focusSpatialSummary(selected, locale),
    };
  }
  const count = spatialIdentityCount(records);
  const countLabel = localizedValue(locale, 'spatial_evidenced_commons', '{count} räumlich belegte Commons', { count });
  const earth = localizedValue(locale, 'earth', 'Erde');
  if (level === 'planet') return { level, crumbs: [earth, localizedValue(locale, 'overview', 'Gesamtansicht')], summary: countLabel };
  if (level === 'macroregion') return { level, crumbs: [earth, localizedValue(locale, 'macroregion', 'Großregion')], summary: `${countLabel} · ${localizedValue(locale, 'regional_contexts', 'regionale Zusammenhänge')}` };
  if (level === 'region') return { level, crumbs: [earth, localizedValue(locale, 'region', 'Region')], summary: `${countLabel} · ${localizedValue(locale, 'public_areas_approximate_locations', 'öffentliche Flächen und ungefähre Orte')}` };
  return { level, crumbs: [earth, localizedValue(locale, 'local_context', 'Lokaler Zusammenhang')], summary: `${countLabel} · ${localizedValue(locale, 'public_points_areas_relationships', 'öffentliche Punkte, Flächen und Beziehungen')}` };
}

const HORIZON_BEARINGS = Object.freeze([0, 45, 90, 135, 180, 225, 270, 315]);

export function globeHorizonCoordinates(center = DEFAULT_CAMERA, angularDistanceDegrees = 89.994) {
  const radians = Math.PI / 180;
  const latitude = clamp(finite(center?.lat, DEFAULT_CAMERA.lat), -85.051129, 85.051129) * radians;
  const longitude = finite(center?.lng, DEFAULT_CAMERA.lng) * radians;
  const distance = clamp(finite(angularDistanceDegrees, 89.994), 1, 89.9999) * radians;
  return HORIZON_BEARINGS.map((bearingDegrees) => {
    const bearing = bearingDegrees * radians;
    const destinationLatitude = Math.asin(
      Math.sin(latitude) * Math.cos(distance)
      + Math.cos(latitude) * Math.sin(distance) * Math.cos(bearing),
    );
    const destinationLongitude = longitude + Math.atan2(
      Math.sin(bearing) * Math.sin(distance) * Math.cos(latitude),
      Math.cos(distance) - Math.sin(latitude) * Math.sin(destinationLatitude),
    );
    return {
      lng: rounded((((destinationLongitude / radians + 540) % 360) + 360) % 360 - 180, 6),
      lat: rounded(destinationLatitude / radians, 6),
    };
  });
}

export function projectedGlobeCircle({ center = null, horizon = [] } = {}) {
  const x = finite(center?.x, Number.NaN);
  const y = finite(center?.y, Number.NaN);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  const radii = (Array.isArray(horizon) ? horizon : [])
    .map((point) => {
      const projectedX = finite(point?.x, Number.NaN);
      const projectedY = finite(point?.y, Number.NaN);
      return Number.isFinite(projectedX) && Number.isFinite(projectedY)
        ? Math.hypot(projectedX - x, projectedY - y)
        : Number.NaN;
    })
    .filter((radius) => Number.isFinite(radius) && radius > 0)
    .sort((left, right) => left - right);
  if (radii.length < 4) return null;
  const middle = Math.floor(radii.length / 2);
  const radius = radii.length % 2
    ? radii[middle]
    : (radii[middle - 1] + radii[middle]) / 2;
  return {
    x: rounded(x, 2),
    y: rounded(y, 2),
    diameter: rounded(radius * 2, 2),
  };
}

export function sphereLayout({ width, height, padding = {}, globe = null, sideView = false } = {}) {
  const stageWidth = Math.max(1, finite(width, 1));
  const stageHeight = Math.max(1, finite(height, 1));
  const left = clamp(finite(padding.left, 0), 0, stageWidth - 1);
  const right = clamp(finite(padding.right, 0), 0, stageWidth - left - 1);
  const top = clamp(finite(padding.top, 0), 0, stageHeight - 1);
  const bottom = clamp(finite(padding.bottom, 0), 0, stageHeight - top - 1);
  const availableWidth = Math.max(1, stageWidth - left - right);
  const availableHeight = Math.max(1, stageHeight - top - bottom);
  const fallbackX = left + availableWidth / 2;
  const fallbackY = top + availableHeight / 2;
  const shortestSide = Math.min(stageWidth, stageHeight);
  if (sideView) {
    const diameter = Math.max(stageWidth * 2.05, stageHeight * 2.25);
    return {
      x: rounded(stageWidth * 0.08, 2),
      y: rounded(stageHeight * 0.58, 2),
      diameter: rounded(diameter, 2),
      globeDiameter: rounded(diameter, 2),
    };
  }
  const x = clamp(finite(globe?.x, fallbackX), 0, stageWidth);
  const y = clamp(finite(globe?.y, fallbackY), 0, stageHeight);
  const fallbackGlobeDiameter = Math.min(availableWidth, availableHeight) * 0.88;
  const maximumSafeDiameter = Math.hypot(stageWidth, stageHeight) * 2.5;
  const globeDiameter = clamp(finite(globe?.diameter, fallbackGlobeDiameter), 1, maximumSafeDiameter);
  return {
    x: rounded(x, 2),
    y: rounded(y, 2),
    diameter: rounded(globeDiameter * 1.32, 2),
    globeDiameter: rounded(globeDiameter, 2),
  };
}

export function digitalLayerCamera(camera = DEFAULT_CAMERA) {
  const bearing = finite(camera?.bearing, DEFAULT_CAMERA.bearing);
  const normalizedBearing = ((((bearing + 28) + 180) % 360) + 360) % 360 - 180;
  return {
    center: [
      clamp(finite(camera?.lng, DEFAULT_CAMERA.lng), -180, 180),
      clamp(finite(camera?.lat, DEFAULT_CAMERA.lat), -85, 85),
    ],
    zoom: clamp(Math.max(2.15, finite(camera?.zoom, DEFAULT_CAMERA.zoom) + 1.05), 0, DIGITAL_LAYER_MAX_ZOOM),
    bearing: rounded(normalizedBearing, 1),
    pitch: 58,
    padding: { top: 0, right: 0, bottom: 0, left: 0 },
  };
}

export function mapCamera(map) {
  const center = map.getCenter();
  return {
    lng: center.lng,
    lat: center.lat,
    zoom: map.getZoom(),
    bearing: map.getBearing(),
    pitch: map.getPitch(),
  };
}

export function mapFailurePolicy({ providerReadbackFailed = false } = {}) {
  return Object.freeze({ degraded: true, replaceStyle: providerReadbackFailed === true });
}

export function sphereOpacityForGlobeRatio(globeViewportRatio) {
  const value = finite(globeViewportRatio, 0);
  if (value <= 1.05) return 1;
  if (value >= 2.1) return 0;
  return Number(((2.1 - value) / 1.05).toFixed(4));
}
