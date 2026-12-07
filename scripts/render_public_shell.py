#!/usr/bin/env python3
"""Render the public Commonworld globe-first shell from the canonical catalog."""

from __future__ import annotations

import html
import json
import re
import sys
from pathlib import Path
from typing import Callable

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from scripts.digital_taxonomy import derive_project_path, load_taxonomy, path_label
from scripts.commonworld_i18n import (
    CANDIDATE_LOCALES, DEFAULT_LOCALE, FALLBACK_LOCALE, action_label, german_surface_links,
    inject_locale_navigation, interface_static, load_locale, locale_pack, localize_records, normalize_locale,
    taxonomy_label, translate_method, translate_shell,
)
from scripts.locale_registry import locale_entry, locales_with_status, surface_file
from scripts.commonworld_geo import public_locations
from scripts.catalog_bootstrap import bootstrap_record
from scripts.public_cache import asset_version, stamp_page_build

ACTION_LINK_TYPES = {"visit", "use", "borrow", "learn", "contribute", "volunteer", "donate", "contact", "replicate"}
TAXONOMY = load_taxonomy(ROOT)

LANGUAGE_NATIVE_NAMES = {
    "ar": "العربية",
    "ca": "Català",
    "de": "Deutsch",
    "el": "Ελληνικά",
    "en": "English",
    "es": "Español",
    "it": "Italiano",
    "ku": "Kurdî",
    "ne": "नेपाली",
    "pt-BR": "Português (Brasil)",
    "syr": "ܣܘܪܝܝܐ",
    "zh": "中文",
}
RTL_LANGUAGE_CODES = frozenset({"ar", "syr"})
RECOVERY_PAGE_SIZE = 24


def language_option_direction(code: str) -> str:
    return "rtl" if code.split("-", 1)[0] in RTL_LANGUAGE_CODES else "ltr"


LANGUAGE_SELECT_RE = re.compile(r'(<select id="filter-language"[^>]*>)(.*?)(</select>)', re.S)
LANGUAGE_ALL_OPTION_RE = re.compile(r'<option value="">.*?</option>', re.S)
LANGUAGE_UNKNOWN_OPTION_RE = re.compile(r'<option value="unknown">.*?</option>', re.S)


def catalog_language_codes(records: list[dict]) -> list[str]:
    codes: set[str] = set()
    for record in records:
        languages = record.get("languages")
        if not isinstance(languages, dict) or not isinstance(languages.get("codes"), list):
            continue
        for code in languages["codes"]:
            if isinstance(code, str) and re.fullmatch(r"[a-z]{2,3}(?:-[A-Z]{2})?", code):
                codes.add(code)
    return sorted(codes, key=lambda code: (LANGUAGE_NATIVE_NAMES.get(code, code).casefold(), code))


def expand_language_filter_options(markup: str, records: list[dict]) -> str:
    match = LANGUAGE_SELECT_RE.search(markup)
    if not match:
        raise ValueError("rendered shell lacks the language filter select")
    body = match.group(2)
    all_option = LANGUAGE_ALL_OPTION_RE.search(body)
    unknown_option = LANGUAGE_UNKNOWN_OPTION_RE.search(body)
    if not all_option or not unknown_option:
        raise ValueError("rendered language filter lacks all/unknown boundary options")
    language_options = "".join(
        f'<option value="{html.escape(code, quote=True)}" lang="{html.escape(code, quote=True)}" dir="{language_option_direction(code)}">'
        f'{html.escape(LANGUAGE_NATIVE_NAMES.get(code, code))}</option>'
        for code in catalog_language_codes(records)
    )
    replacement = f"{match.group(1)}{all_option.group(0)}{language_options}{unknown_option.group(0)}{match.group(3)}"
    return markup[:match.start()] + replacement + markup[match.end():]

MODULE_IMPORT_DEPENDENCIES = (
    (
        "assets/commonworld-i18n.mjs",
        (
            "assets/commonworld-en-locale.mjs",
            "assets/commonworld-locale-registry.mjs",
            "assets/commonworld-wave1-locales.mjs",
        ),
    ),
    ("assets/commonworld-locale.mjs", ("assets/commonworld-i18n.mjs",)),
    (
        "assets/commonworld-core.mjs",
        ("assets/commonworld-i18n.mjs",),
    ),
    (
        "assets/commonworld-app.js",
        (
            "assets/commonworld-bootstrap-catalog.mjs",
            "assets/commonworld-regional-contexts.mjs",
            "assets/commonworld-catalog-runtime.mjs",
            "assets/commonworld-i18n.mjs",
            "assets/commonworld-core.mjs",
        ),
    ),
)

RUNTIME_URL_DEPENDENCIES = (
    (
        "assets/commonworld-app.js",
        (
            ("./assets/map/commonworld-country-boundaries.geojson", "assets/map/commonworld-country-boundaries.geojson"),
            ("./assets/map/openfreemap-liberty.json", "assets/map/openfreemap-liberty.json"),
            ("./assets/vendor/mapbox-gl-rtl-text.js", "assets/vendor/mapbox-gl-rtl-text.js"),
        ),
    ),
)

ORBIT_PROFILES = (
    (316, 300, -8),
    (310, 282, 20),
    (304, 268, 43),
    (298, 288, -31),
    (292, 274, 63),
    (286, 294, -62),
    (280, 262, 78),
    (274, 284, -77),
)


def orbit_path_data(rx: int, ry: int, cx: int = 320, cy: int = 320) -> str:
    """Return one deterministic closed SVG path for an ellipse-shaped orbit."""
    left = cx - rx
    right = cx + rx
    return f"M {left} {cy} A {rx} {ry} 0 1 1 {right} {cy} A {rx} {ry} 0 1 1 {left} {cy} Z"

def synchronize_module_import_versions(root: Path = ROOT) -> None:
    """Bind every local browser-module edge to the dependency bytes it loads."""
    for module_path, dependencies in MODULE_IMPORT_DEPENDENCIES:
        path = root / module_path
        source = path.read_text(encoding="utf-8")
        updated = source
        for dependency_path in dependencies:
            specifier = f"./{Path(dependency_path).name}"
            versioned = f"{specifier}?v={asset_version(dependency_path, root)}"
            pattern = re.compile(
                rf"(?P<prefix>(?:\bfrom\s+|\bimport\(\s*)['\"]){re.escape(specifier)}(?:\?v=[0-9a-f]{{12}})?(?P<suffix>['\"])"
            )
            updated, count = pattern.subn(
                lambda match: f"{match.group('prefix')}{versioned}{match.group('suffix')}",
                updated,
                count=1,
            )
            if count != 1:
                raise ValueError(f"{module_path}: expected exactly one import of {specifier}")
        if updated != source:
            path.write_text(updated, encoding="utf-8")


