"""판 내기 도구. 판 번호, 릴리스 노트, 배포 파일 묶음을 짓고 번호 태그를 판정한다.

판 내기 워크플로가 부른다(`.scratch/release-image/spec.md` 의 "저장소의 자리", "번호", "릴리스
노트", "배포 파일 묶음"). 표준 라이브러리만 쓴다. 의존성을 깔지 않은 CI 잡에서
`python3 tools/release.py` 로 돌기 때문이다(ci.yml 의 ticket 잡이 커밋 검사를 그렇게 부른다).

밖에서 부르는 입구는 하위 명령 넷과 함수 하나다(`classify` 처럼 시험과 다른 티켓이 가져다 쓰는 순수
함수가 더 있다).

- `number [--repo DIR] [--head REV]`: 판을 낼지, 다음 판 번호, 그 git 태그, 지난 판으로 고른 태그를
  `key=value` 줄로 낸다(`$GITHUB_OUTPUT` 에 그대로 붙인다). 태그가 하나도 없으면 `previous_tag=` 는
  빈 값이다. 제품 변경이 없으면 `release=false` 로 성공이고, 구성 오류는 까닭을 stderr 에 적고 1 로
  끝난다.
- `notes --number N [--repo DIR] [--head REV] [--grype NAME=PATH]...`: 릴리스 노트의 글을 stdout 에
  낸다. `--grype` 는 이미지마다의 Grype 결과(거르지 않은 JSON)이고 이미지마다 한 번씩 거듭 쓴다.
- `bundle --number N --namespace NS [--source DIR] [--out DIR]`: `agent-os-<N>.tar.gz` 를 짓고
  그 경로를 낸다.
- `reference-bundle --number N --namespace NS [--source DIR] [--reference DIR]
  [--rag-engine-bundle FILE] [--out DIR]`: 통합 배포의 묶음 `agent-os-reference-<N>.tar.gz` 를 짓고
  그 경로를 낸다. `--rag-engine-bundle` 이 없으면 잠금 파일의 주소에서 문서 검색 서버의 묶음을
  받는다.
- `judge_number_tag(종료 코드, 출력, digest)`: 번호 태그 조회의 결과로 붙인다·그대로 둔다·거부한다·
  붙이지 않는다를 가른다. 워크플로는 `tools/release_ci.py judge` 를 거쳐 부른다.

`PRODUCT_PATHS` 가 제품 변경의 경로 목록의 원천이다. 노트 검사(`tools/check_notes.py`)가 같은 것을
가져다 쓴다.

번호의 규칙 여섯과 커밋을 고르는 길은 명세 "번호"가 원천이다. 제목은 커밋 검사의 `PATTERN` 하나로
읽는다(길이와 끝 마침표는 보지 않는다). 커밋은 병합 커밋을 빼고, 지난 판 태그에서 닿지 않으며 제품
경로를 고친 것이다. 첫 부모만 따라가는 길(`--first-parent`)과 경로로 거른 이력의 기본 단순화는 쓰지
않는다(`--full-history`, 근거는 `.scratch/release-image/probes/release_mechanics/README.md` 7번).

배포 파일 묶음의 틀에는 자리 표지 둘을 쓴다. `@AGENT_OS_VERSION@` 는 판 번호(`v` 없음)로,
`@AGENT_OS_NAMESPACE@` 는 이미지 이름공간으로 바뀐다. compose 의 `${...}` 와 프록시 설정의 `$` 와
겹치지 않게 `@` 로 감싼 이름이다. `@AGENT_OS_` 로 시작하는 다른 표지가 남으면 묶음을 짓지 않는다.
묶음은 풀면 `agent-os-<N>/` 하나가 나오고 그 안에 틀의 파일이 있다(틀의 `deploy/standalone/`
경로는 담지 않는다). 같은 입력이면 바이트가 같다(시각·소유자·gzip 이름을 고정한다).

통합 배포의 묶음(배치의 원천은 `.scratch/deploy-package/spec.md` "묶음의 배치")은 풀면
`agent-os-reference-<N>/` 하나가 나온다. `agent-os/` 는 `bundle` 과 같은 코드로 지은 단독 배포의
묶음 내용이고, `rag-engine/` 는 잠금 파일(`deploy/reference/rag-engine.lock`)이 고정한 문서 검색
서버의 묶음을 푼 내용이다. 그 밖은 `REFERENCE_FILES` 가 적은 파일뿐이고, 잠금 파일을 뺀 나머지의
자리 표지를 채운다.
`deploy/reference/` 에 적히지 않은 파일이 더 있어도 막지 않고 담지 않는다. 담을 파일이 하나라도
없거나, 받은 묶음의 해시가 잠금 파일과 다르거나, 그 압축 파일에 `rag-engine-<판>/` 밖의 이름이나
링크가 있으면 아무것도 쓰지 않는다. 문서 검색 서버의 묶음은 디스크에 풀지 않는다.

못 보는 것:

- 잠금 파일의 주소에서 받는 길은 시험이 `urlopen` 을 바꿔 밟는다. 진짜 주소에서 받는 것은
  이 시험이 아니라 판을 내는 워크플로와 통합 배포 시험과 손으로 친 실행이 본다.
  시간 제한은 연결과 읽기 한 번마다에만 걸려, 조금씩 계속 보내는 서버는 끊지 못한다.
- `rag-engine/` 는 폴더와 파일의 이름과 내용만 옮긴다. 받은 권한(실행 권한 포함)은 옮기지 않는다.
- 태그는 이 저장소의 로컬 `git tag` 만 본다. 원격에만 있는 태그는 CI 가 `git fetch --tags` 로 가져온
  뒤에야 보인다. 명세 규칙 6(계산한 태그가 이미 있다)은 로컬 태그로는 닿을 길이 없다. 가장 큰 태그가
  언제나 지난 판이라 계산한 번호는 그것보다 크기 때문이다. 그래서 `ensure_untaken` 은 방어이고 그
  판정만 따로 시험한다.
- 판 설정 파일은 작업 트리의 것을 읽는다. 판을 내는 커밋을 체크아웃한 CI 에서는 같다.
- 묶음의 파일은 UTF-8 글로 읽는다. 읽지 못하는 파일은 자리 표지를 보지 않고 그대로 담는다.
  심볼릭 링크는 담지 않고 실패한다.
- 번호 태그 판정이 읽는 `Digest:` 줄의 꼴은 `docker buildx imagetools inspect` 의 출력을 손으로
  본 것이다(2026-11-15, `docker.io/library/alpine:3.22`. 커밋한 프로브는 없고 일지
  `docs/journal/2026-11-15-0138-tools-compute-release-number-and-notes.md` 에 적었다). 조회 실패의
  종료 코드와 `: not found` 꼴은 release_mechanics README 2번이 기록한 것이다.
- 묶음은 파일만 담는다. 틀의 빈 하위 폴더는 담지 않고, 파일 권한은 모두 0644 라 실행 권한이 필요한
  파일은 지원하지 않는다.
"""

