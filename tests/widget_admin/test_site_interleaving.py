"""같은 때에 들어온 저장 둘이 서로를 덮지 않는지 본다(명세 portal-admin "저장 경로", Testing
Decisions 의 맞물린 저장 사례).

두 요청이 정말 겹치게 하려고 다른 연결로 그 저장이 쓰는 표에 `SHARE` 잠금을 쥔다(교착 시험은 사이트
줄 하나를 `FOR UPDATE` 로, 사이트를 받아 오는 읽기 시험은 읽기까지 세우려고 표 하나를
`ACCESS EXCLUSIVE` 로 쥔다). `SHARE`
잠금은 읽기와 줄 잠금(`SELECT … FOR UPDATE`)은 지나보내고 쓰기(`INSERT`·`UPDATE`·`DELETE`)만 세운다.
요청 둘이 모두 `pg_stat_activity` 에서 잠금을 기다리는 것으로 보일 때까지 기다린 뒤에 잠금을 놓는다.
시간 맞추기에 기대는 시험이 아니다.

저장 번호를 견주는 일과 쓰는 일이 한 트랜잭션이 아니면(읽어 보고 따로 쓰면) 둘 다 견주기를 지나 둘
다 쓰므로 늦은 쪽이 앞선 쪽을 덮는다. 그때 이 시험이 빨개지는 것을 일지에 적었다.
"""

from __future__ import annotations

import asyncio
from collections.abc import Callable, Coroutine, Mapping

import pytest
from httpx import AsyncClient, Response
from sqlalchemy import text
from tests.postgres_support import plain
from tests.widget_admin.agent_os_stub import AgentOsStub
from tests.widget_admin.portal_stub import PortalStub, address_templates
from tests.widget_admin.support import (
    GENEROUS,
    LOGIN_SERVERS,
    SITES,
    operator,
    portal_body,
    register,
    register_login_server,
    registered_login_server,
    remove_login_server,
    replace,
    site_body,
    table_count,
    update_login_server,
    violation_pairs,
)
from tools.database_for_tests import ScopedDatabase

from widget_admin.database import WidgetAdminDatabase

POLL = 0.05

Call = Callable[[], Coroutine[object, object, Response]]


async def waiting_for_lock(database: ScopedDatabase) -> int:
    """이 데이터베이스에서 잠금을 기다리는 연결의 수. 확인하는 연결 자신은 세지 않는다."""
    async with plain(database, autocommit=True) as connection:
        result = await connection.execute(
            text(
                "SELECT count(*) FROM pg_stat_activity "
                "WHERE datname = :name AND wait_event_type = 'Lock' AND pid <> pg_backend_pid()"
            ),
            {"name": database.name},
        )
        return int(result.scalar_one())


async def until_waiting(database: ScopedDatabase, count: int) -> None:
    """잠금을 기다리는 연결이 `count` 개가 될 때까지 기다린다."""
    async with asyncio.timeout(GENEROUS):
        while await waiting_for_lock(database) < count:
            await asyncio.sleep(POLL)


async def race(database: ScopedDatabase, *calls: Call, table: str = "sites") -> list[Response]:
    """쓰기를 세운 채 요청들을 하나씩 보내 모두 기다리게 한 뒤 잠금을 놓고 답을 모은다.

    앞선 요청이 기다리기 시작한 것을 보고 다음 요청을 보낸다. 그래서 요청이 기다리기 시작하는 차례가
    부른 차례와 같다(잠금을 놓은 뒤 쓰는 차례까지 같다고 보장하지는 않는다).
    """
    async with plain(database) as holder:
        await holder.execute(text(f"LOCK TABLE {table} IN SHARE MODE"))
        tasks: list[asyncio.Task[Response]] = []
        try:
            for call in calls:
                tasks.append(asyncio.create_task(call()))
                await until_waiting(database, len(tasks))
            await holder.rollback()
            async with asyncio.timeout(GENEROUS):
                return list(await asyncio.gather(*tasks))
        finally:
            try:
                await holder.rollback()
            finally:
                for task in tasks:
                    task.cancel()
                await asyncio.gather(*tasks, return_exceptions=True)