def synchronize_runtime_url_versions(root: Path = ROOT) -> None:
    """Bind browser-fetched static runtime URLs to the exact bytes they load."""
    for source_path, dependencies in RUNTIME_URL_DEPENDENCIES:
        path = root / source_path
        source = path.read_text(encoding="utf-8")
        updated = source
        for specifier, dependency_path in dependencies:
            versioned = f"{specifier}?v={asset_version(dependency_path, root)}"
            pattern = re.compile(rf"(?P<prefix>['\"]){re.escape(specifier)}(?:\?v=[0-9a-f]{{12}})?(?P<suffix>['\"])")
            updated, count = pattern.subn(
                lambda match: f"{match.group('prefix')}{versioned}{match.group('suffix')}",
                updated,
                count=1,
            )
            if count != 1:
                raise ValueError(f"{source_path}: expected exactly one runtime URL for {specifier}")
        if updated != source:
            path.write_text(updated, encoding="utf-8")


def homepage(record: dict) -> str:
    values = [link.get("url") for link in record.get("links", []) if link.get("type") == "homepage"]
    if len(values) != 1 or not values[0].startswith("https://"):
        raise ValueError(f"{record.get('id')}: exactly one HTTPS homepage required")
    return values[0]




def spatial_role_summary(record: dict, locale: str) -> str:
    """The same role/status labels as the interactive catalog; no inferred geometry."""
    presence = record.get("presence", {})
    locations = presence.get("geographic", [])
    entries = locations if locations else [presence.get("digital", {})]
    labels = []
    role_labels = {'practice_site': ('Praxisort', 'Practice site'), 'organization_site': ('Organisationsort', 'Organization site'), 'regional_reference': ('Regionaler Bezug', 'Regional context'), 'bioregional_reference': ('Bioregionaler Bezug', 'Bioregional context'), 'distributed_network': ('Verteiltes Netzwerk', 'Distributed network'), 'location_independent_digital': ('Ortsunabhängiges digitales Commons', 'Location-independent digital commons'), 'practice_site_reference': ('Praxisbezug (Orientierung)', 'Practice context (orientation)'), 'organization_site_reference': ('Organisationsbezug (Orientierung)', 'Organization context (orientation)'), 'reference_only': ('Bezug ohne öffentliche Geometrie', 'Context without public geometry'), 'withheld': ('Standortangaben nicht veröffentlicht', 'Location details not published'), 'unverified_geometry': ('Keine verifizierte Geometrie', 'No verified geometry'), 'orientation_only': ('Orientierungsanker, kein belegter Standort', 'Orientation anchor, not a verified site'), 'geographic_context': ('Geografischer Bezug', 'Geographic context')}
    for location in entries:
        role = location.get("spatial_role")
        status = location.get("geometry_status")
        if not role:
            continue
        if status == "orientation_only" and role in ("practice_site", "organization_site"):
            role += "_reference"
        if role not in role_labels:
            continue
        de, en = role_labels[role]
        label = interface_static(locale, "spatial_" + role, de=de, en=en)
        if status in ("reference_only", "withheld", "unverified_geometry"):
            de, en = role_labels[status]
            label += " · " + interface_static(locale, "spatial_" + status, de=de, en=en)
        if label not in labels:
            labels.append(label)
    return " · ".join(labels)

def presentation_label(record: dict, locale: str = FALLBACK_LOCALE, public_geo_locations: list[dict] | None = None) -> str:
    geo_locations = public_locations(record) if public_geo_locations is None else public_geo_locations
    has_geo = bool(geo_locations)
    has_digital = record.get("presence", {}).get("digital", {}).get("available") is True
    derivation = derive_project_path(record, TAXONOMY) if has_digital else None
    if derivation:
        nodes = {node["id"]: node for node in TAXONOMY.get("nodes", [])}
        labels = [
            taxonomy_label(node_id, nodes[node_id]["label_de"], locale, ROOT)
            for node_id in derivation["path"]
            if node_id in nodes and node_id != TAXONOMY.get("root_id")
        ]
        digital_label = " › ".join(labels)
    else:
        digital_label = interface_static(locale, "digital_commons", de="Digitale Commons", en="Digital Commons")
    onsite = interface_static(locale, "on_site", de="Vor Ort", en="On site")
    digital = interface_static(locale, "digital", de="Digital", en="Digital")
    commons = interface_static(locale, "commons", de="Commons", en="Commons")
    roles = spatial_role_summary(record, locale)
    if roles:
        return f"{roles} · {digital} · {digital_label}" if has_digital else roles
    if has_geo and has_digital:
        return f"{onsite} · {digital} · {digital_label}"
    if has_geo:
        return onsite
    if has_digital:
        return f"{digital} · {digital_label}"
    return commons


def location_summary(record: dict, locale: str = FALLBACK_LOCALE, public_geo_locations: list[dict] | None = None) -> str:
    roles = spatial_role_summary(record, locale)
    if roles:
        return roles
    locations = record.get("presence", {}).get("geographic", [])
    if not isinstance(locations, list) or not locations:
        return interface_static(
            locale,
            "location_independent_digital",
            de="Ortsunabhängige digitale Präsenz",
            en="Location-independent digital presence",
        )
    geo_locations = public_locations(record) if public_geo_locations is None else public_geo_locations
    public_count = len(geo_locations)
    hidden_count = sum(1 for location in locations if location.get("mode") == "hidden")
    parts = []
    if public_count:
        key = "public_location_one" if public_count == 1 else "public_location_many"
        parts.append(interface_static(
            locale,
            key,
            de="{count} öffentlicher Ort" if public_count == 1 else "{count} öffentliche Orte",
            en="{count} public location" if public_count == 1 else "{count} public locations",
            variables={"count": public_count},
        ))
    if hidden_count:
        key = "hidden_location_one" if hidden_count == 1 else "hidden_location_many"
        parts.append(interface_static(
            locale,
            key,
            de="{count} verborgener Ort" if hidden_count == 1 else "{count} verborgene Orte",
            en="{count} hidden location" if hidden_count == 1 else "{count} hidden locations",
            variables={"count": hidden_count},
        ))
    return " · ".join(parts) or interface_static(locale, "no_public_geometry", de="Keine öffentliche Geometrie", en="No public geometry")


def activity_notice(record: dict, locale: str = FALLBACK_LOCALE) -> str:
    if record.get("activity", {}).get("status") != "unknown":
        return ""
    observed_at = record.get("activity", {}).get("observed_at", "unknown")
    next_review_at = record.get("curation", {}).get("next_review_at", "open")
    if locale_entry(normalize_locale(locale))["direction"] == "rtl":
        observed_at = f"⁨{observed_at}⁩"
        next_review_at = f"⁨{next_review_at}⁩"
    return interface_static(
        locale,
        "activity_unknown",
        de="Aktueller Betriebszustand nicht zeitnah verifiziert. Quellen geprüft am {observed_at}; priorisierte Nachprüfung {next_review_at}.",
        en="Current operating status has not been verified recently. Sources reviewed on {observed_at}; priority re-review {next_review_at}.",
        variables={"observed_at": observed_at, "next_review_at": next_review_at},
    )


def load_records(root: Path = ROOT) -> list[dict]:
    manifest = json.loads((root / "catalog/catalog.json").read_text(encoding="utf-8"))
    records = [
        json.loads((root / "catalog" / relative).read_text(encoding="utf-8"))
        for relative in manifest["project_files"]
    ]
    if len(records) != manifest["entry_count"]:
        raise ValueError("catalog manifest entry count mismatch")
    return records


