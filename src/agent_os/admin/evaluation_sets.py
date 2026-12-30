"""평가 세트의 HTTP 모양과 라우터: 목록, 만들기, 파일 검사, 읽기, 저장, 지우기(ADR 0069, 명세
answer-eval "관리 경로와 권한").

읽는 경로 둘은 '보기' 권한이, 나머지 넷은 '평가 관리'(`manage_evaluations`) 권한이 있는 계정만
부른다. 권한은 라우터에 건 의존성이 형식 검사보다 먼저 가린다. 규칙과 저장은 `agent_os.evaluation`이
하고 이 모듈은 요청을 풀어 넘기고 답을 모양으로 옮긴다.

본문의 검사는 세 겹이다. 데이터베이스가 받지 못하는 글자(값이 0인 글자, 짝 없는 서로게이트)를 칸의
꼴보다 먼저 보고, 칸의 꼴은 모델이 보고, 여러 칸에 걸친 규칙은 `content_problems`가 본다. 셋 다
저장소에 닿기 전의 422다. `violations`의 `field`는 뒤의 둘이면 `body.items.0.id` 같은 칸의 자리이고,
저장하지 못하는 글자는 `body` 하나다. 파일 검사는 틀린 줄이 있어도 200이다. 검사가 할 일을 다 한
것이기 때문이다(명세 "파일을 올리는 길").

응답 모델의 독스트링은 한 줄이고 논증은 `#` 주석에 둔다. 라우트는 `operation_id`를 손으로 주고
자기가 내는 에러를 문서에 적는다. 경로의 `{set_id}`는 uuid로 받고 꼴이 틀리면 422다.
"""

from __future__ import annotations

from collections.abc import Sequence
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query, Request, Response
from fastapi.exceptions import RequestValidationError
from pydantic import (
    AwareDatetime,
    BaseModel,
    ConfigDict,
    Field,
    JsonValue,
    TypeAdapter,
    ValidationError,
    model_validator,
)

from agent_os.admin.auth import actor_name
from agent_os.evaluation.content import (
    MAX_NAME_LENGTH,
    UNSTORABLE_REASON,
    EvaluationItem,
    EvaluationSetSettings,
    Problem,
    content_problems,
    criterion_count,
    unstorable_path,
)
from agent_os.evaluation.judging import DEFAULT_WITH_READING, DEFAULT_WITHOUT_READING
from agent_os.evaluation.set_admin import (
    EvaluationSetAbsent,
    EvaluationSetAdmin,
    EvaluationSetInUse,
    EvaluationSetVersionAbsent,
    RenamedByOthers,
    SavedByOthers,
    SetVersionView,
)
from agent_os.evaluation.set_file import MAX_LISTED_PROBLEMS, SetFileTooLarge, SettingsSource
from agent_os.evaluation.store import EvaluationSetNameTaken, SetSummary
from agent_os.http.permissions import REQUIRE_PERMISSION
from agent_os.http.routes import documented_errors

SET_ABSENT_MESSAGE = "그런 평가 세트가 없다"
VERSION_ABSENT_MESSAGE = "그런 판이 없다"
NAME_TAKEN_MESSAGE = "같은 이름의 평가 세트가 이미 있다"
_REDO = "고친 것을 옮겨 적은 뒤 다시 저장한다"

_JSON: TypeAdapter[JsonValue] = TypeAdapter(JsonValue)

_Name = Annotated[str, Field(min_length=1, max_length=MAX_NAME_LENGTH)]
# 판 번호 칸은 32비트 정수다
_MAX_VERSION_NUMBER = 2**31 - 1


def _has_unstorable(value: object) -> bool:
    try:
        parsed = _JSON.validate_python(value)
    except ValidationError:
        # JSON 이 아닌 모양은 칸의 꼴 검사가 나무란다
        return False
    return unstorable_path(parsed) is not None


