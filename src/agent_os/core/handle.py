"""실행 손잡이(ADR 0075, answer-streaming 명세 "쓰고 있는 글은 core가 든다").

채널이 실행을 시작하거나 재개할 때 만들어 `run()`이나 `resume()`에 넘긴다. 지금 쓰고 있는 글을 들고,
조각 메시지를 채널이 준 함수로 내보낸다. 글을 바꾸는 것은 core 뿐이고 채널은 읽기만 한다 — 다시
연결한 화면에 보낼 글과 core 가 아는 글이 글자까지 같아야 해서다. 채널이 실행에 청하는 것은 중지
(`stop()`) 하나다. 조각은 이벤트가 아니고 트레이스에
없다. 손잡이를 넘기지 않은 실행(명령줄, 평가의 worker)은 조각이 나가지 않는다. 나간 글이 없어 글이
나간 뒤 끊긴 응답도 다시 부르고, 그 밖은 같다.

실행을 시작하거나 모는 것이 아니라 실행 하나의 상태를 들고 중지 요청을 몸통에 전할 뿐이라, core 에
두지 않는 유스케이스 클래스가 아니다(`.claude/rules/core.md`).
"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from typing import Literal

from agent_os.core.model import mended

# `start` 는 새 글의 첫 조각, `more` 는 이어지는 조각, `so_far` 는 지금 든 글 전부다(빈 글이면 쓰고
# 있는 글이 없다).
type WritingPart = Literal["start", "more", "so_far"]


@dataclass(frozen=True)
class Writing:
    """조각 메시지 하나."""

    part: WritingPart
    text: str


class RunHandle:
    """실행 하나의 손잡이. 실행이 멈추거나 끝나면 닫히고, 닫힌 손잡이에는 조각이 더 나가지 않는다.
    재개는 새 손잡이로 시작한다.

    `send` 는 조각이 나올 때마다 곧바로 불리고 기다리지 않는다. 느린 받는 쪽이 모델의 답을 늦추지
    않게 하는 일은 부르는 쪽의 몫이다. `send` 는 던지지 않아야 한다 — 모델 호출 안에서 불려 던진
    예외가 그 호출의 실패가 된다.
    """

    def __init__(self, send: Callable[[Writing], None]) -> None:
        self._send = send
        self._writing = ""
        self._closed = False
        self._frozen = False
        self._press: Callable[[str | None], bool] | None = None

    @property
    def writing(self) -> str:
        """지금 쓰고 있는 글. 없으면 빈 글이다."""
        return self._writing

    def stop(self, account: str | None = None) -> bool:
        """이 실행을 멈춰 달라는 요청(ADR 0075). 받아들였는지를 바로 돌려준다. account 는 멈추는
        운영자 계정의 이름이고 계정 없이 낸 요청(최종 사용자, 로그인 없음)은 없음이다.

        받아들였으면 끝까지 몬 실행은 중지의 끝남 하나로 끝난다. 거듭 온 요청도 참이고 처음 계정이
        남는다. 결말이 이미 정해졌거나 아직 돌기 전이거나 스트림을 닫고 나간 실행이면 거짓이고
        아무것도 바뀌지 않는다. 실행을 모는 이벤트 루프에서 부른다.
        """
        # 받아들인 적 없이 닫힌 손잡이는 결말을 썼거나 나간 실행이다. 에이전트가 끝남을 낸 뒤에 다른
        # 이벤트를 더 남기면 마지막 이벤트로는 가를 수 없어 여기서 본다.
        if self._closed and not self._frozen:
            return False
        return self._press is not None and self._press(account)

    # 아래는 core 만 부른다.

    def bind(self, press: Callable[[str | None], bool]) -> None:
        """실행의 몸통이 중지 요청을 받는 자리를 건넨다."""
        self._press = press

    def freeze(self) -> str:
        """중지를 받아들였다. 든 글을 고정해 돌려주고 그 뒤의 조각과 비움을 버린다."""
        self._frozen = True
        return self._writing

    def draft(self) -> Draft:
        """모델을 한 번 부를 때 쓸 글. 다시 부르면 새로 만든다."""
        return Draft(self)

    def begin(self, text: str) -> None:
        self._put(Writing("start", text), text)

    def extend(self, text: str) -> None:
        self._put(Writing("more", text), self._writing + text)

    def discard(self) -> None:
        """쓰던 글을 버리고 화면에도 버리라고 알린다."""
        self._put(Writing("so_far", ""), "")

    def clear(self) -> None:
        """쓴 글이 중간 글이 됐다. 화면은 모델 호출 이벤트로 알기 때문에 조각 없이 비운다."""
        if not self._frozen:
            self._writing = ""

    def close(self) -> None:
        """실행이 멈췄거나 끝났다. 남아 도는 호출(기다리지 않고 띄운 것)의 조각을 버린다."""
        self._writing = ""
        self._closed = True

    def _put(self, message: Writing, writing: str) -> None:
        if self._closed or self._frozen:
            return
        self._writing = writing
        self._send(message)


class Draft:
    """모델 호출 하나가 쓰는 글. 첫 글자가 오기까지의 공백과 줄바꿈, 반쪽만 온 그림글자를 붙잡았다가
    손잡이에 넘긴다. 아무것도 넘기지 않은 호출은 앞의 글을 건드리지 않는다."""

    def __init__(self, handle: RunHandle) -> None:
        self._handle = handle
        self._blank = ""
        self._half = ""
        # 화면에 글이 나갔는가. 나간 뒤에 끊긴 응답은 다시 부르지 않는다.
        self.shown = False

    def add(self, piece: str) -> None:
        text = self._half + piece
        self._half = ""
        if text and "\ud800" <= text[-1] <= "\udbff":
            text, self._half = text[:-1], text[-1]
        self._put(mended(text))

    def flush(self) -> None:
        """모델 호출이 답을 냈다. 짝이 오지 않은 반쪽을 마저 넘긴다."""
        half, self._half = self._half, ""
        self._put(mended(half))

    def set_aside(self) -> None:
        """답이 도구를 요청해 쓴 글이 중간 글이 됐다."""
        if self.shown:
            self._handle.clear()

    def discard(self) -> None:
        """모델 호출이 실패했다."""
        if self.shown:
            self._handle.discard()

    def _put(self, text: str) -> None:
        if not text:
            return
        if self.shown:
            self._handle.extend(text)
            return
        self._blank += text
        if self._blank.strip():
            self.shown = True
            self._handle.begin(self._blank)
