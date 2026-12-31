"""`ComparisonDocument`를 사람이 읽는 문서의 차례로 늘어놓는다. HTML과 마크다운이 이 하나를 그려
두 형식의 내용과 숫자가 같다. 바깥에서 온 글을 `Foreign`으로 드는 규칙은 `report_layout.py`와 같다.

숫자 표와 항목 표의 열 차례는 견주기 화면의 그림을 따른다. 숫자는 견줄 평가, 기준의 차례이고 항목은
기준, 견줄 평가의 차례다. 조건과 모델카드 표는 그림에 없고 숫자 표의 차례를 쓴다. 차이는 견줄
평가에서 기준을 뺀 값이다.
"""

from __future__ import annotations

from collections.abc import Iterable
from fractions import Fraction

from agent_os.evaluation.comparison import (
    AccuracySide,
    ComparedCount,
    EvaluationChange,
    RoundsOutcome,
    ratio_difference,
)
from agent_os.evaluation.comparison_report import (
    ComparisonDocument,
    ComparisonItemSide,
    ComparisonSide,
)
from agent_os.evaluation.report_layout import (
    INTERRUPTIONS,
    Block,
    Foreign,
    Heading,
    Inline,
    Paragraph,
    Table,
    accuracy_note,
    condition_rows,
    duration_text,
    item_texts,
    ratio_text,
    type_inline,
    unit_of,
)
from agent_os.evaluation.summary import Ratio, VerdictCounts

TITLE = "평가 둘 견주기"
_ABSENT = "없음"
_NONE_WRITTEN = "적지 않음"
_SAME = "같다"
_UNMEASURED = "잴 수 없음"
_CHANGES: dict[EvaluationChange, str] = {
    "worse": "나빠짐",
    "better": "나아짐",
    "same": "같음",
    "incomparable": "견줄 수 없음",
}
# 앞의 것이 견줄 평가다
_SIDES = ("견줄 평가", "기준")


def comparison_title(document: ComparisonDocument) -> Inline:
    return (f"{TITLE}: ", Foreign(document.base.conditions.set_name))


def comparison_layout(document: ComparisonDocument) -> tuple[Block, ...]:
    """제목을 뺀 본문."""
    return (
        Paragraph(("차이는 견줄 평가의 값에서 기준의 값을 뺀 것이다.",)),
        *_notices(document),
        Heading(2, ("조건",)),
        _conditions(document),
        Heading(2, ("모델카드",)),
        _model_cards(document),
        Heading(2, ("숫자",)),
        _numbers(document),
        Paragraph(
            (
                "걸린 시간은 실행과 판정에 든 시간의 합이다. "
                "모델 서버와 도구 서버에 붙는 시간이 들어 있다.",
            )
        ),
        Heading(2, ("유형별 기대대로 답한 비율",)),
        _types(document),
        Heading(2, ("항목",)),
        _counted(document),
        _items(document),
        *_texts(document),
    )


def _notices(document: ComparisonDocument) -> Iterable[Block]:
    notices = document.notices
    if notices.version_differs:
        yield Paragraph(
            (
                f"평가 세트의 판이 다르다(견줄 평가는 판 {document.other.conditions.set_version}, "
                f"기준은 판 {document.base.conditions.set_version}). 질문이 달라 숫자의 차이가 "
                "모델 때문이 아닐 수 있다.",
            )
        )
    if notices.judge_differs:
        yield Paragraph(
            ("판정 모델이나 판정 지시문이 다르다. 정답률의 차이가 판정한 쪽에서 왔을 수 있다.",)
        )
    if notices.human_verdicts_differ:
        yield Paragraph(("사람이 본 답의 수가 다르다.",))
    if notices.tool_failures:
        yield Paragraph(("도구 실패가 있는 평가가 있다. 검색 서버가 멈췄던 평가일 수 있다.",))
    if notices.settings_changed:
        yield Paragraph(("도는 동안 설정이 바뀐 평가가 있다.",))
    for name, side in zip(_SIDES, (document.other, document.base), strict=True):
        if side.interruption is not None:
            yield Paragraph((f"{name}의 중단된 까닭: {INTERRUPTIONS[side.interruption]}",))


def _conditions(document: ComparisonDocument) -> Table:
    other, base = (condition_rows(side.conditions) for side in (document.other, document.base))
    rows = tuple(
        ((label,), value, base_value)
        for (label, value), (_, base_value) in zip(other, base, strict=True)
    )
    return Table(("조건", *_SIDES), rows)


def _model_cards(document: ComparisonDocument) -> Table:
    cards = (document.other.model_card, document.base.model_card)
    written = (
        ("라이선스", [card.license for card in cards]),
        ("양자화", [card.quantization for card in cards]),
        ("GPU 등급", [card.gpu for card in cards]),
    )
    rows = tuple(
        (
            (label,),
            *((Foreign(value),) if value is not None else (_NONE_WRITTEN,) for value in values),
        )
        for label, values in written
    )
    return Table(("모델카드", *_SIDES), rows)