from __future__ import annotations

import argparse
import gzip
import hashlib
import http.client
import io
import json
import re
import subprocess
import sys
import tarfile
import tomllib
import zlib
from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass
from enum import Enum
from pathlib import Path
from typing import TypeGuard
from urllib.request import urlopen

if __package__ in (None, ""):  # 스크립트로 부르면 저장소 루트가 import 경로에 없다
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from tools.check_commit_msg import PATTERN  # noqa: E402

PRODUCT_PATHS = ("src", "web", "plugins", "uv.lock", "deploy", "widget-admin")
CONFIG_PATH = "deploy/release.toml"
CONFIG_KEY = "candidate_for"
NOTES_ROOT = "docs/release-notes"
FEATURES = f"{NOTES_ROOT}/features"
UPGRADE = f"{NOTES_ROOT}/upgrade"
INTRO = f"{NOTES_ROOT}/intro"
PLUGINS = "plugins"
PLUGIN_KINDS = ("agents", "mcp", "skills", "models")
RULES_FILE = f"{PLUGINS}/rules.toml"
DEFAULT_SOURCE = "deploy/standalone"
REFERENCE_SOURCE = "deploy/reference"
LOCK_FILE = "rag-engine.lock"
# 통합 배포의 묶음에서 `agent-os/` 와 `rag-engine/` 밖에 담는 파일. `REFERENCE_SOURCE` 기준이다.
REFERENCE_FILES = (
    "manage.sh",
    "join/agent-os.yaml",
    "join/rag-engine.yaml",
    "README.md",
    LOCK_FILE,
)
DOWNLOAD_TIMEOUT = 60.0
GIT_TIMEOUT = 60.0
PREFIX = "release: "
VERSION_MARKER = "@AGENT_OS_VERSION@"
NAMESPACE_MARKER = "@AGENT_OS_NAMESPACE@"

_VERSION = re.compile(r"(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(?:-rc\.([1-9][0-9]*))?")
_NAMESPACE = re.compile(r"[a-z0-9]+(?:(?:[._]|__|-+)[a-z0-9]+)*")  # Docker 경로 한 토막의 꼴
_MARKER = re.compile(r"@AGENT_OS_[A-Za-z0-9_]+@")
_DIGEST = re.compile(r"sha256:[0-9a-f]{64}")
_SHA256 = re.compile(r"[0-9a-f]{64}")
_DIGEST_LINE = re.compile(r"Digest:\s+(\S+)")
_NOT_FOUND = ": not found"


class ReleaseError(Exception):
    """구성 오류나 입력 오류. 까닭을 사람이 읽는 글로 담는다."""


@dataclass(frozen=True)
class Version:
    major: int
    minor: int
    patch: int
    candidate: int | None = None

    @property
    def key(self) -> tuple[int, int, int, int, int]:
        """유의적 버전의 차례. 출시 후보는 같은 번호의 정식 판보다 작다."""
        final = 1 if self.candidate is None else 0
        return (self.major, self.minor, self.patch, final, self.candidate or 0)

    @property
    def final(self) -> bool:
        return self.candidate is None

    @property
    def base(self) -> Version:
        return Version(self.major, self.minor, self.patch)

    @property
    def tag(self) -> str:
        return f"v{self}"

    def __str__(self) -> str:
        core = f"{self.major}.{self.minor}.{self.patch}"
        return core if self.candidate is None else f"{core}-rc.{self.candidate}"


@dataclass(frozen=True)
class Commit:
    sha: str
    subject: str


@dataclass(frozen=True)
class Plan:
    release: bool
    number: str | None
    previous_tag: str | None
    commits: tuple[Commit, ...]

    @property
    def tag(self) -> str | None:
        return None if self.number is None else f"v{self.number}"


class TagVerdict(Enum):
    ATTACH = "attach"
    KEEP = "keep"
    REJECT = "reject"
    HOLD = "hold"


def _is_object(value: object) -> TypeGuard[dict[str, object]]:
    return isinstance(value, dict)


def _is_list(value: object) -> TypeGuard[list[object]]:
    return isinstance(value, list)


def _mapping(value: object) -> dict[str, object]:
    return value if _is_object(value) else {}


