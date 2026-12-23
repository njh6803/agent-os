"""로그인 서버의 이름을 바꾸는 저장 하나가 그 항목과 그것을 쓰는 사이트 여러 줄을 한 트랜잭션에서
고칠 때, 겹쳐 들어온 다른 저장이 막히는지 진짜 PostgreSQL 로 잰다(ADR 0070 "재지 않은 것").

표와 저장은 시제품이다. 위젯 쪽 데이터베이스를 제품의 마이그레이션(`widget-admin` 의 마지막 판)까지
올리고, 그 위에 `login_servers` 표와 `sites.login_server` 칸(외래 키, `ON UPDATE CASCADE`)을 SQL 로
더한다. 저장의 꼴은 `widget_admin/site_store.py` 를 따른다. 줄을 `FOR UPDATE` 로 잠그고 저장 번호를
글자로 견준 뒤 같은 트랜잭션에서 값을 쓰고 번호를 수열에서 새로 받는다. 명세가 정한 이름과 칸은 명세
portal-login-admin 의 "데이터베이스" 절에 있다.

재는 법. 두 저장을 정말 겹치게 하려고 먼저 온 저장을 커밋 직전이나 줄을 잠근 직후에 세워 두고 뒤에
온 저장을 보낸다. 표지는 `pg_blocking_pids` 다. 뒤의 연결이 앞의 연결을 기다린다고 데이터베이스가
답한 회차만 측정으로 센다. 기다리지 않아야 하는 회차는 앞의 연결이 아직 커밋하지 않은 동안 뒤의
저장이 끝난 것이 표지다. 표지가 없는 회차가 있거나 결과가 기대와 다르면 종료 코드 1 이다.

대조 둘. 사이트의 저장 번호를 주소가 바뀐 사이트만 올리는 판에서는 옛 화면의 저장이 다른 항목을
가리키게 된다. 사이트 저장이 항목의 줄을 직접 잠그는 판에서는 교착이 난다.

쓰임: `docker compose -f compose.test.yaml up -d --wait` 뒤에 저장소 루트에서
`uv run python .scratch/portal-login-admin/probes/rename_saves.py [회차 수, 기본 5]`
"""

from __future__ import annotations

import asyncio
import os
import sys
from collections.abc import Awaitable, Callable
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT))

from sqlalchemy import text  # noqa: E402
from sqlalchemy.exc import DBAPIError  # noqa: E402
from sqlalchemy.ext.asyncio import AsyncConnection, AsyncEngine, create_async_engine  # noqa: E402
from tools.database_for_tests import (  # noqa: E402
    build_template,
    drop_database,
    resolve_address,
)
from tools.probe_kit import Rounds  # noqa: E402

from widget_admin.database import (  # noqa: E402
    WidgetAdminDatabase,
    constraint_of,
    parse_database_url,
    sqlstate_of,
)

GENEROUS = 20.0
POLL = 0.02
HOST = "https://portal.example.test"

SCHEMA = (
    "CREATE SEQUENCE login_server_save_numbers",
    "CREATE TABLE login_servers ("
    "name text PRIMARY KEY, issuer text NOT NULL, "
    "save_number bigint NOT NULL DEFAULT nextval('login_server_save_numbers'))",
    "ALTER TABLE sites ADD COLUMN login_server text "
    "CONSTRAINT sites_login_server_fkey REFERENCES login_servers (name) ON UPDATE CASCADE",
    "CREATE INDEX sites_login_server_idx ON sites (login_server)",
)

SAVED = "저장됨"
STALE = "409 저장 번호가 다르다"
GONE = "404 없다"
NO_SERVER = "422 없는 로그인 서버"
TAKEN = "422 이름이 이미 있다"
IN_USE = "거절 쓰는 사이트가 있다"
DEADLOCK = "교착(40P01)"

Pause = Callable[[], Awaitable[None]]
Work = Callable[[AsyncConnection, Pause], Awaitable[None]]


class Refused(Exception):
    """저장을 거절했다. 글이 결과의 갈래다."""