def curation_stale_notice(record: dict, locale: str = FALLBACK_LOCALE) -> str:
    if record.get("curation", {}).get("state") != "stale":
        return ""
    due = record.get("curation", {}).get("next_review_at", "")
    normalized = normalize_locale(locale)
    if normalized == "de":
        template = "Aktuelle redaktionelle Bestätigung ausstehend; Wiedervorlage {next}. Historische Angaben sind nicht erneut überprüft."
    elif normalized == "en":
        template = "Current editorial verification pending; review due {next}. Historical information is not newly verified."
    else:
        try:
            template = locale_pack(normalized)["ui"]["curation_stale"]
        except ValueError:
            # Unreleased locale candidates retain the explicitly English fallback.
            template = "Current editorial verification pending; review due {next}. Historical information is not newly verified."
    return template.replace("{next}", str(due))



def load_public_regional_contexts(root: Path = ROOT) -> list[dict]:
    path = root / "catalog/regional-contexts.v1.json"
    if not path.is_file():
        return []
    return json.loads(path.read_text(encoding="utf-8"))["contexts"]


def regional_context_locale(locale: str) -> str:
    return "de" if normalize_locale(locale) == "de" else "en"


def regional_context_caption(context: dict, locale: str) -> str:
    language = regional_context_locale(locale)
    network = context["reference"]["kind"] == "distributed_network"
    prefix = ("Verteiltes Netzwerk" if network else "Regionaler Bezug") if language == "de" else (
        "Distributed network" if network else "Regional context"
    )
    return f'{prefix}: {context["reference"]["labels"][language]}'


def render_regional_context_card(contexts: list[dict], locale: str) -> str:
    language = regional_context_locale(locale)
    return "".join(
        f'<p class="catalog-location" data-public-regional-context lang="{language}" dir="ltr">'
        f'{html.escape(regional_context_caption(context, locale))}</p>'
        for context in contexts
    )


def render_regional_context_detail(record: dict, locale: str, root: Path = ROOT) -> str:
    contexts = [context for context in load_public_regional_contexts(root) if context["project_id"] == record["id"]]
    if not contexts:
        return ""
    language = regional_context_locale(locale)
    heading = "Öffentlicher Regions- oder Netzwerkbezug" if language == "de" else "Public regional or network context"
    view_heading = ("Kartenausschnitte zur Orientierung (keine Commons-Standorte oder Gebietsgrenzen):"
                    if language == "de" else
                    "Map views for orientation (not Commons locations or territory boundaries):")
    details = []
    for context in contexts:
        caption = html.escape(regional_context_caption(context, locale))
        note = html.escape(context["public_notes"][language])
        details.append(f'<p><strong>{caption}</strong></p><p>{note}</p>')
        if context.get("navigation_views"):
            items = "".join(
                f'<li>{html.escape(view["labels"][language])} · '
                f'<a href="{html.escape(view["source_url"], quote=True)}" rel="external noreferrer">'
                f'{html.escape(view["source_label"])}</a> · {html.escape(view["license"])}</li>'
                for view in context["navigation_views"]
            )
            details.append(f'<p>{view_heading}</p><ul>{items}</ul>')
    return (f'<section data-public-regional-context lang="{language}" dir="ltr">'
            f'<h2>{heading}</h2>{"".join(details)}</section>')


def render_regional_context_module(root: Path = ROOT) -> str:
    payload = json.dumps(load_public_regional_contexts(root), ensure_ascii=False, separators=(",", ":"))
    payload = payload.replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")
    return ("// Generated from catalog/regional-contexts.v1.json. Do not edit.\n"
            f"export const PUBLIC_REGIONAL_CONTEXTS = {payload};\n")


def render_cards(
    records: list[dict],
    *,
    interactive: bool = True,
    locale: str = FALLBACK_LOCALE,
    project_page_url: Callable[[str], str] | None = None,
    project_json_url: Callable[[str], str] | None = None,
    root: Path = ROOT,
) -> str:
    cards: list[str] = []
    context_by_id: dict[str, list[dict]] = {}
    for context in load_public_regional_contexts(root):
        context_by_id.setdefault(context["project_id"], []).append(context)
    for record in records:
        identifier = html.escape(record["id"], quote=True)
        title = html.escape(record["title"])
        summary = html.escape(record["summary"])
        title_locale = record.get("_title_locale")
        summary_locale = record.get("_content_locale")
        def content_boundary_for(field_locale: object) -> str:
            if not isinstance(field_locale, str) or not field_locale:
                return ' dir="auto"'
            field_direction = "ltr" if field_locale.lower() == "en" else "auto"
            return (
                f' lang="{html.escape(field_locale, quote=True)}"'
                f' dir="{field_direction}"'
            )
        title_boundary = content_boundary_for(title_locale)
        summary_boundary = content_boundary_for(summary_locale)
        geo_locations = public_locations(record)
        label = html.escape(presentation_label(record, locale, geo_locations))
        place = html.escape(location_summary(record, locale, geo_locations))
        regional_context = render_regional_context_card(context_by_id.get(record["id"], []), locale)
        notice = html.escape(activity_notice(record, locale))
        notice_html = f'            <p class="catalog-activity-notice">{notice}</p>\n' if notice else ""
        stale = html.escape(curation_stale_notice(record, locale))
        if stale:
            notice_html += f'            <p class="catalog-activity-notice catalog-curation-stale-notice">{stale}</p>\n'
        url = html.escape(homepage(record), quote=True)
        project_page_link = ""
        if project_page_url is not None:
            project_page_label = "Project page" if normalize_locale(locale) == "en" else "Projektseite"
            project_page_link = (
                f'              <a href="{html.escape(project_page_url(record["id"]), quote=True)}">'
                f'{project_page_label}</a>\n'
            )
        json_url = (
            project_json_url(record["id"])
            if project_json_url is not None
            else f"./catalog/projects/{record['id']}.json"
        )
        action_links = "\n".join(
            '              <a class="catalog-action-link" data-action-type="{}" href="{}" rel="external noreferrer">{} <span aria-hidden="true">↗</span></a>'.format(
                html.escape(link["type"], quote=True),
                html.escape(link["url"], quote=True),
                html.escape(link["label"]),
            )
            for link in record.get("links", [])
            if link.get("type") in ACTION_LINK_TYPES and link.get("type") in record.get("actions", [])
        )
        if action_links:
            action_links += "\n"
        action = (
            f'              <button class="catalog-select" type="button" '
            f'data-commonproject-id="{identifier}" aria-pressed="false">{"Open" if normalize_locale(locale) == "en" else "Öffnen"}</button>\n'
            if interactive
            else ""
        )
        cards.append(
            f'''          <article class="catalog-card" id="project-{identifier}" data-commonproject-id="{identifier}">
            <p class="catalog-kind">{label}</p>
            <h2{title_boundary}>{title}</h2>
            <p{summary_boundary}>{summary}</p>
            <p class="catalog-location">{place}</p>
{regional_context}{notice_html}            <div class="catalog-actions">
{action}{action_links}              <a href="{url}" rel="external noreferrer">{html.escape(interface_static(locale, "official_website", de="Offizielle Seite", en="Official website"))} <span aria-hidden="true">↗</span></a>
{project_page_link}              <a href="{html.escape(json_url, quote=True)}" type="application/json">JSON</a>
            </div>
          </article>'''
        )
    return "\n".join(cards)


