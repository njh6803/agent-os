"""`ReportDocument`를 사람이 읽는 문서의 차례로 늘어놓는다. HTML과 마크다운이 이 하나를 그려
두 형식의 내용과 숫자가 같다.

제품이 지은 글은 `str`로, 운영자, 세트 파일, 모델, 도구에서 온 글은 `Foreign`으로 든다. 모델의
답만 `AnswerText`다. 그리는 쪽(`report_render.py`)이 둘을 글자로만 들어가게 옮긴다. 바깥에서 온
글을 `str`에 끼워 넣으면 그 보호가 사라진다.
"""

from __future__ import annotations

from collections.abc import Iterable, Sequence
from dataclasses import dataclass
from datetime import UTC, datetime

from agent_os.evaluation.reading import SourceOutcome
from agent_os.evaluation.report import (
    ReportConditions,
    ReportDocument,
    ReportItem,
    ReportItemTexts,
    ReportRound,
    ReportRoundTexts,
)
from agent_os.evaluation.store import AttemptFailureCause, Interruption
from agent_os.evaluation.summary import Ratio, SearchCountRow, VerdictCounts

TITLE = "평가 보고서"
_PENDING = "끝나면 센다"
_NONE_WRITTEN = "적지 않음"

_CAUSES: dict[AttemptFailureCause, str] = {
    "conversation_summary": "대화 요약 실패",
    "timeout": "시간 초과",
    "tool_connection": "도구 서버에 붙지 못함",
    "model_call": "모델 호출 실패",
    "tool_failure": "도구 실행 실패",
    "loop_limit": "턴의 끝을 넘김",
    "resume_mismatch": "이어 돌리기가 앞 실행과 어긋남",
    "agent_code": "에이전트 코드의 오류",
    "login_required": "로그인이 필요함",
    "other": "그 밖의 원인",
    "not_started": "시작하지 못함",
    "cut_off": "도중에 끊김",
}

_SOURCES: dict[SourceOutcome, str] = {"hit": "출처 적중", "other": "다른 출처", "none": "출처 없음"}

LAST_RUN_BY = "마지막으로 돌린 계정"

INTERRUPTIONS: dict[Interruption, str] = {
    "stopped": "운영자가 중지했다",
    "restored": "백업을 복원했다",
    "account_blocked": "미리 승인한 계정이 막혔거나 '승인 결정' 권한을 잃었다",
}


@dataclass(frozen=True)
class Foreign:
    """제품이 짓지 않은 글."""

    text: str


type Inline = tuple[str | Foreign, ...]


@dataclass(frozen=True)
class Heading:
    level: int
    content: Inline


@dataclass(frozen=True)
class Paragraph:
    content: Inline


@dataclass(frozen=True)
class Table:
    headers: tuple[str, ...]
    rows: tuple[tuple[Inline, ...], ...]


@dataclass(frozen=True)
class AnswerText:
    """모델이 쓴 답. 줄바꿈과 마크다운 글자를 그대로 보인다."""

    text: str


type Block = Heading | Paragraph | Table | AnswerText


def title(document: ReportDocument) -> Inline:
    conditions = document.conditions
    return (f"{TITLE}: ", Foreign(conditions.set_name), f" 판 {conditions.set_version}")


def layout(document: ReportDocument) -> tuple[Block, ...]:
    """제목을 뺀 본문."""
    return (
        *_top(document),
        Heading(2, ("조건",)),
        _conditions(document),
        Heading(2, ("모델카드",)),
        _model_card(document),
        Heading(2, ("요약",)),
        _numbers(document),
        Heading(2, ("유형별 기대대로 답한 비율",)),
        *_types(document),
        Heading(2, ("검색 횟수의 분포",)),
        *_search_counts(document),
        Heading(2, ("실패한 항목",)),
        *_failures(document),
        Heading(2, ("항목",)),
        _items(document),
        *_texts(document),
    )


@dataclass(frozen=True)
class Unit:
    """자리를 세는 말. 1회면 "개", 여러 회차면 "번"이고 뒤의 조사가 받침을 따른다."""

    name: str
    subject: str
    topic: str


def unit_of(rounds: int) -> Unit:
    if rounds > 1:
        return Unit("번", "번이", "번은")
    return Unit("개", "개가", "개는")


