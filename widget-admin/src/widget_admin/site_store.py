"""사이트를 읽고 저장하는 SQL 과 저장의 트랜잭션(ADR 0064, 명세 portal-admin "저장 경로", "바꾼
기록").

**저장 번호를 견주는 일과 값을 쓰고 저장 번호를 올리는 일은 한 트랜잭션 안의 한 번의 일이다.**
고치기와 지우기는 먼저 그 사이트의 줄을 잠그고(`SELECT … FOR UPDATE`) 읽는다. 같은 사이트의 저장이
둘 오면 둘째는 첫째가 끝나기를 기다렸다가 고쳐진 줄을 읽고, 자기가 든 저장 번호와 다른 것을 보고
거절한다. 바뀐 항목을 가르려고 읽는 지금 값과 바꾼 기록에 싣는 이전 값도 이 잠긴 읽기의 값이다. 견준
뒤에 따로 쓰면 둘 다 견주기를 지난 뒤 둘 다 써서 늦은 쪽이 앞선 쪽의 바뀜을 덮는다.

**저장 번호는 데이터베이스 전체에서 오르는 수열에서 받는다(`site_save_numbers`).** 쓸 때마다 새
수를 받으므로 지운 사이트의 수로 돌아가는 일이 없다. 화면이 보낸 저장 번호는 글자 그대로 서버의 수의
글자와 견준다.

**서로 다른 사이트의 저장이 이름과 발급자를 두고 겹치는 일은 표의 제약이 막는다.** 읽어 보는 검사만
으로는 각자 상대의 저장이 끝나지 않은 줄을 보지 못한 채 둘 다 지난다. 제약에 걸려 알게 된 겹침도
읽어 보는 검사가 잡았을 때와 같은 422 다.

**고른 로그인 서버가 있는지는 외래 키가 지키고, 사이트의 저장은 항목의 줄을 직접 잠그지 않는다(명세
portal-login-admin "이름 바꾸기").** 읽어 보는 검사는 잠그지 않는 읽기이고, 그사이 항목이 사라지면
외래 키에 걸려 같은 422 가 된다. 이름 바꾸기는 항목의 줄을 잠근 다음 그 항목을 쓰는 사이트의 줄을
이름 차례로 잠근다. 사이트의 저장이 사이트의 줄을 잠근 채 항목의 줄을 직접 잠그려 하면 서로를
기다려 교착이 난다. 이름 바꾸기가 고치는 사이트의 값과 기록은 이 모듈이 짓는다
(`login_server_store` 가 같은 트랜잭션에서 부른다).

**바꾼 기록은 저장과 같은 트랜잭션에서 남긴다.** 기록을 쓰지 못하면 저장도 되지 않는다. 계정 이름은
로그인 확인이 Agent OS 에서 받은 것이고 요청이 보낸 값이 아니다.
"""

from __future__ import annotations

import json
from collections.abc import Awaitable, Callable, Mapping, Sequence
from datetime import datetime
from typing import NamedTuple

from sqlalchemy import RowMapping, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncConnection

from widget_admin.database import WidgetAdminDatabase, constraint_of
from widget_admin.errors import Reason, RejectedValues, Violation
from widget_admin.portal_check import AddressTemplates, SiteToCheck
from widget_admin.settings import is_site_name
from widget_admin.site_models import (
    DEFAULT_EXAMPLE_QUESTIONS_STYLE,
    DEFAULT_EXPIRY_NOTICE_STYLE,
    DEFAULT_LOGIN_PROMPT_STYLE,
    DEFAULT_LOGOUT_METHOD,
    DEFAULT_NOTICE_FULL_STYLE,
    DEFAULT_THEME,
    Site,
    SiteFields,
    SiteList,
    SiteSummary,
)
from widget_admin.site_rules import BODY, Checked, violation

FIELD_NAMES: tuple[str, ...] = tuple(SiteFields.model_fields)
_FIELD_LIST = ", ".join(FIELD_NAMES)
_QUALIFIED = ", ".join(f"s.{name}" for name in FIELD_NAMES)
_ASSIGNMENTS = ", ".join(f"{name} = :{name}" for name in FIELD_NAMES)

# 제약 이름. 마이그레이션 0002, 0003 과 표의 기본키가 정한 이름이다.
_NAME_CONSTRAINT = "sites_pkey"
_ISSUER_CONSTRAINT = "sites_issuer_key"
_LOGIN_SERVER_CONSTRAINT = "sites_login_server_fkey"
# 제약에 걸린 줄의 주인이 그사이 사라졌을 때 저장을 다시 시도하는 횟수.
_ATTEMPTS = 3