def login_url(server: str) -> str:
    return f"{HOST}/portal/login/{server}"


async def locked_number(connection: AsyncConnection, table: str, name: str, number: str) -> None:
    row = (
        await connection.execute(
            text(f"SELECT save_number FROM {table} WHERE name = :name FOR UPDATE"), {"name": name}
        )
    ).first()
    if row is None:
        raise Refused(GONE)
    if str(row[0]) != number:
        raise Refused(STALE)


def site_save(
    name: str,
    number: str,
    *,
    heading: str,
    server: str | None,
    url: str | None,
    lock_server: bool = False,
) -> Work:
    """사이트 저장. `lock_server` 는 대조 판이다. 항목의 줄을 직접 잠근다."""

    async def work(connection: AsyncConnection, pause: Pause) -> None:
        await locked_number(connection, "sites", name, number)
        await pause()
        if server is not None:
            tail = " FOR SHARE" if lock_server else ""
            found = await connection.execute(
                text(f"SELECT 1 FROM login_servers WHERE name = :server{tail}"), {"server": server}
            )
            if found.first() is None:
                raise Refused(NO_SERVER)
        await connection.execute(
            text(
                "UPDATE sites SET heading = :heading, login_server = :server, login_url = :url, "
                "save_number = nextval('site_save_numbers') WHERE name = :name"
            ),
            {"name": name, "heading": heading, "server": server, "url": url},
        )

    return work


def rename(name: str, number: str, new: str, *, bump_all: bool = True) -> Work:
    """이름 바꾸기. 항목을 잠그고, 그것을 쓰는 사이트를 이름 차례로 잠그고, 함께 고친다.
    `bump_all` 이 거짓이면 대조 판이다. 주소가 바뀐 사이트만 저장 번호를 올린다."""

    async def work(connection: AsyncConnection, pause: Pause) -> None:
        await locked_number(connection, "login_servers", name, number)
        await connection.execute(
            text("SELECT 1 FROM sites WHERE login_server = :name ORDER BY name FOR UPDATE"),
            {"name": name},
        )
        await connection.execute(
            text(
                "UPDATE login_servers SET name = :new, "
                "save_number = nextval('login_server_save_numbers') WHERE name = :name"
            ),
            {"name": name, "new": new},
        )
        only = "" if bump_all else " AND login_url = :old"
        await connection.execute(
            text(
                "UPDATE sites SET "
                "login_url = CASE WHEN login_url = :old THEN :url ELSE login_url END, "
                f"save_number = nextval('site_save_numbers') WHERE login_server = :new{only}"
            ),
            {"new": new, "old": login_url(name), "url": login_url(new)},
        )
        await pause()

    return work


def server_save(name: str, number: str, issuer: str) -> Work:
    async def work(connection: AsyncConnection, pause: Pause) -> None:
        await locked_number(connection, "login_servers", name, number)
        await connection.execute(
            text(
                "UPDATE login_servers SET issuer = :issuer, "
                "save_number = nextval('login_server_save_numbers') WHERE name = :name"
            ),
            {"name": name, "issuer": issuer},
        )
        await pause()

    return work


def server_delete(name: str, number: str) -> Work:
    async def work(connection: AsyncConnection, pause: Pause) -> None:
        await locked_number(connection, "login_servers", name, number)
        users = await connection.execute(
            text("SELECT name FROM sites WHERE login_server = :name ORDER BY name"), {"name": name}
        )
        if users.first() is not None:
            raise Refused(IN_USE)
        await connection.execute(
            text("DELETE FROM login_servers WHERE name = :name"), {"name": name}
        )
        await pause()

    return work


