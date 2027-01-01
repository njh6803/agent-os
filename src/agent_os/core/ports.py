"""core가 프로세스 밖과 닿는 포트. 닫힌 목록 다섯이고 늘리려면 ADR이 필요하다.

표는 `.claude/rules/core.md`. 어댑터는 이것을 상속하지 않고 시그니처로 만족한다.
모델은 포트가 아니라 포트(`ModelSource`)가 만든 것이다. `ChatModel` 은 그 타입이고, 루프가 그 위에서
돈다.
"""

from __future__ import annotations

import re
from collections.abc import Mapping, Sequence
from contextlib import AbstractAsyncContextManager
from dataclasses import dataclass, field
from datetime import UTC, datetime
from types import MappingProxyType
from typing import Literal, Protocol

from langchain_core.language_models import BaseChatModel

from agent_os.sdk import (
    AgentName,
    BaseAgent,
    Event,
    HttpServer,
    Json,
    McpServer,
    PluginKind,
    PluginManifest,
    PluginName,
    Principal,
    RunFailed,
    RunFinished,
    RunId,
    RunPaused,
    Skill,
    StdioServer,
)

# 모델 소스가 만든 모델의 타입. 포트가 아니다. 루프와 대화 요약이 이 위에서 돈다.
type ChatModel = BaseChatModel


class ResponseCut(Exception):
    """모델의 응답이 시작된 뒤에 끊겼다. 같은 요청을 다시 보내면 될 수 있는 실패다(ADR 0075).

    core 는 끊김을 이 예외 하나로 알고 제공사별로 가르지 않는다. 이 예외여도 화면에 글이 나간 호출은
    다시 부르지 않는다(`core/receiving.py`). 조각을 받는 core 가 끝난 이유 없는 응답과 조각 사이의
    시간 초과에 던지고, 어댑터는 응답의 머리를 받은 뒤의 실패를
    이것으로 바꿔 던진다. 응답이 시작되기 전의 실패(429, 500, 연결 실패)는 라이브러리가 이미 다시
    시도했으므로 이것으로 바꾸지 않는다.
    """


class PluginError(Exception):
    """구성 오류이거나 트레이스를 읽거나 이어 쓸 수 없다는 것. 채널은 진단만 적고 끝낸다.

    없는 플러그인(모델과 스킬 포함), 매니페스트 파싱 실패, 진입점 import 실패, 모델 만들기 실패,
    운영자 파일의 손상, 꺼진 플러그인, 이어 갈 수 없는 앞 실행과 깨진 고리는 새 실행에서는 실행
    식별자를 만들기 전에 나므로 트레이스가 없고, 재개에서는 결정 이벤트를 쓰기 전에 나므로
    트레이스가 그대로다. 읽을 수 없는 트레이스, 재개할 수 없는 트레이스, 지금의 일시정지가 아닌
    자리를 든 결정, 이어 쓸 수 없는 트레이스는 트레이스가 있는 채로 난다(ADR 0012 의 2026-09-22
    이력과 2026-09-23 이력 둘째, ADR 0014 의 2026-09-28 이력).

    하위 타입을 가르는 기준은 "깨졌나"다(ADR 0014 의 2026-09-26 이력). 대상이 없는 것(`Absent`)과
    대상의 상태나 주체가 요청을 허락하지 않는 것(`NotResumable`, `Disabled`, `DifferentPrincipal`,
    `NotContinuable`)은 하위 타입이고, 그 밖은 서버의 구성이나 기록이 깨진 것이다. 깨진 것 가운데
    요청이 가리킨 실행을 그 주체와 견주기 전에 만난 손상만 하위 타입(`TraceDamagedBeforePrincipal`)
    으로 따로 선다 — 깨진 것이라 기준은 그대로이고, 최종 사용자 면이 덮을 몫을 가르는 표지다(ADR
    0023 의 2026-10-16 이력). 채널이 이것으로 실행 전 실패를 가르고 상태 코드로의 번역은 core 밖의
    표 한 곳이 한다(ADR 0014). core 는 상태 코드를 모른다. 기반 타입을 잡는 채널(CLI)은 하위 타입이
    생겨도 바뀌지 않는다.
    """


class Absent(PluginError):
    """요청이 이름을 댄 것이 없다. `run()` 이 받은 에이전트와 이어 갈 앞 실행, `resume()` 이 받은
    실행이다. 요청이 댄 앞 실행이 sdk 의 패턴을 어긴 것도 이것이다 — 런타임은 그런 이름의 트레이스를
    만들 수 없다. 요청이 댄 에이전트나 실행이 가리키는 에이전트가 호출자가 볼 수 있는 집합 밖인 것도
    이것이고 메시지는 없는 것과 글자 그대로 같다(ADR 0023 의 2026-10-05 이력).

    재개할 때 트레이스가 가리키는 에이전트가 없는 것과 이어 가기의 고리에서 만나는 실행이 없는 것은
    이것이 아니다. 이름을 댄 것이 요청이 아니라 서버가 가진 기록이고, 요청이 가리킨 실행은 있다(ADR
    0014 의 2026-09-24 이력, ADR 0022).
    """


