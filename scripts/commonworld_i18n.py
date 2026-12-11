"""Presentation-only localization helpers for Commonworld public generators.

Canonical catalog facts stay in catalog/projects/*.json. Locale overlays may only
replace human-facing presentation text and are validated against canonical ids.
"""
from __future__ import annotations

import copy
import json
import re
from functools import lru_cache
from html import escape
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

from scripts.locale_registry import (
    ROOT,
    canonical_registry_tag,
    locale_entry,
    locales_with_status,
    surface_file,
)

SUPPORTED_LOCALES = locales_with_status("released")
CANDIDATE_LOCALES = locales_with_status("candidate")
WAVE1_LOCALES = tuple(json.loads((ROOT / "docs/architecture/locale-release.contract.json").read_text(encoding="utf-8"))["rollout"]["wave_1"])
SELECTABLE_UI_LOCALES = (*SUPPORTED_LOCALES, *CANDIDATE_LOCALES)
KNOWN_UI_LOCALES = locales_with_status("released", "candidate", "planned")
DEFAULT_LOCALE = "en"
FALLBACK_LOCALE = "de"
LOCALE_PACK_PATH = ROOT / "assets/locales/wave1-locales.json"
CATALOG_OVERLAY_PROJECT_FIELDS = frozenset({"title", "summary", "geographic_labels", "digital_label"})

PREVIEW_LABELS = {
    "en": "Preview",
    "de": "Vorschau",
    "es": "Vista previa",
    "fr": "Aperçu",
    "pt-BR": "Prévia",
    "ar": "معاينة",
}

ACTION_LABELS_EN = {
    "homepage": "Official website",
    "visit": "Visit",
    "use": "Use",
    "borrow": "Borrow",
    "learn": "Learn",
    "contribute": "Contribute",
    "volunteer": "Volunteer",
    "donate": "Donate",
    "contact": "Contact",
    "replicate": "Replicate",
}


def interface_static(locale: str, key: str, *, de: str, en: str, variables: dict[str, Any] | None = None, root: Path = ROOT) -> str:
    normalized = normalize_locale(locale)
    if normalized == "de":
        template = de
    elif normalized == "en":
        template = en
    else:
        template = locale_pack(normalized, root).get("static", {}).get(key)
        if not isinstance(template, str) or not template.strip():
            raise ValueError(f"locale {normalized} lacks static key {key}")
    for name, value in (variables or {}).items():
        template = template.replace("{" + name + "}", str(value))
    return template


def action_label(action: str, locale: str, german_fallback: str = "", root: Path = ROOT) -> str:
    normalized = normalize_locale(locale)
    if normalized == "de":
        return german_fallback or action
    if normalized == "en":
        return ACTION_LABELS_EN.get(action, german_fallback or action)
    value = locale_pack(normalized, root).get("actions", {}).get(action)
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"locale {normalized} lacks action label {action}")
    return value


def normalize_locale(value: str | None) -> str:
    return canonical_registry_tag(value, statuses=("released", "candidate")) or DEFAULT_LOCALE


@lru_cache(maxsize=4)
def load_locale_packs(path: Path = LOCALE_PACK_PATH) -> dict[str, Any]:
    payload = json.loads(path.read_text(encoding="utf-8"))
    if (
        payload.get("schema_version") != 2
        or payload.get("source_locale") != "en"
        or payload.get("wave") != "wave_1"
    ):
        raise ValueError(f"invalid Wave-1 locale pack: {path}")
    locales = payload.get("locales")
    if not isinstance(locales, dict):
        raise ValueError(f"Wave-1 locale pack lacks locales: {path}")
    return locales


def locale_pack(locale: str, root: Path = ROOT) -> dict[str, Any]:
    normalized = normalize_locale(locale)
    if normalized not in WAVE1_LOCALES:
        raise ValueError(f"locale has no Wave-1 translation pack: {locale!r}")
    path = root / LOCALE_PACK_PATH.relative_to(ROOT)
    packs = load_locale_packs(path)
    pack = packs.get(normalized)
    if not isinstance(pack, dict):
        raise ValueError(f"Wave-1 locale pack missing: {normalized}")
    return pack


def load_locale(locale: str = DEFAULT_LOCALE, root: Path = ROOT) -> dict[str, Any]:
    normalized = normalize_locale(locale)
    if normalized == FALLBACK_LOCALE:
        return {"schema_version": 1, "locale": "de", "fallback_locale": "de", "projects": {}, "taxonomy_labels": {}}
    path = root / "catalog" / "locales" / f"{normalized}.json"
    payload = json.loads(path.read_text(encoding="utf-8"))
    if payload.get("schema_version") != 1 or payload.get("locale") != normalized:
        raise ValueError(f"invalid locale overlay contract: {path}")
    if normalized in WAVE1_LOCALES:
        payload = copy.deepcopy(payload)
        payload["taxonomy_labels"] = locale_pack(normalized, root).get("taxonomy", {})
    return payload


