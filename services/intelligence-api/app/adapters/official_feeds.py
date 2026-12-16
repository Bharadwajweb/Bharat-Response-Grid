"""Independent adapters for official & open geospatial/disaster feeds."""

import csv
from datetime import datetime, timezone
import io
from typing import Any

import httpx

from app.adapters.base import BaseDataAdapter
from app.config import settings
from app.schemas import DataSourceName


class OpenMeteoAdapter(BaseDataAdapter):
    source = DataSourceName.OPEN_METEO
    source_url = "https://open-meteo.com/"
    license_note = "Open-Meteo CC BY 4.0 non-commercial / attribution required."
    expected_fields = ["temperature_c", "humidity_pct", "wind_speed_kmh", "rain_mm", "pressure_hpa"]

    async def fetch_raw(self, client: httpx.AsyncClient, **params: Any) -> Any:
        lat = float(params.get("lat", 17.6868))
        lng = float(params.get("lng", 83.2185))
        url = (
            "https://api.open-meteo.com/v1/forecast"
            f"?latitude={lat}&longitude={lng}"
            "&current=temperature_2m,relative_humidity_2m,wind_speed_10m,rain,surface_pressure,weather_code"
            "&timezone=UTC&wind_speed_unit=kmh"
        )
        resp = await client.get(url)
        resp.raise_for_status()
        return resp.json()

    def validate_and_normalize(self, raw: Any) -> tuple[list[dict[str, Any]], datetime | None, list[str]]:
        if not isinstance(raw, dict) or "current" not in raw or not isinstance(raw["current"], dict):
            return [], None, ["Missing 'current' telemetry object"]
        cur = raw["current"]
        obs_str = cur.get("time")
        observed_at = None
        if isinstance(obs_str, str):
            try:
                observed_at = datetime.fromisoformat(obs_str.replace("Z", "+00:00"))
                if observed_at.tzinfo is None:
                    observed_at = observed_at.replace(tzinfo=timezone.utc)
            except ValueError:
                return [], None, [f"Invalid ISO timestamp: {obs_str}"]

        record = {
            "lat": raw.get("latitude"),
            "lng": raw.get("longitude"),
            "temperature_c": cur.get("temperature_2m"),
            "humidity_pct": cur.get("relative_humidity_2m"),
            "wind_speed_kmh": cur.get("wind_speed_10m"),
            "rain_mm": cur.get("rain", 0.0),
            "pressure_hpa": cur.get("surface_pressure"),
            "weather_code": cur.get("weather_code"),
        }
        return [record], observed_at, []


class UsgsEarthquakeAdapter(BaseDataAdapter):
    source = DataSourceName.USGS
    source_url = "https://earthquake.usgs.gov/earthquakes/feed/v1.0/"
    license_note = "USGS Public Domain Earthquake Hazards Program Feed."
    expected_fields = ["event_id", "magnitude", "depth_km", "lat", "lng", "place"]

    async def fetch_raw(self, client: httpx.AsyncClient, **params: Any) -> Any:
        feed = params.get("feed", "all_day")
        url = f"https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/{feed}.geojson"
        resp = await client.get(url)
        resp.raise_for_status()
        return resp.json()

    def validate_and_normalize(self, raw: Any) -> tuple[list[dict[str, Any]], datetime | None, list[str]]:
        if not isinstance(raw, dict) or not isinstance(raw.get("features"), list):
            return [], None, ["Invalid GeoJSON: missing 'features' list"]

        records: list[dict[str, Any]] = []
        latest_ts: datetime | None = None

        # Bounding box roughly covering India and surrounding tectonic plates (5N-38N, 65E-99E)
        for feat in raw["features"]:
            props = feat.get("properties") or {}
            geom = feat.get("geometry") or {}
            coords = geom.get("coordinates") or []
            if len(coords) < 3:
                continue
            lng, lat, depth_km = float(coords[0]), float(coords[1]), float(coords[2])
            if not (5.0 <= lat <= 38.5 and 65.0 <= lng <= 99.0):
                continue
            ts_ms = props.get("time")
            ev_time = datetime.fromtimestamp(ts_ms / 1000.0, tz=timezone.utc) if isinstance(ts_ms, (int, float)) else None
            if ev_time and (latest_ts is None or ev_time > latest_ts):
                latest_ts = ev_time
            records.append({
                "event_id": feat.get("id"),
                "magnitude": props.get("mag"),
                "depth_km": depth_km,
                "lat": lat,
                "lng": lng,
                "place": props.get("place", "Unknown"),
                "time": ev_time.isoformat() if ev_time else None,
            })

        return records, latest_ts or datetime.now(timezone.utc), []


