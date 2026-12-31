"""PR의 검사와 리뷰 봇이 모두 끝날 때까지 기다렸다가 결과를 한 번 찍고 끝난다.

Bash 도구의 `run_in_background`로 띄운다. 그 도구는 띄운 명령이 끝나면 세션을 다시 부르므로
(2026-10-13 데스크톱 앱 세션에 실린 Bash 도구 설명을 읽었다), 사람이 "CI 끝났어"로 깨우던
자리를 이 도구의 종료가 맡는다. 기다리는 동안 모델은 돌지 않는다.

왜 앱의 감시로 안 되나. 앱의 PR 감시(auto_fix)가 세션을 깨우는 계기로 도구 설명이 드는 것은 CI
실패, 충돌, 리뷰 코멘트이고 초록 완료는 들지 않는다(같은 날 읽은 `set_monitor` 도구 설명). PR
구독은 연 지 몇 분 뒤에 생겨 그 전에 끝난 첫 푸시의 CI는 알림이 없었다(대기열 37의 4회차). 앱 지침은
세션이 CI를 스케줄하거나 `gh`로 폴링하지 말라고 하는데, 이 도구는 그 지침과 어긋난다. 사용자가 자동
대기를 요청해 들였다(일지 2026-10-13-38). 앱의 감시가 초록 완료로도 깨우게 되면 이 도구를 걷어 낸다.

CodeRabbit의 상태. 푸시마다 리뷰 없이 `success`와 설명 `Review skipped: …`를 먼저 달고,
`@coderabbitai review`를 남기면 `pending`(`Review in progress`)을 거쳐 `success`의 `Review rate
limited`(한도 초과, 리뷰 없음)나 `Review completed`로 끝난다. 상태만 보면 셋 다 `success`라
설명을 함께 읽는다. 시간과 빈도는 `.scratch/harness/probes/ci_wait/check_timing.py`와 그 README 행이
원천이다.

CodeRabbit은 2026-10-26 무렵부터 결과를 상태가 아니라 체크 런으로 내기도 한다. combined status는
비고, 설명 자리에는 체크 런의 `output.title`이 온다. 건너뜀은 `skipped`와 `Review skipped: …`,
한도는 `neutral`과 `Review rate limited`, 리뷰를 마치면 `success`와 `Finished`다(PR #489·#401·#405
의 헤드에서 `gh api …/commits/<헤드>/check-runs`로 손으로 봤다, 대기열 499). 제목이 비지 않은
체크 런은 제목을 설명으로 읽는다.

위의 `neutral` 체크 런 없이, 요청한 뒤 한도에 걸려도 체크 런 제목이 요청 전과 같은 `Review
skipped: …`로 남을 때가 있다. 그때 한도는 PR의 CodeRabbit 요약 코멘트에 적힌다. 그 구간은
`rate limited by coderabbit.ai` 표지의 줄 둘 사이이고 안에 `between <base> and <head>`가 있다
(PR #742·#744·#755·#762·#764·#771·#780·#787의 요약 코멘트를 `gh api`로 손으로 봤다). PR
#721은 요약 코멘트의 체크박스 글자(`Review rate limited`)로만 알렸다. 한도 구간은 요청 뒤
7~34초에 쓰였고, 다시 요청해도 CodeRabbit이 코멘트를 고치기 전까지 앞 구간이 남았다(#739·
#742·#744·#755·#762·#764·#766·#771·#780·#787 요약 코멘트의 편집 이력을 `gh api graphql`의
`userContentEdits`로 손으로 봤다).

판정. PR(`gh api repos/{owner}/{repo}/pulls/<N>`)에서 헤드와 충돌(`mergeable`)을 읽고, 그 헤드의
combined status(`commits/<헤드>/status`, 맥락마다 마지막 상태와 설명)와 체크 런
목록(`commits/<헤드>/check-runs`)에서 검사를 읽는다. 이것을 `interval`초마다 되풀이한다. 모두
REST다. `gh pr view`와 `gh pr checks`가 쓰는 GraphQL은 클라우드 세션에서 HTTP 403이다
(`.claude/rules/tools.md` 클라우드 항목). gh와 git 호출 하나는 `CALL_TIMEOUT`초에서 끊고 실패로
센다. 멈춘 호출은 돌아오지 않아 대기의 시간 제한에도 걸리지 않는다(PR 직전 버그 리뷰). 목록이 한
쪽(100개)을 넘으면 못 읽은 검사가 있어 이것도 실패로 센다. 체크 런은 다시 돌린 잡의 회차까지
모두(`filter=all`) 읽어, check suite 와 이름이 같은 것 가운데 번호가 가장 큰 회차만 센다. 기본값
`filter=latest`가 도는 새 회차와 끝난 옛 회차 가운데 어느 쪽을 내는지 재지 않아, 옛 초록을 읽을 수
있는 길을 두지 않았다. 최근 PR 헤드 121개(회차가 여럿인 것 57개, 가장 긴 목록 40개)에서 고른 것이
`filter=latest`의 것과 모두 같았다(2026-12-29 손으로 봤다. 모두 끝난 뒤의 목록이다).
- PR 헤드가 로컬 `HEAD`(`--head`로 바꾼다)와 다르면 기다린다. 푸시 직후에는 PR이 옛 헤드를
  가리켜, 옛 헤드의 초록을 보고 끝나면 초록 착시다. 처음부터 다른 채 `head_grace`초가 지나면
  기다릴 수 없다고 끝나고(푸시하지 않았거나 다른 커밋을 푸시했다), 같다가 바뀌면 새 푸시라 곧바로
  끝난다.
- 기대 이름(`EXPECTED`, `--expect`로 바꾼다)이 모두 나타났고, 나타난 검사가 모두 끝났고, 설명이
  `UNREQUESTED_PREFIX`로 시작하는 상태가 없으면 끝이다. 나타난 것만 보면 푸시 직후의 빈 목록이나
  아직 붙지 않은 검사 앞에서 끝났다고 한다. `verify`는 CI 잡을 모으는 잡이다.
- 나머지가 다 끝났는데 대기를 띄운 지 `request_grace`초(90)가 지나도 건너뜀 상태가 남았으면 더
  기다리지 않는다. 요청이 닿아 `Review in progress`가 되기까지 수십 초가 걸려(같은 프로브), 요청하고
  곧바로 다시 띄운 대기의 첫 조회는 아직 건너뜀을 볼 수 있다. `verify`는 needs가 끝난 뒤에야
  목록에 나타났다(PR #223에서 `gh pr checks`로 손으로 봤다).
- 그때 건너뜀이 CodeRabbit뿐이면 PR 코멘트를 모든 쪽까지 읽는다(`fetch_comments`,
  `coderabbit_request`). 이 헤드의 요청은 봇이 아닌 사람의 코멘트가 `REVIEW_REQUESTS`로 시작하고
  그 헤드의 건너뜀이 생긴 때와 같거나 늦은 것이다. 요청이 없으면 `리뷰가 요청되지 않았다`로
  끝난다. 한도는 가장 늦은 요청보다 뒤(같은 초는 뺀다)에 고친 요약 코멘트에서만 읽는다. 한도 구간이
  이 헤드를 적었거나, 한도 구간 없이 체크박스 글자가 있으면 통과이고 끝 줄에
  `CodeRabbit: Review rate limited(…)`를 적는다. 그 밖이면 `요청했는데 시작되지 않았다`로 끝난다.
  코멘트 읽기가 연달아 `max_fetch_errors`번 실패하면 통과시키지 않고 `한도인지 읽지 못했다`로
  끝난다.
- 나머지가 다 끝났고 실패가 있으면 리뷰 요청을 기다리지 않고 실패로 끝난다. 고쳐서 다시 푸시할
  헤드라 요청은 한도만 쓴다.
- 충돌이면 기다리지 않는다. 충돌한 PR에는 `pull_request` 워크플로가 돌지 않고(일지 2026-10-12-34),
  끝난 검사가 있어도 main을 합쳐야 병합할 수 있다.
- 끝난 검사의 결과가 `PASSING`이면 통과, 그 밖은 실패다. 같은 이름이 둘이면 끝나지 않은 쪽,
  다음으로 실패한 쪽을 든다. 예외는 새 실행에 밀려 취소된 검사다. 같은 워크플로의 같은 이름이 더
  늦게 시작했으면 앞의 `CANCELLED`는 세지 않는다. 체크 런에는 워크플로 이름이 없어, 취소된 것이
  있을 때만 그 헤드의 워크플로 실행(`actions/runs?head_sha=<헤드>`)을 더 읽어 `check_suite_id`로
  잇는다. 다른 결과는 뒤에 성공이 있어도 센다. 출시 PR은
  같은 헤드에 `ci`의 push 실행과 pull_request 실행이 함께 남아, 마지막 것만 보면 한쪽의 실패가
  가려진다.
- 또 하나의 예외는 계정 한도로 빨간 claude-review다. 그 실행은 리뷰를 시작하지 못하고 끝나, 그
  빨강은 지적이 아니라 리뷰 없음이다(`docs/constitution/operations.md` 리뷰 파이프라인 3, 대기열
  327). claude-review가 빨가면 체크 런의 `details_url`에서 잡 번호를 꺼내
  `gh run view --job <잡> --log`를 잡마다 한 번 읽는다. 결과 블록(`"type": "result"`)이
  `"is_error": true`, `"terminal_reason": "api_error"`이고 `result`가 `LIMIT_PREFIX`로 시작하면
  실패로 세지 않는다. 그러면 위의 갈래대로 CodeRabbit과 나머지 검사를 마저 기다리고, 통과 줄 끝에
  한도로 리뷰 없음이라는 것과 그 문구(풀리는 시각이 든다)를 적는다. 다른 실패나 시간 초과로 끝나면
  그 사실은 끝 줄 앞의 줄에 남는다. 같은 이름의 빨간 잡이 여럿이면 모두 한도일 때만 빼고, 하나라도
  한도가 아니면 실패로 센다. 로그 읽기가 실패하면 PR 조회처럼 모두 `max_fetch_errors`번까지 다음
  조회에서 다시 읽고, 그래도 읽지 못했거나 잡 주소가 없으면 가르지 못한 것이라 실패로 세며 그 이유를
  끝 줄 앞에 적는다. 가르지 못한 잡은 다른 검사를 기다리는 동안에도 다시 읽지 않는다. 한도로
  잘못 읽어 통과시키면 리뷰 없는 병합으로 이어져, 모를 때는 실패 쪽이다. 이 모양은 PR #292의 실행
  39047880157(한도)과 PR #278의 실행 38878140947(리뷰를 마친 초록)의 잡 로그로 손으로 봤다.

종료 코드는 0 통과, 1 실패나 충돌, 2 인자 오류, 3 시간 초과, 4 기다릴 수 없음(gh가 연달아
실패했다, 헤드가 다르거나 바뀌었다, 리뷰가 요청되지 않았거나 시작되지 않았거나 한도인지 읽지
못했다, 로컬 HEAD를 읽지 못했다)이다. 출력의
마지막 줄은 `끝:`으로 시작하는 결과와 다음 할 일 한 줄이다. 통과면 상태의 설명(리뷰를 했는지)을
붙인다. 예외는 argparse가 직접 찍는 인자 오류다.

못 보는 것.
- 기대 이름 밖에서 늦게 붙는 검사. 다른 검사가 다 끝난 뒤에 나타나면 그 전에 끝났다고 한다.
- 이름이 바뀐 기대 검사. 끝내 나타나지 않아 시간 초과로 끝나고, 출력에 빠진 이름을 적는다.
- 요청이 늦게 닿은 리뷰. 나머지 검사가 끝나고 요청 유예가 지날 때까지 건너뜀 상태면 요청했는데
  시작되지 않았다고 끝난다.
- 건너뜀이 생기기 전에 남긴 요청 코멘트. 앞 헤드의 요청과 가를 수 없어 요청이 없다고 끝난다. 다시
  요청하면 센다. 손으로 본 여덟 PR에서는 요청이 건너뜀 체크 런이 시작한 때와 같거나 늦었다.
- 요청 뒤에 다른 까닭으로 고친 요약 코멘트. 옛 한도 구간이 남아 있으면 지금의 것으로 읽는다. 손으로
  본 편집 이력에는 요청 없이 뒤에 다시 고친 것이 있었다. 한도 구간에는 어느 요청의 답인지 가를
  값이 없고 CodeRabbit은 요청마다 답글을 달지 않는다(PR #766·#787의 코멘트 목록을 손으로 봤다).
  이때 통과해도 결과는 한도 통과와 같이 CodeRabbit 리뷰 없는 병합이다.
- 한도 표지의 다른 모양. 위 두 모양이 아니면 `요청했는데 시작되지 않았다`로 끝난다.
- `gh api --paginate`가 쪽을 하나의 배열로 합치지 않는 gh. 2.98.0이 합치는 것을 손으로 봤다.
  합치지 않으면 출력이 JSON이 아니라 읽지 못한 것으로 끝나고 통과하지 않는다.
- 리뷰가 진행 중일 때의 체크 런 제목. 보지 못했다. 진행 중은 제목이 아니라 `status`가
  `completed`가 아닌 것으로 판정한다.
- 파일 수 한도(`Review skipped: … files exceed the limit …`)의 체크 런 모양. 보지 못했다. 제목이
  `Review skipped`로 시작하면 요청 전의 건너뜀과 같이 읽혀, 이 도구는 다시 요청하라고 끝낸다
  (대기열 374는 만료됐고 이 변경이 고치지 않았다).
- 한 실행 안의 이름이 같은 서로 다른 잡. 회차로 보고 번호가 큰 것만 세어, 앞의 실패를 놓친다. 이
  저장소의 워크플로에는 잡의 `name:`과 `matrix`가 없어 이름이 겹치지 않는다.
- GitHub이 아직 셈하지 않은 충돌. `mergeable`이 null이면 충돌이 아닌 것으로 본다. 기다리는 중이면
  다음 조회가 다시 읽지만, 검사가 이미 다 끝났으면 그 조회에서 통과로 끝난다.
- 충돌은 한 번의 조회로 판정한다. 충돌을 풀고 푸시한 직후의 조회가 옛 헤드 기준의 충돌을
  읽는지는 재지 않았다. 틀리면 대기를 한 번 더 띄운다.
- 리뷰 코멘트의 내용. 끝났다는 것만 알리고, 코멘트는 깨어난 세션이 읽는다
  (`docs/constitution/operations.md` 리뷰 파이프라인 3).
- 주간 한도 밖의 한도 문구. `LIMIT_PREFIX`로 시작하지 않는 결과(다른 한도의 문구를 포함해)는
  진짜 실패로 센다. 실행 로그에서 본 한도 문구는 `LIMIT_PREFIX` 주석의 실행 셋에 나온 주간 한도의
  것뿐이다.
- 결과 블록 밖의 한도 문구. Claude가 읽은 파일이나 다른 단계의 출력에만 그 문구가 있으면 실패로
  센다.
- 같은 이름의 새 실행. 실패한 실행과 뒤에 새로 선 실행의 통과가 함께 남으면 실패로 든다.
- 같은 초에 시작한 취소와 새 실행, 새 실행이 목록에 나타나기 전의 조회, 워크플로 실행 목록에 없는
  취소. 취소를 실패로 센다.
- 밀리지 않은 취소. 이벤트는 가르지 않아, 출시 PR의 push 실행과 pull_request 실행처럼 같은
  워크플로의 같은 이름이 나란히 돌다 먼저 시작한 쪽이 취소된 것도 밀린 것으로 본다. 뒤에 시작한
  것이 건너뜀(`SKIPPED`)이어도 같다.
- 세션이 꺼진 뒤의 완료. 대기는 그 세션의 백그라운드 작업이다. 세션을 닫은 뒤 대기가 어떻게
  되는지는 재지 않았다.

쓰임: `uv run python tools/wait_ci.py <PR 번호>`를 Bash 도구의 `run_in_background`로 띄운다.
`--expect`는 이 도구를 복사한 저장소(KICKOFF.md)가 자기 검사 이름을 줄 때, `--interval`은 손으로
돌려 볼 때 쓴다.
"""

