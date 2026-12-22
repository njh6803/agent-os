"""사이트를 저장할 때의 검사를 위젯 관리 서버의 HTTP 경로에서 본다(명세 portal-admin "저장할 때의
검사", Testing Decisions의 위젯 관리 서버 사례).

규칙은 가장 높은 이음매 하나에서 본다. 요청을 `ASGITransport` 로 부르고 진짜 PostgreSQL 에 남은
줄과 바꾼 기록으로 확인한다. 어긋난 요청은 아무것도 쓰지 않는다.
"""

from __future__ import annotations

import json

import pytest
from sqlalchemy import text
from tests.postgres_support import plain
from tests.widget_admin.agent_os_stub import AgentOsStub
from tests.widget_admin.support import (
    SITES,
    operator,
    portal_body,
    register,
    replace,
    site_body,
    table_count,
    violation_pairs,
)
from tools.database_for_tests import ScopedDatabase

from widget_admin.database import WidgetAdminDatabase

count = table_count
reasons = violation_pairs


def _text(length: int) -> str:
    return "가" * length


CASES: list[tuple[str, dict[str, object], tuple[str, str]]] = [
    ("이름이 비었다", {"name": ""}, ("body.name", "required")),
    ("이름이 공백뿐이다", {"name": "   "}, ("body.name", "required")),
    ("이름이 대문자다", {"name": "Acme"}, ("body.name", "bad_format")),
    ("이름이 한 글자다", {"name": "a"}, ("body.name", "bad_format")),
    ("이름이 숫자로 시작한다", {"name": "1acme"}, ("body.name", "bad_format")),
    ("에이전트가 없다", {"agent": None}, ("body.agent", "required")),
    ("에이전트가 공백뿐이다", {"agent": "  \t "}, ("body.agent", "required")),
    ("에이전트가 길다", {"agent": _text(101)}, ("body.agent", "too_long")),
    ("에이전트에 줄바꿈이 있다", {"agent": "a\nb"}, ("body.agent", "bad_format")),
    ("위젯의 이름이 길다", {"heading": _text(61)}, ("body.heading", "too_long")),
    ("소개 한 줄이 길다", {"intro": _text(201)}, ("body.intro", "too_long")),
    ("입력창 안내 문구가 길다", {"placeholder": _text(101)}, ("body.placeholder", "too_long")),
    ("고지의 짧은 줄이 길다", {"notice_summary": _text(201)}, ("body.notice_summary", "too_long")),
    ("로그인 단추의 문구가 길다", {"login_label": _text(41)}, ("body.login_label", "too_long")),
    ("탭 제목이 길다", {"tab_title": _text(101)}, ("body.tab_title", "too_long")),
    ("소개 한 줄에 줄바꿈이 있다", {"intro": "가\r나"}, ("body.intro", "bad_format")),
    # 데이터베이스의 글 칸은 NUL 문자를 받지 못한다. 쓰기까지 가서 500 이 되지 않게
    # 꼴이 틀린 것으로 본다.
    ("소개 한 줄에 NUL 문자가 있다", {"intro": "가\x00나"}, ("body.intro", "bad_format")),
    (
        "고지 전문에 NUL 문자가 있다",
        {"notice_full": "가\x00나"},
        ("body.notice_full", "bad_format"),
    ),
    (
        "예시 질문 하나에 NUL 문자가 있다",
        {"example_questions": ["가", "나\x00다"]},
        ("body.example_questions.1", "bad_format"),
    ),
    # 이름과 발급자는 다른 사이트를 찾는 질의에 묶여 가는 값이다. NUL 이 그 질의까지 가면
    # 데이터베이스가 거절해 500 이 된다.
    ("이름에 NUL 문자가 있다", {"name": "ac\x00me"}, ("body.name", "bad_format")),
    (
        "발급자에 NUL 문자가 있다",
        portal_body(issuer="iss\x00uer"),
        ("body.issuer", "bad_format"),
    ),
    ("고지 전문이 길다", {"notice_full": _text(4001)}, ("body.notice_full", "too_long")),
    (
        "로그인 주소가 javascript: 로 시작한다",
        {"login_url": "javascript:alert(1)"},
        ("body.login_url", "not_url"),
    ),
    (
        "로그아웃 주소에 비밀번호가 있다",
        {"logout_url": "https://user:pw@help.example.com/logout"},
        ("body.logout_url", "url_userinfo"),
    ),
    (
        "문의 링크에 이름만 있다",
        {"contact_url": "https://user@help.example.com/contact"},
        ("body.contact_url", "url_userinfo"),
    ),
    (
        "문의 링크가 http 주소다",
        {"contact_url": "http://help.example.com/contact"},
        ("body.contact_url", "not_url"),
    ),
    (
        "로그인 주소가 2,000자를 넘는다",
        {"login_url": "https://help.example.com/" + "a" * 2000},
        ("body.login_url", "too_long"),
    ),
    (
        "예시 질문이 다섯이다",
        {"example_questions": list("가나다라마")},
        (
            "body.example_questions",
            "too_long",
        ),
    ),
    (
        "예시 질문 하나가 길다",
        {"example_questions": ["가", "나", _text(101)]},
        ("body.example_questions.2", "too_long"),
    ),
    (
        "예시 질문 하나에 줄바꿈이 있다",
        {"example_questions": ["가", "나\n다"]},
        ("body.example_questions.1", "bad_format"),
    ),
    ("발급자가 없다", portal_body(issuer=None), ("body.issuer", "required")),
    ("발급자가 길다", portal_body(issuer="i" * 501), ("body.issuer", "too_long")),
    ("신원 확인 방식이 없다", portal_body(assurance=None), ("body.assurance", "required")),
    ("고지 전문이 없다", portal_body(notice_full=None), ("body.notice_full", "required")),
    ("고지 전문이 공백뿐이다", portal_body(notice_full=" \n "), ("body.notice_full", "required")),
    (
        "보고서 링크가 http 주소다",
        portal_body(report_url="http://reports.example.com/acme"),
        ("body.report_url", "not_url"),
    ),
]