class NotResumable(PluginError):
    """요청이 가리킨 실행이 있지만 재개할 수 없다. 뜻은 셋이고 메시지가 가른다.

    형식 1 트레이스이거나, 일시정지가 아니거나, 결정이 가리킨 자리가 지금의 일시정지가 아니다(ADR
    0014 와 그 2026-09-28 이력). 재개할 실행의 트레이스가 손상됐으면 이것이 아니다. 실행의 상태가
    아니라 기록이 깨진 것이고, 그 주체와 견주기 전에 만난 것이라 `TraceDamagedBeforePrincipal`
    이다. 거슬러 읽는 고리에서 만난 손상은 주체를 확인한 뒤라 기반 타입 그대로다.
    """


class DifferentPrincipal(PluginError):
    """요청이 가리킨 실행이 있지만 요청한 주체의 것이 아니다(ADR 0022·0023). 메시지가 실행을 든다.

    던지는 자리는 둘이다. 이어 가기(`run(previous_run=)`)에서 이어 가는 쪽의 주체가 앞 실행의
    `run_started` 주체와 다르고 그 대화를 넘겨받을 수도 없는 것(ADR 0060)과, 자기 실행
    읽기(`read_own_run`, 재개의 첫 걸음이고 구독도 부른다)에서 결정하거나 구독하는 쪽의 주체가 그
    실행의 `run_started` 주체와 다른 것이다(ADR 0009 의 2026-10-03 이력). 손상된 트레이스의 주체는
    믿을 수 없으므로 그 실행을 읽다 만난
    손상(`TraceDamagedBeforePrincipal`)이 이것보다 먼저다. 이어 가기에서 앞 실행 자신의 기록 규칙은
    이것과 끝나지 않음 뒤라 기반 타입이다. 이것은 끝나지 않음(`NotContinuable`)과 재개
    불가(`NotResumable`)보다 먼저다 — 최종 사용자 경로가 남의 실행을 없는 실행처럼 숨기려면 남의
    실행의 상태가 먼저 드러나면 안 된다. 메시지는 남의 주체 이름을 들지 않는다. 운영자 채널의 표는
    409 로, 최종 사용자 경로의 표는 없는 실행과 같은 404 로 옮기고, CLI 는 기반 타입으로 잡아 진단과
    종료 코드 1 이다.
    """


class NotContinuable(PluginError):
    """요청이 가리킨 앞 실행이 있고 주체도 같지만 `run_finished` 로 끝나지 않아 이어 갈 수 없다.

    실패, 일시정지, 결말 없음이다(ADR 0022). 끝나지 않은 실행에는 출력이 없어 교환이 되지 않는다.
    메시지는 `run_status()` 로 파생한 상태를 든다 — 실패인지 일시정지인지에 따라 할 일이 다르다.
    `NotResumable` 을 쓰지 않는 이유는 그 이름과 독스트링이 재개를 말하기 때문이다. 이어 가기는
    재개가 아니다(용어집). 고리의 중간 실행이 끝나지 않은 것은 이것이 아니라 기록이 깨진 것이다.
    """


class Disabled(PluginError):
    """요청이 부른 플러그인이 있지만 운영자가 꺼 두었다(ADR 0017). 메시지가 종류와 이름을 든다.

    깨진 것이 아니라 운영자가 고른 상태다. 대상은 있지만 상태 때문에 요청을 허락하지 않으므로
    `NotResumable`·`NotContinuable`·`DifferentPrincipal` 과 같은 409 의 자리에 선다. 던지는 자리는
    `run()` 과 `resume()` 의 준비 단계이고, 요청한 에이전트, 재개할 실행의 트레이스가 가리키는
    에이전트, 그 에이전트가 쓰는 mcp 와 모델(에이전트가 고른 것이거나 기본 모델)과 스킬이
    대상이다(ADR 0040, ADR 0041). 판정 순서와 그 이유는 `core/run.py` 의 `_prepare`.
    꺼진 것이 무엇인지는 `PluginSource.read_disabled()` 가 답한다.
    """


class TraceDamagedBeforePrincipal(PluginError):
    """요청이 가리킨 실행의 트레이스를 그 실행의 주체와 견주기 전에 읽다 만난 손상(ADR 0023 의
    2026-10-16 이력). 메시지는 손상의 원문 그대로다.

    깨진 것이다. 대상이 없거나 대상의 상태나 주체가 요청을 허락하지 않는 하위 타입들과 달리 운영자
    면의 표는 다른 `PluginError` 처럼 500 과 원문으로 옮긴다 — ADR 0014 의 2026-09-26 이력의 기준
    ("깨졌나")은 그대로다. 따로 선 이유는 최종 사용자 면이 덮을 몫을 가르기 위해서다. 주체와 견주기
    전에는 그 실행이 누구의 것인지 모르므로 그대로 500 으로 내면 그 식별자의 남의 파일이 있다는 것이
    드러난다. 그래서 최종 사용자 면의 표는 이것만 없는 실행과 같은 404 로 덮는다. 주체를 확인한 뒤의
    고장(깨진 고리와 깨진 바로가기, 기록이 가리키는 에이전트의 부재, 구성 오류)은 요청한 사람 자신의
    실행과 대화에 관한 것이라 드러나는 남의 것이 없어 기반 타입 그대로다.

    던지는 자리는 요청이 가리킨 실행을 읽는 두 곳이다. 이어 가기의 앞 실행 읽기(`gather_continued`
    의 첫 읽기)와 자기 실행 읽기(`read_own_run`. 재개의 첫 걸음이고 구독도 부른다)다. 단건 읽기의
    손상(어댑터가 `PluginError` 로 감싸 올리는 실패 전부라 일시적인 읽기 오류도 든다), 읽은
    트레이스의 손상(`link_of`), 자기 실행 읽기에서 주체 앞에 서는 기록 규칙이 여기 든다. 같은
    읽기라도 주체를 확인한 뒤에 읽는 것은 기반 타입 그대로다. 고리나 바로가기를 따라갈 때, 재개가 앞
    실행을 다시 읽을 때, 이어 가기에서 주체·끝남 뒤에 보는 앞 실행 자신의 기록 규칙이 그렇다.
    """


