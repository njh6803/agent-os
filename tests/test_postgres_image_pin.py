"""PostgreSQL 이미지의 digest 가 쓰는 자리마다 같은지 본다(ADR 0066, 명세 postgres-foundation).

단독 배포용 compose(`deploy/standalone/compose.yaml`), 테스트 컨테이너(`compose.test.yaml`), CI
의 service container(`.github/workflows/ci.yml`)는 같은 이미지를 쓰는 약속이다. 한 자리만 올리면
운영자의 배포와 이 PC 의 시험과 CI 의 시험이 다른 PostgreSQL 에서 돈다.

서버 이미지 둘(`deploy/images/serve.Dockerfile`, `widget-admin.Dockerfile`)도 같은 약속에 든다. 백업
도구(`pg_dump`, `pg_restore`, `psql`)를 데이터베이스와 같은 PostgreSQL 이미지에서 꺼내 오기 때문이다
(ops-backup-upgrade 03). 도구의 판이 데이터베이스의 판과 어긋나면 덤프를 복원하지 못한다. Dockerfile
은 `ARG POSTGRES_IMAGE=postgres@sha256:…` 한 줄과 그 값을 쓰는 `FROM ${POSTGRES_IMAGE} AS postgres`
한 줄을 읽는다.

글에서 `image:` 줄을 읽는 얕은 읽기다. YAML 을 풀지 않으므로 줄 앞에 `#` 이 붙은 주석의 줄은
건너뛰고, 한 줄에 쓴 `image: postgres@sha256:…` 만 본다. 여러 줄로 접은 값이나 앵커로 가져온 값은 못
본다.
"""

from __future__ import annotations

import re
from collections.abc import Mapping
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
COMPOSE = ROOT / "compose.test.yaml"
STANDALONE = ROOT / "deploy" / "standalone" / "compose.yaml"
CI = ROOT / ".github" / "workflows" / "ci.yml"
DOCKERFILES = {
    "deploy/images/serve.Dockerfile": ROOT / "deploy" / "images" / "serve.Dockerfile",
    "deploy/images/widget-admin.Dockerfile": ROOT / "deploy" / "images" / "widget-admin.Dockerfile",
}

_IMAGE = re.compile(r"^[ \t]*-?[ \t]*image:[ \t]*(?P<value>[^\s#]+)", re.MULTILINE)
_DIGEST = re.compile(r"sha256:[0-9a-f]{64}")
_ARG = re.compile(r"^ARG[ \t]+POSTGRES_IMAGE=(?P<value>\S+)", re.MULTILINE)
_FROM = re.compile(r"^FROM[ \t]+\$\{POSTGRES_IMAGE\}[ \t]+AS[ \t]+postgres[ \t]*$", re.MULTILINE)

_STANDALONE_NAME = "deploy/standalone/compose.yaml"

# 단독 compose 의 PostgreSQL 은 둘이다. Agent OS 쪽(`postgres`)과 위젯 쪽(`widget-admin-postgres`)이
# 데이터베이스를 따로 쓴다. 둘 다 같은 이미지(같은 digest)를 쓰는 약속이다.
STANDALONE_POSTGRES_COUNT = 2


def postgres_images(text: str) -> list[str]:
    """`image:` 줄 가운데 PostgreSQL 이미지의 값. 주석의 줄은 건너뛴다."""
    found: list[str] = []
    for match in _IMAGE.finditer(text):
        value = match.group("value")
        repository = value.split("@", 1)[0].split(":", 1)[0]
        if repository == "postgres":
            found.append(value)
    return found


def digest_of(image: str) -> str | None:
    """`postgres@sha256:…` 의 digest. 태그만 쓴 값이면 `None`."""
    if "@" not in image:
        return None
    match = _DIGEST.fullmatch(image.split("@", 1)[1])
    return match.group(0) if match else None