# 표의 빈 고르는 칸을 운영자용 답이 채우는 값.
_DEFAULTS: Mapping[str, object] = {
    "theme": DEFAULT_THEME,
    "logout_method": DEFAULT_LOGOUT_METHOD,
    "expiry_notice_style": DEFAULT_EXPIRY_NOTICE_STYLE,
    "login_prompt_style": DEFAULT_LOGIN_PROMPT_STYLE,
    "notice_full_style": DEFAULT_NOTICE_FULL_STYLE,
    "example_questions_style": DEFAULT_EXAMPLE_QUESTIONS_STYLE,
}

# 사이트의 가장 새 바꾼 기록 한 줄. 사이트를 지우고 다시 등록하면 같은 이름의 기록이 한 표에
# 차례대로 서므로 이름으로 찾아 `id` 가 가장 큰 줄을 쓴다.
_LATEST = (
    "LEFT JOIN LATERAL (SELECT changed_at, account FROM site_changes "
    "WHERE site = s.name ORDER BY id DESC LIMIT 1) c ON true"
)
_READ = text(
    f"SELECT s.name, s.save_number, {_QUALIFIED}, c.changed_at, c.account "
    f"FROM sites s {_LATEST} WHERE s.name = :name"
)
# 목록은 사이트 이름 차례를 `C` 정렬로 정한다. 이름의 붙임표를 무시하는 언어 설정의 정렬이면 차례가
# 데이터베이스마다 달라진다.
_LIST = text(
    "SELECT s.name, s.heading, s.agent, s.portal_enabled, s.issuer, s.assurance, s.login_server, "
    "c.changed_at, c.account "
    f"FROM sites s {_LATEST} "
    'ORDER BY c.changed_at DESC NULLS LAST, s.name COLLATE "C"'
)
_LOCK = text(f"SELECT name, save_number, {_FIELD_LIST} FROM sites WHERE name = :name FOR UPDATE")
_NAME_TAKEN = text("SELECT 1 FROM sites WHERE name = :name")
_ISSUER_HOLDER = text(
    "SELECT name FROM sites WHERE portal_enabled AND issuer = :issuer AND name <> :name LIMIT 1"
)
_INSERT = text(
    f"INSERT INTO sites (name, {_FIELD_LIST}) "
    f"VALUES (:name, {', '.join(f':{name}' for name in FIELD_NAMES)})"
)
_UPDATE = text(
    f"UPDATE sites SET {_ASSIGNMENTS}, save_number = nextval('site_save_numbers') "
    "WHERE name = :name"
)
_DELETE = text("DELETE FROM sites WHERE name = :name")
_LOGIN_SERVER_EXISTS = text("SELECT 1 FROM login_servers WHERE name = :name")
_USERS = text('SELECT name FROM sites WHERE login_server = :name ORDER BY name COLLATE "C"')
_LOCK_USERS = text(
    f"SELECT name, {_FIELD_LIST} FROM sites WHERE login_server = :name "
    'ORDER BY name COLLATE "C" FOR UPDATE'
)
# 이름 바꾸기가 고친다. 쓰는 사이트의 `login_server` 는 외래 키의 `ON UPDATE CASCADE` 가 이미 새
# 이름으로 바꿨다.
_FOLLOW = text(
    "UPDATE sites SET login_url = :login_url, logout_url = :logout_url, "
    "save_number = nextval('site_save_numbers') WHERE name = :name"
)
_LOG = text(
    "INSERT INTO site_changes (account, site, action, changes) "
    "VALUES (:account, :site, :action, CAST(:changes AS jsonb))"
)


class Listing(NamedTuple):
    """사이트 목록과, 그 줄 가운데 위젯 테스트 페이지에 열림을 물을 사이트(같은 읽기의 값)."""

    sites: SiteList
    to_check: list[SiteToCheck]


class SiteNotFound(Exception):
    """그 이름의 사이트가 없다."""


class SaveNumberMismatch(Exception):
    """화면이 읽은 뒤 다른 저장이 먼저 있었다. 저장 번호가 다르다."""


