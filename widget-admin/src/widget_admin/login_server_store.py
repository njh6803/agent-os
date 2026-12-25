"""로그인 서버 항목을 읽고 저장하는 SQL(ADR 0070, 명세 portal-login-admin "저장 경로", "이름
바꾸기", "지우기", "바꾼 기록").

**항목과 그 항목을 쓰는 사이트의 이름과 마지막 바꾼 기록은 질의 하나로 읽는다.** 나눠 읽으면 그
사이의 저장이 서로 맞지 않는 짝을 만든다.

**고치기와 지우기는 줄을 잠그고(`SELECT … FOR UPDATE`) 저장 번호를 견준 뒤 쓴다.** 위젯 테스트
페이지의 서버를 기다리는 일은 이 트랜잭션 밖이다(경로가 한다). 그사이 다른 저장이 끝났으면 여기의
견주기가 거절하므로 덮지 않는다. 저장 번호는 항목만의 수열(`login_server_save_numbers`)에서 받는다.

**암호화한 글은 `client_secret_sealed` 칸에만 쓴다.** 바꾼 기록에는 비밀 값이 바뀌었다는 표시만
남기고, 읽어 온 글은 모델을 글로 찍어도 보이지 않게 한다. 데이터베이스의 제약 위반 글에는 줄의 값이
들 수 있어 예외의 글을 기록에 싣지 않는다(`errors` 가 클래스 이름만 싣는다).

**이름 바꾸기와 지우기는 항목의 줄을 잠근 다음 그 항목을 쓰는 사이트를 본다.** 이름 바꾸기는 쓰는
사이트의 줄을 이름 차례로 잠그고, 항목의 이름을 바꾼 뒤(외래 키가 사이트의 값을 따라 바꾼다)
사이트의 주소와 저장 번호와 기록을 고친다(`site_store.follow_rename`). 지우기는 쓰는 사이트가
있으면 `in_use` 로 거절한다.

**바꾼 기록은 저장과 같은 트랜잭션에서 남긴다.** 계정 이름은 로그인 확인이 Agent OS 에서 받은
것이다.
"""

from __future__ import annotations

import json
from collections.abc import Mapping
from dataclasses import dataclass, field
from datetime import datetime

from sqlalchemy import RowMapping, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncConnection

from widget_admin.database import WidgetAdminDatabase, constraint_of
from widget_admin.errors import Reason, RejectedValues
from widget_admin.login_server_models import LoginServerFields
from widget_admin.login_server_rules import rejection, used_by
from widget_admin.portal_check import AddressTemplates
from widget_admin.site_store import (
    SaveNumberMismatch,
    follow_rename,
    lock_sites_using,
    sites_using,
)

FIELD_NAMES: tuple[str, ...] = tuple(LoginServerFields.model_fields)
_FIELD_LIST = ", ".join(FIELD_NAMES)
_ASSIGNMENTS = ", ".join(f"{name} = :{name}" for name in FIELD_NAMES)

# 제약 이름. 마이그레이션 0003 이 정한 이름이다.
_NAME_CONSTRAINT = "login_servers_pkey"

# 비밀 값은 값 대신 바뀌었다는 표시만 남긴다. 암호화한 글도 남기지 않는다.
_SECRET_CHANGED: Mapping[str, object] = {"changed": True}

_SELECT = (
    f"SELECT {', '.join(f'l.{name}' for name in FIELD_NAMES)}, "
    "l.client_secret_sealed, l.save_number, "
    "ARRAY(SELECT s.name FROM sites s WHERE s.login_server = l.name "
    'ORDER BY s.name COLLATE "C") AS sites, c.changed_at, c.account '
    "FROM login_servers l "
    "LEFT JOIN LATERAL (SELECT changed_at, account FROM login_server_changes "
    "WHERE login_server = l.name ORDER BY id DESC LIMIT 1) c ON true"
)
_LIST = text(f'{_SELECT} ORDER BY l.name COLLATE "C"')
_READ = text(f"{_SELECT} WHERE l.name = :name")
_NAME_TAKEN = text("SELECT 1 FROM login_servers WHERE name = :name")
_INSERT = text(
    f"INSERT INTO login_servers ({_FIELD_LIST}, client_secret_sealed) "
    f"VALUES ({', '.join(f':{name}' for name in FIELD_NAMES)}, :client_secret_sealed)"
)
_LOCK = text(f"SELECT {_FIELD_LIST}, save_number FROM login_servers WHERE name = :name FOR UPDATE")
# 비밀 값을 비운 저장은 `NULL` 을 주어 저장해 둔 글을 그대로 둔다. `name` 은 새 이름이라 고칠 줄은
# `stored_name` 으로 찾는다.
_UPDATE = text(
    f"UPDATE login_servers SET {_ASSIGNMENTS}, "
    "client_secret_sealed = COALESCE(CAST(:client_secret_sealed AS text), client_secret_sealed), "
    "save_number = nextval('login_server_save_numbers') WHERE name = :stored_name"
)
_DELETE = text("DELETE FROM login_servers WHERE name = :name")
_LOG = text(
    "INSERT INTO login_server_changes (account, login_server, action, changes) "
    "VALUES (:account, :login_server, :action, CAST(:changes AS jsonb))"
)


