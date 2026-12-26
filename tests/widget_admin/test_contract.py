"""위젯 관리 서버의 계약 파일 `widget-admin/openapi.json` 이 코드와 맞는가(명세 widget-admin-server
"계약 파일과 생성 클라이언트").

계약 파일은 내보내기 도구가 뽑고 손으로 고치지 않는다. 최신성은 이 시험 하나가 판정한다. 파일 안의
약속(판 표시가 필수 정수이고 한 값으로 못 박히지 않은 것, 에러 문서가 봉투인 것)도 함께 본다.
"""

from __future__ import annotations

import importlib.metadata
import json

import pytest
from tools.export_widget_admin_openapi import OPENAPI_PATH, document

PATH = "/widget-settings/{site}"


def _committed():
    return json.loads(OPENAPI_PATH.read_text(encoding="utf-8"))


def test_커밋된_계약_파일은_앱이_지금_내는_계약과_같다() -> None:
    assert OPENAPI_PATH.read_text(encoding="utf-8") == document()


def test_계약_파일은_개행이_줄바꿈_하나이고_한국어가_그대로_읽힌다() -> None:
    raw = OPENAPI_PATH.read_bytes()

    assert b"\r\n" not in raw
    assert "위젯 관리 서버".encode() in raw


def test_계약의_판은_설치된_묶음의_판이다() -> None:
    info = _committed()["info"]

    assert info["version"] == importlib.metadata.version("widget-admin")


def test_읽는_경로의_작업_이름과_에러_문서가_계약에_있다() -> None:
    operation = _committed()["paths"][PATH]["get"]
    responses = operation["responses"]

    assert operation["operationId"] == "read_widget_settings"
    assert set(responses) == {"200", "404", "422", "500"}
    for status in ("404", "422", "500"):
        schema = responses[status]["content"]["application/json"]["schema"]
        assert schema == {"$ref": "#/components/schemas/ErrorEnvelope"}


def test_계약에_프레임워크_기본_검증_오류_모양이_없다() -> None:
    schemas = _committed()["components"]["schemas"]

    assert "HTTPValidationError" not in schemas
    assert "ValidationError" not in schemas


def test_판_표시는_필수_정수이고_한_값으로_못_박히지_않는다() -> None:
    settings = _committed()["components"]["schemas"]["WidgetSettings"]
    version = settings["properties"]["schema_version"]

    assert "schema_version" in settings["required"]
    assert version == {"title": "Schema Version", "type": "integer"}


def test_오류_코드의_어휘는_여덟이고_거절_한_줄은_까닭과_사이트를_필수로_싣는다() -> None:
    schemas = _committed()["components"]["schemas"]
    violation = schemas["Violation"]

    assert schemas["ErrorCode"]["enum"] == [
        "unauthorized",
        "forbidden",
        "invalid_request",
        "not_found",
        "conflict",
        "service_unavailable",
        "portal_unavailable",
        "internal_error",
    ]
    assert set(violation["required"]) == {"field", "message", "reason", "site"}
    assert violation["properties"]["reason"] == {"$ref": "#/components/schemas/Reason"}
    assert violation["properties"]["site"]["anyOf"] == [{"type": "string"}, {"type": "null"}]
    assert schemas["Reason"]["enum"] == [
        "required",
        "bad_format",
        "too_long",
        "malformed",
        "not_url",
        "url_userinfo",
        "name_taken",
        "issuer_taken",
        "out_of_range",
        "unknown_login_server",
        "in_use",
    ]


OPERATOR_OPERATIONS = {
    ("/operator/me", "get"): "read_operator_me",
    ("/operator/refresh", "post"): "refresh_operator_login",
    ("/operator/sites", "get"): "list_sites",
    ("/operator/sites", "post"): "create_site",
    ("/operator/sites/{name}", "get"): "read_site",
    ("/operator/sites/{name}", "put"): "update_site",
    ("/operator/sites/{name}", "delete"): "delete_site",
    ("/operator/login-servers", "get"): "list_login_servers",
    ("/operator/login-servers", "post"): "create_login_server",
    ("/operator/login-servers/{name}", "get"): "read_login_server",
    ("/operator/login-servers/{name}", "put"): "update_login_server",
    ("/operator/login-servers/{name}", "delete"): "delete_login_server",
}


