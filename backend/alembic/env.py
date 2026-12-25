
from logging.config import fileConfig

from alembic import context
from sqlalchemy import pool

from app.core.database import engine
from app.models import Base

config = context.config

if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = Base.metadata


def include_object(object, name, type_, reflected, compare_to):
    # Never propose dropping existing database tables
    # that do not yet have corresponding ORM models.
    if type_ == "table" and reflected and compare_to is None:
        return False

    return True


def get_database_url():
    if engine is None:
        raise RuntimeError(
            "Database is not configured. Set DATABASE_URL or DB_PASSWORD in backend/.env."
        )
    return engine.url


def run_migrations_offline() -> None:
    context.configure(
        url=get_database_url(),
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        include_object=include_object,
        compare_type=True,
    )

    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    if engine is None:
        raise RuntimeError(
            "Database is not configured. Set DATABASE_URL or DB_PASSWORD in backend/.env."
        )

    with engine.connect() as connection:
        context.configure(
            connection=connection,
            target_metadata=target_metadata,
            include_object=include_object,
            compare_type=True,
        )

        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