from __future__ import annotations

import argparse
import io
import json
import re
import subprocess
import sys
import time
from collections.abc import Callable, Collection, Sequence
from dataclasses import dataclass
from enum import Enum, auto

type Json = dict[str, Json] | list[Json] | str | int | float | bool | None

EXPECTED = ("verify", "claude-review", "CodeRabbit")
PASSING = frozenset({"SUCCESS", "NEUTRAL", "SKIPPED"})
# 리뷰를 요청받기 전의 CodeRabbit 상태 설명. 상태는 SUCCESS 라 결과만 보면 끝난 것으로 읽힌다.
UNREQUESTED_PREFIX = "Review skipped"
# 외부 명령(gh, git) 하나의 시간 제한(초). 멈춘 호출은 돌아오지 않아 대기의 시간 제한에도 걸리지
# 않는다.
CALL_TIMEOUT = 60.0
# 계정 한도로 빨갤 수 있는 리뷰 검사와, 그 잡 로그의 결과 블록이 한도일 때 `result` 의 머리.
# 실행 38120400317(PR #172)·39045944809·39047880157(PR #292)에서 이 문구였다.
REVIEW_CHECK = "claude-review"
LIMIT_PREFIX = "You've hit your weekly limit"
LIMIT_REASON = "api_error"
JOB_URL = re.compile(r"/actions/runs/\d+/job/(\d+)")
# `gh run view --job <잡> --log` 의 줄마다 붙은 "<잡>\t<단계>\t<시각> " 접두.
# tools/gh_run_summary.py 의 PREFIX 와 같다. 이 도구는 스크립트로 돌아 그 모듈을 import 하지 못한다.
LOG_PREFIX = re.compile(r"^[^\t]*\t[^\t]*\t\S*\s?")
CODERABBIT = "CodeRabbit"
CODERABBIT_LOGIN = "coderabbitai[bot]"
REVIEW_REQUESTS = ("@coderabbitai review", "@coderabbitai full review")
# 요약 코멘트와 한도 구간의 표지. 줄 전체로만 맞춘다. 이 도구를 고치는 PR 의 요약은 같은 글자를
# 인용한다.
SUMMARY_MARK = "<!-- This is an auto-generated comment: summarize by coderabbit.ai -->"
LIMIT_BLOCK = re.compile(
    r"^<!-- This is an auto-generated comment: rate limited by coderabbit\.ai -->$(.*?)"
    r"^<!-- end of auto-generated comment: rate limited by coderabbit\.ai -->$",
    re.MULTILINE | re.DOTALL,
)
REVIEWED_RANGE = re.compile(r"\bbetween [0-9a-f]{40} and ([0-9a-f]{40})\b")
NEXT_REVIEW = re.compile(r"Next (?:included )?review available in [^*.\n]+")
LIMIT_CHECKBOX = re.compile(
    r'^(?:> )?- \[[ xX]\] <!-- \{"checkboxId".*--> Review rate limited\b', re.MULTILINE
)

