"""PostToolUse 훅(Bash|PowerShell|Skill|GitHub MCP 의 PR 만들기). 세션 컨텍스트가 문턱을 넘은 채
단계 경계에 오면 인계를 지시한다. 막지 않는 계기 훅이다.

세션 컨텍스트가 20만 토큰을 넘은 세션은 단계 경계에서 같은 브랜치·워크트리의 새 세션으로 넘긴다
(ADR 0033, 명세 `.scratch/token-usage/spec.md` "인계 훅"). 경계는 셋이고 사용자가 골랐다. 셀프 리뷰
직전(Skill 의 `code-review`), 커밋 뒤(명령 위치의 `git commit`), PR 연 뒤(셸의 `gh pr create`,
`pulls` 에 POST 하는 `gh api`, MCP 의 PR 만들기)다. 문장은 경계를 글자 그대로
`셀프 리뷰 직전`·`커밋 뒤`·`PR 연 뒤` 로 부른다 — `next-session` 의 `handoff.md` 가 지시문의
`이어받을 상태: 인계: <경계>` 를 이 글자로 견준다.

판정의 차례. 도구 이름과 명령 문자열, 스킬 이름으로 경계인지 먼저 가르고, 경계일 때만 트랜스크립트
끝 `TAIL_BYTES` 를 연다. 문턱을 넘었으면 아래의 `인계 못함` 줄을 찾아 전체를 한 번 더 훑는다.
경계가 아닌 호출은 파이썬을 띄우는 값만 쓴다. 세션 컨텍스트는 메인 세션의 마지막
모델 응답(사이드체인이 아니고 모델이 `<synthetic>` 이 아닌 assistant 기록)의 usage 에서
`input_tokens + cache_creation_input_tokens + cache_read_input_tokens` 다. 그 응답은 경계를 일으킨
도구 호출을 낸 응답이라 그 도구의 결과는 들지 않는다. 그 응답 뒤에 압축 경계 기록(`type: system`,
`subtype: compact_boundary`)이 있으면 압축 전의 큰 값이라 침묵한다. 성공했는지는 가르지 않고
문장에 "성공했으면"을 단다(`hook_pr_next_session` 의 선례).

문장은 `next-session` 의 인계 절차 파일을 Read 로 열어 따르라고 한다. Skill 도구로 부르라고 하지
않는다. 실행 중이던 세션의 Skill 도구는 주 체크아웃을 당긴 뒤에도 옛 사본을 실을 수 있고(`CLAUDE.md`
환경 함정) 옛 사본에는 인계 절차가 없다. 가리키는 파일은 `skill_for` 가 고른다. 세션이 일하는
체크아웃(페이로드의 `cwd` 에서 위로 올라가 처음 만나는 사본)에 `handoff.md` 가 있으면 그것이다. 없고
그 `SKILL.md` 에 인계 절(`SECTION`)이 있으면 그 `SKILL.md` 다. 절차를 `handoff.md` 로 나누기
전(harness 027)에 딴 워크트리이고, 그 판은 결정표의 인계 줄을 따른다. 둘 다 아니면 이 훅 파일과 같은
체크아웃의 `handoff.md`(`HANDOFF_PATH`)다. 훅은
`CLAUDE_PROJECT_DIR`(워크트리 세션에서도 주 체크아웃)의 파일로 돌아 뒤의 것은 훅과 같은 판이지만,
작업 폴더 밖이다. 기본 권한 모드에서 추가 작업 폴더 없이(`--setting-sources local`) 워크트리를
작업 폴더로 띄운 `claude -p` 세션은 주 체크아웃의 그 파일 Read 를 거부당했고(승인 질문의 비대화형
모양), 같은 자리의 워크트리 사본은 열었다(`.scratch/token-usage/probes/handoff_reach.py` 의 C·D,
일지 2026-10-16-63). auto 모드에 추가 작업 폴더로 `C:/project` 를 둔 데스크톱 세션에서는 묻지 않고
열렸다(같은 일지, 손으로 한 번 봤다). 대화형 기본 모드에서 승인 질문이 뜨는지는 재지 않았다. 승인할
사람이 없는 인계는 거기서 멈출 수 있으므로 작업 폴더 안의 사본을 먼저 고른다. 인계를 지시하면
`hook_handoff_notice`(Stop)와 같은 이름의 표지를 만든다(이미 있으면 둔다). 그래서 문턱과 경계가 한
턴에 함께 와 인계한 턴의 끝에는 "넘어갈 것이다"라는 알림이 나지 않는다. 표지는 Stop 알림만 거른다.
인계 지시는 표지가 있든 없든, 아래의 침묵하는 자리가 아니면 경계마다 낸다.

문턱, 세션 컨텍스트 셈(`session_context`, `tail_lines`), 표지 이름(`STATE_DIR`, `marker_name`)은
`tools/hook_handoff_notice.py` 와 같아야 한다. 훅은 서로 import 하지 않아 따로 두고,
tests/tools/test_hook_handoff.py 의 `test_두_훅의_문턱과_셈과_표지_이름이_같다` 가 대조한다. 커밋
판정은 `tools/hook_git_main_commit.py` 의 `_GIT_COMMIT` 과 `commits_in`, PR 판정은
`tools/hook_pr_next_session.py` 의 `_GH_PR` 과 같은 방식이다.

침묵하는 자리: 서브에이전트(입력에 `agent_id` 가 온다. 그 기록은 메인 트랜스크립트에 없다), 클라우드
세션(환경의 `CLAUDE_CODE_REMOTE` 가 `true`)의 `셀프 리뷰 직전`. 새 클라우드 세션은 저장소를 새로
받아 커밋하지 않은 변경이 넘어가지 않는다(ADR 0033 이력 2026-12-29). `커밋 뒤` 와 `PR 연 뒤` 에는
PC 와 같은 문장을 내고, 클라우드에서 다르게 할 것은 `handoff.md` 가 적는다.

이 세션이 일지에 `인계 못함 <경계>` 줄을 적은 뒤(harness 티켓 `handoff-silent-after-failed-note`,
대기열 0518)에도 침묵한다. 넘기려다 막힌 세션이 그 줄을 적고(`handoff.md` 4) 일을 잇는데, 전에는
다음 경계마다 계기가 다시 와서 그 파일을 열어 넘기지 않는다고 판정했다. 백그라운드 커밋의 미룬
문장도 내지 않는다. 판정(`wrote_failed_note`)은 메인 세션의 도구 호출만 본다.
일지(`docs/journal/`)에 Edit·Write·Bash·PowerShell 이 더한 글에서, 줄 머리(목록 기호와 제목
기호는 넘긴다)의 `인계 못함` 에 경계 이름이 이어진 줄을 센다. 셸에서는 일지로 보내는 조각의
heredoc 본문과 따옴표로 묶은 글만 일지에 더한 글이다(`_shell_text`). 명령에 일지 경로가 든 것만
보면, 같은 명령에서 커밋 메시지나 다른 파일로 간 글에도 침묵한다. 낱말만 찾으면 "`인계 못함` 줄이
없어 넘긴다" 같은 반대 뜻의 설명에도 침묵한다. Edit 는 새 글의 줄이 옛 글보다 많을 때만 센다. 앞
세션이 적은 줄을 함께 고친 편집은 이 세션이 적은 것이 아니다. 줄이 기록의 끝 `TAIL_BYTES` 보다
앞에 있기 쉬워 기록 전체를 훑고, 그래서 문턱을 넘은 경계에서만 본다. 압축은 같은 파일에 이어
쓰므로 압축 전에 적은 줄도 보인다.

백그라운드로 띄운 커밋(harness 티켓 `handoff-hook-skips-background-commit`). 경계가 `커밋 뒤` 이고
입력의 `run_in_background` 가 `true` 이면 호출은 명령을 띄운 때에 돌아와 pre-commit 이 아직 도는
중이다. 이때는 인계 지시가 아니라 "끝 알림을 받은 뒤에 연다"는 문장(`background_context_for`)을
낸다. 침묵하지 않는 까닭은 훅이 끝 알림 뒤에 다시 오지 않아서다. 이 훅은 도구 호출 뒤에만 도는데
끝 알림은 도구 호출이 아니다(그 메커니즘으로 읽었다). 실제로 본 것은 대기열 항목
`handoff-trigger-before-background-commit-ends` 의 26회차 하나이고, 그 회차는 같은 때 컨텍스트가
압축돼 문턱 아래로 내려간 것과 섞여 있다. 이 문장은 인계를 지시한 것이 아니므로
`mark_handed_off` 를 부르지 않는다. 커밋을 기다리며 끝나는 턴의 Stop 알림은 그대로 날 수 있고,
미룬 문장을 받은 모델이 나중에 인계해도 표지는 아무도 만들지 않는다. `PR 연 뒤` 와
`셀프 리뷰 직전` 은 `run_in_background` 가 참이어도 바꾸지 않는다.

못 보는 것:
- 따옴표로 묶은 글이나 heredoc 이, 일지로 보내는 자리와 한 조각(`;`·`&&`·`|` 사이)에 있지 않은
  셸 명령이 적은 `인계 못함` 줄. 다른 파일에 써서 붙인 것, 파이프로 넘긴 것(`| tee -a`,
  `| Add-Content`), `&>>` 로 보낸 것(`&` 에서 갈린다), 중괄호로 묶어 돌린 것, 글이나 일지 경로를
  셸 변수에 둔 것, 일지 폴더로 옮긴 뒤 쓴 것, 스크립트가 쓴 것, 따옴표 없이 쓴 것이 그 예다.
  계기가 다시 오고(거짓 음성) `handoff.md` 1의 넷째 때가 받는다.
- 줄 머리에 목록 기호와 제목 기호 밖의 꾸밈(굵게, 번호, `>`, 백틱)이 붙은 `인계 못함` 줄. 위와
  같은 거짓 음성이다. 백틱은 그 줄을 인용한 설명이 쓰는 꼴이라 일부러 받지 않는다.
- 줄 머리에서 `인계 못함` 과 경계 이름이 이어진 설명("인계 못함 커밋 뒤 계기가 다시 왔다"). 실제
  기록과 가르지 못해 센다(거짓 양성. 계기가 오지 않고 압축이 받는다). 셸에서는 묶은 글을 저마다 새
  줄로 보므로, 줄 중간에 끼워 넣은 인자(`printf '예: %s' '인계 못함 커밋 뒤'`)도 이렇게 센다.
- 실패한 편집과, 앞 세션의 줄까지 통째로 다시 쓴 일지의 Write. 호출의 입력만 보고 결과를 보지
  않아 이 세션이 적은 것으로 센다(위와 같은 거짓 양성).
- 대화를 이어받아 갈라진 세션(fork). 앞 세션의 도구 호출이 기록에 함께 들어 있으면 이 세션이 적은
  것으로 센다. 기록의 세션 ID 를 견주지 않는다. 갈라진 세션의 기록에 앞 호출이 실제로 드는지는
  재지 않았다.
- `인계 못함` 을 적은 뒤에 사정이 바뀐 같은 세션. 사람이 다시 열라고 해도, 다음 일로 이어 가 새
  일지를 써도 계기는 다시 오지 않는다. 앞의 것은 사람의 말이 맡고(`handoff.md` 4의 "그 뒤"), 뒤의
  것은 압축이 받는다.
- 미룬 문장을 받은 모델이 끝 알림 뒤에 정말 파일을 여는지. 문장은 커밋 호출의 도구 결과에만 있어
  모델의 기억에 기댄다. 시험은 문장의 글자만 고정하고, 모델이 따르는지는 재지 않았다(카나리아 명세도
  없다). 알림 전에 컨텍스트 압축이 끼면 문장이 요약에서 사라질 수 있다. 그때는 크기가 문턱 아래로
  내려가 인계가 필요 없다(`handoff.md` 5의 "압축이 받는다").
- 실제 훅 페이로드에 `tool_input.run_in_background` 가 실리는지. 도구 입력이 그대로 실린다는 설명과
  `tools/morning_collect.py` 가 트랜스크립트에서 같은 키를 읽는 것에 기대고, 훅이 받은 실제 입력을
  기록으로 잡아 두지는 않았다. `tools/hook_payloads.toml` 의 사례는 그 키를 더해 지은 것이다.
- `git commit ... && gh pr create` 를 백그라운드로 띄운 호출. 명령에 커밋이 먼저 있어 `커밋 뒤` 로
  미루므로, 끝 알림 뒤에 여는 경계도 `커밋 뒤` 이고 `PR 연 뒤` 의 지시(봇 회차)는 그 문장에 없다.
- 명령 끝의 `&` 나 `nohup` 으로 셸이 직접 백그라운드에 보낸 커밋. `run_in_background` 가 없어
  지금의 인계 문장을 그대로 낸다(거짓 음성).
- 백그라운드로 띄운 `gh pr create`. 대기열 항목의 사건이 모두 커밋이라 미루지 않는다.
- 커밋을 포그라운드로 띄운 뒤 오래 걸려 시간 제한으로 백그라운드로 넘어간 호출. 입력에
  `run_in_background` 가 없어 알아보지 못한다(어림. 재지 않았다).
- 사람이 슬래시 명령으로 친 `/code-review`. Skill 도구 호출이 아니라 이 훅이 돌지 않는다.
- 별칭(`git ci`)이나 스크립트 안의 커밋. 명령 위치에 `git commit` 이 없다.
- 명령 앞의 래퍼(`time`, `env X=1`, `sudo`, `!`)와 경로로 부른 git(`/usr/bin/git`). 명령 위치를
  셸 문법 밖에서 가르지 않아 놓친다(거짓 음성).
- 인용 없이 옵션 자리에 둔 값. `git commit -m -h` 의 `-h` 는 메시지인데 도움말로 읽어 놓친다.
- 줄인 옵션(`git commit --dry`)과 줄 잇기(줄 끝 역슬래시와 줄바꿈) 뒤의 `-h`. 실행하지 않는 명령인데
  경계로 센다(거짓 양성). 문턱 위에서 문장 하나를 낼 뿐이다.
- 인계를 지시한 뒤 모델이 인계하지 않는 때로 보고 이은 세션. 표지가 이미 있어, 그 세션의 Stop
  알림은 그 뒤로도 나지 않는다. 인계했는지는 훅이 알 수 없다.
- 실패한 커밋과 PR 만들기. 문장이 "성공했으면"으로 미룬다. 실패한 셸 명령이 PostToolUse 를
  일으키는지 PostToolUseFailure 로 가는지는 재지 않았다.
- 끝 `TAIL_BYTES` 안에 모델 응답이 없는 트랜스크립트. 침묵한다.
- 서브에이전트가 한 커밋. 위의 침묵이다.
- 병렬 호출의 앞쪽 호출에서 그 호출을 낸 응답이 아직 기록되지 않은 때. 그 앞의 응답을 읽어 조금 작게
  나온다. 다음 경계가 받는다(어림).
- 클라우드 세션이 새 세션을 열 수 있는지(안전 검사가 `create_session` 을 막는지, 세션이 세션을
  여는 깊이가 남았는지). 훅은 계기만 내고 `handoff.md` 가 가른다. 인계하려고 일지를 커밋한 것도
  `커밋 뒤` 로 세어 문장을 한 번 더 낸다(같은 파일이 그 문장은 새 경계가 아니라고 적는다).
- 다른 저장소에 한 커밋. `git -C <임시 저장소> commit` 도 경계로 센다(거짓 양성).
- `gh api graphql` 의 `createPullRequest` 와 변수로 준 엔드포인트(`gh api "$ENDPOINT"`)로 연 PR.
  `repos/<주인>/<이름>/pulls` 를 글자로 보지 못해 놓친다(거짓 음성).
- `transcript_path` 가 더 쓰이지 않는 사본을 가리킬 때의 낡은 값(`hook_midturn_korean` 독스트링).
- 데스크톱 세션 안에서 띄운 `claude -p` 세션. 대화형과 가르지 못한다.
- `handoff.md` 도 인계 절도 없는 옛 워크트리(이 훅을 들인 커밋 전에 딴 브랜치)의 세션. 훅과 같은
  체크아웃의 `handoff.md` 를 가리켜, 그 경로가 작업 폴더 밖이면 Read 가 승인을 물을 수 있다(위의 C).
- `cwd` 가 다른 저장소일 때. 그 저장소의 사본에 `handoff.md` 나 인계 절이 있으면 그것을 가리킨다.
"""