@dataclass(frozen=True)
class UnknownEvent:
    """이 런타임이 모르는 종류. 원문을 그대로 들고 있어 옛 도구가 새 트레이스를 지우지 않는다."""

    raw: str


# 트레이스 형식 버전의 집합. 2 부터 이벤트가 재개의 입력이 될 만큼 두껍다(ADR 0008, 0009). 3 은
# 시작 이벤트에 이어 간 앞 실행이 늘고 대화 요약 이벤트가 생긴 것이다(ADR 0022). 형식을 올린 이유는
# 옛 런타임이 형식 3 파일을 헤더에서 통째로 거부하게 하기 위해서다 — 이 목록에 없는 버전은 읽히지
# 않으므로 반쯤 읽고 잘못 재개할 길이 없다. 버전이 뜻하는 것은 이벤트의 내용이라 어댑터가 아니라
# 여기가 소유한다. 어댑터는 이것을 헤더에 쓴다.
type TraceSchemaVersion = Literal["1", "2", "3"]


@dataclass(frozen=True)
class Trace:
    """한 실행의 트레이스. 이벤트는 쓴 순서 그대로다.

    schema_version 은 저장소가 그 실행을 쓸 때의 형식 버전이다. 버전 1 은 재개의 입력이 되는
    필드가 비어 있어 읽을 수는 있지만 재개할 수 없다(ADR 0009). 그 판정은 재개 진입점이 한다.
    """

    run_id: RunId
    schema_version: TraceSchemaVersion
    events: tuple[Event | UnknownEvent, ...]


# 실행 상태의 와이어 값 넷(ADR 0012). 넷째를 "실행 중"이라 부르지 않는 이유는 트레이스만으로는
# 증명할 수 없는 주장이기 때문이다. 프로세스가 죽어 사라진 실행도 끝 이벤트 없이 똑같이 보인다.
type RunStatus = Literal["paused", "finished", "failed", "unfinished"]


@dataclass(frozen=True)
class RunSummary:
    """목록에서 보이는 한 실행의 개요. 필드 일곱이고 전부 트레이스에서 파생된다(ADR 0012 이력).

    프롬프트, 토큰 수, 출력, 이벤트는 여기 없다. 목록은 개요를 보는 자리이지 내용을 읽는 자리가
    아니고, 목록 응답 하나가 모든 실행의 내용을 나르면 안 된다. 상태는 어디에도 저장하지 않는다.
    """

    run_id: RunId
    status: RunStatus
    schema_version: TraceSchemaVersion
    started_at: datetime
    last_at: datetime
    agent: AgentName
    principal: Principal


@dataclass(frozen=True)
class UnreadableTrace:
    """읽히지 않는 트레이스가 목록에서 요약 자리에 대신 세우는 표지(ADR 0012 이력).

    실행 식별자는 파일 이름에서 나오므로 확실하고, 나머지 여섯은 헤더와 이벤트에서 와 알 수 없다.
    부분 요약을 두지 않는 이유가 그것이다 — 필드를 선택으로 만들면 읽히는 행의 타입까지 약해지고,
    실행 상태에 다섯째 값을 두면 "값은 넷"을 개정하는 것이 된다. 표지는 요약이 아닌 다른 것이다.
    """

    run_id: RunId
    reason: str


@dataclass(frozen=True)
class UnreadableManifest:
    """매니페스트로 읽히지 않는 것이 목록에서 대신 세우는 표지. 선례는 위의 UnknownEvent 다.

    조용히 빼지도 않고 목록 전체를 실패시키지도 않는 이유, 단건이 그대로 PluginError 인 이유는
    ADR 0012 의 2026-09-22 이력에 있다.

    name 이 PluginName 이 아니라 str 인 것은 이 표지가 서는 경우 중 하나가 "디렉터리 이름이 플러그인
    이름의 패턴을 어긴다" 이기 때문이다. 유효한 이름이 아닌 값을 유효한 이름의 타입에 담으면 그
    타입이 뜻하는 것이 거짓이 된다. 이 이름으로 단건을 물으면 형식 위반이라 포트에 닿기 전에
    끝나지만, 표지는 이미 종류와 이름과 이유를 다 들고 있어 되물을 필요가 없다.
    """

    kind: PluginKind
    name: str
    reason: str