EXIT_PASSED = 0
EXIT_FAILED = 1
EXIT_USAGE = 2
EXIT_TIMED_OUT = 3
EXIT_CANNOT_WAIT = 4


class FetchError(Exception):
    """gh 가 PR 이나 상태를 읽지 못했다."""


@dataclass(frozen=True)
class Snapshot:
    """한 번 읽은 PR.

    checks 는 이름에서 결과로 가고, 끝나지 않은 검사는 None 이다. notes 는 상태의 이름에서 그
    설명으로, 제목이 있는 체크 런은 이름에서 `output.title` 로 간다.
    failed_jobs 는 체크 런의 이름에서, 끝나서 빨간 그 이름의 실행마다 `details_url` 의 잡
    번호(주소가 없으면 None)로 간다. since 는 notes 의 이름에서 그 설명을 단 때(체크 런의
    `started_at`, 상태의 `created_at`)로 간다.
    """

    head: str
    conflicting: bool
    checks: dict[str, str | None]
    notes: dict[str, str]
    failed_jobs: dict[str, tuple[str | None, ...]]
    since: dict[str, str]


@dataclass(frozen=True)
class Verdict:
    done: bool
    failed: tuple[str, ...]
    pending: tuple[str, ...]
    missing: tuple[str, ...]
    unrequested: tuple[str, ...]