from __future__ import annotations

import hashlib
import json
import os
import re
import sys
import tempfile
from collections.abc import Mapping, Sequence
from pathlib import Path
from typing import Literal, TypedDict, get_args

Boundary = Literal["셀프 리뷰 직전", "커밋 뒤", "PR 연 뒤"]

# 아래 넷(문턱, 끝에서 읽는 바이트, 표지 폴더, `marker_name`)과 `session_context`·`tail_lines` 는
# tools/hook_handoff_notice.py 와 같다.
THRESHOLD = 200_000
TAIL_BYTES = 2 * 1024 * 1024
STATE_DIR = "agent-os-handoff"
SKILL_RELATIVE = Path(".claude") / "skills" / "next-session" / "SKILL.md"
HANDOFF_RELATIVE = SKILL_RELATIVE.with_name("handoff.md")
HANDOFF_PATH = Path(__file__).resolve().parent.parent / HANDOFF_RELATIVE
# 인계 절차가 든 판의 next-session `SKILL.md` 에만 있는 절의 머리. 나눈 판은 그 머리 아래에
# `handoff.md` 를 가리켜, 이 머리를 찾는 옛 훅도 새 판에서 길을 잃지 않는다. tests/tools 가 이
# 저장소의 사본에 있는지 본다.
SECTION = "## 인계할 때"

