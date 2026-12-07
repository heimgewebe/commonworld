import { PUBLIC_REGIONAL_CONTEXTS } from './commonworld-regional-contexts.mjs?v=08b88be317db';
import { BOOTSTRAP_RECORDS } from './commonworld-bootstrap-catalog.mjs?v=db7d45adf63b';
import { createCatalogLoadCache, loadCatalogAggregate, loadCatalogDetail, loadCatalogShard, shardKeyForIdentity } from './commonworld-catalog-runtime.mjs?v=0ceede22eec6';
import { actionLabel, documentDirection, documentLocale, localizeCatalogRecords, text as i18nText, themeLabel, wave1LocalePackReady } from './commonworld-i18n.mjs?v=d14c432688c5';
import {
  COMMONS_TYPE_COLOR_TOKENS,
  COMMONS_TYPE_VALUES,
  DEFAULT_CAMERA,
  MAX_MAP_ZOOM,
  MAP_GEOMETRY_DIAGNOSTIC_SAMPLE_INTERVAL,
  MAP_GEOMETRY_SAMPLE_INTERVAL_MS,
  bidiIsolateForLocale,
  buildDigitalPresentationTree,
  commonsTypeLabel,
  deriveCommonsType,
  deriveLayer,
  digitalPathContainsRecord,
  digitalPresentationTreeConstructionCount,
  DIGITAL_LAYER_TRANSITION_MS,
  DIGITAL_ROOT_PATH,
  digitalLayerCamera,
  filterRecords,
  globeHorizonCoordinates,
  hasDigitalPresence,
  mapCamera,
  mapFailurePolicy,
  mapTileCacheZoomLevels,
  normalizeDigitalPath,
  normalizePresenceFilterValues,
  normalizeQuery,
  normalizeSearchText,
  prepareCatalogProjection,
  prepareIntentSearchIndex,
  recordActivityNotice,
  recordLocationSummaries,
  recordPresentationLabel,
  projectedGlobeCircle,
  publicGeographicLocations,
  publicGeographicRepresentationKind,
  spatialRoleLabel,
  recordSpatialRoleSummary,
  referenceNavigationTarget,
  distinctMapProjectHits,
  publicProjectNavigationTarget,
  quantizeSpherePixel,
  representativeGeometryPoint,
  ringOrbitDirection,
  ringOrbitDuration,
  ringOrbitStartAngle,
  SPHERE_RING_BUNDLE_CHILD_LIMIT,
  SPHERE_RING_IDENTITY_PREVIEW_LIMIT,
  sphereRingBundleProjection,
  sphereRingBundleScaleOffsets,
  sphereRingBundleVisibleChildCount,
  sphereRingLabelAssignments,
  safeExternalHttpsUrl,
  sampledDiagnosticPublicationDue,
  searchFromState,
  serializeDigitalPath,
  semanticLocationLine,
  sphereDetailLevel,
  sphereLayout,
  sphereOpacityForGlobeRatio,
  sphereRingFontSize,
  sphereRingPrimaryIndices,
  sphereRingStrokeWidth,
  SORT_VALUES,
  sortRecords,
  stateFromSearch,
  visibleDigitalNodes,
} from './commonworld-core.mjs?v=e23e1ce1c912';

const LOCALE = documentLocale();
const DOCUMENT_DIRECTION = documentDirection(LOCALE);
const t = (key, germanFallback, variables = {}) => i18nText(LOCALE, key, germanFallback, variables);
const commonsCount = (count) => t('commons_count', '{count} Commons', { count });

function regionalContextLocale() {
  return LOCALE === 'de' ? 'de' : 'en';
}

const regionalContextsById = new Map();
for (const context of PUBLIC_REGIONAL_CONTEXTS) {
  if (!regionalContextsById.has(context.project_id)) regionalContextsById.set(context.project_id, []);
  regionalContextsById.get(context.project_id).push(context);
}

function regionalContexts(identifier) {
  return regionalContextsById.get(identifier) ?? [];
}

function regionalContextCaption(context) {
  const locale = regionalContextLocale();
  const kind = context.reference.kind === 'distributed_network'
    ? (locale === 'de' ? 'Verteiltes Netzwerk' : 'Distributed network')
    : (locale === 'de' ? 'Regionaler Bezug' : 'Regional context');
  return kind + ': ' + context.reference.labels[locale];
}

function contextSearchAliases(aliases) {
  const result = new Map(aliases);
  for (const context of PUBLIC_REGIONAL_CONTEXTS) {
    const terms = Object.values(context.reference.labels);
    for (const view of context.navigation_views ?? []) terms.push(...Object.values(view.labels));
    result.set(context.project_id, [result.get(context.project_id), ...terms].filter(Boolean).join(' '));
  }
  return result;
}

function renderRegionalContextLegend(records) {
  const container = document.querySelector('#regional-context-legend');
  if (!container) return;
  const visibleIds = new Set(records.map(record => record.id));
  const hasContexts = PUBLIC_REGIONAL_CONTEXTS.some(context => visibleIds.has(context.project_id))
    || records.some(record => publicGeographicLocations(record).some(location => location.geometry_status === 'orientation_only'));
  container.hidden = !hasContexts;
  const locale = regionalContextLocale();
  applyContentLanguage(container, locale);
  container.textContent = locale === 'de'
    ? 'Umrandete Schriftfelder: regionaler Bezug; bei ausgewählten Netzwerken auch öffentliche Beispiele. Die Beschriftung bezeichnet einen Referenzraum, keinen Standort und keine Gebietsgrenze.'
    : 'Outlined text labels: regional context; public examples for a selected network. The label identifies a reference area, not a site or territory boundary.';
}

// Reference labels are a separate visual layer. Their screen anchor is only
// a typographic placement derived from a reviewed camera reference. They
// never enter project geometry, distance calculations, or country counts.
function updateRegionalContextLabels(records = visibleRecords()) {
  if (!runtime.mapReady || !window.maplibregl?.Marker) return;
  const locale = regionalContextLocale();
  const selected = runtime.state.project;
  const zoom = runtime.map.getZoom();
  const minimumZoom = { planet: 0, macroregion: 1.8, region: 3.4, local: 5.5 };
  const byId = new Map(records.map(record => [record.id, record]));
  const wanted = new Set();
  if (runtime.state.surface === 'globe' && runtime.state.view === 'globe') {
    for (const context of PUBLIC_REGIONAL_CONTEXTS) {
      const record = byId.get(context.project_id);
      if (!record) continue;
      const network = context.reference.kind === 'distributed_network';
      const threshold = network ? Math.max(4, minimumZoom[context.minimum_semantic_level] ?? 4)
        : minimumZoom[context.minimum_semantic_level] ?? 3.4;
      // Network examples appear with an explicit network selection. Otherwise
      // large city-reference labels can cover the actual local Commons targets.
      // Region labels in the overview yield to local geometry at detailed zoom.
      if (selected !== record.id && (network || zoom < threshold || zoom >= 5.5)) continue;
      for (const view of context.navigation_views ?? []) {
        if (view.purpose !== 'camera_only') continue;
        const key = context.id + ':' + view.id;
        wanted.add(key);
        let entry = runtime.regionalLabels.get(key);
        if (!entry) {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'regional-reference-label';
          button.dataset.regionalProjectId = record.id;
          button.dataset.regionalMapViewId = view.id;
          button.dataset.referenceKind = network ? 'network-example' : 'region';
          const caption = document.createElement('span');
          caption.className = 'regional-reference-kind';
          caption.textContent = network
            ? (locale === 'de' ? 'Netzwerkbeispiel' : 'Network example')
            : (locale === 'de' ? 'Regionaler Bezug' : 'Regional context');
          const title = document.createElement('span');
          title.textContent = record.title;
          const area = document.createElement('span');
          area.className = 'regional-reference-area';
          area.textContent = network ? view.labels[locale] : context.reference.labels[locale];
          button.append(caption, title, area);
          applyContentLanguage(button, locale);
          button.title = locale === 'de'
            ? 'Referenzraum, kein Commons-Standort und keine Gebietsgrenze'
            : 'Reference area, not a Commons site or territory boundary';
          button.addEventListener('click', event => {
            event.stopPropagation();
            selectProject(record.id, { trigger: button, historyMode: null });
            performSpatialNavigation(record.id, view.id);
            writeHistory('push');
          });
          const [west, south, east, north] = view.view_bounds;
          const marker = new window.maplibregl.Marker({ element: button, anchor: 'center' })
            .setLngLat([(west + east) / 2, (south + north) / 2])
            .addTo(runtime.map);
          entry = { marker, button };
          runtime.regionalLabels.set(key, entry);
        }
        entry.button.classList.toggle('is-selected', selected === record.id);
        entry.button.setAttribute('aria-pressed', String(selected === record.id));
      }
    }
    for (const record of records) {
      if (regionalContexts(record.id).length) continue;
      for (const location of publicGeographicLocations(record)) {
        if (location.geometry_status !== 'orientation_only' || location.geometry.type !== 'Point') continue;
        // Do not create a generic midpoint for a distributed network.
        // Show a selected explicit reference, or regional/organizational
        // orientation labels at useful detail levels.
        if (selected !== record.id && (location.spatial_role === 'distributed_network' || zoom < 3.4 || zoom >= 5.5)) continue;
        const key = 'typed-reference:' + record.id + ':' + location.id;
        wanted.add(key);
        let entry = runtime.regionalLabels.get(key);
        if (!entry) {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'regional-reference-label';
          button.dataset.regionalProjectId = record.id;
          button.dataset.referenceKind = location.spatial_role;
          const caption = document.createElement('span');
          caption.className = 'regional-reference-kind';
          caption.textContent = spatialRoleLabel(location, LOCALE);
          const title = document.createElement('span');
          title.textContent = record.title;
          applyTitleLanguage(title, record);
          button.append(caption, title);
          button.title = locale === 'de' ? 'Orientierungsanker, kein belegter Commons-Standort' : 'Orientation anchor, not a verified Commons site';
          button.addEventListener('click', event => {
            event.stopPropagation();
            selectProject(record.id, { trigger: button });
          });
          const marker = new window.maplibregl.Marker({ element: button, anchor: 'center' })
            .setLngLat(location.geometry.coordinates).addTo(runtime.map);
          entry = { marker, button };
          runtime.regionalLabels.set(key, entry);
        }
        entry.button.classList.toggle('is-selected', selected === record.id);
        entry.button.setAttribute('aria-pressed', String(selected === record.id));
      }
    }
  }
  for (const [key, entry] of runtime.regionalLabels) {
    if (wanted.has(key)) continue;
    entry.marker.remove();
    runtime.regionalLabels.delete(key);
  }
}

function renderFocusRegionalContexts(record) {
  const container = document.querySelector('#focus-regional-context');
  if (!container) return;
  const contexts = regionalContexts(record?.id);
  container.hidden = !contexts.length;
  // Preserve keyboard focus on a navigation control across detail/source refreshes.
  const activeView = container.contains(document.activeElement)
    ? document.activeElement.dataset.regionalViewId : null;
  container.replaceChildren();
  if (!contexts.length) return;
  const locale = regionalContextLocale();
  applyContentLanguage(container, locale);
  const heading = document.createElement('h4');
  heading.textContent = locale === 'de' ? 'Öffentlicher Regions- oder Netzwerkbezug' : 'Public regional or network context';
  container.append(heading);
  for (const context of contexts) {
    const label = document.createElement('strong');
    label.textContent = regionalContextCaption(context);
    const note = document.createElement('p');
    note.textContent = context.public_notes[locale];
    container.append(label, note);
    if (!(context.navigation_views ?? []).length) continue;
    const hint = document.createElement('p');
    hint.textContent = locale === 'de'
      ? 'Kartenausschnitte zur Orientierung (keine Commons-Standorte oder Gebietsgrenzen):'
      : 'Map views for orientation (not Commons locations or territory boundaries):';
    const list = document.createElement('ul');
    for (const view of context.navigation_views) {
      const item = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'quiet-button regional-context-view';
      button.dataset.regionalViewId = view.id;
      button.textContent = view.labels[locale];
      button.addEventListener('click', () => {
        if (runtime.state.project !== record.id) return;
        performSpatialNavigation(record.id, view.id);
        writeHistory('push');
      });
      const source = document.createElement('a');
      source.href = view.source_url;
      source.rel = 'external noreferrer';
      source.textContent = view.source_label;
      source.title = view.license;
      item.append(button, document.createTextNode(' · '), source);
      list.append(item);
    }
    container.append(hint, list);
  }
  if (activeView) container.querySelector('[data-regional-view-id="' + CSS.escape(activeView) + '"]')?.focus({ preventScroll: true });
}


function contentDirection(locale) {
  return String(locale ?? '').toLowerCase() === 'en' ? 'ltr' : 'auto';
}

function applyContentLanguage(element, locale, { originalText = false } = {}) {
  if (typeof locale === 'string' && locale.trim()) {
    element.setAttribute('lang', locale);
    element.setAttribute('dir', contentDirection(locale));
  } else {
    element.removeAttribute('lang');
    if (originalText) element.setAttribute('dir', 'auto');
    else element.removeAttribute('dir');
  }
}

function applyTitleLanguage(element, record) {
  applyContentLanguage(element, record?._title_locale ?? null, { originalText: true });
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const LOCAL_FALLBACK_STYLE = Object.freeze({ version: 8, sources: {}, layers: [{ id: 'commonworld-fallback', type: 'background', paint: { 'background-color': '#0d2426' } }] });
const PRESENTATION_STORAGE_KEY = 'commonworld.presentation';
const PUBLIC_MAP_SOURCE_ID = 'commonworld-public-representations';
const COUNTRY_HIT_SOURCE_ID = 'commonworld-country-navigation';
const COUNTRY_HIT_LAYER_ID = 'commonworld-country-navigation-hit';
const COUNTRY_BOUNDARIES_URL = './assets/map/commonworld-country-boundaries.geojson?v=24bc868e02f1';
const PUBLIC_MAP_INTERACTIVE_LAYER_IDS = Object.freeze(['commonworld-public-extents', 'commonworld-site-anchor-hit-targets', 'commonworld-practice-anchors', 'commonworld-organization-anchors']);

const COMMONS_TYPE_COLORS = [
  'match', ['get', 'commons_type'],
  ...COMMONS_TYPE_VALUES.flatMap((type) => [type, COMMONS_TYPE_COLOR_TOKENS[type]]),
  COMMONS_TYPE_COLOR_TOKENS.other,
];


const ACTION_LINK_TYPES = new Set(['visit', 'use', 'borrow', 'learn', 'contribute', 'volunteer', 'donate', 'contact', 'replicate']);
const INTENT_FILTER_NAMES = Object.freeze(['commons_type', 'presence', 'action', 'language', 'access', 'freshness', 'curation']);
const DIGITAL_IDENTITY_DOM_LIMIT = 48;
const TEXT_IDENTITY_DOM_LIMIT = 48;
const DISCOVERY_RESULT_PREVIEW_LIMIT = 50;
const CATALOG_SHARD_CACHE_LIMIT = 8;
const CATALOG_DETAIL_CACHE_LIMIT = 1;
const MAX_MAP_PIXEL_RATIO = 2;
const SPHERE_RING_RESUME_DELAY_MS = 500;
const RELEASE_NAVIGATION_EVENT = 'commonworld:release-navigation';
const RELEASE_CHECK_REQUEST_EVENT = 'commonworld:release-check-request';
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const compactSphereViewport = window.matchMedia('(max-width: 48rem)');

// On a small viewport the historic desktop zoom clips the digital sphere
// before visitors can discover its five rings. Keep explicitly shared camera
// URLs untouched and use the smallest drag-stable default framing.
function responsiveOverviewCamera() {
  const shortSide = Math.max(1, Math.min(window.innerWidth, window.innerHeight));
  const zoom = compactSphereViewport.matches
    ? Math.min(DEFAULT_CAMERA.zoom, Math.max(0.9, 0.9 + Math.log2(shortSide / 390)))
    : DEFAULT_CAMERA.zoom;
  return { ...DEFAULT_CAMERA, zoom: Number(zoom.toFixed(2)) };
}
const elements = {
  body: document.body,
  skipLink: document.querySelector('.skip-link'),
  topbar: document.querySelector('.topbar'),
  globeSurface: document.querySelector('#globe-surface'),
  textView: document.querySelector('#text-view'),
  textCount: document.querySelector('#text-count'),
  textEmpty: document.querySelector('#text-empty'),
  textLayerBreadcrumb: document.querySelector('#text-layer-breadcrumb'),
  textLayerCurrent: document.querySelector('#text-layer-current'),
  textLayerButtons: document.querySelector('#text-layer-buttons'),
  textShowMore: document.querySelector('#text-show-more'),
  stage: document.querySelector('.globe-stage'),
  map: document.querySelector('#map'),
  mapStatus: document.querySelector('#map-status'),
  globeResults: document.querySelector('#globe-results'),
  semanticLevel: document.querySelector('#semantic-level'),
  semanticSummary: document.querySelector('#semantic-summary'),
  semanticBreadcrumbAccessible: document.querySelector('#semantic-breadcrumb-accessible'),
  sphere: document.querySelector('#digital-sphere'),
  sphereRings: document.querySelector('#sphere-rings'),
  sphereRingAccessibleSummary: document.querySelector('#sphere-ring-accessible-summary'),
  sphereEdge: document.querySelector('#sphere-edge-control'),
  sphereFocus: document.querySelector('.sphere-edge-focus'),
  layerStack: document.querySelector('#layer-stack-visual'),
  layerToggle: document.querySelector('#layer-view-button'),
  layerPanel: document.querySelector('#layer-panel'),
  layerClose: document.querySelector('#layer-close'),
  layerSearchToggle: document.querySelector('#layer-search-toggle'),
  layerDiscovery: document.querySelector('#layer-discovery'),
  layerSearch: document.querySelector('#layer-search'),
  layerBreadcrumb: document.querySelector('#layer-breadcrumb'),
  layerCurrent: document.querySelector('#layer-current'),
  layerButtons: document.querySelector('#layer-buttons'),
  layerProjectStatus: document.querySelector('#layer-project-status'),
  layerProjects: document.querySelector('#layer-projects'),
  layerDeck: document.querySelector('#layer-track-deck'),
  orientationBar: document.querySelector('.orientation-bar'),
  globeReset: document.querySelector('#globe-reset'),
  search: document.querySelector('#commons-search'),
  searchClear: document.querySelector('#search-clear'),
  filterToggle: document.querySelector('#filter-toggle'),
  filterToggleCount: document.querySelector('#filter-toggle-count'),
  discoverySort: document.querySelector('#discovery-sort'),
  discoverySortNote: document.querySelector('#discovery-sort-note'),
  filterSectionsToggle: document.querySelector('#filter-sections-toggle'),
  filterSections: document.querySelector('#filter-sections'),
  activeFilterChips: document.querySelector('#active-filter-chips'),
  filterCountry: document.querySelector('#filter-country'),
  filterNearbyRadius: document.querySelector('#filter-nearby-radius'),
  spatialDestinationSearch: document.querySelector('#spatial-destination-search'),
  spatialDestinationResults: document.querySelector('#spatial-destination-results'),
  useCurrentLocation: document.querySelector('#use-current-location'),
  geolocationStatus: document.querySelector('#geolocation-status'),
  countryNavigationContext: document.querySelector('#country-navigation-context'),
  countryNavigationName: document.querySelector('#country-navigation-name'),
  countryFilterAction: document.querySelector('#country-filter-action'),
  countryNavigationClose: document.querySelector('#country-navigation-close'),
  discoveryPanel: document.querySelector('#discovery-panel'),
  discoveryClose: document.querySelector('#discovery-close'),
  discoveryCount: document.querySelector('#discovery-count'),
  discoveryEmpty: document.querySelector('#discovery-empty'),
  discoveryList: document.querySelector('#discovery-list'),
  discoveryShowText: document.querySelector('#discovery-show-text'),
  filterClear: document.querySelector('#filter-clear'),
  filterSelects: [...document.querySelectorAll('[data-intent-filter]')],
  discoveryOpenButtons: [...document.querySelectorAll('[data-open-discovery]')],
  settingsToggle: document.querySelector('#settings-toggle'),
  settingsPanel: document.querySelector('#settings-panel'),
  settingsClose: document.querySelector('#settings-close'),
  presentationButtons: [...document.querySelectorAll('[data-presentation-choice]')],
  focus: document.querySelector('#project-focus'),
  focusClose: document.querySelector('#focus-close'),
  focusTitle: document.querySelector('#focus-title'),
  focusSummary: document.querySelector('#focus-summary'),
  focusSelectionStatus: document.querySelector('#focus-selection-status'),
  focusCatalogDetailIntegrity: document.querySelector('#focus-catalog-detail-integrity'),
  focusCatalogDetailStatus: document.querySelector('#focus-catalog-detail-status'),
  focusCatalogDetailRetry: document.querySelector('#focus-catalog-detail-retry'),
  focusPresence: document.querySelector('#focus-presence'),
  focusThemes: document.querySelector('#focus-themes'),
  focusActions: document.querySelector('#focus-actions'),
  focusLocations: document.querySelector('#focus-locations'),
  focusDigital: document.querySelector('#focus-digital'),
  focusRelations: document.querySelector('#focus-relations'),
  focusLinks: document.querySelector('#focus-links'),
  focusSources: document.querySelector('#focus-sources'),
  focusCuration: document.querySelector('#focus-curation'),
};

const FOCUS_OVERLAP_SELECTOR = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), summary, [role="button"], [tabindex]:not([tabindex="-1"])';
const FOCUS_OVERLAP_MIN_RATIO = 0.5;
const runtime = {
  map: null,
  regionalLabels: new Map(),
  records: [],
  recordsById: new Map(),
  canonicalRecordsById: new Map(),
  catalogPlatform: null,
  catalogPlatformState: 'idle',
  catalogShardLoads: createCatalogLoadCache(CATALOG_SHARD_CACHE_LIMIT),
  catalogDetailLoads: createCatalogLoadCache(CATALOG_DETAIL_CACHE_LIMIT),
  catalogDetailRecordsById: new Map(),
  catalogRecordShadowGeneration: 0,
  catalogShadowEnabled: true,
  catalogShadowWarnings: new Set(),
  catalogProjection: null,
  digitalTree: null,
  digitalTreeCache: new WeakMap(),
  searchIndex: null,
  searchAliasesById: new Map(),
  visibleRecordsCache: null,
  visibleDigitalViewCache: null,
  unfilteredPathRecordsCache: null,
  lastPublicMapData: null,
  publicMapUpdateCount: 0,
  countryBoundaries: null,
  lastCountryMapData: null,
  countryMapUpdateCount: 0,
  state: {
    camera: { ...DEFAULT_CAMERA },
    project: null,
    layer: null,
    digitalPath: DIGITAL_ROOT_PATH,
    view: 'globe',
    surface: 'globe',
    query: '',
    sort: 'auto',
    commons_type: null,
    presence: null,
    action: null,
    language: null,
    access: null,
    freshness: null,
    curation: null,
    country: null,
    nearbyOrigin: null,
    nearbyRadiusMeters: null,
  },
  countryEntries: new Map(),
  spatialDestinations: [],
  countryNavigationId: null,
  shareableCamera: { ...DEFAULT_CAMERA },
  privateCameraActive: false,
  privateCameraReleasePending: false,
  releaseNavigationDeferred: false,
  suppressNextCameraHistory: false,
  previousGlobeCamera: null,
  viewPhase: 'overview',
  cameraFlightGeneration: 0,
  cameraFlightCleanup: null,
  viewTransitionCleanup: null,
  layerPanelReady: false,
  layerReturnTarget: null,
  layerReturnFocusTimer: null,
  spherePointerStart: null,
  lastSpherePointerActivation: 0,
  applyingHistory: false,
  mapReady: false,
  mapRenderCount: 0,
  mapMoving: false,
  sphereRingPlaybackObserver: null,
  sphereRingResumeTimer: null,
  sphereRingResumeNotBefore: 0,
  mapGeometryLastAt: 0,
  mapGeometrySampleCount: 0,
  sphereGeometryEvaluationCount: 0,
  sphereGeometryDiagnosticPublishCount: 0,
  sphereMetrics: { globeDiameter: 0, globeViewportRatio: 0 },
  overlayRenderCount: 0,
  historyTimer: null,
  searchTimer: null,
  focusReturnTarget: null,
  layerPreviewProject: null,
  lastLayerProjectStatus: null,
  focusOverlapTargets: new Set(),
  focusOverlapFrame: null,
  focusOverlapMutationObserver: null,
  activeOverlay: null,
  settingsReturnTarget: null,
  discoveryReturnTarget: null,
  pendingSpatialProject: null,
  pendingRegionalView: null,
  pendingCountryNavigationId: null,
  pendingPrivateLocationOrigin: null,
  resizeObserver: null,
  orientationResizeObserver: null,
  mapDegraded: false,
  providerFallbackApplied: false,
  providerErrorLogged: false,
  laneResizeObserver: null,
  mapInteractionsBound: false,
  stageSize: null,
  sphereGeometryCommitCount: 0,
  publicMapInteractiveLayerIds: null,
  pointerHitTestFrame: null,
  pointerHitTestPoint: null,
  inputModality: null,
  pendingHierarchyFocusPath: null,
  hierarchyFocusTimer: null,
  presentationKey: null,
  identityPresentationLimit: DIGITAL_IDENTITY_DOM_LIMIT,
  textPresentationLimit: TEXT_IDENTITY_DOM_LIMIT,
};

function nonSerializedSpatialStateActive() {
  return Array.isArray(runtime.state.nearbyOrigin) && runtime.state.nearbyOrigin.length === 2;
}

function resumeDeferredReleaseCheck() {
  if (!runtime.releaseNavigationDeferred || nonSerializedSpatialStateActive()) return false;
  runtime.releaseNavigationDeferred = false;
  delete elements.stage.dataset.releaseNavigationDeferred;
  document.dispatchEvent(new Event(RELEASE_CHECK_REQUEST_EVENT));
  return true;
}

document.addEventListener(RELEASE_NAVIGATION_EVENT, (event) => {
  if (!nonSerializedSpatialStateActive()) return;
  event.preventDefault();
  runtime.releaseNavigationDeferred = true;
  elements.stage.dataset.releaseNavigationDeferred = 'spatial-filter';
});

