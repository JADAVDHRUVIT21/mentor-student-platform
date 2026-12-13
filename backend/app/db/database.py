import ssl
from collections.abc import AsyncGenerator

from sqlalchemy import text
from sqlalchemy.ext.asyncio import (
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

from app.core.config import settings

connect_args = {
    "timeout": 10,
    "command_timeout": 30,
}

if settings.DATABASE_SSL:
    connect_args["ssl"] = ssl.create_default_context()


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


AsyncSessionLocal = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autoflush=False,
)


async def get_db() -> AsyncGenerator[AsyncSession, None]:

    async with AsyncSessionLocal() as session:
        try:
            yield session

        except Exception:
            await session.rollback()
            raise


async def check_database_connection() -> bool:

    async with engine.connect() as connection:
        result = await connection.execute(text("SELECT 1"))

        return result.scalar_one() == 1


async def close_database_connection() -> None:
    await engine.dispose()