SHELL_TOOLS = frozenset({"Bash", "PowerShell"})
SKILL_TOOL = "Skill"
SKILL = "code-review"
PATH_PREFIX = ".claude"
_PATH_PREFIXES = (f"{PATH_PREFIX}/", f"{PATH_PREFIX}\\")
# tools/hook_pr_next_session.py 의 `MCP_TOOLS` 가운데 "create" 인 이름. 시험이 대조한다.
MCP_CREATE_TOOLS = (
    "mcp__plugin_github_github__create_pull_request",
    "mcp__github__create_pull_request",
)
_NOT_RUNNING = frozenset({"--dry-run", "--help", "-h"})

# 판정은 hook_git_main_commit 에서 출발해 `--git-dir=`·`--work-tree=` 를 더 지난다.
# `commit-tree`·`commit-graph` 는 배관이다. `gh pr new` 는 `gh pr create` 의 별칭이다.
_GIT_COMMIT = re.compile(
    r"git\s+(?:(?:-C|-c)\s+\S+\s+|--no-pager\s+|--(?:git-dir|work-tree)=\S+\s+)*commit(?![\w-])"
)
_GH_PR_CREATE = re.compile(r"gh\s+(?:(?:-R|--repo)\s+\S+\s+)*pr\s+(?:create|new)(?![\w-])")
_HEREDOC_OPENER = re.compile(r"<<(-?)\s*(['\"]?)([A-Za-z_][A-Za-z0-9_]*)\2")
_QUOTED = re.compile(r"'[^']*'|\"(?:[^\"\\]|\\.)*\"")
_SEPARATOR = re.compile(r"\|\||&&|\$\(|`|(?<![<>])[&|]|[;\n]")
_COMMAND_PREFIX = re.compile(r"^(?:\s+|[({]|[A-Za-z_][A-Za-z0-9_]*=\S*\s+)*")

