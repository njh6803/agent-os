"""평가가 도는 동안 설정이 바뀐 것을 알아보는 지문(answer-eval 명세 "도는 동안 바뀐 설정").

지문은 읽은 설정을 이은 글의 해시다. 평가를 시작할 때와 시도마다, 판정 모델의 것은 판정을 부를
때마다 뜨고 시작할 때의 것과 다르면 알린다. 뜨는 일은 예외를 내지 않는다. worker가 시도의 줄을 적기
앞에 뜨므로, 예외가 나면 같은 자리에서 되풀이해 죽는다. 읽지 못한 파일(없거나 깨졌다)은 그 자리에
`UNREADABLE`을 넣어 세므로 깨진 것도 바뀐 것으로 드러난다. 에이전트의 코드와 도구 서버의 문서가
바뀐 것은 이 지문이 보지 않는다. 규칙 파일은 없으면 빈 규칙이라 `UNREADABLE`이 아니다.
"""

from __future__ import annotations

import hashlib
import json
from collections.abc import Collection, Iterable
from dataclasses import dataclass

from pydantic import JsonValue

from agent_os.core.ports import PluginSource, RuleSet
from agent_os.sdk import PluginKind, PluginManifest, PluginName

UNREADABLE = "읽지 못함"


@dataclass(frozen=True)
class ChangedCount:
    """지문이 시작할 때와 다른 것의 수와 지문이 있는 것의 수."""

    changed: int
    total: int


def settings_fingerprint(plugins: PluginSource, agent: PluginName, model: PluginName) -> str:
    """에이전트와 그 스킬과 연결과 모델의 매니페스트, 스킬의 글, 그 에이전트에 걸리는 규칙.

    `model`은 평가가 적어 둔 모델이다. 매니페스트가 모델을 정한 에이전트는 core와 같이 그 모델을
    본다.
    """
    manifest = _manifest(plugins, PluginKind.AGENT, agent)
    used = model if manifest is None or manifest.model is None else manifest.model
    parts: list[JsonValue] = [
        ["agent", agent, _dumped(manifest)],
        ["model", used, _dumped(_manifest(plugins, PluginKind.MODEL, used))],
        ["rules", _rules(plugins, agent, None if manifest is None else manifest.mcp)],
    ]
    if manifest is not None:
        for server in manifest.mcp:
            name = PluginName(server)
            parts.append(["mcp", name, _dumped(_manifest(plugins, PluginKind.MCP, name))])
        for skill in manifest.skills:
            parts.append(["skill", skill, _dumped(_manifest(plugins, PluginKind.SKILL, skill))])
            parts.append(["skill-document", skill, _skill_document(plugins, skill)])
    return _digest(parts)


def judge_fingerprint(plugins: PluginSource, judge: PluginName) -> str:
    """판정 모델의 매니페스트."""
    return _digest([["judge", judge, _dumped(_manifest(plugins, PluginKind.MODEL, judge))]])


def changed_since(start: str | None, taken: Iterable[str | None]) -> ChangedCount | None:
    """`start`와 다른 지문의 수. 다른 것이 없거나 시작할 때의 지문이 없는 옛 평가면 `None`이다.
    지문이 없는 것은 세지 않는다."""
    if start is None:
        return None
    marks = [mark for mark in taken if mark is not None]
    changed = sum(mark != start for mark in marks)
    return ChangedCount(changed=changed, total=len(marks)) if changed else None


def _manifest(plugins: PluginSource, kind: PluginKind, name: PluginName) -> PluginManifest | None:
    try:
        return plugins.read_manifest(kind, name)
    except Exception:  # 지문은 예외를 내지 않는다. 왜 못 읽었는지는 실행이 말한다
        return None


def _dumped(manifest: PluginManifest | None) -> JsonValue:
    # 기본값인 칸은 빼, 제품이 매니페스트에 칸을 더해도 옛 지문이 그대로다
    if manifest is None:
        return UNREADABLE
    return manifest.model_dump(mode="json", exclude_defaults=True)


def _skill_document(plugins: PluginSource, name: PluginName) -> JsonValue:
    try:
        skill = plugins.read_skill(name)
    except Exception:  # 지문은 예외를 내지 않는다
        return UNREADABLE
    return UNREADABLE if skill is None else [skill.name, skill.description, skill.body]


def _rules(plugins: PluginSource, agent: PluginName, servers: Collection[str] | None) -> JsonValue:
    """공통 표에서 그 에이전트에 걸리는 줄과 그 에이전트의 표.

    공통 표의 `서버:` 줄은 서버가 매니페스트의 `mcp`(`servers`)에 있어야 걸린다. 맨 도구 이름 줄은
    연결 전에는 그 도구가 있는지 몰라 모두 넣고, 매니페스트를 읽지 못하면 공통 줄을 모두 넣는다.
    에이전트 표는 연결에 없는 것을 적은 줄이 실행을 실패시키므로 모두 넣고, 그래서 두 표를 가른다.
    적은 차례와 같은 줄의 반복은 적용에 들지 않아 지문에도 들지 않는다."""
    try:
        rules = plugins.read_rules()
    except Exception:  # 지문은 예외를 내지 않는다
        return UNREADABLE
    return [_table(rules.common, servers), _table(rules.agents.get(agent, RuleSet()))]


def _table(table: RuleSet, servers: Collection[str] | None = None) -> JsonValue:
    """표의 줄을 목록마다 정렬해 늘어놓는다. `servers`를 주면 그 밖의 서버를 적은 줄은 뺀다."""
    columns = (("deny", table.deny), ("ask", table.ask), ("allow", table.allow))
    lines: list[JsonValue] = []
    for kind, column in columns:
        rows = sorted(
            f"{rule.server or ''}:{rule.tool or '*'}"
            for rule in column
            if servers is None or rule.server is None or rule.server in servers
        )
        lines.append([kind, *rows])
    return lines


def _digest(parts: list[JsonValue]) -> str:
    # ensure_ascii 기본값이라 짝 없는 서로게이트가 든 글도 바이트가 된다
    return hashlib.sha256(json.dumps(parts, sort_keys=True).encode("ascii")).hexdigest()