class Saving:
    """저장 하나. 트랜잭션 하나에서 돌고, 세워 둘 자리에서 `go` 를 기다린다."""

    def __init__(self, engine: AsyncEngine, work: Work, *, held: bool) -> None:
        self.pid: asyncio.Future[int] = asyncio.get_running_loop().create_future()
        self.reached = asyncio.Event()
        self.go = asyncio.Event()
        if not held:
            self.go.set()
        self.task = asyncio.create_task(self._run(engine, work))

    async def _pause(self) -> None:
        self.reached.set()
        await self.go.wait()

    async def _run(self, engine: AsyncEngine, work: Work) -> str:
        try:
            async with engine.begin() as connection:
                pid = (await connection.execute(text("SELECT pg_backend_pid()"))).scalar_one()
                self.pid.set_result(int(pid))
                await work(connection, self._pause)
        except Refused as refusal:
            return str(refusal)
        except DBAPIError as error:
            state, constraint = sqlstate_of(error), constraint_of(error)
            if state == "40P01":
                return DEADLOCK
            if state == "23503" and constraint == "sites_login_server_fkey":
                return f"{NO_SERVER}(외래 키)"
            if state == "23505" and constraint == "login_servers_pkey":
                return TAKEN
            raise
        return SAVED


class Rig:
    def __init__(self, engine: AsyncEngine) -> None:
        self.engine = engine

    async def rows(self, sql: str, **values: object) -> list[tuple[object, ...]]:
        async with self.engine.begin() as connection:
            result = await connection.execute(text(sql), values)
            return [tuple(row) for row in result] if result.returns_rows else []

    async def reset(self) -> None:
        """항목 둘(corp, other)과 corp 를 쓰는 사이트 넷, 아무것도 고르지 않은 사이트 하나."""
        await self.rows("DELETE FROM sites")
        await self.rows("DELETE FROM login_servers")
        await self.rows(
            "INSERT INTO login_servers (name, issuer) VALUES "
            "('corp', 'https://corp.test'), ('other', 'https://other.test')"
        )
        for name, server, url in (
            ("auto", "corp", login_url("corp")),
            ("auto2", "corp", login_url("corp")),
            ("hand", "corp", "https://intra.example.test/login"),
            ("empty", "corp", None),
            ("free", None, None),
        ):
            await self.rows(
                "INSERT INTO sites (name, heading, login_server, login_url) "
                "VALUES (:name, '처음', :server, :url)",
                name=name,
                server=server,
                url=url,
            )

    async def number(self, table: str, name: str) -> str:
        found = await self.rows(f"SELECT save_number FROM {table} WHERE name = :name", name=name)
        return str(found[0][0])

    async def site(self, name: str) -> tuple[object, ...]:
        found = await self.rows(
            "SELECT heading, login_server, login_url FROM sites WHERE name = :name", name=name
        )
        return found[0]

    async def servers(self) -> list[object]:
        return [row[0] for row in await self.rows("SELECT name FROM login_servers ORDER BY name")]

    async def blocked(self, waiter: Saving, holder: Saving) -> bool:
        """뒤의 연결이 앞의 연결을 기다리게 될 때까지 본다. 기다리지 않고 끝나면 거짓."""
        waiting, holding = await waiter.pid, await holder.pid
        async with asyncio.timeout(GENEROUS):
            while not waiter.task.done():
                found = await self.rows("SELECT pg_blocking_pids(:pid)", pid=waiting)
                blockers = found[0][0]
                if isinstance(blockers, list) and holding in blockers:
                    return True
                await asyncio.sleep(POLL)
        return False

    async def overlap(self, first: Work, second: Work) -> tuple[str, str, bool]:
        """앞의 저장을 세운 채 뒤의 저장을 보내고, 뒤가 앞을 기다린 것을 본 뒤 앞을 놓는다."""
        ahead = Saving(self.engine, first, held=True)
        behind: Saving | None = None
        try:
            async with asyncio.timeout(GENEROUS):
                await ahead.reached.wait()
                behind = Saving(self.engine, second, held=False)
                waited = await self.blocked(behind, ahead)
                ahead.go.set()
                return await ahead.task, await behind.task, waited
        finally:
            for each in (ahead, behind):
                if each is not None:
                    each.go.set()
                    each.task.cancel()
                    await asyncio.gather(each.task, return_exceptions=True)


