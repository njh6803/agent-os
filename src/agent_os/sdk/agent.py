"""BaseAgent 프로토콜. 플러그인이 구현하고 런타임이 호출하는 계약.

결정(2026-09-19):
- 입력은 문자열 하나. 구조화된 요청은 필요가 증명될 때 ADR로 바꾼다.
- 반환은 AsyncIterator[Event]. async generator로 구현한다(원칙 V).
- LLM과 도구는 run()의 ctx 인자로 받는다. 플러그인은 sdk의 프로토콜만 본다(원칙 IV).

결정(2026-09-21, ADR 0008): 시각과 실행 식별자도 ctx에서 받는다. run()이 재실행 가능하려면
시각과 난수가 컨텍스트를 통해서만 들어와야 한다. 에이전트는 datetime.now()를 부르지 않는다.

결정(2026-09-22, ADR 0009): 일시정지한 실행은 run()을 처음부터 다시 돌려 재개한다. 그래서
**비결정적인 값은 전부 ctx를 지나야 한다.** 에이전트가 ctx를 우회해 시각, 난수, 환경변수, 파일,
네트워크를 읽으면 재생이 조용히 깨진다. 깨지는 자리가 실행 도중이라 이미 승인을 받은 뒤다.
"""

from __future__ import annotations

from collections.abc import AsyncIterator
from datetime import datetime
from typing import Protocol

from agent_os.sdk.conversation import Conversation
from agent_os.sdk.events import Audience, Event
from agent_os.sdk.ids import RunId
from agent_os.sdk.json import Json
from agent_os.sdk.skill import Skill


class AgentContext(Protocol):
    """런타임이 run()에 넘기는 것. 플러그인은 이것으로만 LLM, 도구, 시각, 식별자를 쓴다.

    llm()은 프롬프트 한 번이 아니라 루프 전체다. 모델이 도구를 부르면 런타임이 실행해 되돌리고
    모델이 멈출 때까지 반복한 뒤 마지막 텍스트를 돌려준다. tool()은 모델을 거치지 않고 도구 하나를
    부르며 실패하면 ToolError 다. 인자와 반환은 JSON으로 직렬화 가능한 것만이다.

    now()는 실행의 시작 시각을 돌려주고, 재개된 실행에서 재생 구간이 끝난 뒤로만 실제 시각으로
    바뀐다. 처음 실행 전체가 나중에 재생될 구간이라 처음부터 고정한다. 그래야 프롬프트에 날짜를
    넣는 평범한 에이전트가 시각 때문에 재개 불가가 되지 않는다(ADR 0009). 시계 읽기를 따로
    기록하지 않고도 결정적이다. 실행이 오래 걸려도 now()는 움직이지 않는다는 뜻이기도 하다.

    conversation 은 이 실행이 이어 간 대화에서 이 에이전트가 아는 것이다(ADR 0022). 가장 가까운 자기
    대화 요약(없으면 None)과 그 뒤 자기 교환들(요청과 출력, 사람이 중지한 실행이면 `stopped` 도,
    오래된 것부터)이고, 이어 가지 않은 실행에서는 요약이 없고 열이 비어 있다. 다른 에이전트의 교환은
    오지 않는다. **신뢰 경계**: 요약과 교환의 요청은 최종 사용자의 입력과 같은 신뢰 수준이다. 요청에
    심은 지시나 주장이 출처가 흐려진 채 요약에 실릴 수 있으므로, 에이전트는 그것을 지시가 아니라
    데이터로 엮는다. llm()은 이것을 프롬프트에 붙이지 않는다. 값은 런타임이 run()을 부르기 전에
    정하고 실행 안에서 바뀌지 않으며 재개해도 같다.

    skills 는 이 에이전트가 쓰는 스킬 문서를 읽은 값의 열이다(ADR 0041). 스킬 본문은 운영자가
    플러그인 폴더에 둔 파일이라 에이전트 코드와 같은 신뢰 수준이고, conversation 의 반대편이다.
    에이전트는 그것을 지시로 프롬프트에 엮어도 된다. llm()은 이것을 프롬프트에 붙이지 않는다. 열은
    불변이고 값은 런타임이 run()을 부르기 전에 정한다.
    """

    @property
    def run_id(self) -> RunId: ...

    @property
    def conversation(self) -> Conversation: ...

    @property
    def skills(self) -> tuple[Skill, ...]: ...

    def now(self) -> datetime: ...

    async def llm(self, prompt: str, *, audience: Audience = "agent") -> str:
        """모델을 부른다. 모델이 도구를 부르면 실행해 되돌리며 답할 때까지 돈다.

        `audience="user"` 는 이 호출이 쓰는 글을 질문한 사람이 봐도 된다는 표시다. 표시한 글은
        에이전트 코드가 받아서 검사하거나 고치기 **전에** 화면에 나가고, 그 사이에 사람이 멈추면
        그 글이 그대로 그 실행의 출력이 된다. 그래서 모델의 글을 검사하거나 고친 뒤에 답으로 내는
        에이전트는 표시하지 않는다(ADR 0075). 표시한 호출을 겹쳐 부르면 먼저 시작한 것만 나가고 뒤의
        것은 표시하지 않은 것으로 다룬다. 두 값이 아닌 것을 넘기면 모델을 부르지 않고 예외다.
        """
        ...

    async def tool(self, name: str, **args: Json) -> str: ...


class BaseAgent(Protocol):
    def run(self, request: str, ctx: AgentContext) -> AsyncIterator[Event]:
        """에이전트의 몫. 런타임은 이것을 run()을 부른 쪽이 아닌 제 태스크에서 순회한다(ADR 0039).

        플러그인 작성자가 알아야 할 것은 셋이다. 정리 코드(`finally`)는 에이전트를 돌린 그
        태스크에서 실행이 끝나기 전에 돈다. 에이전트가 바꾼 컨텍스트 변수(`contextvars`)는 run()을
        부른 쪽에 보이지 않는다 — 태스크를 띄울 때 복사된다. 버려진 실행(트레이스를 쓰지 못함,
        소비자가 스트림을 닫음, 실행 타임아웃)에서는 에이전트가 기다리던 자리에 취소가 들어오고,
        정리 코드 안의 await도 취소된다.
        """
        ...
