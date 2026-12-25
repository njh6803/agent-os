"""CI 가 검사를 줄여 돌지 정한다. `ci.yml` 의 `scope` 잡이 부른다(ADR 0035 이력 2026-12-25).

줄이는 것은 셋이 다 맞을 때뿐이다. PR 이벤트이고, 받는 브랜치가 dev 이고, 갈라진
자리(merge-base)부터 PR 의 끝까지 바뀐 파일이 모두 문서(`tools/repo_docs.py` 의 `is_document`)일
때다. 이름 바꾸기는 옛 경로와 새 경로를 함께 센다. 바뀐 파일이 없거나 git 이 답하지 못하면 전부
돌린다.

답은 `$GITHUB_OUTPUT` 에 `narrow`(`true`·`false`)와 `marker`(pytest 의 `-m` 에 넘길 식, 전부 돌면 빈
값)로 적고, 같은 답과 까닭을 stdout 에 한 줄 낸다. 종료 코드는 0 이다. 이 도구가 죽으면 `scope` 잡이
빨갛고 `verify` 가 막는다.

의존성을 깔기 전의 러너에서 `python3` 으로 돌아 표준 라이브러리만 쓴다.

못 보는 것. PR 의 받는 브랜치를 바꾼 것은 모른다. 그때는 CI 가 다시 돌지 않아 앞의 답이 남는다.
문서의 내용을 읽지 않으므로, 문서를 읽는데 `repo_docs` 마커가 없는 시험은 줄인 실행에서 빠진다(병합
뒤 dev 의 CI 가 돈다).
"""

from __future__ import annotations

import os
import subprocess
import sys
from collections.abc import Mapping
from dataclasses import dataclass
from pathlib import Path

if __package__ in (None, ""):  # 스크립트로 부르면 저장소 루트가 import 경로에 없다
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from tools.repo_docs import DOCUMENT_TESTS, is_document  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
GIT_SECONDS = 60
NARROWABLE_BASE = "dev"


@dataclass(frozen=True)
class Scope:
    narrow: bool
    reason: str


def _full(reason: str) -> Scope:
    return Scope(narrow=False, reason=reason)


def changed_paths(root: Path, base: str, head: str) -> tuple[str, ...] | None:
    """`base` 와 갈라진 자리부터 `head` 까지 바뀐 파일. 이름 바꾸기는 지움과 더함 둘로 낸다. git 이
    답하지 못하면 `None`."""
    try:
        done = subprocess.run(
            ["git", "diff", "--name-only", "--no-renames", "-z", f"{base}...{head}", "--"],
            cwd=root,
            stdout=subprocess.PIPE,
            check=True,
            timeout=GIT_SECONDS,
        )
    except (OSError, subprocess.SubprocessError):
        return None
    return tuple(name for name in done.stdout.decode("utf-8", "replace").split("\0") if name)


def judge(env: Mapping[str, str], root: Path) -> Scope:
    if env.get("GITHUB_EVENT_NAME") != "pull_request":
        return _full("PR 이 아니다")
    if env.get("PR_BASE_REF") != NARROWABLE_BASE:
        return _full(f"받는 브랜치가 {NARROWABLE_BASE} 가 아니다")
    base, head = env.get("PR_BASE_SHA", ""), env.get("PR_HEAD_SHA", "")
    if not base or not head:
        return _full("PR 의 커밋을 받지 못했다")
    paths = changed_paths(root, base, head)
    if paths is None:
        return _full("git 이 바뀐 파일을 답하지 못했다")
    if not paths:
        return _full("바뀐 파일이 없다")
    others = [path for path in paths if not is_document(path)]
    if others:
        return _full(f"문서가 아닌 파일이 있다: {others[0]!r} 등 {len(others)}개")
    return Scope(narrow=True, reason=f"바뀐 파일 {len(paths)}개가 모두 문서다")


def main(env: Mapping[str, str], root: Path) -> int:
    scope = judge(env, root)
    narrow = "true" if scope.narrow else "false"
    marker = DOCUMENT_TESTS if scope.narrow else ""
    if output := env.get("GITHUB_OUTPUT"):
        with open(output, "a", encoding="utf-8", newline="\n") as file:
            file.write(f"narrow={narrow}\nmarker={marker}\n")
    print(f"narrow={narrow}: {scope.reason}")
    return 0


if __name__ == "__main__":
    sys.exit(main(os.environ, ROOT))