def pin_problems(compose_text: str, ci_text: str, standalone_text: str) -> list[str]:
    """세 자리의 digest 가 같지 않은 까닭들. 비어 있으면 같다. 기준은 `compose.test.yaml` 이다.

    훑은 범위가 비면(이미지 줄을 하나도 못 읽으면) 같다고 하지 않고 까닭으로 센다. 경로나 읽기가
    틀려도 위반 0 으로 조용히 초록이 되는 일을 막으려는 것이다. 단독 compose 와 테스트 컨테이너에는
    PostgreSQL 이 하나씩이고, CI 에는 잡마다 붙으므로 그 수를 세지 않는다(명세 "저장소 상태 시험").
    """
    composed = postgres_images(compose_text)
    if len(composed) != 1:
        return [f"compose.test.yaml 의 PostgreSQL 이미지는 하나여야 한다: {len(composed)}개"]
    pinned = digest_of(composed[0])
    if pinned is None:
        return [f"compose.test.yaml 의 이미지에 digest 가 없다: {composed[0]}"]
    problems: list[str] = []
    standalone = postgres_images(standalone_text)
    if len(standalone) != STANDALONE_POSTGRES_COUNT:
        problems.append(
            f"{_STANDALONE_NAME} 의 PostgreSQL 이미지는 {STANDALONE_POSTGRES_COUNT}개여야 한다"
            f"(Agent OS 쪽과 위젯 쪽): {len(standalone)}개"
        )
    problems += [
        f"{_STANDALONE_NAME} 의 PostgreSQL 이미지가 compose.test.yaml 과 다르다: {image}"
        for image in standalone
        if digest_of(image) != pinned
    ]
    in_ci = postgres_images(ci_text)
    if not in_ci:
        return [*problems, "ci.yml 에 PostgreSQL service container 가 하나도 없다"]
    return problems + [
        f"ci.yml 의 PostgreSQL 이미지가 compose.test.yaml 과 다르다: {image}"
        for image in in_ci
        if digest_of(image) != pinned
    ]


def dockerfile_problems(compose_text: str, dockerfiles: Mapping[str, str]) -> list[str]:
    """서버 이미지의 Dockerfile 이 백업 도구를 꺼내 오는 PostgreSQL 이미지가 기준과 다른 까닭들.

    Dockerfile 마다 `ARG POSTGRES_IMAGE=` 한 줄과 그 값을 쓰는 `FROM` 한 줄이 있어야 하고, 값이
    `compose.test.yaml` 과 같은 digest 여야 한다. 읽은 Dockerfile 이 하나도 없으면 같다고 하지
    않는다.
    """
    composed = postgres_images(compose_text)
    pinned = digest_of(composed[0]) if len(composed) == 1 else None
    if pinned is None:
        return ["compose.test.yaml 의 기준 digest 를 읽지 못했다"]
    if not dockerfiles:
        return ["PostgreSQL 이미지를 쓰는 Dockerfile 을 하나도 읽지 못했다"]
    problems: list[str] = []
    for name, text in dockerfiles.items():
        values = [match.group("value") for match in _ARG.finditer(text)]
        if len(values) != 1:
            problems.append(f"{name} 에 `ARG POSTGRES_IMAGE=` 줄이 하나여야 한다: {len(values)}개")
            continue
        if digest_of(values[0]) != pinned:
            problems.append(
                f"{name} 의 PostgreSQL 이미지가 compose.test.yaml 과 다르다: {values[0]}"
            )
        if len(_FROM.findall(text)) != 1:
            problems.append(f"{name} 에 `FROM ${{POSTGRES_IMAGE}} AS postgres` 줄이 하나여야 한다")
    return problems


COMPOSE_SAMPLE = """\
services:
  postgres:
    # postgres:18 (Debian trixie)
    image: postgres@sha256:{digest}
"""
STANDALONE_SAMPLE = """\
services:
  postgres:
    # postgres:18 (Debian trixie)
    image: postgres@sha256:{digest}
  widget-admin-postgres:
    image: postgres@sha256:{widget_digest}
  serve:
    image: ${{AGENT_OS_NAMESPACE}}/agent-os-runtime:${{AGENT_OS_VERSION}}
"""
CI_SAMPLE = """\
jobs:
  python:
    services:
      postgres:
        image: postgres@sha256:{digest}
"""
OLD = "a" * 64
NEW = "b" * 64


def _samples(
    compose: str = OLD,
    ci: str = OLD,
    standalone: str = OLD,
    widget: str | None = None,
) -> tuple[str, str, str]:
    """`widget` 은 단독 compose 의 위젯 쪽 PostgreSQL digest 다. 비우면 Agent OS 쪽과 같다."""
    return (
        COMPOSE_SAMPLE.format(digest=compose),
        CI_SAMPLE.format(digest=ci),
        STANDALONE_SAMPLE.format(digest=standalone, widget_digest=widget or standalone),
    )


def test_이_저장소의_PostgreSQL_이미지는_세_자리가_같은_digest다() -> None:
    compose_text = COMPOSE.read_text(encoding="utf-8")
    ci_text = CI.read_text(encoding="utf-8")
    standalone_text = STANDALONE.read_text(encoding="utf-8")
    assert len(postgres_images(compose_text)) == 1
    assert len(postgres_images(standalone_text)) == STANDALONE_POSTGRES_COUNT
    ci_images = postgres_images(ci_text)
    missing = f"ci.yml 에 PostgreSQL service container 가 없다 ({len(ci_images)}개)"
    assert len(ci_images) >= 1, missing
    assert pin_problems(compose_text, ci_text, standalone_text) == []


