
import asyncio
import ssl
from logging.config import fileConfig

from alembic import context
from sqlalchemy import pool
from sqlalchemy.engine import Connection
from sqlalchemy.ext.asyncio import create_async_engine

# Import models to register their metadata.
import app.models  # noqa: F401
from app.core.config import settings
from app.db.base import Base


# Alembic configuration
config = context.config


# Configure logging
if config.config_file_name is not None:
    fileConfig(config.config_file_name)


# SQLAlchemy model metadata
target_metadata = Base.metadata


# Ignore tables not managed by our application
def include_object(
    object_,
    name,
    type_,
    reflected,
    compare_to,
):

    # Protect existing database tables that are not
    # managed by our SQLAlchemy models.
    if type_ == "table" and reflected and compare_to is None:
        return False

    return True


# Run offline migrations
def run_migrations_offline() -> None:

    context.configure(
        url=settings.DATABASE_URL,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        compare_type=True,
        include_object=include_object,
    )

    with context.begin_transaction():
        context.run_migrations()


# Execute database migrations
def do_run_migrations(
    connection: Connection,
) -> None:

    context.configure(
        connection=connection,
        target_metadata=target_metadata,
        compare_type=True,
        include_object=include_object,
    )

    with context.begin_transaction():
        context.run_migrations()


# Run asynchronous migrations
async def run_async_migrations() -> None:

    connect_args = {
        "timeout": 10,
    }

    # Secure SSL configuration for Supabase
    if settings.DATABASE_SSL:

        ssl_context = ssl.create_default_context()

        certificate_path = settings.database_ssl_ca_path

        if certificate_path is not None:
            ssl_context.load_verify_locations(
                cafile=str(certificate_path)
            )

        ssl_context.check_hostname = True
        ssl_context.verify_mode = ssl.CERT_REQUIRED

        connect_args["ssl"] = ssl_context

    # Create asynchronous migration engine
    connectable = create_async_engine(
        settings.DATABASE_URL,
        poolclass=pool.NullPool,
        connect_args=connect_args,
        hide_parameters=True,
    )

    try:
        async with connectable.connect() as connection:
            await connection.run_sync(do_run_migrations)

    finally:
        await connectable.dispose()


# Run online migrations
def run_migrations_online() -> None:

    asyncio.run(run_async_migrations())


# Select migration mode
if context.is_offline_mode():
    run_migrations_offline()

else:
    run_migrations_online()