class LoginServerNotFound(Exception):
    """그 이름의 로그인 서버가 없다."""


@dataclass(frozen=True)
class StoredLoginServer:
    """표에서 읽은 항목 하나. 비밀 값의 상태는 위젯 테스트 페이지의 서버에 물어야 안다."""

    fields: LoginServerFields
    client_secret_sealed: str = field(repr=False)
    sites: list[str]
    save_number: str
    last_changed_at: datetime | None
    last_changed_by: str | None


def _fields_of(row: Mapping[str, object]) -> LoginServerFields:
    return LoginServerFields.model_validate({name: row[name] for name in FIELD_NAMES})


def _stored_of(row: RowMapping) -> StoredLoginServer:
    values: Mapping[str, object] = {str(key): value for key, value in row.items()}
    changed_at, account = values["changed_at"], values["account"]
    return StoredLoginServer(
        fields=_fields_of(values),
        client_secret_sealed=str(values["client_secret_sealed"]),
        sites=row["sites"],
        save_number=str(values["save_number"]),
        last_changed_at=changed_at if isinstance(changed_at, datetime) else None,
        last_changed_by=account if isinstance(account, str) else None,
    )


def _present(fields: LoginServerFields, key: str) -> dict[str, Mapping[str, object]]:
    """값이 있는 칸을 모두 `key`(`before` 나 `after`) 아래에 싣는다(등록과 지움의 기록). 이름은
    기록의 열에 있다."""
    values = fields.model_dump(mode="json")
    return {
        name: {key: values[name]}
        for name in FIELD_NAMES
        if name != "name" and values[name] not in (None, [])
    }


def _changed(
    before: LoginServerFields, after: LoginServerFields
) -> dict[str, Mapping[str, object]]:
    """바뀐 칸마다의 이전 값과 새 값(고침의 기록). 이름을 바꾸면 이전 이름이 여기에 남는다."""
    old, new = before.model_dump(mode="json"), after.model_dump(mode="json")
    return {
        name: {"before": old[name], "after": new[name]}
        for name in FIELD_NAMES
        if old[name] != new[name]
    }


async def _log(
    connection: AsyncConnection,
    account: str,
    login_server: str,
    action: str,
    changes: Mapping[str, Mapping[str, object]],
) -> None:
    await connection.execute(
        _LOG,
        {
            "account": account,
            "login_server": login_server,
            "action": action,
            "changes": json.dumps(changes, ensure_ascii=False),
        },
    )


async def _locked(connection: AsyncConnection, name: str, save_number: str) -> LoginServerFields:
    """줄을 잠그고 읽은 칸. 다른 저장이 끼지 못하게 하는 자리다. 줄이 없으면 `LoginServerNotFound`,
    저장 번호가 다르면 `SaveNumberMismatch`."""
    row = (await connection.execute(_LOCK, {"name": name})).mappings().first()
    if row is None:
        raise LoginServerNotFound
    if str(row["save_number"]) != save_number:
        raise SaveNumberMismatch
    return _fields_of({str(key): value for key, value in row.items()})


async def _write(
    connection: AsyncConnection,
    account: str,
    before: LoginServerFields,
    after: LoginServerFields,
    client_secret_sealed: str | None,
) -> None:
    """잠근 줄에 고친 값을 쓰고 기록을 남긴다. 바뀐 것이 없으면 둘 다 하지 않는다."""
    changes = _changed(before, after)
    if client_secret_sealed is not None:
        changes["client_secret"] = _SECRET_CHANGED
    if not changes:
        return
    await connection.execute(
        _UPDATE,
        {
            **after.model_dump(mode="json"),
            "client_secret_sealed": client_secret_sealed,
            "stored_name": before.name,
        },
    )
    await _log(connection, account, after.name, "update", changes)