function setStylePropertyIfChanged(element, name, value) {
  if (element.style.getPropertyValue(name) === value) return false;
  element.style.setProperty(name, value);
  return true;
}

function updateOrientationBarClearance() {
  const height = Math.ceil(elements.orientationBar?.getBoundingClientRect().height ?? 0);
  if (height > 0) setStylePropertyIfChanged(elements.stage, '--orientation-bar-height', `${height}px`);
}

function installOrientationBarClearanceTracking() {
  updateOrientationBarClearance();
  if (!('ResizeObserver' in window)) return;
  runtime.orientationResizeObserver?.disconnect();
  runtime.orientationResizeObserver = new ResizeObserver(updateOrientationBarClearance);
  runtime.orientationResizeObserver.observe(elements.orientationBar);
}

function setDatasetIfChanged(element, name, value) {
  const serialized = String(value);
  if (element.dataset[name] === serialized) return false;
  element.dataset[name] = serialized;
  return true;
}

function setAttributePresenceIfChanged(element, name, present) {
  if (element.hasAttribute(name) === present) return false;
  element.toggleAttribute(name, present);
  return true;
}

function currentStageSize() {
  if (runtime.stageSize?.width > 0 && runtime.stageSize?.height > 0) return runtime.stageSize;
  return {
    width: Math.max(1, elements.stage.clientWidth),
    height: Math.max(1, elements.stage.clientHeight),
  };
}

function setStageSizeIfChanged(width, height) {
  const next = { width: Math.max(1, width), height: Math.max(1, height) };
  const current = runtime.stageSize;
  if (current && Math.abs(current.width - next.width) < 0.25 && Math.abs(current.height - next.height) < 0.25) return false;
  runtime.stageSize = next;
  return true;
}

function setInputModality(modality) {
  const next = modality === 'keyboard' ? 'keyboard' : 'pointer';
  if (runtime.inputModality === next) return;
  runtime.inputModality = next;
  document.documentElement.dataset.inputModality = next;
  syncSphereKeyboardFocus();
}

function installInputModalityTracking() {
  const usePointerModality = () => setInputModality('pointer');
  const useKeyboardModality = (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    setInputModality('keyboard');
  };
  document.addEventListener('pointerdown', usePointerModality, { capture: true, passive: true });
  document.addEventListener('touchstart', usePointerModality, { capture: true, passive: true });
  document.addEventListener('mousedown', usePointerModality, { capture: true, passive: true });
  document.addEventListener('keydown', useKeyboardModality, true);
  setInputModality(window.matchMedia('(pointer: coarse)').matches ? 'pointer' : 'keyboard');
}

function setStatus(message, state = 'loading') {
  elements.stage.dataset.runtimeState = state;
  elements.mapStatus.textContent = message;
}

function refreshStatus() {
  const failures = [];
  if (runtime.mapDegraded) failures.push(t('map_degraded', 'Die Basiskarte ist vorübergehend nicht erreichbar; Globuszustand und Textansicht bleiben verfügbar.'));
  if (failures.length) {
    setStatus(failures.join(' '), 'degraded');
  } else if (runtime.mapReady) {
    setStatus(t('globe_ready', 'Globus bereit. Ziehen zum Drehen, Pinch oder Tasten zum Zoomen.'), 'ready');
  } else {
    setStatus(t('globe_loading', 'Globus wird geladen. Die Textansicht bleibt verfügbar.'), 'loading');
  }
}

function storedPresentation() {
  try {
    return localStorage.getItem(PRESENTATION_STORAGE_KEY) === 'text' ? 'text' : 'globe';
  } catch {
    return 'globe';
  }
}

function persistPresentation(surface) {
  try {
    localStorage.setItem(PRESENTATION_STORAGE_KEY, surface);
  } catch {
    // Private browsing or a storage policy may reject local persistence.
  }
}

function validateRecords(records) {
  if (!Array.isArray(records) || records.length === 0) throw new Error('Der Katalog enthält keine Einträge.');
  const ids = new Set();
  for (const record of records) {
    if (!record || typeof record.id !== 'string' || ids.has(record.id)) throw new Error('Ungültige oder doppelte CommonProject-ID.');
    if (record.schema_version !== 4) throw new Error(`CommonProject ${record.id} verwendet nicht Schema v4.`);
    if (Object.prototype.hasOwnProperty.call(record, 'kind')) throw new Error(`CommonProject ${record.id} enthält das entfernte Feld kind.`);
    const locations = record?.presence?.geographic;
    if (!Array.isArray(locations)) throw new Error(`CommonProject ${record.id} besitzt keine gültige Ortsliste.`);
    const isDigital = hasDigitalPresence(record);
    const hasClaimedPresence = locations.length > 0 || isDigital;
    if (!hasClaimedPresence) throw new Error(`CommonProject ${record.id} besitzt keine belegte Präsenz.`);
    for (const location of locations) {
      if (!location || !['exact', 'approximate', 'hidden'].includes(location.mode)) throw new Error(`CommonProject ${record.id} besitzt einen ungültigen Ortsmodus.`);
      if (location.mode === 'hidden') {
        if ('geometry' in location || 'uncertainty_meters_min' in location) throw new Error(`Verborgener Ort ${location.id} darf keine Geometrie oder Ersatzgenauigkeit enthalten.`);
        continue;
      }
      if (!publicGeographicRepresentationKind(location)) throw new Error(`Öffentlicher Ort ${location.id} besitzt keine gültige kartierbare Geometrie.`);
    }
    ids.add(record.id);
  }
  return records;
}

function bootstrapRecords() {
  const canonical = validateRecords(BOOTSTRAP_RECORDS);
  runtime.canonicalRecordsById = new Map(canonical.map((record) => [record.id, record]));
  runtime.catalogShadowEnabled = true;
  const localized = localizeCatalogRecords(canonical, LOCALE);
  runtime.searchAliasesById = localized.searchAliasesById;
  return localized.records;
}

function sortedUniqueStrings(values) {
  return [...new Set(Array.isArray(values) ? values : [])].sort();
}

function canonicalComparisonValue(value) {
  if (Array.isArray(value)) return value.map(canonicalComparisonValue);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonicalComparisonValue(value[key])]));
}

function stableComparisonJson(value) {
  return JSON.stringify(canonicalComparisonValue(value));
}

function normalizedCompactGeographic(locations) {
  return (Array.isArray(locations) ? locations : [])
    .filter((location) => location?.mode !== 'hidden' && location?.geometry)
    .map((location) => ({ mode: location.mode, geometry: location.geometry }))
    .sort((left, right) => stableComparisonJson(left).localeCompare(stableComparisonJson(right)));
}

function compactProjectionFromCanonical(record) {
  return {
    id: record.id,
    title: record.title,
    themes: sortedUniqueStrings(record.themes),
    actions: sortedUniqueStrings(record.actions),
    languages: sortedUniqueStrings(record.languages?.codes),
    access: record.access?.type ?? null,
    presence: {
      geographic: normalizedCompactGeographic(record.presence?.geographic),
      digital: record.presence?.digital?.available === true,
    },
    activity: record.activity?.status ?? 'unknown',
  };
}

function normalizedCompactShardRecord(record) {
  return {
    id: record.id,
    title: record.title,
    themes: sortedUniqueStrings(record.themes),
    actions: sortedUniqueStrings(record.actions),
    languages: sortedUniqueStrings(record.languages),
    access: record.access ?? null,
    presence: {
      geographic: normalizedCompactGeographic(record.presence?.geographic),
      digital: record.presence?.digital === true,
    },
    activity: record.activity ?? 'unknown',
  };
}

function setCatalogRecordShadowState(state, { identifier = null, key = null } = {}) {
  setDatasetIfChanged(elements.stage, 'catalogRecordShadow', state);
  if (identifier) setDatasetIfChanged(elements.stage, 'catalogRecordShadowId', identifier);
  else delete elements.stage.dataset.catalogRecordShadowId;
  if (key) setDatasetIfChanged(elements.stage, 'catalogRecordShadowShard', key);
  else delete elements.stage.dataset.catalogRecordShadowShard;
}

function catalogDetailStatusPresentation() {
  const state = elements.stage.dataset.catalogDetailShadow ?? 'idle';
  const identifier = elements.stage.dataset.catalogDetailShadowId ?? null;
  if (!identifier || identifier !== runtime.state.project || state === 'idle') {
    return { hidden: true, message: '', retry: false, running: false };
  }
  if (state === 'loading') {
    return { hidden: false, message: t('catalog_detail_loading', 'Katalogdetails werden für diese Generation geprüft.'), retry: false, running: false };
  }
  if (state === 'retrying') {
    return { hidden: false, message: t('catalog_detail_retrying', 'Katalogdetails werden erneut geprüft.'), retry: false, running: true };
  }
  if (state === 'ready') {
    return { hidden: false, message: t('catalog_detail_ready', 'Katalogdetails dieser Generation sind integritätsgeprüft.'), retry: false, running: false };
  }
  if (state === 'mismatch') {
    return { hidden: false, message: t('catalog_detail_mismatch', 'Die geprüften Katalogdetails weichen vom eingebetteten Datensatz ab. Die eingebetteten Details bleiben aktiv.'), retry: true, running: false };
  }
  return { hidden: false, message: t('catalog_detail_degraded', 'Die geprüften Katalogdetails sind derzeit nicht erreichbar. Die eingebetteten Details bleiben verfügbar.'), retry: true, running: false };
}

function applyCatalogDetailStatus(container, status, retry) {
  if (!container || !status || !retry) return;
  const presentation = catalogDetailStatusPresentation();
  container.hidden = presentation.hidden;
  const message = presentation.hidden ? '' : presentation.message;
  if (status.textContent !== message) status.textContent = message;
  const retryHadFocus = document.activeElement === retry;
  retry.hidden = !presentation.retry;
  retry.disabled = presentation.running;
  retry.textContent = t('catalog_detail_retry', 'Erneut prüfen');
  if (retryHadFocus && retry.hidden) {
    const focusTarget = container.closest('#project-focus') ?? elements.layerProjects;
    if (focusTarget === elements.layerProjects && !focusTarget.hasAttribute('tabindex')) focusTarget.tabIndex = -1;
    queueMicrotask(() => {
      if (focusTarget?.isConnected && !focusTarget.hidden && !focusTarget.closest('[hidden], [inert], [aria-hidden="true"]')) {
        focusTarget.focus({ preventScroll: true });
      }
    });
  }
}

function syncCatalogDetailShadowPresentation() {
  applyCatalogDetailStatus(
    elements.focusCatalogDetailIntegrity,
    elements.focusCatalogDetailStatus,
    elements.focusCatalogDetailRetry,
  );
  const layerIntegrity = elements.layerProjects.querySelector('[data-catalog-detail-integrity]');
  applyCatalogDetailStatus(
    layerIntegrity,
    layerIntegrity?.querySelector('[data-catalog-detail-status]'),
    layerIntegrity?.querySelector('[data-catalog-detail-retry]'),
  );
}

function setCatalogDetailShadowState(state, { identifier = null, key = null, detailUrl = null } = {}) {
  setDatasetIfChanged(elements.stage, 'catalogDetailShadow', state);
  if (identifier) setDatasetIfChanged(elements.stage, 'catalogDetailShadowId', identifier);
  else delete elements.stage.dataset.catalogDetailShadowId;
  if (key) setDatasetIfChanged(elements.stage, 'catalogDetailShadowShard', key);
  else delete elements.stage.dataset.catalogDetailShadowShard;
  if (detailUrl) setDatasetIfChanged(elements.stage, 'catalogDetailShadowUrl', detailUrl);
  else delete elements.stage.dataset.catalogDetailShadowUrl;
  if (state === 'degraded' || state === 'mismatch') setDatasetIfChanged(elements.stage, 'catalogDetailRetry', 'available');
  else if (state === 'retrying') setDatasetIfChanged(elements.stage, 'catalogDetailRetry', 'running');
  else delete elements.stage.dataset.catalogDetailRetry;
  syncCatalogDetailShadowPresentation();
}

function warnCatalogShadowOnce(code, message, error = null) {
  if (runtime.catalogShadowWarnings.has(code)) return;
  runtime.catalogShadowWarnings.add(code);
  if (error) console.warn(message, error);
  else console.warn(message);
}

function loadCatalogShardOnce(key) {
  const platform = runtime.catalogPlatform;
  if (!platform) throw new Error('catalog platform is not ready');
  const cacheKey = `${platform.manifest.generation}:${key}`;
  return runtime.catalogShardLoads.load(cacheKey, () => loadCatalogShard(platform, key));
}

function loadCatalogDetailOnce(compactRecord) {
  const platform = runtime.catalogPlatform;
  if (!platform) throw new Error('catalog platform is not ready');
  const cacheKey = `${platform.manifest.generation}:${compactRecord.id}:${compactRecord.detail.sha256}`;
  return runtime.catalogDetailLoads.load(cacheKey, () => loadCatalogDetail(platform, compactRecord));
}

function verifiedCatalogDetailRecord(identifier) {
  const cached = runtime.catalogDetailRecordsById.get(identifier);
  const generation = runtime.catalogPlatform?.manifest?.generation ?? null;
  return cached?.generation === generation ? cached.record : null;
}

function focusSourceLinks(record) {
  const detailRecord = verifiedCatalogDetailRecord(record?.id);
  if (!detailRecord) return record?.provenance?.sources ?? [];
  const localizedDetail = localizeCatalogRecords([detailRecord], LOCALE).records[0];
  return localizedDetail?.provenance?.sources ?? record?.provenance?.sources ?? [];
}

function retryCatalogDetailShadow(identifier = runtime.state.project) {
  if (!identifier || identifier !== runtime.state.project || !runtime.catalogShadowEnabled) return;
  setCatalogDetailShadowState('retrying', { identifier });
  void observeCatalogPlatform({ retryIdentifier: identifier, forceRefresh: true });
}

async function observeCatalogRecordShadow(identifier = runtime.state.project, { retrying = false } = {}) {
  const observation = ++runtime.catalogRecordShadowGeneration;
  if (!runtime.catalogShadowEnabled || !identifier) {
    runtime.catalogDetailRecordsById.clear();
    setCatalogRecordShadowState('idle');
    setCatalogDetailShadowState('idle');
    return;
  }
  // Only the current focus identity needs a full verified record. The bounded
  // load cache may retain transport work, but decoded canonical detail must not
  // accumulate as users browse a growing catalogue.
  runtime.catalogDetailRecordsById.clear();
  setCatalogRecordShadowState('loading', { identifier });
  setCatalogDetailShadowState(retrying ? 'retrying' : 'loading', { identifier });
  if (runtime.catalogPlatformState === 'degraded') {
    setCatalogRecordShadowState('degraded', { identifier });
    setCatalogDetailShadowState('degraded', { identifier });
    return;
  }
  if (!runtime.catalogPlatform) return;
  let key = null;
  let shardReady = false;
  try {
    key = await shardKeyForIdentity(identifier);
    if (observation !== runtime.catalogRecordShadowGeneration || runtime.state.project !== identifier) return;
    setCatalogRecordShadowState('loading', { identifier, key });
    const shard = await loadCatalogShardOnce(key);
    if (observation !== runtime.catalogRecordShadowGeneration || runtime.state.project !== identifier) return;
    const matches = shard.records.filter((record) => record.id === identifier);
    const canonical = runtime.canonicalRecordsById.get(identifier);
    const compactParity = matches.length === 1
      && canonical
      && stableComparisonJson(normalizedCompactShardRecord(matches[0])) === stableComparisonJson(compactProjectionFromCanonical(canonical));
    if (!compactParity) {
      setCatalogRecordShadowState('mismatch', { identifier, key });
      setCatalogDetailShadowState('mismatch', { identifier, key });
      warnCatalogShadowOnce(
        `${runtime.catalogPlatform.manifest.generation}:${identifier}:compact-mismatch`,
        `Commonworld catalog shard parity mismatch for ${identifier}; compact bootstrap remains active`,
      );
      return;
    }
    shardReady = true;
    setCatalogRecordShadowState('ready', { identifier, key });
    setCatalogDetailShadowState('loading', { identifier, key });
    const detail = await loadCatalogDetailOnce(matches[0]);
    if (observation !== runtime.catalogRecordShadowGeneration || runtime.state.project !== identifier) return;
    const detailParity = detail.identity === identifier
      && canonical
      && stableComparisonJson(compactProjectionFromCanonical(detail.record))
        === stableComparisonJson(compactProjectionFromCanonical(canonical));
    if (detailParity) {
      runtime.catalogDetailRecordsById.set(identifier, {
        generation: runtime.catalogPlatform.manifest.generation,
        record: detail.record,
      });
      setCatalogDetailShadowState('ready', { identifier, key, detailUrl: detail.detailUrl });
      updateFocusPanel();
      return;
    }
    setCatalogDetailShadowState('mismatch', { identifier, key, detailUrl: detail.detailUrl });
    warnCatalogShadowOnce(
      `${runtime.catalogPlatform.manifest.generation}:${identifier}:detail-mismatch`,
      `Commonworld catalog detail parity mismatch for ${identifier}; compact bootstrap remains active`,
    );
  } catch (error) {
    if (observation !== runtime.catalogRecordShadowGeneration || runtime.state.project !== identifier) return;
    if (!shardReady) setCatalogRecordShadowState('degraded', { identifier, key });
    setCatalogDetailShadowState('degraded', { identifier, key });
    warnCatalogShadowOnce(
      `${runtime.catalogPlatform?.manifest?.generation ?? 'unavailable'}:${identifier}:${shardReady ? 'detail' : 'shard'}-degraded`,
      `Commonworld catalog ${shardReady ? 'detail' : 'shard'} unavailable for ${identifier}; compact bootstrap remains active`,
      error,
    );
  }
}

function installRecords(records) {
  runtime.records = records;
  runtime.catalogProjection = prepareCatalogProjection(records);
  runtime.digitalTree = buildDigitalPresentationTree(records, { locale: LOCALE });
  runtime.digitalTreeCache = new WeakMap();
  runtime.searchIndex = prepareIntentSearchIndex(records, { searchAliasesById: contextSearchAliases(runtime.searchAliasesById) });
  runtime.recordsById = runtime.catalogProjection.recordsById;
  elements.stage.dataset.searchIndexedRecords = String(runtime.searchIndex.indexedRecordCount);
  elements.stage.dataset.searchIndexedTerms = String(runtime.searchIndex.indexedTermCount);
  elements.stage.dataset.catalogDelivery = 'build-bound-bootstrap';
  runtime.visibleRecordsCache = null;
  runtime.visibleDigitalViewCache = null;
  runtime.unfilteredPathRecordsCache = null;
  runtime.lastPublicMapData = null;
  runtime.publicMapUpdateCount = 0;
  runtime.presentationKey = null;
  if (runtime.countryEntries.size) rebuildSpatialDestinationIndex();
}

function refreshRuntimeLocalization() {
  const canonical = [...runtime.canonicalRecordsById.values()];
  if (canonical.length === 0) return;
  const localized = localizeCatalogRecords(canonical, LOCALE);
  runtime.searchAliasesById = localized.searchAliasesById;
  installRecords(localized.records);
  document.querySelector('#catalog')?.replaceChildren();
  renderMapLegend();
  renderSphere();
  renderLayerStack();
  renderDiscoveryState();
  refreshStatus();
}

function createSvgElement(name, attributes = {}) {
  const element = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
  return element;
}

function recordsForNode(node) {
  return (node?.identityIds ?? []).map((identifier) => runtime.recordsById.get(identifier)).filter(Boolean);
}

function currentDigitalPath() {
  return runtime.state.digitalPath ?? DIGITAL_ROOT_PATH;
}

function setCurrentDigitalPathDataset() {
  elements.stage.dataset.digitalPath = serializeDigitalPath(currentDigitalPath());
}

function digitalPathFiltered() {
  return serializeDigitalPath(currentDigitalPath()) !== serializeDigitalPath(DIGITAL_ROOT_PATH);
}

function treeForRecords(records = runtime.records) {
  if (records === runtime.records && runtime.digitalTree) return runtime.digitalTree;
  const cached = runtime.digitalTreeCache.get(records);
  if (cached) return cached;
  const tree = buildDigitalPresentationTree(records, { locale: LOCALE });
  runtime.digitalTreeCache.set(records, tree);
  return tree;
}

function unfilteredPathRecords() {
  const key = discoveryCacheKey();
  if (runtime.unfilteredPathRecordsCache?.key === key) return runtime.unfilteredPathRecordsCache.records;
  const state = filterStateForRecords({ layer: null, digitalPath: DIGITAL_ROOT_PATH });
  const records = state ? filterRecords(runtime.records, state) : [];
  runtime.unfilteredPathRecordsCache = { key, records };
  return records;
}

function syncPresentationBudgets() {
  const key = discoveryCacheKey();
  if (runtime.presentationKey === key) return;
  runtime.presentationKey = key;
  runtime.identityPresentationLimit = DIGITAL_IDENTITY_DOM_LIMIT;
  runtime.textPresentationLimit = TEXT_IDENTITY_DOM_LIMIT;
  runtime.visibleDigitalViewCache = null;
}

function visibleDigitalView(records = visibleRecords()) {
  syncPresentationBudgets();
  const cacheable = records === runtime.visibleRecordsCache?.records;
  const key = `${discoveryCacheKey()}\u001f${runtime.identityPresentationLimit}`;
  if (cacheable && runtime.visibleDigitalViewCache?.key === key) return runtime.visibleDigitalViewCache.view;
  const view = visibleDigitalNodes(treeForRecords(records), currentDigitalPath(), { identityLimit: runtime.identityPresentationLimit });
  if (cacheable) runtime.visibleDigitalViewCache = { key, view };
  return view;
}

function appendRingSequence(textPath, assignments, { prefix = '' } = {}) {
  if (prefix) {
    const label = createSvgElement('tspan', { class: 'sphere-ring-label' });
    label.textContent = `  ${prefix}  `;
    textPath.append(label);
  }
  for (const assignment of assignments) {
    const name = createSvgElement('tspan', {
      class: 'sphere-ring-name',
      'data-commonproject-id': assignment.id,
      'data-visible-label': assignment.visibleText,
    });
    name.textContent = `\u00A0\u00A0${assignment.visibleText}`;
    applyContentLanguage(name, assignment.contentLocale, { originalText: !assignment.contentLocale });
    textPath.append(name);
  }
}


function appendSphereRingBundleLabels(textPath, children, childAssignmentById, totalChildCount) {
  children.forEach((child, index) => {
    const assignment = childAssignmentById.get(`node:${child.id}`);
    if (!assignment) return;
    const label = createSvgElement('tspan', {
      class: 'sphere-ring-sublabel',
      'data-node-id': child.id,
      'data-bundle-index': String(index),
      'data-visible-label': assignment.visibleText,
    });
    label.textContent = ` · ${assignment.visibleText}`;
    textPath.append(label);
  });
  if (totalChildCount > 0) {
    const overflow = createSvgElement('tspan', {
      class: 'sphere-ring-overflow',
      'data-total-child-count': String(totalChildCount),
      'data-hidden': '',
    });
    textPath.append(overflow);
  }
}

function applySphereRingDetail(requestedDetailLevel = elements.sphere.dataset.ringDetailLevel || elements.sphere.dataset.detailLevel || 'names') {
  const detailLevel = compactSphereViewport.matches && requestedDetailLevel === 'names'
    ? 'compact'
    : requestedDetailLevel;
  elements.sphere.dataset.ringDetailLevel = detailLevel;
  const planes = [...elements.sphereRings.querySelectorAll('.sphere-ring-plane')];
  const primaryIndices = new Set(sphereRingPrimaryIndices(planes.length, detailLevel));
  planes.forEach((plane, index) => {
    plane.dataset.emphasis = primaryIndices.has(index) ? 'primary' : 'depth';
    const totalChildCount = Number.parseInt(plane.dataset.bundleTotalChildCount ?? '0', 10);
    const visibleChildCount = sphereRingBundleVisibleChildCount(totalChildCount, detailLevel);
    const overflowCount = Math.max(0, totalChildCount - visibleChildCount);
    plane.dataset.bundleVisibleChildCount = String(visibleChildCount);
    plane.dataset.bundleOverflowCount = String(overflowCount);
    const overflow = plane.querySelector('.sphere-ring-overflow');
    if (overflow) {
      overflow.textContent = overflowCount > 0 ? ` · +${overflowCount}` : '';
      overflow.toggleAttribute('data-hidden', overflowCount === 0);
    }
  });
}

function sphereRingOrbitPaused() {
  return elements.stage.dataset.mapMoving === 'true'
    || runtime.spherePointerStart !== null
    || elements.sphereEdge.matches(':focus');
}

function cancelSphereRingOrbitResume() {
  if (runtime.sphereRingResumeTimer === null) return;
  window.clearTimeout(runtime.sphereRingResumeTimer);
  runtime.sphereRingResumeTimer = null;
}

function applySphereRingOrbitPlayback(playbackRate) {
  for (const plane of elements.sphereRings.querySelectorAll('.sphere-ring-plane')) {
    const animation = plane.getAnimations().find((candidate) => candidate.animationName === 'sphere-ring-orbit');
    if (!animation) continue;
    // Chromium may leave updatePlaybackRate(0) pending for a frame after pause()
    // already reports playState="paused". Assign the rate synchronously so the
    // shared ring timeline cannot advance after the freeze signal.
    animation.playbackRate = playbackRate;
    if (playbackRate === 0) animation.pause();
    else animation.play();
  }
}

function syncSphereRingOrbitPlayback() {
  if (sphereRingOrbitPaused()) {
    cancelSphereRingOrbitResume();
    applySphereRingOrbitPlayback(0);
    return;
  }
  const resumeDelay = runtime.sphereRingResumeNotBefore - performance.now();
  if (resumeDelay > 0) {
    cancelSphereRingOrbitResume();
    runtime.sphereRingResumeTimer = window.setTimeout(() => {
      runtime.sphereRingResumeTimer = null;
      syncSphereRingOrbitPlayback();
    }, resumeDelay);
    return;
  }
  runtime.sphereRingResumeNotBefore = 0;
  delete elements.stage.dataset.ringResumePending;
  cancelSphereRingOrbitResume();
  applySphereRingOrbitPlayback(1);
}