def _items(value: object) -> list[object]:
    return list(value) if _is_list(value) else []


def parse_version(text: str) -> Version | None:
    found = _VERSION.fullmatch(text)
    if found is None:
        return None
    candidate = found.group(4)
    return Version(
        int(found.group(1)),
        int(found.group(2)),
        int(found.group(3)),
        None if candidate is None else int(candidate),
    )


def parse_tag(tag: str) -> Version | None:
    return parse_version(tag[1:]) if tag.startswith("v") else None


def classify(subject: str) -> tuple[str | None, bool]:
    """제목의 접두와 느낌표. 커밋 검사의 `PATTERN` 에 맞지 않으면 `(None, False)` 다."""
    found = PATTERN.match(subject)
    if found is None:
        return (None, False)
    end = found.end(1) if found.group(2) is None else found.end(2)
    return (found.group(1), subject[end : end + 1] == "!")


def display_title(subject: str) -> str:
    """접두와 범위와 느낌표를 뗀다. 끝의 ` (#번호)` 는 남긴다."""
    if PATTERN.match(subject) is None:
        return subject
    return subject.split(": ", 1)[1]


# ---------- git ----------


def _run(repo: Path, *args: str) -> subprocess.CompletedProcess[bytes]:
    try:
        return subprocess.run(
            ["git", "-c", "core.quotepath=false", *args],
            cwd=repo,
            stdin=subprocess.DEVNULL,
            capture_output=True,
            timeout=GIT_TIMEOUT,
            check=False,
        )
    except (OSError, subprocess.TimeoutExpired) as error:
        message = f"git {args[0]} 을 띄우지 못했거나 {GIT_TIMEOUT:.0f}초를 넘겼다: {error}"
        raise ReleaseError(message) from error


def _stderr(done: subprocess.CompletedProcess[bytes]) -> str:
    return done.stderr.decode("utf-8", errors="replace").strip()


def _git(repo: Path, *args: str) -> str:
    done = _run(repo, *args)
    if done.returncode != 0:
        raise ReleaseError(f"git {args[0]} 이 {done.returncode} 로 끝났다: {_stderr(done)}")
    return done.stdout.decode("utf-8", errors="replace")


def _tags(repo: Path) -> list[str]:
    return [line for line in _git(repo, "tag", "--list").split("\n") if line]


def _version_tags(tags: Sequence[str]) -> dict[str, Version]:
    found: dict[str, Version] = {}
    for tag in tags:
        version = parse_tag(tag)
        if version is not None:
            found[tag] = version
    return found


def _largest(versions: Mapping[str, Version]) -> str | None:
    return max(versions, key=lambda tag: versions[tag].key, default=None)


def _check_revision(head: str) -> None:
    """`-` 로 시작하는 리비전은 git 이 옵션으로 읽는다(`--output=파일` 은 로그를 그 파일에 쓴다)."""
    if head.startswith("-"):
        raise ReleaseError(f"리비전은 - 로 시작할 수 없다: {head!r}")


def _ensure_ancestor(repo: Path, tag: str, head: str) -> None:
    done = _run(repo, "merge-base", "--is-ancestor", f"refs/tags/{tag}", head)
    if done.returncode == 1:
        raise ReleaseError(f"지난 판 {tag} 가 {head} 의 조상이 아니다. 판 태그가 다른 가지에 있다")
    if done.returncode != 0:
        raise ReleaseError(f"{tag} 와 {head} 의 조상 관계를 보지 못했다: {_stderr(done)}")


def _log(repo: Path, since: str | None, head: str, paths: Sequence[str], *options: str) -> str:
    """범위의 병합 아닌 커밋을 오래된 것부터 낸다.

    첫 부모만 따르지 않고(`--first-parent` 없음) 경로로 거른 이력의 기본 단순화도 쓰지 않는다.
    """
    span = head if since is None else f"refs/tags/{since}..{head}"
    return _git(
        repo,
        "log",
        "--no-merges",
        "--full-history",
        "--topo-order",
        "--reverse",
        *options,
        span,
        "--",
        *paths,
    )


def product_commits(repo: Path, since: str | None, head: str) -> list[Commit]:
    """`since` 태그에서 닿지 않고 제품 경로를 고친 커밋. 병합 커밋은 뺀다. 오래된 것부터."""
    output = _log(repo, since, head, PRODUCT_PATHS, "--format=%H%x00%s")
    commits: list[Commit] = []
    for line in output.split("\n"):
        if line:
            sha, _, subject = line.partition("\x00")
            commits.append(Commit(sha, subject))
    return commits


def _added(repo: Path, since: str | None, head: str, folder: str) -> list[str]:
    """범위 안의 커밋이 더한 `folder` 아래 파일. 더해진 커밋의 차례로, 같은 경로는 한 번만."""
    # 이름 바꾸기 찾기를 끈다. 켜 두면 옮긴 파일이 더해진 것이 아니라 바뀐 것(R)으로 나와 놓친다.
    output = _log(
        repo,
        since,
        head,
        [folder],
        "--no-renames",
        "--diff-filter=A",
        "--name-only",
        "--format=%x01%H",
    )
    moved: set[str] = set() if since is None else _moved_in(repo, since, head, folder)
    paths: list[str] = []
    for line in output.split("\n"):
        if line and not line.startswith("\x01") and line not in moved and line not in paths:
            paths.append(line)
    return paths


