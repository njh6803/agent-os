"""답 하나의 판정을 받는다(명세 answer-eval "판정 모델을 부르는 법").

판정 모델을 만들지 못했거나 실행 기록을 읽지 못했으면 부르지 않고 판정하지 못한 까닭을 준다.
부른 것이 시간을 넘기거나, 실패하거나, 거절되거나, 읽히지 않으면 한 번 더 부른다. 도구를 주지
않는다.
"""

from __future__ import annotations

from dataclasses import dataclass, replace

import anyio
from langchain_core.messages import AIMessage, HumanMessage, SystemMessage

from agent_os.core.model import ModelReply, reply_from
from agent_os.core.ports import (
    ChatModel,
    Clock,
    ModelSource,
    PluginKey,
    PluginSource,
    TraceStore,
    UnknownEvent,
)
from agent_os.evaluation.content import EvaluationItem, ReadingRule
from agent_os.evaluation.judging import Verdict, material, read_verdict
from agent_os.evaluation.measures import answer_of
from agent_os.evaluation.store import StoredAttempt, StoredEvaluation
from agent_os.sdk import Event, PluginKind, PluginManifest, PluginName, RunId
from agent_os.worker.failure import failure_line

# 판정 호출 하나를 끊는 시간
JUDGE_TIMEOUT_SECONDS = 120.0
_CALLS = 2


class _Unjudged(Exception):
    """판정 모델을 부르기 전에 막힌 까닭."""


@dataclass(frozen=True)
class Judgment:
    """판정 하나를 받은 결과. `verdict`가 없으면 `reason`이 까닭이다. 토큰과 시간은 부른 만큼이고,
    한 번도 부르지 않았으면 없다."""

    verdict: Verdict | None
    reason: str | None = None
    input_tokens: int | None = None
    output_tokens: int | None = None
    duration_ms: int | None = None


@dataclass(frozen=True)
class Judge:
    """worker가 판정을 받는 데 쓰는 것."""

    plugins: PluginSource
    models: ModelSource
    clock: Clock
    timeout_seconds: float

    async def judge(
        self,
        evaluation: StoredEvaluation,
        item: EvaluationItem,
        reading: ReadingRule,
        attempt: StoredAttempt,
        traces: TraceStore,
    ) -> Judgment:
        try:
            events, answer = _recorded_answer(traces, attempt.run_id)
            model = self._build(evaluation.judge_model)
        except _Unjudged as blocked:
            return Judgment(None, str(blocked))
        criterion = item.criterion or ""
        messages = [
            SystemMessage(evaluation.judge_instructions or ""),
            HumanMessage(
                material(
                    question=item.request,
                    criterion=criterion,
                    answer=answer,
                    events=events,
                    reading=reading,
                )
            ),
        ]
        return await self._ask(model, messages, reading)

    def _build(self, name: str | None) -> ChatModel:
        if name is None:
            raise _Unjudged("판정 모델이 정해지지 않았다")
        try:
            return self.models.build(self._enabled_manifest(PluginName(name)))
        except _Unjudged:
            raise
        except Exception as error:
            raise _Unjudged(f"판정 모델을 만들지 못했다: {failure_line(error)}") from None

    def _enabled_manifest(self, name: PluginName) -> PluginManifest:
        manifest = self.plugins.read_manifest(PluginKind.MODEL, name)
        if manifest is None:
            raise _Unjudged("판정 모델 플러그인이 없다")
        if PluginKey(kind=PluginKind.MODEL, name=name) in self.plugins.read_disabled():
            raise _Unjudged("판정 모델이 꺼져 있다")
        return manifest

    async def _ask(
        self, model: ChatModel, messages: list[SystemMessage | HumanMessage], reading: ReadingRule
    ) -> Judgment:
        """판정이 나올 때까지 부른다. 토큰과 시간은 부른 것을 모두 더한다."""
        started = self.clock.now()
        calls = [await self._call(model, messages, reading)]
        while calls[-1].verdict is None and len(calls) < _CALLS:
            calls.append(await self._call(model, messages, reading))
        took = self.clock.now() - started
        return replace(
            calls[-1],
            input_tokens=sum(each.input_tokens or 0 for each in calls),
            output_tokens=sum(each.output_tokens or 0 for each in calls),
            duration_ms=int(took.total_seconds() * 1000),
        )

    async def _call(
        self, model: ChatModel, messages: list[SystemMessage | HumanMessage], reading: ReadingRule
    ) -> Judgment:
        """한 번 부른 결과. 토큰은 응답을 받았을 때만 있다."""
        try:
            message = await self._invoke(model, messages)
            reply = None if message is None else reply_from(message)
        except Exception as error:
            return Judgment(None, f"판정 모델을 부르다 실패했다: {failure_line(error)}")
        if message is None or reply is None:
            return Judgment(None, f"판정 모델이 {self.timeout_seconds:g}초 안에 답하지 않았다")
        return _read(message, reply, reading)

    async def _invoke(
        self, model: ChatModel, messages: list[SystemMessage | HumanMessage]
    ) -> AIMessage | None:
        """시간 안에 답하지 않으면 없다. 모델이 스스로 낸 `TimeoutError`는 그대로 올라간다."""
        with anyio.move_on_after(self.timeout_seconds):
            return await model.ainvoke(messages)
        return None


def _read(message: AIMessage, reply: ModelReply, reading: ReadingRule) -> Judgment:
    spent = Judgment(None, input_tokens=reply.input_tokens, output_tokens=reply.output_tokens)
    if _refused(message):
        return replace(spent, reason="판정 모델이 판정을 거절했다")
    verdict = read_verdict(reply.text, reading)
    if verdict is None:
        return replace(spent, reason="판정 모델의 응답을 읽지 못했다")
    return replace(spent, verdict=verdict)


def _refused(message: AIMessage) -> bool:
    """모델이 답을 거절했다고 알린 응답인가. 제공사마다 알리는 자리가 다르다."""
    stop = message.response_metadata.get("stop_reason")
    return stop == "refusal" or bool(message.additional_kwargs.get("refusal"))


def _recorded_answer(traces: TraceStore, run_id: str | None) -> tuple[list[Event], str]:
    """실행 기록의 이벤트와 답."""
    if run_id is None:
        raise _Unjudged("실행 기록이 없다")
    try:
        trace = traces.read(RunId(run_id))
    except Exception:
        raise _Unjudged("실행 기록을 읽지 못했다") from None
    if trace is None:
        raise _Unjudged("실행 기록이 없다")
    events = [event for event in trace.events if not isinstance(event, UnknownEvent)]
    answer = answer_of(events)
    if answer is None:
        raise _Unjudged("실행 기록에 답이 없다")
    return events, answer