Scenario = Callable[[Rig], Awaitable[tuple[bool, str]]]


def shown(*parts: object) -> str:
    return " | ".join(str(part) for part in parts)


def stale_site_save_during_rename(name: str, url: str | None) -> Scenario:
    async def scenario(rig: Rig) -> tuple[bool, str]:
        site, server = await rig.number("sites", name), await rig.number("login_servers", "corp")
        first, second, waited = await rig.overlap(
            rename("corp", server, "staff"),
            site_save(name, site, heading="옛 화면", server="corp", url=url),
        )
        heading, now, after = await rig.site(name)
        moved = after == (login_url("staff") if url == login_url("corp") else url)
        return waited, shown(first, second, heading, now, "주소 맞음" if moved else after)

    return scenario


async def rename_waits_for_site_save(rig: Rig) -> tuple[bool, str]:
    """사이트 저장이 먼저다. 이름 바꾸기는 기다렸다가 그 저장의 값 위에 이름만 고친다."""
    site, server = await rig.number("sites", "auto"), await rig.number("login_servers", "corp")
    first, second, waited = await rig.overlap(
        site_save("auto", site, heading="새 이름", server="corp", url="https://hand.test/login"),
        rename("corp", server, "staff"),
    )
    return waited, shown(first, second, *await rig.site("auto"))


async def site_leaves_before_rename(rig: Rig) -> tuple[bool, str]:
    """먼저 온 사이트 저장이 다른 항목으로 옮겨 갔다. 이름 바꾸기가 그 사이트를 건드리지 않는다."""
    site, server = await rig.number("sites", "auto"), await rig.number("login_servers", "corp")
    first, second, waited = await rig.overlap(
        site_save("auto", site, heading="옮김", server="other", url=login_url("other")),
        rename("corp", server, "staff"),
    )
    return waited, shown(first, second, *await rig.site("auto"))


async def site_joins_before_rename(rig: Rig) -> tuple[bool, str]:
    """사이트가 그 항목을 새로 고르는 저장이 먼저다. 이름 바꾸기가 그 사이트까지 고친다."""
    site, server = await rig.number("sites", "free"), await rig.number("login_servers", "corp")
    # 고르는 저장은 줄을 쓴 뒤에 외래 키 검사가 항목의 줄을 잠근다. 그래서 쓴 뒤에 세운다.
    first, second, waited = await rig.overlap(
        after(site_save("free", site, heading="고름", server="corp", url=login_url("corp"))),
        rename("corp", server, "staff"),
    )
    return waited, shown(first, second, *await rig.site("free"))


async def site_joins_during_rename(rig: Rig) -> tuple[bool, str]:
    site, server = await rig.number("sites", "free"), await rig.number("login_servers", "corp")
    first, second, waited = await rig.overlap(
        rename("corp", server, "staff"),
        site_save("free", site, heading="고름", server="corp", url=login_url("corp")),
    )
    return waited, shown(first, second, *await rig.site("free"))


async def site_joins_during_delete(rig: Rig) -> tuple[bool, str]:
    site, server = await rig.number("sites", "free"), await rig.number("login_servers", "other")
    first, second, waited = await rig.overlap(
        server_delete("other", server),
        site_save("free", site, heading="고름", server="other", url=None),
    )
    return waited, shown(first, second, *await rig.site("free"), await rig.servers())


async def site_joins_before_delete(rig: Rig) -> tuple[bool, str]:
    site, server = await rig.number("sites", "free"), await rig.number("login_servers", "other")
    first, second, waited = await rig.overlap(
        after(site_save("free", site, heading="고름", server="other", url=None)),
        server_delete("other", server),
    )
    return waited, shown(first, second, *await rig.site("free"), await rig.servers())


async def two_saves_of_one_server(rig: Rig) -> tuple[bool, str]:
    server = await rig.number("login_servers", "corp")
    first, second, waited = await rig.overlap(
        server_save("corp", server, "https://first.test"), rename("corp", server, "staff")
    )
    return waited, shown(first, second, await rig.servers())


