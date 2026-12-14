
import asyncio
import logging

from sqlalchemy.exc import SQLAlchemyError
from fastapi import HTTPException

from app.db.database import AsyncSessionLocal

from app.services.session_lifecycle_service import (
    session_lifecycle_service,
)


logger = logging.getLogger(__name__)


# ==========================================
# Worker Configuration
# ==========================================

SESSION_WORKER_INTERVAL_SECONDS = 30

SESSION_WORKER_RETRY_SECONDS = 10

SESSION_WORKER_BATCH_SIZE = 100

SESSION_WORKER_MAX_BATCHES = 10


# ==========================================
# Session Reconciliation Worker
# ==========================================

class SessionReconciliationWorker:

    def __init__(self) -> None:

        self._task: asyncio.Task | None = None

        self._stop_event: asyncio.Event | None = None

    # ======================================
    # Worker Running Status
    # ======================================

    @property
    def is_running(self) -> bool:

        return (
            self._task is not None
            and not self._task.done()
        )

    # ======================================
    # Reconcile Due Sessions
    # ======================================

    async def reconcile_sessions(self) -> int:

        total_updated = 0

        for _ in range(SESSION_WORKER_MAX_BATCHES):

            if (
                self._stop_event is not None
                and self._stop_event.is_set()
            ):

                break

            async with AsyncSessionLocal() as db:

                updated_count = (
                    await session_lifecycle_service
                    .reconcile_due_sessions(
                        db=db,
                        batch_size=SESSION_WORKER_BATCH_SIZE,
                    )
                )

            total_updated += updated_count

            if updated_count < SESSION_WORKER_BATCH_SIZE:

                break

        return total_updated

    # ======================================
    # Interruptible Waiting
    # ======================================

    async def wait(self, seconds: int) -> None:

        if self._stop_event is None:

            return

        try:

            await asyncio.wait_for(
                self._stop_event.wait(),
                timeout=seconds,
            )

        except asyncio.TimeoutError:

            pass

    # ======================================
    # Background Worker Loop
    # ======================================

    async def run(self) -> None:

        logger.info(
            "Session reconciliation worker started."
        )

        try:

            while (
                self._stop_event is not None
                and not self._stop_event.is_set()
            ):

                delay = SESSION_WORKER_INTERVAL_SECONDS

                try:

                    updated_count = (
                        await self.reconcile_sessions()
                    )

                    if updated_count > 0:

                        logger.info(
                            "Session worker reconciled %s sessions.",
                            updated_count,
                        )

                except asyncio.CancelledError:

                    raise

                except (SQLAlchemyError, HTTPException):

                    logger.warning(
                        "Session reconciliation failed. "
                        "The worker will retry."
                    )

                    delay = SESSION_WORKER_RETRY_SECONDS

                except Exception as exc:

                    logger.error(
                        "Unexpected session worker error: %s",
                        type(exc).__name__,
                    )

                    delay = SESSION_WORKER_RETRY_SECONDS

                await self.wait(delay)

        except asyncio.CancelledError:

            logger.info(
                "Session reconciliation worker cancelled."
            )

            raise

        finally:

            logger.info(
                "Session reconciliation worker stopped."
            )

    # ======================================
    # Start Background Worker
    # ======================================

    async def start(self) -> None:

        if self.is_running:

            logger.warning(
                "Session reconciliation worker "
                "is already running."
            )

            return

        self._stop_event = asyncio.Event()

        self._task = asyncio.create_task(
            self.run(),
            name="session-reconciliation-worker",
        )

    # ======================================
    # Stop Background Worker
    # ======================================

    async def stop(self) -> None:

        task = self._task

        if task is None:

            return

        if self._stop_event is not None:

            self._stop_event.set()

        try:

            await asyncio.wait_for(
                asyncio.shield(task),
                timeout=10,
            )

        except asyncio.TimeoutError:

            logger.warning(
                "Session worker shutdown timed out. "
                "Cancelling background task."
            )

            task.cancel()

            await asyncio.gather(
                task,
                return_exceptions=True,
            )

        finally:

            self._task = None

            self._stop_event = None


# ==========================================
# Global Session Worker
# ==========================================

session_worker = SessionReconciliationWorker()