def validate_catalog_overlay(
    payload: dict[str, Any],
    records: list[dict[str, Any]],
    locale: str,
) -> dict[str, dict[str, Any]]:
    normalized = normalize_locale(locale)
    translations = payload.get("projects")
    if not isinstance(translations, dict):
        raise ValueError(f"locale {normalized} lacks project translations")
    canonical_ids = {record.get("id") for record in records}
    if set(translations) != canonical_ids:
        missing = sorted(canonical_ids - set(translations))
        extra = sorted(set(translations) - canonical_ids)
        raise ValueError(f"locale {normalized} project coverage mismatch: missing={missing}, extra={extra}")
    for canonical in records:
        project_id = canonical["id"]
        translation = translations[project_id]
        if not isinstance(translation, dict):
            raise ValueError(f"locale {normalized} has invalid project overlay for {project_id}")
        unexpected = sorted(set(translation) - CATALOG_OVERLAY_PROJECT_FIELDS)
        if unexpected:
            raise ValueError(f"locale {normalized} has unexpected project fields for {project_id}: {unexpected}")
        summary = translation.get("summary")
        if not isinstance(summary, str) or not summary.strip():
            raise ValueError(f"locale {normalized} lacks summary for {project_id}")
        if "title" in translation and (not isinstance(translation["title"], str) or not translation["title"].strip()):
            raise ValueError(f"locale {normalized} has invalid title for {project_id}")
        geographic = canonical.get("presence", {}).get("geographic", [])
        location_ids = {location.get("id") for location in geographic}
        labels = translation.get("geographic_labels")
        if not isinstance(labels, dict) or set(labels) != location_ids:
            raise ValueError(f"locale {normalized} geographic label coverage mismatch for {project_id}")
        for location_id, label in labels.items():
            if not isinstance(label, str) or not label.strip():
                raise ValueError(f"locale {normalized} has invalid geographic label for {project_id}:{location_id}")
        digital_available = canonical.get("presence", {}).get("digital", {}).get("available") is True
        has_digital_label = "digital_label" in translation
        if digital_available != has_digital_label:
            expectation = "requires" if digital_available else "must not contain"
            raise ValueError(f"locale {normalized} {expectation} digital label for {project_id}")
        if has_digital_label:
            label = translation.get("digital_label")
            if not isinstance(label, str) or not label.strip():
                raise ValueError(f"locale {normalized} has invalid digital label for {project_id}")
    return translations


def localize_records(records: list[dict[str, Any]], locale: str = DEFAULT_LOCALE, root: Path = ROOT) -> list[dict[str, Any]]:
    normalized = normalize_locale(locale)
    if normalized == FALLBACK_LOCALE:
        return records
    overlay = load_locale(normalized, root)
    translations = validate_catalog_overlay(overlay, records, normalized)
    english_translations = translations if normalized == "en" else load_locale("en", root).get("projects", {})
    localized: list[dict[str, Any]] = []
    for canonical in records:
        record = copy.deepcopy(canonical)
        translation = translations[record["id"]]
        english_translation = english_translations.get(record["id"], {})
        record["summary"] = translation["summary"]
        translated_title = translation.get("title")
        english_title = english_translation.get("title")
        if isinstance(translated_title, str) and translated_title.strip():
            record["title"] = translated_title
            title_locale = normalized
        elif isinstance(english_title, str) and english_title.strip():
            record["title"] = english_title
            title_locale = "en"
        else:
            # Canonical identity names are source/original text, not implicitly English.
            # Keep the language unknown and let direction resolve from the text itself.
            title_locale = None
        geographic = record.get("presence", {}).get("geographic", [])
        labels = translation["geographic_labels"]
        for location in geographic:
            location["label"] = labels[location["id"]]
        digital = record.get("presence", {}).get("digital", {})
        if digital.get("available") is True:
            digital["label"] = translation["digital_label"]
        for link in record.get("links", []):
            link_type = link.get("type")
            if link_type in ACTION_LABELS_EN:
                link["label"] = action_label(link_type, normalized, str(link.get("label") or ""), root)
        source_prefix = interface_static(normalized, "source_number", de="Quelle {index}", en="Source {index}", variables={"index": "{index}"}, root=root)
        for index, source in enumerate(record.get("provenance", {}).get("sources", []), start=1):
            hostname = urlparse(source.get("url", "")).hostname or source.get("url", "")
            canonical_label = str(source.get("label") or "").strip()
            fallback_label = source_prefix.replace("{index}", str(index))
            source["label"] = f"{canonical_label} · {hostname.removeprefix('www.')}" if canonical_label else f"{fallback_label} · {hostname.removeprefix('www.')}"
        record["_content_locale"] = normalized
        record["_title_locale"] = title_locale
        localized.append(record)
    return localized


def taxonomy_label(node_id: str, german_fallback: str, locale: str = DEFAULT_LOCALE, root: Path = ROOT) -> str:
    normalized = normalize_locale(locale)
    if normalized == FALLBACK_LOCALE:
        return german_fallback
    return load_locale(normalized, root).get("taxonomy_labels", {}).get(node_id, german_fallback)


def replace_exact(markup: str, replacements: dict[str, str], *, surface: str = "markup") -> str:
    missing = [source for source in replacements if source not in markup]
    if missing:
        preview = ", ".join(repr(source) for source in missing[:3])
        suffix = "" if len(missing) <= 3 else f" (+{len(missing) - 3} more)"
        raise ValueError(f"{surface} locale replacement contract drift: missing {preview}{suffix}")
    for source, target in replacements.items():
        markup = markup.replace(source, target)
    return markup


