"""명세 Testing Decisions 의 "도구를 띄우는 이음매"를 로컬에서 잰다.

윈도 개발 PC 에는 PostgreSQL 도구가 없다. 명세는 시험에서 도구(`pg_dump`, `pg_restore`, `psql`)를
테스트 데이터베이스 컨테이너(`compose.test.yaml` 의 `agent-os-test-postgres`) 안에서
`docker exec -i` 로 부르기로 했다. 이 프로브는 그 길이 서는지 본다.

회차와 표지.
- dump: 파이썬 `subprocess` 가 `docker exec -i <컨테이너> pg_dump -Fc` 의 표준 출력을 바이트로
  받는다. 표지는 받은 바이트가 `PGDMP` 로 시작하고, 같은 바이트를 표준 입력으로 넣은
  `pg_restore -f /dev/null` 이 0 으로 끝나는 것이다.
- truncated(대조): 끝 40 바이트를 뗀 덤프를 같은 길로 넣으면 `pg_restore -f /dev/null` 이 0 이
  아니고 오류 글에 `end of file` 이 실린다. 표준 입력이 실제로 도구에 닿는다는 표지다(입력을
  버리고 0 으로 끝나는 해석과, 컨테이너에 닿지 못해 다른 까닭으로 실패하는 해석을 가른다).
- restore: `pg_restore -f -` 가 낸 SQL 앞에 `DROP SCHEMA public CASCADE; CREATE SCHEMA public;` 을
  붙여, 덤프에 없는 표 하나를 둔 다른 데이터베이스에 `psql --single-transaction -v ON_ERROR_STOP=1`
  로 넣는다. 표지는 `psql` 이 0 이고, 0x00~0xff 를 모두 든 bytea 행을 포함한 표의 md5 가 md5 꼴로
  읽혀 원본과 같으며, 덤프에 없던 표가 0 개인 것이다.
- port: 도구는 컨테이너 안에서 돌므로 호스트의 포트(25432)가 아니라 컨테이너 안의 포트(5432)로
  붙는다. TCP 와 `PGPASSWORD` 로 `-p 5432` 는 0, `-p 25432` 는 0 이 아니고 오류 글에 25432 가 실리는
  것이 표지다. 컨테이너 안의 localhost 접속은 인증 규칙이 trust 라 이 회차는 포트만 가르고
  비밀번호는 보지 않는다.

준비(데이터베이스 둘과 표 둘)가 실패하면 회차를 돌지 않고 종료 코드 2 다. 끝에 만든 데이터베이스를
지우지 못하면 회차의 결과와 상관없이 종료 코드 1 이다.

못 보는 것. CI 의 서비스 컨테이너(이름이 정해지지 않는다)에서 이 길이 서는지는 보지 않는다.
리눅스 셸에서 도는지도 보지 않는다(이 PC 의 Git Bash 와 윈도 파이썬에서 돌았다).

다시 돌리기: 저장소 루트에서
`uv run python .scratch/ops-backup-upgrade/probes/test_tool_seam/probe.py`. 테스트 컨테이너가 떠
있어야 한다(`docker compose -f compose.test.yaml up -d --wait`).
"""

from __future__ import annotations

import hashlib
import re
import secrets
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]
sys.path.insert(0, str(ROOT))

from tools.probe_kit import Rounds  # noqa: E402

CONTAINER = "agent-os-test-postgres"
USER = "agent_os"
PASSWORD = "agent_os"  # compose.test.yaml 의 시험 전용 값
MD5_HEX = re.compile(r"[0-9a-f]{32}")


def run(args: list[str], stdin: bytes | None = None) -> subprocess.CompletedProcess[bytes]:
    return subprocess.run(args, input=stdin, capture_output=True, timeout=120, check=False)


def exec_args(*tool: str, tcp_port: int | None = None) -> list[str]:
    head = ["docker", "exec", "-i"]
    if tcp_port is not None:
        head += ["-e", f"PGPASSWORD={PASSWORD}"]
    head.append(CONTAINER)
    tail = list(tool)
    if tcp_port is not None:
        tail += ["-h", "localhost", "-p", str(tcp_port)]
    return head + tail


def psql(db: str, sql: str) -> subprocess.CompletedProcess[bytes]:
    return run(exec_args("psql", "-U", USER, "-d", db, "-v", "ON_ERROR_STOP=1", "-At", "-c", sql))


def table_md5(db: str) -> str | None:
    """표 t 의 md5 를 돌려준다. 조회가 실패하거나 값이 md5 꼴이 아니면 None 이다.

    빈 값을 돌려주면 원본과 대상의 조회가 둘 다 실패했을 때 "같다"로 읽힌다.
    """
    done = psql(
        db, "SELECT md5(string_agg(id::text || ':' || encode(b, 'hex'), ',' ORDER BY id)) FROM t"
    )
    value = done.stdout.decode().strip()
    if done.returncode != 0 or MD5_HEX.fullmatch(value) is None:
        return None
    return value


def drop_databases(names: list[str]) -> list[str]:
    """만든 데이터베이스를 지우고, 지우지 못한 이름을 돌려준다."""
    left: list[str] = []
    for db in names:
        done = psql("agent_os", f"DROP DATABASE IF EXISTS {db}")
        if done.returncode != 0:
            print(f"{db} 를 지우지 못했다:", done.stderr.decode(errors="replace")[:300])
            left.append(db)
    return left