async def plain_site_save_does_not_wait(rig: Rig) -> tuple[bool, str]:
    """항목의 저장이 도는 동안, 그 항목을 쓰지만 고른 값을 바꾸지 않는 사이트 저장은 기다리지
    않는다. 표지는 앞의 저장이 아직 커밋하지 않은 동안 뒤가 끝난 것이다."""
    site, server = await rig.number("sites", "auto"), await rig.number("login_servers", "corp")
    first, second, waited = await rig.overlap(
        server_save("corp", server, "https://next.test"),
        site_save("auto", site, heading="고침", server="corp", url=login_url("corp")),
    )
    return not waited, shown(first, second, *await rig.site("auto"))


def after(work: Work) -> Work:
    """세워 두는 자리를 일이 끝난 뒤(커밋 직전)로 옮긴다."""

    async def moved(connection: AsyncConnection, pause: Pause) -> None:
        async def skip() -> None:
            return None

        await work(connection, skip)
        await pause()

    return moved


def stale_save_after_reuse(*, bump_all: bool) -> Scenario:
    """이름을 바꾼 뒤 옛 이름으로 다른 항목을 등록했다. 바꾸기 전의 화면이 저장한다. 표지는 바꾼
    뒤의 사이트가 새 이름을 가리키고 옛 이름의 항목이 다른 발급자라는 것이다."""

    async def scenario(rig: Rig) -> tuple[bool, str]:
        site, server = await rig.number("sites", "hand"), await rig.number("login_servers", "corp")
        renamed = await Saving(
            rig.engine, rename("corp", server, "staff", bump_all=bump_all), held=False
        ).task
        await rig.rows(
            "INSERT INTO login_servers (name, issuer) VALUES ('corp', 'https://stranger.test')"
        )
        ready = renamed == SAVED and (await rig.site("hand"))[1] == "staff"
        url = "https://intra.example.test/login"
        late = await Saving(
            rig.engine,
            site_save("hand", site, heading="옛 화면", server="corp", url=url),
            held=False,
        ).task
        joined = await rig.rows(
            "SELECT l.issuer FROM sites s JOIN login_servers l ON l.name = s.login_server "
            "WHERE s.name = 'hand'"
        )
        return ready, shown(late, joined[0][0])

    return scenario


def lock_order(*, lock_server: bool) -> Scenario:
    """사이트 저장이 자기 줄을 잠근 뒤에 이름 바꾸기가 와서 그 줄을 기다린다. 그다음 사이트 저장이
    항목을 본다. 항목의 줄을 직접 잠그면 서로를 기다린다."""

    async def scenario(rig: Rig) -> tuple[bool, str]:
        site, server = await rig.number("sites", "auto"), await rig.number("login_servers", "corp")
        first, second, waited = await rig.overlap(
            site_save(
                "auto",
                site,
                heading="고침",
                server="corp",
                url=login_url("corp"),
                lock_server=lock_server,
            ),
            rename("corp", server, "staff"),
        )
        return waited, "교착이 났다" if DEADLOCK in (first, second) else shown(first, second)

    return scenario