async def count_of(database: ScopedDatabase, sql: str) -> int:
    async with plain(database) as connection:
        return int((await connection.execute(text(sql))).scalar_one())


async def test_같은_저장_번호를_든_저장_둘_가운데_하나만_저장된다(
    database: ScopedDatabase, opened: WidgetAdminDatabase, agent_os: AgentOsStub
) -> None:
    async with operator(opened, agent_os) as client:
        number = (await register(client, "acme", site_body(heading="처음"))).json()["save_number"]
        responses = await race(
            database,
            lambda: replace(client, "acme", number, site_body(heading="가")),
            lambda: replace(client, "acme", number, site_body(heading="나")),
        )
        stored = (await client.get(f"{SITES}/acme")).json()

    assert sorted(response.status_code for response in responses) == [200, 409]
    winner = next(response for response in responses if response.status_code == 200).json()
    assert stored == winner
    assert stored["heading"] in ("가", "나")
    assert (
        await count_of(database, "SELECT count(*) FROM site_changes WHERE action = 'update'") == 1
    )


async def test_같은_저장_번호로_고치기가_먼저_오면_지우기는_409로_거절된다(
    database: ScopedDatabase, opened: WidgetAdminDatabase, agent_os: AgentOsStub
) -> None:
    async with operator(opened, agent_os) as client:
        number = (await register(client, "acme", site_body(heading="처음"))).json()["save_number"]
        saved, deleted = await race(
            database,
            lambda: replace(client, "acme", number, site_body(heading="고침")),
            lambda: client.delete(f"{SITES}/acme", params={"save_number": number}),
        )
        after = await client.get(f"{SITES}/acme")

    assert (saved.status_code, deleted.status_code) == (200, 409)
    assert after.json() == saved.json()
    assert after.json()["heading"] == "고침"
    changes = await count_of(database, "SELECT count(*) FROM site_changes WHERE action <> 'create'")
    assert changes == 1


async def test_같은_저장_번호로_지우기가_먼저_오면_고치기는_404로_거절된다(
    database: ScopedDatabase, opened: WidgetAdminDatabase, agent_os: AgentOsStub
) -> None:
    async with operator(opened, agent_os) as client:
        number = (await register(client, "acme", site_body(heading="처음"))).json()["save_number"]
        deleted, saved = await race(
            database,
            lambda: client.delete(f"{SITES}/acme", params={"save_number": number}),
            lambda: replace(client, "acme", number, site_body(heading="고침")),
        )

    assert (deleted.status_code, saved.status_code) == (204, 404)
    assert await table_count(database, "sites") == 0
    changes = await count_of(database, "SELECT count(*) FROM site_changes WHERE action <> 'create'")
    assert changes == 1


async def test_같은_발급자를_쓰는_두_사이트의_등록_둘_가운데_하나만_담긴다(
    database: ScopedDatabase, opened: WidgetAdminDatabase, agent_os: AgentOsStub
) -> None:
    async with operator(opened, agent_os) as client:
        responses = await race(
            database,
            lambda: register(client, "first", portal_body()),
            lambda: register(client, "second", portal_body()),
        )

    assert sorted(response.status_code for response in responses) == [201, 422]
    names = ["first", "second"]
    winner = names[[response.status_code for response in responses].index(201)]
    loser = next(response for response in responses if response.status_code == 422)
    assert violation_pairs(loser) == {("body.issuer", "issuer_taken")}
    assert loser.json()["violations"][0]["site"] == winner
    assert await table_count(database, "sites") == 1
    created = "SELECT count(*) FROM site_changes WHERE action = 'create'"
    assert await count_of(database, created) == 1