def _top(document: ReportDocument) -> Iterable[Block]:
    unit = unit_of(document.conditions.rounds)
    if document.stopped_at is not None:
        progress = document.stopped_at
        yield Paragraph(
            (
                f"{progress.total:,}{unit.name} 가운데 "
                f"{progress.finished:,}{unit.name}에서 멈췄다. "
                "비율은 모든 자리를 한 번씩 돌아야 센다.",
            )
        )
    if document.interruption is not None:
        yield Paragraph((f"중단된 까닭: {INTERRUPTIONS[document.interruption]}",))
    notices = document.notices
    if notices.settings_changed is not None:
        changed = notices.settings_changed
        yield Paragraph(
            (
                f"도는 동안 설정이 바뀌었다. {changed.total:,}{unit.name} 가운데 "
                f"{changed.changed:,}{unit.subject} 바뀐 뒤에 돌았다.",
            )
        )
    if notices.judge_changed is not None:
        changed = notices.judge_changed
        yield Paragraph(
            (
                f"판정 {changed.total:,}{unit.name} 가운데 {changed.changed:,}{unit.topic} "
                "판정 모델의 설정이 바뀐 뒤에 받았다.",
            )
        )
    if notices.unread_pieces:
        yield Paragraph(
            ("검색 결과에서 조각을 하나도 읽지 못했다. 평가 세트 설정의 칸 이름이 맞는지 본다.",)
        )
    if notices.denied_tools:
        parts: list[str | Foreign] = ["미리 승인하지 않아 거부한 도구: "]
        for index, denied in enumerate(notices.denied_tools):
            parts += [", " if index else "", Foreign(denied.tool), f" {denied.count:,}번"]
        yield Paragraph(tuple(parts))


def _conditions(document: ReportDocument) -> Table:
    found = document.conditions
    rows = [
        (label, value)
        for label, value in condition_rows(found)
        # 시작한 계정이 마지막으로 돌린 계정이면 한 번만 적는다
        if label != LAST_RUN_BY or found.last_run_by != found.started_by
    ]
    return Table(("조건", "값"), tuple(((label,), value) for label, value in rows))


def condition_rows(found: ReportConditions) -> list[tuple[str, Inline]]:
    """조건의 줄 이름과 평가 하나의 값. 평가마다 줄 수와 차례가 같다."""
    agent: Inline = (Foreign(found.agent), " ", Foreign(found.agent_version or ""))
    judge: Inline = ("없음",)
    if found.judge_model is not None:
        judge = (Foreign(found.judge_model), " (", Foreign(found.judge_model_id or ""), ")")
    approved: list[str | Foreign] = []
    for index, tool in enumerate(found.approved_tools):
        approved += [", " if index else "", Foreign(f"{tool.server}:{tool.tool}")]
    return [
        ("평가 세트", (Foreign(found.set_name), f" 판 {found.set_version}")),
        ("에이전트", agent),
        ("모델", (Foreign(found.model),)),
        ("모델의 model_id", (Foreign(found.model_id or ""),)),
        ("판정 모델", judge),
        ("반복 횟수", (f"{found.rounds}회",)),
        ("미리 승인한 도구", tuple(approved) or ("없음",)),
        ("시작한 계정", (Foreign(found.started_by),)),
        (LAST_RUN_BY, (Foreign(found.last_run_by),)),
        ("시작한 때", (time_text(found.started_at),)),
        ("끝난 때", (time_text(found.finished_at) if found.finished_at else "-",)),
        ("agent-os 판", (Foreign(found.agent_os_version or ""),)),
        ("알 수 없는 것", (found.unknowable,)),
    ]


def _model_card(document: ReportDocument) -> Table:
    card = document.model_card
    written = (("라이선스", card.license), ("양자화", card.quantization), ("GPU 등급", card.gpu))
    rows: list[tuple[Inline, Inline]] = [(("모델",), (Foreign(document.conditions.model),))]
    rows += [
        ((name,), (Foreign(value),) if value is not None else (_NONE_WRITTEN,))
        for name, value in written
    ]
    return Table(("모델카드", "값"), tuple(rows))