# 목록의 행. 읽힌 것과 표지가 같은 열에 산다.
type RunRow = RunSummary | UnreadableTrace
type ManifestRow = PluginManifest | UnreadableManifest


@dataclass(frozen=True)
class RunRecord:
    """대화를 묶는 데 쓰는 실행 하나의 기록. 요약에 시작 이벤트의 세 칸을 더한 것이다.

    요약이 아니라 따로 두는 이유는 요약의 필드가 일곱이라는 약속(`RunSummary`)을 지키기 위해서다.
    더한 칸은 앞 실행(`previous_run`), 요청(`request`), 요청한 계정(`requesting_account`)이고 모두
    시작 이벤트에서 온다. 어댑터가 목록처럼 헤더와 첫 줄과 마지막 줄만 읽어 만들고, 묶는 규칙은
    core 의 `list_conversations` 하나가 갖는다.
    """

    summary: RunSummary
    previous_run: RunId | None
    request: str
    requesting_account: str | None


@dataclass(frozen=True)
class ConversationLine:
    """대화 목록의 한 줄. 이어 가기로 이어진 실행들 가운데 갈라진 끝 하나를 대표한다.

    `last_run`·`status`·`agent`·`principal`·`last_started_at`·`last_at` 은 끝 실행의 것이고
    `first_request`·`requesting_account` 는 끝에서 거슬러 올라 닿은 첫 실행의 것이다. `principal` 이
    마지막 실행의 것이라 넘겨받은 대화의 줄은 로그인한 사람의 것이다(ADR 0060). `run_count` 는 그
    사이에 읽은 실행의 수이고 `complete` 는 첫 실행이 대화의 처음(앞 실행이 없는 실행)인지다.
    목록은 표시하는 자리라 이어 가기의 판정(주체, 끝남)을 다시 하지 않는다.
    """

    last_run: RunId
    status: RunStatus
    agent: AgentName
    first_request: str
    requesting_account: str | None
    principal: Principal
    run_count: int
    last_started_at: datetime
    last_at: datetime
    complete: bool


# 대화 목록의 행. 읽히지 않는 트레이스는 앞 실행을 알 수 없어 어느 대화에 드는지 모르므로 대화
# 줄과 따로 표지로 맨 뒤에 선다. 표지는 실행 목록의 것을 그대로 쓴다.
type ConversationRow = ConversationLine | UnreadableTrace


@dataclass(frozen=True)
class PluginKey:
    """플러그인 하나를 가리키는 (종류, 이름). 켜고 끄는 키다(ADR 0017).

    매니페스트가 아니라 이것이 키인 이유는 매니페스트가 읽히지 않는 플러그인도 끌 수 있어야 하기
    때문이다. 이름이 `PluginName` 인 것은 패턴을 어긴 이름이 운영자 파일에 들 수 없어서다 —
    그런 파일은 손상이다. 디렉터리가 없는 이름(고아 항목)은 들 수 있다. 그것은 손상이 아니다.
    """

    kind: PluginKind
    name: PluginName


def _name_matches(pattern: str, name: str) -> bool:
    """도구 이름 패턴이 이름 전체에 맞는가. `*` 는 아무 글자열(빈 것 포함)이고 다른 글자는 그대로다.

    `?` 나 `[...]` 같은 글롭의 다른 문법은 없다. Claude Code 의 도구 이름 패턴과 같은 범위다.
    """
    parts = pattern.split("*")
    return re.fullmatch(".*".join(re.escape(part) for part in parts), name, re.DOTALL) is not None


@dataclass(frozen=True)
class Rule:
    """운영자의 규칙 줄 하나. 서버(플러그인 이름 또는 없음)와 도구(이름 패턴 또는 없음)의 쌍이다(ADR
    0044).

    세 꼴이다. 맨 이름은 서버 없음이고 그 표가 덮는 에이전트의 모든 서버에서 그 이름의 도구에
    맞는다. `서버:*` 는 도구 없음이고 그 서버 플러그인의 모든 도구에 맞는다. `서버:도구` 는 둘 다
    있고 그 서버의 그 이름 도구에만 맞는다. 도구 칸의 `*` 는 패턴이라 맨 `*` 는 모든 서버의 모든
    도구에, `send_*` 는 그 접두로 시작하는 도구에 맞는다. 둘 다 없는 규칙은 어느 호출에나 맞게
    되므로 만들 수 없다. 파일의 글자를 이 값으로 바꾸는 것은 형식을 소유한 어댑터의 몫이라 여기는
    글자를 모른다.

    `position` 은 이 줄이 파일의 그 배열에서 몇째(0부터)인지이고, 어긋난 줄을 가리키는 문구가
    쓴다. 같음과 해시에 들지 않는다 — 같은 규칙이 다른 자리에 적혀도 한 규칙이고, 한 배열 안의 같은
    줄 둘을 집합이 합칠 때는 앞선 줄의 자리가 남는다. 파일에서 읽지 않은 값은 없음이다.
    """

    server: PluginName | None
    tool: str | None
    position: int | None = field(default=None, compare=False)

    def __post_init__(self) -> None:
        if self.server is None and self.tool is None:
            raise ValueError("규칙은 서버나 도구 가운데 하나는 있어야 한다")

    def matches(self, *, server: PluginName, tool: str) -> bool:
        """이 규칙이 (서버 플러그인 이름, 도구 이름) 한 쌍에 맞는가.

        `ToolSpec` 이 아니라 쌍을 받는다. 서버 칸은 연결이 낸 명세에만 있어서, 명세를 받으면 연결이
        서기 전의 판정(마스킹과 묻기의 충돌)이 이것을 쓰지 못한다. 매니페스트만으로 쌍을 안다.
        """
        return (self.server is None or self.server == server) and (
            self.tool is None or _name_matches(self.tool, tool)
        )