@dataclass(frozen=True)
class Options:
    expected: tuple[str, ...]
    timeout: float
    interval: float
    head_grace: float
    request_grace: float
    max_fetch_errors: int


def _text(value: Json) -> str:
    return value if isinstance(value, str) else ""


def _objects(value: Json) -> list[dict[str, Json]]:
    return [item for item in value if isinstance(item, dict)] if isinstance(value, list) else []


def _run_result(run: dict[str, Json]) -> str | None:
    if _text(run.get("status")) != "completed":
        return None
    return _text(run.get("conclusion")).upper() or "UNKNOWN"


def _worse(left: str | None, right: str | None) -> str | None:
    if left is None or right is None:
        return None
    return right if left in PASSING else left


def _suite(run: dict[str, Json]) -> int | None:
    suite = run.get("check_suite")
    number = suite.get("id") if isinstance(suite, dict) else None
    return number if isinstance(number, int) else None


def _last_attempts(check_runs: Json) -> list[dict[str, Json]]:
    """다시 돌린 잡의 마지막 회차만 남긴다. 회차끼리는 check suite 와 이름이 같고 뒤의 것이 번호가
    크다. 번호나 check suite 를 모르는 것은 빼지 않는다."""
    unknown: list[dict[str, Json]] = []
    last: dict[tuple[int, str], tuple[int, dict[str, Json]]] = {}
    for run in _objects(check_runs):
        suite, number = _suite(run), run.get("id")
        if suite is None or not isinstance(number, int):
            unknown.append(run)
            continue
        key = (suite, _text(run.get("name")))
        if key not in last or number > last[key][0]:
            last[key] = (number, run)
    return [*unknown, *(run for _, run in last.values())]


def _without_superseded(
    check_runs: Sequence[dict[str, Json]], workflow_runs: Json
) -> list[dict[str, Json]]:
    """새 실행에 밀려 취소된 체크 런을 뺀다.

    같은 워크플로의 같은 이름이 더 늦게 시작했으면 앞의 취소는 밀린 것이다. 체크 런에는 워크플로
    이름이 없어, 워크플로 실행의 `check_suite_id` 로 잇는다. 잇지 못한 취소는 빼지 않는다.
    """
    workflows: dict[int | None, str] = {}
    for workflow_run in _objects(workflow_runs):
        suite = workflow_run.get("check_suite_id")
        if isinstance(suite, int):
            workflows[suite] = _text(workflow_run.get("name"))
    latest: dict[tuple[str, str], str] = {}
    keyed: list[tuple[dict[str, Json], tuple[str, str] | None]] = []
    for run in check_runs:
        workflow = workflows.get(_suite(run))
        key = (workflow, _text(run.get("name"))) if workflow else None
        keyed.append((run, key))
        if key is not None:
            latest[key] = max(latest.get(key, ""), _text(run.get("started_at")))
    return [
        run
        for run, key in keyed
        if _run_result(run) != "CANCELLED"
        or key is None
        or _text(run.get("started_at")) >= latest[key]
    ]


