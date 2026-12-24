"""평가의 저장소. `agent_os.evaluation.store`의 `EvaluationStore` 포트를 시그니처로 만족한다
(ADR 0069).

판의 설정과 항목은 JSONB로 통째로 두고, 읽을 때 `evaluation`의 모델로 다시 검사해 돌려준다. 그래서
뒷날 판의 모양을 바꾸는 변경은 저장된 옛 판도 읽혀야 한다. 이름이 겹치면 포트의
`EvaluationSetNameTaken`을 던진다. SAVEPOINT 안에서 넣거나 고쳐 바깥 트랜잭션을 망가뜨리지
않는다. 시각은 부르는 쪽이 `Clock`에서 읽어 넘긴 값이다.
"""

from __future__ import annotations

from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager
from datetime import datetime
from uuid import UUID

from pydantic import TypeAdapter
from sqlalchemy import Executable, Select, delete, func, insert, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncConnection, AsyncEngine

from agent_os.adapters.postgres.errors import sqlstate_of
from agent_os.adapters.postgres.evaluation_tables import (
    EVALUATION_SET_ID,
    EVALUATION_SET_VERSIONS,
    EVALUATION_SETS,
    EVALUATIONS,
    SET_CREATED_AT,
    SET_CREATED_BY,
    SET_ID,
    SET_LATEST_VERSION,
    SET_NAME,
    VERSION_CRITERION_COUNT,
    VERSION_ITEM_COUNT,
    VERSION_ITEMS,
    VERSION_NUMBER,
    VERSION_SAVED_AT,
    VERSION_SAVED_BY,
    VERSION_SET_ID,
    VERSION_SETTINGS,
)
from agent_os.evaluation.content import EvaluationItem, EvaluationSetSettings
from agent_os.evaluation.store import (
    EvaluationSetNameTaken,
    SetSummary,
    StoredSet,
    StoredVersion,
    VersionSummary,
)

_UNIQUE_VIOLATION = "23505"
_ITEMS: TypeAdapter[tuple[EvaluationItem, ...]] = TypeAdapter(tuple[EvaluationItem, ...])


type _SetQuery = Select[UUID, str, int, datetime, str]


def _set_query(set_id: UUID) -> _SetQuery:
    return select(SET_ID, SET_NAME, SET_LATEST_VERSION, SET_CREATED_AT, SET_CREATED_BY).where(
        SET_ID == set_id
    )