async def test_같은_이름의_등록_둘_가운데_하나만_등록된다(
    database: ScopedDatabase, opened: WidgetAdminDatabase, agent_os: AgentOsStub
) -> None:
    async with operator(opened, agent_os) as client:
        responses = await race(
            database,
            lambda: register(client, "acme", site_body(heading="가")),
            lambda: register(client, "acme", site_body(heading="나")),
        )
        stored = (await client.get(f"{SITES}/acme")).json()

    assert sorted(response.status_code for response in responses) == [201, 422]
    winner = next(response for response in responses if response.status_code == 201).json()
    loser = next(response for response in responses if response.status_code == 422)
    assert violation_pairs(loser) == {("body.name", "name_taken")}
    assert stored == winner
    assert await table_count(database, "sites") == 1
    assert await count_of(database, "SELECT count(*) FROM site_changes") == 1


async def test_같은_이름의_로그인_서버_등록_둘_가운데_하나만_서고_다른_하나는_name_taken이다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        responses = await race(
            database,
            lambda: register_login_server(client, issuer="https://first.example.test"),
            lambda: register_login_server(client, issuer="https://second.example.test"),
            table="login_servers",
        )

    assert sorted(response.status_code for response in responses) == [201, 422]
    loser = next(response for response in responses if response.status_code == 422)
    assert violation_pairs(loser) == {("body.name", "name_taken")}
    assert await table_count(database, "login_servers") == 1
    assert await table_count(database, "login_server_changes") == 1


LOGIN_SERVER_CHANGES_AFTER_CREATE = (
    "SELECT count(*) FROM login_server_changes WHERE action <> 'create'"
)


async def test_같은_저장_번호를_든_로그인_서버_저장_둘_가운데_하나만_저장된다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        item = await registered_login_server(client)
        responses = await race(
            database,
            lambda: update_login_server(client, "corp", item, session_minutes=60),
            lambda: update_login_server(client, "corp", item, session_minutes=120),
            table="login_servers",
        )
        stored = (await client.get(f"{LOGIN_SERVERS}/corp")).json()

    assert sorted(response.status_code for response in responses) == [200, 409]
    winner = next(response for response in responses if response.status_code == 200).json()
    assert stored == winner
    assert await count_of(database, LOGIN_SERVER_CHANGES_AFTER_CREATE) == 1


async def test_로그인_서버_고치기가_먼저_오면_같은_번호의_지우기는_409로_거절된다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        item = await registered_login_server(client)
        saved, deleted = await race(
            database,
            lambda: update_login_server(client, "corp", item, session_minutes=60),
            lambda: remove_login_server(client, "corp", item["save_number"]),
            table="login_servers",
        )
        stored = (await client.get(f"{LOGIN_SERVERS}/corp")).json()

    assert (saved.status_code, deleted.status_code) == (200, 409)
    assert stored == saved.json()
    assert await count_of(database, LOGIN_SERVER_CHANGES_AFTER_CREATE) == 1


async def test_로그인_서버_지우기가_먼저_오면_같은_번호의_고치기는_404로_거절된다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        item = await registered_login_server(client)
        deleted, saved = await race(
            database,
            lambda: remove_login_server(client, "corp", item["save_number"]),
            lambda: update_login_server(client, "corp", item, session_minutes=60),
            table="login_servers",
        )

    assert (deleted.status_code, saved.status_code) == (204, 404)
    assert await table_count(database, "login_servers") == 0
    assert await count_of(database, LOGIN_SERVER_CHANGES_AFTER_CREATE) == 1


async def test_이름_바꾸기와_같은_이름의_등록이_겹치면_하나만_서고_다른_하나는_name_taken이다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        item = await registered_login_server(client)
        responses = await race(
            database,
            lambda: update_login_server(client, "corp", item, name="head-office"),
            lambda: register_login_server(
                client, name="head-office", issuer="https://other.example.test"
            ),
            table="login_servers",
        )

    statuses = [response.status_code for response in responses]
    assert statuses in ([200, 422], [422, 201]), statuses
    loser = next(response for response in responses if response.status_code == 422)
    assert violation_pairs(loser) == {("body.name", "name_taken")}
    named = "SELECT count(*) FROM login_servers WHERE name = 'head-office'"
    assert await count_of(database, named) == 1