SHELL_REPLACEMENTS_EN = {
    '<html lang="de">': '<html lang="en">',
    'content="Commonworld macht Commons weltweit, regional, lokal und digital auf einem gemeinsamen Globus sichtbar."': 'content="Commonworld makes Commons discoverable worldwide, regionally, locally and digitally on one shared globe."',
    '<title>commonworld — Commons entdecken</title>': '<title>commonworld — Discover Commons</title>',
    'title="Commonworld-Katalog"': 'title="Commonworld catalog"',
    'title="CommonProject-Schema"': 'title="CommonProject schema"',
    '>Zur Textansicht springen<': '>Skip to text view<',
    'aria-label="commonworld – Globus zurücksetzen"': 'aria-label="commonworld – reset globe"',
    '>Commons suchen<': '>Search Commons<',
    'placeholder="Was möchtest du tun oder finden?"': 'placeholder="What would you like to do or find?"',
    'aria-label="Suche leeren"': 'aria-label="Clear search"',
    'aria-label="Suchergebnisse und Filter öffnen"': 'aria-label="Open search results and filters"',
    '<span class="filter-toggle-label">Filter</span>': '<span class="filter-toggle-label">Filters</span>',
    '<span class="proposal-label">Commons vorschlagen</span>': '<span class="proposal-label">Suggest a Commons</span>',
    'aria-label="Einstellungen öffnen"': 'aria-label="Open settings"',
    '<p class="kicker">Entdecken</p><h2 id="discovery-title">Passende Commons</h2>': '<p class="kicker">Discover</p><h2 id="discovery-title">Matching Commons</h2>',
    'aria-label="Suchergebnisse schließen"': 'aria-label="Close search results"',
    'aria-label="Aktive Filter"': 'aria-label="Active filters"',
    '<span>Filter</span></button>': '<span>Filters</span></button>',
    '<legend>Was?</legend>': '<legend>What?</legend>',
    '<span>Commons-Art</span>': '<span>Commons type</span>',
    '<option value="">Alle Arten</option>': '<option value="">All types</option>',
    '<option value="knowledge">Wissen und Daten</option>': '<option value="knowledge">Knowledge and Data</option>',
    '<option value="software">Software und Infrastruktur</option>': '<option value="software">Software and Infrastructure</option>',
    '<option value="culture">Kultur und Medien</option>': '<option value="culture">Culture and Media</option>',
    '<option value="food-seeds">Saatgut und Ernährung</option>': '<option value="food-seeds">Seeds and Food</option>',
    '<option value="water">Wasser und Bewässerung</option>': '<option value="water">Water and Irrigation</option>',
    '<option value="energy">Energie</option>': '<option value="energy">Energy</option>',
    '<option value="housing-land">Boden und Wohnen</option>': '<option value="housing-land">Land and Housing</option>',
    '<option value="health-care">Pflege und Gesundheit</option>': '<option value="health-care">Care and Health</option>',
    '<option value="tools-repair">Werkzeuge, Reparatur und Fertigung</option>': '<option value="tools-repair">Tools, Repair and Making</option>',
    '<option value="community-network">Gemeinschaftsnetz</option>': '<option value="community-network">Community Network</option>',
    '<option value="other">Andere</option>': '<option value="other">Other</option>',
    '<span>Aktion</span>': '<span>Action</span>',
    '<option value="">Alle Aktionen</option>': '<option value="">All actions</option>',
    '<option value="use">Nutzen</option>': '<option value="use">Use</option>',
    '<option value="borrow">Ausleihen</option>': '<option value="borrow">Borrow</option>',
    '<option value="learn">Lernen</option>': '<option value="learn">Learn</option>',
    '<option value="contribute">Mitmachen</option>': '<option value="contribute">Contribute</option>',
    '<option value="volunteer">Ehrenamtlich helfen</option>': '<option value="volunteer">Volunteer</option>',
    '<option value="donate">Spenden</option>': '<option value="donate">Donate</option>',
    '<option value="visit">Besuchen</option>': '<option value="visit">Visit</option>',
    '<option value="contact">Kontaktieren</option>': '<option value="contact">Contact</option>',
    '<option value="replicate">Übertragen</option>': '<option value="replicate">Replicate</option>',
    '<legend>Wo?</legend>': '<legend>Where?</legend>',
    '<legend>Erforderliche Präsenz</legend>': '<legend>Required presence</legend>',
    '> Geografischer Bezug</label>': '> Geographic context</label>',
    '> Digital</label>': '> Digital</label>',
    'Mehrere ausgewählte Merkmale müssen gemeinsam erfüllt sein (UND).': 'Multiple selected characteristics must all be present (AND).',
    '<h3>Ortsbezug</h3>': '<h3>Location scope</h3>',
    '>Ort oder Land suchen</label>': '>Search place or country</label>',
    'placeholder="Ort, Region oder Land"': 'placeholder="Place, region or country"',
    'aria-label="Ortsvorschläge"': 'aria-label="Place suggestions"',
    '<span>Land</span>': '<span>Country</span>',
    '<option value="">Alle Länder</option>': '<option value="">All countries</option>',
    '<span>Umkreis</span>': '<span>Radius</span>',
    '<option value="">Kein Umkreis</option>': '<option value="">No radius</option>',
    '>Meinen Standort verwenden</button>': '>Use my location</button>',
    'Land und Umkreis schließen sich aus. Der Umkreis berücksichtigt belegte Praxisorte und Flächen; bei ungefähren Standorten gilt die Entfernung zum veröffentlichten Anker.': 'Country and radius are mutually exclusive. Radius search includes verified practice sites and areas; for approximate sites the distance is measured to the published anchor.',
    '<summary>Weitere Filter</summary>': '<summary>More filters</summary>',
    '<span>Zugang</span>': '<span>Access</span>',
    '<option value="">Alle Zugänge</option>': '<option value="">All access types</option>',
    '<option value="public">Öffentlich</option>': '<option value="public">Public</option>',
    '<option value="membership">Mitgliedschaft</option>': '<option value="membership">Membership</option>',
    '<option value="restricted">Beschränkt</option>': '<option value="restricted">Restricted</option>',
    '<option value="unknown">Nicht angegeben</option>': '<option value="unknown">Not specified</option>',
    '<span>Sprache</span>': '<span>Language</span>',
    '<option value="">Alle Angaben</option>': '<option value="">All entries</option>',
    '<option value="de">Deutsch</option>': '<option value="de">German</option>',
    '<span>Aktualität</span>': '<span>Freshness</span>',
    '<option value="">Jede Aktualität</option>': '<option value="">Any freshness</option>',
    '<option value="current">Aktuell geprüft</option>': '<option value="current">Currently reviewed</option>',
    '<option value="stale">Prüfung fällig</option>': '<option value="stale">Review due</option>',
    '<span>Kuration</span>': '<span>Curation</span>',
    '<option value="">Jeder Status</option>': '<option value="">Any status</option>',
    '<option value="listed">Gelistet</option>': '<option value="listed">Listed</option>',
    '<option value="verified">Verifiziert</option>': '<option value="verified">Verified</option>',
    '<option value="featured">Hervorgehoben</option>': '<option value="featured">Featured</option>',
    '<span>Sortieren nach</span>': '<span>Sort by</span>',
    '<option value="auto">Empfohlen</option>': '<option value="auto">Recommended</option>',
    '<option value="catalogued">Neu im Katalog</option>': '<option value="catalogued">New to the catalogue</option>',
    '<option value="reviewed">Zuletzt geprüft</option>': '<option value="reviewed">Recently reviewed</option>',
    '<option value="title">Name A–Z</option>': '<option value="title">Name A–Z</option>',
    'Empfohlen passt sich dem Kontext an: Suche nach Passung, Umkreis nach Nähe, sonst bleibt die gefilterte Reihenfolge erhalten.': 'Recommended adapts to context: search by relevance, radius by proximity, otherwise the filtered order is retained.',
    '>Filter zurücksetzen</button>': '>Reset filters</button>',
    '>Erneut prüfen</button>': '>Verify again</button>',
    '>Keine Commons entsprechen dieser Suche und Filterkombination.</p>': '>No Commons match this search and filter combination.</p>',
    'aria-label="Rangfolge der Commons-Suchergebnisse"': 'aria-label="Ranked Commons search results"',
    '>Alle Treffer in der Textansicht anzeigen</button>': '>Show all results in the text view</button>',
    'aria-label="Commonworld-Globus"': 'aria-label="Commonworld globe"',
    'aria-label="Interaktiver Commonworld-Globus"': 'aria-label="Interactive Commonworld globe"',
    '<title id="sphere-title">Digitale Commons-Sphäre aus Namen und Kategorien</title>': '<title id="sphere-title">Digital Commons Sphere built from names and categories</title>',
    'aria-label="Digitale Ringbündel öffnen. Antippen oder Eingabetaste drücken."': 'aria-label="Open digital ring bundles. Tap or press Enter."',
    '>Digitale Sphäre</button>': '>Digital Sphere</button>',
    'aria-label="Länderkontext"': 'aria-label="Country context"',
    '>Commons in diesem Land anzeigen</button>': '>Show Commons in this country</button>',
    'aria-label="Länderkontext schließen"': 'aria-label="Close country context"',
    'aria-label="Globusorientierung"': 'aria-label="Globe orientation"',
    '>Erde</button>': '>Earth</button>',
    '<span id="semantic-level">Gesamtansicht</span>': '<span id="semantic-level">Overview</span>',
    '<span id="semantic-summary" class="semantic-summary" role="group">Katalogauszug · Abdeckung nicht bewertet</span>': '<span id="semantic-summary" class="semantic-summary" role="group">Catalog sample · coverage not assessed</span>',
    '<summary>Kartenlegende</summary>': '<summary>Map legend</summary>',
    'Farben zeigen die Commons-Art. Kreise markieren Praxisorte, umrandete Quadrate Organisationsorte. Flächen zeigen nur veröffentlichte Geometrien. Schriftfelder zeigen räumliche Bezüge, keine Gebietsgrenzen. Katalogabdeckung und Dichte sind nicht bewertet.': 'Colors show the Commons type. Circles mark practice sites, outlined squares organization sites. Areas show only published geometries. Text labels show spatial contexts, not territorial boundaries. Catalog coverage and density are not assessed.',
    'aria-label="Commons-Arten und Kartenzeichen"': 'aria-label="Commons types and map symbols"',
    'Länderstreifen: relative Verteilung der dokumentierten Commons-Arten im jeweiligen Land': 'Country stripes: relative distribution of documented Commons types in each country',
    'Farbige Kreise: gröbere regionale Bündelung beim Hineinzoomen': 'Colored circles: broader regional grouping while zooming in',
    'Versteckte Ortsbezüge fließen nicht in die räumliche Darstellung ein': 'Hidden location references are not included in the spatial display',
    '<strong>Ortsgenauigkeit:</strong> Punkt = exakt, gestrichelte Fläche = ungefähr, durchgezogene Fläche = veröffentlichte Ausdehnung.': '<strong>Location precision:</strong> point = exact, dashed area = approximate, solid area = published extent.',
    'Globus wird geladen. Die Textansicht bleibt verfügbar.': 'Loading globe. The text view remains available.',
    'Commons im aktuellen Katalog.': 'Commons in the current catalog.',
    'Digitale Commons aus der Nähe': 'Digital Commons up close',
    'Dieselben digitalen Commons erscheinen als hierarchische Ringbündel mit direktem Elternpfad und Namen.': 'The same digital Commons appear as hierarchical ring bundles with their direct parent path and names.',
    'aria-label="Commons suchen und Ringbündel filtern"': 'aria-label="Search Commons and filter ring bundles"',
    'aria-label="Zur Globusansicht zurückkehren"': 'aria-label="Return to globe view"',
    'aria-label="Digitaler Pfad"': 'aria-label="Digital path"',
    '<p id="layer-current" class="digital-current" role="status">Digitale Commons-Sphäre</p>': '<p id="layer-current" class="digital-current" role="status">Digital Commons Sphere</p>',
    '>Commons in den digitalen Ringbündeln suchen</label>': '>Search Commons in the digital ring bundles</label>',
    'placeholder="Commons suchen"': 'placeholder="Search Commons"',
    'aria-label="Hierarchische digitale Commons-Ringbündel"': 'aria-label="Hierarchical digital Commons ring bundles"',
    'Erde → Großregion → Region → lokaler Zusammenhang → Commons': 'Earth → macroregion → region → local context → Commons',
    '<p class="kicker">Textansicht</p>': '<p class="kicker">Text view</p>',
    '<h1 id="text-title">Commons direkt durchsuchen</h1>': '<h1 id="text-title">Browse Commons directly</h1>',
    'Dieselben Identitäten, Filter und Auswahlen wie im Globus – ohne räumliche Darstellung.': 'The same identities, filters and selections as on the globe — without the spatial display.',
    '<h2 id="text-filter-title">Filter und digitale Ringbündel</h2>': '<h2 id="text-filter-title">Filters and digital ring bundles</h2>',
    '>Suchfilter öffnen</button>': '>Open search filters</button>',
    'aria-label="Digitaler Pfad in der Textansicht"': 'aria-label="Digital path in the text view"',
    '<p id="text-layer-current" class="digital-current" role="status">Digitale Commons-Sphäre</p>': '<p id="text-layer-current" class="digital-current" role="status">Digital Commons Sphere</p>',
    'Maschinenlesbar:': 'Machine-readable:',
    '>Katalogmanifest</a>': '>Catalog manifest</a>',
    '>Datenschema</a>': '>Data schema</a>',
    '>Keine Commons entsprechen dieser Auswahl.</p>': '>No Commons match this selection.</p>',
    '>Weitere Commons anzeigen</button>': '>Show more Commons</button>',
    'Darstellung wählen und Informationen zu Daten, Methode und Lizenzen öffnen.': 'Choose a presentation and open information about data, method and licenses.',
    '<p class="kicker">Einstellungen</p><h2 id="settings-title">Darstellung</h2>': '<p class="kicker">Settings</p><h2 id="settings-title">Presentation</h2>',
    'aria-label="Einstellungen schließen"': 'aria-label="Close settings"',
    'aria-label="Darstellung wählen"': 'aria-label="Choose presentation"',
    '<strong>Globus</strong><span>Räumlich entdecken und zoomen</span>': '<strong>Globe</strong><span>Explore spatially and zoom</span>',
    '<strong>Text</strong><span>Dieselben Commons als Liste</span>': '<strong>Text</strong><span>The same Commons as a list</span>',
    '<h3>Bedienung</h3>': '<h3>Interaction</h3>',
    'Die Systemeinstellung für reduzierte Bewegung wird automatisch respektiert.': 'The system setting for reduced motion is respected automatically.',
    '<h3>Daten und Methode</h3>': '<h3>Data and method</h3>',
    '>Ein Commons vorschlagen</a>': '>Suggest a Commons</a>',
    '>Öffentliches Katalogmanifest</a>': '>Public catalog manifest</a>',
    '>CommonProject-Schema</a>': '>CommonProject schema</a>',
    '>Methode, Abdeckung und Datenschutz</a>': '>Method, coverage and privacy</a>',
    '>Aktueller Betriebsstand</a>': '>Current operational state</a>',
    '>Code-Lizenz</a>': '>Code license</a>',
    '>Datenlizenz</a>': '>Data license</a>',
    'Statische, lesende JSON-Oberfläche. Das Vorschlagsformular speichert nichts bei Commonworld und bereitet nur einen öffentlichen GitHub-Kandidaten oder lokalen JSON-Download vor. Keine API-Laufzeit, kein Schreibweg und keine eigenständige CLI.': 'Static, read-only JSON surface. The suggestion form stores nothing at Commonworld and only prepares a public GitHub candidate or a local JSON download. No API runtime, no write path and no standalone CLI.',
    'Der Code wird ohne Gewährleistung unter AGPL-3.0-only weitergegeben.': 'The code is provided without warranty under AGPL-3.0-only.',
    '>Quellcode</a>': '>Source code</a>',
    '>Lizenztext</a>': '>License text</a>',
    'aria-label="Fokus schließen"': 'aria-label="Close focus"',
    '<section><h3>Themen</h3>': '<section><h3>Themes</h3>',
    '<section><h3>Möglichkeiten</h3>': '<section><h3>Ways to engage</h3>',
    '<section><h3>Orte</h3>': '<section><h3>Locations</h3>',
    '<section><h3>Digitale Präsenz</h3>': '<section><h3>Digital presence</h3>',
    '<section><h3>Beziehungen</h3>': '<section><h3>Relationships</h3>',
    '<section><h3>Offizielle Links</h3>': '<section><h3>Official links</h3>',
    '<section><h3>Quellen</h3>': '<section><h3>Sources</h3>',
    '<section><h3>Kuration</h3>': '<section><h3>Curation</h3>',
    '<h1 id="static-catalog-fallback-title">Commonworld-Katalog</h1>': '<h1 id="static-catalog-fallback-title">Commonworld catalog</h1>',
    'Der vollständige lineare Katalog bleibt hier erreichbar, während die interaktive Ansicht lädt oder nicht verfügbar ist.': 'The complete linear catalog remains available here while the interactive view is loading or unavailable.',
}