def _numbers(document: ReportDocument) -> Table:
    numbers = document.numbers
    unit = unit_of(document.conditions.rounds)
    rows: list[tuple[str, str, Inline]] = [*_judged(document)]
    hit = numbers.search_hit
    rows.append(
        ("검색 적중", _PENDING, ())
        if hit is None
        else (
            "검색 적중",
            ratio_text(Ratio(hit.first + hit.later, hit.denominator)),
            (f"첫 검색 {hit.first:,}, 다시 검색 {hit.later:,}",),
        )
    )
    rows.append(("출처 적중", ratio_text(numbers.source_hit), ()))
    if numbers.unlisted_source_counted:
        rows.append(("검색 결과에 없는 출처를 적은 답", ratio_text(numbers.unlisted_source), ()))
    else:
        rows.append(
            (
                "검색 결과에 없는 출처를 적은 답",
                "세지 않았다",
                ("읽는 법이 없거나 출처 줄을 모양만으로 알아볼 수 없다",),
            )
        )
    rows.append(("도구 호출 검사", ratio_text(numbers.tool_check), ()))
    rows.append(("글귀 검사", ratio_text(numbers.phrase_check), ()))
    rows.append(("실패", f"{document.failed_count:,}{unit.name}", (_failure_note(document),)))
    rows += _consistency(document)
    rows.append(
        (
            "토큰",
            f"{numbers.input_tokens + numbers.output_tokens:,}",
            (
                f"입력 {numbers.input_tokens:,}, 출력 {numbers.output_tokens:,}. "
                f"도구 호출 {numbers.tool_call_count:,}번, "
                f"모델 호출 {numbers.model_call_count:,}번. 판정 모델이 쓴 토큰은 따로다(입력 "
                f"{numbers.judge_input_tokens:,}, 출력 {numbers.judge_output_tokens:,}).",
            ),
        )
    )
    rows.append(
        (
            "걸린 시간",
            duration_text(numbers.duration_ms),
            ("실행과 판정에 든 시간의 합. 모델 서버와 도구 서버에 붙는 시간이 들어 있다",),
        )
    )
    return Table(
        ("숫자", "값", "설명"),
        tuple(((name,), (value,), note) for name, value, note in rows),
    )


def _judged(document: ReportDocument) -> Iterable[tuple[str, str, Inline]]:
    """정답률과 그 옆의 줄. 정답률 옆에는 판정한 모델과 판정의 수를 늘 적는다."""
    numbers = document.numbers
    verdicts = numbers.verdicts
    if verdicts is None:
        yield "정답률", "없음", ("판정 기준이 붙은 항목이 없다",)
        return
    note = accuracy_note(
        verdicts, document.conditions.judge_model, unit_of(document.conditions.rounds)
    )
    yield "정답률", ratio_text(numbers.accuracy), note
    if numbers.human_agreement is not None:
        yield (
            "모델과 사람의 판정이 같음",
            ratio_text(numbers.human_agreement),
            ("사람이 골라 본 답만 센 값이라, 판정 모델이 맞는 비율로 읽지 않는다",),
        )
    yield "근거 없는 문장이 섞인 답", ratio_text(numbers.ungrounded), ()


def accuracy_note(verdicts: VerdictCounts, judge_model: str | None, unit: Unit) -> Inline:
    """정답률 옆에 늘 적는 것. 판정한 모델과 판정의 수다."""
    judged = verdicts.judged_by_model + verdicts.judged_by_human
    unjudged = verdicts.criterion_slots - judged
    reasons = [
        f"답 없음 {verdicts.no_answer:,}{unit.name}",
        f"판정하지 못함 {verdicts.not_judged:,}{unit.name}",
    ]
    # 아직 돌지 않았거나 판정을 받기 전인 자리
    waiting = unjudged - verdicts.no_answer - verdicts.not_judged
    if waiting:
        reasons.append(f"아직 판정을 받지 않음 {waiting:,}{unit.name}")
    tail = (
        f"의 판정이다. 판정 기준이 붙은 것 {verdicts.criterion_slots:,}{unit.name} 가운데 "
        f"모델이 판정 {verdicts.judged_by_model:,}{unit.name}, "
        f"사람이 본 것 {verdicts.judged_by_human:,}{unit.name}, "
        f"판정 없음 {unjudged:,}{unit.name}({', '.join(reasons)})."
    )
    if verdicts.tool_failure_judged:
        tail += (
            f" 이 가운데 {verdicts.tool_failure_judged:,}{unit.topic} "
            "검색 도구가 실패한 채로 낸 답이다."
        )
    return ("판정 모델 ", Foreign(judge_model or ""), tail)


