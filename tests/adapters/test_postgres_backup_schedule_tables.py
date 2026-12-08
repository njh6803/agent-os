"""백업 예약의 표(`backup_schedules`) 정의가 마이그레이션 `0003`이 만든 실제 표와 맞는지 본다.

표를 읽고 쓰는 어댑터는 다음 티켓(ops-backup-upgrade 07)이 짓는다. 그 전에 표의 정의를
SQLAlchemy `Table`로 어댑터 곁에 두고, 정의의 칸 이름·타입·비어도 됨을 진짜 데이터베이스에 올라간
표와 견준다(계정 표의 `test_postgres_accounts.py`와 같은 방식이다). 시각 칸에는 기본값이 없어야
한다. 시각은 부르는 쪽이 시계에서 읽어 넘기기 때문이다.
"""

from __future__ import annotations

from datetime import UTC, datetime
from uuid import uuid4

import pytest
from sqlalchemy import text
from sqlalchemy.dialects import postgresql
from sqlalchemy.exc import IntegrityError
from tests.postgres_support import plain, revisions
from tools.database_for_tests import ScopedDatabase

from agent_os.adapters.postgres.backup_schedule_tables import BACKUP_SCHEDULES

NOW = datetime(2026, 12, 8, 9, 0, tzinfo=UTC)


async def _columns(database: ScopedDatabase) -> dict[str, tuple[str, bool, str | None]]:
    async with plain(database) as connection:
        result = await connection.execute(
            text(
                "SELECT column_name, data_type, is_nullable, column_default "
                "FROM information_schema.columns "
                "WHERE table_schema = 'public' AND table_name = 'backup_schedules'"
            )
        )
        return {row[0]: (row[1], row[2] == "YES", row[3]) for row in result.all()}


async def test_표_정의의_칸이_실제_표의_칸과_이름과_타입과_비어도_됨까지_같다(
    database: ScopedDatabase,
) -> None:
    actual = {
        name: (kind, nullable) for name, (kind, nullable, _) in (await _columns(database)).items()
    }
    declared = {
        column.name: (
            column.type.compile(dialect=postgresql.dialect()).lower(),
            bool(column.nullable),
        )
        for column in BACKUP_SCHEDULES.columns
    }
    assert declared == actual


async def test_표의_칸은_명세가_정한_여덟이고_꺼진_예약의_다음_실행만_비어도_된다(
    database: ScopedDatabase,
) -> None:
    columns = await _columns(database)
    assert list(BACKUP_SCHEDULES.columns.keys()) == [
        "id",
        "cron",
        "timezone",
        "keep",
        "enabled",
        "next_run_at",
        "created_at",
        "updated_at",
    ]
    assert sorted(columns) == sorted(BACKUP_SCHEDULES.columns.keys())
    assert [name for name, (_, nullable, _) in columns.items() if nullable] == ["next_run_at"]


async def test_어느_칸에도_기본값이_없다(database: ScopedDatabase) -> None:
    """시각만이 아니라 켜짐과 보관 수도 부르는 쪽이 정해 넘긴다. 데이터베이스가 채우면 시험의
    가짜 시계가 닿지 않는다."""
    defaults = {name: default for name, (_, _, default) in (await _columns(database)).items()}
    assert defaults == dict.fromkeys(BACKUP_SCHEDULES.columns.keys())


async def test_마이그레이션_0003까지_올라간다(database: ScopedDatabase) -> None:
    assert (await revisions(database))[-1] >= "0003"


async def test_보관_수가_1보다_작으면_데이터베이스가_막는다(database: ScopedDatabase) -> None:
    with pytest.raises(IntegrityError):
        async with plain(database) as connection:
            await connection.execute(
                text(
                    "INSERT INTO backup_schedules "
                    "(id, cron, timezone, keep, enabled, next_run_at, created_at, updated_at) "
                    "VALUES (:id, '0 3 * * *', 'UTC', 0, true, :at, :at, :at)"
                ),
                {"id": uuid4(), "at": NOW},
            )
            await connection.commit()


async def test_꺼진_예약은_다음_실행_없이_들어간다(database: ScopedDatabase) -> None:
    async with plain(database) as connection:
        await connection.execute(
            text(
                "INSERT INTO backup_schedules "
                "(id, cron, timezone, keep, enabled, next_run_at, created_at, updated_at) "
                "VALUES (:id, '0 3 * * *', 'Asia/Seoul', 14, false, NULL, :at, :at)"
            ),
            {"id": uuid4(), "at": NOW},
        )
        await connection.commit()
        count = (
            await connection.execute(text("SELECT count(*) FROM backup_schedules"))
        ).scalar_one()
    assert count == 1