def parse_snapshot(payload: Json) -> Snapshot:
    """`fetch_pr` 의 출력(PR 과, 그 헤드의 `statuses`·`check_runs`·`workflow_runs`)을 읽는다."""
    if not isinstance(payload, dict):
        raise FetchError(f"PR 응답이 객체가 아니다: {payload!r}")
    checks: dict[str, str | None] = {}
    failed_jobs: dict[str, tuple[str | None, ...]] = {}
    notes: dict[str, str] = {}
    since: dict[str, str] = {}

    def add(name: str, result: str | None) -> None:
        checks[name] = _worse(checks[name], result) if name in checks else result

    last_attempts = _last_attempts(payload.get("check_runs"))
    for run in _without_superseded(last_attempts, payload.get("workflow_runs")):
        name = _text(run.get("name"))
        result = _run_result(run)
        add(name, result)
        if result is not None and result not in PASSING:
            job = JOB_URL.search(_text(run.get("details_url")))
            failed_jobs[name] = (*failed_jobs.get(name, ()), job.group(1) if job else None)
        # CodeRabbit 은 결과를 `output.title` 로 내기도 한다. GitHub Actions 의 것은 제목이 없다.
        output = run.get("output")
        title = _text(output.get("title")).strip() if isinstance(output, dict) else ""
        if title:
            notes[name] = title
            since[name] = _text(run.get("started_at"))
    for status in _objects(payload.get("statuses")):
        name = _text(status.get("context"))
        state = _text(status.get("state")).upper()
        notes[name] = _text(status.get("description"))
        since[name] = _text(status.get("created_at"))
        add(name, None if state == "PENDING" else state or "UNKNOWN")
    head = payload.get("head")
    return Snapshot(
        head=_text(head.get("sha")) if isinstance(head, dict) else "",
        # null 은 GitHub 이 아직 셈하는 중이라 충돌이 아니다.
        conflicting=payload.get("mergeable") is False,
        checks=checks,
        notes=notes,
        failed_jobs=failed_jobs,
        since=since,
    )


def limit_message(lines: Sequence[str]) -> str | None:
    """잡 로그의 결과 블록이 API 오류이고 `result` 가 한도 문구면 그 문구를 낸다. 아니면 None.

    결과 블록은 들여 쓴 JSON 객체라, 접두를 뗀 줄이 `{` 인 데서 `}` 인 데까지를 객체 하나로
    읽는다(tools/gh_run_summary.py 의 `_blocks` 와 같은 모양). 객체 밖의 줄은 보지 않는다.
    """
    buffer: list[str] | None = None
    for raw in lines:
        line = LOG_PREFIX.sub("", raw, count=1).rstrip()
        if line == "{":
            buffer = [line]
            continue
        if buffer is None:
            continue
        buffer.append(line)
        if line != "}":
            continue
        try:
            block: Json = json.loads("\n".join(buffer))
        except ValueError:
            block = None
        buffer = None
        if not isinstance(block, dict) or block.get("type") != "result":
            continue
        result = block.get("result")
        failed = block.get("is_error") is True and block.get("terminal_reason") == LIMIT_REASON
        if failed and isinstance(result, str) and result.startswith(LIMIT_PREFIX):
            return result
    return None


class Asked(Enum):
    """이 헤드의 CodeRabbit 리뷰 요청을 가른 갈래."""

    NOT_REQUESTED = auto()
    NOT_STARTED = auto()  # 요청은 있고 그 요청의 한도 표지가 없다
    LIMITED = auto()  # detail 은 한도의 근거
    UNREADABLE = auto()  # detail 은 코멘트를 읽지 못한 이유


@dataclass(frozen=True)
class ReviewRequest:
    """이 헤드의 CodeRabbit 리뷰 요청을 가른 것."""

    asked: Asked = Asked.NOT_REQUESTED
    detail: str = ""


def coderabbit_request(comments: Json, head: str, since: str) -> ReviewRequest:
    """PR 코멘트에서 이 헤드의 요청과 한도를 읽는다. since 는 그 헤드의 건너뜀이 생긴 때다.

    since 를 모르면 앞 헤드의 요청과 가를 수 없어 요청이 없다고 낸다. 한도는 가장 늦은 요청
    뒤에 고친 요약 코멘트에서만 읽는다. 앞 요청의 한도 구간은 다시 요청해도 그대로 남는다.
    """
    asked: list[str] = []
    summaries: list[tuple[str, str]] = []
    for comment in comments if isinstance(comments, list) else []:
        if not isinstance(comment, dict):
            continue
        user = comment.get("user")
        login = _text(user.get("login")) if isinstance(user, dict) else ""
        bot = isinstance(user, dict) and user.get("type") == "Bot"
        body = _text(comment.get("body")).replace("\r\n", "\n")
        created = _text(comment.get("created_at"))
        if not bot and body.strip().startswith(REVIEW_REQUESTS) and since and created >= since:
            asked.append(created)
        if login == CODERABBIT_LOGIN and SUMMARY_MARK in body.split("\n"):
            summaries.append((body, _text(comment.get("updated_at"))))
    if not asked:
        return ReviewRequest()
    latest = max(asked)
    for body, updated in summaries:
        # 같은 초에 고친 것도 뺀다. 손으로 본 답은 요청 뒤 7초 이상에 쓰였다.
        if updated <= latest:
            continue
        block = LIMIT_BLOCK.search(body)
        if block is None:
            # 체크박스 모양에는 커밋 범위가 없어 고친 때로만 묶는다.
            if LIMIT_CHECKBOX.search(body):
                return ReviewRequest(Asked.LIMITED, "요약 코멘트의 체크박스")
        elif head in REVIEWED_RANGE.findall(block.group(1)):
            waiting = NEXT_REVIEW.search(block.group(1))
            reason = waiting.group(0) if waiting else "요약 코멘트의 한도 구간"
            return ReviewRequest(Asked.LIMITED, reason)
    return ReviewRequest(Asked.NOT_STARTED)


