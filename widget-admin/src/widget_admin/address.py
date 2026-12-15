"""운영자가 등록하는 주소의 검사(명세 portal-admin "주소의 검사", ADR 0064 결정 "주소의 검사").

주소인 칸 넷(문의 링크, 로그인 주소, 로그아웃 주소, 보고서 링크)에 같은 규칙 하나를 건다. 같은
규칙을 위젯 관리 화면과 위젯도 TypeScript 로 따로 들고 있어서, 세 자리가 같은 판정을 내는지는
사례 표(`tests/fixtures/url_cases/cases.json`)를 셋이 함께 읽는 시험이 잠근다.

판정은 순서대로 본다. 글자 수 상한, 주소로 풀리는 꼴, 사용자 정보 자리다. 꼴이 어긋난 주소는 사용자
정보 자리를 따지지 않는다. 쿼리와 `#` 뒤는 받는다.
"""

from __future__ import annotations

from urllib.parse import urlsplit

from widget_admin.errors import Reason

# 글자 수(유니코드 코드 포인트)의 상한.
URL_MAX_LENGTH = 2000
_LOCAL = "localhost"
# 브라우저의 주소 해석(`new URL()`)이 호스트에서 거절하는 글자 가운데, 주소를 나누는 `/?#@:` 와
# 공백·제어 문자(앞에서 걸러진다) 밖의 것이다.
_FORBIDDEN_HOST_CHARS = frozenset("%|^<>[]")


def url_problem(text: str) -> Reason | None:
    """주소를 받지 못하는 까닭. 받으면 `None` 이다(질의). 앞뒤 공백은 부르는 쪽이 이미 잘랐다."""
    if len(text) > URL_MAX_LENGTH:
        return Reason.TOO_LONG
    if any(char.isspace() or not char.isprintable() for char in text):
        return Reason.NOT_URL
    try:
        parts = urlsplit(text)
        # 포트가 숫자가 아니거나 범위 밖이면 이 접근에서 `ValueError` 가 난다.
        _ = parts.port
    except ValueError:
        return Reason.NOT_URL
    # 브라우저는 `\` 를 `/` 로 읽는다. `http://evil.com\.localhost/x` 를 파이썬은 호스트 이름이
    # `.localhost` 로 끝난다고 보지만 브라우저는 `evil.com` 으로 간다.
    if "\\" in parts.netloc:
        return Reason.NOT_URL
    host = parts.hostname
    # 호스트에 브라우저가 거절하는 글자(`%` 는 `a%20b.com`, `|`, `^`, `<`, `>`, 대괄호)가 있으면
    # 열지 못한다. 경로의 `%20` 은 받는다. 호스트 글자 전체를 허용 목록으로 좁히지는 않는다.
    # 한글 도메인(IDN)도 열리기 때문이다.
    if not host or any(char in _FORBIDDEN_HOST_CHARS for char in host):
        return Reason.NOT_URL
    # 호스트 이름은 주소를 풀어 이름 전체로 견준다. `localhost.example.test` 는 `localhost` 로
    # 시작하지만 다른 이름이다.
    is_local = host == _LOCAL or host.endswith(f".{_LOCAL}")
    if not (parts.scheme == "https" or (parts.scheme == "http" and is_local)):
        return Reason.NOT_URL
    # 이름만 있고 비밀번호가 없는 주소(`https://user@…`)와 빈 이름(`https://@…`)도 받지 않는다.
    if "@" in parts.netloc:
        return Reason.URL_USERINFO
    return None