function deferSphereRingOrbitResume() {
  runtime.sphereRingResumeNotBefore = performance.now() + SPHERE_RING_RESUME_DELAY_MS;
  elements.stage.dataset.ringResumePending = 'true';
  syncSphereRingOrbitPlayback();
}

function observeSphereRingOrbitPlayback() {
  if (runtime.sphereRingPlaybackObserver) return;
  runtime.sphereRingPlaybackObserver = new MutationObserver(() => {
    if (elements.stage.dataset.mapMoving === 'true') syncSphereRingOrbitPlayback();
    else deferSphereRingOrbitResume();
  });
  runtime.sphereRingPlaybackObserver.observe(elements.stage, {
    attributes: true,
    attributeFilter: ['data-map-moving'],
  });
}

function renderSphereRibbons(records = runtime.records) {
  const view = visibleDigitalView(records);
  const visibleBundles = sphereRingBundleProjection(view, { nodeLimit: 8, childLimit: SPHERE_RING_BUNDLE_CHILD_LIMIT })
    .filter(({ node }) => node.type !== 'diagnostic' || node.identityCount > 0);
  const visibleNodes = visibleBundles.map(({ node }) => node);
  const visibleRingSources = visibleNodes.map((node) => recordsForNode(node).slice(0, SPHERE_RING_IDENTITY_PREVIEW_LIMIT));
  const bundleDescriptors = visibleBundles.map(({ children, allChildren, totalChildCount }) => Object.freeze({
    children,
    accessibleChildLabels: Object.freeze(allChildren.map((child) => child.label)),
    totalChildCount,
    initialOverflowCount: Math.max(0, totalChildCount - children.length),
  }));
  const ringRecords = visibleRingSources.flat();
  const contentLocaleById = new Map(ringRecords.map((record) => [String(record.id), record._title_locale ?? null]));
  const globalAssignments = sphereRingLabelAssignments(ringRecords).map((assignment) => ({
    ...assignment,
    contentLocale: contentLocaleById.get(String(assignment.id)) ?? null,
  }));
  const assignmentById = new Map(globalAssignments.map((assignment) => [assignment.id, assignment]));
  const childAssignments = sphereRingLabelAssignments(bundleDescriptors.flatMap(({ children }) => children.map((child) => ({
    id: `node:${child.id}`,
    title: child.label,
  }))));
  const childAssignmentById = new Map(childAssignments.map((assignment) => [assignment.id, assignment]));
  elements.sphereRings.replaceChildren();
  visibleNodes.forEach((node, layerIndex) => {
    const source = visibleRingSources[layerIndex];
    const bundle = bundleDescriptors[layerIndex];
    const assignments = source.map((record) => assignmentById.get(String(record.id))).filter(Boolean);
    const plane = createSvgElement('g', {
      class: 'sphere-ring-plane',
      'data-node-id': node.id,
      'data-layer-id': node.id,
      'data-digital-path': node.pathKey,
      'data-ring-index': String(layerIndex),
      'data-bundle-child-count': String(bundle.children.length),
      'data-bundle-total-child-count': String(bundle.totalChildCount),
      'data-bundle-overflow-count': String(bundle.initialOverflowCount),
      'data-bundle-line-count': String(bundle.children.length + 1),
      'data-bundle-text-path-count': '1',
    });
    const guide = createSvgElement('use', {
      href: `#sphere-path-${layerIndex + 1}`,
      class: 'sphere-layer-guide sphere-bundle-main-ring',
      'data-node-id': node.id,
      'data-layer-id': node.id,
    });
    plane.append(guide);
    const bundleOffsets = sphereRingBundleScaleOffsets(bundle.children.length);
    bundle.children.forEach((child, childIndex) => {
      const scale = 1 + bundleOffsets[childIndex];
      const childGuide = createSvgElement('use', {
        href: `#sphere-path-${layerIndex + 1}`,
        class: 'sphere-layer-guide sphere-bundle-child-ring',
        'data-node-id': child.id,
        'data-parent-node-id': node.id,
        'data-layer-id': child.id,
        'data-bundle-index': String(childIndex),
        transform: `translate(320 320) scale(${scale.toFixed(4)}) translate(-320 -320)`,
      });
      plane.append(childGuide);
    });
    const orbitDuration = ringOrbitDuration(node.identityCount);
    plane.dataset.entryCount = String(node.identityCount);
    plane.dataset.identityCount = String(node.identityCount);
    plane.dataset.orbitDuration = String(orbitDuration);
    plane.style.setProperty('--ring-orbit-duration', `${orbitDuration}s`);
    plane.style.setProperty('--ring-orbit-direction', String(ringOrbitDirection(layerIndex)));
    plane.style.setProperty('--ring-orbit-start-angle', `${ringOrbitStartAngle(layerIndex)}deg`);
    const text = createSvgElement('text', {
      class: 'sphere-ring-text',
      'data-layer-id': node.id,
      'data-node-id': node.id,
      'data-digital-path': node.pathKey,
      'data-entry-count': String(source.length),
    });
    const textPath = createSvgElement('textPath', {
      href: `#sphere-path-${layerIndex + 1}`,
      startOffset: `${(layerIndex * 11 + 3) % 100}%`,
    });
    appendRingSequence(textPath, [], { prefix: `${node.label} · ${node.identityCount}` });
    appendSphereRingBundleLabels(textPath, bundle.children, childAssignmentById, bundle.totalChildCount);
    if (source.length) {
      appendRingSequence(textPath, assignments);
    } else {
      const placeholder = createSvgElement('tspan', { class: 'sphere-ring-placeholder' });
      placeholder.textContent = `  ${t('no_visible_entries', 'keine sichtbaren Einträge')}  `;
      textPath.append(placeholder);
    }
    text.append(textPath);
    text.toggleAttribute('data-empty', source.length === 0);
    plane.append(text);
    elements.sphereRings.append(plane);
  });

  const accessibleBundles = visibleNodes.map((node, index) => {
    const childLabels = bundleDescriptors[index].accessibleChildLabels;
    return childLabels.length ? `${node.label}: ${childLabels.join(', ')}` : node.label;
  });
  const bundleSummary = document.createElement('span');
  bundleSummary.textContent = t('visible_ring_bundles', 'Digitale Ringbündel: {bundles}.', { bundles: accessibleBundles.join('; ') });
  const accessibleAssignments = [...new Map(
    globalAssignments.filter(({ fullText }) => Boolean(fullText)).map((assignment) => [assignment.fullText, assignment]),
  ).values()];
  const nodes = [bundleSummary, document.createTextNode(' ')];
  if (accessibleAssignments.length) {
    const intro = document.createElement('span');
    intro.textContent = t('visible_ring_commons_intro', 'Sichtbare Commons in den digitalen Ringen:');
    nodes.push(intro, document.createTextNode(' '));
    const separator = DOCUMENT_DIRECTION === 'rtl' ? '، ' : ', ';
    accessibleAssignments.forEach((assignment, index) => {
      const title = document.createElement('span');
      title.className = 'sphere-ring-accessible-title';
      title.textContent = assignment.fullText;
      applyContentLanguage(title, assignment.contentLocale, { originalText: !assignment.contentLocale });
      nodes.push(title, document.createTextNode(index + 1 < accessibleAssignments.length ? separator : '.'));
    });
  } else {
    const empty = document.createElement('span');
    empty.textContent = t('visible_ring_commons_empty', 'In den digitalen Ringen sind derzeit keine Commons sichtbar.');
    nodes.push(empty);
  }
  elements.sphereRingAccessibleSummary.replaceChildren(...nodes);
  applySphereRingDetail();
  syncSphereRingOrbitPlayback();
  runtime.overlayRenderCount += 1;
  elements.stage.dataset.overlayRenders = String(runtime.overlayRenderCount);
}

function selectDigitalBundle(path) {
  setDigitalPath(path);
}

function selectDigitalProject(record, { trigger = document.activeElement } = {}) {
  selectProject(record.id, { trigger });
}

function createRibbonSegment(record) {
  const segment = document.createElement('button');
  segment.type = 'button';
  segment.className = 'digital-ribbon-item';
  segment.dataset.commonprojectId = record.id;
  segment.setAttribute('aria-controls', 'project-focus');
  const action = document.createElement('span');
  action.className = 'visually-hidden';
  action.id = `digital-ribbon-action-${record.id}`;
  action.textContent = t('show_project_details_short', 'Projektdetails anzeigen');
  const name = document.createElement('span');
  name.className = 'digital-ribbon-name';
  name.id = `digital-ribbon-name-${record.id}`;
  name.textContent = record.title;
  applyTitleLanguage(name, record);
  segment.setAttribute('aria-labelledby', `${action.id} ${name.id}`);
  segment.append(action, name);
  segment.addEventListener('click', () => selectDigitalProject(record, { trigger: segment }));
  return segment;
}


function isIdentityLevelView(view) {
  return Boolean(view?.current) && view.children.length > 0 && view.children.every((node) => node.type === 'identity');
}

function recordVisibleInCurrentSelection(record) {
  return Boolean(record)
    && visibleRecordIds().has(record.id)
    && projectMatchesDigitalState(record.id);
}

function identityRecordsForView(view = visibleDigitalView(), { includeSelected = true } = {}) {
  if (!isIdentityLevelView(view)) return [];
  const records = view.children.map((node) => runtime.recordsById.get(node.projectId)).filter(Boolean);
  const selected = includeSelected ? selectedProjectRecord() : null;
  if (recordVisibleInCurrentSelection(selected) && !records.some(({ id }) => id === selected.id)) records.push(selected);
  return records;
}

function usesInlineLayerProjectDetail(record, view = visibleDigitalView()) {
  if (!record || runtime.state.view !== 'layers') return false;
  return runtime.state.project !== record.id
    && isIdentityLevelView(view)
    && recordVisibleInCurrentSelection(record);
}

function relationLabelsForRecord(record) {
  return (runtime.catalogProjection?.relations ?? [])
    .filter(({ source_project_id }) => source_project_id === record.id)
    .map(({ relation_type, target_title }) => relation_type === 'chapter-of'
      ? t('relation_chapter_of', 'Teil von {title}', { title: target_title })
      : `${relation_type} · ${target_title}`);
}

function digitalPresenceText(record) {
  const digital = record?.presence?.digital;
  return digital?.available
    ? (digital.label ?? t('digital_presence_published', 'Digitale Präsenz veröffentlicht'))
    : t('digital_presence_none', 'Keine digitale Präsenz veröffentlicht.');
}

function curationStaleNoticeText(record) {
  const due = record?.curation?.next_review_at;
  const overdue = record?.curation?.state === 'stale'
    || (typeof due === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(due) && due < new Date().toISOString().slice(0, 10));
  return overdue
    ? t('curation_stale', 'Aktuelle redaktionelle Bestätigung ausstehend; Wiedervorlage {next}. Historische Angaben sind nicht erneut überprüft.', {
      next: bidiIsolateForLocale(due ?? t('open_date', 'offen'), LOCALE),
    })
    : '';
}

function curationTextForRecord(record) {
  return [
    recordActivityNotice(record, LOCALE),
    curationStaleNoticeText(record),
    t('curation_review', 'Redaktionell geprüft am {reviewed}; nächste Prüfung {next}.', {
      reviewed: bidiIsolateForLocale(record?.curation?.reviewed_at ?? t('unknown', 'unbekannt'), LOCALE),
      next: bidiIsolateForLocale(record?.curation?.next_review_at ?? t('open_date', 'offen'), LOCALE),
    }),
  ].filter(Boolean).join(' ');
}

function renderLayerProjectDetail() {
  runtime.layerPreviewProject = null;
  runtime.lastLayerProjectStatus = null;
  elements.layerProjects.replaceChildren();
  elements.layerProjects.hidden = true;
  elements.layerProjects.removeAttribute('data-commonproject-id');
  elements.layerProjects.removeAttribute('data-detail-mode');
  elements.layerProjects.removeAttribute('role');
  elements.layerProjects.removeAttribute('aria-labelledby');
  elements.layerProjectStatus.textContent = '';
}

function syncLaneOverflow(scroller) {
  const maximumScrollLeft = Math.max(0, scroller.scrollWidth - scroller.clientWidth);
  const overflowing = maximumScrollLeft > 2;
  scroller.toggleAttribute('data-overflowing', overflowing);
  scroller.toggleAttribute('data-at-start', !overflowing || scroller.scrollLeft <= 2);
  scroller.toggleAttribute('data-at-end', !overflowing || scroller.scrollLeft >= maximumScrollLeft - 2);
}

function updateLaneOverflow() {
  elements.layerDeck.querySelectorAll('.digital-lane-scroll').forEach(syncLaneOverflow);
}

function renderLayerDeck() {
  runtime.laneResizeObserver?.disconnect();
  runtime.laneResizeObserver = null;
  elements.layerDeck.replaceChildren();
  const view = visibleDigitalView();
  if (!view.current) {
    renderLayerProjectDetail(view);
    return;
  }
  const identityLevel = isIdentityLevelView(view);
  const laneNodes = identityLevel ? [view.current] : view.children.filter((node) => node.identityCount > 0 || node.type === 'identity');
  elements.layerDeck.style.setProperty('--lane-count', String(Math.max(1, laneNodes.length)));
  const visibleIdentityRecords = identityLevel
    ? identityRecordsForView(view)
    : null;
  for (const [index, node] of laneNodes.entries()) {
    const allRecords = visibleIdentityRecords ?? recordsForNode(node);
    const records = [...new Map(allRecords.map((record) => [record.id, record])).values()];
    const lane = document.createElement('section');
    lane.className = 'digital-lane';
    lane.dataset.layerId = node.id;
    lane.dataset.nodeId = node.id;
    lane.dataset.digitalPath = node.pathKey;
    lane.style.setProperty('--lane-index', String(index));
    lane.setAttribute('aria-label', `${node.label}, ${commonsCount(node.identityCount)}`);

    const focus = document.createElement(identityLevel ? 'header' : 'button');
    focus.className = 'digital-lane-focus';
    focus.dataset.layerId = node.id;
    focus.dataset.nodeId = node.id;
    focus.dataset.digitalPath = node.pathKey;
    if (identityLevel) {
      focus.classList.add('is-label');
    } else {
      focus.type = 'button';
      focus.setAttribute('aria-pressed', 'false');
      focus.setAttribute('aria-expanded', String(serializeDigitalPath(currentDigitalPath()) === node.pathKey));
      if (serializeDigitalPath(currentDigitalPath()) === node.pathKey) focus.setAttribute('aria-current', 'page');
      focus.addEventListener('click', () => selectDigitalBundle(node.path));
    }
    const focusLabel = document.createElement('span');
    focusLabel.textContent = node.label;
    const count = document.createElement('small');
    count.textContent = identityLevel && records.length < node.identityCount
      ? t('shown_of_commons', '{shown} von {total} Commons angezeigt', { shown: records.length, total: node.identityCount })
      : commonsCount(node.identityCount);
    focus.append(focusLabel, count);

    const scroller = document.createElement('div');
    scroller.className = 'digital-lane-scroll';
    scroller.dataset.layerId = node.id;
    scroller.dataset.nodeId = node.id;
    scroller.dataset.digitalPath = node.pathKey;
    scroller.tabIndex = 0;
    scroller.setAttribute('role', 'region');
    scroller.setAttribute('aria-label', t('horizontal_scroll', '{label} horizontal durchblättern', { label: node.label }));
    const content = document.createElement('div');
    content.className = 'digital-lane-content';
    for (const record of records) content.append(createRibbonSegment(record));
    scroller.addEventListener('scroll', () => syncLaneOverflow(scroller), { passive: true });
    scroller.append(content);
    if (identityLevel && records.length < node.identityCount) {
      const more = document.createElement('button');
      more.type = 'button';
      more.className = 'quiet-button identity-show-more';
      more.dataset.digitalPath = node.pathKey;
      const increment = Math.min(DIGITAL_IDENTITY_DOM_LIMIT, node.identityCount - records.length);
      more.textContent = t('show_more', 'Weitere {count} anzeigen', { count: increment });
      more.setAttribute('aria-label', t('show_more_in_bundle', 'Weitere {count} Commons in {label} anzeigen', { count: increment, label: node.label }));
      more.addEventListener('click', () => {
        runtime.identityPresentationLimit += DIGITAL_IDENTITY_DOM_LIMIT;
        renderDiscoveryState();
        queueMicrotask(() => {
          document.querySelector(`.identity-show-more[data-digital-path="${CSS.escape(node.pathKey)}"]`)?.focus({ preventScroll: true });
        });
      });
      content.append(more);
    }
    lane.append(focus, scroller);
    elements.layerDeck.append(lane);
  }
  renderLayerProjectDetail(view);
  if ('ResizeObserver' in window) {
    runtime.laneResizeObserver = new ResizeObserver(updateLaneOverflow);
    elements.layerDeck.querySelectorAll('.digital-lane-scroll').forEach((scroller) => runtime.laneResizeObserver.observe(scroller));
  }
  window.requestAnimationFrame(updateLaneOverflow);
}

function renderSphere() {
  renderSphereRibbons(runtime.records);
  renderLayerDeck();
}

function renderLayerStack() {
  elements.layerStack.replaceChildren();
}

function countryFeatureIdentifier(feature, index = 0) {
  const properties = feature?.properties ?? {};
  const candidates = [feature?.id, properties.ADM0_A3, properties.ISO_A3, properties.GU_A3, properties.SOV_A3];
  const stable = candidates.map((value) => String(value ?? '')).find((value) => /^[A-Za-z0-9_-]{1,16}$/.test(value));
  return stable ?? `country-${index}`;
}

function countryFeatureName(feature, identifier = '') {
  const properties = feature?.properties ?? {};
  return String(properties.NAME_EN ?? properties.NAME_LONG ?? properties.NAME ?? identifier);
}

function nearbyOriginForState() {
  return Array.isArray(runtime.state.nearbyOrigin)
    && runtime.state.nearbyOrigin.length === 2
    && runtime.state.nearbyOrigin.every(Number.isFinite)
    ? runtime.state.nearbyOrigin
    : null;
}

function activeNearbyFilter() {
  return Boolean(nearbyOriginForState())
    && Number.isFinite(runtime.state.nearbyRadiusMeters)
    && runtime.state.nearbyRadiusMeters >= 0;
}

function countryGeometryForState() {
  if (!runtime.state.country) return null;
  return runtime.countryEntries.get(runtime.state.country)?.feature?.geometry ?? null;
}

function filterStateForRecords(overrides = {}) {
  const countryGeometry = countryGeometryForState();
  if (runtime.state.country && !countryGeometry) return null;
  const nearbyActive = activeNearbyFilter();
  return {
    ...runtime.state,
    ...overrides,
    countryGeometry,
    nearbyOrigin: nearbyActive ? runtime.state.nearbyOrigin : null,
    nearbyRadiusMeters: nearbyActive ? runtime.state.nearbyRadiusMeters : null,
    searchIndex: runtime.searchIndex,
    locale: LOCALE,
  };
}

function discoveryCacheKey() {
  const nearbyOrigin = activeNearbyFilter() ? runtime.state.nearbyOrigin.join(',') : '';
  return [
    runtime.state.layer,
    serializeDigitalPath(currentDigitalPath()),
    runtime.state.query,
    ...INTENT_FILTER_NAMES.map((name) => runtime.state[name]),
    runtime.state.country,
    nearbyOrigin,
    activeNearbyFilter() ? runtime.state.nearbyRadiusMeters : '',
  ]
    .map((value) => value ?? '')
    .join('\u001f');
}

function visibleRecords() {
  const key = discoveryCacheKey();
  if (runtime.visibleRecordsCache?.key === key) return runtime.visibleRecordsCache.records;
  const state = filterStateForRecords();
  const records = state ? filterRecords(runtime.records, state) : [];
  runtime.visibleRecordsCache = { key, records, ids: new Set(records.map(({ id }) => id)) };
  runtime.visibleDigitalViewCache = null;
  return records;
}

function orderedVisibleRecords() {
  return sortRecords(visibleRecords(), filterStateForRecords());
}

function visibleRecordIds() {
  visibleRecords();
  return runtime.visibleRecordsCache?.ids ?? new Set();
}

function recordsMatchingQuery() {
  const state = filterStateForRecords({ layer: null, digitalPath: DIGITAL_ROOT_PATH });
  return state ? filterRecords(runtime.records, state) : [];
}

function hasIntentFilters() {
  return INTENT_FILTER_NAMES.some((name) => {
    const value = runtime.state[name];
    return Array.isArray(value) ? value.length > 0 : Boolean(value);
  });
}

function hasSpatialFilters() {
  return Boolean(runtime.state.country || activeNearbyFilter());
}

function currentPublicMapData() {
  if (!runtime.catalogProjection) return Object.freeze({ type: 'FeatureCollection', features: Object.freeze([]) });
  const filtering = Boolean(digitalPathFiltered() || normalizeQuery(runtime.state.query) || hasIntentFilters() || hasSpatialFilters());
  const visibleProjectIds = filtering ? visibleRecords().map(({ id }) => id) : null;
  return runtime.catalogProjection.publicMapFeatureCollection(visibleProjectIds);
}

function currentCountryMapData() {
  if (!runtime.catalogProjection || !runtime.countryBoundaries) {
    return Object.freeze({ type: 'FeatureCollection', features: Object.freeze([]) });
  }
  const filtering = Boolean(digitalPathFiltered() || normalizeQuery(runtime.state.query) || hasIntentFilters() || hasSpatialFilters());
  const visibleProjectIds = filtering ? visibleRecords().map(({ id }) => id) : null;
  return runtime.catalogProjection.countryCompositionFeatureCollection(runtime.countryBoundaries, visibleProjectIds);
}

function parseHexColor(value) {
  const match = /^#([0-9a-f]{6})$/i.exec(String(value ?? ''));
  if (!match) return [156, 163, 175, 255];
  const number = Number.parseInt(match[1], 16);
  return [(number >> 16) & 255, (number >> 8) & 255, number & 255, 255];
}

function publishCountryMapDiagnostics(data) {
  elements.stage.dataset.countryMapFeatures = String(data.features.length);
  elements.stage.dataset.countryMapIds = data.features
    .map(({ properties }) => properties.country_id)
    .filter(Boolean)
    .join(',');
  elements.stage.dataset.countryMapUpdates = String(runtime.countryMapUpdateCount);
}

function updateCountryMapData() {
  // Country boundaries support navigation only, not a territorial claim.
  if (!runtime.mapReady || !runtime.map || !runtime.countryBoundaries) return;
  const data = currentCountryMapData();
  if (runtime.lastCountryMapData !== data) {
    runtime.lastCountryMapData = data;
    runtime.countryMapUpdateCount += 1;
  }
  publishCountryMapDiagnostics(data);
}

function countryMapLayersMissing() {
  if (!runtime.countryBoundaries) return false;
  return !runtime.map?.getSource(COUNTRY_HIT_SOURCE_ID)
    || !runtime.map.getLayer(COUNTRY_HIT_LAYER_ID);
}

function firstSymbolLayerId() {
  return runtime.map?.getStyle()?.layers?.find(({ type }) => type === 'symbol')?.id;
}

function ensureCountryMapLayers() {
  if (!runtime.map || !runtime.map.isStyleLoaded() || !runtime.countryBoundaries) return;
  if (!runtime.map.getSource(COUNTRY_HIT_SOURCE_ID)) {
    runtime.map.addSource(COUNTRY_HIT_SOURCE_ID, { type: 'geojson', data: runtime.countryBoundaries });
  }
  if (!runtime.map.getLayer(COUNTRY_HIT_LAYER_ID)) {
    runtime.map.addLayer({
      id: COUNTRY_HIT_LAYER_ID,
      type: 'fill',
      source: COUNTRY_HIT_SOURCE_ID,
      minzoom: 0,
      maxzoom: 8,
      paint: {
        'fill-color': '#000000',
        'fill-opacity': 0.001,
      },
    }, firstSymbolLayerId());
  }
  orderPublicMapLayers();
  updateCountryMapData();
}

async function loadCountryBoundaries() {
  if (runtime.countryBoundaries) return runtime.countryBoundaries;
  const response = await fetch(COUNTRY_BOUNDARIES_URL, { cache: 'force-cache' });
  if (!response.ok) throw new Error(`Ländergrenzen konnten nicht geladen werden: HTTP ${response.status}`);
  const boundaries = await response.json();
  if (boundaries?.type !== 'FeatureCollection' || !Array.isArray(boundaries.features)) {
    throw new Error('Ländergrenzen haben kein gültiges GeoJSON-FeatureCollection-Format.');
  }
  const navigableFeatures = boundaries.features.map((feature, index) => {
    const id = countryFeatureIdentifier(feature, index);
    return {
      ...feature,
      properties: { ...(feature.properties ?? {}), commonworld_country_id: id },
    };
  });
  runtime.countryBoundaries = { ...boundaries, features: navigableFeatures };
  runtime.countryEntries = new Map(navigableFeatures.map((feature) => {
    const id = feature.properties.commonworld_country_id;
    return [id, Object.freeze({ id, name: countryFeatureName(feature, id), feature })];
  }));
  populateCountryFilterOptions();
  rebuildSpatialDestinationIndex();
  runtime.visibleRecordsCache = null;
  elements.stage.dataset.countryMapState = 'ready';
  if (runtime.mapReady) ensureCountryMapLayers();
  renderDiscoveryState();
  if (runtime.pendingCountryNavigationId) navigateToCountry(runtime.pendingCountryNavigationId);
  return boundaries;
}

