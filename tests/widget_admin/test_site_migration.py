"""마이그레이션 `0002_site_saves` 가 올리는 표의 규칙과 판 올림(명세 portal-admin "저장 경로"와
"바꾼 기록", ADR 0064).

규칙은 응용 코드가 아니라 표가 든다. 표를 직접 만지는 손(SQL 콘솔, 다른 도구)이 규칙을 어길 수
없다는 것을 진짜 데이터베이스에 SQL 을 넣어 보인다. 판 올림은 0001 판으로 세운 표에 줄을 넣은 뒤
올려서 본다.
"""

from __future__ import annotations

import shutil
from collections.abc import Mapping
from pathlib import Path

import pytest
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from tests.postgres_support import plain, revisions
from tests.widget_admin.agent_os_stub import AgentOsStub
from tests.widget_admin.support import (
    FULL_SETTINGS,
    SITE_SAVE_SETTINGS,
    SITES,
    Notices,
    insert_site,
    operator,
    patient,
    replace,
    site_body,
    table_count,
)
from tools.database_for_tests import ScopedDatabase

from widget_admin.database import PRODUCT_VERSIONS

PORTAL: dict[str, object] = {
    "portal_enabled": True,
    "issuer": "https://issuer.example.test",
    "assurance": "login",
}


async def _rejected_constraint(
    database: ScopedDatabase, name: str, settings: Mapping[str, object]
) -> str:
    """넣기가 거절된 제약의 이름이 든 글. 거절되지 않으면 시험이 실패한다."""
    with pytest.raises(IntegrityError) as raised:
        await insert_site(database, name, settings)
    return str(raised.value.orig)


async def _save_number(database: ScopedDatabase, name: str) -> int:
    async with plain(database) as connection:
        result = await connection.execute(
            text("SELECT save_number FROM sites WHERE name = :name"), {"name": name}
        )
        return int(result.scalar_one())


# --- 판 올림 -----------------------------------------------------------------------------------


async def _build_first_version(database: ScopedDatabase, tmp_path: Path) -> None:
    """표를 이 티켓의 마이그레이션 전 판(`0001`)까지만 올린다."""
    first_only = tmp_path / "first-only"
    first_only.mkdir()
    shutil.copy(Path(PRODUCT_VERSIONS) / "0001_sites.py", first_only / "0001_sites.py")
    old = patient(database.text(), first_only, Notices())
    try:
        assert (await old.migrate()).ok
    finally:
        await old.close()
    assert await revisions(database) == ["0001"]


async def test_0001_판의_줄은_올린_뒤에도_남고_줄마다_저장_번호를_받고_담지_않은_것이_된다(
    empty_database: ScopedDatabase, tmp_path: Path
) -> None:
    await _build_first_version(empty_database, tmp_path)
    await insert_site(empty_database, "acme", FULL_SETTINGS)
    await insert_site(empty_database, "beta", {"agent": "bot"})
    await insert_site(empty_database, "gamma", {})

    new = patient(empty_database.text(), Path(PRODUCT_VERSIONS), Notices())
    try:
        result = await new.migrate()
    finally:
        await new.close()

    assert (result.ok, result.message) == (True, "표를 0001에서 0003으로 올렸습니다.")
    assert await revisions(empty_database) == ["0003"]
    async with plain(empty_database) as connection:
        rows = (
            await connection.execute(
                text(
                    "SELECT name, save_number, heading, portal_enabled, issuer, assurance, "
                    "report_url, example_questions_style, agent FROM sites ORDER BY name"
                )
            )
        ).all()
    assert [row[0] for row in rows] == ["acme", "beta", "gamma"]
    assert len({row[1] for row in rows}) == 3
    assert all(isinstance(row[1], int) and row[1] > 0 for row in rows)
    assert rows[0][2] == "도우미"
    assert all(row[3:8] == (False, None, None, None, None) for row in rows)
    # 올리기 전에 넣은 기존 칸(에이전트)이 올린 뒤에도 그대로다.
    assert [row[8] for row in rows] == ["assistant", "bot", None]


async def test_올린_뒤에_넣는_줄의_저장_번호는_이미_있던_줄의_번호와_겹치지_않는다(
    empty_database: ScopedDatabase, tmp_path: Path
) -> None:
    await _build_first_version(empty_database, tmp_path)
    await insert_site(empty_database, "acme", {})
    await insert_site(empty_database, "beta", {})
    new = patient(empty_database.text(), Path(PRODUCT_VERSIONS), Notices())
    try:
        assert (await new.migrate()).ok
    finally:
        await new.close()

    await insert_site(empty_database, "later", {})

    numbers = [await _save_number(empty_database, name) for name in ("acme", "beta", "later")]
    assert len(set(numbers)) == 3
    assert numbers[2] > max(numbers[:2])