METHOD_REPLACEMENTS_EN = {
    '<html lang="de">': '<html lang="en">',
    'content="Methode, Abdeckung, Datenschutz und Betriebsgrenzen von Commonworld."': 'content="Method, coverage, privacy and operational boundaries of Commonworld."',
    '<title>Commonworld — Methode und Grenzen</title>': '<title>Commonworld — Method and boundaries</title>',
    '<h1>Methode, Abdeckung und Datenschutz</h1>': '<h1>Method, coverage and privacy</h1>',
    '← Zurück zum Globus': '← Back to the globe',
    '<h2>Was Commonworld zeigt</h2>': '<h2>What Commonworld shows</h2>',
    'Commonworld veröffentlicht kuratierte Commons als eine gemeinsame Entdeckungsoberfläche.': 'Commonworld publishes curated Commons through one shared discovery surface.',
    'Der aktuelle Startkatalog enthält': 'The current initial catalog contains',
    'Commons mit digitaler und/oder öffentlich verortbarer Präsenz. Er ist ein begrenzter redaktioneller Ausschnitt und keine vollständige Weltstatistik.': 'Commons with digital and/or publicly mappable presence. It is a limited editorial selection, not a complete global statistic.',
    '<h2>Daten und Quellen</h2>': '<h2>Data and sources</h2>',
    'Jeder Eintrag besitzt eine stabile': 'Each entry has a stable',
    ', ein unveränderliches Datum der ersten Katalogaufnahme, Quellen, Abrufdaten, Aktivitäts- und Kurationsangaben. Die JSON-Dateien sind dieselbe Datenwahrheit wie Globus und Textansicht. Fehlende Katalogeinträge bedeuten nicht, dass in einer Region keine Commons existieren.': ', an immutable date of first catalogue admission, sources, retrieval dates, activity information and curation information. The JSON files are the same data truth used by the globe and text view. Missing catalog entries do not mean that no Commons exist in a region.',
    '<h2>Was als Common gilt</h2>': '<h2>What counts as a Common</h2>',
    'Commonworld versteht ein Common als eine benennbare Ressource, Infrastruktur, Praxis oder Wissensbasis, die von mehreren Menschen gemeinsam genutzt, erhalten oder weiterentwickelt wird. Für die Aufnahme müssen gemeinsame Ressource, Gemeinschaft, Commoning-Praxis, Regeln und Verantwortung sowie gemeinsamer Nutzen durch primärnahe Quellen belegt sein. Open Source, Kostenfreiheit, Gemeinnützigkeit, Dezentralität oder viele Nutzer reichen für sich allein nicht aus. Die Formen bleiben offen; die Begründung ist verbindlich und im <a href="./contracts/commonworld/commons-definition.contract.json">Commons-Definitionsvertrag</a> maschinenlesbar.': 'Commonworld understands a Common as an identifiable resource, infrastructure, practice or body of knowledge that multiple people use, maintain or develop together. Admission requires primary-near evidence for a shared resource, community, commoning practice, rules and responsibility, and common benefit. Open source, free access, nonprofit status, decentralization or many users are not sufficient on their own. Forms remain open; justification is binding and machine-readable in the <a href="./contracts/commonworld/commons-definition.contract.json">Commons definition contract</a>.',
    '<h2>Vorschläge und Redaktion</h2>': '<h2>Suggestions and editorial review</h2>',
    'Über <a href="./propose.html">Commons vorschlagen</a> können öffentliche Kandidaten vorbereitet werden. Commonworld speichert das Formular nicht. Der bevorzugte Eingang ist ein öffentliches GitHub-Issue; alternativ entsteht eine lokale JSON-Datei. Vorschläge werden nie automatisch veröffentlicht. Die Redaktion prüft Identität, primärnahe Quellen, Commons-Eigenschaft, Handlungswege, Datenschutz, Ortsgenauigkeit, Dubletten und Aktualität nach dem <a href="./contracts/commonworld/editorial-review.contract.json">Redaktionsvertrag</a> und dokumentiert die Aufnahme im <a href="./contracts/commonworld/commons-basis.schema.json">Commons-Basisnachweis</a>. Seit dem 31. Juli 2026 benötigen neue oder wesentlich neu geprüfte Einträge diesen Nachweis; ältere Einträge werden spätestens zu ihrer bestehenden Wiedervorlage rückwirkend geprüft. Bereits fällige Altbestände erhalten einmalig bis zum 31. August 2026 Zeit.': 'Public candidates can be prepared through <a href="./propose.html">Suggest a Commons</a>. Commonworld does not store the form. The preferred intake path is a public GitHub issue; alternatively, a local JSON file is produced. Suggestions are never published automatically. Editorial review checks identity, primary-near sources, Commons characteristics, ways to engage, privacy, location precision, duplicates and freshness under the <a href="./contracts/commonworld/editorial-review.contract.json">editorial review contract</a> and documents admission in a <a href="./contracts/commonworld/commons-basis.schema.json">Commons basis record</a>. Since 31 July 2026, new or materially re-reviewed entries require this record; older entries are reviewed retroactively no later than their existing review date. Legacy entries already due receive a one-time grace period until 31 August 2026.',
    '<h2>Orte und Privatsphäre</h2>': '<h2>Locations and privacy</h2>',
    'Digitale Commons erhalten keine erfundenen Kartenkoordinaten. Geografische Angaben können exakt, angenähert oder verborgen sein. Verborgene Orte erhalten keine Geometrie und werden nicht aus anderen Angaben rekonstruiert.': 'Digital Commons are not assigned invented map coordinates. Geographic information may be exact, approximate or hidden. Hidden locations have no geometry and are not reconstructed from other information.',
    '<h2>Technischer Betrieb</h2>': '<h2>Technical operation</h2>',
    'Die Seite läuft statisch über GitHub Pages. MapLibre wird lokal ausgeliefert. Die Basiskarte kommt von der öffentlichen OpenFreeMap-Instanz als nichtkritische Best-effort-Abhängigkeit ohne behauptetes SLA. Bei Kartenfehlern bleiben Katalog und Textansicht verfügbar.': 'The site runs statically on GitHub Pages. MapLibre is served locally. The basemap comes from the public OpenFreeMap instance as a non-critical best-effort dependency with no claimed SLA. If the map fails, the catalog and text view remain available.',
    '<h2>Datenschutz</h2>': '<h2>Privacy</h2>',
    'Commonworld besitzt keine Konten, eigene Telemetrie, Cookies oder schreibende API. Kartenabrufe gehen direkt an OpenFreeMap; dort kann technisch die IP-Adresse verarbeitet und zeitweise zur Sicherheit protokolliert werden.': 'Commonworld has no accounts, first-party telemetry, cookies or write API. Map requests go directly to OpenFreeMap; the IP address may technically be processed there and temporarily logged for security.',
    '<h2>Barrierefreiheit</h2>': '<h2>Accessibility</h2>',
    'Textansicht, Tastaturpfad, reduzierte Bewegung und No-JavaScript-Katalog sind vorhanden. Eine vollständige Screenreader-Produkttauglichkeit oder WCAG-Konformität wird noch nicht behauptet.': 'A text view, keyboard path, reduced-motion handling and a no-JavaScript catalog are available. Full screen-reader product suitability or WCAG conformance is not yet claimed.',
    '<h2>Lizenzen und maschinenlesbare Grenzen</h2>': '<h2>Licenses and machine-readable boundaries</h2>',
    'Der <a href="https://github.com/heimgewebe/commonworld" rel="external noreferrer">Commonworld-Quellcode</a> wird ohne Gewährleistung unter AGPL-3.0-only bereitgestellt; der <a href="./LICENSE">vollständige Lizenztext</a> ist öffentlich. Von Commonworld erstellte Katalogdaten stehen unter CC0-1.0. Fremde Marken, Karten- und Quelldaten behalten ihre eigenen Rechte. Der <a href="./contracts/commonworld/current-state.contract.json">aktuelle Betriebsstand</a>, das <a href="./catalog/catalog.json">Katalogmanifest</a> und das <a href="./contracts/commonworld/project.schema.json">Datenschema</a> sind öffentlich lesbar.': 'The <a href="https://github.com/heimgewebe/commonworld" rel="external noreferrer">Commonworld source code</a> is provided without warranty under AGPL-3.0-only; the <a href="./LICENSE">full license text</a> is public. Catalog data created by Commonworld is released under CC0-1.0. Third-party trademarks, map data and source data retain their own rights. The <a href="./contracts/commonworld/current-state.contract.json">current operational state</a>, <a href="./catalog/catalog.json">catalog manifest</a> and <a href="./contracts/commonworld/project.schema.json">data schema</a> are publicly readable.'
}