def judge(snapshot: Snapshot, expected: Sequence[str], excused: Collection[str] = ()) -> Verdict:
    """excused 는 계정 한도로 빨개 실패로 세지 않을 이름이다."""
    pending = tuple(name for name, result in snapshot.checks.items() if result is None)
    failed = tuple(
        name
        for name, result in snapshot.checks.items()
        if result is not None and result not in PASSING and name not in excused
    )
    missing = tuple(name for name in expected if name not in snapshot.checks)
    unrequested = tuple(
        name for name, note in snapshot.notes.items() if note.startswith(UNREQUESTED_PREFIX)
    )
    return Verdict(
        done=not pending and not missing and not unrequested,
        failed=failed,
        pending=pending,
        missing=missing,
        unrequested=unrequested,
    )


def _report(number: str, snapshot: Snapshot) -> list[str]:
    lines = [f"PR #{number} 헤드 {snapshot.head[:7]}"]
    for name, result in sorted(snapshot.checks.items()):
        note = f" ({snapshot.notes[name]})" if snapshot.notes.get(name) else ""
        lines.append(f"  {name} {'진행 중' if result is None else result}{note}")
    return lines


def _settle(
    number: str,
    snapshot: Snapshot,
    elapsed: float,
    options: Options,
    review: Review,
    ask: Callable[[str, str], ReviewRequest | None],
) -> tuple[int, list[str]] | None:
    """헤드가 맞는 PR 로 끝낼지 정한다. 더 기다리면 None. review 는 빨간 리뷰 검사를 가른 것이다.

    ask 는 헤드와 건너뜀이 생긴 때를 받아 CodeRabbit 요청을 내고, 다시 읽어야 하면 None 이다.
    """
    limited = review.outcome is Outcome.LIMIT
    verdict = judge(snapshot, options.expected, excused=(REVIEW_CHECK,) if limited else ())
    lines = _report(number, snapshot)
    if limited:
        lines.append(f"  {REVIEW_CHECK} 은 계정 한도로 리뷰 없음: {review.detail}")
    if review.outcome is Outcome.UNCLEAR:
        lines.append(f"  {REVIEW_CHECK} 이 한도인지 가르지 못했다: {review.detail}")
    if snapshot.conflicting:
        return EXIT_FAILED, [*lines, "끝: 충돌. PR 의 기준 브랜치를 합치고 푸시한 뒤 다시 띄운다"]
    settled = not verdict.pending and not verdict.missing
    # 실패가 있으면 리뷰 요청을 기다리지 않는다. 고쳐서 다시 푸시할 헤드라 요청은 한도만 쓴다.
    if settled and verdict.failed:
        return EXIT_FAILED, [*lines, f"끝: 실패 {', '.join(verdict.failed)}"]
    reviewless = f". {REVIEW_CHECK}: 계정 한도로 리뷰 없음({review.detail})" if limited else ""

    def passed(notes: dict[str, str]) -> str:
        described = "".join(f". {name}: {note}" for name, note in sorted(notes.items()))
        return f"끝: 모두 통과{described}{reviewless}"

    if verdict.done:
        return EXIT_PASSED, [*lines, passed(snapshot.notes)]
    # 요청 직후에 띄운 대기의 첫 조회는 아직 건너뜀을 볼 수 있어 요청 유예를 둔다.
    if settled and elapsed >= options.request_grace:
        names = ", ".join(verdict.unrequested)
        request = ReviewRequest()
        if verdict.unrequested == (CODERABBIT,):
            asked = ask(snapshot.head, snapshot.since.get(CODERABBIT, ""))
            if asked is None:
                return None
            request = asked
        match request.asked:
            case Asked.LIMITED:
                note = f"Review rate limited({request.detail})"
                return EXIT_PASSED, [*lines, passed({**snapshot.notes, CODERABBIT: note})]
            case Asked.NOT_STARTED:
                end = (
                    f"끝: {names} 리뷰를 요청했는데 시작되지 않았다. 이 요청의 한도 표지도 없다. "
                    "PR 의 CodeRabbit 요약 코멘트를 읽고, 한도가 아니면 다시 띄운다"
                )
            case Asked.UNREADABLE:
                end = (
                    f"끝: {names} 이 한도인지 읽지 못했다: {request.detail}. "
                    "gh 를 확인하고 다시 띄운다"
                )
            case Asked.NOT_REQUESTED:
                end = (
                    f"끝: {names} 리뷰가 요청되지 않았다. "
                    "`@coderabbitai review` 를 남기고 다시 띄운다"
                )
        return EXIT_CANNOT_WAIT, [*lines, end]
    if elapsed < options.timeout:
        return None
    waiting = [
        *verdict.pending,
        *(f"{name}(나타나지 않음)" for name in verdict.missing),
        *(f"{name}(요청되지 않음)" for name in verdict.unrequested),
    ]
    minutes = options.timeout / 60
    return EXIT_TIMED_OUT, [
        *lines,
        f"끝: 시간 초과 {minutes:.0f}분. 남은 것 {', '.join(waiting)}. "
        f"`gh api repos/{{owner}}/{{repo}}/commits/{snapshot.head}/check-runs?per_page=100` 로 "
        "멈춘 잡인지 보고 사람에게 알린다",
    ]


class Outcome(Enum):
    """빨간 리뷰 검사를 가른 갈래."""

    NOT_LIMIT = auto()  # 한도가 아니거나 빨갛지 않다
    LIMIT = auto()  # detail 은 계정 한도의 문구
    UNCLEAR = auto()  # detail 은 가르지 못한 이유
    RETRYING = auto()  # 로그 읽기가 실패해 다음 조회에서 다시 읽는다