def render_locale_module(locale: str = DEFAULT_LOCALE, root: Path = ROOT) -> str:
    payload = json.dumps(load_locale(locale, root), ensure_ascii=False, separators=(",", ":"))
    payload = payload.replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")
    return (
        f"// Generated from catalog/locales/{normalize_locale(locale)}.json. Do not edit.\n"
        f"export const COMMONWORLD_{normalize_locale(locale).upper()}_LOCALE = Object.freeze({payload});\n"
    )


def render_bootstrap_catalog(records: list[dict]) -> str:
    payload = json.dumps([bootstrap_record(record) for record in records], ensure_ascii=False, separators=(",", ":"))
    payload = payload.replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")
    return (
        "// Generated by scripts/render_public_shell.py from the canonical catalog. Complete editorial detail remains available in public project JSON. Do not edit.\n"
        f"export const BOOTSTRAP_RECORDS = {payload};\n"
    )


def render_shell(root: Path = ROOT, locale: str = FALLBACK_LOCALE) -> str:
    normalized = normalize_locale(locale)
    page_name = surface_file(normalized, "index", root)
    brand_href = "./" if page_name == "index.html" else f"./{page_name}"
    static_skip_href = "/#static-catalog-fallback" if page_name == "index.html" else f"/{page_name}#static-catalog-fallback"
    records = localize_records(load_records(root), locale, root)
    paths = "\n".join(
        f'              <path id="sphere-path-{index}" d="{orbit_path_data(rx, ry)}" transform="rotate({rotation} 320 320)" />'
        for index, (rx, ry, rotation) in enumerate(ORBIT_PROFILES, start=1)
    )
    # JavaScript creates the interactive cards from the compact bootstrap. DE/EN keep a
    # bounded recovery page in the landing DOM; other released locales retain their
    # complete static projection until equivalent paginated recovery is proven.
    cards = ""
    bounded_recovery = normalized in {"de", "en"}
    fallback_records = records[:RECOVERY_PAGE_SIZE] if bounded_recovery else records
    recovery_index_url = "catalog/de/" if normalized == "de" else "catalog/"
    recovery_project_prefix = "catalog/de/projects/" if normalized == "de" else "catalog/projects/"
    fallback_cards = render_cards(
        fallback_records,
        interactive=False,
        locale=locale,
        project_page_url=(lambda identifier: f"{recovery_project_prefix}{identifier}.html") if bounded_recovery else None,
        project_json_url=(lambda identifier: f"catalog/projects/{identifier}.json") if bounded_recovery else None,
        root=root,
    )
    recovery_pagination = (
        f'        <p class="recovery-pagination"><a href="{recovery_index_url}">'
        f'Alle {len(records)} Commons in begrenzten Katalogseiten öffnen</a></p>'
        if bounded_recovery
        else ""
    )
    markup = f'''<!doctype html>
<html lang="de">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <meta name="color-scheme" content="dark" />
    <meta name="referrer" content="strict-origin-when-cross-origin" />
    <meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; img-src 'self' data: blob: https://tiles.openfreemap.org; connect-src 'self' https://tiles.openfreemap.org; font-src 'self' data: https://tiles.openfreemap.org; worker-src 'self' blob:; child-src blob:; object-src 'none'; base-uri 'self'; form-action 'none';" />
    <meta name="description" content="Commonworld macht Commons weltweit, regional, lokal und digital auf einem gemeinsamen Globus sichtbar." />
    <title>commonworld — Commons entdecken</title>
    <link rel="icon" href="./assets/commonworld-mark.svg?v={asset_version('assets/commonworld-mark.svg', root)}" type="image/svg+xml" />
    <link rel="alternate" type="application/json" href="./catalog/catalog.json" title="Commonworld-Katalog" />
    <link rel="alternate" type="application/schema+json" href="./contracts/commonworld/project.schema.json" title="CommonProject-Schema" />
    <link rel="stylesheet" href="./assets/vendor/maplibre-gl.css?v={asset_version('assets/vendor/maplibre-gl.css', root)}" />
    <link rel="stylesheet" href="./index.css?v={asset_version('index.css', root)}" />
    <link rel="stylesheet" href="./assets/ipad-layout.css?v={asset_version('assets/ipad-layout.css', root)}" />
    <script type="module" src="/assets/commonworld-release-check.js?v={asset_version('assets/commonworld-release-check.js', root)}"></script>
    <script src="./assets/vendor/maplibre-gl.js?v={asset_version('assets/vendor/maplibre-gl.js', root)}" defer></script>
    <script type="module" src="./assets/commonworld-locale.mjs?v={asset_version('assets/commonworld-locale.mjs', root)}"></script>
    <script type="module" src="./assets/commonworld-app.js?v={asset_version('assets/commonworld-app.js', root)}"></script>
  </head>
  <body data-presentation="globe">
    <a id="text-skip-link" class="skip-link" href="{static_skip_href}">Zur Textansicht springen</a>
    <main class="app-shell">
      <header class="topbar">
        <a class="brand" href="{brand_href}" aria-label="commonworld – Globus zurücksetzen">
          <span class="brand-mark" aria-hidden="true"></span>
          <span>commonworld</span>
        </a>
        <div class="discovery-control">
          <div class="search-control" role="search">
            <label class="visually-hidden" for="commons-search">Commons suchen</label>
            <span class="search-symbol" aria-hidden="true">⌕</span>
            <input id="commons-search" type="search" inputmode="search" autocomplete="off" placeholder="Was möchtest du tun oder finden?" aria-controls="discovery-list" />
            <button id="search-clear" class="search-clear" type="button" aria-label="Suche leeren" hidden>×</button>
          </div>
          <button id="filter-toggle" class="icon-button filter-toggle" type="button" aria-label="Suchergebnisse und Filter öffnen" aria-controls="discovery-panel" aria-expanded="false"><span class="filter-toggle-icon" aria-hidden="true"></span><span class="filter-toggle-label">Filter</span><span id="filter-toggle-count" class="filter-toggle-count" hidden>0</span></button>
        </div>
        <a class="proposal-link" href="./propose.html"><span class="proposal-symbol" aria-hidden="true">+</span><span class="proposal-label">Commons vorschlagen</span></a>
        <button id="settings-toggle" class="icon-button settings-toggle" type="button" aria-label="Einstellungen öffnen" aria-controls="settings-panel" aria-expanded="false"><span aria-hidden="true">⚙</span></button>
      </header>

      <section id="discovery-panel" class="discovery-panel" aria-labelledby="discovery-title" hidden>
        <div class="discovery-heading">
          <div><p class="kicker">Entdecken</p><h2 id="discovery-title">Passende Commons</h2></div>
          <button id="discovery-close" class="icon-button" type="button" aria-label="Suchergebnisse schließen">×</button>
        </div>
        <div id="active-filter-chips" class="active-filter-chips" aria-label="Aktive Filter"></div>
        <button id="filter-sections-toggle" type="button" aria-controls="filter-sections" aria-expanded="true" aria-hidden="true" tabindex="-1" hidden><span>Filter</span></button>
        <div id="filter-sections" class="filter-sections">
          <fieldset class="filter-group filter-group--purpose">
            <legend>Was?</legend>
            <div class="filter-group-controls">
              <label class="filter-commons-type"><span>Commons-Art</span><select id="filter-commons-type" data-intent-filter="commons_type"><option value="">Alle Arten</option><option value="knowledge">Wissen und Daten</option><option value="software">Software und Infrastruktur</option><option value="culture">Kultur und Medien</option><option value="food-seeds">Saatgut und Ernährung</option><option value="water">Wasser und Bewässerung</option><option value="energy">Energie</option><option value="housing-land">Boden und Wohnen</option><option value="health-care">Pflege und Gesundheit</option><option value="tools-repair">Werkzeuge, Reparatur und Fertigung</option><option value="community-network">Gemeinschaftsnetz</option><option value="other">Andere</option></select></label>
              <label class="filter-action"><span>Aktion</span><select id="filter-action" data-intent-filter="action"><option value="">Alle Aktionen</option><option value="use">Nutzen</option><option value="borrow">Ausleihen</option><option value="learn">Lernen</option><option value="contribute">Mitmachen</option><option value="volunteer">Ehrenamtlich helfen</option><option value="donate">Spenden</option><option value="visit">Besuchen</option><option value="contact">Kontaktieren</option><option value="replicate">Übertragen</option></select></label>
            </div>
          </fieldset>
          <fieldset class="filter-group filter-group--location">
            <legend>Wo?</legend>
            <div class="location-filter-layout">
              <fieldset class="filter-presence-group location-filter-block location-filter-block--presence"><legend>Erforderliche Präsenz</legend><div class="filter-presence-options"><label><input type="checkbox" id="filter-presence-geographic" name="presence" value="geographic" data-intent-filter="presence"> Geografischer Bezug</label><label><input type="checkbox" id="filter-presence-digital" name="presence" value="digital" data-intent-filter="presence"> Digital</label></div><small class="filter-presence-note">Mehrere ausgewählte Merkmale müssen gemeinsam erfüllt sein (UND).</small></fieldset>
              <div class="location-filter-block location-filter-block--destination">
                <h3>Ortsbezug</h3>
                <div class="spatial-destination-search">
                  <label for="spatial-destination-search">Ort oder Land suchen</label>
                  <input id="spatial-destination-search" type="search" inputmode="search" autocomplete="off" placeholder="Ort, Region oder Land" aria-controls="spatial-destination-results" aria-expanded="false" />
                  <ul id="spatial-destination-results" class="spatial-destination-results" aria-label="Ortsvorschläge"></ul>
                </div>
                <label class="location-country-filter"><span>Land</span><select id="filter-country"><option value="">Alle Länder</option></select></label>
                <div class="location-proximity-controls">
                  <label><span>Umkreis</span><select id="filter-nearby-radius" disabled><option value="">Kein Umkreis</option><option value="5000">5 km</option><option value="25000">25 km</option><option value="100000">100 km</option><option value="500000">500 km</option></select></label>
                  <button id="use-current-location" class="quiet-button" type="button">Meinen Standort verwenden</button>
                </div>
                <p id="geolocation-status" class="geolocation-status" role="status"></p>
                <p class="spatial-search-note">Land und Umkreis schließen sich aus. Der Umkreis berücksichtigt belegte Praxisorte und Flächen; bei ungefähren Standorten gilt die Entfernung zum veröffentlichten Anker.</p>
              </div>
            </div>
          </fieldset>
          <details id="advanced-filters" class="advanced-filters">
            <summary>Weitere Filter</summary>
            <div class="filter-group-controls">
              <label><span>Zugang</span><select id="filter-access" data-intent-filter="access"><option value="">Alle Zugänge</option><option value="public">Öffentlich</option><option value="membership">Mitgliedschaft</option><option value="restricted">Beschränkt</option><option value="unknown">Nicht angegeben</option></select></label>
              <label><span>Sprache</span><select id="filter-language" data-intent-filter="language"><option value="">Alle Angaben</option><option value="de">Deutsch</option><option value="unknown">Nicht angegeben</option></select></label>
              <label><span>Aktualität</span><select id="filter-freshness" data-intent-filter="freshness"><option value="">Jede Aktualität</option><option value="current">Aktuell geprüft</option><option value="stale">Prüfung fällig</option><option value="unknown">Nicht angegeben</option></select></label>
              <label><span>Kuration</span><select id="filter-curation" data-intent-filter="curation"><option value="">Jeder Status</option><option value="listed">Gelistet</option><option value="verified">Verifiziert</option><option value="featured">Hervorgehoben</option><option value="stale">Prüfung fällig</option><option value="unknown">Nicht angegeben</option></select></label>
            </div>
          </details>
        </div>
        <div class="discovery-summary-row">
          <label class="discovery-sort"><span>Sortieren nach</span><select id="discovery-sort" aria-describedby="discovery-sort-note"><option value="auto">Empfohlen</option><option value="catalogued">Neu im Katalog</option><option value="reviewed">Zuletzt geprüft</option><option value="title">Name A–Z</option></select></label>
          <p id="discovery-sort-note" class="discovery-sort-note">Empfohlen passt sich dem Kontext an: Suche nach Passung, Umkreis nach Nähe, sonst bleibt die gefilterte Reihenfolge erhalten.</p>
          <p id="discovery-count" class="discovery-count" role="status">{len(records)} Commons</p>
          <button id="filter-clear" class="quiet-button" type="button">Filter zurücksetzen</button>
        </div>
        <p id="discovery-empty" class="discovery-empty" hidden>Keine Commons entsprechen dieser Suche und Filterkombination.</p>
        <ol id="discovery-list" class="discovery-list" aria-label="Rangfolge der Commons-Suchergebnisse"></ol>
        <button id="discovery-show-text" class="quiet-button result-continuation" type="button" hidden>Alle Treffer in der Textansicht anzeigen</button>
      </section>

      <section id="globe-surface" class="globe-surface" aria-label="Commonworld-Globus">
        <figure class="globe-stage" aria-labelledby="globe-caption" data-runtime-state="loading" data-visual-ready="false" data-view-phase="overview" data-map-renders="0" data-overlay-renders="0">
          <div id="map" class="globe-map" role="region" aria-label="Interaktiver Commonworld-Globus"></div>
          <svg id="digital-sphere" class="digital-sphere" viewBox="0 0 640 640" role="group" aria-labelledby="sphere-title" aria-describedby="sphere-ring-accessible-summary">
            <title id="sphere-title">Digitale Commons-Sphäre aus Namen und Kategorien</title>
            <defs>
              <radialGradient id="sphere-center-fade">
                <stop offset="0%" stop-color="black" />
                <stop offset="58%" stop-color="black" />
                <stop offset="78%" stop-color="white" />
                <stop offset="100%" stop-color="white" />
              </radialGradient>
              <mask id="sphere-mask"><rect width="640" height="640" fill="url(#sphere-center-fade)" /></mask>
              <g id="sphere-paths" fill="none">
{paths}
              </g>
            </defs>
            <g id="sphere-rings" mask="url(#sphere-mask)" aria-hidden="true"></g>
            <circle id="sphere-edge-control" class="sphere-edge-control" cx="320" cy="320" r="309" fill="none" stroke="transparent" stroke-width="44" pointer-events="stroke" role="button" tabindex="0" aria-label="Digitale Ringbündel öffnen. Antippen oder Eingabetaste drücken."></circle>
            <circle class="sphere-edge-focus" cx="320" cy="320" r="309" aria-hidden="true"></circle>
          </svg>
          <p id="sphere-ring-accessible-summary" class="visually-hidden"></p>
          <div id="layer-stack-visual" class="layer-stack-visual" aria-hidden="true"></div>

          <button id="layer-view-button" class="layer-view-button" type="button" aria-controls="layer-panel" aria-expanded="false">Digitale Sphäre</button>

          <div id="country-navigation-context" class="country-navigation-context" role="region" aria-label="Länderkontext" hidden>
            <p id="country-navigation-name" class="country-navigation-name"></p>
            <div class="country-navigation-actions">
              <button id="country-filter-action" class="quiet-button" type="button">Commons in diesem Land anzeigen</button>
              <button id="country-navigation-close" class="icon-button" type="button" aria-label="Länderkontext schließen">×</button>
            </div>
          </div>

          <div class="orientation-bar" role="group" aria-label="Globusorientierung">
            <button id="globe-reset" type="button">Erde</button>
            <span aria-hidden="true">›</span>
            <span id="semantic-level">Gesamtansicht</span>
            <span id="semantic-summary" class="semantic-summary" role="group">Katalogauszug · Abdeckung nicht bewertet</span>
            <span id="semantic-breadcrumb-accessible" class="visually-hidden"></span>
          </div>

          <details class="map-legend">
            <summary>Kartenlegende</summary>
            <div class="legend-body">
              <p class="legend-note">Farben zeigen die Commons-Art. Kreise markieren Praxisorte, umrandete Quadrate Organisationsorte. Flächen zeigen nur veröffentlichte Geometrien. Schriftfelder zeigen räumliche Bezüge, keine Gebietsgrenzen. Katalogabdeckung und Dichte sind nicht bewertet.</p>
              <ul id="commons-type-legend" class="legend-list" aria-label="Commons-Arten und Kartenzeichen"></ul>
              <ul class="legend-semantics">
                <li><span class="legend-semantic-mark legend-semantic-mark--coverage" aria-hidden="true"></span>Länderstreifen: relative Verteilung der dokumentierten Commons-Arten im jeweiligen Land</li>
                <li><span class="legend-semantic-mark legend-semantic-mark--count" aria-hidden="true"></span>Farbige Kreise: gröbere regionale Bündelung beim Hineinzoomen</li>
                <li><span class="legend-semantic-mark legend-semantic-mark--withheld" aria-hidden="true"></span>Versteckte Ortsbezüge fließen nicht in die räumliche Darstellung ein</li>
              </ul>
              <p class="legend-precision"><strong>Ortsgenauigkeit:</strong> Punkt = exakt, gestrichelte Fläche = ungefähr, durchgezogene Fläche = veröffentlichte Ausdehnung.</p>
              <div id="regional-context-legend" hidden></div>
            </div>
          </details>

          <p id="map-status" class="map-status" role="status">Globus wird geladen. Die Textansicht bleibt verfügbar.</p>
          <p id="globe-results" class="globe-results" role="status">{len(records)} Commons im aktuellen Katalog.</p>

          <aside id="layer-panel" class="layer-panel" aria-labelledby="layer-title" hidden>
            <h2 id="layer-title" class="visually-hidden">Digitale Commons aus der Nähe</h2>
            <p class="visually-hidden">Dieselben digitalen Commons erscheinen als hierarchische Ringbündel mit direktem Elternpfad und Namen.</p>
            <div class="layer-panel-controls">
              <button id="layer-search-toggle" class="icon-button layer-search-toggle" type="button" aria-label="Commons suchen und Ringbündel filtern" aria-controls="layer-discovery" aria-expanded="false">⌕</button>
              <button id="layer-close" class="icon-button layer-close" type="button" aria-label="Zur Globusansicht zurückkehren">×</button>
            </div>
            <nav id="layer-breadcrumb" class="digital-breadcrumb" aria-label="Digitaler Pfad"></nav>
            <p id="layer-current" class="digital-current" role="status">Digitale Commons-Sphäre</p>
            <div id="layer-discovery" class="layer-discovery" hidden>
              <label for="layer-search">Commons in den digitalen Ringbündeln suchen</label>
              <div class="layer-search-field"><span aria-hidden="true">⌕</span><input id="layer-search" type="search" inputmode="search" autocomplete="off" placeholder="Commons suchen" /></div>
              <div id="layer-buttons" class="layer-buttons"></div>
            </div>
            <div id="layer-track-deck" class="layer-track-deck" aria-label="Hierarchische digitale Commons-Ringbündel"></div>
            <p id="layer-project-status" class="visually-hidden" role="status" aria-live="polite" aria-atomic="true"></p>
            <div id="layer-projects" class="layer-projects" hidden></div>
          </aside>

          <figcaption id="globe-caption" class="visually-hidden">Erde → Großregion → Region → lokaler Zusammenhang → Commons</figcaption>
        </figure>
      </section>

      <section id="text-view" class="text-view" tabindex="-1" aria-labelledby="text-title" hidden>
        <header class="text-header">
          <p class="kicker">Textansicht</p>
          <h1 id="text-title">Commons direkt durchsuchen</h1>
          <p>Dieselben Identitäten, Filter und Auswahlen wie im Globus – ohne räumliche Darstellung.</p>
          <p id="text-count" class="text-count">{len(records)} Commons</p>
        </header>
        <div class="text-layout">
          <aside class="text-filters" aria-labelledby="text-filter-title">
            <h2 id="text-filter-title">Filter und digitale Ringbündel</h2>
            <button class="quiet-button text-discovery-open" type="button" data-open-discovery>Suchfilter öffnen</button>
            <nav id="text-layer-breadcrumb" class="digital-breadcrumb" aria-label="Digitaler Pfad in der Textansicht"></nav>
            <p id="text-layer-current" class="digital-current" role="status">Digitale Commons-Sphäre</p>
            <div id="text-layer-buttons" class="layer-buttons"></div>
            <p class="machine-note">Maschinenlesbar: <a href="./catalog/catalog.json" type="application/json">Katalogmanifest</a> · <a href="./contracts/commonworld/project.schema.json" type="application/schema+json">Datenschema</a></p>
          </aside>
          <div>
            <p id="text-empty" class="text-empty" hidden>Keine Commons entsprechen dieser Auswahl.</p>
            <div id="catalog" class="catalog-grid" aria-live="polite">
{cards}
            </div>
            <button id="text-show-more" class="quiet-button result-continuation" type="button" hidden>Weitere Commons anzeigen</button>
          </div>
        </div>
      </section>

      <div id="settings-panel" class="settings-panel" role="dialog" aria-modal="true" aria-labelledby="settings-title" aria-describedby="settings-description" hidden>
        <p id="settings-description" class="visually-hidden">Darstellung wählen und Informationen zu Daten, Methode und Lizenzen öffnen.</p>
        <div class="panel-heading">
          <div><p class="kicker">Einstellungen</p><h2 id="settings-title">Darstellung</h2></div>
          <button id="settings-close" class="icon-button" type="button" aria-label="Einstellungen schließen">×</button>
        </div>
        <div class="presentation-choices" role="radiogroup" aria-label="Darstellung wählen">
          <button type="button" role="radio" aria-checked="true" data-presentation-choice="globe"><strong>Globus</strong><span>Räumlich entdecken und zoomen</span></button>
          <button type="button" role="radio" aria-checked="false" data-presentation-choice="text"><strong>Text</strong><span>Dieselben Commons als Liste</span></button>
        </div>
        <section class="settings-section">
          <h3>Bedienung</h3>
          <p>Die Systemeinstellung für reduzierte Bewegung wird automatisch respektiert.</p>
        </section>
        <section class="settings-section">
          <h3>Daten und Methode</h3>
          <ul>
            <li><a href="./propose.html">Ein Commons vorschlagen</a></li>
            <li><a href="./catalog/catalog.json" type="application/json">Öffentliches Katalogmanifest</a></li>
            <li><a href="./contracts/commonworld/project.schema.json" type="application/schema+json">CommonProject-Schema</a></li>
            <li><a href="./method.html">Methode, Abdeckung und Datenschutz</a></li>
            <li><a href="./contracts/commonworld/current-state.contract.json" type="application/json">Aktueller Betriebsstand</a></li>
            <li><a href="./LICENSE">Code-Lizenz</a> · <a href="./LICENSE-DATA.md">Datenlizenz</a></li>
          </ul>
          <p>Statische, lesende JSON-Oberfläche. Das Vorschlagsformular speichert nichts bei Commonworld und bereitet nur einen öffentlichen GitHub-Kandidaten oder lokalen JSON-Download vor. Keine API-Laufzeit, kein Schreibweg und keine eigenständige CLI.</p>
          <p class="legal-note">© 2026 Commonworld contributors. Der Code wird ohne Gewährleistung unter AGPL-3.0-only weitergegeben. <a href="https://github.com/heimgewebe/commonworld" rel="external noreferrer">Quellcode</a> · <a href="./LICENSE">Lizenztext</a></p>
        </section>
      </div>

      <section id="project-focus" class="project-focus" tabindex="-1" aria-labelledby="focus-title" hidden>
        <div class="panel-heading"><div><p id="focus-presence" class="kicker"></p><h2 id="focus-title"></h2></div><button id="focus-close" class="icon-button" type="button" aria-label="Fokus schließen">×</button></div>
        <p id="focus-summary" class="focus-summary"></p>
        <p id="focus-selection-status" class="focus-selection-status" role="status" hidden></p>
        <div id="focus-catalog-detail-integrity" class="catalog-detail-integrity" hidden>
          <p id="focus-catalog-detail-status" role="status" aria-live="polite" aria-atomic="true"></p>
          <button id="focus-catalog-detail-retry" class="quiet-button catalog-detail-retry" type="button" hidden>Erneut prüfen</button>
        </div>
        <div class="focus-grid">
          <section><h3>Themen</h3><ul id="focus-themes"></ul></section>
          <section><h3>Möglichkeiten</h3><ul id="focus-actions"></ul></section>
          <section><h3>Orte</h3><ul id="focus-locations"></ul><div id="focus-regional-context" hidden></div></section>
          <section><h3>Digitale Präsenz</h3><p id="focus-digital"></p></section>
          <section><h3>Beziehungen</h3><ul id="focus-relations"></ul></section>
          <section><h3>Offizielle Links</h3><ul id="focus-links"></ul></section>
          <section><h3>Quellen</h3><ul id="focus-sources"></ul></section>
          <section><h3>Kuration</h3><p id="focus-curation"></p></section>
        </div>
      </section>

      <section id="static-catalog-fallback" class="static-catalog-fallback" tabindex="-1" aria-labelledby="static-catalog-fallback-title" data-static-catalog-fallback{f' data-recovery-page-size="{RECOVERY_PAGE_SIZE}"' if bounded_recovery else ''}>
        <p class="kicker">Textansicht</p>
        <h1 id="static-catalog-fallback-title">Commonworld-Katalog</h1>
        <p>Der vollständige lineare Katalog bleibt hier erreichbar, während die interaktive Ansicht lädt oder nicht verfügbar ist.</p>
{recovery_pagination}
        <div class="catalog-grid">
{fallback_cards}
        </div>
      </section>
    </main>
  </body>
</html>
'''
    markup = translate_shell(markup, locale)
    # Wave-1 translated shell snippets contain historical presentation markup.
    # Keep their reviewed text byte-identical while restoring the accessible
    # group role after locale substitution, where it would otherwise be lost.
    markup = markup.replace(
        '<span id="semantic-summary" class="semantic-summary">',
        '<span id="semantic-summary" class="semantic-summary" role="group">',
    )
    if normalized == "de":
        markup = markup.replace(
            "Der vollständige lineare Katalog bleibt hier erreichbar, während die interaktive Ansicht lädt oder nicht verfügbar ist.",
            f"Die ersten {len(fallback_records)} Einträge bleiben hier erreichbar, während die interaktive Ansicht lädt oder nicht verfügbar ist. Alle {len(records)} Einträge sind über begrenzte Katalogseiten und einzelne Projektseiten lesbar.",
        )
    elif normalized == "en":
        markup = markup.replace(
            "The complete linear catalog remains available here while the interactive view is loading or unavailable.",
            f"The first {len(fallback_records)} entries remain available here while the interactive view is loading or unavailable. All {len(records)} entries are readable through bounded catalog pages and individual project pages.",
        ).replace(
            f">Alle {len(records)} Commons in begrenzten Katalogseiten öffnen</a>",
            f">Open all {len(records)} Commons in bounded catalog pages</a>",
        )
    commons_noun = interface_static(normalized, "commons", de="Commons", en="Commons", root=root)
    markup = markup.replace(f'>{len(records)} Commons</p>', f'>{len(records)} {html.escape(commons_noun)}</p>')
    markup = expand_language_filter_options(markup, records)
    markup = german_surface_links(markup, locale, 'index')
    markup = inject_locale_navigation(markup, locale, 'index')
    return stamp_page_build(markup, page_name)