def _wave1_replacements(locale: str, section: str, english_replacements: dict[str, str], root: Path = ROOT) -> dict[str, str]:
    normalized = normalize_locale(locale)
    pack = locale_pack(normalized, root).get(section)
    if not isinstance(pack, dict):
        raise ValueError(f"candidate locale {normalized} lacks {section} translations")
    english_values = list(dict.fromkeys(english_replacements.values()))
    expected_keys = [f"{section}_{index:03d}" for index in range(1, len(english_values) + 1)]
    if list(pack) != expected_keys:
        raise ValueError(f"candidate locale {normalized} {section} keys drift from the English inventory")
    return {source: pack[key] for source, key in zip(english_values, expected_keys, strict=True)}


def _decorate_surface(markup: str, locale: str, root: Path = ROOT) -> str:
    """Apply document language/direction and candidate-only preview markers.

    Non-baseline Wave-1 surfaces always receive correct ``html lang`` and ``dir``,
    including after later promotion to released. Preview markers (noindex, banner,
    ``data-locale-candidate``) remain candidate-only so released Arabic keeps RTL
    without staying a technical preview.
    """
    normalized = normalize_locale(locale)
    if normalized not in WAVE1_LOCALES:
        return markup
    entry = locale_entry(normalized, root)
    direction = entry.get("direction", "ltr")
    markup, count = re.subn(
        r"<html\b[^>]*>",
        f'<html lang="{normalized}" dir="{direction}">',
        markup,
        count=1,
    )
    if count != 1:
        raise ValueError(f"locale {normalized} surface lacks one html element")
    if normalized not in CANDIDATE_LOCALES:
        # Released Wave-1 surfaces must not retain candidate-only markers.
        markup = re.sub(
            r'\s*<meta name="robots" content="noindex,nofollow">\s*',
            "\n  ",
            markup,
            count=1,
        )
        markup = re.sub(
            r'\s*<aside class="locale-candidate-banner"[^>]*>.*?</aside>\s*',
            "\n  ",
            markup,
            count=1,
            flags=re.DOTALL,
        )
        markup = re.sub(
            r'\s*data-locale-candidate="[^"]*"',
            "",
            markup,
            count=1,
        )
        return markup
    if 'name="robots"' not in markup:
        marker = '<meta name="viewport"'
        position = markup.find(marker)
        if position < 0:
            raise ValueError(f"candidate locale {normalized} surface lacks viewport metadata")
        markup = markup[:position] + '<meta name="robots" content="noindex,nofollow">\n  ' + markup[position:]
    notice = locale_pack(normalized, root).get("static", {}).get("candidate_notice")
    if not isinstance(notice, str) or not notice.strip():
        raise ValueError(f"candidate locale {normalized} lacks candidate_notice")
    banner = (
        f'<aside class="locale-candidate-banner" role="status" lang="{normalized}">'
        f"{escape(notice)}</aside>\n"
    )

    def decorate_body(match: re.Match[str]) -> str:
        attributes = match.group(1)
        return f'<body{attributes} data-locale-candidate="{normalized}">\n  {banner}'

    markup, body_count = re.subn(r"<body([^>]*)>", decorate_body, markup, count=1)
    if body_count != 1:
        raise ValueError(f"candidate locale {normalized} surface lacks one body element")
    return markup