# 요청 본문의 공통 모양. 데이터베이스가 받지 못하는 글자는 칸의 꼴보다 먼저 본다. 꼴의 오류가 깨진
# 칸 이름을 `violations` 에 싣으면 응답을 UTF-8 로 쓰지 못하기 때문이다
class StorableBody(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    @model_validator(mode="before")
    @classmethod
    def _storable(cls, value: object) -> object:
        if _has_unstorable(value):
            raise ValueError(UNSTORABLE_REASON)
        return value


class NewEvaluationSet(StorableBody):
    """만들 평가 세트. 설정과 항목은 비울 수 있다."""

    name: _Name
    settings: EvaluationSetSettings = EvaluationSetSettings()
    items: tuple[EvaluationItem, ...] = ()


class EvaluationSetSave(StorableBody):
    """바탕으로 삼은 판 번호와 이름, 저장할 이름과 설정과 항목 전체."""

    base_version: Annotated[int, Field(strict=True, ge=1)]
    base_name: str
    name: _Name
    settings: EvaluationSetSettings
    items: tuple[EvaluationItem, ...]


class EvaluationSetFile(StorableBody):
    """검사할 평가 세트 파일의 글과 바탕으로 삼을 세트."""

    text: str
    set_id: UUID | None = None


class EvaluationSetRow(BaseModel):
    """평가 세트의 줄."""

    id: UUID
    name: str
    version: int
    item_count: int
    # 판정 기준이 붙은 항목의 수
    criterion_count: int
    saved_at: AwareDatetime
    saved_by: str
    evaluation_count: int
    has_reading: bool


class EvaluationSetList(BaseModel):
    """평가 세트 전부. 새로 만든 것부터."""

    evaluation_sets: list[EvaluationSetRow]


class EvaluationSetVersionRow(BaseModel):
    """판 하나의 요약."""

    version: int
    saved_at: AwareDatetime
    saved_by: str
    item_count: int
    criterion_count: int


class EvaluationDefaultInstructions(BaseModel):
    """제품에 든 기본 판정 지시문 둘."""

    # 읽는 법이 있는 세트(답이 맞나와 근거 없는 문장이 섞였나)와 없는 세트(답이 맞나)의 것
    with_reading: str
    without_reading: str


class EvaluationSetVersion(EvaluationSetRow):
    """평가 세트의 판 하나."""

    latest_version: int
    versions: list[EvaluationSetVersionRow]
    settings: EvaluationSetSettings
    items: list[EvaluationItem]
    default_instructions: EvaluationDefaultInstructions


class SetFileProblemRow(BaseModel):
    """틀린 줄 하나. 줄에 매이지 않은 문제는 `line`이 없다."""

    line: int | None
    field: str | None
    reason: str


class EvaluationSetFileCheck(BaseModel):
    """파일에서 읽어 낸 것. 저장하지 않았다."""

    items: list[EvaluationItem]
    settings: EvaluationSetSettings
    settings_from: SettingsSource
    item_count: int
    criterion_count: int
    problems: list[SetFileProblemRow]
    problem_count: int


def _row(summary: SetSummary) -> EvaluationSetRow:
    return EvaluationSetRow(
        id=summary.id,
        name=summary.name,
        version=summary.latest_version,
        item_count=summary.item_count,
        criterion_count=summary.criterion_count,
        saved_at=summary.saved_at,
        saved_by=summary.saved_by,
        evaluation_count=summary.evaluation_count,
        has_reading=not summary.settings.reading.is_empty,
    )


def _version(view: SetVersionView) -> EvaluationSetVersion:
    shown = view.shown
    return EvaluationSetVersion(
        id=view.id,
        name=view.name,
        version=shown.version,
        item_count=len(shown.items),
        criterion_count=shown.criterion_count,
        saved_at=shown.saved_at,
        saved_by=shown.saved_by,
        evaluation_count=view.evaluation_count,
        has_reading=not shown.settings.reading.is_empty,
        latest_version=view.latest_version,
        versions=[
            EvaluationSetVersionRow(
                version=one.version,
                saved_at=one.saved_at,
                saved_by=one.saved_by,
                item_count=one.item_count,
                criterion_count=one.criterion_count,
            )
            for one in view.versions
        ],
        settings=shown.settings,
        items=list(shown.items),
        default_instructions=EvaluationDefaultInstructions(
            with_reading=DEFAULT_WITH_READING, without_reading=DEFAULT_WITHOUT_READING
        ),
    )


def rejected(problems: Sequence[Problem]) -> RequestValidationError:
    return RequestValidationError(
        [
            {"type": "value_error", "loc": ("body", *one.path), "msg": one.reason}
            for one in problems[:MAX_LISTED_PROBLEMS]
        ]
    )


def _check_content(settings: EvaluationSetSettings, items: tuple[EvaluationItem, ...]) -> None:
    problems = content_problems(settings, items)
    if problems:
        raise rejected(problems)


def _ro_particle(word: str) -> str:
    """'(으)로'를 마지막 글자에 맞춰 고른다. 한글도 숫자도 아니면 둘을 함께 적는다."""
    last = word[-1]
    if "가" <= last <= "힣":
        # 받침이 없거나 ㄹ 받침이면 '로'다
        return "로" if (ord(last) - ord("가")) % 28 in (0, 8) else "으로"
    if last in "036":
        return "으로"
    return "로" if last in "1245789" else "(으)로"


def _da_ending(number: int) -> str:
    """수 뒤의 '(이)다'."""
    return "이다" if number % 10 in (0, 1, 3, 6, 7, 8) else "다"


def evaluation_sets_router(*, admin: EvaluationSetAdmin) -> APIRouter:
    """`create_app`이 앱에 붙인다. 평가 세트를 다루는 일은 관리의 것이라 `agent_os.admin`에 산다."""
    router = APIRouter(responses=documented_errors(500), dependencies=[REQUIRE_PERMISSION])

    @router.get(
        "/evaluation-sets",
        operation_id="list_evaluation_sets",
        responses=documented_errors(401, 403),
    )
    async def list_sets() -> EvaluationSetList:
        return EvaluationSetList(evaluation_sets=[_row(one) for one in await admin.summaries()])

    @router.post(
        "/evaluation-sets",
        status_code=201,
        operation_id="create_evaluation_set",
        responses=documented_errors(401, 403, 409, 422, descriptions={409: NAME_TAKEN_MESSAGE}),
    )
    async def create_set(body: NewEvaluationSet, request: Request) -> EvaluationSetVersion:
        _check_content(body.settings, body.items)
        try:
            view = await admin.create(body.name, body.settings, body.items, actor_name(request))
        except EvaluationSetNameTaken:
            raise HTTPException(status_code=409, detail=NAME_TAKEN_MESSAGE) from None
        return _version(view)

    @router.post(
        "/evaluation-sets/check",
        operation_id="check_evaluation_set_file",
        responses=documented_errors(401, 403, 404, 422),
    )
    async def check_file(body: EvaluationSetFile) -> EvaluationSetFileCheck:
        try:
            checked = await admin.check_file(body.text, body.set_id)
        # 판이 없는 것은 바탕 세트를 읽는 사이에 지워진 것이다
        except (EvaluationSetAbsent, EvaluationSetVersionAbsent):
            raise HTTPException(status_code=404, detail=SET_ABSENT_MESSAGE) from None
        except SetFileTooLarge as error:
            raise rejected([Problem(("text",), str(error))]) from None
        return EvaluationSetFileCheck(
            items=list(checked.items),
            settings=checked.settings,
            settings_from=checked.settings_from,
            item_count=len(checked.items),
            criterion_count=criterion_count(checked.items),
            problems=[
                SetFileProblemRow(line=one.line, field=one.field, reason=one.reason)
                for one in checked.problems
            ],
            problem_count=checked.problem_count,
        )

    @router.get(
        "/evaluation-sets/{set_id}",
        operation_id="read_evaluation_set",
        responses=documented_errors(401, 403, 404, 422),
    )
    async def read_set(
        set_id: UUID, version: Annotated[int | None, Query(ge=1, le=_MAX_VERSION_NUMBER)] = None
    ) -> EvaluationSetVersion:
        try:
            return _version(await admin.read(set_id, version))
        except EvaluationSetAbsent:
            raise HTTPException(status_code=404, detail=SET_ABSENT_MESSAGE) from None
        except EvaluationSetVersionAbsent:
            raise HTTPException(status_code=404, detail=VERSION_ABSENT_MESSAGE) from None

    @router.put(
        "/evaluation-sets/{set_id}",
        operation_id="update_evaluation_set",
        responses=documented_errors(
            401,
            403,
            404,
            409,
            422,
            descriptions={409: "다른 사람이 먼저 저장했거나 같은 이름의 평가 세트가 있다"},
        ),
    )
    async def update_set(
        set_id: UUID, body: EvaluationSetSave, request: Request
    ) -> EvaluationSetVersion:
        _check_content(body.settings, body.items)
        try:
            view = await admin.save(
                set_id,
                base_version=body.base_version,
                base_name=body.base_name,
                name=body.name,
                settings=body.settings,
                items=body.items,
                actor=actor_name(request),
            )
        except EvaluationSetAbsent:
            raise HTTPException(status_code=404, detail=SET_ABSENT_MESSAGE) from None
        except SavedByOthers as error:
            latest = error.latest_version
            message = f"다른 사람이 먼저 저장해 최신 판이 {latest}{_da_ending(latest)}. {_REDO}"
            raise HTTPException(status_code=409, detail=message) from None
        except RenamedByOthers as error:
            renamed = f"'{error.name}'{_ro_particle(error.name)}"
            message = f"다른 사람이 먼저 저장해 이름이 {renamed} 바뀌었다. {_REDO}"
            raise HTTPException(status_code=409, detail=message) from None
        except EvaluationSetNameTaken:
            raise HTTPException(status_code=409, detail=NAME_TAKEN_MESSAGE) from None
        return _version(view)

    @router.delete(
        "/evaluation-sets/{set_id}",
        status_code=204,
        response_class=Response,
        operation_id="delete_evaluation_set",
        responses=documented_errors(
            401,
            403,
            404,
            409,
            422,
            descriptions={409: "이 평가 세트로 돌린 평가가 있다"},
        ),
    )
    async def delete_set(set_id: UUID) -> None:
        try:
            await admin.delete(set_id)
        except EvaluationSetAbsent:
            raise HTTPException(status_code=404, detail=SET_ABSENT_MESSAGE) from None
        except EvaluationSetInUse as error:
            message = f"이 평가 세트로 돌린 평가가 {error.evaluation_count}개라 지우지 못한다"
            raise HTTPException(status_code=409, detail=message) from None

    return router
