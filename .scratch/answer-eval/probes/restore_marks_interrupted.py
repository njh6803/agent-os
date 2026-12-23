"""복원 명령이 데이터베이스를 채우는 트랜잭션의 끝에서 끝나지 않은 평가를 '중단됨'으로 바꾸는 길이
서는지 잰다(answer-eval 명세의 근거. ADR 0069 결정 "배포"의 "복원 뒤에는 …").

    docker compose -f compose.test.yaml up -d --wait
    uv run python .scratch/answer-eval/probes/restore_marks_interrupted.py

하는 일. 테스트 컨테이너에 데이터베이스를 하나 만들어 제품의 마이그레이션을 올리고, 평가 표를 흉내
낸 표(`public.probe_evaluations`)에 상태 넷(running, queued, finished, stopped)을 넣는다. 그것을
저장소의 `LocalBackups.create` 로 백업한 뒤, 사례마다 상태를 다른 값으로 어지럽히고
`restore_database` 로 복원한다. 도구(`pg_dump`, `pg_restore`, `psql`)는 백업 시험과 같은
이음매(`tests/backup_tools.py`)로 컨테이너 안에서 부른다. 바꾸는 문장은 지금 코드가 `pg_restore` 의
출력 뒤, 닫는 줄(`\\endif`) 앞에 쓰는 자리에 끼운다(모듈 상수 `_COMPLETE_SQL` 을 바꿔 끼운다).

주소와 컨테이너. 데이터베이스를 만드는 주소(`AGENT_OS_TEST_DATABASE_URL`)와 도구를 부르는 컨테이너
이름(`AGENT_OS_TEST_POSTGRES_CONTAINER`)을 시험처럼 환경 변수에서 읽고, 없으면 테스트 컨테이너를
쓴다. 다른 컨테이너에서 돌리려면 둘을 함께 준다. 하나만 주면 둘이 서로 다른 서버를 가리킨다.

사례 여섯.

- 지금의 복원(대조): 아무것도 끼우지 않는다. `running` 과 `queued` 가 그대로 돌아온다.
- 문장을 끼운 복원: 그 둘만 `interrupted` 가 되고 나머지 둘은 그대로다.
- 스키마 이름을 뺀 문장: `pg_dump` 의 출력이 `search_path` 를 비우므로 `to_regclass` 가 표를 찾지
  못하고 조용히 건너뛰는지 본다.
- 표가 없는 옛 백업: 표를 지운 데이터베이스의 백업을 복원해도 실패하지 않는지 본다.
- 문장이 실패하는 복원: 복원 전체가 되돌려지는지 본다(어지럽힌 값이 남는다).
- 판이 다른 표: 상태 칸이 없는 표에서도 되돌려지는지가 아니라 실패로 드러나는지 본다.

표지. 사례마다 복원 직전의 상태가 백업의 것과 다르다는 것(어지럽힌 값)을 먼저 본다. 복원이 성공한
사례는 어지럽힌 값이 사라졌는지, 실패한 사례는 `psql` 이 낸 글에 기대한 오류가 있는지를 함께 본다.

못 보는 것. 복원 명령(`backup restore`)의 묻기와 폴더 풀기는 지나지 않는다. 표의 이름과 칸은
흉내다. 명령을 `kill -9` 로 끊는 경우는 재지 않는다(그때 `\\endif` 가 오지 않아 되돌려지는 것은
`tests/test_backup_restore_command.py` 가 본다).
"""

from __future__ import annotations

import asyncio
import io
import json
import os
import sys
import tempfile
from collections.abc import Awaitable, Callable
from pathlib import Path

from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine
from sqlalchemy.pool import NullPool

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
sys.path.insert(0, str(REPO))

from tests.backup_tools import tooling_for  # noqa: E402  저장소 루트를 경로에 넣은 뒤 가져온다
from tools.database_for_tests import (  # noqa: E402
    ScopedDatabase,
    create_database,
    drop_database,
    make_name,
    resolve_address,
    server_problem,
)
from tools.probe_kit import Rounds, Slot  # noqa: E402