# `gh api` 로 `pulls` 에 POST 하는 PR 만들기(대기열 408). 아래 상수와
# `opens_pr_by_api`·`_api_segments` 는 tools/hook_pr_next_session.py 와 같고, 두 시험이 같은
# 표(`tests/tools/gh_api_cases.py`)를 쓴다.
_GH_API = re.compile(r"gh\s+api(?![\w-])")
_NOT_WORD = re.compile(r"[^\w./{}:@=+,-]")
_PULLS = re.compile(r"(?:^|/)repos/[^/]+/[^/]+/pulls/?$")
_API_VALUE_OPTIONS = frozenset(
    {
        "-X",
        "--method",
        "-f",
        "--raw-field",
        "-F",
        "--field",
        "-H",
        "--header",
        "--input",
        "-q",
        "--jq",
        "-t",
        "--template",
        "--hostname",
        "-p",
        "--preview",
        "--cache",
    }
)
_API_BODY_OPTIONS = frozenset({"-f", "--raw-field", "-F", "--field", "--input"})
_CONTINUATION = re.compile(r"`\n")

# 넘기려다 막힌 세션이 일지에 적는 줄(`handoff.md` 4). 뒤에 조사가 붙은 글("커밋 뒤에도")은
# 설명이다.
FAILED_NOTE = "인계 못함"
JOURNAL_FOLDER = "docs/journal/"
_FAILED_NOTE_LINE = re.compile(
    rf"^[ \t]*(?:[-*#]+[ \t]+)?{FAILED_NOTE} (?:{'|'.join(get_args(Boundary))})(?!\w)", re.MULTILINE
)