def render_method(root: Path = ROOT, locale: str = FALLBACK_LOCALE) -> str:
    normalized = normalize_locale(locale)
    page_name = surface_file(normalized, "method", root)
    manifest = json.loads((root / "catalog/catalog.json").read_text(encoding="utf-8"))
    count = manifest["entry_count"]
    markup = f"""<!doctype html>
<html lang="de">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="color-scheme" content="dark" />
    <meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'self'; form-action 'none';" />
    <meta name="description" content="Methode, Abdeckung, Datenschutz und Betriebsgrenzen von Commonworld." />
    <title>Commonworld — Methode und Grenzen</title>
    <link rel="icon" href="./assets/commonworld-mark.svg?v={asset_version('assets/commonworld-mark.svg', root)}" type="image/svg+xml" />
    <link rel="stylesheet" href="./index.css?v={asset_version('index.css', root)}" />
    <script type="module" src="./assets/commonworld-locale.mjs?v={asset_version('assets/commonworld-locale.mjs', root)}"></script>
  </head>
  <body class="method-page">
    <main>
      <p class="kicker">Commonworld</p>
      <h1>Methode, Abdeckung und Datenschutz</h1>
      <p><a class="secondary-back-link" href="./">← Zurück zum Globus</a></p>
      <section><h2>Was Commonworld zeigt</h2><p>Commonworld veröffentlicht kuratierte Commons als eine gemeinsame Entdeckungsoberfläche. Der aktuelle Startkatalog enthält {count} Commons mit digitaler und/oder öffentlich verortbarer Präsenz. Er ist ein begrenzter redaktioneller Ausschnitt und keine vollständige Weltstatistik.</p></section>
      <section><h2>Daten und Quellen</h2><p>Jeder Eintrag besitzt eine stabile <code>CommonProject.id</code>, ein unveränderliches Datum der ersten Katalogaufnahme, Quellen, Abrufdaten, Aktivitäts- und Kurationsangaben. Die JSON-Dateien sind dieselbe Datenwahrheit wie Globus und Textansicht. Fehlende Katalogeinträge bedeuten nicht, dass in einer Region keine Commons existieren.</p></section>
      <section><h2>Was als Common gilt</h2><p>Commonworld versteht ein Common als eine benennbare Ressource, Infrastruktur, Praxis oder Wissensbasis, die von mehreren Menschen gemeinsam genutzt, erhalten oder weiterentwickelt wird. Für die Aufnahme müssen gemeinsame Ressource, Gemeinschaft, Commoning-Praxis, Regeln und Verantwortung sowie gemeinsamer Nutzen durch primärnahe Quellen belegt sein. Open Source, Kostenfreiheit, Gemeinnützigkeit, Dezentralität oder viele Nutzer reichen für sich allein nicht aus. Die Formen bleiben offen; die Begründung ist verbindlich und im <a href="./contracts/commonworld/commons-definition.contract.json">Commons-Definitionsvertrag</a> maschinenlesbar.</p></section>
      <section><h2>Vorschläge und Redaktion</h2><p>Über <a href="./propose.html">Commons vorschlagen</a> können öffentliche Kandidaten vorbereitet werden. Commonworld speichert das Formular nicht. Der bevorzugte Eingang ist ein öffentliches GitHub-Issue; alternativ entsteht eine lokale JSON-Datei. Vorschläge werden nie automatisch veröffentlicht. Die Redaktion prüft Identität, primärnahe Quellen, Commons-Eigenschaft, Handlungswege, Datenschutz, Ortsgenauigkeit, Dubletten und Aktualität nach dem <a href="./contracts/commonworld/editorial-review.contract.json">Redaktionsvertrag</a> und dokumentiert die Aufnahme im <a href="./contracts/commonworld/commons-basis.schema.json">Commons-Basisnachweis</a>. Seit dem 31. Juli 2026 benötigen neue oder wesentlich neu geprüfte Einträge diesen Nachweis; ältere Einträge werden spätestens zu ihrer bestehenden Wiedervorlage rückwirkend geprüft. Bereits fällige Altbestände erhalten einmalig bis zum 31. August 2026 Zeit.</p></section>
      <section><h2>Orte und Privatsphäre</h2><p>Digitale Commons erhalten keine erfundenen Kartenkoordinaten. Geografische Angaben können exakt, angenähert oder verborgen sein. Verborgene Orte erhalten keine Geometrie und werden nicht aus anderen Angaben rekonstruiert.</p></section>
      <section><h2>Technischer Betrieb</h2><p>Die Seite läuft statisch über GitHub Pages. MapLibre wird lokal ausgeliefert. Die Basiskarte kommt von der öffentlichen OpenFreeMap-Instanz als nichtkritische Best-effort-Abhängigkeit ohne behauptetes SLA. Bei Kartenfehlern bleiben Katalog und Textansicht verfügbar.</p></section>
      <section><h2>Datenschutz</h2><p>Commonworld besitzt keine Konten, eigene Telemetrie, Cookies oder schreibende API. Kartenabrufe gehen direkt an OpenFreeMap; dort kann technisch die IP-Adresse verarbeitet und zeitweise zur Sicherheit protokolliert werden.</p></section>
      <section><h2>Barrierefreiheit</h2><p>Textansicht, Tastaturpfad, reduzierte Bewegung und No-JavaScript-Katalog sind vorhanden. Eine vollständige Screenreader-Produkttauglichkeit oder WCAG-Konformität wird noch nicht behauptet.</p></section>
      <section><h2>Lizenzen und maschinenlesbare Grenzen</h2><p>© 2026 Commonworld contributors. Der <a href="https://github.com/heimgewebe/commonworld" rel="external noreferrer">Commonworld-Quellcode</a> wird ohne Gewährleistung unter AGPL-3.0-only bereitgestellt; der <a href="./LICENSE">vollständige Lizenztext</a> ist öffentlich. Von Commonworld erstellte Katalogdaten stehen unter CC0-1.0. Fremde Marken, Karten- und Quelldaten behalten ihre eigenen Rechte. Der <a href="./contracts/commonworld/current-state.contract.json">aktuelle Betriebsstand</a>, das <a href="./catalog/catalog.json">Katalogmanifest</a> und das <a href="./contracts/commonworld/project.schema.json">Datenschema</a> sind öffentlich lesbar.</p></section>
    </main>
  </body>
</html>
"""
    markup = translate_method(markup, locale)
    markup = german_surface_links(markup, locale, 'method')
    markup = inject_locale_navigation(markup, locale, 'method')
    return stamp_page_build(markup, page_name)


def main() -> int:
    records = load_records(ROOT)
    (ROOT / "assets/commonworld-bootstrap-catalog.mjs").write_text(render_bootstrap_catalog(records), encoding="utf-8")
    (ROOT / "assets/commonworld-en-locale.mjs").write_text(render_locale_module("en", ROOT), encoding="utf-8")
    (ROOT / "assets/commonworld-regional-contexts.mjs").write_text(render_regional_context_module(ROOT), encoding="utf-8")
    synchronize_module_import_versions(ROOT)
    synchronize_runtime_url_versions(ROOT)
    render_locales = locales_with_status("released", "candidate", root=ROOT)
    for locale in render_locales:
        (ROOT / surface_file(locale, "method", ROOT)).write_text(render_method(ROOT, locale), encoding="utf-8")
        (ROOT / surface_file(locale, "index", ROOT)).write_text(render_shell(ROOT, locale), encoding="utf-8")
    print(f"commonworld localized globe-first shells and method pages rendered for {', '.join(render_locales)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