@dataclass(frozen=True)
class RuleSet:
    """표 하나의 규칙 줄들. 목록 종류가 넷이다(`deny`·`require_login`·`ask`·`allow`). 한 열은
    집합이다.

    같은 줄이 둘이거나 서로 겹쳐도 효과가 같거나 포함 관계라 해석이 갈리지 않으므로 거부하지 않고
    집합이 합친다.
    """

    deny: frozenset[Rule] = frozenset()
    ask: frozenset[Rule] = frozenset()
    allow: frozenset[Rule] = frozenset()
    require_login: frozenset[Rule] = frozenset()


@dataclass(frozen=True)
class Rules:
    """파일 전체. 공통 표 하나와 에이전트 이름 → 표의 지도다.

    에이전트 이름의 표가 실재하는 에이전트를 가리키는지는 보지 않는다. 지도는 받은 것을 복사해
    읽기 전용으로 든다 — 받은 쪽이 나중에 원본을 고쳐도 읽은 규칙이 바뀌지 않는다.
    """

    common: RuleSet = RuleSet()
    agents: Mapping[PluginName, RuleSet] = MappingProxyType({})

    def __post_init__(self) -> None:
        object.__setattr__(self, "agents", MappingProxyType(dict(self.agents)))


# 켜짐 쓰기의 결과. 부재를 예외가 아니라 값으로 말하는 것이 이 포트의 약속이고(ADR 0012 의
# 2026-09-26 이력), 손상과 쓰기 실패는 PluginError 다. 이미 그 상태였어도 `applied` 다 — 요청한
# 켜짐이 지금 상태라는 뜻이지 파일을 건드렸다는 뜻이 아니다.
type WriteOutcome = Literal["applied", "absent"]

# 목록의 기본 개수와 상한. 상한이 있어야 하는 이유는 첫 어댑터가 디렉터리를 훑어 전부 만든 뒤
# 자르기 때문이다 — 없으면 요청 하나가 "실행이 쌓여도 목록 응답이 그만큼 커지지 않는다"를
# 무력화한다. 두 숫자는 계약이라 openapi.json 에 박히고, 질의 검증도 이것을 읽는다.
# 상한이 막는 것은 응답 크기까지다. 스캔 비용은 저장소의 실행 개수에 비례하고 limit 이 그것을
# 줄이지 않으므로(자르는 것이 전부 만든 뒤다) 색인이 붙을 때까지 그렇다.
DEFAULT_LIMIT = 50
MAX_LIMIT = 200

# 시작 시각이 없는 행(표지)을 정렬 키에 앉히는 자리. 값 자체는 비교에만 쓰이고 밖으로 나가지 않는다.
_NO_START = datetime.min.replace(tzinfo=UTC)


@dataclass(frozen=True)
class Cursor:
    """목록의 정렬 키 하나. 오프셋이 아니라 키 그대로다(ADR 0012).

    오프셋을 쓰지 않는 이유는 트레이스가 계속 추가되는 디렉터리라 새 실행이 생길 때마다 페이지가
    밀리기 때문이다. 시작 시각이 없는 것은 표지뿐이고 그것은 실행 식별자로만 갈린다.
    """

    started_at: datetime | None
    run_id: RunId


def run_status(last: Event | UnknownEvent) -> RunStatus:
    """마지막 이벤트 하나로 실행 상태를 파생한다. 규칙이 사는 유일한 자리다(ADR 0012).

    관리와 채널과 CLI가 각자 다시 구현하면 셋이 다르게 대답한다. 모르는 종류여도 결말 없음인 것은
    파생 규칙을 문자 그대로 적용한 결과다 — 그 줄은 읽혔으므로 표지가 아니라 요약이고, 다섯째
    상태 값을 만들지 않는다.
    """
    match last:
        case RunPaused():
            return "paused"
        case RunFinished():
            return "finished"
        case RunFailed():
            return "failed"
        case _:
            return "unfinished"


