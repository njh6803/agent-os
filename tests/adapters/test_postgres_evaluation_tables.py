"""평가의 표 다섯 정의가 마이그레이션 `0004`가 만든 실제 표와 맞는지 본다(answer-eval 01).

평가와 시도는 어댑터(`adapters/postgres/evaluations.py`)가 읽고 쓰고, 사람의 판정을 읽고 쓰는
길은 뒤 티켓이 짓는다. 표는 처음부터 칸을 모두 갖추므로(명세 "저장") 정의를 SQLAlchemy `Table`로
어댑터 곁에 두고, 정의의 칸 이름·타입·비어도 됨을 진짜 데이터베이스에 올라간 표와 견준다. 선례는
`test_postgres_backup_schedule_tables.py`다. 어느 칸에도 기본값이 없다. 시각은 부르는 쪽이 시계에서
읽어 넘긴다.
"""

from __future__ import annotations

from datetime import UTC, datetime
from uuid import uuid4

import pytest
from sqlalchemy import Table, text
from sqlalchemy.dialects import postgresql
from sqlalchemy.exc import IntegrityError
from tests.postgres_support import plain, revisions
from tools.database_for_tests import ScopedDatabase

from agent_os.adapters.postgres.evaluation_tables import (
    EVALUATION_ATTEMPTS,
    EVALUATION_SET_VERSIONS,
    EVALUATION_SETS,
    EVALUATION_VERDICTS,
    EVALUATIONS,
)

NOW = datetime(2026, 12, 24, 9, 0, tzinfo=UTC)
TABLES = (
    EVALUATION_SETS,
    EVALUATION_SET_VERSIONS,
    EVALUATIONS,
    EVALUATION_ATTEMPTS,
    EVALUATION_VERDICTS,
)
# 뒤 티켓이 채우는 칸은 비울 수 있다. 여기 적는 것은 줄을 만드는 때에 늘 있는 칸이다
REQUIRED = {
    "evaluation_sets": ["id", "name", "latest_version", "created_at", "created_by"],
    "evaluation_set_versions": [
        "set_id",
        "version",
        "saved_at",
        "saved_by",
        "settings",
        "items",
        "item_count",
        "criterion_count",
    ],
    "evaluations": [
        "id",
        "set_id",
        "set_version",
        "agent",
        "model",
        "state",
        "queued_at",
        "started_at",
        "started_by",
    ],
    "evaluation_attempts": ["evaluation_id", "item_id", "round", "attempt", "started_at"],
    "evaluation_verdicts": ["run_id", "correct", "account", "decided_at"],
}


async def _columns(database: ScopedDatabase, table: str) -> dict[str, tuple[str, bool, str | None]]:
    async with plain(database) as connection:
        result = await connection.execute(
            text(
                "SELECT column_name, data_type, is_nullable, column_default "
                "FROM information_schema.columns "
                "WHERE table_schema = 'public' AND table_name = :table"
            ),
            {"table": table},
        )
        return {row[0]: (row[1], row[2] == "YES", row[3]) for row in result.all()}


@pytest.mark.parametrize("table", TABLES, ids=lambda table: str(table.name))
async def test_표_정의의_칸이_실제_표의_칸과_이름과_타입과_비어도_됨까지_같다(
    database: ScopedDatabase, table: Table
) -> None:
    actual = await _columns(database, table.name)
    declared = {
        column.name: (
            column.type.compile(dialect=postgresql.dialect()).lower(),
            bool(column.nullable),
            None,
        )
        for column in table.columns
    }
    assert declared == actual


@pytest.mark.parametrize("table", TABLES, ids=lambda table: str(table.name))
async def test_줄을_만들_때_늘_있는_칸만_비울_수_없다(
    database: ScopedDatabase, table: Table
) -> None:
    columns = await _columns(database, table.name)
    required = [name for name, (_, nullable, _) in columns.items() if not nullable]
    assert sorted(required) == sorted(REQUIRED[table.name])


async def test_마이그레이션_0004까지_올라간다(database: ScopedDatabase) -> None:
    assert (await revisions(database))[-1] >= "0004"


async def _insert_set(database: ScopedDatabase, name: str) -> None:
    async with plain(database, autocommit=True) as connection:
        await connection.execute(
            text(
                "INSERT INTO evaluation_sets (id, name, latest_version, created_at, created_by) "
                "VALUES (:id, :name, 1, :at, 'editor.one')"
            ),
            {"id": uuid4(), "name": name, "at": NOW},
        )


async def test_세트의_이름은_겹치지_않는다(database: ScopedDatabase) -> None:
    await _insert_set(database, "공개 문서")
    with pytest.raises(IntegrityError, match="uq_evaluation_sets_name"):
        await _insert_set(database, "공개 문서")


async def test_상태는_명세의_다섯_가운데_하나다(database: ScopedDatabase) -> None:
    async with plain(database, autocommit=True) as connection:
        set_id = uuid4()
        await connection.execute(
            text(
                "INSERT INTO evaluation_sets (id, name, latest_version, created_at, created_by) "
                "VALUES (:id, 's', 1, :at, 'a')"
            ),
            {"id": set_id, "at": NOW},
        )
        await connection.execute(
            text(
                "INSERT INTO evaluation_set_versions (set_id, version, saved_at, saved_by, "
                "settings, items, item_count, criterion_count) "
                "VALUES (:id, 1, :at, 'a', '{}', '[]', 0, 0)"
            ),
            {"id": set_id, "at": NOW},
        )
        insert = text(
            "INSERT INTO evaluations (id, set_id, set_version, agent, model, state, queued_at, "
            "started_at, started_by) VALUES (:id, :set_id, 1, 'calc', 'm', :state, :at, :at, 'a')"
        )
        await connection.execute(
            insert, {"id": uuid4(), "set_id": set_id, "at": NOW, "state": "interrupted"}
        )
        with pytest.raises(IntegrityError, match="ck_evaluations_state"):
            await connection.execute(
                insert, {"id": uuid4(), "set_id": set_id, "at": NOW, "state": "stopped"}
            )
