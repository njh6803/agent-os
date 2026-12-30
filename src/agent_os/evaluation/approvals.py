"""평가를 시작하며 미리 승인하는 도구(명세 answer-eval "미리 승인").

도는 동안 실행이 고른 도구에서 멈추면 worker가 허가하고 나머지는 거부한다. 고르는 열쇠는 `서버
이름:도구 이름`이라 이름이 같은 도구가 다른 서버에 있어도 고른 것만 허가한다. 이 모듈은 평가의 줄에
적힌 목록을 읽고, 시작 창이 보일 도구를 도구 서버에 붙지 않고 이름이 적힌 곳(운영자 규칙 파일,
에이전트의 매니페스트)에서 모은다.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal

from pydantic import JsonValue, TypeAdapter

from agent_os.core.ports import Rules
from agent_os.core.rules import applied_rule
from agent_os.sdk import AppliedRule, PluginManifest, PluginName

# 도구 이름이 적힌 곳. 규칙 파일의 ask나 deny 줄이거나, 에이전트 매니페스트의
# `requires_approval`이다
type WrittenIn = Literal["manifest", "rules"]


@dataclass(frozen=True)
class ApprovedTool:
    server: str
    tool: str


@dataclass(frozen=True)
class ApprovableTool:
    """시작 창이 보일 도구 하나. `blocked`면 운영자 규칙이 막아 승인해도 부르지 않는다."""

    server: str
    tool: str
    blocked: bool
    written_in: tuple[WrittenIn, ...]


_APPROVED: TypeAdapter[tuple[ApprovedTool, ...]] = TypeAdapter(tuple[ApprovedTool, ...])


def approved_tools_of(stored: JsonValue) -> tuple[ApprovedTool, ...]:
    """평가의 줄에 적힌 `approved_tools`. 빈 값은 고른 것이 없다."""
    return () if stored is None else _APPROVED.validate_python(stored)


def stored_tools(chosen: tuple[ApprovedTool, ...]) -> JsonValue:
    """평가의 줄에 적을 모양. 같은 것을 두 번 고르면 하나로 적는다."""
    return [{"server": one.server, "tool": one.tool} for one in dict.fromkeys(chosen)]


def approvable_tools(rules: Rules, agent: PluginManifest) -> tuple[ApprovableTool, ...]:
    """그 에이전트의 실행이 멈추거나 막히게 하는 도구 가운데 이름이 적힌 것. 연결의 차례, 도구
    이름의 차례다. 이름에 `*`가 든 규칙은 멈춘 실행에 남는 진짜 이름과 같아지지 않아 넣지 않고, 서버
    이름이 없는 줄은 연결마다 한 줄씩이다. 평가의 실행은 로그인 요구를 따지지 않아, `require_login`
    줄의 도구는 `allow`가 풀지 않으면 묻는 도구라 함께 든다."""
    found: dict[tuple[PluginName, str], set[WrittenIn]] = {}
    own = rules.agents.get(agent.name)
    for table in (rules.common,) if own is None else (rules.common, own):
        for rule in table.ask | table.deny | table.require_login:
            if rule.tool is None or "*" in rule.tool:
                continue
            for server in agent.mcp:
                if rule.server is not None and rule.server != server:
                    continue
                if _applied(rules, agent, server, rule.tool) != "allow":
                    found.setdefault((server, rule.tool), set()).add("rules")
    for tool in agent.requires_approval:
        if "*" in tool:
            continue
        for server in agent.mcp:
            found.setdefault((server, tool), set()).add("manifest")
    order = {server: index for index, server in enumerate(agent.mcp)}
    return tuple(
        ApprovableTool(
            server=server,
            tool=tool,
            blocked=_applied(rules, agent, server, tool) == "deny",
            written_in=tuple(sorted(found[(server, tool)])),
        )
        for server, tool in sorted(found, key=lambda pair: (order[pair[0]], pair[1]))
    )


def _applied(rules: Rules, agent: PluginManifest, server: PluginName, tool: str) -> AppliedRule:
    """평가의 실행에서 그 도구에 적용되는 규칙."""
    return applied_rule(
        rules,
        agent=agent.name,
        server=server,
        tool=tool,
        requires_approval=tool in agent.requires_approval,
        # 평가의 실행은 로그인 요구를 따지지 않는다(worker 가 `NoLoginCheck` 를 넘긴다)
        login_unverified=False,
    )