# 셸 조각이 일지에 쓰는 자리. 일지로 돌린 출력(`>`·`>>`)과 PowerShell 의 쓰기 명령이다. 표준 오류만
# 돌린 것(`2>`)은 글을 적은 것이 아니라 뺀다.
_TO_JOURNAL = re.compile(
    r"(?<!>)(?<!(?<!\S)[02-9])>>?[ \t]*"
    rf"(?:'[^'\n]*|\"[^\"\n]*|[^\s'\"|;&<>]*){JOURNAL_FOLDER}"
)
_CONTENT_TO_JOURNAL = re.compile(
    rf"\s*(?:Add-Content|Set-Content|Out-File)\b[^\n]*?{JOURNAL_FOLDER}", re.IGNORECASE
)


class HookPayload(TypedDict, total=False):
    """Claude Code 가 stdin 으로 주는 PostToolUse 훅 입력 중 이 훅이 읽는 부분."""

    agent_id: str
    session_id: str
    transcript_path: str
    cwd: str
    tool_name: str
    tool_input: dict[str, object]


class Usage(TypedDict, total=False):
    input_tokens: object
    cache_creation_input_tokens: object
    cache_read_input_tokens: object


class Block(TypedDict, total=False):
    type: str
    name: str
    input: dict[str, object]


class Message(TypedDict, total=False):
    model: str
    usage: Usage
    content: list[Block] | str


class Record(TypedDict, total=False):
    """트랜스크립트 JSONL 한 줄 중 이 훅이 읽는 부분."""

    type: str
    subtype: str
    isSidechain: bool
    message: Message


def boundary_of(tool_name: str, tool_input: Mapping[str, object]) -> Boundary | None:
    """이 도구 호출이 단계 경계면 그 이름, 아니면 None. 트랜스크립트를 보지 않는다."""
    if tool_name in MCP_CREATE_TOOLS:
        return "PR 연 뒤"
    if tool_name == SKILL_TOOL:
        skill = tool_input.get("skill")
        return "셀프 리뷰 직전" if isinstance(skill, str) and is_this_skill(skill) else None
    command = tool_input.get("command")
    if tool_name not in SHELL_TOOLS or not isinstance(command, str):
        return None
    segments = _executed_segments(command)
    if any(_runs(_GIT_COMMIT, segment) for segment in segments):
        return "커밋 뒤"
    if any(_runs(_GH_PR_CREATE, segment) for segment in segments):
        return "PR 연 뒤"
    if any(opens_pr_by_api(segment) for segment in _api_segments(command)):
        return "PR 연 뒤"
    return None


def is_this_skill(name: str) -> bool:
    """이 저장소의 `code-review` 인가. 앞의 `/` 를 벗긴 그대로의 이름이거나, `.claude` 폴더나 그
    아래를 가리키는 경로 접두에 `:code-review` 가 붙은 것이다. 플러그인의 `code-review:code-review`
    는 아니다(hook_grill_design_check 의 `is_this_skill` 과 같은 방식)."""
    prefix, colon, skill = name.lstrip("/").rpartition(":")
    in_folder = prefix == PATH_PREFIX or prefix.startswith(_PATH_PREFIXES)
    return skill == SKILL and (not colon or in_folder)


def _runs(pattern: re.Pattern[str], segment: str) -> bool:
    """조각이 `pattern` 의 명령을 실제로 돌리는가. `--dry-run`·`--help`·`-h` 는 돌리지 않는다.
    `--` 뒤는 경로라 옵션으로 보지 않는다."""
    match = pattern.match(segment)
    if match is None:
        return False
    words = segment[match.end() :].split()
    options = words[: words.index("--")] if "--" in words else words
    return not _NOT_RUNNING.intersection(options)


def _executed_segments(command: str) -> list[str]:
    """명령 위치부터 시작하는 조각들. 인용은 `_` 로 바꿔 옵션 값 자리를
    남긴다(hook_git_main_commit)."""
    joined = _QUOTED.sub("_", "\n".join(_without_heredoc_bodies(command)))
    return [_COMMAND_PREFIX.sub("", piece, count=1) for piece in _SEPARATOR.split(joined)]


def opens_pr_by_api(segment: str) -> bool:
    """조각이 `gh api` 로 `repos/<주인>/<이름>/pulls` 에 POST 하는가. 메서드는 `-X`·`--method` 가
    정하고, 없으면 몸(`-f`·`-F`·`--input`)이 있을 때 POST 다(`gh api --help`,
    `.scratch/harness/probes/gh_api_method.py`)."""
    match = _GH_API.match(segment)
    if match is None:
        return False
    words = segment[match.end() :].split()
    method: str | None = None
    body = False
    endpoint: str | None = None
    index = 0
    while index < len(words):
        word = words[index]
        index += 1
        if word == "--":
            if endpoint is None and index < len(words):
                endpoint = words[index]
            break
        if not word.startswith("-") or word == "-":
            endpoint = word if endpoint is None else endpoint
            continue
        if word in _NOT_RUNNING:
            return False
        if word.startswith("--"):
            option, equals, value = word.partition("=")
        else:
            option, value = word[:2], word[2:]
            equals = "=" if value else ""
            value = value.removeprefix("=")  # `-X=POST` 의 `=` 는 값이 아니다
        if not equals and option in _API_VALUE_OPTIONS:
            value = words[index] if index < len(words) else ""
            index += 1
        if option in ("-X", "--method"):
            method = value.upper()
        elif option in _API_BODY_OPTIONS:
            body = True
    if endpoint is None or _PULLS.search(endpoint) is None:
        return False
    return method == "POST" if method is not None else body