def _fields_of(row: Mapping[str, object]) -> SiteFields:
    """표의 줄에서 칸을 읽는다. 빈 고르는 칸은 위젯이 쓰는 기본값으로 채운다."""
    values = {name: row[name] for name in FIELD_NAMES}
    for name, default in _DEFAULTS.items():
        if values[name] is None:
            values[name] = default
    return SiteFields.model_validate(values)


def _site_of(row: Mapping[str, object]) -> Site:
    name, save_number = row["name"], row["save_number"]
    changed_at, account = row["changed_at"], row["account"]
    return Site(
        **_fields_of(row).model_dump(),
        name=str(name),
        save_number=str(save_number),
        last_changed_at=changed_at if isinstance(changed_at, datetime) else None,
        last_changed_by=account if isinstance(account, str) else None,
        # 열림은 위젯 테스트 페이지의 서버에 물어야 알고(`portal_check`) 저장소는 묻지 않는다.
        portal_openness=None,
    )


def _changed(before: SiteFields, after: SiteFields) -> dict[str, dict[str, object]]:
    """바뀐 항목마다의 이전 값과 새 값. 같은 값은 싣지 않는다(고침의 기록)."""
    old, new = before.model_dump(mode="json"), after.model_dump(mode="json")
    return {
        name: {"before": old[name], "after": new[name]}
        for name in FIELD_NAMES
        if old[name] != new[name]
    }


def _present(fields: SiteFields, key: str) -> dict[str, dict[str, object]]:
    """값이 있는 항목을 모두 `key`(`before` 나 `after`) 아래에 싣는다(등록과 지움의 기록).

    비어 있는 항목(`null` 과 빈 목록)은 싣지 않는다. 거짓인 참거짓 칸은 값이라 싣는다.
    """
    values = fields.model_dump(mode="json")
    return {name: {key: values[name]} for name in FIELD_NAMES if values[name] not in (None, [])}


async def _log(
    connection: AsyncConnection,
    account: str,
    site: str,
    action: str,
    changes: Mapping[str, Mapping[str, object]],
) -> None:
    await connection.execute(
        _LOG,
        {
            "account": account,
            "site": site,
            "action": action,
            "changes": json.dumps(changes, ensure_ascii=False),
        },
    )


def _plain(row: RowMapping) -> dict[str, object]:
    """드라이버의 줄을 이름과 값의 사전으로 바꾼다(질의)."""
    return {str(key): value for key, value in row.items()}


async def _read(connection: AsyncConnection, name: str) -> Site | None:
    row = (await connection.execute(_READ, {"name": name})).mappings().first()
    return None if row is None else _site_of(_plain(row))


async def _issuer_holder(connection: AsyncConnection, name: str, issuer: str | None) -> str | None:
    """같은 발급자로 위젯 테스트 페이지에 담은 다른 사이트의 이름."""
    if issuer is None:
        return None
    found = await connection.execute(_ISSUER_HOLDER, {"name": name, "issuer": issuer})
    return found.scalar_one_or_none()


def _flagged(violations: Sequence[Violation], field: str) -> bool:
    """그 칸이 이미 검사에서 어긋났는가(질의). 어긋난 값은 다른 사이트를 찾는 질의에 보내지
    않는다. 데이터베이스가 받지 못하는 글(NUL 등)이면 그 질의가 500 이 되기 때문이다."""
    return any(line.field == f"{BODY}.{field}" for line in violations)


async def _issuer_violations(
    connection: AsyncConnection, name: str, checked: Checked
) -> list[Violation]:
    fields = checked.fields
    if _flagged(checked.violations, "issuer") or not fields.portal_enabled:
        return []
    holder = await _issuer_holder(connection, name, fields.issuer)
    return [] if holder is None else [violation("issuer", Reason.ISSUER_TAKEN, site=holder)]


async def _login_server_violations(
    connection: AsyncConnection, checked: Checked
) -> list[Violation]:
    """고른 로그인 서버가 없으면 거절 한 줄. 항목의 이름이 될 수 없는 글은 데이터베이스에 묻지
    않는다(NUL 등은 질의가 500 이 된다)."""
    name = checked.fields.login_server
    if name is None:
        return []
    if is_site_name(name):
        found = await connection.execute(_LOGIN_SERVER_EXISTS, {"name": name})
        if found.first() is not None:
            return []
    return [violation("login_server", Reason.UNKNOWN_LOGIN_SERVER)]


async def sites_using(connection: AsyncConnection, login_server: str) -> list[str]:
    """그 로그인 서버를 쓰는 사이트의 이름. 이름 차례다."""
    rows = await connection.execute(_USERS, {"name": login_server})
    return [str(name) for name in rows.scalars()]


