"""Initial STORMX PostGIS schema (locations, weather_observations, weather_forecasts)

Revision ID: 0001_initial_schema
Revises:
Create Date: 2026-12-25
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from geoalchemy2 import Geography
from sqlalchemy.dialects import postgresql

revision: str = "0001_initial_schema"
down_revision: Union[str, Sequence[str], None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Ensure PostGIS is enabled for Geography(POINT, 4326) columns.
    op.execute("CREATE EXTENSION IF NOT EXISTS postgis")

    if op.get_context().as_sql:
        existing_tables: set[str] = set()
    else:
        bind = op.get_bind()
        existing_tables = set(sa.inspect(bind).get_table_names())

    if "locations" not in existing_tables:
        op.create_table(
            "locations",
            sa.Column("id", sa.BigInteger(), primary_key=True, nullable=False),
            sa.Column("name", sa.String(length=150), nullable=False),
            sa.Column("country", sa.String(length=100), nullable=True),
            sa.Column("timezone", sa.String(length=100), nullable=True),
            sa.Column(
                "coordinates",
                Geography(geometry_type="POINT", srid=4326, spatial_index=False),
                nullable=False,
            ),
            sa.Column(
                "created_at",
                sa.DateTime(timezone=True),
                server_default=sa.text("now()"),
                nullable=True,
            ),
        )

    if "weather_observations" not in existing_tables:
        op.create_table(
            "weather_observations",
            sa.Column("id", sa.BigInteger(), primary_key=True, nullable=False),
            sa.Column(
                "location_id",
                sa.BigInteger(),
                sa.ForeignKey("locations.id", ondelete="CASCADE"),
                nullable=False,
            ),
            sa.Column("observed_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("temperature_c", sa.Float(), nullable=True),
            sa.Column("feels_like_c", sa.Float(), nullable=True),
            sa.Column("humidity_percent", sa.Float(), nullable=True),
            sa.Column("pressure_hpa", sa.Float(), nullable=True),
            sa.Column("wind_speed_kmh", sa.Float(), nullable=True),
            sa.Column("wind_direction_degrees", sa.Float(), nullable=True),
            sa.Column("precipitation_mm", sa.Float(), nullable=True),
            sa.Column("weather_code", sa.Integer(), nullable=True),
            sa.Column("provider", sa.String(length=100), nullable=True),
            sa.Column(
                "raw_data",
                postgresql.JSONB(astext_type=sa.Text()),
                server_default=sa.text("'{}'::jsonb"),
                nullable=False,
            ),
            sa.Column(
                "created_at",
                sa.DateTime(timezone=True),
                server_default=sa.text("now()"),
                nullable=True,
            ),
        )
        op.create_index(
            "ix_weather_observations_location_observed_at",
            "weather_observations",
            ["location_id", "observed_at"],
        )

    if "weather_forecasts" not in existing_tables:
        op.create_table(
            "weather_forecasts",
            sa.Column("id", sa.BigInteger(), primary_key=True, nullable=False),
            sa.Column(
                "location_id",
                sa.BigInteger(),
                sa.ForeignKey("locations.id", ondelete="CASCADE"),
                nullable=False,
            ),
            sa.Column("forecast_for", sa.DateTime(timezone=True), nullable=False),
            sa.Column(
                "fetched_at",
                sa.DateTime(timezone=True),
                server_default=sa.text("now()"),
                nullable=True,
            ),
            sa.Column("temperature_c", sa.Float(), nullable=True),
            sa.Column("humidity_percent", sa.Float(), nullable=True),
            sa.Column("precipitation_probability", sa.Float(), nullable=True),
            sa.Column("wind_speed_kmh", sa.Float(), nullable=True),
            sa.Column("weather_code", sa.Integer(), nullable=True),
            sa.Column("provider", sa.String(length=100), nullable=True),
            sa.Column("raw_data", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        )
        op.create_index(
            "ix_weather_forecasts_location_forecast_for",
            "weather_forecasts",
            ["location_id", "forecast_for"],
        )


def downgrade() -> None:
    op.drop_index("ix_weather_forecasts_location_forecast_for", table_name="weather_forecasts")
    op.drop_table("weather_forecasts")
    op.drop_index("ix_weather_observations_location_observed_at", table_name="weather_observations")
    op.drop_table("weather_observations")
    op.drop_table("locations")