def _moved_in(repo: Path, since: str, head: str, folder: str) -> set[str]:
    """지난 판에 이미 있던 파일을 범위 안에서 `folder` 아래로 옮긴 새 경로.

    지난 판과 머리의 순 변경에서만 이름 바꾸기를 찾는다. 범위 안에서 더해진 뒤 옮긴 파일은 옛 경로가
    지난 판에 없어 여기 들지 않는다. 내용을 절반 넘게 고치며 옮긴 파일은 이름 바꾸기로 읽히지 않아
    놓친다.
    """
    output = _git(
        repo,
        "diff",
        "-M",
        "--name-status",
        "--diff-filter=R",
        f"refs/tags/{since}",
        head,
        "--",
        folder,
    )
    columns = (line.split("\t") for line in output.split("\n") if line)
    return {one[2] for one in columns if len(one) == 3}


def _exists_at(repo: Path, revision: str, folder: str) -> bool:
    """`revision` 에 `folder` 아래 파일이 하나라도 있는가."""
    return bool(_git(repo, "ls-tree", "-r", "--name-only", revision, "--", folder).strip())


def changed_plugins(repo: Path, since: str | None, head: str) -> list[str]:
    """지난 판 뒤로 바뀐 예시 플러그인을 `- 종류/이름: 가름` 줄로 낸다.

    `since` 가 없으면(첫 판) 비교할 것이 없어 빈 목록이다. 지난 판과 머리의 순 변경만 보므로 범위
    안에서 더했다 지운 플러그인은 들지 않는다. 플러그인은 `plugins/<종류>/<이름>/` 아래 파일이
    하나라도 바뀐 것이다. 안내(`plugins/README.md`)는 `plugins/` 바로 아래라, 빈 자리 표지
    (`plugins/<종류>/.gitkeep`)는 종류 폴더 바로 아래라 플러그인 이름이 없어 들지 않는다. 플러그인
    폴더 안에 있는 `README.md`나 `.gitkeep`은 다른 파일처럼 센다. 규칙 파일(`plugins/rules.toml`)은
    마지막에 한 줄로 든다. 무엇이 달라졌는지는 싣지 않는다. 폴더 이름을 바꾼 플러그인은 옛 이름이
    "없어짐", 새 이름이 "새로 생김"으로 두 줄이 되고, 파일 권한만 바뀐 플러그인도 "바뀜"이다.
    """
    if since is None:
        return []
    output = _git(
        repo,
        "diff",
        "--no-renames",
        "--name-only",
        f"refs/tags/{since}",
        head,
        "--",
        PLUGINS,
    )
    found: set[tuple[str, str]] = set()
    rules_changed = False
    for line in output.split("\n"):
        parts = line.split("/")
        if line == RULES_FILE:
            rules_changed = True
        elif len(parts) >= 4 and parts[0] == PLUGINS and parts[1] in PLUGIN_KINDS:
            found.add((parts[1], parts[2]))
    lines: list[str] = []
    for kind, name in sorted(found):
        folder = f"{PLUGINS}/{kind}/{name}"
        before = _exists_at(repo, f"refs/tags/{since}", folder)
        after = _exists_at(repo, head, folder)
        verdict = "새로 생김" if not before else "없어짐" if not after else "바뀜"
        lines.append(f"- {kind}/{name}: {verdict}")
    if rules_changed:
        lines.append("- rules.toml: 바뀜")
    return lines


def _read_at(repo: Path, revision: str, path: str) -> str | None:
    done = _run(repo, "show", f"{revision}:{path}")
    if done.returncode != 0:
        return None
    return done.stdout.decode("utf-8", errors="replace").rstrip("\n")


# ---------- 번호 ----------


def read_candidate(repo: Path) -> Version | None:
    """`deploy/release.toml` 의 `candidate_for`. 파일이 없거나 칸이 없으면 None 이다."""
    path = repo / CONFIG_PATH
    if not path.is_file():
        return None
    try:
        data = _mapping(tomllib.loads(path.read_text(encoding="utf-8")))
    except (OSError, UnicodeDecodeError, tomllib.TOMLDecodeError) as error:
        raise ReleaseError(f"{CONFIG_PATH} 를 읽지 못했다: {error}") from error
    extra = sorted(set(data) - {CONFIG_KEY})
    if extra:
        raise ReleaseError(f"{CONFIG_PATH} 는 {CONFIG_KEY} 칸 하나만 받는다. 다른 칸: {extra}")
    if CONFIG_KEY not in data:
        return None
    value = data[CONFIG_KEY]
    version = parse_version(value) if isinstance(value, str) else None
    if version is None or not version.final:
        raise ReleaseError(
            f'{CONFIG_PATH} 의 {CONFIG_KEY} 는 앞에 0 이 없는 "X.Y.Z" 꼴이어야 한다: {value!r}'
        )
    return version


def ensure_untaken(tag: str, tags: Sequence[str]) -> None:
    if tag in tags:
        raise ReleaseError(f"계산한 태그 {tag} 가 이미 있다")


def _next_number(
    versions: Mapping[str, Version],
    previous: str | None,
    candidate: Version | None,
    commits: Sequence[Commit],
) -> Version:
    if candidate is not None:
        finals = [version for version in versions.values() if version.final]
        last_final = max(finals, key=lambda version: version.key, default=None)
        if last_final is not None and candidate.key <= last_final.key:
            raise ReleaseError(
                f"{CONFIG_PATH} 의 {CONFIG_KEY} {candidate} 가 지난 정식 판 {last_final} 보다 "
                "크지 않다"
            )
        used = [
            version.candidate
            for version in versions.values()
            if version.candidate is not None and version.base == candidate
        ]
        number = Version(
            candidate.major, candidate.minor, candidate.patch, max(used, default=0) + 1
        )
        if previous is not None and number.key <= versions[previous].key:
            raise ReleaseError(
                f"{CONFIG_KEY} {candidate} 로 계산한 {number} 가 지난 판보다 크지 않다"
                f"({previous}). 이미 낸 변경의 범위가 엉킨다"
            )
        return number
    if previous is None:
        raise ReleaseError(
            f"출시 후보 칸({CONFIG_PATH} 의 {CONFIG_KEY})도 판 태그도 없어 "
            "첫 판의 번호를 정할 수 없다"
        )
    last = versions[previous]
    if last.candidate is not None:
        return last.base
    bumps = [classify(commit.subject) for commit in commits]
    if any(prefix == "feat" or breaking for prefix, breaking in bumps):
        return Version(last.major, last.minor + 1, 0)
    return Version(last.major, last.minor, last.patch + 1)