async def lock_sites_using(
    connection: AsyncConnection, login_server: str
) -> list[Mapping[str, object]]:
    """그 로그인 서버를 쓰는 사이트의 줄을 이름 차례로 잠그고 읽는다. 이름을 바꾸기 **전**에
    불러, 바꾼 기록의 이전 값에 옛 이름이 남게 한다."""
    rows = (await connection.execute(_LOCK_USERS, {"name": login_server})).mappings().all()
    return [_plain(row) for row in rows]


def _renamed(address: str | None, template: str, old: str, new: str) -> str | None:
    """옛 이름으로 지은 주소와 글자가 같으면 새 이름의 주소이고, 아니면 그대로다."""
    if address != template.replace("{name}", old):
        return address
    return template.replace("{name}", new)


async def follow_rename(
    connection: AsyncConnection,
    account: str,
    locked: Sequence[Mapping[str, object]],
    new_name: str,
    addresses: AddressTemplates,
) -> None:
    """이름을 바꾼 로그인 서버를 쓰던 사이트를 고친다. `locked` 는 `lock_sites_using` 이 읽은
    줄이다. 주소가 바뀌지 않아도 모두 저장 번호가 오르고 바꾼 기록이 한 줄씩 남는다. 그 번호가
    그대로면, 옛 이름으로 다른 항목을 등록한 뒤 옛 화면의 저장이 지나가 사이트가 엉뚱한 로그인
    서버를 가리킨다."""
    for row in locked:
        before = _fields_of(row)
        old_name = before.login_server
        if old_name is None:
            raise RuntimeError("로그인 서버를 쓰지 않는 사이트를 고치려 했다")
        site = str(row["name"])
        after = before.model_copy(
            update={
                "login_server": new_name,
                "login_url": _renamed(before.login_url, addresses.login, old_name, new_name),
                "logout_url": _renamed(before.logout_url, addresses.logout, old_name, new_name),
            }
        )
        await connection.execute(
            _FOLLOW,
            {"name": site, "login_url": after.login_url, "logout_url": after.logout_url},
        )
        await _log(connection, account, site, "update", _changed(before, after))