def _failure_note(document: ReportDocument) -> str:
    numbers = document.numbers
    unit = unit_of(document.conditions.rounds)
    notes: list[str] = []
    if numbers.rerun_count:
        # 도구 실패만 다시 돌린 평가에는 처음에 답 없이 끝난 자리가 없다
        failed = (
            f"처음에 {numbers.first_failed_count:,}{unit.subject} 실패해"
            if numbers.first_failed_count
            else "처음에 실패한 것은 없고"
        )
        notes.append(f"{failed} {numbers.rerun_count:,}번 다시 돌렸다.")
    if numbers.tool_failures:
        phrased = any(
            one.phrase_check is not None for item in document.items for one in item.rounds
        )
        excluded = "적중과 글귀 검사" if phrased else "적중"
        notes.append(
            f"검색 도구가 실패한 실행 {numbers.tool_failures:,}번은 {excluded}에서 빼고 센다."
        )
    return " ".join(notes)


def _consistency(document: ReportDocument) -> Iterable[tuple[str, str, Inline]]:
    if document.conditions.rounds == 1:
        yield "한결같음", "없음", ("1회만 돌려 재지 않았다",)
        return
    found = document.numbers.consistency
    if found is None:
        yield "한결같음", _PENDING, ()
        return
    note: Inline = ("모든 회차의 결과가 같은 항목. 판정은 모델의 것만 본다",)
    yield "한결같음: 검색 적중", ratio_text(found.search_hit), note
    yield "한결같음: 출처 적중", ratio_text(found.source_hit), ()
    yield "한결같음: 도구 호출 검사", ratio_text(found.tool_check), ()
    yield "한결같음: 글귀 검사", ratio_text(found.phrase_check), ()
    yield "한결같음: 판정", ratio_text(found.verdict), ()


def _types(document: ReportDocument) -> Iterable[Block]:
    types = document.numbers.types
    if types is None:
        yield Paragraph((_PENDING,))
        return
    yield Paragraph(("판정은 빼고, 코드가 하는 검사에 모두 맞은 것을 센다.",))
    yield Table(
        ("유형", "기대대로 답한 비율"),
        tuple(
            (
                type_inline(one.type),
                (ratio_text(Ratio(one.numerator, one.denominator)),),
            )
            for one in types
        ),
    )


def _search_counts(document: ReportDocument) -> Iterable[Block]:
    counts = document.numbers.search_counts
    if counts is None:
        yield Paragraph((_PENDING,))
    elif not counts:
        yield Paragraph(("검색 횟수를 센 실행이 없다",))
    else:
        yield Table(
            ("검색 횟수", "실행 수"),
            tuple(((_searches(one),), (f"{one.runs:,}",)) for one in counts),
        )


def _failures(document: ReportDocument) -> Iterable[Block]:
    if not document.failures:
        yield Paragraph(("실패한 항목이 없다",))
        return
    headers = ("항목 번호", "유형", "회차", "원인")
    yield Table(
        headers,
        tuple(
            (
                (Foreign(one.item_id),),
                type_inline(one.type),
                (f"{one.round}",),
                (_cause(one.cause),),
            )
            for one in document.failures
        ),
    )


def _items(document: ReportDocument) -> Table:
    rows: list[tuple[Inline, ...]] = []
    for item in document.items:
        for one in item.rounds:
            judge: Inline = ("-",)
            if one.verdict is not None:
                judge = (Foreign(one.verdict.name),)
            rows.append(
                (
                    (Foreign(item.item_id),),
                    type_inline(item.type),
                    (f"{one.round}",),
                    (_result(one),),
                    (_verdict(item, one),),
                    judge,
                )
            )
    return Table(("항목 번호", "유형", "회차", "결과", "판정", "판정한 쪽"), tuple(rows))


def _texts(document: ReportDocument) -> Iterable[Block]:
    if not document.texts_included:
        return
    yield Heading(2, ("항목별 글",))
    for item in document.items:
        texts = item.texts
        if texts is None:
            continue
        yield Heading(3, ("항목 ", Foreign(item.item_id)))
        yield from item_texts(texts, item.rounds, level=4)