@dataclass(frozen=True)
class Review:
    """빨간 리뷰 검사를 가른 것."""

    outcome: Outcome = Outcome.NOT_LIMIT
    detail: str = ""


class ReviewLimits:
    """claude-review 의 빨간 잡이 계정 한도인지 잡 로그로 가른다.

    끝난 잡의 로그는 바뀌지 않아 잡마다 한 번만 읽는다. 읽기가 `max_errors`번째로 실패하기
    전까지는 다시 읽으라고 내고, `max_errors`번째 실패에서 가르지 못한 것으로 정해 그 잡은 다시
    읽지 않는다. 다른 검사를 기다리는 동안 다시 읽으면 낸 판정이 뒤집힌다.
    """

    def __init__(self, classify: Callable[[str], str | None], max_errors: int) -> None:
        self._classify = classify
        self._max_errors = max_errors
        self._known: dict[str, str | None] = {}
        self._errors: dict[str, int] = {}
        self._unclear: dict[str, str] = {}

    def review(self, snapshot: Snapshot) -> Review:
        jobs = snapshot.failed_jobs.get(REVIEW_CHECK, ())
        # 빨간 잡이 모두 한도일 때만 LIMIT 이다. 하나라도 한도가 아니면 그 자리에서 NOT_LIMIT 을
        # 내므로, 루프를 끝까지 돈 limit 은 모든 잡이 한도였을 때의 마지막 문구다.
        limit = ""
        for job in jobs:
            if job is None:
                return Review(Outcome.UNCLEAR, "체크 런에 잡 주소(details_url)가 없다")
            if job in self._unclear:
                return Review(Outcome.UNCLEAR, self._unclear[job])
            if job not in self._known:
                try:
                    self._known[job] = self._classify(job)
                except FetchError as error:
                    return self._failed(job, error)
            known = self._known[job]
            if known is None:
                return Review()
            limit = known
        return Review(Outcome.LIMIT, limit) if jobs else Review()

    def _failed(self, job: str, error: FetchError) -> Review:
        """읽기 실패를 세고, `max_errors`번째면 그 잡을 가르지 못한 것으로 기억한다."""
        self._errors[job] = self._errors.get(job, 0) + 1
        if self._errors[job] < self._max_errors:
            return Review(Outcome.RETRYING)
        self._unclear[job] = f"잡 {job} 로그를 {self._errors[job]}번 읽지 못했다: {error}"
        return Review(Outcome.UNCLEAR, self._unclear[job])


def wait(
    number: str,
    head: str,
    options: Options,
    fetch: Callable[[str], Json],
    sleep: Callable[[float], None],
    clock: Callable[[], float],
    classify: Callable[[str], str | None],
    fetch_pr_comments: Callable[[str], Json],
) -> tuple[int, list[str]]:
    """검사가 끝날 때까지 PR 읽기와 `interval`초 잠자기를 되풀이한다. 종료 코드와 찍을 줄을 낸다.

    classify 는 잡 번호를 받아 그 잡이 계정 한도로 빨갰으면 한도 문구를, 아니면 None 을 낸다.
    fetch_pr_comments 는 PR 번호를 받아 코멘트 목록을 낸다.
    """
    started = clock()
    errors: list[str] = []
    seen_head = False
    limits = ReviewLimits(classify, options.max_fetch_errors)
    comment_errors: list[str] = []

    def ask(head: str, since: str) -> ReviewRequest | None:
        try:
            comments = fetch_pr_comments(number)
        except FetchError as error:
            comment_errors.append(str(error))
            if len(comment_errors) < options.max_fetch_errors:
                return None
            return ReviewRequest(Asked.UNREADABLE, str(error))
        return coderabbit_request(comments, head, since)

    while True:
        elapsed = clock() - started
        try:
            snapshot = parse_snapshot(fetch(number))
        except FetchError as error:
            errors.append(str(error))
            if len(errors) >= options.max_fetch_errors:
                return EXIT_CANNOT_WAIT, [
                    *errors,
                    f"끝: gh 가 연달아 {len(errors)}번 실패했다. 위 오류를 사람에게 알린다",
                ]
        else:
            errors.clear()
            if snapshot.head == head:
                seen_head = True
                review = limits.review(snapshot)
                # 로그를 다시 읽을 동안은 끝내지 않는다. 읽기는 잡마다 모두 max_fetch_errors 번으로
                # 끝난다.
                retrying = review.outcome is Outcome.RETRYING
                settled = (
                    None if retrying else _settle(number, snapshot, elapsed, options, review, ask)
                )
                if settled is not None:
                    return settled
            elif seen_head:
                return EXIT_CANNOT_WAIT, [
                    f"끝: PR #{number} 헤드가 {head[:7]} 에서 {snapshot.head[:7]} 로 바뀌었다. "
                    "새 푸시면 새 헤드로 대기를 다시 띄운다"
                ]
            elif elapsed >= options.head_grace:
                return EXIT_CANNOT_WAIT, [
                    f"끝: PR #{number} 헤드 {snapshot.head[:7]} 가 로컬 {head[:7]} 와 "
                    f"{elapsed:.0f}초 동안 다르다. 푸시했는지 본다"
                ]
        sleep(options.interval)


def _gh_text(*args: str) -> str:
    try:
        completed = subprocess.run(
            ["gh", *args],
            capture_output=True,
            encoding="utf-8",
            errors="replace",
            check=False,
            timeout=CALL_TIMEOUT,
        )
    except subprocess.TimeoutExpired as error:
        raise FetchError(f"gh 가 {CALL_TIMEOUT:.0f}초 안에 돌아오지 않았다") from error
    except OSError as error:
        raise FetchError(f"gh 를 띄우지 못했다: {error}") from error
    if completed.returncode != 0:
        raise FetchError(completed.stderr.strip() or f"gh 종료 코드 {completed.returncode}")
    return completed.stdout