function publishPublicMapDiagnostics(data) {
  elements.stage.dataset.publicMapFeatures = String(data.features.length);
  elements.stage.dataset.publicMapProjectIds = String(new Set(
    data.features.map(({ properties }) => properties.project_id).filter(Boolean),
  ).size);
  elements.stage.dataset.publicMapFeatureIds = data.features.map(({ id }) => id).join(',');
  elements.stage.dataset.publicMapLocationIds = data.features
    .map(({ properties }) => properties.location_id)
    .filter(Boolean)
    .join(',');
  elements.stage.dataset.publicMapUpdates = String(runtime.publicMapUpdateCount);
  elements.stage.dataset.publicMapAggregateImpressions = String(data.features.filter(
    ({ properties }) => properties.representation_kind === 'aggregate_impression',
  ).length);
  elements.stage.dataset.publicMapPrivacyNotices = String(data.features.filter(
    ({ properties }) => properties.representation_kind === 'aggregate_privacy_notice',
  ).length);
  elements.stage.dataset.publicMapSemanticLevels = [...new Set(
    data.features.map(({ properties }) => properties.semantic_level).filter(Boolean),
  )].sort().join(',');
}

function updatePublicMapData() {
  if (!runtime.mapReady || !runtime.map) return;
  const source = runtime.map.getSource(PUBLIC_MAP_SOURCE_ID);
  if (!source || typeof source.setData !== 'function') return;
  const data = currentPublicMapData();
  if (runtime.lastPublicMapData !== data) {
    source.setData(data);
    runtime.lastPublicMapData = data;
    runtime.publicMapUpdateCount += 1;
  }
  publishPublicMapDiagnostics(data);
}

function renderMapLegend() {
  const list = document.querySelector('#commons-type-legend');
  if (!list) return;
  list.replaceChildren();
  for (const type of COMMONS_TYPE_VALUES) {
    const item = document.createElement('li');
    item.className = 'legend-item';
    const swatch = document.createElement('span');
    swatch.className = 'legend-color';
    swatch.style.setProperty('--legend-color', COMMONS_TYPE_COLOR_TOKENS[type]);
    swatch.setAttribute('aria-hidden', 'true');
    item.append(swatch, document.createTextNode(commonsTypeLabel(type, LOCALE)));
    list.append(item);
  }
}

function publicMapLayerOrder() {
  return [
    COUNTRY_HIT_LAYER_ID,
    'commonworld-public-extents',
    'commonworld-public-extents-outline',
    'commonworld-site-anchor-hit-targets',
    'commonworld-practice-anchors',
    'commonworld-organization-anchors',
  ];
}

function orderPublicMapLayers() {
  const orderedIds = publicMapLayerOrder().filter((identifier) => runtime.map.getLayer(identifier));
  const customIds = new Set(orderedIds);
  const styleLayers = runtime.map.getStyle()?.layers ?? [];
  const beforeId = styleLayers.find(({ id, type }) => type === 'symbol' && !customIds.has(id))?.id;
  const layerIds = styleLayers.map(({ id }) => id);
  const beforeIndex = beforeId ? layerIds.indexOf(beforeId) : layerIds.length;
  const expectedStart = beforeIndex - orderedIds.length;
  const alreadyOrdered = expectedStart >= 0 && orderedIds.every(
    (identifier, index) => layerIds[expectedStart + index] === identifier,
  );
  if (!alreadyOrdered) {
    for (const identifier of orderedIds) runtime.map.moveLayer(identifier, beforeId);
  }
  elements.stage.dataset.publicMapLayerOrder = orderedIds.join(',');
  if (beforeId) elements.stage.dataset.publicMapBeforeLayer = beforeId;
  else delete elements.stage.dataset.publicMapBeforeLayer;
}

function ensurePublicMapLayers() {
  if (!runtime.map || !runtime.map.isStyleLoaded()) return;
  if (!runtime.map.getSource(PUBLIC_MAP_SOURCE_ID)) {
    const data = currentPublicMapData();
    runtime.map.addSource(PUBLIC_MAP_SOURCE_ID, { type: 'geojson', data });
    runtime.lastPublicMapData = data;
    publishPublicMapDiagnostics(data);
  }
  ensureCountryMapLayers();
  if (!runtime.map.getLayer('commonworld-public-extents')) {
    runtime.map.addLayer({
      id: 'commonworld-public-extents',
      type: 'fill',
      source: PUBLIC_MAP_SOURCE_ID,
      minzoom: 3.4,
      filter: ['==', ['get', 'representation_kind'], 'public_extent'],
      paint: {
        'fill-color': COMMONS_TYPE_COLORS,
        'fill-opacity': ['interpolate', ['linear'], ['zoom'], 3.4, 0.06, 4.4, 0.3, 12, 0.24],
      },
    });
  }
  if (!runtime.map.getLayer('commonworld-public-extents-outline')) {
    runtime.map.addLayer({
      id: 'commonworld-public-extents-outline',
      type: 'line',
      source: PUBLIC_MAP_SOURCE_ID,
      minzoom: 3.4,
      filter: ['==', ['get', 'representation_kind'], 'public_extent'],
      paint: {
        'line-color': COMMONS_TYPE_COLORS,
        'line-width': 1.5,
        'line-opacity': ['interpolate', ['linear'], ['zoom'], 3.4, 0.25, 4.4, 0.9],
      },
    });
  }
  const pointFilter = ['in', ['get', 'representation_kind'], ['literal', ['exact_anchor', 'approximate_anchor']]];
  if (!runtime.map.getLayer('commonworld-site-anchor-hit-targets')) {
    runtime.map.addLayer({
      id: 'commonworld-site-anchor-hit-targets',
      type: 'circle',
      source: PUBLIC_MAP_SOURCE_ID,
      filter: pointFilter,
      paint: { 'circle-radius': 21, 'circle-color': '#ffffff', 'circle-opacity': 0.01 },
    });
  }
  if (!runtime.map.getLayer('commonworld-practice-anchors')) {
    runtime.map.addLayer({
      id: 'commonworld-practice-anchors',
      type: 'circle',
      source: PUBLIC_MAP_SOURCE_ID,
      filter: ['all', pointFilter, ['!=', ['get', 'spatial_role'], 'organization_site']],
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 0, 4, 5, 7, 12, 11],
        'circle-color': COMMONS_TYPE_COLORS,
        'circle-opacity': ['case', ['==', ['get', 'location_mode'], 'approximate'], 0, 0.95],
        'circle-stroke-color': ['case', ['==', ['get', 'location_mode'], 'approximate'], COMMONS_TYPE_COLORS, '#ffffff'],
        'circle-stroke-width': ['case', ['==', ['get', 'location_mode'], 'approximate'], 2.5, 1.25],
      },
    });
  }
  for (const type of COMMONS_TYPE_VALUES) {
    for (const mode of ['exact', 'approximate']) {
      const image = 'commonworld-organization-square-' + type + '-' + mode;
      if (runtime.map.hasImage(image)) continue;
      const width = 28, height = 28, data = new Uint8Array(width * height * 4);
      const [red, green, blue] = parseHexColor(COMMONS_TYPE_COLOR_TOKENS[type]);
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
        const edge = Math.min(x, y, width - 1 - x, height - 1 - y);
        if (edge < 2 || edge > 6) continue;
        const along = Math.min(x, width - 1 - x) < Math.min(y, height - 1 - y) ? y : x;
        if (mode === 'approximate' && along >= 9 && along <= 18) continue;
        const i = (y * width + x) * 4;
        data[i] = red; data[i + 1] = green; data[i + 2] = blue; data[i + 3] = 255;
      }
      runtime.map.addImage(image, { width, height, data }, { pixelRatio: 2 });
    }
  }
  if (!runtime.map.getLayer('commonworld-organization-anchors')) {
    runtime.map.addLayer({
      id: 'commonworld-organization-anchors',
      type: 'symbol',
      source: PUBLIC_MAP_SOURCE_ID,
      filter: ['all', pointFilter, ['==', ['get', 'spatial_role'], 'organization_site']],
      layout: { 'icon-image': ['concat', 'commonworld-organization-square-', ['get', 'commons_type'], '-', ['get', 'location_mode']], 'icon-size': ['interpolate', ['linear'], ['zoom'], 0, 0.7, 5, 1, 12, 1.4], 'icon-allow-overlap': true, 'icon-ignore-placement': true },
    });
  }
  orderPublicMapLayers();
  updatePublicMapData();
  updateCountryMapData();
  runtime.publicMapInteractiveLayerIds = PUBLIC_MAP_INTERACTIVE_LAYER_IDS.filter((identifier) => runtime.map.getLayer(identifier));
  elements.stage.dataset.publicMapInteractiveLayers = runtime.publicMapInteractiveLayerIds.join(',');
}

function renderSemanticBreadcrumb(line) {
  const connector = t('semantic_breadcrumb_connector', 'nach');
  const nodes = [];
  const labelledBy = [];
  line.crumbs.forEach((crumb, index) => {
    const crumbNode = document.createElement('span');
    crumbNode.id = `semantic-breadcrumb-crumb-${index}`;
    crumbNode.textContent = crumb;
    if (index === line.contentCrumbIndex) {
      applyContentLanguage(crumbNode, line.contentLocale ?? null, { originalText: !line.contentLocale });
      crumbNode.dataset.contentLanguage = 'true';
    }
    nodes.push(crumbNode);
    labelledBy.push(crumbNode.id);
    if (index + 1 < line.crumbs.length) {
      const connectorNode = document.createElement('span');
      connectorNode.id = `semantic-breadcrumb-connector-${index}`;
      connectorNode.textContent = connector;
      nodes.push(document.createTextNode(' '), connectorNode, document.createTextNode(' '));
      labelledBy.push(connectorNode.id);
    }
  });
  elements.semanticBreadcrumbAccessible.replaceChildren(...nodes);
  elements.semanticSummary.removeAttribute('aria-label');
  elements.semanticSummary.setAttribute('aria-labelledby', labelledBy.join(' '));
}

function updateSemanticLocationLine() {
  const zoom = runtime.mapReady ? runtime.map.getZoom() : runtime.state.camera.zoom;
  const line = semanticLocationLine({
    zoom,
    records: visibleRecords(),
    selectedProjectId: runtime.state.project,
    selectedRecord: runtime.state.project ? runtime.recordsById.get(runtime.state.project) ?? null : null,
    locale: LOCALE,
  });
  elements.stage.dataset.semanticLevel = line.level;
  const finalCrumbIndex = line.crumbs.length - 1;
  elements.semanticLevel.textContent = line.crumbs.at(-1) ?? t('overview', 'Gesamtansicht');
  const semanticLevelIsContent = finalCrumbIndex === line.contentCrumbIndex;
  applyContentLanguage(
    elements.semanticLevel,
    semanticLevelIsContent ? (line.contentLocale ?? null) : null,
    { originalText: semanticLevelIsContent && !line.contentLocale },
  );
  elements.semanticSummary.textContent = line.level === 'focus'
    ? line.summary
    : `${line.summary} · ${t('catalog_coverage_unassessed', 'Katalogabdeckung nicht bewertet')}`;
  renderSemanticBreadcrumb(line);
}

function renderLayerButtons(container) {
  container.replaceChildren();
  const tree = treeForRecords(unfilteredPathRecords());
  const view = visibleDigitalNodes(tree, currentDigitalPath());
  const currentKey = view.current?.pathKey ?? serializeDigitalPath(DIGITAL_ROOT_PATH);
  for (const node of view.children.filter((child) => child.type !== 'identity' && child.identityCount > 0)) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'layer-filter';
    button.dataset.layerId = node.id;
    button.dataset.nodeId = node.id;
    button.dataset.digitalPath = node.pathKey;
    button.setAttribute('aria-pressed', String(currentKey === node.pathKey));
    button.setAttribute('aria-expanded', 'false');
    button.textContent = `${node.label} · ${node.identityCount}`;
    button.addEventListener('click', () => setDigitalPath(node.path));
    container.append(button);
  }
}

function renderLayerPanel() {
  renderLayerButtons(elements.layerButtons);
  elements.layerSearch.value = runtime.state.query;
  setCurrentDigitalPathDataset();
  renderDigitalBreadcrumb(elements.layerBreadcrumb, elements.layerCurrent);
}

function renderDigitalBreadcrumb(breadcrumbElement, currentElement) {
  const tree = treeForRecords(unfilteredPathRecords());
  const view = visibleDigitalNodes(tree, currentDigitalPath());
  if (currentElement) {
    currentElement.textContent = view.current
      ? `${view.current.label} · ${commonsCount(view.current.identityCount)}`
      : t('digital_sphere', 'Digitale Commons-Sphäre');
  }
  if (breadcrumbElement) {
    breadcrumbElement.replaceChildren();
    for (const [index, crumb] of view.breadcrumb.entries()) {
      if (index > 0) {
        const separator = document.createElement('span');
        separator.textContent = '›';
        separator.setAttribute('aria-hidden', 'true');
        breadcrumbElement.append(separator);
      }
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'digital-breadcrumb-item';
      button.dataset.digitalPath = crumb.pathKey;
      button.textContent = crumb.type === 'sphere' ? t('sphere', 'Sphäre') : crumb.label;
      if (index === view.breadcrumb.length - 1) button.setAttribute('aria-current', 'page');
      button.addEventListener('click', () => setDigitalPath(crumb.path));
      breadcrumbElement.append(button);
    }
  }
}

function selectedProjectRecord() {
  return runtime.state.project ? runtime.recordsById.get(runtime.state.project) ?? null : null;
}

function layerJourneyActive() {
  return runtime.state.surface === 'globe'
    && (runtime.state.view === 'layers' || runtime.viewPhase !== 'overview');
}

function layerJourneyInteractivityRequired(target) {
  return layerJourneyActive() && (target === elements.layerToggle || target === elements.orientationBar);
}

function restoreFocusOverlapAttribute(target, name, datasetName) {
  const previous = target.dataset[datasetName];
  if (previous === undefined) return;
  if (previous === '__missing__') target.removeAttribute(name);
  else target.setAttribute(name, previous);
  delete target.dataset[datasetName];
}

function releaseFocusOverlapTarget(target) {
  if (target?.dataset?.focusOverlapInert !== 'true') return false;
  if (target instanceof HTMLElement) {
    target.toggleAttribute('inert', layerJourneyInteractivityRequired(target));
  } else if (target === elements.sphereEdge && layerJourneyActive()) {
    target.setAttribute('tabindex', '-1');
    target.setAttribute('aria-hidden', 'true');
    target.style.pointerEvents = 'none';
    return true;
  } else if (target === elements.sphereEdge && target.dataset.focusOverlapInheritedLayerJourney === 'true') {
    target.style.pointerEvents = target.dataset.focusOverlapPreviousPointerEvents ?? '';
    delete target.dataset.focusOverlapPreviousTabindex;
    delete target.dataset.focusOverlapPreviousAriaHidden;
    delete target.dataset.focusOverlapPreviousPointerEvents;
    delete target.dataset.focusOverlapInheritedLayerJourney;
  } else {
    restoreFocusOverlapAttribute(target, 'tabindex', 'focusOverlapPreviousTabindex');
    restoreFocusOverlapAttribute(target, 'aria-hidden', 'focusOverlapPreviousAriaHidden');
    target.style.pointerEvents = target.dataset.focusOverlapPreviousPointerEvents ?? '';
    delete target.dataset.focusOverlapPreviousPointerEvents;
  }
  delete target.dataset.focusOverlapInert;
  return false;
}

function clearFocusOverlapInteractivity({ cancelFrame = true } = {}) {
  if (cancelFrame && runtime.focusOverlapFrame !== null) {
    window.cancelAnimationFrame(runtime.focusOverlapFrame);
    runtime.focusOverlapFrame = null;
  }
  for (const target of [...runtime.focusOverlapTargets]) {
    if (!releaseFocusOverlapTarget(target)) runtime.focusOverlapTargets.delete(target);
  }
}

function visibleViewportRect(element) {
  if (!(element instanceof Element) || element.closest('[hidden]')) return null;
  const style = window.getComputedStyle(element);
  if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return null;
  const rect = element.getBoundingClientRect();
  const left = Math.max(0, rect.left);
  const top = Math.max(0, rect.top);
  const right = Math.min(window.innerWidth, rect.right);
  const bottom = Math.min(window.innerHeight, rect.bottom);
  if (right <= left || bottom <= top) return null;
  return { left, top, right, bottom, area: (right - left) * (bottom - top) };
}

function coveredRatio(targetRect, coverRect) {
  const width = Math.max(0, Math.min(targetRect.right, coverRect.right) - Math.max(targetRect.left, coverRect.left));
  const height = Math.max(0, Math.min(targetRect.bottom, coverRect.bottom) - Math.max(targetRect.top, coverRect.top));
  return targetRect.area > 0 ? (width * height) / targetRect.area : 0;
}

function focusOverlapContainer(target) {
  return target.closest('.maplibregl-ctrl-attrib, .maplibregl-ctrl-bottom-right, .orientation-bar') ?? target;
}

function blockFocusOverlapTarget(target) {
  target.dataset.focusOverlapInert = 'true';
  if (target instanceof HTMLElement) {
    target.setAttribute('inert', '');
    return;
  }
  if (target === elements.sphereEdge && layerJourneyActive()) {
    target.dataset.focusOverlapInheritedLayerJourney = 'true';
  }
  target.dataset.focusOverlapPreviousTabindex = target.getAttribute('tabindex') ?? '__missing__';
  target.dataset.focusOverlapPreviousAriaHidden = target.getAttribute('aria-hidden') ?? '__missing__';
  target.dataset.focusOverlapPreviousPointerEvents = target.style.pointerEvents;
  target.setAttribute('tabindex', '-1');
  target.setAttribute('aria-hidden', 'true');
  target.style.pointerEvents = 'none';
}

function applyFocusOverlapInteractivity() {
  runtime.focusOverlapFrame = null;
  const focusVisible = !elements.focus.hidden && runtime.activeOverlay === null && Boolean(selectedProjectRecord());
  if (!focusVisible) {
    clearFocusOverlapInteractivity({ cancelFrame: false });
    return;
  }
  const focusRect = visibleViewportRect(elements.focus);
  if (!focusRect) {
    clearFocusOverlapInteractivity({ cancelFrame: false });
    return;
  }
  const desiredTargets = new Set();
  elements.globeSurface.querySelectorAll(FOCUS_OVERLAP_SELECTOR).forEach((target) => {
    if (elements.focus.contains(target)) return;
    const inertAncestor = target.closest('[inert]');
    if (inertAncestor && inertAncestor.dataset.focusOverlapInert !== 'true') return;
    const targetRect = visibleViewportRect(target);
    if (!targetRect || coveredRatio(targetRect, focusRect) < FOCUS_OVERLAP_MIN_RATIO) return;
    desiredTargets.add(focusOverlapContainer(target));
  });
  const normalizedTargets = new Set([...desiredTargets].filter((target) => (
    ![...desiredTargets].some((candidate) => candidate !== target && candidate.contains(target))
  )));
  for (const target of normalizedTargets) {
    if (runtime.focusOverlapTargets.has(target)) continue;
    const inertAncestor = target.closest('[inert]');
    if (inertAncestor && inertAncestor.dataset.focusOverlapInert !== 'true') continue;
    blockFocusOverlapTarget(target);
    runtime.focusOverlapTargets.add(target);
  }
  for (const target of [...runtime.focusOverlapTargets]) {
    if (normalizedTargets.has(target)) continue;
    if (!releaseFocusOverlapTarget(target)) runtime.focusOverlapTargets.delete(target);
  }
}

function scheduleFocusOverlapInteractivity(focusVisible = !elements.focus.hidden) {
  if (runtime.focusOverlapFrame !== null) {
    window.cancelAnimationFrame(runtime.focusOverlapFrame);
    runtime.focusOverlapFrame = null;
  }
  if (!focusVisible) {
    clearFocusOverlapInteractivity({ cancelFrame: false });
    return;
  }
  runtime.focusOverlapFrame = window.requestAnimationFrame(applyFocusOverlapInteractivity);
}

function installFocusOverlapTracking() {
  if (!('MutationObserver' in window)) return;
  runtime.focusOverlapMutationObserver?.disconnect();
  runtime.focusOverlapMutationObserver = new MutationObserver(() => {
    if (!elements.focus.hidden && runtime.activeOverlay === null) scheduleFocusOverlapInteractivity(true);
  });
  runtime.focusOverlapMutationObserver.observe(elements.globeSurface, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ['class', 'hidden', 'open'],
  });
}

function syncPrimaryOverlayInteractivity({ discoveryOpen, settingsOpen, focusVisible }) {
  elements.skipLink.toggleAttribute('inert', settingsOpen);
  elements.topbar.toggleAttribute('inert', settingsOpen);
  elements.discoveryPanel.toggleAttribute('inert', settingsOpen);
  elements.globeSurface.toggleAttribute('inert', settingsOpen || discoveryOpen);
  elements.textView.toggleAttribute('inert', settingsOpen || discoveryOpen);
  elements.focus.toggleAttribute('inert', settingsOpen || discoveryOpen || !focusVisible);
  scheduleFocusOverlapInteractivity(focusVisible && !settingsOpen && !discoveryOpen);
}

function renderPrimaryOverlayState(record = selectedProjectRecord()) {
  const discoveryOpen = runtime.activeOverlay === 'discovery';
  const settingsOpen = runtime.activeOverlay === 'settings';
  const focusVisible = Boolean(record) && runtime.activeOverlay === null && !usesInlineLayerProjectDetail(record);

  elements.discoveryPanel.hidden = !discoveryOpen;
  elements.settingsPanel.hidden = !settingsOpen;
  elements.filterToggle.setAttribute('aria-expanded', String(discoveryOpen));
  elements.settingsToggle.setAttribute('aria-expanded', String(settingsOpen));
  elements.focus.hidden = !focusVisible;
  syncPrimaryOverlayInteractivity({ discoveryOpen, settingsOpen, focusVisible });
  if (focusVisible) elements.focus.removeAttribute('aria-hidden');
  else elements.focus.setAttribute('aria-hidden', 'true');
}

function setActiveOverlay(nextOverlay) {
  runtime.activeOverlay = nextOverlay === 'discovery' || nextOverlay === 'settings' ? nextOverlay : null;
  renderPrimaryOverlayState();
}

function openDiscovery({ trigger = document.activeElement, focusFirst = false } = {}) {
  if (runtime.activeOverlay === 'settings') runtime.settingsReturnTarget = null;
  if (trigger instanceof Element && !elements.discoveryPanel.contains(trigger)) runtime.discoveryReturnTarget = trigger;
  setActiveOverlay('discovery');
  if (focusFirst) elements.discoveryList.querySelector('.discovery-result-main')?.focus({ preventScroll: true });
}

function closeDiscovery({ restoreFocus = false } = {}) {
  const wasOpen = runtime.activeOverlay === 'discovery';
  if (wasOpen) setActiveOverlay(null);
  if (restoreFocus && wasOpen && runtime.discoveryReturnTarget instanceof Element && runtime.discoveryReturnTarget.isConnected) {
    runtime.discoveryReturnTarget.focus({ preventScroll: true });
  }
  runtime.discoveryReturnTarget = null;
}

function filterControlLabel(name, value) {
  if (name === 'presence') return value === 'geographic' ? t('spatial_geographic_context', 'Geografischer Bezug') : t('presence_digital', 'Digital');
  const control = elements.filterSelects.find((candidate) => candidate.dataset.intentFilter === name && candidate.type !== 'checkbox');
  const option = control ? [...control.options].find((candidate) => candidate.value === value) : null;
  return option?.textContent?.trim() || String(value);
}

function activeFilterDescriptors() {
  const descriptors = [];
  for (const name of INTENT_FILTER_NAMES) {
    const value = runtime.state[name];
    if (Array.isArray(value)) {
      for (const entry of value) descriptors.push({ key: `${name}:${entry}`, label: filterControlLabel(name, entry), name, value: entry });
    } else if (value) descriptors.push({ key: name, label: filterControlLabel(name, value), name, value });
  }
  if (runtime.state.country) {
    const entry = runtime.countryEntries.get(runtime.state.country);
    const countryLabel = entry?.name ?? runtime.state.country;
    descriptors.push({ key: 'country', label: t('country_filter', 'Land: {label}', { label: countryLabel }), name: 'country', value: runtime.state.country });
  }
  if (activeNearbyFilter()) {
    descriptors.push({ key: 'nearby', label: t('nearby_radius', 'Umkreis: {km} km', { km: Math.round(runtime.state.nearbyRadiusMeters / 1000) }), name: 'nearby', value: runtime.state.nearbyRadiusMeters });
  }
  return descriptors;
}

function removeActiveFilter(descriptor) {
  if (descriptor.name === 'presence') {
    const remaining = (runtime.state.presence ?? []).filter((value) => value !== descriptor.value);
    runtime.state.presence = remaining.length ? Object.freeze(remaining) : null;
  } else if (descriptor.name === 'country') {
    runtime.state.country = null;
  } else if (descriptor.name === 'nearby') {
    runtime.state.nearbyOrigin = null;
    runtime.state.nearbyRadiusMeters = null;
    elements.geolocationStatus.textContent = '';
  } else {
    runtime.state[descriptor.name] = null;
  }
  runtime.visibleRecordsCache = null;
  renderDiscoveryState();
  writeHistory('push');
  resumeDeferredReleaseCheck();
}

function renderActiveFilterChips() {
  const descriptors = activeFilterDescriptors();
  elements.activeFilterChips.replaceChildren(...descriptors.map((descriptor) => {
    const chip = document.createElement('span');
    chip.className = 'active-filter-chip';
    const label = document.createElement('span');
    label.textContent = descriptor.label;
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = '×';
    remove.setAttribute('aria-label', t('remove_filter', '{label} entfernen', { label: descriptor.label }));
    remove.addEventListener('click', () => removeActiveFilter(descriptor));
    chip.append(label, remove);
    return chip;
  }));
  elements.filterToggleCount.textContent = String(descriptors.length);
  elements.filterToggleCount.hidden = descriptors.length === 0;
}