from agent_os.adapters import backups  # noqa: E402
from agent_os.adapters.backups import LocalBackups, StepResult  # noqa: E402
from agent_os.adapters.postgres.database import PostgresDatabase, parse_database_url  # noqa: E402

PLAIN = backups._COMPLETE_SQL
ROWS = {"a": "running", "b": "queued", "c": "finished", "d": "stopped"}
MESSED = dict.fromkeys(ROWS, "messed")
AFTER = {"a": "interrupted", "b": "interrupted", "c": "finished", "d": "stopped"}


def statement(table: str, column: str = "status", value: str = "interrupted") -> bytes:
    return (
        f"\nDO $probe$ BEGIN IF to_regclass('{table}') IS NOT NULL THEN "
        f"UPDATE {table} SET {column} = '{value}' WHERE {column} IN ('running', 'queued'); "
        "END IF; END $probe$;\n"
    ).encode()


async def execute(database: ScopedDatabase, *statements: str) -> None:
    engine = create_async_engine(
        database.address.with_database(database.name),
        poolclass=NullPool,
        isolation_level="AUTOCOMMIT",
    )
    try:
        async with engine.connect() as connection:
            for each in statements:
                await connection.execute(text(each))
    finally:
        await engine.dispose()


async def states(database: ScopedDatabase) -> dict[str, str] | None:
    """표의 상태. 표가 없으면 `None` 이다."""
    engine = create_async_engine(database.address.with_database(database.name), poolclass=NullPool)
    try:
        async with engine.connect() as connection:
            found = await connection.execute(text("SELECT to_regclass('public.probe_evaluations')"))
            if found.scalar_one() is None:
                return None
            rows = await connection.execute(
                text("SELECT id, status FROM public.probe_evaluations ORDER BY id")
            )
            return {str(row[0]): str(row[1]) for row in rows}
    finally:
        await engine.dispose()


async def migrate(database: ScopedDatabase) -> None:
    url = parse_database_url(database.text())
    if url is None:
        raise RuntimeError("주소를 읽지 못했다")
    product = PostgresDatabase(url, notice=lambda message: None)
    try:
        result = await product.migrate()
    finally:
        await product.close()
    if not result.ok:
        raise RuntimeError(result.message)


def volume_for(database: ScopedDatabase, folder: Path) -> LocalBackups:
    tooling = tooling_for(database)
    return LocalBackups(
        folder,
        tool_prefix=tooling.prefix,
        connection=tooling.connection,
        tool_error_lines=lambda raw: raw.splitlines(),
    )


def back_up(database: ScopedDatabase, root: Path, name: str) -> None:
    volume = volume_for(database, root / "backups")
    volume.prepare()
    for folder in ("plugins", "traces"):
        (root / folder).mkdir(exist_ok=True)
    outcome = volume.create(
        name,
        make_manifest=lambda revision: json.dumps({"revision": revision}).encode(),
        make_finished=lambda: b"{}",
        plugins_root=root / "plugins",
        traces=root / "traces",
    )
    if outcome.step is not None:
        raise RuntimeError(f"백업이 {outcome.step} 에서 실패했다: {outcome.tool_error}")


def restore(database: ScopedDatabase, root: Path, name: str, extra: bytes | None) -> StepResult:
    backups._COMPLETE_SQL = PLAIN if extra is None else extra + PLAIN
    try:
        return volume_for(database, root / "backups").restore_database(name)
    finally:
        backups._COMPLETE_SQL = PLAIN


def last_error(result: StepResult) -> str:
    lines = [line for line in result.tool_error.splitlines() if "ERROR" in line]
    return lines[0].split("ERROR:")[-1].strip() if lines else "(오류 글 없음)"


async def mess_up(database: ScopedDatabase) -> bool:
    await execute(database, "UPDATE public.probe_evaluations SET status = 'messed'")
    return await states(database) == MESSED


type Case = Callable[[Slot, ScopedDatabase, Path], Awaitable[None]]