# Backward-compatible alias used by older call sites and tests.
_decorate_candidate_surface = _decorate_surface


def _active_shell_replacements(replacements: dict[str, str]) -> dict[str, str]:
    # The reviewed locale packs bind shell translations by position. Retire
    # the three obsolete legend entries without shifting later translations.
    return {
        source: translation
        for slot, (source, translation) in enumerate(replacements.items(), 1)
        if slot not in (104, 105, 107)
    }


def translate_shell(markup: str, locale: str) -> str:
    normalized = normalize_locale(locale)
    if normalized == "de":
        return markup
    translated = replace_exact(markup, _active_shell_replacements(SHELL_REPLACEMENTS_EN), surface="public shell")
    if normalized in WAVE1_LOCALES:
        translated = replace_exact(
            translated,
            _active_shell_replacements(_wave1_replacements(normalized, "shell", SHELL_REPLACEMENTS_EN)),
            surface=f"public shell {normalized}",
        )
    return _decorate_surface(translated, normalized)


def translate_method(markup: str, locale: str) -> str:
    normalized = normalize_locale(locale)
    if normalized == "de":
        return markup
    translated = replace_exact(markup, METHOD_REPLACEMENTS_EN, surface="method page")
    if normalized in WAVE1_LOCALES:
        translated = replace_exact(
            translated,
            _wave1_replacements(normalized, "method", METHOD_REPLACEMENTS_EN),
            surface=f"method page {normalized}",
        )
    return _decorate_surface(translated, normalized)