function updateDiscoverySortNote() {
  const selected = runtime.state.sort ?? 'auto';
  let key = 'sort_hint_default';
  let fallback = 'Empfohlen: Die gefilterte Ergebnisreihenfolge bleibt erhalten.';
  if (selected === 'catalogued') {
    key = 'sort_hint_catalogued';
    fallback = 'Neu im Katalog: Das jüngste Katalogdatum steht zuerst.';
  } else if (selected === 'reviewed') {
    key = 'sort_hint_reviewed';
    fallback = 'Zuletzt geprüft: Das jüngste Prüfdatum steht zuerst.';
  } else if (selected === 'title') {
    key = 'sort_hint_title';
    fallback = 'Name A–Z: alphabetisch nach Titel.';
  } else if (normalizeQuery(runtime.state.query)) {
    key = 'sort_hint_relevance';
    fallback = 'Empfohlen: Suchtreffer werden nach Passung sortiert.';
  } else if (activeNearbyFilter()) {
    key = 'sort_hint_distance';
    fallback = 'Empfohlen: Nahe Commons stehen zuerst; danach folgt das jüngste Katalogdatum.';
  } else if (runtime.state.country) {
    key = 'sort_hint_country';
    fallback = 'Empfohlen: Die Treffer im gewählten Land behalten die gefilterte Ergebnisreihenfolge.';
  }
  elements.discoverySortNote.textContent = t(key, fallback);
}

function selectedPresenceFilterValues() {
  return elements.filterSelects
    .filter((control) => control.dataset.intentFilter === 'presence' && control.type === 'checkbox' && control.checked)
    .map((control) => control.value);
}

function syncIntentFilterControls() {
  for (const control of elements.filterSelects) {
    const value = runtime.state[control.dataset.intentFilter];
    if (control.type === 'checkbox') {
      control.checked = Array.isArray(value) && value.includes(control.value);
    } else {
      control.value = value ?? '';
    }
  }
  const nearbyOrigin = nearbyOriginForState();
  elements.filterCountry.value = runtime.countryEntries.has(runtime.state.country) ? runtime.state.country : '';
  elements.filterNearbyRadius.disabled = !nearbyOrigin;
  elements.filterNearbyRadius.value = nearbyOrigin && Number.isFinite(runtime.state.nearbyRadiusMeters)
    ? String(runtime.state.nearbyRadiusMeters)
    : '';
  elements.discoverySort.value = runtime.state.sort ?? 'auto';
  updateDiscoverySortNote();
  elements.filterClear.disabled = !(hasIntentFilters() || hasSpatialFilters());
  renderActiveFilterChips();
}

function setIntentFilter(name, value, { historyMode = 'push' } = {}) {
  if (name === 'presence') {
    const selectedValues = normalizePresenceFilterValues(value);
    runtime.state[name] = selectedValues.length > 0 ? Object.freeze(selectedValues) : null;
  } else {
    const select = elements.filterSelects.find((candidate) => candidate.dataset.intentFilter === name);
    if (!select) return;
    const allowed = [...select.options].some((option) => option.value === value);
    runtime.state[name] = allowed && value ? value : null;
  }
  renderDiscoveryState();
  if (historyMode) writeHistory(historyMode);
}

function setDiscoverySort(value, { historyMode = 'push' } = {}) {
  runtime.state.sort = SORT_VALUES.includes(value) ? value : 'auto';
  renderDiscoveryState();
  if (historyMode) writeHistory(historyMode);
}

function clearIntentFilters({ historyMode = 'push' } = {}) {
  for (const name of INTENT_FILTER_NAMES) runtime.state[name] = null;
  runtime.state.country = null;
  runtime.state.nearbyOrigin = null;
  runtime.state.nearbyRadiusMeters = null;
  elements.geolocationStatus.textContent = '';
  runtime.visibleRecordsCache = null;
  renderDiscoveryState();
  if (historyMode) writeHistory(historyMode);
  resumeDeferredReleaseCheck();
}

function populateCountryFilterOptions() {
  const options = [new Option(t('all_countries', 'Alle Länder'), '')];
  for (const entry of [...runtime.countryEntries.values()].sort((left, right) => left.name.localeCompare(right.name, LOCALE))) {
    options.push(new Option(entry.name, entry.id));
  }
  elements.filterCountry.replaceChildren(...options);
  elements.filterCountry.value = runtime.countryEntries.has(runtime.state.country) ? runtime.state.country : '';
}

function rebuildSpatialDestinationIndex() {
  const destinations = [];
  for (const entry of runtime.countryEntries.values()) {
    destinations.push(Object.freeze({
      type: 'country',
      id: entry.id,
      label: entry.name,
      labelLocale: 'en',
      contextLabel: t('country', 'Land'),
      contextLocale: null,
      searchText: normalizeSearchText(entry.name),
    }));
  }
  for (const record of runtime.records) {
    for (const location of publicGeographicLocations(record)) {
      const origin = representativeGeometryPoint(location.geometry);
      const label = location.label?.trim();
      if (!origin || !label) continue;
      const contentLocale = typeof record._content_locale === 'string' && record._content_locale.trim()
        ? record._content_locale
        : null;
      const titleLocale = typeof record._title_locale === 'string' && record._title_locale.trim()
        ? record._title_locale
        : null;
      const contextIsInterfaceText = label === record.title;
      destinations.push(Object.freeze({
        type: 'place',
        id: `place:${record.id}:${location.id}`,
        label,
        labelLocale: contentLocale,
        contextLabel: contextIsInterfaceText ? t('published_location', 'Veröffentlichter Ort') : record.title,
        contextLocale: contextIsInterfaceText ? null : titleLocale,
        contextOriginalText: !contextIsInterfaceText && !titleLocale,
        searchText: normalizeSearchText(label),
        contextSearchText: normalizeSearchText(record.title),
        projectId: record.id,
        origin: Object.freeze([...origin]),
      }));
    }
  }
  runtime.spatialDestinations = destinations;
}

function setCountryFilter(identifier, { historyMode = 'push' } = {}) {
  const nextCountry = identifier && runtime.countryEntries.has(identifier) ? identifier : null;
  runtime.state.country = nextCountry;
  if (nextCountry) {
    runtime.state.nearbyOrigin = null;
    runtime.state.nearbyRadiusMeters = null;
    elements.geolocationStatus.textContent = '';
  }
  runtime.visibleRecordsCache = null;
  renderDiscoveryState();
  if (historyMode) writeHistory(historyMode);
  resumeDeferredReleaseCheck();
}

function setNearbyFilter(origin, radiusMeters = null, { historyMode = 'push' } = {}) {
  const validOrigin = Array.isArray(origin) && origin.length === 2 && origin.every(Number.isFinite);
  const resolvedRadius = Number.isFinite(radiusMeters) && radiusMeters >= 0
    ? radiusMeters
    : (Number.isFinite(runtime.state.nearbyRadiusMeters) ? runtime.state.nearbyRadiusMeters : 25000);
  runtime.state.nearbyOrigin = validOrigin ? Object.freeze([...origin]) : null;
  runtime.state.nearbyRadiusMeters = validOrigin ? resolvedRadius : null;
  if (validOrigin) runtime.state.country = null;
  runtime.visibleRecordsCache = null;
  renderDiscoveryState();
  if (historyMode) writeHistory(historyMode);
  resumeDeferredReleaseCheck();
}

function geometryBounds(geometry) {
  const coordinates = [];
  const collect = (value) => {
    if (!Array.isArray(value)) return;
    if (value.length >= 2 && Number.isFinite(Number(value[0])) && Number.isFinite(Number(value[1]))) {
      coordinates.push([Number(value[0]), Number(value[1])]);
      return;
    }
    for (const nested of value) collect(nested);
  };
  collect(geometry?.coordinates);
  if (!coordinates.length) return null;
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
  return [[west, south], [east, north]];
}

function prepareGlobeForPublicNavigation() {
  closeDiscovery({ restoreFocus: false });
  if (runtime.privateCameraActive) runtime.privateCameraReleasePending = true;
  if (runtime.state.surface !== 'globe') setPresentation('globe', { historyMode: null });
  if (runtime.state.view === 'layers' || runtime.viewPhase !== 'overview') {
    closeLayerView({ historyMode: null, instant: true, restoreFocus: false });
  }
  ensureMap();
}

function showCountryNavigationContext(entry) {
  runtime.countryNavigationId = entry?.id ?? null;
  elements.countryNavigationName.textContent = entry?.name ?? '';
  elements.countryNavigationContext.hidden = !entry;
}

function hideCountryNavigationContext() {
  runtime.countryNavigationId = null;
  elements.countryNavigationContext.hidden = true;
}

function fitMapToCountry(entry) {
  if (!entry || !runtime.mapReady) return false;
  runtime.pendingCountryNavigationId = null;
  const bounds = geometryBounds(entry.feature.geometry);
  if (!bounds) return false;
  const duration = reducedMotion.matches ? 0 : 520;
  elements.stage.dataset.lastCameraCommand = duration === 0 ? 'fitBounds-instant' : 'fitBounds';
  elements.stage.dataset.lastCameraDuration = String(duration);
  runtime.map.fitBounds(bounds, {
    padding: { top: 104, right: 64, bottom: 80, left: 64 },
    maxZoom: 5.5,
    duration,
    essential: false,
  });
  return true;
}

function navigateToCountry(identifier) {
  const entry = runtime.countryEntries.get(identifier);
  if (!entry) return false;
  prepareGlobeForPublicNavigation();
  showCountryNavigationContext(entry);
  if (!runtime.mapReady) {
    runtime.pendingCountryNavigationId = identifier;
    return true;
  }
  return fitMapToCountry(entry);
}

function spatialDestinationMatchRank(entry, query) {
  if (entry.searchText === query) return 0;
  if (entry.searchText.startsWith(query)) return 1;
  if (entry.searchText.split(/\s+/).some((word) => word.startsWith(query))) return 2;
  if (entry.contextSearchText?.split(/\s+/).some((word) => word.startsWith(query))) return 3;
  return Number.POSITIVE_INFINITY;
}

function closeSpatialDestinationResults() {
  elements.spatialDestinationResults.replaceChildren();
  elements.spatialDestinationSearch.setAttribute('aria-expanded', 'false');
}

function renderSpatialDestinationResults() {
  const query = normalizeSearchText(elements.spatialDestinationSearch.value);
  if (query.length < 2) {
    closeSpatialDestinationResults();
    return;
  }
  const matches = runtime.spatialDestinations
    .map((entry) => ({ entry, rank: spatialDestinationMatchRank(entry, query) }))
    .filter(({ rank }) => Number.isFinite(rank))
    .sort((left, right) => left.rank - right.rank || left.entry.label.localeCompare(right.entry.label, LOCALE))
    .slice(0, 8)
    .map(({ entry }) => entry);
  elements.spatialDestinationSearch.setAttribute('aria-expanded', String(matches.length > 0));
  elements.spatialDestinationResults.replaceChildren(...matches.map((entry, index) => {
    const item = document.createElement('li');
    item.className = 'spatial-destination-result';
    item.dataset.destinationType = entry.type;

    const copy = document.createElement('div');
    copy.className = 'spatial-destination-result-copy';
    const title = document.createElement('strong');
    title.id = `spatial-destination-${index}-title`;
    title.textContent = entry.label;
    applyContentLanguage(title, entry.labelLocale);
    if (entry.labelLocale) title.dataset.contentLanguage = entry.labelLocale;
    const context = document.createElement('span');
    context.textContent = entry.contextLabel;
    applyContentLanguage(context, entry.contextLocale, { originalText: entry.contextOriginalText === true });
    if (entry.contextLocale) context.dataset.contentLanguage = entry.contextLocale;
    copy.append(title, context);

    const actions = document.createElement('div');
    actions.className = 'spatial-destination-result-actions';
    const primary = document.createElement('button');
    primary.type = 'button';
    primary.className = 'quiet-button';
    const primaryLabel = document.createElement('span');
    primaryLabel.id = `spatial-destination-${index}-primary-action`;
    primaryLabel.textContent = t('show_on_globe', 'Auf Globus zeigen');
    primary.append(primaryLabel);
    primary.setAttribute('aria-labelledby', `${primaryLabel.id} ${title.id}`);
    primary.addEventListener('click', () => {
      closeSpatialDestinationResults();
      if (entry.type === 'country') navigateToCountry(entry.id);
      else performSpatialNavigation(entry.projectId);
    });
    const filter = document.createElement('button');
    filter.type = 'button';
    filter.className = 'quiet-button';
    const filterLabel = document.createElement('span');
    filterLabel.id = `spatial-destination-${index}-filter-action`;
    filter.append(filterLabel);
    filter.setAttribute('aria-labelledby', `${filterLabel.id} ${title.id}`);
    if (entry.type === 'country') {
      filterLabel.textContent = t('show_commons', 'Commons anzeigen');
      filter.addEventListener('click', () => {
        closeSpatialDestinationResults();
        setCountryFilter(entry.id);
      });
    } else {
      filterLabel.textContent = t('search_nearby', 'In der Nähe suchen');
      filter.addEventListener('click', () => {
        closeSpatialDestinationResults();
        setNearbyFilter(entry.origin);
      });
    }
    actions.append(primary, filter);
    item.append(copy, actions);
    return item;
  }));
}

function navigateToPrivateLocation(origin) {
  if (!Array.isArray(origin) || origin.length !== 2 || !origin.every(Number.isFinite)) return false;
  closeDiscovery({ restoreFocus: false });
  if (runtime.state.surface !== 'globe') setPresentation('globe', { historyMode: null });
  if (runtime.state.view === 'layers' || runtime.viewPhase !== 'overview') {
    closeLayerView({ historyMode: null, instant: true, restoreFocus: false });
  }
  ensureMap();
  if (!runtime.mapReady) {
    runtime.pendingPrivateLocationOrigin = Object.freeze([...origin]);
    return true;
  }
  runtime.pendingPrivateLocationOrigin = null;
  runtime.privateCameraActive = true;
  runtime.suppressNextCameraHistory = true;
  applyCamera({ center: origin, zoom: Math.max(9, runtime.map.getZoom()), bearing: 0, pitch: 0 }, {
    instant: reducedMotion.matches,
    duration: 520,
  });
  return true;
}

function useCurrentLocation() {
  if (!navigator.geolocation) {
    elements.geolocationStatus.textContent = t('geolocation_unsupported', 'Standortbestimmung wird von diesem Browser nicht unterstützt.');
    return;
  }
  elements.geolocationStatus.textContent = t('geolocation_loading', 'Standort wird bestimmt …');
  elements.useCurrentLocation.disabled = true;
  navigator.geolocation.getCurrentPosition((position) => {
    elements.useCurrentLocation.disabled = false;
    const origin = [position.coords.longitude, position.coords.latitude];
    const radius = Number.isFinite(runtime.state.nearbyRadiusMeters) ? runtime.state.nearbyRadiusMeters : 25000;
    elements.geolocationStatus.textContent = t('geolocation_used', 'Standort verwendet · Umkreis {km} km', { km: Math.round(radius / 1000) });
    setNearbyFilter(origin, radius, { historyMode: null });
    writeHistory('push');
    navigateToPrivateLocation(origin);
  }, (error) => {
    elements.useCurrentLocation.disabled = false;
    elements.geolocationStatus.textContent = error?.code === 1
      ? t('geolocation_denied', 'Standortfreigabe wurde nicht erteilt.')
      : t('geolocation_failed', 'Standort konnte nicht bestimmt werden.');
  }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 });
}

function directActionLinks(record) {
  const actions = new Set(Array.isArray(record?.actions) ? record.actions : []);
  return (Array.isArray(record?.links) ? record.links : []).flatMap((link) => {
    if (!link || !ACTION_LINK_TYPES.has(link.type) || !actions.has(link.type)) return [];
    const url = safeExternalHttpsUrl(link.url);
    return url ? [{ ...link, url }] : [];
  });
}

function resultLocationLabel(record) {
  const contexts = regionalContexts(record.id);
  if (contexts.length && !publicGeographicLocations(record).length) return contexts.map(regionalContextCaption).join(' · ');
  const roles = recordSpatialRoleSummary(record, LOCALE);
  if (roles) return roles;
  const publicCount = publicGeographicLocations(record).length;
  if (publicCount > 0) return publicCount === 1 ? t('one_public_location', '1 öffentlicher Ort') : t('public_locations', '{count} öffentliche Orte', { count: publicCount });
  return hasDigitalPresence(record) ? t('location_independent_digital', 'Ortsunabhängige digitale Präsenz') : t('no_public_geometry', 'Keine öffentliche Geometrie');
}

function resultPresenceLabel(record) {
  const roles = recordSpatialRoleSummary(record, LOCALE);
  if (roles) return hasDigitalPresence(record) ? roles + ' · ' + t('presence_digital', 'Digital') : roles;
  const isGeographic = publicGeographicLocations(record).length > 0;
  const isDigital = hasDigitalPresence(record);
  if (isGeographic && isDigital) return t('presence_both', 'Vor Ort + digital');
  if (isGeographic) return t('presence_geographic', 'Vor Ort');
  if (isDigital) return t('presence_digital', 'Digital');
  return t('presence_not_published', 'Präsenz nicht veröffentlicht');
}

function resultMetaLabel(record) {
  const contexts = regionalContexts(record.id);
  const parts = [commonsTypeLabel(record, LOCALE)];
  if (publicGeographicLocations(record).length || hasDigitalPresence(record) || !contexts.length) parts.push(resultPresenceLabel(record));
  const publicCount = publicGeographicLocations(record).filter(location => location.geometry_status !== 'orientation_only').length;
  if (publicCount > 0 && !recordSpatialRoleSummary(record, LOCALE)) parts.push(publicCount === 1 ? t('one_public_location', '1 öffentlicher Ort') : t('public_locations', '{count} öffentliche Orte', { count: publicCount }));
  return parts.join(' · ');
}

function createDiscoveryResult(record, position) {
  const item = document.createElement('li');
  item.className = 'discovery-result';
  item.dataset.commonprojectId = record.id;

  const main = document.createElement('button');
  main.type = 'button';
  main.className = 'discovery-result-main';
  main.dataset.commonprojectId = record.id;
  const action = document.createElement('span');
  action.className = 'visually-hidden';
  action.id = `discovery-result-action-${record.id}`;
  action.textContent = t('open_project_short', 'Projekt öffnen');
  const rank = document.createElement('span');
  rank.className = 'discovery-result-rank';
  rank.id = `discovery-result-rank-${record.id}`;
  rank.textContent = String(position + 1);
  const copy = document.createElement('span');
  copy.className = 'discovery-result-copy';
  const title = document.createElement('strong');
  title.id = `discovery-result-title-${record.id}`;
  title.textContent = record.title;
  applyTitleLanguage(title, record);
  const meta = document.createElement('span');
  meta.className = 'discovery-result-meta';
  meta.textContent = resultMetaLabel(record);
  for (const context of regionalContexts(record.id)) {
    const caption = document.createElement('span');
    applyContentLanguage(caption, regionalContextLocale());
    caption.textContent = regionalContextCaption(context);
    meta.append(document.createTextNode(' · '), caption);
  }
  const summary = document.createElement('span');
  summary.className = 'discovery-result-summary';
  summary.textContent = record.summary;
  applyContentLanguage(summary, record._content_locale);
  copy.append(title, meta, summary);
  main.setAttribute('aria-labelledby', `${rank.id} ${action.id} ${title.id}`);
  main.append(action, rank, copy);
  main.addEventListener('click', () => selectProject(record.id, { trigger: main, navigateSpatial: true }));
  item.append(main);

  const actions = directActionLinks(record);
  if (actions.length) {
    const links = document.createElement('div');
    links.className = 'discovery-result-actions';
    for (const link of actions) {
      const anchor = document.createElement('a');
      anchor.href = link.url;
      anchor.rel = 'external noreferrer';
      anchor.dataset.actionType = link.type;
      anchor.textContent = link.label;
      links.append(anchor);
    }
    item.append(links);
  }
  return item;
}

function renderDiscoveryResults() {
  const records = orderedVisibleRecords();
  const preview = records.slice(0, DISCOVERY_RESULT_PREVIEW_LIMIT);
  elements.discoveryList.replaceChildren(...preview.map(createDiscoveryResult));
  const total = records.length;
  elements.discoveryCount.textContent = total > preview.length
    ? t('preview_of_commons', '{shown} von {total} Commons als Vorschau', { shown: preview.length, total })
    : commonsCount(total);
  elements.discoveryEmpty.hidden = total !== 0;
  elements.discoveryList.hidden = total === 0;
  elements.discoveryShowText.hidden = total <= preview.length;
  elements.discoveryShowText.textContent = total > preview.length ? t('all_hits_text', 'Alle {count} Treffer in der Textansicht anzeigen', { count: total }) : '';
}

function createRuntimeCatalogCard(record) {
  const card = document.createElement('article');
  card.className = 'catalog-card';
  card.id = `project-${record.id}`;
  card.dataset.commonprojectId = record.id;
  const kind = document.createElement('p');
  kind.className = 'catalog-kind';
  kind.textContent = commonsTypeLabel(record, LOCALE) + ' · ';
  if (regionalContexts(record.id).length && !hasDigitalPresence(record) && !publicGeographicLocations(record).length) {
    const presence = document.createElement('span');
    applyContentLanguage(presence, regionalContextLocale());
    presence.textContent = regionalContextLocale() === 'de' ? 'Regionaler Bezug' : 'Regional context';
    kind.append(presence);
  } else {
    kind.append(document.createTextNode(resultPresenceLabel(record)));
  }
  const title = document.createElement('h2');
  title.textContent = record.title;
  const summary = document.createElement('p');
  summary.textContent = record.summary;
  applyTitleLanguage(title, record);
  applyContentLanguage(summary, record._content_locale);
  const location = document.createElement('p');
  location.className = 'catalog-location';
  location.textContent = resultLocationLabel(record);
  if (regionalContexts(record.id).length && !publicGeographicLocations(record).length) applyContentLanguage(location, regionalContextLocale());
  const activityNoticeText = recordActivityNotice(record, LOCALE);
  const activityNotice = activityNoticeText ? document.createElement('p') : null;
  if (activityNotice) {
    activityNotice.className = 'catalog-activity-notice';
    activityNotice.textContent = activityNoticeText;
  }
  const actions = document.createElement('div');
  actions.className = 'catalog-actions';
  const open = document.createElement('button');
  open.className = 'catalog-select';
  open.type = 'button';
  open.dataset.commonprojectId = record.id;
  open.setAttribute('aria-pressed', 'false');
  open.textContent = t('open', 'Öffnen');
  open.addEventListener('click', () => selectProject(record.id, { trigger: open, navigateSpatial: true }));
  actions.append(open);
  for (const link of directActionLinks(record)) {
    const href = link.url;
    if (!href.startsWith('https://')) continue;
    const anchor = document.createElement('a');
    anchor.className = 'catalog-action-link';
    anchor.dataset.actionType = link.type;
    anchor.href = href;
    anchor.rel = 'external noreferrer';
    anchor.textContent = link.label;
    actions.append(anchor);
  }
  card.append(kind, title, summary, location);
  if (activityNotice) card.append(activityNotice);
  const staleText = curationStaleNoticeText(record);
  if (staleText) {
    const staleNotice = document.createElement('p');
    staleNotice.className = 'catalog-activity-notice catalog-curation-stale-notice';
    staleNotice.textContent = staleText;
    card.append(staleNotice);
  }
  card.append(actions);
  return card;
}

function geographicSelectionSummary(records) {
  const geographicRecords = records.filter((record) => publicGeographicLocations(record).some(location => location.geometry_status === 'site_anchor'));
  if (geographicRecords.length === 0) {
    return t('no_spatial_commons', 'Keine räumlich öffentlich belegten Commons in dieser Auswahl. Katalogabdeckung nicht bewertet.');
  }
  const counts = new Map(COMMONS_TYPE_VALUES.map((type) => [type, 0]));
  for (const record of geographicRecords) {
    const type = deriveCommonsType(record);
    counts.set(type, (counts.get(type) ?? 0) + 1);
  }
  const distribution = COMMONS_TYPE_VALUES
    .filter((type) => (counts.get(type) ?? 0) > 0)
    .map((type) => `${counts.get(type)} ${commonsTypeLabel(type, LOCALE)}`)
    .join(', ');
  return t('spatial_summary', '{count} räumlich öffentlich belegte Commons: {distribution}. Katalogabdeckung nicht bewertet; keine Dichteaussage. Kleine Gruppen oder kleine Filterreste ungefährer Orte werden ohne Zahl und Art zurückgehalten.', { count: geographicRecords.length, distribution });
}

function renderTextView() {
  const visible = orderedVisibleRecords();
  syncPresentationBudgets();
  const presented = visible.slice(0, runtime.textPresentationLimit);
  // Keep a map-selected identity visible when it falls beyond the first page.
  const selectedIndex = visible.findIndex(({ id }) => id === runtime.state.project);
  if (selectedIndex >= presented.length && presented.length > 0) {
    presented[presented.length - 1] = visible[selectedIndex];
  }
  const visibleIds = new Set(presented.map(({ id }) => id));
  const catalog = document.querySelector('#catalog');
  for (const record of presented) {
    if (!catalog?.querySelector(`.catalog-card[data-commonproject-id="${CSS.escape(record.id)}"]`)) catalog?.append(createRuntimeCatalogCard(record));
  }
  catalog?.querySelectorAll('.catalog-card[data-commonproject-id]').forEach((card) => {
    card.hidden = !visibleIds.has(card.dataset.commonprojectId);
  });
  for (const record of presented) {
    const card = catalog?.querySelector('.catalog-card[data-commonproject-id="' + CSS.escape(record.id) + '"]');
    if (card) catalog.append(card);
  }
  renderLayerButtons(elements.textLayerButtons);
  renderDigitalBreadcrumb(elements.textLayerBreadcrumb, elements.textLayerCurrent);
  const total = visible.length;
  const countText = presented.length < total
    ? t('shown_of_commons', '{shown} von {total} Commons angezeigt', { shown: presented.length, total })
    : commonsCount(total);
  elements.textCount.textContent = `${countText}. ${geographicSelectionSummary(visible)}`;
  elements.textEmpty.hidden = total !== 0;
  elements.textShowMore.hidden = presented.length >= total;
  if (presented.length < total) {
    const increment = Math.min(TEXT_IDENTITY_DOM_LIMIT, total - presented.length);
    elements.textShowMore.textContent = t('more_commons', 'Weitere {count} Commons anzeigen', { count: increment });
    elements.textShowMore.setAttribute('aria-label', t('more_commons_aria', 'Weitere {count} von insgesamt {total} Commons anzeigen', { count: increment, total }));
  }
}