def _api_segments(command: str) -> list[str]:
    """`_executed_segments` 와 같되 인용 구간을 그 안의 글로 남긴다. 엔드포인트가 인용되기
    쉽다(`"repos/{owner}/{repo}/pulls"`). 공백과 셸 문자는 `_` 로 바꿔 한 낱말로 두고, 빈 인용도
    `_` 로 자리를 지킨다. PowerShell 의 줄 이음(줄 끝 백틱)은 이어 붙인다."""
    lines = _CONTINUATION.sub(" ", "\n".join(_without_heredoc_bodies(command)))
    joined = _QUOTED.sub(lambda quoted: _NOT_WORD.sub("_", quoted.group(0)[1:-1]) or "_", lines)
    return [_COMMAND_PREFIX.sub("", piece, count=1) for piece in _SEPARATOR.split(joined)]


def _without_heredoc_bodies(command: str) -> list[str]:
    return _split_heredocs(command)[0]


def _split_heredocs(command: str) -> tuple[list[str], list[tuple[str, str]]]:
    """(heredoc 본문을 뺀 줄들, (heredoc 을 연 줄, 그 본문)들)."""
    lines = command.splitlines()
    kept: list[str] = []
    heredocs: list[tuple[str, str]] = []
    index = 0
    while index < len(lines):
        line = lines[index]
        kept.append(line)
        index += 1
        opener = _HEREDOC_OPENER.search(line)
        if opener is None:
            continue
        strips_tabs = opener.group(1) == "-"
        terminator = opener.group(3)
        body: list[str] = []
        while index < len(lines):
            candidate = lines[index].lstrip("\t") if strips_tabs else lines[index]
            index += 1
            if candidate == terminator:
                break
            body.append(candidate)
        heredocs.append((line, "\n".join(body)))
    return kept, heredocs


def tail_lines(path: Path, limit: int) -> list[str]:
    """파일 끝 `limit` 바이트의 줄들. 앞이 잘렸으면 첫 줄을 버린다. 읽지 못하면 빈 목록."""
    try:
        with path.open("rb") as transcript:
            size = transcript.seek(0, os.SEEK_END)
            start = max(0, size - limit)
            transcript.seek(start)
            data = transcript.read()
    except OSError:
        return []
    # JSONL 은 LF 로만 가른다. `splitlines` 는 기록 안의 날것 U+2028·U+0085 에서도 가른다.
    lines = [line.rstrip("\r") for line in data.decode("utf-8", errors="replace").split("\n")]
    lines = [line for line in lines if line]
    return lines[1:] if start > 0 else lines


def session_context(lines: Sequence[str]) -> int | None:
    """메인 세션의 마지막 모델 응답이 든 입력 토큰. 그런 응답이 없거나 그 뒤에 압축 경계가 있으면
    None 이다."""
    context: int | None = None
    for line in lines:
        # 도구 결과처럼 큰 user 기록은 풀지 않는다.
        if '"assistant"' not in line and '"compact_boundary"' not in line:
            continue
        try:
            record: Record = json.loads(line)
        except ValueError:
            continue
        if record.get("isSidechain"):
            continue
        if record.get("type") == "system" and record.get("subtype") == "compact_boundary":
            context = None
            continue
        message = record.get("message")
        if record.get("type") != "assistant" or not isinstance(message, dict):
            continue
        usage = message.get("usage")
        if message.get("model") == "<synthetic>" or not isinstance(usage, dict):
            continue
        context = sum(
            value
            for value in (
                usage.get("input_tokens", 0),
                usage.get("cache_creation_input_tokens", 0),
                usage.get("cache_read_input_tokens", 0),
            )
            if isinstance(value, int)
        )
    return context


def wrote_failed_note(transcript: Path) -> bool:
    """메인 세션이 일지에 `인계 못함 <경계>` 줄을 더한 도구 호출이 기록에 있는가. 기록 전체를
    훑되 그 낱말이 든 줄만 푼다. 읽지 못하면 없는 것으로 본다."""
    needle = FAILED_NOTE.encode()
    try:
        with transcript.open("rb") as records:
            return any(needle in line and _adds_failed_note(line) for line in records)
    except OSError:
        return False


def _adds_failed_note(line: bytes) -> bool:
    try:
        record: Record = json.loads(line)
    except ValueError:
        return False
    if record.get("type") != "assistant" or record.get("isSidechain"):
        return False
    message = record.get("message")
    content = message.get("content") if isinstance(message, dict) else None
    if not isinstance(content, list):
        return False
    for block in content:
        if block.get("type") != "tool_use":
            continue
        added, removed = _journal_change(block.get("name", ""), block.get("input", {}))
        if len(_FAILED_NOTE_LINE.findall(added)) > len(_FAILED_NOTE_LINE.findall(removed)):
            return True
    return False