def prepare(source: str, target: str, created: list[str]) -> str | None:
    """데이터베이스 둘과 표 둘을 준비하고 원본 표의 md5 를 돌려준다. 실패하면 None 이다."""
    for db in (source, target):
        made = psql("agent_os", f"CREATE DATABASE {db}")
        if made.returncode != 0:
            print("데이터베이스를 만들지 못했다:", made.stderr.decode(errors="replace")[:300])
            return None
        created.append(db)
    filled = psql(
        source,
        "CREATE TABLE t (id int PRIMARY KEY, b bytea);"
        "INSERT INTO t SELECT g, decode(lpad(to_hex(g), 2, '0'), 'hex')"
        " FROM generate_series(0, 255) g;"
        "INSERT INTO t VALUES (1000, (SELECT string_agg("
        "decode(lpad(to_hex(g), 2, '0'), 'hex'), ''::bytea ORDER BY g)"
        " FROM generate_series(0, 255) g));",
    )
    if filled.returncode != 0:
        print("표를 채우지 못했다:", filled.stderr.decode(errors="replace")[:300])
        return None
    # 대상에는 덤프에 없는 표를 하나 둔다. 복원이 그것을 지우는지도 본다.
    stray = psql(target, "CREATE TABLE stray (x int); INSERT INTO stray VALUES (1);")
    if stray.returncode != 0:
        print("대상에 덤프에 없는 표를 두지 못했다:", stray.stderr.decode(errors="replace")[:300])
        return None
    source_md5 = table_md5(source)
    if source_md5 is None:
        print("원본 표의 md5 를 읽지 못했다")
    return source_md5


def measure(rounds: Rounds, source: str, target: str, source_md5: str) -> None:
    dump = b""
    with rounds.round("dump") as current:
        done = run(exec_args("pg_dump", "-U", USER, "-d", source, "-Fc"))
        dump = done.stdout
        check = run(exec_args("pg_restore", "-f", "/dev/null"), stdin=dump)
        print(
            f"dump: pg_dump {done.returncode}, {len(dump)} 바이트, 머리 {dump[:5]!r}, "
            f"sha256 {hashlib.sha256(dump).hexdigest()[:16]}, 끝까지 풀기 {check.returncode}"
        )
        current.mark(
            measured=done.returncode == 0 and dump.startswith(b"PGDMP") and check.returncode == 0,
            result=f"{len(dump)} 바이트, 끝까지 풀기 {check.returncode}",
        )

    with rounds.round("truncated") as current:
        cut = run(exec_args("pg_restore", "-f", "/dev/null"), stdin=dump[:-40])
        err = cut.stderr.decode(errors="replace").strip().splitlines()
        print(
            f"truncated: 끝 40 바이트를 뗀 덤프의 끝까지 풀기 {cut.returncode}, "
            f"{err[-1] if err else ''}"
        )
        current.mark(
            measured=dump.startswith(b"PGDMP")
            and cut.returncode != 0
            and any("end of file" in line for line in err),
            result=f"종료 코드 {cut.returncode}",
        )

    with rounds.round("restore") as current:
        sql = run(exec_args("pg_restore", "-f", "-"), stdin=dump)
        body = b"DROP SCHEMA public CASCADE;\nCREATE SCHEMA public;\n" + sql.stdout
        loaded = run(
            exec_args(
                "psql",
                "-U",
                USER,
                "-d",
                target,
                "--single-transaction",
                "-v",
                "ON_ERROR_STOP=1",
                "-q",
            ),
            stdin=body,
        )
        target_md5 = table_md5(target)
        counted = psql(target, "SELECT count(*) FROM pg_tables WHERE tablename = 'stray'")
        stray = counted.stdout.decode().strip() if counted.returncode == 0 else "읽지 못함"
        print(
            f"restore: pg_restore -f - {sql.returncode}, psql {loaded.returncode}, "
            f"대상 md5 {target_md5}, 덤프에 없던 표 {stray}개"
        )
        current.mark(
            measured=sql.returncode == 0
            and loaded.returncode == 0
            and target_md5 == source_md5
            and stray == "0",
            result=f"md5 같음 {target_md5 == source_md5}, 남은 표 {stray}",
        )

    with rounds.round("port") as current:
        inside = run(exec_args("pg_dump", "-U", USER, "-d", source, "-Fc", tcp_port=5432))
        outside = run(exec_args("pg_dump", "-U", USER, "-d", source, "-Fc", tcp_port=25432))
        out_err = outside.stderr.decode(errors="replace").strip().splitlines()
        print(
            f"port: 컨테이너 안 5432 {inside.returncode}({len(inside.stdout)} 바이트), "
            f"호스트 포트 25432 {outside.returncode}, {out_err[0] if out_err else ''}"
        )
        current.mark(
            measured=inside.returncode == 0
            and inside.stdout.startswith(b"PGDMP")
            and outside.returncode != 0
            and "25432" in outside.stderr.decode(errors="replace"),
            result=f"5432 {inside.returncode}, 25432 {outside.returncode}",
        )


def main() -> int:
    rounds = Rounds()
    tag = secrets.token_hex(4)
    source = f"seamprobe_{tag}_a"
    target = f"seamprobe_{tag}_b"
    created: list[str] = []
    prepared = False
    try:
        source_md5 = prepare(source, target, created)
        if source_md5 is not None:
            prepared = True
            print(f"원본 표 md5 {source_md5}")
            measure(rounds, source, target, source_md5)
    finally:
        left = drop_databases(created)
    if not prepared:
        return 2
    print(rounds.summary())
    if left:
        print("지우지 못한 데이터베이스:", ", ".join(left))
        return 1
    return rounds.exit_code()


if __name__ == "__main__":
    raise SystemExit(main())