def _numbers(document: ComparisonDocument) -> Table:
    numbers = document.numbers
    sides = (document.other, document.base)
    units = [unit_of(side.conditions.rounds).name for side in sides]
    accuracy = numbers.accuracy
    rows: list[tuple[str, Inline, Inline, str]] = [
        (
            "정답률",
            _accuracy_cell(accuracy.other, sides[0]),
            _accuracy_cell(accuracy.base, sides[1]),
            _ratio_difference(
                None if accuracy.base is None else _of(accuracy.base),
                None if accuracy.other is None else _of(accuracy.other),
            ),
        )
    ]
    for label, one in (
        ("검색 적중", numbers.search_hit),
        ("출처 적중", numbers.source_hit),
        ("근거 없는 문장이 섞인 답", numbers.ungrounded),
    ):
        rows.append(
            (
                label,
                (_ratio_or_absent(one.other),),
                (_ratio_or_absent(one.base),),
                _ratio_difference(one.base, one.other),
            )
        )
    failed = numbers.failed
    unit = "번" if "번" in units else "개"
    rows += [
        (
            "실패",
            (f"{failed.other:,}{units[0]}",),
            (f"{failed.base:,}{units[1]}",),
            _count_difference(failed, unit=unit, more="많다", less="적다"),
        ),
        (
            "걸린 시간",
            (duration_text(numbers.duration_ms.other),),
            (duration_text(numbers.duration_ms.base),),
            _duration_difference(numbers.duration_ms),
        ),
        (
            "토큰",
            (f"{numbers.tokens.other:,}",),
            (f"{numbers.tokens.base:,}",),
            _count_difference(numbers.tokens, unit="", more="많다", less="적다"),
        ),
    ]
    return Table(
        ("숫자", *_SIDES, "차이"),
        tuple(((label,), mine, theirs, (change,)) for label, mine, theirs, change in rows),
    )


def _of(side: AccuracySide) -> Ratio:
    return Ratio(side.numerator, side.denominator)


def _accuracy_cell(accuracy: AccuracySide | None, side: ComparisonSide) -> Inline:
    """정답률 옆에는 판정한 모델과 판정의 수를 늘 적는다."""
    if accuracy is None:
        return ("없음(판정 기준이 붙은 항목이 없다)",)
    judged = accuracy.judged_by_model + accuracy.judged_by_human
    counts = VerdictCounts(
        criterion_slots=judged + accuracy.unjudged,
        judged_by_model=accuracy.judged_by_model,
        judged_by_human=accuracy.judged_by_human,
        no_answer=accuracy.no_answer,
        not_judged=accuracy.not_judged,
        tool_failure_judged=accuracy.tool_failure_judged,
    )
    note = accuracy_note(counts, side.conditions.judge_model, unit_of(side.conditions.rounds))
    return (f"{ratio_text(_of(accuracy))}. ", *note)


def _ratio_or_absent(ratio: Ratio | None) -> str:
    return _ABSENT if ratio is None else ratio_text(ratio)


def _ratio_difference(base: Ratio | None, other: Ratio | None) -> str:
    """백분율 점으로 적는다. 반올림해 0이 되는 차이는 같다고 적지 않는다."""
    difference = ratio_difference(base, other)
    if difference is None:
        return "-"
    if not difference:
        return _SAME
    points = int(abs(difference) * 100 + Fraction(1, 2))
    word = "높다" if difference > 0 else "낮다"
    return f"{points}%p {word}" if points else f"1%p 미만 {word}"


def _count_difference(count: ComparedCount, *, unit: str, more: str, less: str) -> str:
    if not count.difference:
        return _SAME
    word = more if count.difference > 0 else less
    return f"{abs(count.difference):,}{unit} {word}"


def _duration_difference(duration: ComparedCount) -> str:
    if not duration.difference:
        return _SAME
    word = "길다" if duration.difference > 0 else "짧다"
    if round(abs(duration.difference) / 1000) == 0:
        return f"1초 미만 {word}"
    return f"{duration_text(abs(duration.difference))} {word}"


def _types(document: ComparisonDocument) -> Table:
    return Table(
        ("유형", *_SIDES),
        tuple(
            (
                type_inline(one.type),
                (_ratio_or_absent(one.other),),
                (_ratio_or_absent(one.base),),
            )
            for one in document.types
        ),
    )


def _counted(document: ComparisonDocument) -> Paragraph:
    counts = document.counts
    return Paragraph(
        (
            f"항목 {counts.all:,}개: 나빠짐 {counts.worse:,}개, 나아짐 {counts.better:,}개, "
            f"같음 {counts.same:,}개, 견줄 수 없음 {counts.incomparable:,}개",
        )
    )


def _items(document: ComparisonDocument) -> Table:
    return Table(
        ("항목 번호", "유형", "기준", "견줄 평가", "바뀜"),
        tuple(
            (
                (Foreign(item.item_id),),
                type_inline(item.type),
                (_result(item.base, document.base),),
                (_result(item.other, document.other),),
                (_CHANGES[item.change],),
            )
            for item in document.items
        ),
    )


def _result(found: ComparisonItemSide | None, side: ComparisonSide) -> str:
    if found is None:
        return "이 판에 없음"
    outcome = found.outcome
    if not outcome.measured:
        return _UNMEASURED
    if side.conditions.rounds == 1:
        return _single(outcome)
    text = f"{outcome.measured}번 가운데 {outcome.good}번 맞음"
    return f"{text}, 실패 {outcome.failed}번" if outcome.failed else text


def _single(outcome: RoundsOutcome) -> str:
    if outcome.failed:
        return "실패"
    return "맞음" if outcome.good else "틀림"


def _texts(document: ComparisonDocument) -> Iterable[Block]:
    if not document.texts_included:
        return
    yield Heading(2, ("항목별 글",))
    for item in document.items:
        yield Heading(3, ("항목 ", Foreign(item.item_id)))
        for name, found in (("기준", item.base), ("견줄 평가", item.other)):
            yield Heading(4, (name,))
            if found is None or found.texts is None:
                yield Paragraph(("이 판에 없는 항목이다",))
                continue
            yield from item_texts(found.texts, found.rounds, level=5)