class NasaFirmsAdapter(BaseDataAdapter):
    source = DataSourceName.NASA_FIRMS
    source_url = "https://firms.modaps.eosdis.nasa.gov/"
    license_note = "NASA EOSDIS FIRMS; requires server-side MAP_KEY."
    expected_fields = ["lat", "lng", "brightness", "frp", "confidence"]

    async def fetch_raw(self, client: httpx.AsyncClient, **params: Any) -> Any:
        if not settings.nasa_firms_map_key:
            raise RuntimeError("NASA_FIRMS_MAP_KEY is not configured on backend")
        days = int(params.get("days", 1))
        # India bounding box: west=68, south=6, east=98, north=37
        url = (
            f"https://firms.modaps.eosdis.nasa.gov/api/area/csv/"
            f"{settings.nasa_firms_map_key}/VIIRS_SNPP_NRT/68,6,98,37/{days}"
        )
        resp = await client.get(url)
        resp.raise_for_status()
        return resp.text

    def validate_and_normalize(self, raw: Any) -> tuple[list[dict[str, Any]], datetime | None, list[str]]:
        if not isinstance(raw, str) or "latitude" not in raw:
            return [], None, ["Unexpected NASA FIRMS CSV response"]
        reader = csv.DictReader(io.StringIO(raw))
        records: list[dict[str, Any]] = []
        for row in reader:
            try:
                records.append({
                    "lat": float(row["latitude"]),
                    "lng": float(row["longitude"]),
                    "brightness": float(row.get("bright_ti4") or row.get("brightness") or 0),
                    "frp": float(row.get("frp") or 0),
                    "confidence": row.get("confidence", "nominal"),
                    "acq_date": row.get("acq_date"),
                    "acq_time": row.get("acq_time"),
                })
            except (KeyError, ValueError):
                continue
        return records, datetime.now(timezone.utc), []


class ImdAdapter(BaseDataAdapter):
    source = DataSourceName.IMD
    source_url = "https://api.imd.gov.in/public/api_reference.html"
    license_note = "India Meteorological Department (IMD) official API; requires institutional authorization."
    expected_fields = ["station", "warning_level", "rainfall_24h_mm", "wind_kmh"]

    async def fetch_raw(self, client: httpx.AsyncClient, **params: Any) -> Any:
        if not settings.imd_api_key:
            raise RuntimeError("IMD_API_KEY not configured; awaiting official IMD API credentials")
        endpoint = params.get("endpoint", "https://api.imd.gov.in/api/current_wx_api.php")
        resp = await client.get(endpoint, headers={"X-API-Key": settings.imd_api_key})
        resp.raise_for_status()
        return resp.json()

    def validate_and_normalize(self, raw: Any) -> tuple[list[dict[str, Any]], datetime | None, list[str]]:
        if not isinstance(raw, list):
            return [], None, ["Expected list of IMD station observations"]
        records = []
        for item in raw:
            if not isinstance(item, dict):
                continue
            records.append({
                "station": item.get("Station") or item.get("station"),
                "warning_level": item.get("Warning") or item.get("warning_level"),
                "rainfall_24h_mm": item.get("Rainfall") or item.get("rainfall_24h_mm"),
                "wind_kmh": item.get("WindSpeed") or item.get("wind_kmh"),
            })
        return records, datetime.now(timezone.utc), []


class CwcAdapter(BaseDataAdapter):
    source = DataSourceName.CWC
    source_url = "https://cwc.gov.in/"
    license_note = "Central Water Commission (CWC) Flood Forecasting portal; requires authorized feed URL."
    expected_fields = ["station_name", "river", "water_level_m", "danger_level_m"]

    async def fetch_raw(self, client: httpx.AsyncClient, **params: Any) -> Any:
        feed_url = params.get("feed_url")
        if not feed_url:
            raise RuntimeError("CWC structured telemetry feed URL not configured")
        resp = await client.get(str(feed_url))
        resp.raise_for_status()
        return resp.json()

    def validate_and_normalize(self, raw: Any) -> tuple[list[dict[str, Any]], datetime | None, list[str]]:
        if not isinstance(raw, list):
            return [], None, ["Invalid CWC station list"]
        return raw, datetime.now(timezone.utc), []