def cursor_of(row: RunRow | ConversationRow) -> Cursor:
    """행 하나의 정렬 키. 다음 쪽을 물을 때 그대로 after 가 된다.

    대화 줄의 키는 끝 실행의 (시작 시각, 식별자)라 실행 목록의 키와 같은 모양이다(ADR 0012).
    """
    if isinstance(row, UnreadableTrace):
        return Cursor(started_at=None, run_id=row.run_id)
    if isinstance(row, ConversationLine):
        return Cursor(started_at=row.last_started_at, run_id=row.last_run)
    return Cursor(started_at=row.started_at, run_id=row.run_id)


def page_size(limit: int | None) -> int:
    """한 쪽의 크기. 없으면 기본값이고 1 과 MAX_LIMIT 사이가 아니면 ValueError 다.

    실행 목록과 대화 목록이 같은 규칙으로 질의를 검증한다. 조용히 clamp 하지 않는 이유는
    `TraceStore.list` 의 독스트링에 있다.
    """
    if limit is None:
        return DEFAULT_LIMIT
    if not 1 <= limit <= MAX_LIMIT:
        raise ValueError(f"limit 은 1 과 {MAX_LIMIT} 사이여야 한다: {limit}")
    return limit


def order_key(cursor: Cursor) -> tuple[bool, datetime, RunId]:
    """내림차순으로 정렬할 때의 비교 키. 정렬과 커서 비교가 같은 것을 보게 하려고 함수 하나다.

    내림차순이라 시작 시각이 있는 행이 먼저이고, 시각이 역순이며, 동률은 실행 식별자로 갈린다.
    표지는 시각이 없어 맨 뒤에 모이고 그 안에서도 식별자로 갈리므로 열 전체가 전순서다. 커서가
    어느 행이든 가리킬 수 있어야 페이지가 겹치지도 빠지지도 않는다.
    """
    at = cursor.started_at
    return (at is not None, at if at is not None else _NO_START, cursor.run_id)


class TraceStore(Protocol):
    """이벤트를 쓰고 한 실행의 트레이스를 읽고 실행들과 대화들을 열거한다. 첫 어댑터는 JSONL 파일.

    쓰는 곳과 읽는 곳이 항상 같다는 사실을 이 타입 하나가 강제한다(ADR 0009). 부재는 None.
    """

    def write(self, event: Event) -> None: ...

    def read(self, run_id: RunId) -> Trace | None: ...

    def list(
        self,
        *,
        status: RunStatus | None = None,
        limit: int | None = None,
        after: Cursor | None = None,
    ) -> Sequence[RunRow]:
        """실행 요약을 시작 시각 역순으로. 트레이스 전체가 아니다(ADR 0012).

        요약을 돌려주는 이유는 상태 파생 규칙의 소유권이다. run_id 만 돌려주면 부르는 쪽이 각
        실행을 다시 읽어(N+1) 상태를 직접 파생시켜야 하고 그 규칙이 core 밖으로 샌다.

        셋 다 선택이다. status 는 그 상태의 실행만 남기고(표지는 상태가 없어 함께 빠진다), after
        는 그 키 다음부터 준다. limit 은 개수를 자르며 없으면 DEFAULT_LIMIT 이고, **1 과
        MAX_LIMIT 사이가 아니면 ValueError 다.** 조용히 clamp 하지 않는 이유는 그것이 상한을
        요구한 이유를 무력화하는 요청을 성공으로 만들기 때문이고, PluginError 가 아닌 이유는 이것이
        디스크 손상이 아니라 부르는 쪽의 오류라서 HTTP 에서 500 이 아니라 422 로 갈려야 하기
        때문이다. 첫 어댑터는 디렉터리를 훑어 전부 만든 뒤 자르지만 시그니처가 이미 필터를 받으므로
        색인을 붙일 때 어댑터만 바뀐다.
        """
        ...

    def list_conversations(
        self,
        *,
        status: RunStatus | None = None,
        limit: int | None = None,
        after: Cursor | None = None,
    ) -> Sequence[ConversationRow]:
        """대화를 끝 실행의 시작 시각 역순으로. 동기이고 질의는 `list` 와 같은 셋이다.

        닿는 지점이 트레이스 디렉터리 그대로라 포트를 더하는 것이 아니라 이 포트의 메서드다(ADR
        0012). 구현은 실행마다 `RunRecord` 를 만들어 core 의
        `list_conversations`(`core/conversations.py`) 에 넘긴다. 묶는 규칙이 그 함수 한 곳에 있어
        색인을 붙이는 다음 어댑터도 같은 함수를 부른다. `status` 는 끝 실행의 상태이고 표지는 함께
        빠진다. `limit` 의 범위는 `list` 와 같다.
        """
        ...