def _shell_text(command: str) -> str:
    """셸 명령이 일지에 쓴 글. 일지로 보내는 조각(`_writes_journal`)이 연 heredoc 의 본문과 그
    조각에서 따옴표로 묶은 글이다. 묶은 글은 저마다 새 줄에서 시작하고, 글자 `\\n` 은 줄 바꿈으로
    본다."""
    outside, heredocs = _split_heredocs(command)
    written = [
        body
        for opener, body in heredocs
        if any("<<" in piece and _writes_journal(piece) for piece in _pieces(opener))
    ]
    for piece in _pieces("\n".join(outside).replace("\\\n", " ")):
        if _writes_journal(piece):
            quoted = [match.group()[1:-1] for match in _QUOTED.finditer(piece)]
            written += [text.replace("\\n", "\n") for text in quoted]
    return "\n".join(written)


def _pieces(command: str) -> list[str]:
    """명령을 셸의 구분자에서 가른 조각들. `_executed_segments` 와 달리 인용 안의 글을 남긴다."""
    pieces: list[str] = []
    start = 0
    for separator in _SEPARATOR.finditer(_masked(command)):
        pieces.append(command[start : separator.start()])
        start = separator.end()
    return [*pieces, command[start:]]


def _masked(command: str) -> str:
    """인용 구간을 같은 길이의 `_` 로 가린 글. 자리가 원문과 같다."""
    return _QUOTED.sub(lambda quoted: "_" * len(quoted.group()), command)


def _writes_journal(piece: str) -> bool:
    masked = _masked(piece)
    plain = piece.replace("\\", "/")
    redirected = any(masked[found.start()] == ">" for found in _TO_JOURNAL.finditer(plain))
    return redirected or _CONTENT_TO_JOURNAL.match(plain) is not None


def _journal_change(tool_name: str, tool_input: Mapping[str, object]) -> tuple[str, str]:
    """이 도구 호출이 일지에 (더한 글, 그 자리에서 뺀 글). 일지를 쓰는 호출이 아니면 둘 다 빈
    글이다. 셸은 명령에 일지 경로가 있을 때의 `_shell_text` 다."""

    def text(key: str) -> str:
        value = tool_input.get(key)
        return value if isinstance(value, str) else ""

    shell = tool_name in SHELL_TOOLS
    target = text("command" if shell else "file_path")
    if JOURNAL_FOLDER not in target.replace("\\", "/"):
        return "", ""
    if shell:
        return _shell_text(target), ""
    if tool_name == "Edit":
        return text("new_string"), text("old_string")
    return (text("content"), "") if tool_name == "Write" else ("", "")


def marker_name(session_id: str) -> str:
    """한 세션의 Stop 알림 표지 파일 이름. 세션 ID 의 해시다(tools/launch_hook.py 의 모양)."""
    return hashlib.sha256(session_id.encode("utf-8", "surrogatepass")).hexdigest()


def skill_for(cwd: str | None) -> Path:
    """문장이 가리킬 인계 절차 파일. `cwd` 에서 위로 올라가 next-session `SKILL.md` 가 처음 나오는
    폴더에 `handoff.md` 가 있으면 그것, 없고 그 `SKILL.md` 에 인계 절이 있으면 그 `SKILL.md`, 둘 다
    아니면 훅과 같은 체크아웃의 `handoff.md` 다. 사본은 `SKILL.md` 로 알아보므로 `handoff.md` 만
    있는 폴더는 지나친다. 처음 만난 사본에서 더 올라가지 않는다 — 워크트리는 주 체크아웃 아래에
    있어, 올라가면 승인을 묻는 주 체크아웃의 사본에 닿는다."""
    start = Path(cwd) if cwd else None
    # 상대 경로(`C:` 처럼 드라이브만 남은 것도)는 훅의 작업 폴더에 기대므로 고르지 않는다.
    if start is None or not start.is_absolute():
        return HANDOFF_PATH
    for folder in (start, *start.parents):
        skill = folder / SKILL_RELATIVE
        if not skill.is_file():
            continue
        handoff = folder / HANDOFF_RELATIVE
        if handoff.is_file():
            return handoff
        try:
            has_section = SECTION in skill.read_text(encoding="utf-8")
        except (OSError, UnicodeDecodeError):
            return HANDOFF_PATH
        return skill if has_section else HANDOFF_PATH
    return HANDOFF_PATH


def follow_clause(skill: Path) -> str:
    """연 파일에서 무엇을 따르는지 말하는 구. 덧댄 사본(`skill_for`)이면 결정표가 없다."""
    if skill.name == SKILL_RELATIVE.name:
        return "그 파일의 결정표에서 인계 줄을 따른다"
    return "그 파일의 순서를 따른다"


def context_for(boundary: Boundary, size: int, skill: Path = HANDOFF_PATH) -> str:
    """모델에게 넣을 인계 문장. `skill` 은 Read 로 열 인계 절차 파일이다(`skill_for`)."""
    done = "방금 불린" if boundary == "셀프 리뷰 직전" else "방금 친 명령이 성공했으면"
    follow = follow_clause(skill)
    lead = (
        f"세션 컨텍스트가 {size:,} 토큰으로 인계 문턱 {THRESHOLD:,} 을 넘은 채 단계 경계 "
        f"`{boundary}` 에 왔다({done} 그 경계다). 인계의 계기다. 사용자에게 묻지 말고 "
        f"`{skill.as_posix()}` 를 Read 도구로 연다. Skill 도구로 부르지 않는다(실행 중이던 "
        f"세션의 Skill 도구는 인계 절차가 없는 옛 사본을 실을 수 있다). {follow}. 그 파일의 "
        "인계하지 않는 때에 들면 넘기지 않고 잇는다."
    )
    if boundary == "셀프 리뷰 직전":
        return lead + (
            " 넘길 때는 방금 불린 code-review 의 단계를 밟지 않는다. 셀프 리뷰는 새 세션이 한다."
        )
    if boundary == "PR 연 뒤":
        return lead + (
            " 봇 회차와 병합도 새 세션이 한다. 함께 온 hook_pr_next_session 의 계기(Skill 도구로 "
            "next-session 을 돌려 병합까지 먼저 마친다)보다 이것이 앞선다."
        )
    return lead