@pytest.mark.parametrize(
    ("body", "expected"), [case[1:] for case in CASES], ids=[c[0] for c in CASES]
)
async def test_틀린_값은_칸마다_까닭과_함께_422로_거절되고_아무것도_쓰지_않는다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    body: dict[str, object],
    expected: tuple[str, str],
) -> None:
    sent = {"name": "acme", **site_body(), **body}
    async with operator(opened, agent_os) as client:
        response = await client.post(SITES, json=sent)

    assert response.status_code == 422
    assert response.json()["code"] == "invalid_request"
    assert expected in reasons(response)
    assert await count(database, "sites") == 0
    assert await count(database, "site_changes") == 0


LONE_SURROGATE = "가\ud800나"

SURROGATE_CASES: list[tuple[str, dict[str, object], tuple[str, str]]] = [
    ("소개 한 줄", {"intro": LONE_SURROGATE}, ("body.intro", "bad_format")),
    ("고지 전문", {"notice_full": LONE_SURROGATE}, ("body.notice_full", "bad_format")),
    (
        "예시 질문 하나",
        {"example_questions": ["가", LONE_SURROGATE]},
        ("body.example_questions.1", "bad_format"),
    ),
    ("발급자", portal_body(issuer=LONE_SURROGATE), ("body.issuer", "bad_format")),
    ("이름", {"name": LONE_SURROGATE}, ("body.name", "bad_format")),
]


@pytest.mark.parametrize(
    ("body", "expected"),
    [case[1:] for case in SURROGATE_CASES],
    ids=[c[0] for c in SURROGATE_CASES],
)
async def test_짝_없는_surrogate가_든_글은_500이_아니라_422로_거절된다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    body: dict[str, object],
    expected: tuple[str, str],
) -> None:
    # 짝 없는 surrogate 는 UTF-8 로 쓸 수 없어 데이터베이스까지 가면 500 이 된다. 클라이언트의
    # 인코딩이 이 값을 막지 않도록 `\ud800` 이스케이프로 직접 보낸다.
    sent = {"name": "acme", **site_body(), **body}
    async with operator(opened, agent_os) as client:
        response = await client.post(
            SITES, content=json.dumps(sent), headers={"content-type": "application/json"}
        )

    assert response.status_code == 422
    assert expected in reasons(response)
    assert await count(database, "sites") == 0
    assert await count(database, "site_changes") == 0