def _locale_choice_href(surface: str, choice: str) -> str:
    registry_surface = "proposal" if surface == "propose" else surface
    target_locale = DEFAULT_LOCALE if choice == "auto" else choice
    file_name = surface_file(target_locale, registry_surface)
    href = "./" if file_name == "index.html" else f"./{file_name}"
    return f"{href}?ui_lang={choice}"


def _locale_navigation_copy(locale: str, root: Path = ROOT) -> dict[str, str]:
    normalized = normalize_locale(locale)
    if normalized == "en":
        return {
            "heading": "Interface language",
            "label": "Choose interface language",
            "automatic": "Automatic – device language",
            "effective": "Effective language: English",
        }
    if normalized == "de":
        return {
            "heading": "Oberflächensprache",
            "label": "Oberflächensprache wählen",
            "automatic": "Automatisch – Gerätesprache",
            "effective": "Aktive Sprache: Deutsch",
        }
    static = locale_pack(normalized, root).get("static", {})
    keys = {
        "heading": "interface_language",
        "label": "choose_interface_language",
        "automatic": "automatic_device_language",
        "effective": "effective_language",
    }
    copy = {name: static.get(key) for name, key in keys.items()}
    if any(not isinstance(value, str) or not value.strip() for value in copy.values()):
        raise ValueError(f"candidate locale {normalized} lacks locale-navigation copy")
    return copy  # type: ignore[return-value]