def _gh(*args: str) -> Json:
    stdout = _gh_text(*args)
    try:
        payload: Json = json.loads(stdout)
    except json.JSONDecodeError as error:
        raise FetchError(f"gh 출력이 JSON 이 아니다: {error}") from error
    return payload


def _listed(payload: Json, key: str) -> list[Json]:
    """목록 응답의 `key` 칸. 한 쪽에 다 오지 않았으면 못 읽은 검사가 있어 FetchError 다."""
    listed = payload.get(key) if isinstance(payload, dict) else None
    if not isinstance(payload, dict) or not isinstance(listed, list):
        raise FetchError(f"응답에 {key} 목록이 없다")
    total = payload.get("total_count")
    if isinstance(total, int) and total > len(listed):
        raise FetchError(f"{key} {total}개 가운데 {len(listed)}개만 읽었다")
    return listed


def fetch_pr(number: str) -> Json:
    """PR 에 그 헤드의 `statuses`, `check_runs`, `workflow_runs` 를 붙여 낸다.

    `workflow_runs` 는 취소된 체크 런이 있을 때만 읽는다. 체크 런보다 먼저 읽으면 그 사이에 선 새
    실행의 워크플로를 모른다.
    """
    repo = "repos/{owner}/{repo}"
    pull = _gh("api", f"{repo}/pulls/{number}")
    head = pull.get("head") if isinstance(pull, dict) else None
    sha = _text(head.get("sha")) if isinstance(head, dict) else ""
    if not isinstance(pull, dict) or not sha:
        raise FetchError("PR 응답에 헤드 커밋이 없다")
    statuses = _listed(_gh("api", f"{repo}/commits/{sha}/status?per_page=100"), "statuses")
    every_attempt = f"{repo}/commits/{sha}/check-runs?filter=all&per_page=100"
    check_runs = _listed(_gh("api", every_attempt), "check_runs")
    workflow_runs: list[Json] = []
    if any(_run_result(run) == "CANCELLED" for run in _objects(check_runs)):
        runs = _gh("api", f"{repo}/actions/runs?head_sha={sha}&per_page=100")
        workflow_runs = _listed(runs, "workflow_runs")
    return {
        "head": head,
        "mergeable": pull.get("mergeable"),
        "statuses": statuses,
        "check_runs": check_runs,
        "workflow_runs": workflow_runs,
    }


def fetch_comments(number: str) -> Json:
    """PR 의 코멘트 전부. 모든 쪽을 하나의 배열로 읽는다. REST 라 클라우드 세션에서도 읽힌다."""
    return _gh(
        "api", "--paginate", f"repos/{{owner}}/{{repo}}/issues/{number}/comments?per_page=100"
    )


def job_limit(job: str) -> str | None:
    """잡 하나의 로그를 읽어 계정 한도로 빨갰으면 그 문구를 낸다. gh 가 실패하면 FetchError."""
    return limit_message(_gh_text("run", "view", "--job", job, "--log").split("\n"))


def local_head() -> str:
    completed = subprocess.run(
        ["git", "rev-parse", "HEAD"],
        capture_output=True,
        encoding="utf-8",
        check=True,
        timeout=CALL_TIMEOUT,
    )
    return completed.stdout.strip()


def _parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="PR 의 검사가 모두 끝날 때까지 기다린다.")
    parser.add_argument("number", help="PR 번호")
    parser.add_argument("--head", help="기다릴 헤드 커밋. 없으면 로컬 HEAD")
    parser.add_argument(
        "--expect", action="append", help="나타나야 끝인 검사 이름. 주면 기본값을 갈음한다"
    )
    parser.add_argument("--timeout", type=float, default=30.0, help="분. 기본 30")
    parser.add_argument("--interval", type=float, default=30.0, help="초. 기본 30")
    return parser


def main(argv: list[str] | None = None) -> int:
    args = _parser().parse_args(argv)
    number: str = args.number
    head_arg: str | None = args.head
    expect_arg: list[str] | None = args.expect
    timeout_minutes: float = args.timeout
    interval: float = args.interval
    # isdigit 만으로는 '²' 같은 비ASCII 숫자가 지나가 gh 실패 세 번 뒤에야 끝난다.
    if not (number.isascii() and number.isdigit()):
        print(f"끝: PR 번호가 숫자가 아니다: {number}")
        return EXIT_USAGE
    if interval <= 0 or timeout_minutes <= 0:
        print(f"끝: --interval 과 --timeout 은 0보다 커야 한다: {interval}, {timeout_minutes}")
        return EXIT_USAGE
    # PR 헤드는 40자 SHA 라 짧은 SHA 는 끝내 같지 않고 헤드 유예 뒤에 끝난다.
    if head_arg is not None and len(head_arg) != 40:
        print(f"끝: --head 는 40자 SHA 로 준다: {head_arg}")
        return EXIT_USAGE
    if head_arg is None:
        try:
            head_arg = local_head()
        except (OSError, subprocess.SubprocessError) as error:
            print(f"끝: 로컬 HEAD 를 읽지 못했다: {error}. `--head` 로 준다")
            return EXIT_CANNOT_WAIT
    options = Options(
        expected=tuple(expect_arg) if expect_arg else EXPECTED,
        timeout=timeout_minutes * 60,
        interval=interval,
        head_grace=120.0,
        request_grace=90.0,
        max_fetch_errors=3,
    )
    code, lines = wait(
        number,
        head_arg,
        options,
        fetch_pr,
        time.sleep,
        time.monotonic,
        job_limit,
        fetch_comments,
    )
    print("\n".join(lines))
    return code


if __name__ == "__main__":
    # 한글을 찍는다. PYTHONUTF8 이 없는 윈도 파이프에서는 cp949 로 나간다(대기열 228).
    for stream in (sys.stdout, sys.stderr):
        if isinstance(stream, io.TextIOWrapper):
            stream.reconfigure(encoding="utf-8")
    raise SystemExit(main())