class PostgresEvaluationWork:
    """한 트랜잭션. `EvaluationWork` 포트를 시그니처로 만족한다."""

    def __init__(self, connection: AsyncConnection) -> None:
        self._connection = connection

    async def list_sets(self) -> list[SetSummary]:
        evaluations = (
            select(func.count())
            .select_from(EVALUATIONS)
            .where(EVALUATION_SET_ID == SET_ID)
            .scalar_subquery()
        )
        result = await self._connection.execute(
            select(
                SET_ID,
                SET_NAME,
                SET_LATEST_VERSION,
                VERSION_SAVED_AT,
                VERSION_SAVED_BY,
                VERSION_ITEM_COUNT,
                VERSION_CRITERION_COUNT,
                VERSION_SETTINGS,
                evaluations.label("evaluation_count"),
            )
            .join_from(
                EVALUATION_SETS,
                EVALUATION_SET_VERSIONS,
                (VERSION_SET_ID == SET_ID) & (VERSION_NUMBER == SET_LATEST_VERSION),
            )
            .order_by(SET_CREATED_AT.desc(), SET_ID)
        )
        return [
            SetSummary(
                id=row.id,
                name=row.name,
                latest_version=row.latest_version,
                saved_at=row.saved_at,
                saved_by=row.saved_by,
                item_count=row.item_count,
                criterion_count=row.criterion_count,
                settings=EvaluationSetSettings.model_validate(row.settings),
                evaluation_count=row.evaluation_count,
            )
            for row in result.all()
        ]

    async def find_set(self, set_id: UUID) -> StoredSet | None:
        return await self._set_row(_set_query(set_id))

    async def lock_set(self, set_id: UUID) -> StoredSet | None:
        return await self._set_row(_set_query(set_id).with_for_update())

    async def _set_row(self, query: _SetQuery) -> StoredSet | None:
        row = (await self._connection.execute(query)).one_or_none()
        if row is None:
            return None
        return StoredSet(
            id=row.id,
            name=row.name,
            latest_version=row.latest_version,
            created_at=row.created_at,
            created_by=row.created_by,
        )

    async def find_version(self, set_id: UUID, version: int) -> StoredVersion | None:
        result = await self._connection.execute(
            select(
                VERSION_NUMBER,
                VERSION_SAVED_AT,
                VERSION_SAVED_BY,
                VERSION_SETTINGS,
                VERSION_ITEMS,
                VERSION_CRITERION_COUNT,
            ).where((VERSION_SET_ID == set_id) & (VERSION_NUMBER == version))
        )
        row = result.one_or_none()
        if row is None:
            return None
        return StoredVersion(
            version=row.version,
            saved_at=row.saved_at,
            saved_by=row.saved_by,
            settings=EvaluationSetSettings.model_validate(row.settings),
            items=_ITEMS.validate_python(row.items),
            criterion_count=row.criterion_count,
        )

    async def list_versions(self, set_id: UUID) -> list[VersionSummary]:
        result = await self._connection.execute(
            select(
                VERSION_NUMBER,
                VERSION_SAVED_AT,
                VERSION_SAVED_BY,
                VERSION_ITEM_COUNT,
                VERSION_CRITERION_COUNT,
            )
            .where(VERSION_SET_ID == set_id)
            .order_by(VERSION_NUMBER)
        )
        return [
            VersionSummary(
                version=row.version,
                saved_at=row.saved_at,
                saved_by=row.saved_by,
                item_count=row.item_count,
                criterion_count=row.criterion_count,
            )
            for row in result.all()
        ]

    async def evaluation_count(self, set_id: UUID) -> int:
        result = await self._connection.execute(
            select(func.count()).select_from(EVALUATIONS).where(EVALUATION_SET_ID == set_id)
        )
        return result.scalar_one()

    async def add_set(self, set_id: UUID, *, name: str, at: datetime, by: str) -> None:
        await self._write_named(
            insert(EVALUATION_SETS).values(
                id=set_id, name=name, latest_version=1, created_at=at, created_by=by
            )
        )

    async def add_version(self, set_id: UUID, version: StoredVersion) -> None:
        await self._connection.execute(
            insert(EVALUATION_SET_VERSIONS).values(
                set_id=set_id,
                version=version.version,
                saved_at=version.saved_at,
                saved_by=version.saved_by,
                settings=version.settings.model_dump(mode="json"),
                items=[item.model_dump(mode="json") for item in version.items],
                item_count=len(version.items),
                criterion_count=version.criterion_count,
            )
        )

    async def update_set(self, set_id: UUID, *, name: str, latest_version: int) -> None:
        await self._write_named(
            update(EVALUATION_SETS)
            .where(SET_ID == set_id)
            .values(name=name, latest_version=latest_version)
        )

    async def _write_named(self, statement: Executable) -> None:
        """이름이 걸린 쓰기 하나. 겹치면 SAVEPOINT만 되돌린다."""
        try:
            async with self._connection.begin_nested():
                await self._connection.execute(statement)
        except IntegrityError as error:
            if sqlstate_of(error) != _UNIQUE_VIOLATION:
                raise
            raise EvaluationSetNameTaken from None

    async def delete_set(self, set_id: UUID) -> None:
        await self._connection.execute(delete(EVALUATION_SETS).where(SET_ID == set_id))


class PostgresEvaluations:
    """`EvaluationStore` 포트를 시그니처로 만족한다."""

    def __init__(self, engine: AsyncEngine) -> None:
        self._engine = engine

    @asynccontextmanager
    async def transaction(self) -> AsyncGenerator[PostgresEvaluationWork]:
        async with self._engine.connect() as connection, connection.begin():
            yield PostgresEvaluationWork(connection)