def test_이_저장소의_서버_이미지는_백업_도구를_같은_digest_의_PostgreSQL_에서_꺼낸다() -> None:
    texts = {name: path.read_text(encoding="utf-8") for name, path in DOCKERFILES.items()}
    assert len(texts) == DOCKERFILE_COUNT
    assert dockerfile_problems(COMPOSE.read_text(encoding="utf-8"), texts) == []


DOCKERFILE_COUNT = 2
DOCKERFILE_SAMPLE = """\
ARG POSTGRES_IMAGE=postgres@sha256:{digest}
FROM ${{POSTGRES_IMAGE}} AS postgres
FROM python AS final
"""


def test_Dockerfile_의_digest_가_같으면_문제가_없다() -> None:
    compose_text, _, _ = _samples()
    sample = DOCKERFILE_SAMPLE.format(digest=OLD)
    assert dockerfile_problems(compose_text, {"serve": sample, "widget": sample}) == []


def test_Dockerfile_의_digest_가_다르면_그_Dockerfile_만_잡는다() -> None:
    compose_text, _, _ = _samples()
    dockerfiles = {
        "serve": DOCKERFILE_SAMPLE.format(digest=OLD),
        "widget": DOCKERFILE_SAMPLE.format(digest=NEW),
    }
    assert dockerfile_problems(compose_text, dockerfiles) == [
        f"widget 의 PostgreSQL 이미지가 compose.test.yaml 과 다르다: postgres@sha256:{NEW}"
    ]


def test_Dockerfile_이_태그만_쓰면_잡는다() -> None:
    compose_text, _, _ = _samples()
    tagged = DOCKERFILE_SAMPLE.format(digest=OLD).replace(f"@sha256:{OLD}", ":18")
    assert dockerfile_problems(compose_text, {"serve": tagged}) == [
        "serve 의 PostgreSQL 이미지가 compose.test.yaml 과 다르다: postgres:18"
    ]


def test_Dockerfile_에_ARG_줄이_없으면_잡는다() -> None:
    compose_text, _, _ = _samples()
    without = "FROM ${POSTGRES_IMAGE} AS postgres\n"
    assert dockerfile_problems(compose_text, {"serve": without}) == [
        "serve 에 `ARG POSTGRES_IMAGE=` 줄이 하나여야 한다: 0개"
    ]


def test_Dockerfile_이_그_값을_FROM_에서_쓰지_않으면_잡는다() -> None:
    compose_text, _, _ = _samples()
    unused = f"ARG POSTGRES_IMAGE=postgres@sha256:{OLD}\nFROM python AS final\n"
    assert dockerfile_problems(compose_text, {"serve": unused}) == [
        "serve 에 `FROM ${POSTGRES_IMAGE} AS postgres` 줄이 하나여야 한다"
    ]


def test_읽은_Dockerfile_이_없으면_같다고_하지_않는다() -> None:
    compose_text, _, _ = _samples()
    assert dockerfile_problems(compose_text, {}) == [
        "PostgreSQL 이미지를 쓰는 Dockerfile 을 하나도 읽지 못했다"
    ]


def test_Dockerfile_검사는_기준_compose_를_읽지_못하면_같다고_하지_않는다() -> None:
    sample = DOCKERFILE_SAMPLE.format(digest=OLD)
    assert dockerfile_problems("services: {}\n", {"serve": sample}) == [
        "compose.test.yaml 의 기준 digest 를 읽지 못했다"
    ]


def test_같은_digest_면_문제가_없다() -> None:
    assert pin_problems(*_samples()) == []


def test_CI_의_digest_만_다르면_잡는다() -> None:
    assert pin_problems(*_samples(ci=NEW)) == [
        f"ci.yml 의 PostgreSQL 이미지가 compose.test.yaml 과 다르다: postgres@sha256:{NEW}"
    ]


def test_테스트_컨테이너의_digest_만_다르면_다른_자리를_다_잡는다() -> None:
    assert pin_problems(*_samples(compose=NEW)) == [
        f"{_STANDALONE_NAME} 의 PostgreSQL 이미지가 compose.test.yaml 과 다르다: "
        f"postgres@sha256:{OLD}",
        f"{_STANDALONE_NAME} 의 PostgreSQL 이미지가 compose.test.yaml 과 다르다: "
        f"postgres@sha256:{OLD}",
        f"ci.yml 의 PostgreSQL 이미지가 compose.test.yaml 과 다르다: postgres@sha256:{OLD}",
    ]