def _locale_preview_label(locale: str) -> str:
    normalized = normalize_locale(locale)
    return PREVIEW_LABELS.get(normalized, PREVIEW_LABELS[DEFAULT_LOCALE])


def _locale_choice_link(surface: str, tag: str, current_locale: str) -> str:
    entry = locale_entry(tag)
    current = ' aria-current="page"' if current_locale == tag else ""
    status = "candidate" if tag in CANDIDATE_LOCALES else "released"
    status_markup = ""
    if status == "candidate":
        status_markup = (
            f'<span class="language-choice-status">{escape(_locale_preview_label(current_locale))}</span>'
        )
    return (
        f'<a class="language-choice" href="{_locale_choice_href(surface, tag)}" '
        f'lang="{tag}" dir="{entry.get("direction", "ltr")}" '
        f'data-locale-choice="{tag}" data-locale-surface="{surface}" '
        f'data-locale-status="{status}"{current}>'
        f'<span class="language-choice-name">{escape(entry["native_name"])}</span>'
        f'{status_markup}</a>'
    )


def inject_locale_navigation(markup: str, locale: str, surface: str = "index") -> str:
    normalized = normalize_locale(locale)
    copy = _locale_navigation_copy(normalized)
    automatic = (
        f'<a class="language-choice language-choice--auto" '
        f'href="{_locale_choice_href(surface, "auto")}" data-locale-choice="auto" '
        f'data-locale-surface="{surface}">'
        f'<span class="language-choice-name">{escape(copy["automatic"])}</span></a>'
    )
    links = "".join(
        _locale_choice_link(surface, tag, normalized)
        for tag in SELECTABLE_UI_LOCALES
    )
    if surface == "index":
        control = (
            f'<nav class="language-switch language-switch--settings" '
            f'aria-label="{escape(copy["label"])}" data-locale-surface="{surface}">'
            f'{automatic}<div class="language-choice-grid">{links}</div></nav>'
            f'<p class="language-effective visually-hidden" data-locale-effective '
            f'aria-live="polite">{escape(copy["effective"])}</p>'
        )
        section = (
            '<section class="settings-section language-settings"><h3>'
            + escape(copy["heading"])
            + '</h3>' + control + '</section>\n        '
        )
        interaction = "Interaction" if normalized == "en" else "Bedienung"
        if normalized in WAVE1_LOCALES:
            interaction = locale_pack(normalized).get("static", {}).get("interaction", interaction)
        marker = '<section class="settings-section">\n          <h3>' + interaction + '</h3>'
        if marker not in markup:
            raise ValueError(f"locale navigation insertion marker missing for {normalized}/{surface}")
        return markup.replace(marker, section + marker, 1)

    control = (
        f'<div class="language-switch language-switch--compact" role="group" '
        f'aria-label="{escape(copy["label"])}" data-locale-surface="{surface}">'
        f'{automatic}{links}</div>'
        f'<p class="language-effective" data-locale-effective '
        f'aria-live="polite">{escape(copy["effective"])}</p>'
    )
    marker = '<p><a class="secondary-back-link"'
    position = markup.find(marker)
    if position < 0:
        raise ValueError(f"locale navigation insertion marker missing for {normalized}/{surface}")
    end = markup.find('</p>', position)
    if end < 0:
        raise ValueError(f"locale navigation paragraph is malformed for {normalized}/{surface}")
    end += 4
    return markup[:end] + '\n      ' + control + markup[end:]


def german_surface_links(markup: str, locale: str, surface: str = "index") -> str:
    normalized = normalize_locale(locale)
    if normalized == "en":
        return markup
    index_href = "./" if surface_file(normalized, "index") == "index.html" else f'./{surface_file(normalized, "index")}'
    method_href = f'./{surface_file(normalized, "method")}'
    proposal_href = f'./{surface_file(normalized, "proposal")}'
    if surface == "index":
        return markup.replace('href="./propose.html"', f'href="{proposal_href}"').replace('href="./method.html"', f'href="{method_href}"')
    if surface == "method":
        return markup.replace('href="./">', f'href="{index_href}">').replace('href="./propose.html"', f'href="{proposal_href}"')
    if surface == "propose":
        return markup.replace('href="./">', f'href="{index_href}">').replace('href="./method.html"', f'href="{method_href}"')
    return markup
