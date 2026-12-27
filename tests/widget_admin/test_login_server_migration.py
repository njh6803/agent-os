"""마이그레이션 `0003_login_servers` 가 올리는 표의 규칙과 판 올림(명세 portal-login-admin
"데이터베이스", "바꾼 기록").

규칙은 응용 코드가 아니라 표가 든다. 표를 직접 만지는 손(SQL 콘솔, 다른 도구)이 규칙을 어길 수
없다는 것을 진짜 데이터베이스에 SQL 을 넣어 보인다. 판 올림은 0002 판으로 세운 표에 사이트 줄을 넣은
뒤 올려서 본다.
"""

from __future__ import annotations

import shutil
from collections.abc import Mapping
from pathlib import Path

import pytest
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from tests.postgres_support import plain, revisions
from tests.widget_admin.support import (
    FULL_SETTINGS,
    SITE_SAVE_SETTINGS,
    Notices,
    insert_login_server,
    insert_site,
    patient,
    table_count,
)
from tools.database_for_tests import ScopedDatabase

from widget_admin.database import PRODUCT_VERSIONS

LOGIN_SITE: Mapping[str, object] = {
    "portal_enabled": True,
    "issuer": "https://issuer.example.test",
    "assurance": "login",
}


async def _execute(database: ScopedDatabase, sql: str) -> None:
    async with plain(database) as connection:
        await connection.execute(text(sql))
        await connection.commit()


async def _scalar(database: ScopedDatabase, sql: str) -> object:
    async with plain(database) as connection:
        return (await connection.execute(text(sql))).scalar_one()


# --- 판 올림 -----------------------------------------------------------------------------------


async def test_0002_판의_사이트_줄은_올린_뒤에도_그대로이고_로그인_서버_칸은_빈다(
    empty_database: ScopedDatabase, tmp_path: Path
) -> None:
    old_versions = tmp_path / "before-login-servers"
    old_versions.mkdir()
    for name in ("0001_sites.py", "0002_site_saves.py"):
        shutil.copy(Path(PRODUCT_VERSIONS) / name, old_versions / name)
    old = patient(empty_database.text(), old_versions, Notices())
    try:
        assert (await old.migrate()).ok
    finally:
        await old.close()
    assert await revisions(empty_database) == ["0002"]
    await insert_site(empty_database, "acme", {**FULL_SETTINGS, **SITE_SAVE_SETTINGS})
    await insert_site(empty_database, "beta", {"agent": "bot"})
    before = await _scalar(
        empty_database, "SELECT json_agg(to_jsonb(s) ORDER BY s.name)::text FROM sites s"
    )

    new = patient(empty_database.text(), Path(PRODUCT_VERSIONS), Notices())
    try:
        result = await new.migrate()
    finally:
        await new.close()

    assert (result.ok, result.message) == (True, "표를 0002에서 0003으로 올렸습니다.")
    assert await revisions(empty_database) == ["0003"]
    after = await _scalar(
        empty_database,
        "SELECT json_agg(to_jsonb(s) - 'login_server' ORDER BY s.name)::text FROM sites s",
    )
    assert after == before
    nulls = "SELECT count(*) FROM sites WHERE login_server IS NULL"
    assert await _scalar(empty_database, nulls) == 2
    assert await table_count(empty_database, "login_servers") == 0
    assert await table_count(empty_database, "login_server_changes") == 0


# --- 로그인 서버 표의 규칙 ---------------------------------------------------------------------


@pytest.mark.parametrize(
    ("name", "settings", "constraint"),
    [
        ("Corp", {}, "login_servers_name_check"),
        ("a", {}, "login_servers_name_check"),
        ("a" * 64, {}, "login_servers_name_check"),
        ("corp", {"method": "ldap"}, "login_servers_method_check"),
        ("corp", {"issuer": ""}, "login_servers_issuer_check"),
        ("corp", {"client_id": ""}, "login_servers_client_id_check"),
        ("corp", {"client_secret_sealed": ""}, "login_servers_client_secret_sealed_check"),
        ("corp", {"client_secret_sealed": None}, "client_secret_sealed"),
        ("corp", {"client_auth": "none"}, "login_servers_client_auth_check"),
        ("corp", {"subject_claim": ""}, "login_servers_subject_claim_check"),
        ("corp", {"scopes": []}, "login_servers_scopes_check"),
        ("corp", {"scopes": ["openid", None]}, "login_servers_scopes_check"),
        ("corp", {"scopes": ["openid", ""]}, "login_servers_scopes_check"),
        ("corp", {"session": "forever"}, "login_servers_session_check"),
        ("corp", {"session_minutes": 0}, "login_servers_session_minutes_check"),
        ("corp", {"session_minutes": 43201}, "login_servers_session_minutes_check"),
        ("corp", {"session_minutes": None}, "login_servers_session_pair_check"),
        ("corp", {"session": "id_token"}, "login_servers_session_pair_check"),
        ("corp", {"logout": "everywhere"}, "login_servers_logout_check"),
    ],
)
async def test_어휘_밖의_값과_어긋난_짝은_표가_거절한다(
    database: ScopedDatabase, name: str, settings: dict[str, object], constraint: str
) -> None:
    with pytest.raises(IntegrityError) as raised:
        await insert_login_server(database, name, settings)

    assert constraint in str(raised.value.orig)
    assert await table_count(database, "login_servers") == 0


