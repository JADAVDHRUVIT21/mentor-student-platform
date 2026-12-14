
import ssl
from collections.abc import AsyncGenerator

from sqlalchemy import text
from sqlalchemy.ext.asyncio import (
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

from app.core.config import settings


# Database connection arguments
connect_args = {
    "timeout": 10,
    "command_timeout": 30,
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


# Create asynchronous SQLAlchemy engine
engine = create_async_engine(
    settings.DATABASE_URL,
    echo=False,
    pool_pre_ping=True,
    pool_size=settings.DATABASE_POOL_SIZE,
    max_overflow=settings.DATABASE_MAX_OVERFLOW,
    pool_recycle=1800,
    pool_timeout=10,
    connect_args=connect_args,
    hide_parameters=True,
)


# Asynchronous database session factory
AsyncSessionLocal = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autoflush=False,
)


# Database session dependency
async def get_db() -> AsyncGenerator[AsyncSession, None]:

    async with AsyncSessionLocal() as session:
        try:
            yield session

        except Exception:
            await session.rollback()
            raise


# Database health check
async def check_database_connection() -> bool:

    async with engine.connect() as connection:
        result = await connection.execute(
            text("SELECT 1")
        )

        return result.scalar_one() == 1


# Close database connections
async def close_database_connection() -> None:
    await engine.dispose()