function updateSphereResultVisibility() {
  const visible = visibleRecords();
  const visibleIds = new Set(visible.map(({ id }) => id));
  const digitalView = visibleDigitalView();
  const identityLevel = digitalView.children.length > 0 && digitalView.children.every((node) => node.type === 'identity');
  const focusedPath = runtime.state.view === 'layers' && identityLevel ? serializeDigitalPath(currentDigitalPath()) : null;
  if (focusedPath && focusedPath !== serializeDigitalPath(DIGITAL_ROOT_PATH)) elements.stage.dataset.focusedPath = focusedPath;
  else delete elements.stage.dataset.focusedPath;
  renderSphereRibbons(visible);
  elements.layerDeck.querySelectorAll('.digital-ribbon-item[data-commonproject-id]').forEach((segment) => {
    segment.hidden = !visibleIds.has(segment.dataset.commonprojectId);
  });
  elements.layerDeck.querySelectorAll('.digital-lane[data-layer-id]').forEach((lane) => {
    const selected = focusedPath === lane.dataset.digitalPath;
    const visibleCount = [...lane.querySelectorAll('.digital-ribbon-item')].filter((segment) => !segment.hidden).length;
    lane.classList.toggle('is-focused', selected);
    lane.toggleAttribute('data-layer-hidden', false);
    lane.toggleAttribute('data-empty', visibleCount === 0);
    const focus = lane.querySelector('button.digital-lane-focus');
    if (focus) focus.setAttribute('aria-pressed', String(selected));
  });
  window.requestAnimationFrame(updateLaneOverflow);
}

function replaceList(container, values) {
  container.replaceChildren();
  for (const value of values) {
    const item = document.createElement('li');
    item.textContent = value;
    container.append(item);
  }
}

function replaceLocationList(container, record) {
  const values = recordLocationSummaries(record, LOCALE);
  const locations = Array.isArray(record?.presence?.geographic) ? record.presence.geographic : [];
  container.replaceChildren();
  values.forEach((value, index) => {
    const item = document.createElement('li');
    const contentLabel = locations[index]?.label;
    if (record?._content_locale && contentLabel && value.startsWith(contentLabel)) {
      const label = document.createElement('span');
      label.dataset.contentLanguage = record._content_locale;
      applyContentLanguage(label, record._content_locale);
      label.textContent = contentLabel;
      item.append(label, document.createTextNode(value.slice(contentLabel.length)));
    } else {
      item.textContent = value;
    }
    container.append(item);
  });
}

function replaceLinks(container, links) {
  container.replaceChildren();
  for (const link of links) {
    const url = safeExternalHttpsUrl(link?.url);
    if (!url || !url.startsWith('https://')) continue;
    const item = document.createElement('li');
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.rel = 'external noreferrer';
    anchor.textContent = link.label || url;
    const labelLocale = typeof link?._label_locale === 'string' && link._label_locale.trim()
      ? link._label_locale
      : null;
    applyContentLanguage(anchor, labelLocale, { originalText: !labelLocale });
    if (labelLocale) anchor.dataset.contentLanguage = labelLocale;
    else delete anchor.dataset.contentLanguage;
    item.append(anchor);
    container.append(item);
  }
}

function updateFocusPanel() {
  const record = selectedProjectRecord();
  renderPrimaryOverlayState(record);
  if (!record) { renderFocusRegionalContexts(null); return; }
  elements.focusTitle.textContent = record.title;
  elements.focusSummary.textContent = record.summary;
  applyTitleLanguage(elements.focusTitle, record);
  applyContentLanguage(elements.focusSummary, record._content_locale);
  const filteringActive = Boolean(
    digitalPathFiltered()
    || normalizeQuery(runtime.state.query)
    || hasIntentFilters()
    || hasSpatialFilters()
  );
  const retainedDuringFiltering = filteringActive && !usesInlineLayerProjectDetail(record);
  elements.focus.toggleAttribute('data-retained-during-filtering', retainedDuringFiltering);
  elements.focusSelectionStatus.hidden = !retainedDuringFiltering;
  elements.focusSelectionStatus.textContent = retainedDuringFiltering
    ? t('selection_retained_during_filtering', 'Diese Auswahl bleibt geöffnet, während Suche oder Filter die übrige Ansicht verändern.')
    : '';
  elements.focusPresence.textContent = recordPresentationLabel(record, LOCALE);
  replaceList(elements.focusThemes, (record.themes ?? []).map((theme) => themeLabel(theme, LOCALE)));
  replaceList(elements.focusActions, (record.actions ?? []).map((action) => actionLabel(action, LOCALE)));
  replaceLocationList(elements.focusLocations, record);
  renderFocusRegionalContexts(record);
  elements.focusDigital.textContent = digitalPresenceText(record);
  const digitalContentLanguage = record?._content_locale && record?.presence?.digital?.available && record?.presence?.digital?.label
    ? record._content_locale
    : null;
  applyContentLanguage(elements.focusDigital, digitalContentLanguage);
  const relationLabels = relationLabelsForRecord(record);
  replaceList(elements.focusRelations, relationLabels.length ? relationLabels : [t('relation_none', 'Keine belegte Beziehung veröffentlicht.') ]);
  replaceLinks(elements.focusLinks, record.links ?? []);
  replaceLinks(elements.focusSources, focusSourceLinks(record));
  elements.focusCuration.textContent = curationTextForRecord(record);
  syncCatalogDetailShadowPresentation();
}

function updateSelectionMarks() {
  document.querySelectorAll('[data-commonproject-id]').forEach((element) => {
    const selected = element.dataset.commonprojectId === runtime.state.project;
    element.classList.toggle('is-selected', selected);
    if (element.matches('button') || element.getAttribute('role') === 'button') element.setAttribute('aria-pressed', String(selected));
    if (element.matches('.catalog-card')) element.toggleAttribute('data-selected', selected);
  });
  updateFocusPanel();
  updateRegionalContextLabels();
  updateSemanticLocationLine();
}

function reconcileProjectSelection(records = visibleRecords()) {
  const ids = records === runtime.visibleRecordsCache?.records
    ? visibleRecordIds()
    : new Set(records.map(({ id }) => id));
  if (runtime.layerPreviewProject && !ids.has(runtime.layerPreviewProject)) {
    runtime.layerPreviewProject = null;
    runtime.lastLayerProjectStatus = null;
  }
}

function renderDiscoveryState() {
  reconcileProjectSelection();
  renderLayerPanel();
  renderLayerDeck();
  renderTextView();
  renderDiscoveryResults();
  syncIntentFilterControls();
  updateSphereResultVisibility();
  updatePublicMapData();
  updateCountryMapData();
  updateSelectionMarks();
  const visible = visibleRecords();
  renderRegionalContextLegend(visible);
  const count = visible.length;
  elements.globeResults.textContent = count === 0
    ? t('no_matching_commons', 'Keine Commons entsprechen dieser Suche oder Filterauswahl.')
    : t('current_selection', '{count} Commons in der aktuellen Auswahl. {summary}', { count, summary: geographicSelectionSummary(visible) });
  const contextualCount = visible.filter(record => regionalContexts(record.id).length).length;
  if (contextualCount) {
    const contextCount = document.createElement('span');
    applyContentLanguage(contextCount, regionalContextLocale());
    contextCount.textContent = regionalContextLocale() === 'de'
      ? contextualCount + ' belegte Regions-/Netzwerkbezüge'
      : contextualCount + ' documented regional/network contexts';
    elements.globeResults.append(document.createTextNode(' · '), contextCount);
  }
  elements.globeResults.toggleAttribute('data-empty', count === 0);
  elements.search.value = runtime.state.query;
  elements.layerSearch.value = runtime.state.query;
  elements.searchClear.hidden = runtime.state.query.length === 0;
  elements.stage.dataset.digitalTreeConstructions = String(digitalPresentationTreeConstructionCount());
}

function currentUrlState() {
  const preserveOverviewCamera = (
    runtime.state.view === 'layers'
    || runtime.viewPhase === 'preparing-overview'
    || runtime.viewPhase === 'leaving-layers'
  ) && runtime.previousGlobeCamera;
  const camera = preserveOverviewCamera
    ? runtime.previousGlobeCamera
    : (runtime.privateCameraActive
      ? runtime.shareableCamera
      : (runtime.mapReady ? mapCamera(runtime.map) : runtime.state.camera));
  return { ...runtime.state, camera };
}

function syncTextSkipLinkHref() {
  // Keep the static recovery fragment until runtime startup has fully succeeded.
  if (document.querySelector('[data-static-catalog-fallback]')) return;
  const target = new URL(location.href);
  target.searchParams.set('surface', 'text');
  target.hash = 'text-view';
  elements.skipLink.setAttribute('href', `${target.pathname}${target.search}${target.hash}`);
}

function writeHistory(mode = 'replace') {
  if (runtime.applyingHistory) return;
  const state = currentUrlState();
  const url = `${location.pathname}${searchFromState(state)}${location.hash}`;
  const publicHistoryState = { ...state, nearbyOrigin: null, nearbyRadiusMeters: null };
  history[mode === 'push' ? 'pushState' : 'replaceState']({ commonworld: publicHistoryState }, '', url);
  syncTextSkipLinkHref();
}

function scheduleCameraHistory() {
  window.clearTimeout(runtime.historyTimer);
  runtime.historyTimer = window.setTimeout(() => writeHistory('replace'), 180);
}

function performSpatialNavigation(identifier, viewId = null) {
  const publicMapData = runtime.catalogProjection?.publicMapFeatureCollection() ?? { type: 'FeatureCollection', features: [] };
  const contexts = regionalContexts(identifier);
  const views = contexts.flatMap(context => context.navigation_views ?? []);
  const view = viewId ? views.find(item => item.id === viewId) : (
    contexts.length === 1 && contexts[0].reference.kind !== 'distributed_network' && views.length === 1 ? views[0] : null
  );
  if (viewId && !view) return false;
  let target = viewId ? null : publicProjectNavigationTarget(publicMapData, identifier);
  if (!target && !viewId && !view) target = referenceNavigationTarget(runtime.recordsById.get(identifier));
  if (!target && view) {
    const [west, south, east, north] = view.view_bounds;
    target = { kind: 'regional-context', bounds: [[west, south], [east, north]], viewId: view.id };
  }
  runtime.pendingSpatialProject = null;
  runtime.pendingRegionalView = null;
  if (!target) {
    elements.stage.dataset.lastSpatialResult = (contexts.length ? 'regional-network:' : 'coordinate-free:') + identifier;
    return false;
  }

  closeDiscovery({ restoreFocus: false });
  if (runtime.privateCameraActive) runtime.privateCameraReleasePending = true;
  if (runtime.state.surface !== 'globe') setPresentation('globe', { historyMode: null });
  if (runtime.state.view === 'layers' || runtime.viewPhase !== 'overview') {
    closeLayerView({ historyMode: null, instant: true, restoreFocus: false });
  }
  ensureMap();
  if (!runtime.mapReady) {
    runtime.pendingSpatialProject = identifier;
    runtime.pendingRegionalView = target.viewId ?? null;
    elements.stage.dataset.lastSpatialResult = 'pending:' + identifier;
    return true;
  }

  const duration = reducedMotion.matches ? 0 : 520;
  if (target.kind === 'point') {
    applyCamera({
      center: target.center,
      zoom: target.zoom,
      bearing: 0,
      pitch: 0,
      padding: { top: 96, right: 56, bottom: 72, left: 56 },
    }, { instant: duration === 0, duration });
  } else {
    elements.stage.dataset.lastCameraCommand = duration === 0 ? 'fitBounds-instant' : 'fitBounds';
    elements.stage.dataset.lastCameraDuration = String(duration);
    runtime.map.fitBounds(target.bounds, {
      padding: { top: 112, right: 72, bottom: 88, left: 72 },
      maxZoom: target.kind === 'regional-context' ? 8 : 15,
      duration,
      essential: false,
    });
  }
  elements.stage.dataset.lastSpatialResult = target.kind + ':' + identifier;
  if (target.kind === 'regional-context') elements.stage.dataset.lastRegionalView = target.viewId;
  else delete elements.stage.dataset.lastRegionalView;
  return true;
}

function selectProject(identifier, { historyMode = 'push', focus = true, trigger = document.activeElement, navigateSpatial = false } = {}) {
  if (!runtime.recordsById.has(identifier)) return;
  if (trigger instanceof Element && !elements.focus.contains(trigger)) runtime.focusReturnTarget = trigger;
  if (!elements.discoveryPanel.hidden) closeDiscovery({ restoreFocus: false });
  runtime.pendingSpatialProject = null;
  runtime.pendingRegionalView = null;
  runtime.state.project = identifier;
  renderDiscoveryState();
  void observeCatalogRecordShadow(identifier);
  if (navigateSpatial) performSpatialNavigation(identifier);
  if (historyMode) writeHistory(historyMode);
  if (focus) elements.focus.focus({ preventScroll: true });
}

function isVisibleFocusTarget(target) {
  return target instanceof Element
    && typeof target.focus === 'function'
    && target.isConnected
    && target.getClientRects().length > 0
    && !target.matches(':disabled, input[type="hidden"]')
    && !target.closest('[hidden], [inert], [aria-hidden="true"]');
}


function visibleProjectTrigger(identifier) {
  const escaped = CSS.escape(identifier);
  const candidates = [
    ...document.querySelectorAll(`.digital-ribbon-item[data-commonproject-id="${escaped}"], .catalog-select[data-commonproject-id="${escaped}"]`),
  ];
  return candidates.find(isVisibleFocusTarget) ?? null;
}

function clearProject({ historyMode = 'push', restoreFocus = true } = {}) {
  const closingIdentifier = runtime.state.project;
  runtime.pendingSpatialProject = null;
  runtime.pendingRegionalView = null;
  runtime.state.project = null;
  void observeCatalogRecordShadow(null);
  runtime.layerPreviewProject = null;
  renderLayerProjectDetail();
  updateSelectionMarks();
  if (historyMode) writeHistory(historyMode);
  if (restoreFocus && closingIdentifier) {
    const remembered = isVisibleFocusTarget(runtime.focusReturnTarget) ? runtime.focusReturnTarget : null;
    const surfaceFallback = runtime.state.surface === 'text' ? elements.search : elements.globeReset;
    const target = remembered ?? visibleProjectTrigger(closingIdentifier) ?? surfaceFallback;
    target?.focus({ preventScroll: true });
    runtime.focusReturnTarget = null;
  }
}

function projectMatchesDigitalState(identifier, state = runtime.state) {
  const record = identifier ? runtime.recordsById.get(identifier) : null;
  if (!record) return false;
  if (state.layer) return deriveLayer(record) === state.layer;
  return digitalPathContainsRecord(state.digitalPath ?? DIGITAL_ROOT_PATH, record);
}

function setPendingHierarchyFocus(pathKey, attempt = null) {
  runtime.pendingHierarchyFocusPath = pathKey;
  if (pathKey) {
    elements.stage.dataset.pendingHierarchyFocusPath = pathKey;
    if (Number.isInteger(attempt)) elements.stage.dataset.hierarchyFocusAttempt = String(attempt);
    return;
  }
  delete elements.stage.dataset.pendingHierarchyFocusPath;
  delete elements.stage.dataset.hierarchyFocusAttempt;
}

function hierarchyFocusSurfaceReady() {
  if (runtime.state.surface === 'text') return !elements.textView.hidden;
  return runtime.state.view === 'layers'
    && runtime.viewPhase === 'layers'
    && elements.layerPanel.hasAttribute('data-visible')
    && !elements.layerPanel.hidden
    && !elements.layerPanel.hasAttribute('inert');
}

function isVisibleHierarchyFocusTarget(
  target = document.activeElement,
  pathKey = serializeDigitalPath(runtime.state.digitalPath),
) {
  if (!isVisibleFocusTarget(target)) return false;
  if (target.matches('.digital-lane-scroll')) {
    return target.closest('.digital-lane')?.dataset.digitalPath === pathKey;
  }
  if (!target.matches([
    '.digital-lane-focus',
    '#layer-breadcrumb .digital-breadcrumb-item',
    '#text-layer-breadcrumb .digital-breadcrumb-item',
    '#text-layer-buttons .layer-filter',
  ].join(', '))) return false;
  return target.dataset.digitalPath === pathKey || target.getAttribute('aria-current') === 'page';
}

function focusVisibleHierarchyControl(pathKey) {
  const textSelectors = [
    '#text-layer-breadcrumb .digital-breadcrumb-item[aria-current="page"]',
    `#text-layer-buttons .layer-filter[data-digital-path="${CSS.escape(pathKey)}"]`,
    '#text-layer-buttons .layer-filter',
  ];
  const globeSelectors = [
    `.digital-lane[data-digital-path="${CSS.escape(pathKey)}"] button.digital-lane-focus`,
    `.digital-lane[data-digital-path="${CSS.escape(pathKey)}"] .digital-lane-scroll`,
    '#layer-breadcrumb .digital-breadcrumb-item[aria-current="page"]',
  ];
  const selectors = runtime.state.surface === 'text'
    ? [...textSelectors, ...globeSelectors]
    : [...globeSelectors, ...textSelectors];
  const target = selectors
    .map((selector) => document.querySelector(selector))
    .find(isVisibleFocusTarget);
  target?.focus({ preventScroll: true });
  return target ?? null;
}

function flushPendingHierarchyFocus() {
  const pathKey = runtime.pendingHierarchyFocusPath;
  if (!pathKey || !hierarchyFocusSurfaceReady()) return null;
  const target = focusVisibleHierarchyControl(pathKey);
  if (!target) return null;
  setPendingHierarchyFocus(null);
  window.clearTimeout(runtime.hierarchyFocusTimer);
  runtime.hierarchyFocusTimer = null;
  return target;
}

const HIERARCHY_FOCUS_RETRY_DELAYS_MS = [0, 50, 150, 400, 900, 1800, 3600];

function scheduleHierarchyFocus(pathKey) {
  let attempt = 0;
  setPendingHierarchyFocus(pathKey, attempt);
  window.clearTimeout(runtime.hierarchyFocusTimer);
  const tryFocus = () => {
    runtime.hierarchyFocusTimer = null;
    if (runtime.pendingHierarchyFocusPath !== pathKey) return;
    if (flushPendingHierarchyFocus()) return;
    attempt += 1;
    setPendingHierarchyFocus(pathKey, attempt);
    if (attempt >= HIERARCHY_FOCUS_RETRY_DELAYS_MS.length) return;
    runtime.hierarchyFocusTimer = window.setTimeout(tryFocus, HIERARCHY_FOCUS_RETRY_DELAYS_MS[attempt]);
  };
  runtime.hierarchyFocusTimer = window.setTimeout(tryFocus, HIERARCHY_FOCUS_RETRY_DELAYS_MS[attempt]);
}

function setDigitalPath(path, { historyMode = 'push', focusHierarchy = true } = {}) {
  const normalized = normalizeDigitalPathForApp(path);
  const closesProject = Boolean(runtime.state.project) && !projectMatchesDigitalState(runtime.state.project, {
    ...runtime.state,
    layer: null,
    digitalPath: normalized.path,
  });
  runtime.state.digitalPath = normalized.path;
  runtime.state.layer = null;
  runtime.layerPreviewProject = null;
  runtime.lastLayerProjectStatus = null;
  if (closesProject) {
    runtime.state.project = null;
    runtime.focusReturnTarget = null;
  }
  runtime.visibleRecordsCache = null;
  renderDiscoveryState();
  if (focusHierarchy && (closesProject || runtime.state.view === 'layers' || runtime.state.surface === 'text')) {
    scheduleHierarchyFocus(normalized.pathKey);
  }
  if (historyMode) writeHistory(historyMode);
}

function normalizeDigitalPathForApp(path) {
  const normalized = normalizeDigitalPath(path);
  if (!normalized.valid) return { path: DIGITAL_ROOT_PATH, pathKey: serializeDigitalPath(DIGITAL_ROOT_PATH) };
  const tree = runtime.digitalTree ?? treeForRecords(runtime.records);
  const current = tree.nodesByPath.get(normalized.pathKey);
  if (!current) {
    return { path: DIGITAL_ROOT_PATH, pathKey: serializeDigitalPath(DIGITAL_ROOT_PATH) };
  }
  return normalized;
}

function setQuery(value, { historyMode = 'replace' } = {}) {
  runtime.state.query = normalizeQuery(value);
  renderDiscoveryState();
  window.clearTimeout(runtime.searchTimer);
  if (historyMode) runtime.searchTimer = window.setTimeout(() => writeHistory(historyMode), 150);
}

/**
 * Refresh the sphere opacity and hidden-state attribute.
 *
 * @returns {boolean} true when a visible DOM property changed.
 */
function updateSphereOpacity({ globeDiameter = null, size = null } = {}) {
  const immersive = runtime.state.view === 'layers' || runtime.viewPhase !== 'overview';
  let globeViewportRatio = 0;
  let opacity = 1;
  if (!immersive && runtime.mapReady) {
    const bounds = size ?? currentStageSize();
    const suppliedDiameter = globeDiameter !== null && globeDiameter !== undefined
      ? Number(globeDiameter)
      : Number.NaN;
    const measuredDiameter = Number.isFinite(suppliedDiameter)
      ? suppliedDiameter
      : runtime.sphereMetrics.globeDiameter;
    globeViewportRatio = measuredDiameter / Math.max(1, Math.min(bounds.width, bounds.height));
    opacity = sphereOpacityForGlobeRatio(globeViewportRatio);
  }
  let visualChanged = setStylePropertyIfChanged(elements.sphere, '--sphere-opacity', String(opacity));
  visualChanged = setAttributePresenceIfChanged(elements.sphere, 'data-hidden-local', opacity === 0) || visualChanged;
  runtime.sphereMetrics.globeViewportRatio = globeViewportRatio;
  return visualChanged;
}

function projectedGlobeGeometry(center, projectedCenter) {
  const horizon = globeHorizonCoordinates(center).map(({ lng, lat }) => runtime.map.project([lng, lat]));
  return projectedGlobeCircle({ center: projectedCenter, horizon });
}

function updateSphereVisuals({ geometry, size, detailLevel }) {
  const x = `${quantizeSpherePixel(geometry.x)}px`;
  const y = `${quantizeSpherePixel(geometry.y)}px`;
  const diameter = `${quantizeSpherePixel(geometry.diameter)}px`;
  const fontSize = `${sphereRingFontSize({ diameter: geometry.diameter, detailLevel })}px`;
  const strokeWidth = `${sphereRingStrokeWidth({ diameter: geometry.diameter })}px`;
  let visualChanged = false;
  visualChanged = setStylePropertyIfChanged(elements.stage, '--sphere-x', x) || visualChanged;
  visualChanged = setStylePropertyIfChanged(elements.stage, '--sphere-y', y) || visualChanged;
  visualChanged = setStylePropertyIfChanged(elements.stage, '--sphere-size', diameter) || visualChanged;
  visualChanged = setStylePropertyIfChanged(elements.sphere, '--sphere-ring-font-size', fontSize) || visualChanged;
  visualChanged = setStylePropertyIfChanged(elements.sphere, '--sphere-ring-stroke-width', strokeWidth) || visualChanged;
  runtime.sphereMetrics.globeDiameter = geometry.globeDiameter;
  visualChanged = updateSphereOpacity({ globeDiameter: geometry.globeDiameter, size }) || visualChanged;
  return visualChanged;
}

function publishSphereDiagnostics({ projectedCenter, geometry, sideView, detailLevel }) {
  runtime.sphereGeometryDiagnosticPublishCount += 1;
  setDatasetIfChanged(elements.stage, 'mapProjectedCenterX', Number(projectedCenter.x.toFixed(2)));
  setDatasetIfChanged(elements.stage, 'mapProjectedCenterY', Number(projectedCenter.y.toFixed(2)));
  setDatasetIfChanged(elements.stage, 'sphereX', quantizeSpherePixel(geometry.x));
  setDatasetIfChanged(elements.stage, 'sphereY', quantizeSpherePixel(geometry.y));
  setDatasetIfChanged(elements.stage, 'sphereSize', quantizeSpherePixel(geometry.diameter));
  setDatasetIfChanged(elements.stage, 'globeDiameter', quantizeSpherePixel(geometry.globeDiameter));
  setDatasetIfChanged(elements.stage, 'globeGeometrySource', sideView ? 'side-view-layout' : 'maplibre-projected-horizon');
  setDatasetIfChanged(elements.sphere, 'detailLevel', detailLevel);
  setDatasetIfChanged(elements.stage, 'sphereDetailLevel', detailLevel);
  setDatasetIfChanged(elements.stage, 'mapZoom', Number(runtime.map.getZoom().toFixed(4)));
  setDatasetIfChanged(elements.stage, 'mapRenders', runtime.mapRenderCount);
  setDatasetIfChanged(
    elements.stage,
    'globeViewportRatio',
    Number(runtime.sphereMetrics.globeViewportRatio.toFixed(4)),
  );
  setDatasetIfChanged(elements.stage, 'sphereGeometryCommits', runtime.sphereGeometryCommitCount);
  setDatasetIfChanged(elements.stage, 'sphereGeometryEvaluations', runtime.sphereGeometryEvaluationCount);
  setDatasetIfChanged(elements.stage, 'sphereGeometryDiagnosticPublishes', runtime.sphereGeometryDiagnosticPublishCount);
}

function updateSphereGeometry({ publishDiagnostics = true } = {}) {
  if (!runtime.mapReady || elements.globeSurface.hidden) return;
  runtime.sphereGeometryEvaluationCount += 1;
  const size = currentStageSize();
  const padding = typeof runtime.map.getPadding === 'function' ? runtime.map.getPadding() : {};
  // Camera flights keep the MapLibre-projected overview geometry; side layout is
  // used only after entry has settled and during invisible return preparation.
  const sideView = runtime.viewPhase === 'layers' || runtime.viewPhase === 'preparing-overview';
  const center = runtime.map.getCenter();
  const projectedCenter = runtime.map.project(center);
  const globe = sideView ? null : projectedGlobeGeometry(center, projectedCenter);
  const geometry = sphereLayout({
    width: size.width,
    height: size.height,
    padding,
    globe,
    sideView,
  });
  const detailLevel = sphereDetailLevel({ diameter: geometry.diameter, sideView });
  const ringDetailLevel = compactSphereViewport.matches && detailLevel === 'names' ? 'compact' : detailLevel;
  const detailLevelChanged = setDatasetIfChanged(elements.sphere, 'detailLevel', detailLevel);
  const ringDetailLevelChanged = setDatasetIfChanged(elements.sphere, 'ringDetailLevel', ringDetailLevel);
  setDatasetIfChanged(elements.stage, 'sphereDetailLevel', detailLevel);
  const visualChanged = updateSphereVisuals({ geometry, size, detailLevel });
  if (detailLevelChanged || ringDetailLevelChanged) applySphereRingDetail(ringDetailLevel);
  if (visualChanged || detailLevelChanged || ringDetailLevelChanged) runtime.sphereGeometryCommitCount += 1;
  if (publishDiagnostics) {
    publishSphereDiagnostics({
      projectedCenter,
      geometry,
      sideView,
      detailLevel,
    });
  }
}