async def test_고치기의_발급자에_NUL_문자가_있어도_500이_아니라_422다(
    database: ScopedDatabase, opened: WidgetAdminDatabase, agent_os: AgentOsStub
) -> None:
    async with operator(opened, agent_os) as client:
        created = await register(client, "acme", site_body())
        saved = created.json()["save_number"]
        response = await replace(client, "acme", saved, portal_body(issuer="iss\x00uer"))

    assert response.status_code == 422
    assert ("body.issuer", "bad_format") in reasons(response)
    assert await count(database, "site_changes") == 1


async def test_여러_칸이_어긋나면_까닭이_모두_온다(
    database: ScopedDatabase, opened: WidgetAdminDatabase, agent_os: AgentOsStub
) -> None:
    bad = site_body(
        agent=None,
        heading=_text(61),
        login_url="javascript:alert(1)",
        logout_url="https://u:p@example.com/out",
        example_questions=["가", "나", "다", "라", "마"],
    )

    async with operator(opened, agent_os) as client:
        response = await register(client, "Bad Name", bad)

    assert response.status_code == 422
    assert reasons(response) == {
        ("body.name", "bad_format"),
        ("body.agent", "required"),
        ("body.heading", "too_long"),
        ("body.login_url", "not_url"),
        ("body.logout_url", "url_userinfo"),
        ("body.example_questions", "too_long"),
    }
    assert await count(database, "sites") == 0


async def test_거절_한_줄은_사이트가_없고_어긋난_값을_싣지_않는다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub
) -> None:
    secret = "javascript:leak-me-9137"
    async with operator(opened, agent_os) as client:
        response = await register(client, "acme", site_body(login_url=secret))

    [line] = response.json()["violations"]
    assert line["site"] is None
    assert secret not in response.text
    assert set(line) == {"field", "message", "reason", "site"}


@pytest.mark.parametrize(
    "bad",
    [
        {"theme": "red"},
        {"mode": "auto"},
        {"logout_method": "popup"},
        {"expiry_notice_style": "toast"},
        {"login_prompt_style": "modal"},
        {"notice_full_style": "tooltip"},
        {"example_questions_style": "carousel"},
        {"assurance": "someone"},
        {"theme": None},
        {"agent": 5},
        {"hide_mode_switch": "maybe"},
        {"example_questions": "한 줄"},
        {"account": "mallory"},
    ],
    ids=lambda bad: next(iter(bad)) + "=" + str(next(iter(bad.values()))),
)
async def test_고르는_값_밖이거나_형이_틀린_요청은_malformed로_거절된다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    bad: dict[str, object],
) -> None:
    async with operator(opened, agent_os) as client:
        response = await register(client, "acme", {**site_body(), **bad})

    assert response.status_code == 422
    assert {line["reason"] for line in response.json()["violations"]} == {"malformed"}
    assert {line["site"] for line in response.json()["violations"]} == {None}
    assert await count(database, "sites") == 0


async def test_본문의_칸이_빠지면_malformed로_거절된다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub
) -> None:
    body = site_body()
    del body["heading"]

    async with operator(opened, agent_os) as client:
        response = await register(client, "acme", body)

    assert response.status_code == 422
    assert reasons(response) == {("body.heading", "malformed")}


async def test_이름이_이미_있으면_name_taken이고_다른_어긋남과_함께_온다(
    database: ScopedDatabase, opened: WidgetAdminDatabase, agent_os: AgentOsStub
) -> None:
    async with operator(opened, agent_os) as client:
        first = await register(client, "acme", site_body())
        second = await register(client, "acme", site_body(agent=None))

    assert first.status_code == 201
    assert second.status_code == 422
    assert reasons(second) == {("body.name", "name_taken"), ("body.agent", "required")}
    assert await count(database, "sites") == 1
    assert await count(database, "site_changes") == 1