def test_운영자용_경로는_누구인지와_갱신과_사이트_다섯과_로그인_서버_다섯이다() -> None:
    paths = _committed()["paths"]
    operator = {
        (path, method): operation["operationId"]
        for path, methods in paths.items()
        if "/operator" in path
        for method, operation in methods.items()
    }

    assert operator == OPERATOR_OPERATIONS


def test_운영자용_경로의_401은_인증_요구_머리를_싣지_않는다() -> None:
    """화면은 브라우저의 로그인 창이 아니라 자기 로그인 화면을 띄운다."""
    paths = _committed()["paths"]

    for path, method in OPERATOR_OPERATIONS:
        unauthorized = paths[path][method]["responses"]["401"]
        assert "WWW-Authenticate" not in unauthorized.get("headers", {})
        schema = unauthorized["content"]["application/json"]["schema"]
        assert schema == {"$ref": "#/components/schemas/ErrorEnvelope"}


def test_사이트_경로의_응답_갈래와_에러_문서가_계약에_있다() -> None:
    paths = _committed()["paths"]
    expected = {
        ("/operator/sites", "get"): {"200", "401", "403", "500", "503"},
        ("/operator/sites", "post"): {"201", "401", "403", "422", "500", "503"},
        ("/operator/sites/{name}", "get"): {"200", "401", "403", "404", "422", "500", "503"},
        ("/operator/sites/{name}", "put"): {
            "200",
            "401",
            "403",
            "404",
            "409",
            "422",
            "500",
            "503",
        },
        ("/operator/sites/{name}", "delete"): {
            "204",
            "401",
            "403",
            "404",
            "409",
            "422",
            "500",
            "503",
        },
    }

    for (path, method), statuses in expected.items():
        responses = paths[path][method]["responses"]
        assert set(responses) == statuses
        for status in statuses - {"200", "201", "204"}:
            schema = responses[status]["content"]["application/json"]["schema"]
            assert schema == {"$ref": "#/components/schemas/ErrorEnvelope"}


def test_로그인_서버_경로의_응답_갈래가_계약에_있다() -> None:
    paths = _committed()["paths"]
    read = {"200", "401", "403", "500", "503"}
    expected = {
        ("/operator/login-servers", "get"): read,
        ("/operator/login-servers", "post"): {"201", "401", "403", "422", "500", "502", "503"},
        ("/operator/login-servers/{name}", "get"): read | {"404", "422"},
        ("/operator/login-servers/{name}", "put"): read | {"404", "409", "422", "502"},
        ("/operator/login-servers/{name}", "delete"): {
            "204",
            "401",
            "403",
            "404",
            "409",
            "422",
            "500",
            "503",
        },
    }

    for (path, method), statuses in expected.items():
        responses = paths[path][method]["responses"]
        assert set(responses) == statuses
        for status in statuses - {"200", "201", "204"}:
            schema = responses[status]["content"]["application/json"]["schema"]
            assert schema == {"$ref": "#/components/schemas/ErrorEnvelope"}


@pytest.mark.parametrize("path", ["/operator/sites/{name}", "/operator/login-servers/{name}"])
def test_지우기는_저장_번호를_질의_인자로_필수로_받는다(path: str) -> None:
    parameters = _committed()["paths"][path]["delete"]["parameters"]
    query = {item["name"]: item for item in parameters if item["in"] == "query"}

    assert set(query) == {"save_number"}
    assert query["save_number"]["required"] is True
    assert query["save_number"]["schema"]["type"] == "string"


def test_사이트의_모델은_본문의_스물다섯_칸과_저장_번호를_글자로_싣는다() -> None:
    schemas = _committed()["components"]["schemas"]
    fields = set(schemas["SiteCreate"]["properties"]) - {"name"}

    assert len(fields) == 25
    assert set(schemas["SiteUpdate"]["properties"]) == fields | {"save_number"}
    assert set(schemas["Site"]["properties"]) == fields | {
        "name",
        "save_number",
        "last_changed_at",
        "last_changed_by",
        "portal_openness",
    }
    for model in ("Site", "SiteUpdate"):
        assert schemas[model]["properties"]["save_number"]["type"] == "string"
    assert set(schemas["SiteSummary"]["properties"]) == {
        "name",
        "heading",
        "agent",
        "portal_enabled",
        "issuer",
        "assurance",
        "last_changed_at",
        "last_changed_by",
        "portal_openness",
    }
    for model in ("SiteCreate", "SiteUpdate"):
        assert schemas[model]["additionalProperties"] is False
        assert set(schemas[model]["required"]) == set(schemas[model]["properties"])


