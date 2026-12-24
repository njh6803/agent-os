"""로그인 서버 항목을 읽고 저장하는 SQL(ADR 0070, 명세 portal-login-admin "저장 경로", "바꾼 기록").

**항목과 그 항목을 쓰는 사이트의 이름과 마지막 바꾼 기록은 질의 하나로 읽는다.** 나눠 읽으면 그
사이의 저장이 서로 맞지 않는 짝을 만든다.

**암호화한 글은 `client_secret_sealed` 칸에만 쓴다.** 바꾼 기록에는 비밀 값이 바뀌었다는 표시만
남기고, 읽어 온 글은 모델을 글로 찍어도 보이지 않게 한다. 데이터베이스의 제약 위반 글에는 줄의 값이
들 수 있어 예외의 글을 기록에 싣지 않는다(`errors` 가 클래스 이름만 싣는다).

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

from widget_admin.database import WidgetAdminDatabase, constraint_of
from widget_admin.errors import Reason, RejectedValues
from widget_admin.login_server_models import LoginServerFields
from widget_admin.login_server_rules import rejection

FIELD_NAMES: tuple[str, ...] = tuple(LoginServerFields.model_fields)
_FIELD_LIST = ", ".join(FIELD_NAMES)

# 제약 이름. 마이그레이션 0003 이 정한 이름이다.
_NAME_CONSTRAINT = "login_servers_pkey"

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
_LOG = text(
    "INSERT INTO login_server_changes (account, login_server, action, changes) "
    "VALUES (:account, :login_server, :action, CAST(:changes AS jsonb))"
)


@dataclass(frozen=True)
class StoredLoginServer:
    """표에서 읽은 항목 하나. 비밀 값의 상태는 위젯 테스트 페이지의 서버에 물어야 안다."""

    fields: LoginServerFields
    client_secret_sealed: str = field(repr=False)
    sites: list[str]
    save_number: str
    last_changed_at: datetime | None
    last_changed_by: str | None


def _stored_of(row: RowMapping) -> StoredLoginServer:
    values: Mapping[str, object] = {str(key): value for key, value in row.items()}
    changed_at, account = values["changed_at"], values["account"]
    return StoredLoginServer(
        fields=LoginServerFields.model_validate({name: values[name] for name in FIELD_NAMES}),
        client_secret_sealed=str(values["client_secret_sealed"]),
        sites=row["sites"],
        save_number=str(values["save_number"]),
        last_changed_at=changed_at if isinstance(changed_at, datetime) else None,
        last_changed_by=account if isinstance(account, str) else None,
    )


def _registered(fields: LoginServerFields) -> dict[str, dict[str, object]]:
    """등록의 바꾼 기록. 값이 있는 칸의 새 값과, 비밀 값이 바뀌었다는 표시다. 이름은 기록의 열에
    있다."""
    values = fields.model_dump(mode="json")
    changes: dict[str, dict[str, object]] = {
        name: {"after": values[name]}
        for name in FIELD_NAMES
        if name != "name" and values[name] not in (None, [])
    }
    return {**changes, "client_secret": {"changed": True}}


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
                await connection.execute(
                    _LOG,
                    {
                        "account": account,
                        "login_server": fields.name,
                        "action": "create",
                        "changes": json.dumps(_registered(fields), ensure_ascii=False),
                    },
                )
                row = (await connection.execute(_READ, {"name": fields.name})).mappings().one()
                return _stored_of(row)
        except IntegrityError as error:
            if constraint_of(error) != _NAME_CONSTRAINT:
                raise
            raise RejectedValues([rejection("name", Reason.NAME_TAKEN)]) from error