async def test_두_항목을_같은_이름으로_바꾸면_하나만_바뀌고_다른_하나는_name_taken이다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        first = await registered_login_server(client, name="first")
        second = await registered_login_server(client, name="second")
        responses = await race(
            database,
            lambda: update_login_server(client, "first", first, name="head-office"),
            lambda: update_login_server(client, "second", second, name="head-office"),
            table="login_servers",
        )

    assert sorted(response.status_code for response in responses) == [200, 422]
    loser = next(response for response in responses if response.status_code == 422)
    assert violation_pairs(loser) == {("body.name", "name_taken")}
    assert await table_count(database, "login_servers") == 2
    assert await count_of(database, LOGIN_SERVER_CHANGES_AFTER_CREATE) == 1


def signed_body(name: str, **fields: object) -> dict[str, object]:
    """로그인으로 신원을 확인하는 사이트의 본문. 발급자는 사이트마다 겹치지 않게 짓는다."""
    return portal_body(
        **{"assurance": "login", "issuer": f"https://{name}.issuer.example.test", **fields}
    )


async def registered_site(client: AsyncClient, name: str, body: Mapping[str, object]) -> str:
    """사이트를 등록하고 그 답의 저장 번호를 돌려준다."""
    response = await register(client, name, body)
    assert response.status_code == 201, response.text
    return str(response.json()["save_number"])


FILLED = address_templates().login.replace("{name}", "corp")
RENAMED = address_templates().login.replace("{name}", "staff")


async def test_이름을_바꾸는_중에_온_옛_화면의_사이트_저장은_409다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        item = await registered_login_server(client)
        body = signed_body("acme", login_server="corp", login_url=FILLED)
        number = await registered_site(client, "acme", body)
        renamed, stale = await race(
            database,
            lambda: update_login_server(client, "corp", item, name="staff"),
            lambda: replace(client, "acme", number, {**body, "heading": "옛 화면"}),
        )
        after = (await client.get(f"{SITES}/acme")).json()

    assert (renamed.status_code, stale.status_code) == (200, 409)
    assert (after["login_server"], after["login_url"]) == ("staff", RENAMED)
    assert after["heading"] is None


async def test_사이트의_저장이_먼저면_그_값_위에_이름만_바뀐다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        item = await registered_login_server(client)
        body = signed_body("acme", login_server="corp", login_url=FILLED)
        number = await registered_site(client, "acme", body)
        saved, renamed = await race(
            database,
            lambda: replace(
                client, "acme", number, {**body, "heading": "먼저", "logout_url": "https://x.test"}
            ),
            lambda: update_login_server(client, "corp", item, name="staff"),
        )
        after = (await client.get(f"{SITES}/acme")).json()

    assert (saved.status_code, renamed.status_code) == (200, 200)
    assert after["heading"] == "먼저"
    assert (after["login_server"], after["login_url"]) == ("staff", RENAMED)
    assert after["logout_url"] == "https://x.test"


async def test_지우기가_먼저면_그_항목을_고르는_저장은_unknown_login_server다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        item = await registered_login_server(client)
        body = signed_body("acme")
        number = await registered_site(client, "acme", body)
        deleted, chosen = await race(
            database,
            lambda: remove_login_server(client, "corp", item["save_number"]),
            lambda: replace(client, "acme", number, {**body, "login_server": "corp"}),
            table="login_servers",
        )
        after = (await client.get(f"{SITES}/acme")).json()

    assert (deleted.status_code, chosen.status_code) == (204, 422)
    assert violation_pairs(chosen) == {("body.login_server", "unknown_login_server")}
    assert after["login_server"] is None
    assert await table_count(database, "login_servers") == 0