def item_texts(
    texts: ReportItemTexts, rounds: Sequence[ReportRound], *, level: int
) -> Iterable[Block]:
    """항목 하나의 글. 여러 회차면 회차의 제목을 `level` 깊이로 단다."""
    yield Paragraph(("질문: ", Foreign(texts.request)))
    if texts.criterion is not None:
        yield Paragraph(("기대하는 답의 요지: ", Foreign(texts.criterion)))
    if texts.expected_documents:
        names: list[str | Foreign] = ["기대한 문서: "]
        for index, name in enumerate(texts.expected_documents):
            names += [", " if index else "", Foreign(name)]
        yield Paragraph(tuple(names))
    for one in rounds:
        if len(rounds) > 1:
            yield Heading(level, (f"{one.round}회차",))
        if one.texts is None:
            yield Paragraph(("아직 돌지 않았다",))
        else:
            yield from _round_texts(one.texts)


def _round_texts(texts: ReportRoundTexts) -> Iterable[Block]:
    if texts.record_note is not None:
        yield Paragraph((texts.record_note,))
    if texts.answer is not None:
        yield Paragraph(("답:",))
        yield AnswerText(texts.answer)
    written = (
        ("판정의 까닭", texts.model_reason),
        ("판정하지 못한 까닭", texts.unjudged_reason),
        ("사람의 판정의 까닭", texts.human_reason),
        ("실패의 글", texts.failure_text),
    )
    for label, value in written:
        if value:
            yield Paragraph((f"{label}: ", Foreign(value)))


def _result(one: ReportRound) -> str:
    if one.status == "not_run":
        return "아직 돌지 않음"
    if one.status == "failed":
        return f"실패: {_cause(one.failure_cause)}"
    found = ["답 있음"]
    if one.tool_failure:
        # 검색이 실패한 것을 못 찾은 것이나 글귀가 틀린 것으로 읽지 않게, 셈에서 뺀 값은 적지 않는다
        found += ["도구 실패", "적중과 글귀 검사는 세지 않음"]
    else:
        found += _hits(one)
    if one.unlisted_source:
        found.append("검색 결과에 없는 출처")
    if one.tool_check is not None:
        found.append(f"도구 호출 검사 {_passed(passed=one.tool_check)}")
    if one.phrase_check is not None and not one.tool_failure:
        found.append(f"글귀 검사 {_passed(passed=one.phrase_check)}")
    return ", ".join(found)


def _hits(one: ReportRound) -> list[str]:
    """검색 적중과 출처 적중. 재지 않은 것은 적지 않는다."""
    found: list[str] = []
    if one.evidence is not None:
        if one.evidence.search is None:
            found.append("검색하지 않음" if one.search_count == 0 else "근거를 찾지 못함")
        elif one.evidence.search == 1:
            found.append("첫 검색 적중")
        else:
            found.append(f"{one.evidence.search}회째 적중")
    if one.source is not None:
        found.append(_SOURCES[one.source])
    return found


def _verdict(item: ReportItem, one: ReportRound) -> str:
    if one.verdict is None:
        return "판정 없음" if item.judged and one.status == "answered" else "-"
    text = "맞음" if one.verdict.correct else "틀림"
    return f"{text}, 근거 없는 문장 섞임" if one.verdict.ungrounded else text


def _passed(*, passed: bool) -> str:
    return "맞음" if passed else "틀림"


def _cause(cause: AttemptFailureCause | None) -> str:
    return "원인 기록 없음" if cause is None else _CAUSES[cause]


def type_inline(name: str | None) -> Inline:
    return ("유형 없음",) if name is None else (Foreign(name),)


def _searches(row: SearchCountRow) -> str:
    return f"{row.searches}회 이상" if row.or_more else f"{row.searches}회"


def ratio_text(ratio: Ratio | None) -> str:
    """`None`은 돌지 않은 자리가 있어 세지 않은 것이다. 백분율은 반올림한다."""
    if ratio is None:
        return _PENDING
    counted = f"{ratio.numerator:,} / {ratio.denominator:,}"
    if not ratio.denominator:
        return counted
    percent = (200 * ratio.numerator + ratio.denominator) // (2 * ratio.denominator)
    return f"{counted} ({percent}%)"


def duration_text(milliseconds: int) -> str:
    minutes, seconds = divmod(round(milliseconds / 1000), 60)
    hours, minutes = divmod(minutes, 60)
    parts: Sequence[tuple[int, str]] = ((hours, "시간"), (minutes, "분"))
    return " ".join([*(f"{value}{name}" for value, name in parts if value), f"{seconds}초"])


def time_text(value: datetime) -> str:
    return value.astimezone(UTC).strftime("%Y-%m-%d %H:%M UTC")