INTRA = "https://intra.example.test/login"
SCENARIOS: tuple[tuple[str, Scenario, str], ...] = (
    (
        "이름을 바꾸는 중에 온 옛 화면의 사이트 저장(화면이 채운 주소)",
        stale_site_save_during_rename("auto", login_url("corp")),
        shown(SAVED, STALE, "처음", "staff", "주소 맞음"),
    ),
    (
        "이름을 바꾸는 중에 온 옛 화면의 사이트 저장(손으로 적은 주소)",
        stale_site_save_during_rename("hand", INTRA),
        shown(SAVED, STALE, "처음", "staff", "주소 맞음"),
    ),
    (
        "이름을 바꾸는 중에 온 옛 화면의 사이트 저장(빈 주소)",
        stale_site_save_during_rename("empty", None),
        shown(SAVED, STALE, "처음", "staff", "주소 맞음"),
    ),
    (
        "사이트 저장이 먼저, 이름 바꾸기가 나중",
        rename_waits_for_site_save,
        shown(SAVED, SAVED, "새 이름", "staff", "https://hand.test/login"),
    ),
    (
        "사이트가 떠나는 저장이 먼저, 이름 바꾸기가 나중",
        site_leaves_before_rename,
        shown(SAVED, SAVED, "옮김", "other", login_url("other")),
    ),
    (
        "사이트가 고르는 저장이 먼저, 이름 바꾸기가 나중",
        site_joins_before_rename,
        shown(SAVED, SAVED, "고름", "staff", login_url("staff")),
    ),
    (
        "이름 바꾸기가 먼저, 사이트가 고르는 저장이 나중",
        site_joins_during_rename,
        shown(SAVED, f"{NO_SERVER}(외래 키)", "처음", None, None),
    ),
    (
        "지우기가 먼저, 사이트가 고르는 저장이 나중",
        site_joins_during_delete,
        shown(SAVED, f"{NO_SERVER}(외래 키)", "처음", None, None, ["corp"]),
    ),
    (
        "사이트가 고르는 저장이 먼저, 지우기가 나중",
        site_joins_before_delete,
        shown(SAVED, IN_USE, "고름", "other", None, ["corp", "other"]),
    ),
    (
        "같은 저장 번호를 든 항목 저장 둘",
        two_saves_of_one_server,
        shown(SAVED, STALE, ["corp", "other"]),
    ),
    (
        "고른 값을 바꾸지 않는 사이트 저장은 항목 저장을 기다리지 않는다",
        plain_site_save_does_not_wait,
        shown(SAVED, SAVED, "고침", "corp", login_url("corp")),
    ),
    (
        "옛 이름을 다시 등록한 뒤의 옛 화면(모든 사이트의 번호를 올린다)",
        stale_save_after_reuse(bump_all=True),
        shown(STALE, "https://corp.test"),
    ),
    (
        "대조: 주소가 바뀐 사이트의 번호만 올린다",
        stale_save_after_reuse(bump_all=False),
        shown(SAVED, "https://stranger.test"),
    ),
    (
        "잠그는 차례(사이트 저장이 항목을 잠그지 않는다)",
        lock_order(lock_server=False),
        shown(SAVED, SAVED),
    ),
    ("대조: 사이트 저장이 항목을 직접 잠근다", lock_order(lock_server=True), "교착이 났다"),
)


async def migrate(url_text: str) -> None:
    url = parse_database_url(url_text)
    if url is None:
        raise RuntimeError("시험 데이터베이스의 주소를 읽지 못했다")
    database = WidgetAdminDatabase(url, notice=lambda _message: None)
    try:
        result = await database.migrate()
    finally:
        await database.close()
    if not result.ok:
        raise RuntimeError(result.message)


async def main(repeats: int) -> int:
    address = resolve_address(os.environ)
    name = await build_template(address, "probe_rename", migrate)
    rounds, surprises = Rounds(), 0
    engine = create_async_engine(address.with_database(name), pool_size=6, hide_parameters=True)
    try:
        rig = Rig(engine)
        for statement in SCHEMA:
            await rig.rows(statement)
        print("서버", (await rig.rows("SHOW server_version"))[0][0])
        for label, scenario, expected in SCENARIOS:
            seen: dict[str, int] = {}
            for _ in range(repeats):
                with rounds.round(label) as current:
                    await rig.reset()
                    measured, result = await scenario(rig)
                    current.mark(
                        measured=measured, result="기대대로" if result == expected else result
                    )
                    seen[result] = seen.get(result, 0) + 1
                    surprises += measured and result != expected
            print(f"{label}: {seen}")
    finally:
        await engine.dispose()
        await drop_database(address, name)
    print(rounds.summary())
    print(f"기대와 다른 측정 {surprises}회차")
    return 1 if surprises else rounds.exit_code()


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main(int(sys.argv[1]) if len(sys.argv) > 1 else 5)))