def plan_release(repo: Path, head: str = "HEAD") -> Plan:
    _check_revision(head)
    tags = _tags(repo)
    versions = _version_tags(tags)
    candidate = read_candidate(repo)
    previous = _largest(versions)
    if previous is not None:
        _ensure_ancestor(repo, previous, head)
    commits = product_commits(repo, previous, head)
    if not commits:
        return Plan(release=False, number=None, previous_tag=previous, commits=())
    number = _next_number(versions, previous, candidate, commits)
    ensure_untaken(number.tag, tags)
    return Plan(release=True, number=str(number), previous_tag=previous, commits=tuple(commits))


# ---------- 노트 ----------


def _warning_lines(grype: Mapping[str, str]) -> list[str]:
    found: set[tuple[str, str, str, str, tuple[str, ...]]] = set()
    for image, text in grype.items():
        try:
            document = _mapping(json.loads(text))
        except json.JSONDecodeError:
            document = {}
        if "matches" not in document or "descriptor" not in document:
            raise ReleaseError(f"{image} 의 grype 결과가 거르지 않은 JSON 이 아니다")
        for entry in _items(document["matches"]):
            match = _mapping(entry)
            vulnerability = _mapping(match.get("vulnerability"))
            fix = _mapping(vulnerability.get("fix"))
            if str(vulnerability.get("severity", "")).upper() != "CRITICAL":
                continue
            if fix.get("state") != "fixed":
                continue
            identifier = str(vulnerability.get("id"))
            if not identifier.startswith("CVE-"):
                related = [
                    str(_mapping(one).get("id"))
                    for one in _items(match.get("relatedVulnerabilities"))
                ]
                identifier = next((one for one in related if one.startswith("CVE-")), identifier)
            artifact = _mapping(match.get("artifact"))
            found.add(
                (
                    image,
                    identifier,
                    str(artifact.get("name")),
                    str(artifact.get("version")),
                    tuple(str(one) for one in _items(fix.get("versions"))),
                )
            )
    lines: list[str] = []
    for image, identifier, name, version, fixes in sorted(found):
        fixed = f"고친 판은 {', '.join(fixes)}이다." if fixes else "고친 판이 나와 있다."
        lines.append(f"- {identifier}: {image} 이미지의 {name} {version}에 있다. {fixed}")
    return lines


def _section(heading: str, body: Sequence[str], *, joiner: str) -> str | None:
    return f"## {heading}\n\n{joiner.join(body)}" if body else None


def render_notes(
    repo: Path,
    number: str,
    grype: Mapping[str, str] | None = None,
    head: str = "HEAD",
) -> str:
    _check_revision(head)
    version = parse_version(number)
    if version is None:
        raise ReleaseError(f"판 번호가 X.Y.Z 나 X.Y.Z-rc.N 꼴이 아니다: {number!r}")
    older = {
        tag: found
        for tag, found in _version_tags(_tags(repo)).items()
        if found.key < version.key and (version.candidate is not None or found.final)
    }
    since = _largest(older)
    if since is not None:
        _ensure_ancestor(repo, since, head)
    commits = product_commits(repo, since, head)

    intro = _read_at(repo, head, f"{INTRO}/{version.base}.md")
    features = [
        text
        for path in _added(repo, since, head, FEATURES)
        if (text := _read_at(repo, head, path)) is not None
    ]
    upgrade: list[str] = []
    new_features: list[str] = []
    fixes: list[str] = []
    others: list[str] = []
    for commit in commits:
        prefix, breaking = classify(commit.subject)
        title = display_title(commit.subject)
        if breaking:
            upgrade.append(_upgrade_entry(repo, commit, title, since, head))
        elif prefix == "feat":
            new_features.append(f"- {title}")
        elif prefix == "fix":
            fixes.append(f"- {title}")
        else:
            others.append(f"- {title}")

    sections = [
        _section("경고", _warning_lines(grype or {}), joiner="\n"),
        None if intro is None else f"## 소개\n\n{intro}",
        _section("기능 소개", features, joiner="\n\n"),
        _section("올릴 때 할 일", upgrade, joiner="\n\n"),
        _section("바뀐 예시 플러그인", changed_plugins(repo, since, head), joiner="\n"),
        _section("새 기능", new_features, joiner="\n"),
        _section("고친 것", fixes, joiner="\n"),
        _section("그 밖의 변경", others, joiner="\n"),
    ]
    present = [section for section in sections if section is not None]
    return "\n\n".join(present) + "\n" if present else ""


def _last_adder(repo: Path, since: str | None, head: str, path: str) -> str | None:
    """범위 안에서 `path` 를 마지막으로 더한 커밋. 지운 뒤 같은 경로에 다시 더하면 둘 이상이다."""
    output = _log(repo, since, head, [path], "--no-renames", "--diff-filter=A", "--format=%H")
    shas = [line for line in output.split("\n") if line]
    return shas[-1] if shas else None