async def test_고르기가_먼저면_지우기는_in_use다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        item = await registered_login_server(client)
        body = signed_body("acme")
        number = await registered_site(client, "acme", body)
        # 사이트의 저장이 외래 키 검사로 항목의 줄을 잠근 뒤, 바꾼 기록을 쓰는 자리에 세운다.
        chosen, deleted = await race(
            database,
            lambda: replace(client, "acme", number, {**body, "login_server": "corp"}),
            lambda: remove_login_server(client, "corp", item["save_number"]),
            table="site_changes",
        )

    assert (chosen.status_code, deleted.status_code) == (200, 422)
    assert violation_pairs(deleted) == {("path.name", "in_use")}
    assert await table_count(database, "login_servers") == 1


async def test_사이트의_저장은_항목의_줄을_직접_잠그지_않아_이름_바꾸기와_교착하지_않는다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
) -> None:
    """이름 바꾸기가 항목을 잠그고 이름이 앞선 사이트의 줄을 기다리는 동안, 뒤의 사이트를 저장한다.
    저장이 항목의 줄을 직접 잠그려 하면 서로를 기다려 교착이 난다."""
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        item = await registered_login_server(client)
        await registered_site(client, "aaa", signed_body("aaa", login_server="corp"))
        body = signed_body("zzz", login_server="corp")
        number = await registered_site(client, "zzz", body)
        async with plain(database) as holder:
            await holder.execute(text("SELECT 1 FROM sites WHERE name = 'aaa' FOR UPDATE"))
            renaming = asyncio.create_task(update_login_server(client, "corp", item, name="staff"))
            saving: asyncio.Task[Response] | None = None
            try:
                await until_waiting(database, 1)
                saving = asyncio.create_task(
                    replace(client, "zzz", number, {**body, "heading": "먼저"})
                )
                async with asyncio.timeout(GENEROUS):
                    while not saving.done() and await waiting_for_lock(database) < 2:
                        await asyncio.sleep(POLL)
                await holder.rollback()
                async with asyncio.timeout(GENEROUS):
                    renamed, saved = await asyncio.gather(renaming, saving)
            finally:
                await holder.rollback()
                for task in (renaming, saving):
                    if task is not None:
                        task.cancel()
                        await asyncio.gather(task, return_exceptions=True)

    assert (renamed.status_code, saved.status_code) == (200, 200)


@pytest.mark.parametrize("locked", ["sites", "login_servers"])
async def test_사이트를_받아_오는_사이에_이름_바꾸기가_끝나도_사이트와_항목의_짝이_맞다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
    locked: str,
) -> None:
    """두 표 가운데 하나를 `ACCESS EXCLUSIVE` 로 잠가 받아 오는 읽기를 세우고, 잠근 연결에서 이름을
    바꿔 커밋한다(외래 키가 사이트의 값도 따라 바꾼다). 사이트를 옛 이름, 항목을 새 이름으로 읽으면
    그 사이트는 고르지 않은 것이 되어, 고르지 않은 사이트를 닫는 판정이 서면 멀쩡한 사이트가 닫힌다.
    나중에 읽는 표를 잠근 쪽이 질의 둘을 따로 읽는 구현을 빨갛게 만든다."""
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        await registered_login_server(client)
        await registered_site(client, "acme", signed_body("acme", login_server="corp"))
        async with plain(database) as holder:
            await holder.execute(text(f"LOCK TABLE {locked} IN ACCESS EXCLUSIVE MODE"))
            reading = asyncio.create_task(client.get("/internal/portal-settings"))
            try:
                await until_waiting(database, 1)
                await holder.execute(
                    text("UPDATE login_servers SET name = 'staff' WHERE name = 'corp'")
                )
                await holder.commit()
                async with asyncio.timeout(GENEROUS):
                    response = await reading
            finally:
                await holder.rollback()
                reading.cancel()
                await asyncio.gather(reading, return_exceptions=True)

    body = response.json()
    (site,) = body["sites"]
    (item,) = body["login_servers"]
    assert site["login_server"] == item["name"], (
        f"사이트는 {site['login_server']}, 항목은 {item['name']}"
    )