class IncoisAdapter(BaseDataAdapter):
    source = DataSourceName.INCOIS
    source_url = "https://incois.gov.in/"
    license_note = "INCOIS Indian Tsunami Early Warning Centre & Ocean State Forecasts."
    expected_fields = ["region", "bulletin_type", "severity", "issued_at"]

    async def fetch_raw(self, client: httpx.AsyncClient, **params: Any) -> Any:
        feed_url = params.get("feed_url")
        if not feed_url:
            raise RuntimeError("INCOIS authenticated JSON/CAP endpoint not configured")
        resp = await client.get(str(feed_url))
        resp.raise_for_status()
        return resp.json()

    def validate_and_normalize(self, raw: Any) -> tuple[list[dict[str, Any]], datetime | None, list[str]]:
        if not isinstance(raw, list):
            return [], None, ["Invalid INCOIS bulletin payload"]
        return raw, datetime.now(timezone.utc), []


class IsroBhuvanAdapter(BaseDataAdapter):
    source = DataSourceName.ISRO_BHUVAN
    source_url = "https://bhuvan.nrsc.gov.in/"
    license_note = "ISRO NRSC Bhuvan Geospatial Services; token-gated access."
    expected_fields = ["layer", "tile_url", "bbox"]

    async def fetch_raw(self, client: httpx.AsyncClient, **params: Any) -> Any:
        if not settings.bhuvan_token:
            raise RuntimeError("BHUVAN_TOKEN not configured on backend")
        url = f"https://bhuvan-app1.nrsc.gov.in/api/geoportal/capabilities?token={settings.bhuvan_token}"
        resp = await client.get(url)
        resp.raise_for_status()
        return resp.json()

    def validate_and_normalize(self, raw: Any) -> tuple[list[dict[str, Any]], datetime | None, list[str]]:
        if not isinstance(raw, dict):
            return [], None, ["Invalid Bhuvan response"]
        return [raw], datetime.now(timezone.utc), []


class OsmOverpassAdapter(BaseDataAdapter):
    source = DataSourceName.OSM
    source_url = "https://www.openstreetmap.org/"
    license_note = "OpenStreetMap ODbL contributors."
    expected_fields = ["osm_id", "name", "amenity", "lat", "lng"]

    async def fetch_raw(self, client: httpx.AsyncClient, **params: Any) -> Any:
        lat = float(params.get("lat", 17.6868))
        lng = float(params.get("lng", 83.2185))
        radius_m = int(params.get("radius_m", 5000))
        query = (
            f'[out:json][timeout:10];('
            f'node["amenity"="hospital"](around:{radius_m},{lat},{lng});'
            f'node["amenity"="shelter"](around:{radius_m},{lat},{lng});'
            f');out body;'
        )
        resp = await client.post("https://overpass-api.de/api/interpreter", data={"data": query})
        resp.raise_for_status()
        return resp.json()

    def validate_and_normalize(self, raw: Any) -> tuple[list[dict[str, Any]], datetime | None, list[str]]:
        if not isinstance(raw, dict) or not isinstance(raw.get("elements"), list):
            return [], None, ["Invalid Overpass response: missing 'elements'"]
        records = []
        for el in raw["elements"]:
            tags = el.get("tags") or {}
            if "lat" in el and "lon" in el:
                records.append({
                    "osm_id": el.get("id"),
                    "name": tags.get("name", "Unnamed Facility"),
                    "amenity": tags.get("amenity", "facility"),
                    "lat": el["lat"],
                    "lng": el["lon"],
                })
        return records, datetime.now(timezone.utc), []


ADAPTER_REGISTRY: dict[DataSourceName, BaseDataAdapter] = {
    DataSourceName.OPEN_METEO: OpenMeteoAdapter(),
    DataSourceName.USGS: UsgsEarthquakeAdapter(),
    DataSourceName.NASA_FIRMS: NasaFirmsAdapter(),
    DataSourceName.IMD: ImdAdapter(),
    DataSourceName.CWC: CwcAdapter(),
    DataSourceName.INCOIS: IncoisAdapter(),
    DataSourceName.ISRO_BHUVAN: IsroBhuvanAdapter(),
    DataSourceName.OSM: OsmOverpassAdapter(),
}

