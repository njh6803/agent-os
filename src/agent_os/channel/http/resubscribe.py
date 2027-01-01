"""다시 연결하는 두 면(운영자 채널, 최종 사용자 면)이 함께 쓰는 `Last-Event-ID` 의 규칙.

`Last-Event-ID` 는 받는 쪽이 마지막으로 받은 이벤트나 항목의 `id`, 곧 트레이스의 자리다. 그 다음
자리부터 보낸다. 어느 실행을 누가 볼 수 있는지와 그 뒤에 무엇을 보내는지는 면마다 다르고 각 면의
모듈에 있다.
"""

from fastapi import HTTPException

# 헤더의 모양. 십진 정수의 글자이고 12자리면 어느 트레이스의 인덱스보다 크다. 어기면 422 이고
# `violations` 의 `field` 는 `header.last-event-id` 다. 헤더인 이유는 표준(HTML SSE)이 그 자리이고,
# 받는 쪽이 fetch 로 스트림을 읽으므로(`EventSource` 는 `Authorization` 을 못 싣는다) 어차피 직접
# 보내기 때문이다. 질의 파라미터는 두지 않는다 — 두 자리에 두면 둘이 다를 때의 규칙이 든다.
LAST_EVENT_ID_PATTERN = r"^[0-9]{1,12}$"


def first_unsent_index(last_event_id: str | None, last_index: int) -> int:
    """보낼 첫 자리(질의). 헤더가 없으면 0 이다.

    `last_index` 는 읽은 트레이스의 마지막 자리다. 그보다 큰 자리를 들고 오면 409 다 — 받는 쪽이
    서버의 기록보다 앞선 것을 봤다는 주장이라 상태가 맞지 않는다. 마지막 자리 그대로면 보낼 것이
    없는 정상 요청이다.
    """
    start = 0 if last_event_id is None else int(last_event_id) + 1
    if start > last_index + 1:
        raise HTTPException(
            status_code=409,
            detail=f"Last-Event-ID {start - 1} 이 이 실행의 마지막 자리 {last_index} 보다 크다",
        )
    return start