class SiteStore:
    """운영자용 사이트 경로가 쓰는 읽기와 저장."""

    def __init__(self, database: WidgetAdminDatabase) -> None:
        self._database = database

    async def listing(self) -> Listing:
        """사이트 목록. 마지막으로 바꾼 때가 가까운 차례이고 기록이 없는 줄은 뒤에 이름 차례다.

        열림은 싣지 않는다(`null`). 위젯 테스트 페이지에 담은 줄의 열림을 물을 값(`SiteToCheck`)은
        같은 읽기에서 따로 돌려준다. 목록과 물음이 같은 값을 보게 하려는 것이다.
        """
        async with self._database.reading() as connection:
            rows = (await connection.execute(_LIST)).mappings().all()
        return Listing(
            sites=SiteList(
                sites=[
                    SiteSummary(
                        name=row["name"],
                        heading=row["heading"],
                        agent=row["agent"],
                        portal_enabled=row["portal_enabled"],
                        issuer=row["issuer"],
                        assurance=row["assurance"],
                        last_changed_at=row["changed_at"],
                        last_changed_by=row["account"],
                        portal_openness=None,
                    )
                    for row in rows
                ]
            ),
            to_check=[
                SiteToCheck(
                    name=row["name"],
                    issuer=row["issuer"],
                    assurance=row["assurance"],
                    login_server=row["login_server"],
                )
                for row in rows
                if row["portal_enabled"]
            ],
        )

    async def read(self, name: str) -> Site | None:
        """사이트 하나. 그 이름의 사이트가 없으면 `None`."""
        async with self._database.reading() as connection:
            return await _read(connection, name)

    async def create(self, account: str, name: str, checked: Checked) -> Site:
        """새 사이트를 등록한다. 값이 어긋나면 `RejectedValues` 이고 아무것도 쓰지 않는다."""

        async def work(connection: AsyncConnection) -> Site:
            return await self._create_in(connection, account, name, checked)

        return await self._saved(name, checked.fields, work)

    async def update(self, account: str, name: str, save_number: str, checked: Checked) -> Site:
        """사이트의 값을 통째로 바꾼다. 바뀐 항목이 없으면 아무것도 쓰지 않는다."""

        async def work(connection: AsyncConnection) -> Site:
            return await self._update_in(connection, account, name, save_number, checked)

        return await self._saved(name, checked.fields, work)

    async def delete(self, account: str, name: str, save_number: str) -> None:
        """사이트를 지운다. 바꾼 기록은 남는다."""
        async with self._database.transaction() as connection:
            row = await _locked(connection, name, save_number)
            await connection.execute(_DELETE, {"name": name})
            await _log(connection, account, name, "delete", _present(_fields_of(row), "before"))

    async def _saved(
        self,
        name: str,
        fields: SiteFields,
        work: Callable[[AsyncConnection], Awaitable[Site]],
    ) -> Site:
        """트랜잭션 하나로 저장한다. 제약에 걸렸으면 까닭을 422 로 바꾸고, 걸린 발급자의 주인이
        그사이 사라졌으면 처음부터 다시 시도한다."""
        for attempt in range(1, _ATTEMPTS + 1):
            try:
                async with self._database.transaction() as connection:
                    return await work(connection)
            except IntegrityError as error:
                await self._explain(error, name, fields)
                if attempt == _ATTEMPTS:
                    raise
        raise RuntimeError("저장을 시도하지 않았다")

    async def _create_in(
        self, connection: AsyncConnection, account: str, name: str, checked: Checked
    ) -> Site:
        found: list[Violation] = list(checked.violations)
        if not _flagged(checked.violations, "name"):
            taken = await connection.execute(_NAME_TAKEN, {"name": name})
            if taken.first() is not None:
                found.append(violation("name", Reason.NAME_TAKEN))
        found.extend(await _issuer_violations(connection, name, checked))
        found.extend(await _login_server_violations(connection, checked))
        if found:
            raise RejectedValues(found)
        values = checked.fields.model_dump(mode="json")
        await connection.execute(_INSERT, {"name": name, **values})
        await _log(connection, account, name, "create", _present(checked.fields, "after"))
        return await _stored(connection, name)

    async def _update_in(
        self,
        connection: AsyncConnection,
        account: str,
        name: str,
        save_number: str,
        checked: Checked,
    ) -> Site:
        row = await _locked(connection, name, save_number)
        found = [
            *checked.violations,
            *await _issuer_violations(connection, name, checked),
            *await _login_server_violations(connection, checked),
        ]
        if found:
            raise RejectedValues(found)
        changes = _changed(_fields_of(row), checked.fields)
        if changes:
            values = checked.fields.model_dump(mode="json")
            await connection.execute(_UPDATE, {"name": name, **values})
            await _log(connection, account, name, "update", changes)
        return await _stored(connection, name)

    async def _explain(self, error: IntegrityError, name: str, fields: SiteFields) -> None:
        """제약에 걸린 저장을 읽어 보는 검사가 거절했을 때와 같은 422 로 바꾼다.

        바꿀 수 없는 제약이면 원래 예외를 그대로 던진다. 발급자를 쥔 사이트가 그사이 사라졌으면
        돌아가서 저장을 다시 시도한다.
        """
        constraint = constraint_of(error)
        if constraint == _NAME_CONSTRAINT:
            raise RejectedValues([violation("name", Reason.NAME_TAKEN)]) from error
        if constraint == _LOGIN_SERVER_CONSTRAINT:
            unknown = violation("login_server", Reason.UNKNOWN_LOGIN_SERVER)
            raise RejectedValues([unknown]) from error
        if constraint != _ISSUER_CONSTRAINT:
            raise error
        async with self._database.reading() as connection:
            holder = await _issuer_holder(connection, name, fields.issuer)
        if holder is not None:
            raise RejectedValues([violation("issuer", Reason.ISSUER_TAKEN, site=holder)]) from error


async def _locked(connection: AsyncConnection, name: str, save_number: str) -> Mapping[str, object]:
    """줄을 잠그고 읽어 저장 번호를 견준다. 다른 저장이 끼지 못하게 하는 자리다."""
    row = (await connection.execute(_LOCK, {"name": name})).mappings().first()
    if row is None:
        raise SiteNotFound
    if str(row["save_number"]) != save_number:
        raise SaveNumberMismatch
    return _plain(row)


async def _stored(connection: AsyncConnection, name: str) -> Site:
    """같은 트랜잭션에서 방금 쓴 사이트를 "사이트 하나"의 답으로 읽는다."""
    site = await _read(connection, name)
    if site is None:
        raise SiteNotFound
    return site