async def _apply(
    connection: AsyncConnection,
    account: str,
    before: LoginServerFields,
    after: LoginServerFields,
    client_secret_sealed: str | None,
    addresses: AddressTemplates | None,
) -> None:
    """잠근 항목에 고친 값을 쓴다. 이름을 바꾸면 쓰는 사이트의 줄을 먼저 잠그고, 항목을 고친 뒤
    사이트의 주소와 저장 번호와 기록을 고친다. 순서를 바꾸면 사이트의 이전 값에 옛 이름이 남지
    않는다."""
    if after.name == before.name:
        await _write(connection, account, before, after, client_secret_sealed)
        return
    if addresses is None:
        raise RuntimeError("주소의 틀 없이 이름을 바꾸려 했다")
    users = await lock_sites_using(connection, before.name)
    await _write(connection, account, before, after, client_secret_sealed)
    await follow_rename(connection, account, users, after.name, addresses)


async def _stored(connection: AsyncConnection, name: str) -> StoredLoginServer:
    """같은 트랜잭션에서 방금 쓴 항목을 읽는다."""
    row = (await connection.execute(_READ, {"name": name})).mappings().one()
    return _stored_of(row)


def _taken(error: IntegrityError) -> RejectedValues:
    """이름의 제약에 걸린 저장을 읽어 보는 검사가 거절했을 때와 같은 422 로 바꾼다. 다른 제약이면
    원래 예외를 그대로 던진다."""
    if constraint_of(error) != _NAME_CONSTRAINT:
        raise error
    return RejectedValues([rejection("name", Reason.NAME_TAKEN)])


class LoginServerStore:
    """운영자용 로그인 서버 경로가 쓰는 읽기와 저장."""

    def __init__(self, database: WidgetAdminDatabase) -> None:
        self._database = database

    async def listing(self) -> list[StoredLoginServer]:
        """항목 전부. 이름 차례다."""
        async with self._database.reading() as connection:
            rows = (await connection.execute(_LIST)).mappings().all()
        return [_stored_of(row) for row in rows]

    async def read(self, name: str) -> StoredLoginServer | None:
        """항목 하나. 그 이름의 항목이 없으면 `None`."""
        async with self._database.reading() as connection:
            row = (await connection.execute(_READ, {"name": name})).mappings().first()
        return None if row is None else _stored_of(row)

    async def name_taken(self, name: str) -> bool:
        async with self._database.reading() as connection:
            return (await connection.execute(_NAME_TAKEN, {"name": name})).first() is not None

    async def create(
        self, account: str, fields: LoginServerFields, client_secret_sealed: str
    ) -> StoredLoginServer:
        """새 항목을 등록한다. 그사이 같은 이름이 등록됐으면 `RejectedValues` 다."""
        values = fields.model_dump(mode="json")
        try:
            async with self._database.transaction() as connection:
                await connection.execute(
                    _INSERT, {**values, "client_secret_sealed": client_secret_sealed}
                )
                changes = {**_present(fields, "after"), "client_secret": _SECRET_CHANGED}
                await _log(connection, account, fields.name, "create", changes)
                return await _stored(connection, fields.name)
        except IntegrityError as error:
            raise _taken(error) from error

    async def update(
        self,
        account: str,
        name: str,
        save_number: str,
        fields: LoginServerFields,
        client_secret_sealed: str | None,
        addresses: AddressTemplates | None,
    ) -> StoredLoginServer:
        """항목의 값을 통째로 바꾼다. `name` 은 지금 이름이고 `fields.name` 이 다르면 이름 바꾸기다.

        이름을 바꾸면 `addresses`(등록할 주소의 틀)가 있어야 하고, 그 항목을 쓰는 사이트를 함께
        고친다. `client_secret_sealed` 가 `None` 이면 저장해 둔 글을 그대로 둔다. 바뀐 칸이 없으면
        아무것도 쓰지 않는다. 글을 주면 저장해 둔 값과 같은 비밀 값이어도 바뀐 저장이다. 그 이름의
        줄이 없으면 `LoginServerNotFound`, 저장 번호가 다르면 `SaveNumberMismatch`, 새 이름이 그사이
        쓰였으면 `RejectedValues` 다.
        """
        try:
            async with self._database.transaction() as connection:
                before = await _locked(connection, name, save_number)
                await _apply(connection, account, before, fields, client_secret_sealed, addresses)
                return await _stored(connection, fields.name)
        except IntegrityError as error:
            raise _taken(error) from error

    async def delete(self, account: str, name: str, save_number: str) -> None:
        """항목을 지운다. 암호화한 글도 함께 없어지고 바꾼 기록은 남는다. 그 이름의 줄이 없으면
        `LoginServerNotFound`, 저장 번호가 다르면 `SaveNumberMismatch`, 쓰는 사이트가 있으면
        `RejectedValues` 다."""
        async with self._database.transaction() as connection:
            before = await _locked(connection, name, save_number)
            users = await sites_using(connection, name)
            if users:
                raise RejectedValues([used_by(site) for site in users])
            await connection.execute(_DELETE, {"name": name})
            await _log(connection, account, name, "delete", _present(before, "before"))