def background_context_for(size: int, skill: Path = HANDOFF_PATH) -> str:
    """백그라운드로 띄운 커밋 직후에 낼 문장. 인계 지시가 아니라 "끝 알림을 받은 뒤에 연다"는
    미룸이다. 훅은 끝 알림 뒤에 다시 오지 않으므로, 이 문장이 모델이 알림 뒤에 절차로 돌아오는
    유일한 길이다."""
    return (
        f"세션 컨텍스트가 {size:,} 토큰으로 인계 문턱 {THRESHOLD:,} 을 넘은 채 단계 경계 "
        "`커밋 뒤` 의 커밋을 백그라운드로 띄웠다. 그 커밋은 아직 끝나지 않았다(pre-commit 이 "
        f"도는 중이다). 지금은 `{skill.as_posix()}` 를 열지 않는다. 커밋이 끝났다는 알림을 "
        "받으면 그 결과를 보고, 성공했으면 그때 사용자에게 묻지 말고 그 파일을 Read 도구로 "
        "연다. Skill 도구로 부르지 않는다(실행 중이던 세션의 Skill 도구는 인계 절차가 없는 "
        f"옛 사본을 실을 수 있다). {follow_clause(skill)}. 그 파일의 인계하지 않는 때에 들면 "
        "넘기지 않고 잇는다. 실패했으면 경계가 아니니 인계하지 않고 고쳐 잇는다. "
        "이 계기는 끝 알림 뒤에 다시 오지 않는다. 알림을 받은 뒤 이 문장을 기억해 스스로 이어 "
        "간다."
    )


def mark_handed_off(session_id: str | None) -> None:
    """Stop 알림이 이 세션에서 다시 나지 않게 표지를 만든다. 이미 있거나 만들지 못하면 둔다."""
    if not session_id:
        return
    try:
        directory = os.path.join(tempfile.gettempdir(), STATE_DIR)
        os.makedirs(directory, exist_ok=True)
        os.close(
            os.open(os.path.join(directory, marker_name(session_id)), os.O_CREAT | os.O_WRONLY)
        )
    except OSError:
        return


def is_background_commit(
    tool_name: str, tool_input: Mapping[str, object], boundary: Boundary | None
) -> bool:
    """`커밋 뒤` 경계의 셸 호출이 `run_in_background` 로 띄운 것인가. 참(`true`)만 센다."""
    return (
        boundary == "커밋 뒤"
        and tool_name in SHELL_TOOLS
        and tool_input.get("run_in_background") is True
    )


def handoff_decision(payload: HookPayload, environ: Mapping[str, str]) -> tuple[str, bool] | None:
    """(문장, 인계 지시인가) 또는 None. 경계일 때만 트랜스크립트를 연다. 백그라운드로 띄운
    커밋은 인계 지시가 아니라 미룸이다(`background_context_for`). 이 세션이 이미 `인계 못함` 을
    적었으면 None 이다(`wrote_failed_note`)."""
    if "agent_id" in payload:
        return None
    raw_input = payload.get("tool_input")
    tool_input = raw_input if isinstance(raw_input, dict) else {}
    tool_name = payload.get("tool_name", "")
    boundary = boundary_of(tool_name, tool_input)
    transcript_path = payload.get("transcript_path")
    if boundary is None or not transcript_path:
        return None
    if boundary == "셀프 리뷰 직전" and environ.get("CLAUDE_CODE_REMOTE") == "true":
        return None
    transcript = Path(transcript_path)
    size = session_context(tail_lines(transcript, TAIL_BYTES))
    if size is None or size <= THRESHOLD or wrote_failed_note(transcript):
        return None
    skill = skill_for(payload.get("cwd"))
    if is_background_commit(tool_name, tool_input, boundary):
        return background_context_for(size, skill), False
    return context_for(boundary, size, skill), True


def handoff_context(payload: HookPayload, environ: Mapping[str, str]) -> str | None:
    """모델에게 넣을 문장(인계 지시나 미룸), 아니면 None."""
    decision = handoff_decision(payload, environ)
    return None if decision is None else decision[0]


def main() -> int:
    # stdin 은 바이트로. 이유는 .claude/rules/tools.md(대기열 25).
    payload: HookPayload = json.load(sys.stdin.buffer)
    decision = handoff_decision(payload, os.environ)
    if decision is None:
        return 0
    context, directs_handoff = decision
    if directs_handoff:
        mark_handed_off(payload.get("session_id"))
    output = {"hookSpecificOutput": {"hookEventName": "PostToolUse", "additionalContext": context}}
    # ASCII 로 낸다. 훅 환경의 stdout 은 cp949 일 수 있다(대기열 25).
    print(json.dumps(output))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