async def test_올린_뒤_비어_있던_고르는_칸은_기본값으로_답하고_한_칸만_고치면_그_칸만_기록된다(
    empty_database: ScopedDatabase, tmp_path: Path, agent_os: AgentOsStub
) -> None:
    await _build_first_version(empty_database, tmp_path)
    await insert_site(empty_database, "legacy", {"agent": "assistant", "heading": "옛 이름"})
    new = patient(empty_database.text(), Path(PRODUCT_VERSIONS), Notices())
    try:
        assert (await new.migrate()).ok
        async with operator(new, agent_os) as client:
            read = (await client.get(f"{SITES}/legacy")).json()
            body = {key: read[key] for key in site_body()}
            body["heading"] = "새 이름"
            saved = await replace(client, "legacy", read["save_number"], body)
    finally:
        await new.close()

    assert (read["theme"], read["logout_method"], read["expiry_notice_style"]) == (
        "nokcheong",
        "background",
        "card",
    )
    assert (read["example_questions_style"], read["portal_enabled"]) == ("list", False)
    assert saved.status_code == 200
    async with plain(empty_database) as connection:
        query = text("SELECT site, action, changes FROM site_changes")
        rows = (await connection.execute(query)).all()
    assert [tuple(row) for row in rows] == [
        ("legacy", "update", {"heading": {"before": "옛 이름", "after": "새 이름"}})
    ]


# --- 저장 번호 ---------------------------------------------------------------------------------


async def test_지우고_같은_이름으로_다시_넣어도_저장_번호는_옛_것으로_돌아가지_않는다(
    database: ScopedDatabase,
) -> None:
    await insert_site(database, "acme", {})
    before = await _save_number(database, "acme")
    async with plain(database) as connection:
        await connection.execute(text("DELETE FROM sites WHERE name = 'acme'"))
        await connection.commit()

    await insert_site(database, "acme", {})

    assert await _save_number(database, "acme") > before


# --- 위젯 테스트 페이지 설정의 칸 --------------------------------------------------------------


async def test_넣지_않은_칸의_기본값은_담지_않음이다(database: ScopedDatabase) -> None:
    await insert_site(database, "acme", {})

    async with plain(database) as connection:
        row = (
            await connection.execute(
                text(
                    "SELECT portal_enabled, issuer, assurance, report_url, "
                    "example_questions_style FROM sites"
                )
            )
        ).one()

    assert tuple(row) == (False, None, None, None, None)


async def test_담은_사이트의_모든_칸이_들어간다(database: ScopedDatabase) -> None:
    await insert_site(database, "acme", {**FULL_SETTINGS, **SITE_SAVE_SETTINGS})

    assert await table_count(database, "sites") == 1


@pytest.mark.parametrize(
    ("settings", "constraint"),
    [
        ({"portal_enabled": True}, "sites_portal_check"),
        ({"portal_enabled": True, "issuer": "https://i.test"}, "sites_portal_check"),
        ({"portal_enabled": True, "assurance": "login"}, "sites_portal_check"),
        ({"issuer": "https://i.test"}, "sites_portal_check"),
        ({"assurance": "login"}, "sites_portal_check"),
        ({"report_url": "https://r.test"}, "sites_portal_check"),
        ({**PORTAL, "assurance": "everyone"}, "sites_assurance_check"),
        ({**PORTAL, "issuer": ""}, "sites_issuer_check"),
        ({**PORTAL, "report_url": ""}, "sites_report_url_check"),
        ({"example_questions_style": "grid"}, "sites_example_questions_style_check"),
    ],
)
async def test_담는_칸의_어긋난_조합과_어휘_밖의_값은_표가_거절한다(
    database: ScopedDatabase, settings: dict[str, object], constraint: str
) -> None:
    message = await _rejected_constraint(database, "acme", settings)

    assert constraint in message


async def test_발급자는_담은_사이트_사이에서만_하나뿐이다(database: ScopedDatabase) -> None:
    await insert_site(database, "first", PORTAL)
    await insert_site(database, "plain-one", {})
    await insert_site(database, "plain-two", {})
    await insert_site(database, "other", {**PORTAL, "issuer": "https://other.example.test"})

    message = await _rejected_constraint(database, "second", PORTAL)

    assert "sites_issuer_key" in message
    assert await table_count(database, "sites") == 4


# --- 바꾼 기록의 표 ----------------------------------------------------------------------------


async def test_바꾼_기록의_줄은_한_일과_바뀐_항목이_있어야_들어간다(
    database: ScopedDatabase,
) -> None:
    async with plain(database) as connection:
        await connection.execute(
            text(
                "INSERT INTO site_changes (account, site, action, changes) "
                "VALUES ('alice', 'acme', 'create', '{}'::jsonb)"
            )
        )
        await connection.commit()
        for sql in (
            "INSERT INTO site_changes (account, site, action, changes)"
            " VALUES ('alice', 'acme', 'rename', '{}'::jsonb)",
            "INSERT INTO site_changes (account, site, action, changes)"
            " VALUES ('alice', 'acme', 'update', NULL)",
            "INSERT INTO site_changes (account, site, action, changes)"
            " VALUES (NULL, 'acme', 'update', '{}'::jsonb)",
        ):
            with pytest.raises(IntegrityError):
                await connection.execute(text(sql))
            await connection.rollback()
        row = (await connection.execute(text("SELECT id, changed_at FROM site_changes"))).one()
    assert row[0] == 1
    assert row[1] is not None


async def test_사이트를_지워도_바꾼_기록은_남는다(database: ScopedDatabase) -> None:
    await insert_site(database, "acme", {})
    async with plain(database) as connection:
        await connection.execute(
            text(
                "INSERT INTO site_changes (account, site, action, changes) "
                "VALUES ('alice', 'acme', 'create', '{}'::jsonb)"
            )
        )
        await connection.execute(text("DELETE FROM sites WHERE name = 'acme'"))
        await connection.commit()

    assert await table_count(database, "site_changes") == 1
