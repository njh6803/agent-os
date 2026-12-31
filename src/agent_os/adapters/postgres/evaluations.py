"""평가의 저장소. `agent_os.evaluation.store`의 `EvaluationStore` 포트를 시그니처로 만족한다
(ADR 0069).

판의 설정과 항목은 JSONB로 통째로 두고, 읽을 때 `evaluation`의 모델로 다시 검사해 돌려준다. 그래서
뒷날 판의 모양을 바꾸는 변경은 저장된 옛 판도 읽혀야 한다. 이름이 겹치면 포트의
`EvaluationSetNameTaken`을 던진다. SAVEPOINT 안에서 넣거나 고쳐 바깥 트랜잭션을 망가뜨리지
않는다. 시각은 부르는 쪽이 `Clock`에서 읽어 넘긴 값이다.
"""

from __future__ import annotations

from collections.abc import AsyncGenerator, Sequence
from contextlib import asynccontextmanager
from datetime import datetime
from uuid import UUID

from pydantic import TypeAdapter
from sqlalchemy import Executable, Select, delete, func, insert, select, update
from sqlalchemy.dialects.postgresql import insert as postgres_insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncConnection, AsyncEngine

from agent_os.adapters.postgres.errors import sqlstate_of
from agent_os.adapters.postgres.evaluation_tables import (
    EVALUATION_ATTEMPTS,
    EVALUATION_SET_ID,
    EVALUATION_SET_VERSIONS,
    EVALUATION_SETS,
    EVALUATION_VERDICTS,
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
    EvaluationState,
    SetSummary,
    StoredAttempt,
    StoredEvaluation,
    StoredSet,
    StoredVerdict,
    StoredVersion,
    VersionSummary,
)

_UNIQUE_VIOLATION = "23505"
_ITEMS: TypeAdapter[tuple[EvaluationItem, ...]] = TypeAdapter(tuple[EvaluationItem, ...])
# 평가와 시도의 줄은 포트의 데이터 클래스와 칸 이름이 같다. 읽을 때 그 타입으로 다시 검사한다
_EVALUATION: TypeAdapter[StoredEvaluation] = TypeAdapter(StoredEvaluation)
_ATTEMPT: TypeAdapter[StoredAttempt] = TypeAdapter(StoredAttempt)
_VERDICT: TypeAdapter[StoredVerdict] = TypeAdapter(StoredVerdict)


type _SetQuery = Select[UUID, str, int, datetime, str]
# 표를 통째로 고르는 질의라 열의 타입을 늘어놓지 않는다. 줄은 `_EVALUATION`이 검증한다.
type _EvaluationQuery = Select[*tuple[object, ...]]


def _evaluation_query(evaluation_id: UUID) -> _EvaluationQuery:
    return select(EVALUATIONS).where(EVALUATIONS.c.id == evaluation_id)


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

    async def add_evaluation(self, evaluation: StoredEvaluation) -> None:
        await self._connection.execute(
            insert(EVALUATIONS).values(_EVALUATION.dump_python(evaluation))
        )

    async def find_evaluation(self, evaluation_id: UUID) -> StoredEvaluation | None:
        return await self._evaluation_row(_evaluation_query(evaluation_id))

    async def lock_evaluation(self, evaluation_id: UUID) -> StoredEvaluation | None:
        return await self._evaluation_row(_evaluation_query(evaluation_id).with_for_update())

    async def _evaluation_row(self, query: Executable) -> StoredEvaluation | None:
        result = await self._connection.execute(query)
        row = result.mappings().one_or_none()
        return None if row is None else _EVALUATION.validate_python(dict(row))

    async def delete_evaluation(self, evaluation_id: UUID) -> None:
        # 시도와 사람의 판정의 줄은 표의 `ON DELETE CASCADE`가 함께 지운다
        await self._connection.execute(delete(EVALUATIONS).where(EVALUATIONS.c.id == evaluation_id))

    async def list_evaluations(self, set_id: UUID | None) -> list[StoredEvaluation]:
        query = select(EVALUATIONS)
        if set_id is not None:
            query = query.where(EVALUATION_SET_ID == set_id)
        result = await self._connection.execute(query)
        return [_EVALUATION.validate_python(dict(row)) for row in result.mappings()]

    async def replace_evaluation(
        self, evaluation: StoredEvaluation, *, expected: EvaluationState
    ) -> bool:
        result = await self._connection.execute(
            update(EVALUATIONS)
            .where((EVALUATIONS.c.id == evaluation.id) & (EVALUATIONS.c.state == expected))
            .values(_EVALUATION.dump_python(evaluation))
            .returning(EVALUATIONS.c.id)
        )
        return result.one_or_none() is not None

    async def add_attempt(self, attempt: StoredAttempt) -> None:
        await self._connection.execute(
            insert(EVALUATION_ATTEMPTS).values(_ATTEMPT.dump_python(attempt))
        )

    async def replace_attempt(self, attempt: StoredAttempt) -> None:
        columns = EVALUATION_ATTEMPTS.c
        await self._connection.execute(
            update(EVALUATION_ATTEMPTS)
            .where(
                (columns.evaluation_id == attempt.evaluation_id)
                & (columns.item_id == attempt.item_id)
                & (columns.round == attempt.round)
                & (columns.attempt == attempt.attempt)
            )
            .values(_ATTEMPT.dump_python(attempt))
        )

    async def list_attempts(self, evaluation_ids: Sequence[UUID]) -> list[StoredAttempt]:
        columns = EVALUATION_ATTEMPTS.c
        result = await self._connection.execute(
            select(EVALUATION_ATTEMPTS)
            .where(columns.evaluation_id.in_(evaluation_ids))
            .order_by(columns.evaluation_id, columns.item_id, columns.round, columns.attempt)
        )
        return [_ATTEMPT.validate_python(dict(row)) for row in result.mappings()]

    async def list_verdicts(self, evaluation_ids: Sequence[UUID]) -> list[StoredVerdict]:
        attempts = EVALUATION_ATTEMPTS.c
        result = await self._connection.execute(
            select(EVALUATION_VERDICTS)
            .join_from(
                EVALUATION_VERDICTS,
                EVALUATION_ATTEMPTS,
                EVALUATION_VERDICTS.c.run_id == attempts.run_id,
            )
            .where(attempts.evaluation_id.in_(evaluation_ids))
        )
        return [_VERDICT.validate_python(dict(row)) for row in result.mappings()]

    async def save_verdict(self, verdict: StoredVerdict) -> None:
        values = _VERDICT.dump_python(verdict)
        await self._connection.execute(
            postgres_insert(EVALUATION_VERDICTS)
            .values(values)
            .on_conflict_do_update(index_elements=[EVALUATION_VERDICTS.c.run_id], set_=values)
        )

    async def delete_verdict(self, run_id: str) -> None:
        await self._connection.execute(
            delete(EVALUATION_VERDICTS).where(EVALUATION_VERDICTS.c.run_id == run_id)
        )


class PostgresEvaluations:
    """`EvaluationStore` 포트를 시그니처로 만족한다."""

    def __init__(self, engine: AsyncEngine) -> None:
        self._engine = engine

    @asynccontextmanager
    async def transaction(self) -> AsyncGenerator[PostgresEvaluationWork]:
        async with self._engine.connect() as connection, connection.begin():
            yield PostgresEvaluationWork(connection)

    @asynccontextmanager
    async def snapshot(self) -> AsyncGenerator[PostgresEvaluationWork]:
        async with self._engine.connect() as connection:
            await connection.execution_options(isolation_level="REPEATABLE READ")
            async with connection.begin():
                yield PostgresEvaluationWork(connection)