function sampleSphereGeometry(timestamp = performance.now()) {
  if (!runtime.mapReady) return;
  const delta = timestamp - runtime.mapGeometryLastAt;
  if (delta < MAP_GEOMETRY_SAMPLE_INTERVAL_MS) return;
  runtime.mapGeometryLastAt = timestamp;
  runtime.mapGeometrySampleCount += 1;
  const publishDiagnostics = sampledDiagnosticPublicationDue(
    runtime.mapGeometrySampleCount,
    MAP_GEOMETRY_DIAGNOSTIC_SAMPLE_INTERVAL,
  );
  updateSphereGeometry({ publishDiagnostics });
}

function flushSphereGeometry() {
  runtime.mapGeometryLastAt = performance.now();
  // Forced layout flushes keep geometry visually current during a camera flight,
  // while the render sampler remains the sole owner of movement diagnostics.
  updateSphereGeometry({ publishDiagnostics: !runtime.mapMoving });
}

function layerCamera(camera = null) {
  const current = camera ?? (runtime.mapReady ? mapCamera(runtime.map) : runtime.state.camera);
  return {
    ...digitalLayerCamera(current),
    offset: [-Math.min(240, window.innerWidth * 0.18), 0],
  };
}

function smoothCameraEasing(progress) {
  const remaining = 1 - Math.min(1, Math.max(0, progress));
  return 1 - remaining * remaining * remaining * remaining;
}

function applyCamera(camera, { instant = false, duration = 260 } = {}) {
  if (!runtime.map) return;
  const options = {
    center: camera.center ?? [camera.lng, camera.lat],
    zoom: camera.zoom,
    bearing: camera.bearing,
    pitch: camera.pitch,
    padding: camera.padding ?? { top: 0, right: 0, bottom: 0, left: 0 },
    offset: camera.offset ?? [0, 0],
  };
  const useJump = instant || reducedMotion.matches;
  elements.stage.dataset.lastCameraCommand = useJump ? 'jumpTo' : 'easeTo';
  elements.stage.dataset.lastCameraDuration = useJump ? '0' : String(duration);
  if (useJump) runtime.map.jumpTo(options);
  else runtime.map.easeTo({ ...options, duration, easing: smoothCameraEasing, essential: false });
}

function clearViewTransition() {
  runtime.cameraFlightGeneration += 1;
  runtime.cameraFlightCleanup?.();
  runtime.cameraFlightCleanup = null;
  runtime.viewTransitionCleanup?.();
  runtime.viewTransitionCleanup = null;
  window.clearTimeout(runtime.layerReturnFocusTimer);
  runtime.layerReturnFocusTimer = null;
}

function startCameraFlight(camera, { instant = false, duration = 260, onSettled = () => {} } = {}) {
  clearViewTransition();
  const generation = runtime.cameraFlightGeneration;
  elements.stage.dataset.cameraFlightSettlement = 'pending';
  const map = runtime.map;
  if (!map) {
    elements.stage.dataset.cameraFlightSettlement = 'map-unavailable';
    if (generation === runtime.cameraFlightGeneration) onSettled();
    return;
  }
  let completed = false;
  let fallbackTimer = null;
  let stopSettleTimer = null;
  let fallbackActive = false;
  let applyingFallbackTarget = false;
  const mapIsMoving = () => typeof map.isMoving === 'function' && map.isMoving();
  const complete = (settlement) => {
    if (completed || generation !== runtime.cameraFlightGeneration) return false;
    // A moveend listener can race MapLibre's final moving state. Never let a
    // timer or an early event replace the projected camera with side layout.
    if (mapIsMoving()) return false;
    completed = true;
    elements.stage.dataset.cameraFlightSettlement = settlement;
    runtime.cameraFlightCleanup?.();
    runtime.cameraFlightCleanup = null;
    onSettled();
    return true;
  };
  const settleAtFallbackTarget = () => {
    if (completed || generation !== runtime.cameraFlightGeneration || mapIsMoving()) return false;
    applyingFallbackTarget = true;
    applyCamera(camera, { instant: true, duration: 0 });
    applyingFallbackTarget = false;
    return complete('fallback-stop');
  };
  const onMoveEnd = () => {
    if (fallbackActive) {
      if (!applyingFallbackTarget) settleAtFallbackTarget();
      return;
    }
    complete('moveend');
  };
  // A missing moveend must not advance into side layout while MapLibre is still
  // moving. Bound the intervention, stop the camera, reconcile the exact target,
  // and only settle after an observed idle state. If idle cannot be confirmed,
  // retain the safe flight phase until MapLibre later reports completion.
  fallbackTimer = window.setTimeout(() => {
    if (complete('fallback-idle')) return;
    fallbackActive = true;
    elements.stage.dataset.cameraFlightSettlement = 'fallback-stopping';
    map.stop?.();
    const stopSettleDeadline = performance.now() + 240;
    const settleAfterStop = () => {
      if (settleAtFallbackTarget()) return;
      if (completed || generation !== runtime.cameraFlightGeneration) return;
      if (performance.now() >= stopSettleDeadline) {
        elements.stage.dataset.cameraFlightSettlement = 'fallback-awaiting-idle';
        return;
      }
      stopSettleTimer = window.setTimeout(settleAfterStop, 16);
    };
    settleAfterStop();
  }, Math.max(2000, duration * 3));
  runtime.cameraFlightCleanup = () => {
    map.off('moveend', onMoveEnd);
    window.clearTimeout(fallbackTimer);
    window.clearTimeout(stopSettleTimer);
  };
  // MapLibre easeTo synchronously stops a previous ease and emits its moveend.
  // Subscribe only after issuing this command so that stale event cannot settle
  // the replacement flight. An instant/synchronously completed command is
  // covered by the idle check immediately after subscription.
  applyCamera(camera, { instant, duration });
  map.on('moveend', onMoveEnd);
  if (!mapIsMoving()) complete('already-idle');
}

function sphereVisualOpacity() {
  const value = Number.parseFloat(getComputedStyle(elements.sphere).opacity);
  return Number.isFinite(value) ? value : 0;
}

function forceSphereOpacity(visible) {
  const previousTransition = elements.sphere.style.transition;
  const previousOpacity = elements.sphere.style.opacity;
  elements.sphere.style.transition = 'none';
  elements.sphere.style.opacity = visible ? '1' : '0';
  void elements.sphere.offsetWidth;
  window.setTimeout(() => {
    elements.sphere.style.transition = previousTransition;
    elements.sphere.style.opacity = previousOpacity;
  }, 0);
}

function waitForSphereOpacity({ visible = false, hiddenOpacity = 0.08, fallbackMs = 720, onSettled = () => {} } = {}) {
  const generation = runtime.cameraFlightGeneration;
  let completed = false;
  const targetReached = () => (visible ? sphereVisualOpacity() >= 0.98 : sphereVisualOpacity() <= hiddenOpacity);
  const complete = () => {
    if (completed || generation !== runtime.cameraFlightGeneration) return;
    completed = true;
    runtime.viewTransitionCleanup?.();
    runtime.viewTransitionCleanup = null;
    onSettled();
  };
  const onTransitionEnd = (event) => {
    if (event.target === elements.sphere && event.propertyName === 'opacity' && targetReached()) complete();
  };
  elements.sphere.addEventListener('transitionend', onTransitionEnd);
  const fallbackTimer = window.setTimeout(() => {
    if (!targetReached()) forceSphereOpacity(visible);
    complete();
  }, fallbackMs);
  runtime.viewTransitionCleanup = () => {
    elements.sphere.removeEventListener('transitionend', onTransitionEnd);
    window.clearTimeout(fallbackTimer);
  };
  window.setTimeout(() => {
    if (targetReached()) complete();
  }, 0);
}

function settleLayerViewAfterCamera() {
  waitForSphereOpacity({
    hiddenOpacity: 0.08,
    onSettled: () => finishViewTransition('layers'),
  });
  setViewPhase('settling-layers');
  showLayerState();
}

function startOverviewReturnCamera(targetCamera, duration, restoreFocus) {
  setViewPhase('leaving-layers');
  showLayerState();
  startCameraFlight(targetCamera, {
    duration,
    onSettled: () => finishViewTransition('overview', { restoreFocus }),
  });
}

function prepareOverviewReturn(targetCamera, duration, restoreFocus) {
  waitForSphereOpacity({
    hiddenOpacity: 0.02,
    onSettled: () => startOverviewReturnCamera(targetCamera, duration, restoreFocus),
  });
  setViewPhase('preparing-overview');
  showLayerState();
}

function setViewPhase(phase) {
  const allowed = new Set(['overview', 'entering-layers', 'settling-layers', 'layers', 'preparing-overview', 'leaving-layers']);
  runtime.viewPhase = allowed.has(phase) ? phase : 'overview';
  elements.stage.dataset.viewPhase = runtime.viewPhase;
  elements.stage.dataset.viewPhaseStartedAt = String(performance.now());
  if (runtime.viewPhase === 'entering-layers') {
    delete elements.stage.dataset.layerPanelVisibleAt;
    delete elements.stage.dataset.layerSettlingStartedAt;
  }
  if (runtime.viewPhase === 'settling-layers') {
    elements.stage.dataset.layerSettlingStartedAt = elements.stage.dataset.viewPhaseStartedAt;
  }
  if (runtime.viewPhase === 'preparing-overview' || runtime.viewPhase === 'leaving-layers') {
    elements.stage.dataset.layerReturnStartedAt = elements.stage.dataset.viewPhaseStartedAt;
  }
  updateSphereGeometry();
  if (!runtime.mapReady) updateSphereOpacity();
}

function showLayerState() {
  const journeyActive = runtime.state.surface === 'globe' && (runtime.state.view === 'layers' || runtime.viewPhase !== 'overview');
  const panelMounted = runtime.state.surface === 'globe' && runtime.viewPhase === 'layers';
  const panelVisible = panelMounted && runtime.layerPanelReady;
  elements.stage.classList.toggle('layer-view-open', journeyActive);
  elements.stage.classList.toggle('layer-view-settled', runtime.viewPhase === 'layers');
  elements.layerPanel.hidden = !panelMounted;
  elements.layerPanel.toggleAttribute('data-visible', panelVisible);
  elements.layerPanel.toggleAttribute('inert', !panelVisible);
  elements.layerToggle.setAttribute('aria-expanded', String(runtime.state.view === 'layers'));
  elements.layerDeck.toggleAttribute('inert', !panelVisible);
  elements.layerDeck.setAttribute('aria-hidden', String(!panelVisible));
  elements.sphere.setAttribute('aria-hidden', String(runtime.viewPhase === 'layers'));
  elements.map.toggleAttribute('inert', journeyActive);
  elements.layerToggle.toggleAttribute('inert', journeyActive);
  elements.orientationBar.toggleAttribute('inert', journeyActive);
  if (journeyActive) {
    elements.map.setAttribute('aria-hidden', 'true');
    elements.layerToggle.setAttribute('aria-hidden', 'true');
    elements.sphereEdge.setAttribute('aria-hidden', 'true');
    elements.sphereEdge.setAttribute('tabindex', '-1');
    elements.orientationBar.setAttribute('aria-hidden', 'true');
  } else {
    elements.map.removeAttribute('aria-hidden');
    elements.layerToggle.removeAttribute('aria-hidden');
    elements.sphereEdge.removeAttribute('aria-hidden');
    elements.sphereEdge.setAttribute('tabindex', '0');
    elements.orientationBar.removeAttribute('aria-hidden');
    elements.layerPanel.removeAttribute('data-closing');
  }
  scheduleFocusOverlapInteractivity();
}

const LAYER_RETURN_FOCUS_RETRY_DELAYS_MS = [0, 50, 150, 400];

function restoreLayerReturnFocus() {
  const target = runtime.layerReturnTarget instanceof Element && runtime.layerReturnTarget.isConnected
    ? runtime.layerReturnTarget
    : elements.layerToggle;
  runtime.layerReturnTarget = null;
  let attempt = 0;
  const tryFocus = () => {
    runtime.layerReturnFocusTimer = null;
    if (document.activeElement === target) return;
    const active = document.activeElement;
    const userSelectedAnotherTarget = active !== document.body
      && active !== document.documentElement
      && isVisibleFocusTarget(active);
    if (attempt > 0 && userSelectedAnotherTarget) return;
    if (isVisibleFocusTarget(target)) target.focus({ preventScroll: true });
    if (document.activeElement === target) return;
    attempt += 1;
    if (attempt >= LAYER_RETURN_FOCUS_RETRY_DELAYS_MS.length) return;
    runtime.layerReturnFocusTimer = window.setTimeout(tryFocus, LAYER_RETURN_FOCUS_RETRY_DELAYS_MS[attempt]);
  };
  runtime.layerReturnFocusTimer = window.setTimeout(tryFocus, LAYER_RETURN_FOCUS_RETRY_DELAYS_MS[attempt]);
}

function finishViewTransition(phase, { restoreFocus = false } = {}) {
  clearViewTransition();
  runtime.layerPanelReady = false;
  setViewPhase(phase);
  showLayerState();
  const focusOverlapActive = !elements.focus.hidden
    && runtime.activeOverlay === null
    && Boolean(selectedProjectRecord());
  if (phase === 'overview' && !focusOverlapActive) {
    clearFocusOverlapInteractivity({ cancelFrame: false });
  }
  if (phase === 'layers') {
    window.requestAnimationFrame(() => {
      if (runtime.viewPhase !== 'layers' || runtime.state.view !== 'layers') return;
      runtime.layerPanelReady = true;
      elements.stage.dataset.layerPanelVisibleAt = String(performance.now());
      showLayerState();
      const hierarchyTarget = flushPendingHierarchyFocus()
        ?? (isVisibleHierarchyFocusTarget() ? document.activeElement : null);
      if (!hierarchyTarget) {
        elements.layerClose.focus({ preventScroll: true });
        if (runtime.pendingHierarchyFocusPath) scheduleHierarchyFocus(runtime.pendingHierarchyFocusPath);
      }
    });
  }
  if (phase === 'overview' && restoreFocus) restoreLayerReturnFocus();
}

function openLayerView({ historyMode = 'push', cameraState = null, instant = false, trigger = document.activeElement } = {}) {
  if (cameraState) runtime.previousGlobeCamera = { ...cameraState };
  else if (runtime.state.view !== 'layers') runtime.previousGlobeCamera = runtime.mapReady ? mapCamera(runtime.map) : runtime.state.camera;
  if (runtime.state.view !== 'layers') {
    runtime.layerReturnTarget = trigger === elements.sphereEdge
      ? elements.sphereEdge
      : (trigger instanceof HTMLElement ? trigger : elements.layerToggle);
  }
  runtime.state.view = 'layers';
  clearViewTransition();
  const duration = instant || cameraState || reducedMotion.matches || !runtime.mapReady ? 0 : DIGITAL_LAYER_TRANSITION_MS;
  elements.layerPanel.removeAttribute('data-closing');
  closeLayerDiscovery();
  renderLayerPanel();
  if (runtime.mapReady) {
    const targetCamera = layerCamera(cameraState);
    if (duration) {
      setViewPhase('entering-layers');
      showLayerState();
      startCameraFlight(targetCamera, {
        duration,
        onSettled: settleLayerViewAfterCamera,
      });
    } else {
      startCameraFlight(targetCamera, {
        instant: true,
        duration: 0,
        onSettled: () => finishViewTransition('layers'),
      });
    }
  } else if (duration) {
    setViewPhase('entering-layers');
    showLayerState();
  } else {
    finishViewTransition('layers');
  }
  if (historyMode) writeHistory(historyMode);
}

function closeLayerView({ historyMode = 'push', cameraState = null, preserveLayer = false, instant = false, restoreFocus = true } = {}) {
  const wasOpen = runtime.state.view === 'layers' || runtime.viewPhase !== 'overview';
  const currentPhase = runtime.viewPhase;
  runtime.layerPanelReady = false;
  closeLayerDiscovery();
  runtime.state.view = 'globe';
  runtime.state.layer = null;
  clearViewTransition();
  const duration = instant || reducedMotion.matches || !runtime.mapReady ? 0 : DIGITAL_LAYER_TRANSITION_MS;
  renderDiscoveryState();
  const targetCamera = cameraState ?? runtime.previousGlobeCamera ?? runtime.state.camera;
  if (wasOpen && runtime.mapReady && duration) {
    elements.layerPanel.dataset.closing = 'true';
    if (currentPhase === 'layers' || currentPhase === 'preparing-overview') {
      prepareOverviewReturn(targetCamera, duration, restoreFocus);
    } else {
      startOverviewReturnCamera(targetCamera, duration, restoreFocus);
    }
  } else if (runtime.mapReady) {
    startCameraFlight(targetCamera, {
      instant: true,
      duration: 0,
      onSettled: () => finishViewTransition('overview', { restoreFocus: wasOpen && restoreFocus }),
    });
  } else {
    finishViewTransition('overview', { restoreFocus: wasOpen && restoreFocus });
  }
  if (historyMode) writeHistory(historyMode);
}

function closeLayerDiscovery({ restoreFocus = false } = {}) {
  elements.layerDiscovery.hidden = true;
  elements.layerSearchToggle.setAttribute('aria-expanded', 'false');
  if (restoreFocus) elements.layerSearchToggle.focus({ preventScroll: true });
}

function toggleLayerDiscovery() {
  const opening = elements.layerDiscovery.hidden;
  elements.layerDiscovery.hidden = !opening;
  elements.layerSearchToggle.setAttribute('aria-expanded', String(opening));
  if (opening) {
    renderLayerPanel();
    elements.layerSearch.focus({ preventScroll: true });
  }
}

const SETTINGS_FOCUSABLE_SELECTOR = 'a[href], button:not([disabled]), input:not([disabled]):not([type=\"hidden\"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex=\"-1\"])';

function trapSettingsFocus(event) {
  if (event.key !== 'Tab' || runtime.activeOverlay !== 'settings') return false;
  const targets = [...elements.settingsPanel.querySelectorAll(SETTINGS_FOCUSABLE_SELECTOR)].filter(isVisibleFocusTarget);
  if (!targets.length) return false;
  const first = targets[0];
  const last = targets.at(-1);
  const active = document.activeElement;
  if (!elements.settingsPanel.contains(active)) {
    event.preventDefault();
    (event.shiftKey ? last : first).focus({ preventScroll: true });
    return true;
  }
  if (event.shiftKey && active === first) {
    event.preventDefault();
    last.focus({ preventScroll: true });
    return true;
  }
  if (!event.shiftKey && active === last) {
    event.preventDefault();
    first.focus({ preventScroll: true });
    return true;
  }
  return false;
}

function closeSettings({ restoreFocus = true } = {}) {
  const wasOpen = runtime.activeOverlay === 'settings';
  if (wasOpen) setActiveOverlay(null);
  if (restoreFocus && wasOpen) (runtime.settingsReturnTarget ?? elements.settingsToggle).focus({ preventScroll: true });
  runtime.settingsReturnTarget = null;
}

function openSettings({ trigger = elements.settingsToggle } = {}) {
  runtime.settingsReturnTarget = trigger instanceof HTMLElement && trigger.isConnected ? trigger : elements.settingsToggle;
  runtime.discoveryReturnTarget = null;
  setActiveOverlay('settings');
  elements.settingsClose.focus({ preventScroll: true });
}

function updatePresentationControls() {
  for (const button of elements.presentationButtons) {
    const selected = button.dataset.presentationChoice === runtime.state.surface;
    button.setAttribute('aria-checked', String(selected));
    button.classList.toggle('is-selected', selected);
  }
}

function setPresentation(surface, { historyMode = 'push', persist = true } = {}) {
  runtime.state.surface = surface === 'text' ? 'text' : 'globe';
  elements.body.dataset.presentation = runtime.state.surface;
  elements.globeSurface.hidden = runtime.state.surface !== 'globe';
  elements.textView.hidden = runtime.state.surface !== 'text';
  clearViewTransition();
  if (runtime.state.surface === 'text') setViewPhase('overview');
  else if (runtime.state.view === 'layers') setViewPhase('layers');
  showLayerState();
  updatePresentationControls();
  if (persist) persistPresentation(runtime.state.surface);
  if (runtime.state.surface === 'globe') {
    ensureMap();
    window.setTimeout(() => {
      runtime.map?.resize();
      flushSphereGeometry();
    }, 0);
  }
  if (historyMode) writeHistory(historyMode);
}

function resetGlobe() {
  clearViewTransition();
  runtime.previousGlobeCamera = null;
  if (runtime.privateCameraActive) runtime.privateCameraReleasePending = true;
  runtime.pendingPrivateLocationOrigin = null;
  runtime.layerReturnTarget = null;
  runtime.state.view = 'globe';
  setViewPhase('overview');
  runtime.state.layer = null;
  runtime.state.digitalPath = DIGITAL_ROOT_PATH;
  const overviewCamera = responsiveOverviewCamera();
  runtime.state.camera = { ...overviewCamera };
  runtime.shareableCamera = { ...overviewCamera };
  showLayerState();
  renderDiscoveryState();
  if (runtime.mapReady) applyCamera(overviewCamera);
  writeHistory('push');
}

function applyDeepLink(search, { initial = false } = {}) {
  const previousFocus = document.activeElement;
  const next = stateFromSearch(search, runtime.records.map(({ id }) => id));
  const parameters = new URLSearchParams(search);
  if (initial && !parameters.has('surface')) next.surface = storedPresentation();
  // Respect externally shared positions and focus paths. Only an unaddressed
  // overview gets the narrower, viewport-safe initial camera.
  if (initial && !['lng', 'lat', 'z', 'b', 'p', 'project', 'digital_path', 'layer'].some((key) => parameters.has(key))) {
    next.camera = responsiveOverviewCamera();
  }
  runtime.applyingHistory = true;
  runtime.state = next;
  runtime.shareableCamera = { ...next.camera };
  runtime.privateCameraActive = false;
  runtime.privateCameraReleasePending = false;
  runtime.suppressNextCameraHistory = false;
  runtime.pendingPrivateLocationOrigin = null;
  runtime.state.digitalPath = normalizeDigitalPathForApp(next.digitalPath).path;
  if (runtime.state.project && !projectMatchesDigitalState(runtime.state.project, runtime.state)) {
    runtime.state.project = null;
    runtime.focusReturnTarget = null;
  }
  runtime.visibleRecordsCache = null;
  runtime.unfilteredPathRecordsCache = null;
  elements.search.value = next.query;
  setPresentation(next.surface, { historyMode: null, persist: false });
  if (runtime.mapReady) {
    applyCamera(next.camera, { instant: true });
    if (next.view === 'layers') openLayerView({ historyMode: null, cameraState: next.camera, instant: true });
    else closeLayerView({ historyMode: null, cameraState: next.camera, preserveLayer: true, instant: true, restoreFocus: false });
  } else {
    showLayerState();
  }
  renderDiscoveryState();
  void observeCatalogRecordShadow(runtime.state.project);
  if ((next.query || hasIntentFilters() || hasSpatialFilters()) && !runtime.state.project) openDiscovery({ trigger: elements.search });
  else closeDiscovery({ restoreFocus: false });
  runtime.applyingHistory = false;
  syncTextSkipLinkHref();
  if (initial) writeHistory('replace');
  else if (runtime.state.project) elements.focus.focus({ preventScroll: true });
  else if (!isVisibleHierarchyFocusTarget(previousFocus)) {
    scheduleHierarchyFocus(serializeDigitalPath(runtime.state.digitalPath));
  }
  resumeDeferredReleaseCheck();
}


function activateSphereEdge(event) {
  if (Number.isFinite(event?.clientX) && Number.isFinite(event?.clientY)) {
    const mapControl = [...document.querySelectorAll('.maplibregl-ctrl button')].find((button) => {
      const rect = button.getBoundingClientRect();
      return event.clientX >= rect.left && event.clientX <= rect.right && event.clientY >= rect.top && event.clientY <= rect.bottom;
    });
    if (mapControl) {
      event.preventDefault();
      event.stopPropagation();
      elements.stage.dataset.forwardedMapControl = mapControl.getAttribute('aria-label') ?? mapControl.getAttribute('title') ?? 'unknown';
      mapControl.click();
      return;
    }
  }
  delete elements.stage.dataset.forwardedMapControl;
  openLayerView({ trigger: elements.sphereEdge });
}

function syncSphereKeyboardFocus() {
  const visible = runtime.inputModality === 'keyboard' && document.activeElement === elements.sphereEdge;
  elements.sphereFocus.style.display = visible ? 'inline' : 'none';
  syncSphereRingOrbitPlayback();
}

function beginSpherePointer(event) {
  if (event.button !== undefined && event.button !== 0) return;
  elements.sphereFocus.style.display = 'none';
  runtime.spherePointerStart = {
    pointerId: event.pointerId,
    x: event.clientX,
    y: event.clientY,
    at: performance.now(),
  };
  event.currentTarget.setPointerCapture?.(event.pointerId);
  syncSphereRingOrbitPlayback();
}

function endSpherePointer(event) {
  const start = runtime.spherePointerStart;
  runtime.spherePointerStart = null;
  syncSphereRingOrbitPlayback();
  if (!start || start.pointerId !== event.pointerId) return;
  const distance = Math.hypot(event.clientX - start.x, event.clientY - start.y);
  const elapsed = performance.now() - start.at;
  if (distance > 12 || elapsed > 700) return;
  runtime.lastSpherePointerActivation = performance.now();
  activateSphereEdge(event);
}