@pytest.mark.parametrize(
    "settings",
    [
        {"session_minutes": 1},
        {"session_minutes": 43200},
        {"session": "id_token", "session_minutes": None},
    ],
)
async def test_짝이_맞는_줄은_들어간다(
    database: ScopedDatabase, settings: dict[str, object]
) -> None:
    await insert_login_server(database, "corp", settings)

    assert await table_count(database, "login_servers") == 1


async def test_이름은_하나뿐이고_저장_번호는_줄마다_다르다(database: ScopedDatabase) -> None:
    await insert_login_server(database, "corp")
    await insert_login_server(database, "other")
    with pytest.raises(IntegrityError) as raised:
        await insert_login_server(database, "corp")

    assert "login_servers_pkey" in str(raised.value.orig)
    distinct = "SELECT count(DISTINCT save_number) FROM login_servers"
    assert await _scalar(database, distinct) == 2


# --- 사이트의 칸 -------------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("settings", "constraint"),
    [
        ({"login_server": "corp"}, "sites_login_server_check"),
        (
            {**LOGIN_SITE, "assurance": "anonymous", "login_server": "corp"},
            "sites_login_server_check",
        ),
        ({**LOGIN_SITE, "login_server": "nobody"}, "sites_login_server_fkey"),
    ],
    ids=["담지 않은 사이트", "익명 사이트", "없는 항목"],
)
async def test_사이트의_로그인_서버_칸이_어긋나면_표가_거절한다(
    database: ScopedDatabase, settings: dict[str, object], constraint: str
) -> None:
    await insert_login_server(database, "corp")

    with pytest.raises(IntegrityError) as raised:
        await insert_site(database, "acme", settings)

    assert constraint in str(raised.value.orig)


@pytest.mark.parametrize("assurance", ["login", "both"])
async def test_로그인을_받는_사이트는_항목을_가리킬_수_있다(
    database: ScopedDatabase, assurance: str
) -> None:
    await insert_login_server(database, "corp")

    await insert_site(
        database, "acme", {**LOGIN_SITE, "assurance": assurance, "login_server": "corp"}
    )

    assert await table_count(database, "sites") == 1


async def test_가리키는_사이트가_있는_항목은_지울_수_없고_이름을_바꾸면_사이트가_따라온다(
    database: ScopedDatabase,
) -> None:
    await insert_login_server(database, "corp")
    await insert_site(database, "acme", {**LOGIN_SITE, "login_server": "corp"})

    with pytest.raises(IntegrityError) as raised:
        await _execute(database, "DELETE FROM login_servers WHERE name = 'corp'")
    await _execute(database, "UPDATE login_servers SET name = 'renamed' WHERE name = 'corp'")

    assert "sites_login_server_fkey" in str(raised.value.orig)
    assert await _scalar(database, "SELECT login_server FROM sites") == "renamed"


# --- 바꾼 기록의 표 ----------------------------------------------------------------------------


async def test_바꾼_기록의_줄은_한_일이_어휘_안이어야_하고_항목을_지워도_남는다(
    database: ScopedDatabase,
) -> None:
    await insert_login_server(database, "corp")
    await _execute(
        database,
        "INSERT INTO login_server_changes (account, login_server, action, changes) "
        "VALUES ('alice', 'corp', 'create', '{}'::jsonb)",
    )
    with pytest.raises(IntegrityError) as raised:
        await _execute(
            database,
            "INSERT INTO login_server_changes (account, login_server, action, changes) "
            "VALUES ('alice', 'corp', 'rename', '{}'::jsonb)",
        )

    await _execute(database, "DELETE FROM login_servers WHERE name = 'corp'")

    assert "login_server_changes_action_check" in str(raised.value.orig)
    assert await table_count(database, "login_server_changes") == 1