def _upgrade_entry(repo: Path, commit: Commit, title: str, since: str | None, head: str) -> str:
    added = _git(
        repo, "diff-tree", "--root", "--no-commit-id", "--name-only", "--diff-filter=A", "-r",
        "--no-renames", commit.sha, "--", UPGRADE,
    )  # fmt: skip
    texts: list[str] = []
    for path in (line for line in added.split("\n") if line):
        # 머리의 글은 그 경로를 마지막으로 더한 커밋의 것이다. 앞서 더한 커밋은 그때의 글을 싣는다.
        text = None
        if _last_adder(repo, since, head, path) == commit.sha:
            text = _read_at(repo, head, path)
        if text is None:
            text = _read_at(repo, commit.sha, path)
        if text is not None:
            texts.append(text)
    return "\n\n".join([f"### {title}", *texts])


# ---------- 배포 파일 묶음 ----------


def _fill(data: bytes, replacements: Mapping[str, str], where: str) -> bytes:
    try:
        text = data.decode("utf-8")
    except UnicodeDecodeError:
        return data
    for marker, value in replacements.items():
        text = text.replace(marker, value)
    left = _MARKER.search(text)
    if left is not None:
        raise ReleaseError(f"{where} 에 모르는 자리 표지 {left.group(0)} 가 남았다")
    return text.encode("utf-8")


def _parents(root: str, relative: str) -> set[str]:
    """`root` 아래에 `relative` 를 담으려면 있어야 하는 폴더 이름. `root` 를 포함한다."""
    parts = relative.split("/")[:-1]
    return {"/".join([root, *parts[:depth]]) for depth in range(len(parts) + 1)}


def _collect(
    source: Path, root: str, replacements: Mapping[str, str]
) -> tuple[set[str], dict[str, bytes]]:
    """틀 폴더의 파일을 자리 표지를 채워 읽고, 묶음 안의 폴더 이름과 파일 내용을 낸다."""
    if not source.is_dir():
        raise ReleaseError(f"배포 파일의 틀 폴더가 없다: {source}")
    paths = sorted(path for path in source.rglob("*") if path.is_file() or path.is_symlink())
    if not paths:
        raise ReleaseError(f"배포 파일의 틀 폴더가 비었다: {source}")
    names = {root}
    contents: dict[str, bytes] = {}
    for path in paths:
        if path.is_symlink():
            raise ReleaseError(f"심볼릭 링크는 묶음에 담지 않는다: {path}")
        relative = path.relative_to(source).as_posix()
        contents[f"{root}/{relative}"] = _fill(path.read_bytes(), replacements, relative)
        names |= _parents(root, relative)
    return names, contents


def _pack(names: set[str], contents: Mapping[str, bytes]) -> bytes:
    """이름순으로, 시각과 소유자 없이 묶어 같은 입력이 같은 바이트가 되게 한다."""
    raw = io.BytesIO()
    with gzip.GzipFile(filename="", mode="wb", fileobj=raw, compresslevel=9, mtime=0) as zipped:
        with tarfile.open(fileobj=zipped, mode="w", format=tarfile.PAX_FORMAT) as archive:
            for name in sorted([*names, *contents]):
                info = tarfile.TarInfo(name)
                info.mtime = 0
                if name in contents:
                    info.size = len(contents[name])
                    info.mode = 0o644
                    archive.addfile(info, io.BytesIO(contents[name]))
                else:
                    info.type = tarfile.DIRTYPE
                    info.mode = 0o755
                    archive.addfile(info)
    return raw.getvalue()


def _replacements(number: str, namespace: str) -> dict[str, str]:
    """판 번호와 이름공간을 검사하고 자리 표지에 채울 값을 낸다."""
    if parse_version(number) is None:
        raise ReleaseError(f"판 번호가 X.Y.Z 나 X.Y.Z-rc.N 꼴이 아니다: {number!r}")
    if _NAMESPACE.fullmatch(namespace) is None:
        raise ReleaseError(
            f"이미지 이름공간이 소문자·숫자·`._-` 로 된 이름 하나가 아니다: {namespace!r}"
        )
    return {VERSION_MARKER: number, NAMESPACE_MARKER: namespace}


def _write(target: Path, packed: bytes) -> Path:
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(packed)
    return target


def build_bundle(source: Path, out_dir: Path, number: str, namespace: str) -> Path:
    replacements = _replacements(number, namespace)
    root = f"agent-os-{number}"
    names, contents = _collect(source, root, replacements)
    return _write(out_dir / f"{root}.tar.gz", _pack(names, contents))


# ---------- 통합 배포의 묶음 ----------


@dataclass(frozen=True)
class RagEngineLock:
    """잠금 파일이 고정한 문서 검색 서버의 판."""

    version: str
    sha256: str
    url: str


def read_lock(path: Path) -> RagEngineLock:
    """`키=값` 줄과 `#` 로 시작하는 주석 줄로 된 잠금 파일을 읽는다."""
    try:
        lines = path.read_text(encoding="utf-8").splitlines()
    except UnicodeDecodeError as error:
        raise ReleaseError(f"{path.as_posix()} 를 읽지 못했다: {error}") from error
    values: dict[str, str] = {}
    for line in lines:
        key, separator, value = line.strip().partition("=")
        if separator and not key.startswith("#"):
            values[key] = value

    def field(key: str, valid: Callable[[str], bool]) -> str:
        value = values.get(key, "")
        if not valid(value):
            raise ReleaseError(f"{path.as_posix()} 의 {key} 가 없거나 꼴이 틀렸다: {value!r}")
        return value

    return RagEngineLock(
        version=field("RAG_ENGINE_VERSION", lambda value: parse_version(value) is not None),
        sha256=field("RAG_ENGINE_BUNDLE_SHA256", lambda v: _SHA256.fullmatch(v) is not None),
        url=field("RAG_ENGINE_BUNDLE_URL", lambda value: value.startswith("https://")),
    )