def succeeding(extra: bytes | None) -> Case:
    async def run(slot: Slot, database: ScopedDatabase, root: Path) -> None:
        messed = await mess_up(database)
        result = await asyncio.to_thread(restore, database, root, "full", extra)
        after = await states(database)
        print(f"  복원 {'성공' if result.ok else '실패: ' + last_error(result)}, 상태 {after}")
        names = {"바뀌었다": AFTER, "그대로 돌아왔다": ROWS}
        found = [label for label, want in names.items() if after == want]
        slot.mark(
            measured=messed and result.ok and after != MESSED,
            result=found[0] if found else f"그 밖 {after}",
        )

    return run


def failing(extra: bytes, expected: str) -> Case:
    async def run(slot: Slot, database: ScopedDatabase, root: Path) -> None:
        messed = await mess_up(database)
        result = await asyncio.to_thread(restore, database, root, "full", extra)
        after, error = await states(database), last_error(result)
        print(f"  복원 {'성공' if result.ok else '실패'}: {error}, 상태 {after}")
        kept = "복원 전 그대로" if after == MESSED else f"달라졌다 {after}"
        slot.mark(measured=messed and not result.ok and expected in error, result=f"실패, {kept}")

    return run


async def without_table(slot: Slot, database: ScopedDatabase, root: Path) -> None:
    await execute(database, "DROP TABLE public.probe_evaluations")
    await asyncio.to_thread(back_up, database, root, "old")
    await execute(database, "CREATE TABLE public.probe_leftover (id text)")
    result = await asyncio.to_thread(
        restore, database, root, "old", statement("public.probe_evaluations")
    )
    leftover = True
    engine = create_async_engine(database.address.with_database(database.name), poolclass=NullPool)
    try:
        async with engine.connect() as connection:
            found = await connection.execute(text("SELECT to_regclass('public.probe_leftover')"))
            leftover = found.scalar_one() is not None
            version = await connection.execute(text("SELECT version_num FROM alembic_version"))
            revision = str(version.scalar_one())
    finally:
        await engine.dispose()
    print(f"  복원 {'성공' if result.ok else '실패: ' + last_error(result)}, 표의 판 {revision}")
    slot.mark(
        measured=await states(database) is None and not leftover,
        result="표 없이도 성공" if result.ok else "실패",
    )


async def run_all() -> int:
    address = resolve_address(os.environ)
    problem = await server_problem(address)
    if problem is not None:
        print(problem)
        return 1
    database = ScopedDatabase(address=address, name=make_name("answer_eval", "test"))
    await create_database(address, database.name)
    rounds = Rounds()
    try:
        await migrate(database)
        await execute(
            database,
            "CREATE TABLE public.probe_evaluations (id text PRIMARY KEY, status text NOT NULL "
            "CHECK (status IN ('running', 'queued', 'finished', 'stopped', 'interrupted', "
            "'messed')))",
            *(
                f"INSERT INTO public.probe_evaluations VALUES ('{k}', '{v}')"
                for k, v in ROWS.items()
            ),
        )
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            await asyncio.to_thread(back_up, database, root, "full")
            table = "public.probe_evaluations"
            cases: list[tuple[str, Case]] = [
                ("지금의 복원(대조)", succeeding(None)),
                ("문장을 끼운 복원", succeeding(statement(table))),
                ("스키마 이름을 뺀 문장", succeeding(statement("probe_evaluations"))),
                (
                    "문장이 실패하는 복원",
                    failing(statement(table, value="unknown"), "check constraint"),
                ),
                ("상태 칸이 없는 표", failing(statement(table, column="state"), "does not exist")),
                ("표가 없는 옛 백업", without_table),
            ]
            for label, case in cases:
                print(label)
                with rounds.round(label) as slot:
                    await case(slot, database, root)
    finally:
        await drop_database(address, database.name)
    print(rounds.summary())
    return rounds.exit_code()


def main() -> int:
    if isinstance(sys.stdout, io.TextIOWrapper):
        sys.stdout.reconfigure(encoding="utf-8")
    return asyncio.run(run_all())


if __name__ == "__main__":
    raise SystemExit(main())