class PluginSource(Protocol):
    """매니페스트와 스킬 문서를 읽고 종류별로 열거하고 에이전트를 로드하며, 꺼진 것을 읽고 켜짐을
    쓴다. 첫 어댑터는 파일시스템(ADR 0003).

    부재는 None 이나 값으로, 실패(파싱, import, 스킬 문서의 손상, 운영자 파일의 손상, 쓰기 실패)는
    PluginError 로 말한다. 켜짐은 플러그인 루트의 운영자 파일이 들고 닿는 바깥 지점이 플러그인
    디렉터리 그대로라 새 포트가 아니라 이 포트의 메서드 둘이다(ADR 0017, ADR 0012 의 2026-09-26
    이력).
    """

    def read_manifest(self, kind: PluginKind, name: PluginName) -> PluginManifest | None: ...

    def list_manifests(self, kind: PluginKind) -> Sequence[ManifestRow]:
        """종류 하나의 매니페스트를 전부. 파일시스템 배치가 종류별 디렉터리라 종류가 인자다.

        읽히는 것은 전부 돌아오고 읽히지 않는 것은 표지로 남는다. 없는 디렉터리는 빈 목록이다.
        """
        ...

    def read_skill(self, name: PluginName) -> Skill | None:
        """스킬 폴더의 스킬 문서를 읽은 값. 문서가 없으면 None 이고 폴더가 없어도 None 이다.

        부재는 값이고 손상은 PluginError 다. 파일을 여는 것부터 머리말의 거부까지 전부이고, 머리말의
        name 이 인자의 이름과 다른 것도 손상이다. 종류 인자는 없다 — 스킬 문서는 스킬 종류에만 있다.
        매니페스트의 부재는 `read_manifest` 가 따로 말한다. 동기다(재개의 첫 걸음에 `await` 가
        없다는 불변식이 준비 단계에 걸린다, ADR 0014). 캐시하지 않아 부를 때마다 파일을 다시 읽는다.
        """
        ...

    def load_agent(self, manifest: PluginManifest) -> BaseAgent: ...

    def read_disabled(self) -> frozenset[PluginKey]:
        """꺼진 (종류, 이름)의 집합을 한 번에. 운영자 파일이 없으면 빈 집합, 손상이면 PluginError.

        한 번에 읽는 이유는 둘이다. 관리 목록이 행마다 파일을 다시 읽지 않고, core 의 준비 단계가
        에이전트와 mcp 들과 모델과 스킬을 같은 순간의 상태로 판정한다(준비 한 번에 한 번 읽는다).
        **동기다.** 준비 단계는 `resume()` 의 첫 걸음 안이고 그 첫 걸음에 `await` 가 없다는 것이
        동시 재개의 불변식이다(ADR 0014). 캐시하지 않는다 — 부를 때마다 읽으므로 손편집도 다음
        요청부터 효력이 난다.
        """
        ...

    def read_rules(self) -> Rules:
        """운영자의 규칙 파일을 한 번에. 파일이 없으면 빈 `Rules`, 깨졌으면 PluginError.

        `read_disabled` 와 같은 모양이다. 인자가 없고, 공통 표와 에이전트별 표를 합치지 않고 파일의
        모양 그대로 돌려준다(합치는 규칙은 core 의 `applied_rule` 이 소유한다). **동기다** — 준비
        단계에서 부르는 메서드는 재개의 첫 걸음에 `await` 가 없다는 불변식에 걸린다(ADR 0014).
        캐시하지 않아 부를 때마다 디스크를 읽는다. 이 메서드가 약속하는 것은 읽은 값이고, 언제
        부르는지는 호출하는 쪽의 몫이다.
        """
        ...

    def write_enabled(self, kind: PluginKind, name: PluginName, *, enabled: bool) -> WriteOutcome:
        """(종류, 이름) 하나의 켜짐을 쓴다. `enabled` 는 쓸 값이지 동작을 고르는 플래그가 아니다.

        부재는 값으로 말한다. 그 자리에 매니페스트 파일이 없으면 쓰지 않고 `absent` 다. 판정 대상은
        파일이 있느냐이지 읽히느냐가 아니라, 매니페스트가 읽히지 않는 플러그인도 끌 수 있다. 부재
        판정이 운영자 파일의 손상 판정보다 먼저이고, 손상 판정이 "바뀌는 것이 없다"는 판단보다
        먼저다(ADR 0017 의 2026-09-27 둘째 이력). 바뀌는 것이 없으면 파일을 건드리지 않는다. 이것도
        동기다 — 한 프로세스 안의 쓰기 둘을 이벤트 루프가 줄세운다는 전제가 여기에 기댄다.
        """
        ...


@dataclass(frozen=True)
class Reached:
    """접속 확인이 붙었다."""


@dataclass(frozen=True)
class Unreached:
    """접속 확인이 붙어 보았지만 붙지 못했다. 까닭의 글(`reason`)을 든다.

    꺼 둔 플러그인이라 확인하지 않았다거나 그 확인의 대상이 아니라는 판정은 붙어 보기 전에 관리가
    내리는 것이라 포트의 값이 아니다(관리의 응답 모델에만 있다).

    `reason` 은 비지 않은 글이어야 한다. 응답 계약이 비지 않은 문자열을 요구하므로 빈 글이 오면
    관리가 응답을 만들지 못해 500 이다. 예외의 글(`str(error)`)이 비는 경우가 있으니 부르는 쪽이
    아니라 돌려주는 어댑터가 채운다.
    """

    reason: str


# 접속 확인 메서드의 결과. 붙었다와 붙지 못했다 둘뿐이다(ADR 0067 결정 "포트와 층").
type CheckOutcome = Reached | Unreached