def _download(url: str) -> bytes:
    try:
        with urlopen(url, timeout=DOWNLOAD_TIMEOUT) as response:
            data: bytes = response.read()
    except (OSError, ValueError, http.client.HTTPException) as error:
        # `ValueError` 는 `urlopen` 이 주소의 꼴을 거절한 것이다
        raise ReleaseError(
            f"문서 검색 서버의 묶음을 받지 못했다({url}): {error}. "
            "GitHub 릴리스에 잠시 닿지 못한 것이면 같은 명령을 다시 친다(판 내기 워크플로에서 "
            "멈췄으면 `gh run rerun <실행 번호> --failed`). 404 면 잠금 파일(rag-engine.lock)의 "
            "RAG_ENGINE_BUNDLE_URL 과, 그 GitHub 릴리스가 지워졌거나 비공개가 되지 않았는지 "
            "본다. 손으로 칠 때는 이미 받은 파일을 --rag-engine-bundle 로 줘도 된다"
        ) from error
    return data


def _rag_engine_members(
    archive: tarfile.TarFile, top: str, root: str
) -> tuple[set[str], dict[str, bytes]]:
    """`top/` 아래의 항목을 `root` 아래의 폴더 이름과 파일 내용으로 옮긴다."""
    where = "문서 검색 서버의 묶음"
    names = {root}
    contents: dict[str, bytes] = {}
    for member in archive:
        parts = member.name.split("/")
        if parts[0] != top or any(part in ("", ".", "..") for part in parts):
            raise ReleaseError(f"{where}에 {top}/ 밖을 가리키는 이름이 있다: {member.name!r}")
        if not (member.isreg() or member.isdir()):
            raise ReleaseError(f"{where}에 링크나 특수 파일이 있다: {member.name!r}")
        relative = parts[1:]
        names |= _parents(root, "/".join(relative))
        target = "/".join([root, *relative])
        if member.isdir():
            names.add(target)
            continue
        opened = archive.extractfile(member)
        if opened is None or not relative or target in contents:
            raise ReleaseError(f"{where}의 파일 이름이 겹치거나 틀렸다: {member.name!r}")
        contents[target] = opened.read()
    both = sorted(names & contents.keys())
    if both:
        raise ReleaseError(f"{where}에 파일이면서 폴더인 이름이 있다: {both}")
    return names, contents


def _unpack_rag_engine(data: bytes, version: str, root: str) -> tuple[set[str], dict[str, bytes]]:
    """문서 검색 서버의 묶음(`rag-engine-<판>/` 하나)을 `root` 아래로 옮긴다.

    디스크에 풀지 않는다. 그 폴더 밖을 가리키는 이름, 링크와 특수 파일, 같은 파일이 두 번 든 것,
    파일 아래의 파일은 거절한다.
    """
    try:
        with tarfile.open(fileobj=io.BytesIO(data), mode="r:gz") as archive:
            return _rag_engine_members(archive, f"rag-engine-{version}", root)
    except (tarfile.TarError, EOFError, OSError, zlib.error) as error:
        raise ReleaseError(f"문서 검색 서버의 묶음을 압축 파일로 읽지 못했다: {error}") from error


def _reference_files(
    reference: Path, root: str, replacements: Mapping[str, str]
) -> tuple[set[str], dict[str, bytes]]:
    """`REFERENCE_FILES` 를 읽어 `root` 아래의 폴더 이름과 파일 내용으로 낸다.

    잠금 파일은 사본이라 그대로 담고, 나머지는 자리 표지를 채운다.
    """
    names: set[str] = set()
    contents: dict[str, bytes] = {}
    for name in REFERENCE_FILES:
        path = reference / name
        if path.is_symlink() or (path.parent != reference and path.parent.is_symlink()):
            raise ReleaseError(f"심볼릭 링크는 묶음에 담지 않는다: {path}")
        data = path.read_bytes()
        contents[f"{root}/{name}"] = data if name == LOCK_FILE else _fill(data, replacements, name)
        names |= _parents(root, name)
    return names, contents


def build_reference_bundle(
    reference: Path,
    standalone: Path,
    out_dir: Path,
    number: str,
    namespace: str,
    rag_engine_bundle: Path | None = None,
) -> Path:
    """통합 배포의 묶음을 짓는다. 검사를 모두 지난 뒤에야 `out_dir` 에 쓴다."""
    replacements = _replacements(number, namespace)
    missing = [
        (reference / name).as_posix()
        for name in REFERENCE_FILES
        if not (reference / name).is_file()
    ]
    if missing:
        raise ReleaseError(f"통합 배포의 묶음에 담을 파일이 없다: {', '.join(missing)}")
    lock = read_lock(reference / LOCK_FILE)
    root = f"agent-os-reference-{number}"
    names, contents = _collect(standalone, f"{root}/agent-os", replacements)
    own_names, own_contents = _reference_files(reference, root, replacements)
    if rag_engine_bundle is None:
        data = _download(lock.url)
    else:
        data = rag_engine_bundle.read_bytes()
    digest = hashlib.sha256(data).hexdigest()
    if digest != lock.sha256:
        raise ReleaseError(
            f"문서 검색 서버의 묶음의 해시가 잠금 파일과 다르다: {digest} (잠금 파일 {lock.sha256})"
        )
    rag_names, rag_contents = _unpack_rag_engine(data, lock.version, f"{root}/rag-engine")
    packed = _pack(names | own_names | rag_names, {**contents, **own_contents, **rag_contents})
    return _write(out_dir / f"{root}.tar.gz", packed)