def test_닫힌_사이트를_알리는_길의_요청과_답은_컴포넌트로만_있고_경로는_없다() -> None:
    committed = _committed()
    schemas = committed["components"]["schemas"]

    assert {"SiteOpennessRequest", "SiteOpennessAnswer", "SiteToCheck", "SiteOpenness"} <= set(
        schemas
    )
    assert not [path for path in committed["paths"] if "openness" in path or "contract" in path]


def test_로그인_서버의_안쪽_길_둘의_요청과_답은_컴포넌트로만_있고_칸은_명세의_이름이다() -> None:
    committed = _committed()
    schemas = committed["components"]["schemas"]

    # 이름은 명세 portal-login-admin "계약에 느는 것"의 표다. 위젯 테스트 페이지의 서버가 같은
    # 이름을 생성 타입으로 읽고 답한다.
    for model, fields in (
        ("LoginServerSecretRequest", {"issuer", "client_id", "client_secret"}),
        ("LoginServerSecretAnswer", {"client_secret_sealed"}),
        ("LoginServerStatesRequest", {"login_servers"}),
        ("LoginServerToCheck", {"name", "issuer", "client_id", "client_secret_sealed"}),
        ("LoginServerStatesAnswer", {"unreadable", "addresses"}),
        ("AddressTemplates", {"login", "logout", "login_callback", "logout_done"}),
    ):
        assert set(schemas[model]["properties"]) == fields, model
        assert set(schemas[model]["required"]) == fields, model
        assert schemas[model]["additionalProperties"] is False, model
    assert not [path for path in committed["paths"] if path.startswith("/internal/login-server")]


def test_까닭의_이름은_넷이고_열림은_열림과_닫힘과_확인하지_못함_셋이다() -> None:
    schemas = _committed()["components"]["schemas"]

    assert schemas["ClosedReason"]["enum"] == [
        "issuer_not_in_site_file",
        "origin_not_allowed",
        "key_mismatch",
        "login_server_missing",
    ]
    # 열림을 묻는 요청의 사이트마다 고른 로그인 서버의 이름이 있다. 없으면 `null` 이라 빠지면 안
    # 된다.
    assert set(schemas["SiteToCheck"]["required"]) == {
        "name",
        "issuer",
        "assurance",
        "login_server",
    }
    for model, state in (
        ("PortalOpen", "open"),
        ("PortalClosed", "closed"),
        ("PortalUnknown", "unknown"),
    ):
        assert schemas[model]["properties"]["state"]["const"] == state
    # 닫힘만 까닭을 싣고 하나 이상이다.
    assert set(schemas["PortalClosed"]["properties"]) == {"state", "reasons"}
    assert schemas["PortalClosed"]["properties"]["reasons"]["minItems"] == 1


def test_위젯_테스트_페이지의_답은_열림과_닫힘만_싣고_확인하지_못함은_싣지_않는다() -> None:
    answer = _committed()["components"]["schemas"]["SiteOpenness"]["properties"]["openness"]
    refs = {item["$ref"] for item in answer["oneOf"]}

    assert refs == {"#/components/schemas/PortalOpen", "#/components/schemas/PortalClosed"}


def test_갱신_경로는_Set_Cookie_머리를_문서에_싣고_응답의_갈래를_다_적는다() -> None:
    responses = _committed()["paths"]["/operator/refresh"]["post"]["responses"]

    assert set(responses) == {"204", "401", "403", "500", "503"}
    for status in ("204", "401"):
        assert "Set-Cookie" in responses[status]["headers"]
    for status in ("403", "500", "503"):
        assert "headers" not in responses[status]


def test_지금_누구인지_경로의_응답은_계정_이름_하나다() -> None:
    schemas = _committed()["components"]["schemas"]
    responses = _committed()["paths"]["/operator/me"]["get"]["responses"]

    assert set(responses) == {"200", "401", "403", "500", "503"}
    assert set(schemas["OperatorMe"]["properties"]) == {"name"}
    assert schemas["OperatorMe"]["required"] == ["name"]


def test_위젯_설정의_열쇠는_판_표시와_스무_칸이고_모두_필수다() -> None:
    settings = _committed()["components"]["schemas"]["WidgetSettings"]

    assert len(settings["properties"]) == 21
    assert "example_questions_style" in settings["properties"]
    assert set(settings["required"]) == set(settings["properties"])
    assert settings["additionalProperties"] is False
