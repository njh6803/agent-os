"""첫 자동 보고서(answer-eval 티켓 05)를 낸다. 단독 배포의 compose 와 문서 검색 서버(rag-engine)의
compose 를 이 PC 에 띄우고, 공개 문서를 올려 색인하고, 관리 API 로 `public-docs.jsonl` 을 올려 평가
한 바퀴를 돌린 뒤 숫자를 보고서 파일로 적는다.

    uv run python .scratch/answer-eval/probes/first_report/drive.py <단계> \
        --work <저장소 밖의 빈 폴더> --rag <rag-engine 폴더> \
        --env-file <.env> --models <임베딩 모델 폴더>

단계는 차례대로 prepare, build, rag-up, ingest, os-up, evaluate, watch, collect, report, down 이다.
`os-down` 은 agent-os 만 내려, 색인을 남긴 채 os-up 부터 평가를 다시 돌린다.
`run <run_id>` 는 실행 하나의 기록을 `--work` 에 내려받는다(읽는 규칙을 손으로 확인할 때 쓴다).

`--work` 에는 데이터베이스 비밀번호, 운영자 비밀번호, 검색 서버 토큰이 생기므로 저장소 밖에 둔다.
`--env-file` 은 열지 않고 compose 에 경로로만 넘긴다. compose 는 거기서 `ANTHROPIC_API_KEY` 하나를
serve 와 worker 에 넣는다. 띄우는 compose 프로젝트는 `ae05-agent-os` 와 `ae05-rag` 둘이고 `down` 은
이 둘의 컨테이너와 볼륨만 지운다. 실제 모델을 부른다(한 바퀴 0.43달러 안팎, 어림).
"""

from __future__ import annotations

import argparse
import json
import os
import secrets
import shutil
import subprocess
import sys
import time
from datetime import datetime
from pathlib import Path

import httpx
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa

REPO = Path(__file__).resolve().parents[4]
sys.path.insert(0, str(REPO))

from tools.probe_kit import Rounds  # noqa: E402

OS_VERSION = "0.1.0-rc.999"
OS_NAMESPACE = "agent-os-ae05"
RAG_VERSION = "0.1.0-rc.6"
RAG_NAMESPACE = "njh6803"
OS_URL = "http://127.0.0.1:18000"
RAG_URL = "http://127.0.0.1:18100"
NETWORK = "ae05-agent-rag"
MODEL = "claude-haiku-5-5"
SET_NAME = "public-docs"
ITEMS = 155
INDEX_LIMIT_SECONDS = 7200

OS_OVERRIDE = """\
services:
  serve:
    env_file: !override [deploy.env]
    environment:
      ANTHROPIC_API_KEY: ${ANTHROPIC_API_KEY:?}
    ports: ["127.0.0.1:18000:8000"]
    networks: {default: {}, agent-rag: {}}
  worker:
    env_file: !override [deploy.env]
    environment:
      ANTHROPIC_API_KEY: ${ANTHROPIC_API_KEY:?}
    networks: {default: {}, agent-rag: {}}
networks:
  agent-rag:
    external: true
    name: %NETWORK%
"""

RAG_OVERRIDE = """\
services:
  migrate:
    env_file: !override [deploy.env]
  server:
    env_file: !override [deploy.env]
    ports: ["127.0.0.1:18100:8000"]
    networks:
      default: {}
      agent-rag: {aliases: [rag-engine]}
  worker:
    env_file: !override [deploy.env]
  embedding:
    volumes: !override ["%MODELS%:/data"]
networks:
  agent-rag:
    external: true
    name: %NETWORK%
"""