async def test_발급자가_겹치면_issuer_taken이고_겹친_사이트의_이름이_온다(
    database: ScopedDatabase, opened: WidgetAdminDatabase, agent_os: AgentOsStub
) -> None:
    async with operator(opened, agent_os) as client:
        await register(client, "first", portal_body())
        second = await register(client, "second", portal_body(heading="둘째"))

    assert second.status_code == 422
    [line] = second.json()["violations"]
    assert (line["field"], line["reason"], line["site"]) == ("body.issuer", "issuer_taken", "first")
    assert await count(database, "sites") == 1


async def test_고치기가_다른_사이트의_발급자와_겹쳐도_issuer_taken이다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub
) -> None:
    async with operator(opened, agent_os) as client:
        await register(client, "first", portal_body())
        created = await register(client, "second", portal_body(issuer="https://other.example.test"))
        save_number = created.json()["save_number"]
        response = await replace(client, "second", save_number, portal_body())

    assert response.status_code == 422
    [line] = response.json()["violations"]
    assert (line["reason"], line["site"]) == ("issuer_taken", "first")


async def test_위젯_테스트_페이지에_담지_않은_사이트끼리는_발급자가_같아도_저장된다(
    database: ScopedDatabase, opened: WidgetAdminDatabase, agent_os: AgentOsStub
) -> None:
    shared = site_body(issuer="https://issuer.example.test", assurance="login")
    async with operator(opened, agent_os) as client:
        first = await register(client, "first", shared)
        second = await register(client, "second", shared)
        # 담은 사이트의 발급자와도 겹치지 않는다. 담지 않은 사이트의 발급자는 저장하지 않기
        # 때문이다.
        third = await register(client, "third", portal_body())

    assert [first.status_code, second.status_code, third.status_code] == [201, 201, 201]
    async with plain(database) as connection:
        result = await connection.execute(text("SELECT name, issuer FROM sites ORDER BY name"))
        assert result.all() == [
            ("first", None),
            ("second", None),
            ("third", "https://issuer.example.test"),
        ]


async def test_글_칸은_앞뒤_공백을_잘라_저장하고_잘라서_빈_글은_비운_것으로_저장한다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub
) -> None:
    body = site_body(
        agent="  assistant\t",
        heading="  안녕하세요  ",
        intro="   ",
        placeholder="\n",
        login_url="  https://help.example.com/login \n",
        example_questions=["  첫째 ", "", "   ", " 둘째"],
    )
    async with operator(opened, agent_os) as client:
        answer = (await register(client, "acme", body)).json()
        read = (await client.get(f"{SITES}/acme")).json()

    assert answer == read
    assert answer["agent"] == "assistant"
    assert answer["heading"] == "안녕하세요"
    assert answer["intro"] is None
    assert answer["placeholder"] is None
    assert answer["login_url"] == "https://help.example.com/login"
    assert answer["example_questions"] == ["첫째", "둘째"]


async def test_고지_전문의_줄바꿈은_LF로_고르고_앞뒤만_자르며_문단_사이의_빈_줄은_둔다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub
) -> None:
    notice = "\r\n  첫째 문단입니다.\r\n\r\n둘째 문단입니다.\r줄바꿈이 한 번 있습니다.\r\n\r\n"
    async with operator(opened, agent_os) as client:
        answer = (await register(client, "acme", portal_body(notice_full=notice))).json()

    assert answer["notice_full"] == "첫째 문단입니다.\n\n둘째 문단입니다.\n줄바꿈이 한 번 있습니다."


async def test_위젯_테스트_페이지에_담지_않으면_발급자와_신원_확인_방식과_보고서_링크가_지워진다(
    database: ScopedDatabase, opened: WidgetAdminDatabase, agent_os: AgentOsStub
) -> None:
    body = site_body(
        issuer="https://issuer.example.test",
        assurance="both",
        report_url="https://reports.example.test/acme",
    )
    async with operator(opened, agent_os) as client:
        answer = (await register(client, "acme", body)).json()

    assert (answer["portal_enabled"], answer["issuer"], answer["assurance"]) == (False, None, None)
    assert answer["report_url"] is None
    async with plain(database) as connection:
        result = await connection.execute(text("SELECT issuer, assurance, report_url FROM sites"))
        assert result.one() == (None, None, None)