class ModelSource(Protocol):
    """모델 매니페스트로 모델을 만들고, 그 모델이 가리키는 서버에 붙는지 확인한다.

    어댑터(`adapters/models.py`의 `ManifestModels`)가 제공사로 갈라 `anthropic`이면 langchain-
    anthropic의 `ChatAnthropic`(ADR 0040)을, `openai-compatible`이면 langchain-openai의
    `ChatOpenAI`(ADR 0057)를 만든다.

    모델을 만드는 `build` 는 **동기다.** 준비 단계는 `resume()` 의 첫 걸음 안이고 그 첫 걸음에
    `await` 가 없다는 것이 동시 재개의 불변식이다(ADR 0014). 실행마다 새 객체를 만들고 캐시하지
    않는다 — 운영자가 모델 파일을 고치면 다음 실행부터 듣게 하려는 것이다. 만들기는 키도 네트워크도
    요구하지 않아(키가 없는 것은 첫 호출에서 드러난다) 실패하는 것은 매니페스트가 모델로 쓸 수 없는
    모양일 때뿐이고, 그것은 `PluginError` 다. 매니페스트가 모델 종류인지는
    `PluginSource.read_manifest(MODEL, …)` 가 이미 걸렀다.

    `check` 는 접속 확인이고 **비동기다.** 관리만 부르고 core 의 런타임은 부르지 않는다. 약속은
    셋이다. 붙지 못한 것은 예외가 아니라 `Unreached` 로 돌려준다. 기한에 닿으면 연 것을 닫고
    `Unreached` 로 돌아온다. 취소는 삼키지 않는다. 구성 오류(모델이 아닌 종류, 공백뿐인
    `model_id`)는 `build` 와 같은 `PluginError` 로 올린다. 붙어 보는 동작은 어댑터가 정하고 이
    포트가 약속하지 않는다.
    """

    def build(self, manifest: PluginManifest) -> ChatModel: ...

    async def check(self, manifest: PluginManifest) -> CheckOutcome: ...


class Clock(Protocol):
    """현재 시각(UTC)과 실행 식별자. 첫 어댑터는 시스템 시계와 uuid4."""

    def now(self) -> datetime: ...

    def new_run_id(self) -> RunId: ...


@dataclass(frozen=True)
class ToolSpec:
    """모델에게 붙일 도구 하나. server 는 그 도구를 낸 서버 플러그인의 이름이고 input_schema 는
    JSON Schema. read_only 는 서버가 그 도구를 읽기만 한다고 밝힌 것이고 밝히지 않았으면 거짓이다.
    실행 중지의 '처리됐을 수 있는 도구' 알림에만 쓴다(ADR 0042 의 2026-12-31 이력)."""

    name: str
    server: PluginName
    description: str
    input_schema: Mapping[str, Json]
    read_only: bool = False


@dataclass(frozen=True)
class ToolResult:
    """도구가 돌려준 것. ok 가 거짓이면 content 는 에러 내용이다."""

    ok: bool
    content: str


class ToolConnection(Protocol):
    """ToolSource 가 연 연결. 도구 목록을 주고 도구를 부른다.

    `tools()` 가 주는 목록에서 도구 이름은 한 연결 안에서 유일하고, 그것을 보장하는 것은 어댑터다.
    같은 이름의 도구를 낸 서버가 둘이면 어댑터가 연결을 열며 실패한다. core 는 이름의 겹침을 다시
    보지 않는다.
    """

    def tools(self) -> Sequence[ToolSpec]: ...

    async def call(self, name: str, args: Mapping[str, Json]) -> ToolResult: ...


class ToolSource(Protocol):
    """서버 명세를 받아 도구를 연결한다. 시작과 종료의 수명이 있다. 첫 어댑터는 MCP(stdio와 http).

    connect 가 실패하면(서버 기동 실패) 실행은 run_failed 로 끝난다. 비어 있으면 도구 없이 연다.
    연결은 안(부르는 쪽)에서 난 예외를 감싸지 않고 그 객체 그대로 내보낸다. 닫기가 실패하면 그
    실패가 함께 나올 수 있다.

    `check_remote` 와 `check_stdio` 는 접속 확인이고 **비동기다.** 관리만 부르고 core 의 런타임은
    부르지 않는다. 서버의 모양으로 둘이 갈리는 것은 스스로 하는 확인의 길이 stdio 서버를 받지 못하게
    타입으로 가르려는 것이다(원격 서버는 `HttpServer`, stdio 서버는 `StdioServer`). 약속은 셋이다.
    붙지 못한 것은 예외가 아니라 `Unreached` 로 돌려준다. 기한에 닿으면 연 것을 닫고 `Unreached` 로
    돌아온다. 취소는 삼키지 않는다. 구성 오류는 실행과 같은 예외로 올린다. 붙어 보는 동작은 어댑터가
    정하고 이 포트가 약속하지 않는다.
    """

    def connect(
        self, servers: Mapping[PluginName, McpServer]
    ) -> AbstractAsyncContextManager[ToolConnection]: ...

    async def check_remote(self, name: PluginName, server: HttpServer) -> CheckOutcome: ...

    async def check_stdio(self, name: PluginName, server: StdioServer) -> CheckOutcome: ...