class Deployment:
    """`--work` 아래의 두 compose 프로젝트와 결과 폴더."""

    def __init__(self, work: Path, rag: Path, env_file: Path, models: Path) -> None:
        self.work = work
        self.rag_repo = rag
        self.env_file = env_file
        self.models = models
        self.os_dir = work / "agent-os"
        self.rag_dir = work / "rag-engine"
        self.out = work / "out"

    def os_compose(self, *args: str, stdin: str | None = None, timeout: int = 900) -> str:
        base = ["docker", "compose", "-p", "ae05-agent-os", "--project-directory", str(self.os_dir)]
        base += ["--env-file", str(self.env_file), "--env-file", str(self.os_dir / "deploy.env")]
        base += ["-f", str(self.os_dir / "compose.yaml"), "-f", str(self.os_dir / "override.yaml")]
        return run([*base, *args], stdin=stdin, timeout=timeout)

    def rag_compose(self, *args: str, timeout: int = 900) -> str:
        base = ["docker", "compose", "-p", "ae05-rag", "--project-directory", str(self.rag_dir)]
        base += ["--env-file", str(self.rag_dir / "deploy.env")]
        base += ["-f", str(self.rag_dir / "compose.yaml")]
        base += ["-f", str(self.rag_dir / "override.yaml")]
        return run([*base, *args], timeout=timeout)


def run(args: list[str], *, stdin: str | None = None, timeout: int = 3600) -> str:
    done = subprocess.run(
        args,
        input=stdin,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=timeout,
    )
    if done.returncode != 0:
        sys.exit(f"실패({done.returncode}): {' '.join(args[:6])} ...\n{done.stderr[-3000:]}")
    return done.stdout


def write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8", newline="\n")


def write_secret(path: Path, text: str) -> None:
    """비밀이 든 파일은 처음부터 소유자만 읽게 만든다. 윈도에서는 이 권한이 걸리지 않고 사용자
    폴더의 ACL 이 지킨다."""
    path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    path.unlink(missing_ok=True)
    handle = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(handle, "w", encoding="utf-8", newline="\n") as file:
        file.write(text)


