
def normalize_weather(raw: dict) -> dict:
    current = raw.get("current", {})
    hourly = raw.get("hourly", {})
    daily = raw.get("daily", {})

    # Current weather snapshot
    current_conditions = {
        "timestamp": current.get("time"),
        "temperature_c": current.get("temperature_2m"),
        "feels_like_c": current.get("apparent_temperature"),
        "humidity_percent": current.get("relative_humidity_2m"),
        "precipitation_mm": current.get("precipitation"),
        "rain_mm": current.get("rain"),
        "snowfall_cm": current.get("snowfall"),
        "weather_code": current.get("weather_code"),
        "cloud_cover_percent": current.get("cloud_cover"),
        "pressure_msl_hpa": current.get("pressure_msl"),
        "surface_pressure_hpa": current.get("surface_pressure"),
        "wind_speed_kmh": current.get("wind_speed_10m"),
        "wind_direction_degrees": current.get("wind_direction_10m"),
        "wind_gusts_kmh": current.get("wind_gusts_10m"),
        "is_day": current.get("is_day"),
    }

    # Hourly records
    hourly_records = []

    hourly_times = hourly.get("time", [])

    for index, timestamp in enumerate(hourly_times):
        record = {"timestamp": timestamp}

        for key, values in hourly.items():
            if key == "time":
                continue

            if index < len(values):
                record[key] = values[index]

        hourly_records.append(record)

    # Daily records
    daily_records = []

    daily_times = daily.get("time", [])

    for index, date in enumerate(daily_times):
        record = {"date": date}

        for key, values in daily.items():
            if key == "time":
                continue

            if index < len(values):
                record[key] = values[index]

        daily_records.append(record)

    return {
        "location": {
            "latitude": raw.get("coordinates", {}).get("latitude"),
            "longitude": raw.get("coordinates", {}).get("longitude"),
            "elevation_m": raw.get("coordinates", {}).get("elevation"),
            "timezone": raw.get("timezone", {}).get("name"),
        },
        "current_conditions": current_conditions,
        "hourly_forecast": hourly_records,
        "daily_forecast": daily_records,
        "metadata": {
            "source": raw.get("source"),
            "hourly_records": len(hourly_records),
            "daily_records": len(daily_records),
            "units": raw.get("units", {}),
        },
    }
