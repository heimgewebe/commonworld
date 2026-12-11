"""Shared public-geography validation helpers for Commonworld build tooling."""
from __future__ import annotations


def valid_position(value: object) -> bool:
    return (
        isinstance(value, list)
        and len(value) == 2
        and all(isinstance(number, (int, float)) and not isinstance(number, bool) for number in value)
        and -180 <= value[0] <= 180
        and -90 <= value[1] <= 90
    )


def valid_ring(value: object) -> bool:
    return (
        isinstance(value, list)
        and len(value) >= 4
        and all(valid_position(position) for position in value)
        and value[0] == value[-1]
    )


def public_location(location: object) -> bool:
    if not isinstance(location, dict) or location.get("mode") == "hidden":
        return False
    geometry = location.get("geometry")
    if not isinstance(geometry, dict):
        return False
    geometry_type = geometry.get("type")
    coordinates = geometry.get("coordinates")
    valid_geometry = (
        (geometry_type == "Point" and valid_position(coordinates))
        or (geometry_type == "Polygon" and isinstance(coordinates, list) and bool(coordinates) and all(valid_ring(ring) for ring in coordinates))
        or (
            geometry_type == "MultiPolygon"
            and isinstance(coordinates, list)
            and bool(coordinates)
            and all(isinstance(polygon, list) and bool(polygon) and all(valid_ring(ring) for ring in polygon) for polygon in coordinates)
        )
    )
    if not valid_geometry:
        return False
    mode = location.get("mode")
    if mode == "approximate":
        uncertainty = location.get("uncertainty_meters_min")
        return (
            geometry_type == "Point"
            and isinstance(uncertainty, (int, float))
            and not isinstance(uncertainty, bool)
            and uncertainty > 0
        )
    return mode == "exact"


def public_locations(record: dict) -> list[dict]:
    presence = record.get("presence", {}) if isinstance(record.get("presence"), dict) else {}
    locations = presence.get("geographic", [])
    if not isinstance(locations, list):
        return []
    return [location for location in locations if public_location(location)]


def publicly_mappable(record: dict) -> bool:
    return bool(public_locations(record))


def compact_spatial_presence(record: dict) -> dict:
    """Project typed public relationships without manufacturing location facts."""
    from copy import deepcopy

    presence = record.get("presence", {})
    public = []
    non_geometric = []
    for location in presence.get("geographic", []):
        role = location.get("spatial_role")
        status = location.get("geometry_status")
        if location.get("mode") == "hidden":
            if role is not None and status is not None:
                non_geometric.append({"spatial_role": role, "geometry_status": status})
            continue
        if "geometry" not in location:
            continue
        entry = {"mode": location["mode"], "geometry": deepcopy(location["geometry"])}
        if role is not None and status is not None:
            entry.update(spatial_role=role, geometry_status=status)
            if location["mode"] == "approximate":
                entry["uncertainty_meters_min"] = location["uncertainty_meters_min"]
        public.append(entry)
    digital = presence.get("digital", {})
    result = {"geographic": public, "digital": bool(digital.get("available"))}
    if digital.get("spatial_role") is not None:
        result["digital_spatial_role"] = digital["spatial_role"]
    if non_geometric:
        result["non_geometric"] = non_geometric
    return result