def read_json(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def prepare(deployment: Deployment) -> None:
    deployment.work.mkdir(parents=True, exist_ok=True, mode=0o700)
    shutil.copytree(REPO / "deploy/standalone", deployment.os_dir, dirs_exist_ok=True)
    public = rsa.generate_private_key(public_exponent=65537, key_size=3072).public_key()
    pem = public.public_bytes(
        serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo
    ).decode()
    sites = deployment.os_dir / "site" / "sites.toml"
    body = sites.read_text(encoding="utf-8")
    start = body.index("-----BEGIN PUBLIC KEY-----")
    end = body.index("-----END PUBLIC KEY-----") + len("-----END PUBLIC KEY-----\n")
    write(sites, body[:start] + pem + body[end:])
    write(deployment.os_dir / "override.yaml", OS_OVERRIDE.replace("%NETWORK%", NETWORK))
    write_secret(
        deployment.os_dir / "deploy.env",
        f"AGENT_OS_VERSION={OS_VERSION}\nAGENT_OS_NAMESPACE={OS_NAMESPACE}\n"
        f"AGENT_OS_DATABASE_PASSWORD={secrets.token_hex(32)}\n"
        f"WIDGET_ADMIN_DATABASE_PASSWORD={secrets.token_hex(32)}\n"
        f"AGENT_OS_MODEL={MODEL}\n",
    )
    deployment.rag_dir.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(
        deployment.rag_repo / "deploy/standalone/compose.yaml", deployment.rag_dir / "compose.yaml"
    )
    (deployment.rag_dir / "sources").mkdir(exist_ok=True)
    models = deployment.models.resolve().as_posix()
    write(
        deployment.rag_dir / "override.yaml",
        RAG_OVERRIDE.replace("%NETWORK%", NETWORK).replace("%MODELS%", models),
    )
    write_secret(
        deployment.rag_dir / "deploy.env",
        f"RAG_ENGINE_VERSION={RAG_VERSION}\nRAG_ENGINE_NAMESPACE={RAG_NAMESPACE}\n"
        f"POSTGRES_PASSWORD={secrets.token_hex(24)}\nRAG_ALLOWED_HOSTS=rag-engine,127.0.0.1\n"
        "RAG_TEI_BATCH_SIZE=8\nRAG_TEI_TIMEOUT_SECONDS=300\n",
    )
    print("준비 끝")


def build(deployment: Deployment) -> None:
    revision = run(["git", "-C", str(REPO), "rev-parse", "HEAD"], timeout=60).strip()
    image = f"{OS_NAMESPACE}/agent-os-runtime:{OS_VERSION}"
    args = ["docker", "build", "-f", str(REPO / "deploy/images/serve.Dockerfile")]
    args += ["--build-arg", f"APP_VERSION={OS_VERSION}", "--build-arg", f"REVISION={revision}"]
    args += ["--build-arg", "SOURCE=local", "-t", image, str(REPO)]
    run(args, timeout=3600)
    print("이미지", image, "커밋", revision)


def rag_up(deployment: Deployment) -> None:
    run(["docker", "network", "create", NETWORK], timeout=60)
    deployment.rag_compose(
        "up", "-d", "--wait", "--wait-timeout", "900", "server", "worker", timeout=1200
    )
    print("검색 서버가 떴다")


def upload(client: httpx.Client, auth: dict[str, str], source: Path, document: dict) -> dict:
    """문서 하나를 올린다. 제목은 `title` 칸이 아니라 `metadata` 의 `title` 로 받는다(rag-engine 의
    `app/ingest.py`, 없으면 확장자를 뗀 파일 이름이 제목이 된다). 내용이 같은 파일을 다시 올리면
    재색인 없이 제목과 갱신일만 바뀐다."""
    path = source / "documents" / document["key"]
    response = client.post(
        "/api/v1/ingest/documents",
        headers=auth,
        files={"file": (path.name, path.read_bytes())},
        data={
            "key": document["key"],
            "metadata": json.dumps({"title": document["title"]}, ensure_ascii=False),
            "updated_at": f"{document['updated_at']}T00:00:00+09:00",
        },
    )
    response.raise_for_status()
    return response.json()


def ingest(deployment: Deployment) -> None:
    admin = deployment.rag_compose("exec", "-T", "server", "rag-engine", "bootstrap-token").strip()
    with httpx.Client(base_url=RAG_URL, timeout=120) as client:
        auth = {"Authorization": f"Bearer {admin}"}
        issued = client.post(
            "/api/v1/admin/tokens", headers=auth, json={"name": "ae05-agent-os", "role": "reader"}
        )
        issued.raise_for_status()
        with (deployment.os_dir / "deploy.env").open("a", encoding="utf-8", newline="\n") as env:
            env.write(f"DOC_SEARCH_AUTHORIZATION=Bearer {issued.json()['token']}\n")
        source = deployment.rag_repo / "evals/public-docs"
        documents = json.loads((source / "documents.json").read_text(encoding="utf-8"))
        jobs: list[tuple[str, str]] = []
        started = time.monotonic()
        for number, document in enumerate(documents, 1):
            job = upload(client, auth, source, document)["job_id"]
            if job:
                jobs.append((document["key"], job))
            print(f"올림 {number}/{len(documents)}", flush=True)
        statuses: dict[str, str] = {}
        while len(statuses) < len(jobs):
            if time.monotonic() - started > INDEX_LIMIT_SECONDS:
                waiting = [key for key, _ in jobs if key not in statuses]
                sys.exit(f"색인이 {INDEX_LIMIT_SECONDS}초 안에 끝나지 않았다: {waiting}")
            time.sleep(20)
            for key, job in jobs:
                if key in statuses:
                    continue
                detail = client.get(f"/api/v1/admin/jobs/{job}", headers=auth)
                detail.raise_for_status()
                body = detail.json()
                if body["active_jobs_remain"]:
                    continue
                statuses[key] = str((body["document"] or {}).get("overall_status"))
            passed = int(time.monotonic() - started)
            print(f"색인 {len(statuses)}/{len(jobs)} ({passed}s)", flush=True)
    counts: dict[str, int] = {}
    for value in statuses.values():
        counts[value] = counts.get(value, 0) + 1
    print("문서 상태", counts)
    result = {
        "documents": len(documents),
        "statuses": counts,
        "seconds": int(time.monotonic() - started),
    }
    target = deployment.out / "ingest.json"
    # 내용이 같은 문서를 다시 올리면 job 이 없다. 그때의 상태와 시간은 색인을 잰 값이 아니다.
    if len(jobs) == len(documents) or not target.exists():
        write(target, json.dumps(result, ensure_ascii=False))
    failed = [(value, key) for key, value in statuses.items() if value != "indexed"]
    if failed:
        sys.exit(f"색인 안 된 문서: {failed}")


def os_up(deployment: Deployment) -> None:
    deployment.os_compose(
        "up", "-d", "--wait", "--wait-timeout", "600", "serve", "worker", timeout=900
    )
    # 비밀번호 규칙(대문자, 숫자, 특수문자 각 1자 이상)을 무작위 값만으로는 늘 채우지 못한다.
    password = secrets.token_urlsafe(24) + "A1!"
    deployment.os_compose(
        "exec",
        "-T",
        "serve",
        "agent-os",
        "operator",
        "system-admin",
        "evaluator",
        stdin=password + "\n",
    )
    write_secret(deployment.work / "operator.txt", password)
    print("agent-os 가 떴다")


class Api:
    """로그인 쿠키를 손으로 싣는 HTTP 클라이언트(보안 쿠키는 http 로 자동 전송되지 않는다)."""

    def __init__(self, deployment: Deployment) -> None:
        self.deployment = deployment
        self.client = httpx.Client(base_url=OS_URL, timeout=120)
        self.cookie = ""
        self.login()

    def login(self) -> None:
        password = (self.deployment.work / "operator.txt").read_text(encoding="utf-8")
        response = self.client.post("/auth/login", json={"name": "evaluator", "password": password})
        response.raise_for_status()
        pairs = [value.split(";", 1)[0] for value in response.headers.get_list("set-cookie")]
        self.cookie = "; ".join(pairs)

    def send(self, method: str, path: str, body: object) -> httpx.Response:
        headers = {"Cookie": self.cookie}
        return self.client.request(method, path, headers=headers, json=body)

    def call(self, method: str, path: str, body: object = None) -> dict:
        response = self.send(method, path, body)
        if response.status_code == 401:
            self.login()
            response = self.send(method, path, body)
        if response.status_code >= 400:
            sys.exit(f"{method} {path} {response.status_code} {response.text[:800]}")
        return response.json()


def evaluate(deployment: Deployment) -> None:
    api = Api(deployment)
    path = REPO / "deploy/standalone/evaluation-sets/public-docs.jsonl"
    checked = api.call("POST", "/evaluation-sets/check", {"text": path.read_text(encoding="utf-8")})
    if checked["problem_count"]:
        sys.exit(f"세트 검사 문제 {checked['problem_count']}개: {checked['problems'][:5]}")
    created = api.call(
        "POST",
        "/evaluation-sets",
        {"name": SET_NAME, "items": checked["items"], "settings": checked["settings"]},
    )
    print("세트", created["id"], "판", created["version"], "항목", created["item_count"])
    # 앞 평가를 끝까지 본 시각이 남아 있으면 `report` 가 그것으로 걸린 시간을 센다.
    (deployment.out / "finished_at.txt").unlink(missing_ok=True)
    started = api.call(
        "POST",
        "/evaluations",
        {"agent": "assistant", "model": MODEL, "set_id": created["id"], "version": 1},
    )
    write(deployment.work / "evaluation_id.txt", str(started["id"]))
    print("평가 시작", started["id"], started["state"], started["started_at"])


def evaluation_id(deployment: Deployment) -> str:
    return (deployment.work / "evaluation_id.txt").read_text(encoding="utf-8")


def watch(deployment: Deployment, limit_seconds: int) -> None:
    """끝나거나 중단되거나 `limit_seconds` 가 지날 때까지 본다. 끝남을 처음 본 때를 적는다."""
    api = Api(deployment)
    path = f"/evaluations/{evaluation_id(deployment)}"
    began = time.monotonic()
    while True:
        row = api.call("GET", path)
        now = datetime.now().astimezone()
        print(
            now.strftime("%H:%M:%S"),
            row["state"],
            f"{row['finished_count']}/{row['slot_count']} 실패 {row['failed_count']}",
            flush=True,
        )
        if row["state"] in ("finished", "interrupted"):
            write(deployment.out / "finished_at.txt", now.isoformat())
            return
        if time.monotonic() - began > limit_seconds:
            return
        time.sleep(30)


def collect(deployment: Deployment) -> None:
    api = Api(deployment)
    path = f"/evaluations/{evaluation_id(deployment)}"
    summary = api.call("GET", path)
    items = api.call("GET", f"{path}/items")
    write(deployment.out / "evaluation.json", json.dumps(summary, ensure_ascii=False, indent=2))
    write(deployment.out / "items.json", json.dumps(items, ensure_ascii=False, indent=2))
    print(json.dumps(summary, ensure_ascii=False, indent=2))


def fetch_run(deployment: Deployment, run_id: str) -> None:
    api = Api(deployment)
    body = api.call("GET", f"/evaluations/{evaluation_id(deployment)}/runs/{run_id}")
    target = deployment.out / f"run-{run_id}.json"
    write(target, json.dumps(body, ensure_ascii=False, indent=2))
    print(target)


def ratio(value: dict | None, numerator: str = "numerator") -> str:
    if value is None:
        return "셀 수 없음"
    total = value["denominator"]
    share = f"{value[numerator] / total:.1%}" if total else "분모 0"
    return f"{value[numerator]}/{total} ({share})"


def report(deployment: Deployment, target: Path) -> int:
    """`collect` 가 받은 값으로 보고서의 숫자 절을 적는다. 요청과 답의 글은 싣지 않는다."""
    summary = read_json(deployment.out / "evaluation.json")
    items = read_json(deployment.out / "items.json")["items"]
    ingested = read_json(deployment.out / "ingest.json")
    finished_at = (deployment.out / "finished_at.txt").read_text(encoding="utf-8")
    numbers = summary["numbers"]
    conditions = summary["conditions"]
    rounds = Rounds()
    with rounds.round("평가 한 바퀴") as slot:
        measured = (
            summary["state"] == "finished"
            and summary["slot_count"] == ITEMS
            and summary["finished_count"] == ITEMS
            and not summary["unread_pieces"]
            and ingested["statuses"] == {"indexed": ingested["documents"]}
        )
        slot.mark(measured=measured, result=f"실패 {summary['failed_count']}")
    started = datetime.fromisoformat(summary["started_at"])
    wall = (datetime.fromisoformat(finished_at) - started).total_seconds()
    hits = numbers["search_hit"]
    lines = [
        f"- 돌린 날짜: {started.astimezone():%Y-%m-%d %H:%M} 시작",
        f"- 모델: `{summary['model']}`(모델 ID `{conditions['model_id']}`, "
        f"플러그인 판 {conditions['model_version']})",
        f"- 에이전트: `{summary['agent']}` 판 {conditions['agent_version']}, "
        f"agent-os 판 {conditions['agent_os_version']}",
        f"- 검색 서버: rag-engine {RAG_VERSION}, 문서 {ingested['documents']}개"
        f"(색인 상태 {ingested['statuses']}, 색인 {ingested['seconds']}초)",
        f"- 평가 세트: `{summary['set_name']}` 판 {summary['version']}, 항목 {len(items)}개, "
        f"반복 {summary['rounds']}",
        f"- 끝난 상태: {summary['state']}, "
        f"자리 {summary['finished_count']}/{summary['slot_count']}, "
        f"실패 {summary['failed_count']}, 조각을 읽지 못함 {summary['unread_pieces']}",
        "",
        "| 숫자 | 값 |",
        "|---|---|",
    ]
    if hits is None:
        lines.append("| 검색 적중 | 셀 수 없음 |")
    else:
        lines.append(f"| 검색 적중, 첫 검색 | {ratio(hits, 'first')} |")
        lines.append(f"| 검색 적중, 다시 검색 | {ratio(hits, 'later')} |")
    unlisted = numbers["unlisted_source"]
    lines += [
        f"| 출처 적중 | {ratio(numbers['source_hit'])} |",
        f"| 검색 결과에 없는 출처 | {ratio(unlisted)} |",
        f"| 도구 실패 | {numbers['tool_failures']} |",
        f"| 도구 호출 | {numbers['tool_call_count']} |",
        f"| 모델 호출 | {numbers['model_call_count']} |",
        f"| 입력 토큰 | {numbers['input_tokens']:,} |",
        f"| 출력 토큰 | {numbers['output_tokens']:,} |",
        f"| 실행 시간 합(모든 시도) | {numbers['duration_ms'] / 1000:.0f}초 |",
        f"| 시작부터 끝남을 본 때까지 | {wall:.0f}초 |",
        "",
        "검색 횟수의 분포:",
        "",
        "| 검색 횟수 | 실행 수 |",
        "|---|---|",
    ]
    for row in numbers["search_counts"] or []:
        more = " 이상" if row["or_more"] else ""
        lines.append(f"| {row['searches']}{more} | {row['runs']} |")
    lines += ["", "유형별 기대대로 답한 비율:", "", "| 유형 | 값 |", "|---|---|"]
    for row in numbers["types"] or []:
        lines.append(f"| {row['type']} | {ratio(row)} |")
    missed = [
        item["item_id"]
        for item in items
        if item["evidence"] is not None and item["evidence"]["search"] is None
    ]
    other = [item["item_id"] for item in items if item["source"] == "other"]
    none = [item["item_id"] for item in items if item["source"] == "none"]
    unlisted_ids = [item["item_id"] for item in items if item["unlisted_source"]]
    lines += [
        "",
        f"검색에서 근거를 못 찾은 항목({len(missed)}): {', '.join(missed) or '없음'}",
        "",
        f"출처 줄이 다른 문서만 든 항목({len(other)}): {', '.join(other) or '없음'}",
        "",
        f"출처 줄이 없는 항목({len(none)}): {', '.join(none) or '없음'}",
        "",
        f"검색 결과에 없는 출처가 든 항목({len(unlisted_ids)}): "
        + (", ".join(unlisted_ids) or "없음"),
        "",
    ]
    write(target, "\n".join(lines))
    print(rounds.summary())
    print(target)
    return rounds.exit_code()


def os_down(deployment: Deployment) -> None:
    """agent-os 만 내린다. 검색 서버와 색인은 남아 평가만 새로 돌릴 수 있다."""
    deployment.os_compose("down", "--volumes", "--remove-orphans", timeout=600)
    print("agent-os 를 내렸다")


def down(deployment: Deployment) -> None:
    os_down(deployment)
    deployment.rag_compose("down", "--volumes", "--remove-orphans", timeout=600)
    run(["docker", "network", "rm", NETWORK], timeout=60)
    print("내렸다")


def main() -> int:
    parser = argparse.ArgumentParser(description="첫 자동 보고서")
    steps = ["prepare", "build", "rag-up", "ingest", "os-up", "evaluate", "watch", "collect"]
    steps += ["run", "report", "os-down", "down"]
    parser.add_argument("step", choices=steps)
    parser.add_argument("argument", nargs="?", default="")
    parser.add_argument("--work", type=Path, required=True)
    parser.add_argument("--rag", type=Path, required=True)
    parser.add_argument("--env-file", type=Path, required=True)
    parser.add_argument("--models", type=Path, required=True)
    args = parser.parse_args()
    work = args.work.resolve()
    if work.is_relative_to(REPO):
        sys.exit("--work 는 저장소 밖에 둔다(비밀이 생긴다)")
    rag, env_file, models = args.rag.resolve(), args.env_file.resolve(), args.models.resolve()
    deployment = Deployment(work, rag, env_file, models)
    if args.step == "watch":
        watch(deployment, int(args.argument or "540"))
        return 0
    if args.step == "run":
        fetch_run(deployment, args.argument)
        return 0
    if args.step == "report":
        return report(deployment, Path(args.argument).resolve())
    actions = {
        "prepare": prepare,
        "build": build,
        "rag-up": rag_up,
        "ingest": ingest,
        "os-up": os_up,
        "evaluate": evaluate,
        "collect": collect,
        "os-down": os_down,
        "down": down,
    }
    actions[args.step](deployment)
    return 0


if __name__ == "__main__":
    sys.exit(main())
