"""예외를 평가의 줄에 적는 글."""

from __future__ import annotations

from agent_os.core.ports import PluginError


def failure_line(error: Exception) -> str:
    """시도에 적는 예외의 글. 구성 오류는 첫 줄만 싣고(뒤 줄에 파일 내용이 들 수 있다), 그 밖의
    예외는 종류의 이름만 싣는다."""
    if isinstance(error, PluginError):
        lines = str(error).splitlines()
        return lines[0] if lines else type(error).__name__
    return type(error).__name__
