
import math

EARTH_RADIUS_KM = 6371.0088


def calculate_distance(
    latitude_1: float,
    longitude_1: float,
    latitude_2: float,
    longitude_2: float,
) -> dict:
    """Calculate great-circle distance and initial bearing."""

    lat1 = math.radians(latitude_1)
    lat2 = math.radians(latitude_2)

    delta_lat = math.radians(latitude_2 - latitude_1)
    delta_lon = math.radians(longitude_2 - longitude_1)

    a = (
        math.sin(delta_lat / 2) ** 2
        + math.cos(lat1)
        * math.cos(lat2)
        * math.sin(delta_lon / 2) ** 2
    )

    a = min(1.0, max(0.0, a))

    central_angle = 2 * math.atan2(
        math.sqrt(a),
        math.sqrt(1 - a),
    )

    distance_km = EARTH_RADIUS_KM * central_angle

    y = math.sin(delta_lon) * math.cos(lat2)

    x = (
        math.cos(lat1) * math.sin(lat2)
        - math.sin(lat1) * math.cos(lat2) * math.cos(delta_lon)
    )

    bearing = (math.degrees(math.atan2(y, x)) + 360) % 360

    return {
        "distance_km": round(distance_km, 3),
        "distance_m": round(distance_km * 1000, 2),
        "initial_bearing_degrees": round(bearing, 2),
    }


def calculate_bounding_box(
    latitude: float,
    longitude: float,
    radius_km: float,
) -> dict:
    """Calculate a geographic bounding box around a center point."""

    angular_distance = radius_km / EARTH_RADIUS_KM
    latitude_rad = math.radians(latitude)

    latitude_delta = math.degrees(angular_distance)

    min_latitude = max(-90, latitude - latitude_delta)
    max_latitude = min(90, latitude + latitude_delta)

    # A circle reaching either pole requires all longitudes.
    if min_latitude <= -90 or max_latitude >= 90:
        longitude_delta = 180
    else:
        ratio = (
            math.sin(angular_distance)
            / math.cos(latitude_rad)
        )

        ratio = min(1.0, max(-1.0, ratio))
        longitude_delta = math.degrees(math.asin(ratio))

    min_longitude = ((longitude - longitude_delta + 180) % 360) - 180
    max_longitude = ((longitude + longitude_delta + 180) % 360) - 180

    crosses_antimeridian = min_longitude > max_longitude

    return {
        "min_latitude": round(min_latitude, 6),
        "max_latitude": round(max_latitude, 6),
        "min_longitude": round(min_longitude, 6),
        "max_longitude": round(max_longitude, 6),
        "crosses_antimeridian": crosses_antimeridian,
        "radius_km": radius_km,
    }