# ---------- 번호 태그 판정 ----------


def judge_number_tag(exit_code: int, output: str, pushed_digest: str) -> TagVerdict:
    """번호 태그 조회(`docker buildx imagetools inspect`)의 결과로 할 일을 가른다.

    "없다" 는 종료 코드가 1 이고 마지막 줄이 `: not found` 로 끝날 때뿐이다. 종료 코드는 없음과
    실패가 모두 1 이라 가르지 못하지만, 1 이 아니면(셸이 docker 를 못 찾은 127 등) 조회 자체가
    돌지 못한 것이라 없다고 읽지 않는다. 같은 digest 면 그대로 두고, 다른 digest 면 거부하고,
    읽지 못하면 붙이지 않는다.
    """
    if _DIGEST.fullmatch(pushed_digest) is None:
        raise ReleaseError(
            f"올린 digest 가 sha256:<소문자 16진 64자> 꼴이 아니다: {pushed_digest!r}"
        )
    lines = [line.rstrip() for line in output.splitlines() if line.strip()]
    if exit_code == 0:
        for line in lines:
            found = _DIGEST_LINE.match(line)
            if found is not None:
                return TagVerdict.KEEP if found.group(1) == pushed_digest else TagVerdict.REJECT
        return TagVerdict.HOLD
    if exit_code == 1 and lines and lines[-1].endswith(_NOT_FOUND):
        return TagVerdict.ATTACH
    return TagVerdict.HOLD


# ---------- 명령줄 ----------


def _parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="tools/release.py", description="판 내기 도구")
    commands = parser.add_subparsers(dest="command", required=True)
    number = commands.add_parser("number", help="판을 낼지와 다음 판 번호를 낸다")
    number.add_argument("--repo", default=".")
    number.add_argument("--head", default="HEAD")
    notes = commands.add_parser("notes", help="릴리스 노트의 글을 낸다")
    notes.add_argument("--number", required=True)
    notes.add_argument("--repo", default=".")
    notes.add_argument("--head", default="HEAD")
    notes.add_argument("--grype", action="append", default=[], help="이미지 이름=Grype JSON 경로")
    bundle = commands.add_parser("bundle", help="배포 파일 묶음을 짓는다")
    bundle.add_argument("--number", required=True)
    bundle.add_argument("--namespace", required=True)
    bundle.add_argument("--source", default=DEFAULT_SOURCE)
    bundle.add_argument("--out", default=".")
    reference = commands.add_parser("reference-bundle", help="통합 배포의 묶음을 짓는다")
    reference.add_argument("--number", required=True)
    reference.add_argument("--namespace", required=True)
    reference.add_argument("--source", default=DEFAULT_SOURCE, help="단독 배포의 틀 폴더")
    reference.add_argument("--reference", default=REFERENCE_SOURCE, help="통합 배포의 파일 폴더")
    reference.add_argument("--rag-engine-bundle", help="이미 받은 문서 검색 서버의 묶음")
    reference.add_argument("--out", default=".")
    return parser


def _grype_reports(specs: Sequence[str]) -> dict[str, str]:
    reports: dict[str, str] = {}
    for spec in specs:
        name, separator, path = spec.partition("=")
        if not separator or not name or not path:
            raise ReleaseError(f"--grype 는 NAME=PATH 꼴이다: {spec!r}")
        try:
            reports[name] = Path(path).read_text(encoding="utf-8")
        except (OSError, UnicodeDecodeError) as error:
            raise ReleaseError(f"{name} 의 grype 결과를 읽지 못했다: {error}") from error
    return reports


def _number_command(repo: Path, head: str) -> int:
    plan = plan_release(repo, head)
    lines = {
        "release": "true" if plan.release else "false",
        "number": plan.number or "",
        "tag": plan.tag or "",
        "previous_tag": plan.previous_tag or "",
    }
    for key, value in lines.items():
        print(f"{key}={value}")
    return 0


def _run_command(args: argparse.Namespace) -> int:
    if args.command == "number":
        return _number_command(Path(args.repo), args.head)
    if args.command == "notes":
        text = render_notes(Path(args.repo), args.number, _grype_reports(args.grype), args.head)
        sys.stdout.write(text)
        return 0
    if args.command == "bundle":
        print(build_bundle(Path(args.source), Path(args.out), args.number, args.namespace))
        return 0
    if args.command == "reference-bundle":
        given = args.rag_engine_bundle
        target = build_reference_bundle(
            Path(args.reference),
            Path(args.source),
            Path(args.out),
            args.number,
            args.namespace,
            None if given is None else Path(given),
        )
        print(target)
        return 0
    raise AssertionError(f"갈래가 없는 하위 명령: {args.command}")


def main(argv: Sequence[str]) -> int:
    args = _parser().parse_args(list(argv))
    try:
        return _run_command(args)
    except (ReleaseError, OSError) as error:  # OSError: 파일을 읽고 쓰다 나는 오류
        print(f"{PREFIX}{error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    for stream in (sys.stdout, sys.stderr):
        if isinstance(stream, io.TextIOWrapper):  # 윈도 콘솔의 cp949 로 한국어가 깨지지 않게 한다
            stream.reconfigure(encoding="utf-8")
    raise SystemExit(main(sys.argv[1:]))