function cancelSpherePointer() {
  runtime.spherePointerStart = null;
  syncSphereRingOrbitPlayback();
}

function activateSphereFallbackClick(event) {
  if (runtime.state.view === 'layers' || runtime.viewPhase !== 'overview') return;
  if (performance.now() - runtime.lastSpherePointerActivation < 500) return;
  activateSphereEdge(event);
}

function wireControls() {
  observeSphereRingOrbitPlayback();
  elements.skipLink.addEventListener('click', (event) => {
    const recoveryCatalog = document.querySelector('[data-static-catalog-fallback]');
    if (recoveryCatalog) {
      event.preventDefault();
      recoveryCatalog.dataset.skipActivated = 'true';
      recoveryCatalog.focus({ preventScroll: true });
      recoveryCatalog.scrollIntoView({ block: 'start' });
      return;
    }
    event.preventDefault();
    setPresentation('text');
    elements.textView.focus({ preventScroll: true });
  });
  elements.layerToggle.addEventListener('click', () => (runtime.state.view === 'layers' ? closeLayerView() : openLayerView({ trigger: elements.layerToggle })));
  elements.layerClose.addEventListener('click', () => closeLayerView());
  elements.layerSearchToggle.addEventListener('click', toggleLayerDiscovery);
  elements.layerSearch.addEventListener('input', () => setQuery(elements.layerSearch.value));
  elements.sphereEdge.addEventListener('pointerdown', beginSpherePointer);
  elements.sphereEdge.addEventListener('pointerup', endSpherePointer);
  elements.sphereEdge.addEventListener('pointercancel', cancelSpherePointer);
  elements.sphereEdge.addEventListener('click', activateSphereFallbackClick);
  elements.sphereEdge.addEventListener('focus', syncSphereKeyboardFocus);
  elements.sphereEdge.addEventListener('blur', () => {
    elements.sphereFocus.style.display = 'none';
    syncSphereRingOrbitPlayback();
  });
  elements.sphereEdge.addEventListener('keydown', (event) => {
    syncSphereKeyboardFocus();
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      openLayerView({ trigger: elements.sphereEdge });
    }
  });
  elements.globeReset.addEventListener('click', resetGlobe);
  elements.focusClose.addEventListener('click', () => clearProject());
  elements.focusCatalogDetailRetry.addEventListener('click', () => retryCatalogDetailShadow());
  elements.filterToggle.addEventListener('click', () => {
    if (runtime.activeOverlay === 'discovery') closeDiscovery({ restoreFocus: true });
    else openDiscovery({ trigger: elements.filterToggle });
  });
  elements.filterSectionsToggle.addEventListener('click', () => {
    const opening = elements.filterSections.hidden;
    elements.filterSections.hidden = !opening;
    elements.filterSectionsToggle.setAttribute('aria-expanded', String(opening));
  });
  elements.filterCountry.addEventListener('change', () => setCountryFilter(elements.filterCountry.value));
  elements.discoverySort.addEventListener('change', () => setDiscoverySort(elements.discoverySort.value));
  elements.filterNearbyRadius.addEventListener('change', () => {
    const origin = nearbyOriginForState();
    if (!origin) {
      syncIntentFilterControls();
      return;
    }
    const radius = Number(elements.filterNearbyRadius.value);
    if (!elements.filterNearbyRadius.value || !Number.isFinite(radius) || radius < 0) {
      runtime.state.nearbyOrigin = null;
      runtime.state.nearbyRadiusMeters = null;
      elements.geolocationStatus.textContent = '';
    } else {
      runtime.state.country = null;
      runtime.state.nearbyRadiusMeters = radius;
    }
    runtime.visibleRecordsCache = null;
    renderDiscoveryState();
    writeHistory('push');
  });
  elements.useCurrentLocation.addEventListener('click', useCurrentLocation);
  elements.spatialDestinationSearch.addEventListener('input', renderSpatialDestinationResults);
  elements.spatialDestinationSearch.addEventListener('focus', renderSpatialDestinationResults);
  elements.spatialDestinationSearch.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      if (elements.spatialDestinationSearch.getAttribute('aria-expanded') === 'true') {
        event.preventDefault();
        event.stopPropagation();
        closeSpatialDestinationResults();
      }
      return;
    }
    if (event.key !== 'ArrowDown') return;
    const firstAction = elements.spatialDestinationResults.querySelector('button');
    if (!firstAction) return;
    event.preventDefault();
    firstAction.focus({ preventScroll: true });
  });
  document.addEventListener('pointerdown', (event) => {
    const container = elements.spatialDestinationSearch.closest('.spatial-destination-search');
    if (container && !container.contains(event.target)) closeSpatialDestinationResults();
  });
  elements.countryFilterAction.addEventListener('click', (event) => {
    event.stopPropagation();
    const identifier = runtime.countryNavigationId;
    if (!identifier) return;
    hideCountryNavigationContext();
    setCountryFilter(identifier);
    openDiscovery({ trigger: elements.filterToggle });
  });
  elements.countryNavigationClose.addEventListener('click', hideCountryNavigationContext);
  elements.discoveryClose.addEventListener('click', () => closeDiscovery({ restoreFocus: true }));
  elements.discoveryShowText.addEventListener('click', () => {
    closeDiscovery({ restoreFocus: false });
    setPresentation('text');
    elements.textView.focus({ preventScroll: true });
  });
  elements.textShowMore.addEventListener('click', () => {
    const firstNewIndex = runtime.textPresentationLimit;
    runtime.textPresentationLimit += TEXT_IDENTITY_DOM_LIMIT;
    renderDiscoveryState();
    queueMicrotask(() => {
      if (isVisibleFocusTarget(elements.textShowMore)) elements.textShowMore.focus({ preventScroll: true });
      else document.querySelectorAll('.catalog-card:not([hidden]) .catalog-select')[firstNewIndex]?.focus({ preventScroll: true });
    });
  });
  for (const button of elements.discoveryOpenButtons) {
    button.addEventListener('click', () => openDiscovery({ trigger: button }));
  }
  for (const control of elements.filterSelects) {
    control.addEventListener('change', () => {
      const value = control.dataset.intentFilter === 'presence' && control.type === 'checkbox'
        ? selectedPresenceFilterValues()
        : control.value;
      setIntentFilter(control.dataset.intentFilter, value);
    });
  }
  elements.filterClear.addEventListener('click', () => clearIntentFilters());
  elements.search.addEventListener('input', () => {
    openDiscovery({ trigger: elements.search });
    setQuery(elements.search.value);
  });
  elements.search.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowDown') return;
    event.preventDefault();
    openDiscovery({ trigger: elements.search, focusFirst: true });
  });
  elements.discoveryList.addEventListener('keydown', (event) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    const results = [...elements.discoveryList.querySelectorAll('.discovery-result-main')];
    if (!results.length) return;
    const current = results.indexOf(document.activeElement);
    let next = current;
    if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = results.length - 1;
    else if (event.key === 'ArrowDown') next = Math.min(results.length - 1, Math.max(0, current + 1));
    else next = Math.max(0, current <= 0 ? 0 : current - 1);
    event.preventDefault();
    results[next].focus({ preventScroll: true });
  });
  elements.searchClear.addEventListener('click', () => {
    setQuery('', { historyMode: 'push' });
    elements.search.focus();
  });
  elements.settingsToggle.addEventListener('click', () => {
    if (runtime.activeOverlay === 'settings') closeSettings();
    else openSettings({ trigger: elements.settingsToggle });
  });
  elements.settingsClose.addEventListener('click', () => closeSettings());
  for (const button of elements.presentationButtons) {
    button.addEventListener('click', () => {
      setPresentation(button.dataset.presentationChoice);
      closeSettings({ restoreFocus: false });
      if (runtime.state.surface === 'text') elements.textView.focus({ preventScroll: true });
      else elements.globeReset.focus({ preventScroll: true });
    });
  }
  document.querySelectorAll('.catalog-select').forEach((button) => {
    button.addEventListener('click', () => selectProject(button.dataset.commonprojectId, { trigger: button, navigateSpatial: true }));
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Tab' && runtime.activeOverlay === 'settings') {
      trapSettingsFocus(event);
      return;
    }
    if (event.key !== 'Escape') return;
    if (document.querySelector('#map-project-choices[open]')) return;
    if (runtime.activeOverlay === 'settings') closeSettings();
    else if (runtime.activeOverlay === 'discovery') closeDiscovery({ restoreFocus: true });
    else if (runtime.state.project) clearProject();
    else if (!elements.layerDiscovery.hidden) closeLayerDiscovery({ restoreFocus: true });
    else if ((runtime.viewPhase !== 'overview' || runtime.state.view === 'layers') && digitalPathFiltered()) {
      const view = visibleDigitalNodes(runtime.digitalTree ?? treeForRecords(runtime.records), currentDigitalPath());
      setDigitalPath(view.parent?.path ?? DIGITAL_ROOT_PATH);
    }
    else if (runtime.viewPhase !== 'overview' || runtime.state.view === 'layers') closeLayerView();
  });
  window.addEventListener('popstate', () => applyDeepLink(location.search));
  window.addEventListener('resize', () => {
    if (!runtime.orientationResizeObserver) updateOrientationBarClearance();
    scheduleFocusOverlapInteractivity();
    if (runtime.resizeObserver) return;
    runtime.stageSize = null;
    runtime.map?.resize();
    flushSphereGeometry();
  });
}

function interactivePublicMapLayers() {
  if (runtime.publicMapInteractiveLayerIds !== null) return runtime.publicMapInteractiveLayerIds;
  runtime.publicMapInteractiveLayerIds = PUBLIC_MAP_INTERACTIVE_LAYER_IDS.filter((identifier) => runtime.map.getLayer(identifier));
  return runtime.publicMapInteractiveLayerIds;
}

function updateMapPointerCursor() {
  runtime.pointerHitTestFrame = null;
  const point = runtime.pointerHitTestPoint;
  runtime.pointerHitTestPoint = null;
  if (!point || !runtime.map) return;
  const layers = [
    ...interactivePublicMapLayers(),
    ...(runtime.map.getLayer(COUNTRY_HIT_LAYER_ID) ? [COUNTRY_HIT_LAYER_ID] : []),
  ];
  const interactive = layers.length > 0 && runtime.map.queryRenderedFeatures(point, { layers }).length > 0;
  const cursor = interactive ? 'pointer' : '';
  const canvas = runtime.map.getCanvas();
  if (canvas.style.cursor !== cursor) canvas.style.cursor = cursor;
}

function chooseMapProject(ids) {
  const trigger = runtime.map.getCanvas();
  if (ids.length === 1) {
    selectProject(ids[0], { trigger });
    return;
  }
  const existing = document.querySelector('#map-project-choices');
  if (existing) return;
  const dialog = document.createElement('dialog');
  dialog.id = 'map-project-choices';
  dialog.className = 'map-project-choices';
  const title = document.createElement('h3');
  title.id = 'map-project-choices-title';
  title.textContent = LOCALE === 'de' ? 'Commons an dieser Stelle' : 'Commons at this position';
  dialog.setAttribute('aria-labelledby', title.id);
  dialog.append(title);
  let selected = false;
  for (const id of ids) {
    const record = runtime.recordsById.get(id);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'quiet-button';
    button.textContent = record.title + ' · ' + (recordSpatialRoleSummary(record, LOCALE) || resultPresenceLabel(record));
    button.addEventListener('click', () => {
      selected = true;
      dialog.close();
      selectProject(id, { trigger });
    });
    dialog.append(button);
  }
  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.className = 'quiet-button';
  cancel.textContent = LOCALE === 'de' ? 'Schließen' : 'Close';
  cancel.addEventListener('click', () => dialog.close());
  dialog.append(cancel);
  dialog.addEventListener('close', () => {
    dialog.remove();
    if (!selected) trigger.focus({ preventScroll: true });
  }, { once: true });
  document.body.append(dialog);
  dialog.showModal();
}

function bindPublicMapInteractions() {
  if (!runtime.map || runtime.mapInteractionsBound) return;
  runtime.mapInteractionsBound = true;
  runtime.map.on('click', (event) => {
    const projectLayers = interactivePublicMapLayers();
    const projectFeatures = projectLayers.length
      ? runtime.map.queryRenderedFeatures(event.point, { layers: projectLayers })
      : [];
    const projectIds = distinctMapProjectHits(projectFeatures, runtime.recordsById);
    if (projectIds.length) {
      chooseMapProject(projectIds);
      return;
    }
    if (!runtime.map.getLayer(COUNTRY_HIT_LAYER_ID)) return;
    const countryFeature = runtime.map.queryRenderedFeatures(event.point, { layers: [COUNTRY_HIT_LAYER_ID] })[0];
    if (!countryFeature) return;
    const countryIdentifier = countryFeature?.properties?.commonworld_country_id ?? countryFeatureIdentifier(countryFeature);
    if (runtime.countryEntries.has(countryIdentifier)) navigateToCountry(countryIdentifier);
  });
  runtime.map.on('mousemove', (event) => {
    runtime.pointerHitTestPoint = { x: event.point.x, y: event.point.y };
    if (runtime.pointerHitTestFrame === null) {
      runtime.pointerHitTestFrame = window.requestAnimationFrame(updateMapPointerCursor);
    }
  });
  runtime.map.on('mouseleave', () => {
    if (runtime.pointerHitTestFrame !== null) window.cancelAnimationFrame(runtime.pointerHitTestFrame);
    runtime.pointerHitTestFrame = null;
    runtime.pointerHitTestPoint = null;
    runtime.map.getCanvas().style.cursor = '';
  });
}

function configureRtlMapTextPlugin() {
  if (DOCUMENT_DIRECTION !== 'rtl') return;
  const getStatus = window.maplibregl?.getRTLTextPluginStatus;
  const setPlugin = window.maplibregl?.setRTLTextPlugin;
  if (typeof getStatus !== 'function' || typeof setPlugin !== 'function') {
    elements.stage.dataset.rtlTextPlugin = 'unsupported';
    return;
  }
  const status = getStatus();
  elements.stage.dataset.rtlTextPlugin = status;
  if (status !== 'unavailable') return;
  elements.stage.dataset.rtlTextPlugin = 'loading';
  Promise.resolve(setPlugin('./assets/vendor/mapbox-gl-rtl-text.js?v=d1c690352956', false))
    .then(() => { elements.stage.dataset.rtlTextPlugin = getStatus(); })
    .catch((error) => {
      elements.stage.dataset.rtlTextPlugin = 'error';
      degradeMap(error, { replaceStyle: false });
    });
}

function createMap() {
  if (runtime.map) return;
  if (!window.maplibregl?.Map) {
    runtime.mapDegraded = true;
    refreshStatus();
    setPresentation('text', { historyMode: 'replace', persist: false });
    return;
  }
  configureRtlMapTextPlugin();
  const initialStageBounds = elements.stage.getBoundingClientRect();
  setStageSizeIfChanged(initialStageBounds.width, initialStageBounds.height);
  runtime.map = new window.maplibregl.Map({
    container: elements.map,
    style: './assets/map/openfreemap-liberty.json?v=74a4e3f2eacd',
    center: [runtime.state.camera.lng, runtime.state.camera.lat],
    zoom: runtime.state.camera.zoom,
    bearing: runtime.state.camera.bearing,
    pitch: runtime.state.camera.pitch,
    minZoom: 0.35,
    maxZoom: MAX_MAP_ZOOM,
    maxTileCacheZoomLevels: mapTileCacheZoomLevels(navigator.deviceMemory),
    attributionControl: true,
    renderWorldCopies: false,
    projection: { type: 'globe' },
    pixelRatio: Math.min(window.devicePixelRatio || 1, MAX_MAP_PIXEL_RATIO),
    fadeDuration: reducedMotion.matches ? 0 : 120,
  });
  runtime.map.addControl(new window.maplibregl.NavigationControl({ visualizePitch: true, showCompass: true }), 'bottom-right');
  // MapLibre's responsive compact attribution starts expanded until the first
  // drag. Collapse its native details/summary once on small screens, without
  // removing the attribution or disabling keyboard/touch disclosure.
  if (compactSphereViewport.matches) {
    const attribution = elements.map.querySelector('.maplibregl-ctrl-attrib.maplibregl-compact');
    if (attribution) {
      attribution.classList.remove('maplibregl-compact-show');
      attribution.open = false;
    }
  }
  bindPublicMapInteractions();
  runtime.map.on('render', () => {
    runtime.mapRenderCount += 1;
    if (runtime.mapMoving) sampleSphereGeometry();
  });
  runtime.map.on('movestart', () => {
    runtime.mapMoving = true;
    elements.stage.dataset.mapMoving = 'true';
    syncSphereRingOrbitPlayback();
    // The first moving render samples immediately after this reset. Sampling here
    // would still observe the pre-move camera and delay the first useful frame.
    runtime.mapGeometryLastAt = 0;
    runtime.mapGeometrySampleCount = 0;
  });
  runtime.map.on('moveend', () => {
    updateRegionalContextLabels();
    runtime.mapMoving = false;
    deferSphereRingOrbitResume();
    delete elements.stage.dataset.mapMoving;
    flushSphereGeometry();
    updateSemanticLocationLine();
    const suppressedPrivateFlight = runtime.suppressNextCameraHistory;
    runtime.suppressNextCameraHistory = false;
    if (runtime.privateCameraActive) {
      if (runtime.privateCameraReleasePending) {
        runtime.privateCameraActive = false;
        runtime.privateCameraReleasePending = false;
        runtime.shareableCamera = mapCamera(runtime.map);
        scheduleCameraHistory();
      }
      return;
    }
    if (!suppressedPrivateFlight) {
      runtime.shareableCamera = mapCamera(runtime.map);
      scheduleCameraHistory();
    }
  });
  runtime.map.on('error', (event) => {
    const policy = mapFailurePolicy({ providerReadbackFailed: false });
    degradeMap(event?.error ?? event, { replaceStyle: policy.replaceStyle });
  });
  runtime.map.on('styledata', () => {
    runtime.publicMapInteractiveLayerIds = null;
    if (runtime.mapReady) ensurePublicMapLayers();
  });
  runtime.map.on('idle', () => {
    if (runtime.mapReady && (
      !runtime.map.getSource(PUBLIC_MAP_SOURCE_ID)
      || countryMapLayersMissing()
    )) ensurePublicMapLayers();
    scheduleFocusOverlapInteractivity();
    if (runtime.mapReady && elements.stage.dataset.visualReady !== 'true') {
      flushSphereGeometry();
      elements.stage.dataset.visualReady = 'true';
    }
  });
  runtime.map.on('load', () => {
    runtime.mapReady = true;
    runtime.map.setProjection({ type: 'globe' });
    ensurePublicMapLayers();
    updateRegionalContextLabels();
    if (runtime.state.view === 'layers') openLayerView({ historyMode: null, cameraState: runtime.state.camera, instant: true });
    else applyCamera(runtime.state.camera, { instant: true });
    flushSphereGeometry();
    updateSemanticLocationLine();
    scheduleFocusOverlapInteractivity();
    refreshStatus();
    window.setTimeout(() => {
      if (!runtime.mapReady || elements.stage.dataset.visualReady === 'true') return;
      flushSphereGeometry();
      elements.stage.dataset.visualReady = 'true';
    }, 1200);
    if (runtime.pendingSpatialProject && runtime.pendingSpatialProject === runtime.state.project) performSpatialNavigation(runtime.pendingSpatialProject, runtime.pendingRegionalView);
    if (runtime.pendingCountryNavigationId) fitMapToCountry(runtime.countryEntries.get(runtime.pendingCountryNavigationId));
    if (runtime.pendingPrivateLocationOrigin) navigateToPrivateLocation(runtime.pendingPrivateLocationOrigin);
  });
  void verifyMapProvider();
  if ('ResizeObserver' in window) {
    runtime.resizeObserver = new ResizeObserver(([entry]) => {
      const box = entry?.contentRect;
      if (!box || !setStageSizeIfChanged(box.width, box.height)) return;
      runtime.map?.resize();
      flushSphereGeometry();
    });
    runtime.resizeObserver.observe(elements.stage);
  }
}

function degradeMap(error, { replaceStyle = true } = {}) {
  runtime.mapDegraded = true;
  if (!runtime.providerErrorLogged) {
    runtime.providerErrorLogged = true;
    console.warn('Commonworld map provider degraded', error);
  }
  if (replaceStyle && runtime.map && !runtime.providerFallbackApplied) {
    runtime.providerFallbackApplied = true;
    elements.stage.dataset.providerFallback = 'true';
    try { runtime.map.setStyle(LOCAL_FALLBACK_STYLE); } catch { /* The text surface remains available. */ }
  }
  refreshStatus();
}

async function verifyMapProvider(timeoutMs = 4000) {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch('https://tiles.openfreemap.org/planet', { signal: controller.signal, headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error(`OpenFreeMap HTTP ${response.status}`);
  } catch (error) {
    const policy = mapFailurePolicy({ providerReadbackFailed: true });
    degradeMap(error, { replaceStyle: policy.replaceStyle });
  } finally {
    window.clearTimeout(timeout);
  }
}

function ensureMap() {
  if (!runtime.map) createMap();
}

async function observeCatalogPlatform({ retryIdentifier = null, forceRefresh = false } = {}) {
  const previousGeneration = runtime.catalogPlatform?.manifest?.generation ?? null;
  runtime.catalogPlatformState = 'loading';
  elements.stage.dataset.catalogPlatform = 'loading';
  if (forceRefresh) {
    runtime.catalogPlatform = null;
    runtime.catalogShardLoads.clear();
    runtime.catalogDetailLoads.clear();
    runtime.catalogDetailRecordsById.clear();
  }
  try {
    const platform = await loadCatalogAggregate();
    const { manifest, aggregate } = platform;
    if (!forceRefresh && previousGeneration !== manifest.generation) {
      runtime.catalogShardLoads.clear();
      runtime.catalogDetailLoads.clear();
      runtime.catalogDetailRecordsById.clear();
    }
    runtime.catalogPlatform = platform;
    runtime.catalogPlatformState = 'ready';
    elements.stage.dataset.catalogPlatform = 'ready';
    elements.stage.dataset.catalogGeneration = manifest.generation;
    elements.stage.dataset.catalogAggregateThemes = String(Object.keys(aggregate.themes ?? {}).length);
    elements.stage.dataset.catalogAggregateCells = String(Object.keys(aggregate.spatial_cells ?? {}).length);
    const selectedIdentifier = retryIdentifier && runtime.state.project === retryIdentifier
      ? retryIdentifier
      : runtime.state.project;
    void observeCatalogRecordShadow(selectedIdentifier, { retrying: selectedIdentifier === retryIdentifier });
  } catch (error) {
    runtime.catalogPlatform = null;
    runtime.catalogPlatformState = 'degraded';
    elements.stage.dataset.catalogPlatform = 'degraded';
    const selectedIdentifier = retryIdentifier && runtime.state.project === retryIdentifier
      ? retryIdentifier
      : runtime.state.project;
    void observeCatalogRecordShadow(selectedIdentifier);
    console.warn('Commonworld catalog aggregate unavailable; compact bootstrap remains active', error);
  }
}

async function boot() {
  installInputModalityTracking();
  renderMapLegend();
  try {
    const embedded = bootstrapRecords();
    installRecords(embedded);
    renderSphere();
    renderLayerStack();
    wireControls();
    installOrientationBarClearanceTracking();
    installFocusOverlapTracking();
    if (navigator.webdriver && ['127.0.0.1', 'localhost'].includes(location.hostname)) {
      window.__commonworldInstallSyntheticRecordsForTest = (records) => {
        const canonicalSynthetic = validateRecords(records);
        runtime.catalogShadowEnabled = false;
        runtime.canonicalRecordsById = new Map(canonicalSynthetic.map((record) => [record.id, record]));
        void observeCatalogRecordShadow(null);
        const synthetic = localizeCatalogRecords(canonicalSynthetic, LOCALE);
        runtime.searchAliasesById = synthetic.searchAliasesById;
        installRecords(synthetic.records);
        runtime.state.project = null;
        runtime.state.layer = null;
        runtime.state.digitalPath = DIGITAL_ROOT_PATH;
        runtime.state.query = '';
        for (const name of INTENT_FILTER_NAMES) runtime.state[name] = null;
        runtime.state.country = null;
        runtime.state.nearbyOrigin = null;
        runtime.state.nearbyRadiusMeters = null;
        renderDiscoveryState();
        return Object.freeze({ records: runtime.records.length, treeIdentities: runtime.digitalTree.identityIds.length });
      };
    }
    applyDeepLink(location.search, { initial: true });
    renderDiscoveryState();
    if (navigator.webdriver && ['127.0.0.1', 'localhost'].includes(location.hostname)) {
      window.__commonworldBeforeRecoveryRemovalForTest?.();
    }
    document.querySelector('[data-static-catalog-fallback]')?.remove();
    syncTextSkipLinkHref();
    void loadCountryBoundaries().catch((error) => {
      elements.stage.dataset.countryMapState = 'failed';
      console.warn('Commonworld country composition layer unavailable', error);
    });
    document.documentElement.classList.add('runtime-ready');
    void wave1LocalePackReady.then((loaded) => {
      if (!loaded) return;
      try {
        refreshRuntimeLocalization();
        elements.stage.dataset.localePack = 'ready';
      } catch (error) {
        console.warn('Commonworld locale pack loaded after boot but runtime relocalization failed; current fallbacks remain active', error);
      }
    });
    void observeCatalogPlatform();

    // Build and CI compare this generated bootstrap with every canonical CommonProject.
    // Only a selected identity's compact shard and generation-bound detail are read on demand;
    // discovery stays bootstrap-bound while verified full provenance upgrades the selected focus panel.
  } catch (error) {
    console.error(error);
    setStatus(t('catalog_bootstrap_failed', 'Commonworld konnte auch den buildgebundenen Katalog nicht lesen.'), 'failed');
    elements.body.dataset.presentation = 'text';
    elements.globeSurface.hidden = true;
    elements.textView.hidden = false;
    document.documentElement.classList.add('runtime-failed');
  }
}

boot();