def test_단독_compose_의_위젯_쪽_digest_만_다르면_잡는다() -> None:
    assert pin_problems(*_samples(widget=NEW)) == [
        f"{_STANDALONE_NAME} 의 PostgreSQL 이미지가 compose.test.yaml 과 다르다: "
        f"postgres@sha256:{NEW}"
    ]


def test_단독_compose_의_위젯_쪽_PostgreSQL_이_빠지면_잡는다() -> None:
    compose_text, ci_text, standalone_text = _samples()
    without_widget = standalone_text.replace(
        f"  widget-admin-postgres:\n    image: postgres@sha256:{OLD}\n", ""
    )
    assert without_widget != standalone_text
    assert pin_problems(compose_text, ci_text, without_widget) == [
        f"{_STANDALONE_NAME} 의 PostgreSQL 이미지는 {STANDALONE_POSTGRES_COUNT}개여야 한다"
        "(Agent OS 쪽과 위젯 쪽): 1개"
    ]


def test_단독_compose_의_digest_만_다르면_잡는다() -> None:
    assert pin_problems(*_samples(standalone=NEW, widget=OLD)) == [
        f"{_STANDALONE_NAME} 의 PostgreSQL 이미지가 compose.test.yaml 과 다르다: "
        f"postgres@sha256:{NEW}"
    ]


def test_단독_compose_에_PostgreSQL_이_없으면_잡는다() -> None:
    compose_text, ci_text, _ = _samples()
    without = "services:\n  serve:\n    image: x/agent-os-runtime:1\n"
    assert pin_problems(compose_text, ci_text, without) == [
        f"{_STANDALONE_NAME} 의 PostgreSQL 이미지는 {STANDALONE_POSTGRES_COUNT}개여야 한다"
        "(Agent OS 쪽과 위젯 쪽): 0개"
    ]


def test_단독_compose_의_이미지가_태그만_쓰면_잡는다() -> None:
    compose_text, ci_text, standalone_text = _samples()
    tagged = standalone_text.replace(f"postgres@sha256:{OLD}", "postgres:18", 1)
    assert pin_problems(compose_text, ci_text, tagged) == [
        f"{_STANDALONE_NAME} 의 PostgreSQL 이미지가 compose.test.yaml 과 다르다: postgres:18"
    ]


def test_CI_에_PostgreSQL_service_container_가_없으면_잡는다() -> None:
    compose_text, _, standalone_text = _samples()
    ci_without = "jobs:\n  python:\n    steps:\n      - run: echo\n"
    assert pin_problems(compose_text, ci_without, standalone_text) == [
        "ci.yml 에 PostgreSQL service container 가 하나도 없다"
    ]


def test_CI_의_이미지가_태그만_쓰면_잡는다() -> None:
    compose_text, ci_text, standalone_text = _samples()
    ci_tag = ci_text.replace(f"postgres@sha256:{OLD}", "postgres:18")
    assert pin_problems(compose_text, ci_tag, standalone_text) == [
        "ci.yml 의 PostgreSQL 이미지가 compose.test.yaml 과 다르다: postgres:18"
    ]


def test_CI_의_service_container_가_여럿이면_하나라도_다르면_잡는다() -> None:
    compose_text, ci_text, standalone_text = _samples()
    ci_two = ci_text + f"      second:\n        image: postgres@sha256:{NEW}\n"
    assert pin_problems(compose_text, ci_two, standalone_text) == [
        f"ci.yml 의 PostgreSQL 이미지가 compose.test.yaml 과 다르다: postgres@sha256:{NEW}"
    ]


def test_compose_에서_이미지를_읽지_못하면_같다고_하지_않는다() -> None:
    """읽은 범위가 비면 위반 0 으로 초록이 되지 않게 까닭으로 센다."""
    _, ci_text, standalone_text = _samples()
    assert pin_problems("services: {}\n", ci_text, standalone_text) == [
        "compose.test.yaml 의 PostgreSQL 이미지는 하나여야 한다: 0개"
    ]


def test_compose_의_이미지에_digest_가_없으면_잡는다() -> None:
    compose_text, ci_text, standalone_text = _samples()
    compose_tag = compose_text.replace(f"postgres@sha256:{OLD}", "postgres:18")
    assert pin_problems(compose_tag, ci_text, standalone_text) == [
        "compose.test.yaml 의 이미지에 digest 가 없다: postgres:18"
    ]


def test_주석에_쓴_이미지는_읽지_않고_다른_이미지는_건너뛴다() -> None:
    text = "# image: postgres@sha256:" + NEW + "\nimage: redis@sha256:" + NEW + "\n"
    assert postgres_images(text) == []
