"""tools/open_session.ps1 의 순수 함수. 파워셸 AST 에서 함수 하나를 떼어 pwsh 로 부른다.

딥링크를 쏘고 앱의 접근성 트리를 누르는 부분, 앱의 주 프로세스와 로그를 찾는 부분은
실제 실행으로 확인한다. 그 안의 판정은 순수 함수로 떼어 여기서 잰다. 판정을 떼기 어려우면
시험 본문이 그 함수가 부르는 명령과 같은 이름의 함수를 정의해 가짜를 준다(ADR 0030).
pwsh 가 없으면 건너뛰지 않고 실패한다(`.claude/rules/tests.md`). CI 의 ubuntu 러너에는 pwsh 가 있다.
"""

from __future__ import annotations

import json
import os
import queue
import re
import subprocess
import tempfile
import threading
import time
from collections.abc import Iterator, Mapping, Sequence
from pathlib import Path
from typing import IO, Literal

import pytest
from tools.hook_prompt_directive import block_reason_for

SCRIPT = Path(__file__).parents[2] / "tools" / "open_session.ps1"

# 사례를 나르는 pwsh 서버. 스크립트의 AST 를 한 번 파싱하고, 요청마다 새 runspace 에서 이름으로 고른
# 함수만 정의하고 `$given` 을 만든 뒤 본문을 돈다. 이름이 비면 아무 함수도 떼지 않고 본문은 `$ast`
# 만 본다. 스크립트 전체를 돌리면 창을 찾고 딥링크를 쏜다. 요청과 답은 한 줄짜리 JSON 이고, 답 줄은
# 표지로 시작해 본문이 콘솔에 직접 쓴 글과 가른다. 경고·정보(`Write-Host`) 스트림은 출력에 합쳐
# 차례를 지킨다. 종료 코드는 종료 오류가 났거나 오류 스트림에 기록이 남았으면 1이다. runspace 의
# `HadErrors` 는 잡은 종료 오류에도 참이라 쓰지 않는다. 사례가 바꾼 환경 변수는 사례 뒤에 되돌린다.
# 환경 변수는 프로세스에 하나라 runspace 가 가르지 못한다. 원형과 그 측정은
# .scratch/harness/probes/pwsh_case_server.py 다(ADR 0030 이력 2026-10-13). pwsh 는 파이프로 가는
# 출력을 콘솔 코드 페이지(윈도에서 cp949)로 쓴다. UTF-8 로 고정한다(2026-09-30 실측, 고정하지 않으면
# 한글 에러가 풀리지 않아 stderr 가 사라졌다).
#
# 사례마다 pwsh 를 띄우던 앞의 이음매와 갈리는 것이 다섯 있고(프로브의 `contract` 갈래) 맞추지
# 않는다. 경고에는 콘솔 호스트의 머리(`경고: `)가 붙지 않는다. 앞 문장의 종료하지 않는 오류도
# 1로 끝난다(앞의 것은 마지막 문장만 봐서 0이었다). 정보 스트림은 출력에 나온다(앞의 것은
# 숨겼다). 콘솔의 오류에 직접 쓴 글은 사례의 stderr 에 없다(서버 프로세스의 stderr 로 간다).
# 마지막 문장이 실패한 네이티브 명령이어도 0으로 끝난다(`$LASTEXITCODE` 를 보지 않는다).
# 스크립트에는 `Write-Warning`·`Write-Information`·`[Console]::Error`·네이티브 명령의 종료 코드를
# 보는 곳이 없고 오류는 모두 `throw` 다.
_SERVER_SCRIPT = r"""
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$language = 'System.Management.Automation.Language'
$ast = ("$language.Parser" -as [type])::ParseFile($env:OPEN_SESSION_SCRIPT, [ref]$null, [ref]$null)
$definition = "$language.FunctionDefinitionAst" -as [type]
$resultTypes = [System.Management.Automation.Runspaces.PipelineResultTypes]
$in = [Console]::In
$out = [Console]::Out
while ($null -ne ($line = $in.ReadLine())) {
    $req = $line | ConvertFrom-Json
    $saved = [Environment]::GetEnvironmentVariables()
    $results = [System.Collections.Generic.List[psobject]]::new()
    $terminating = $null
    $rs = [runspacefactory]::CreateRunspace()
    $ps = [powershell]::Create()
    try {
        $rs.Open()
        $ps.Runspace = $rs
        $rs.SessionStateProxy.SetVariable('ast', $ast)
        $rs.SessionStateProxy.SetVariable('givenJson', $req.given)
        $texts = foreach ($name in $req.function -split ',' | Where-Object { $_ }) {
            $isTarget = {
                param($node) $node -is $definition -and $node.Name -eq $name
            }.GetNewClosure()
            $fn = $ast.Find($isTarget, $true)
            if ($null -eq $fn) { throw "$name 가 스크립트에 없다" }
            $fn.Extent.Text
        }
        $script = @(
            "`$PSStyle.OutputRendering = 'PlainText'"
            $texts
            '$given = $givenJson | ConvertFrom-Json'
            $req.body
        ) -join "`n"
        $command = [System.Management.Automation.Runspaces.Command]::new($script, $true)
        $command.MergeMyResults($resultTypes::Warning, $resultTypes::Output)
        $command.MergeMyResults($resultTypes::Information, $resultTypes::Output)
        [void]$ps.Commands.AddCommand($command)
        [void]$ps.AddCommand('Out-String').AddParameter('Stream')
        [void]$ps.Invoke($null, $results)
    } catch {
        $e = $_.Exception
        $wrapped = $e -is [System.Management.Automation.MethodInvocationException]
        if ($wrapped -and $e.InnerException) {
            $e = $e.InnerException
        }
        $terminating = $e.Message
    } finally {
        $errors = @($ps.Streams.Error | ForEach-Object { $_.ToString() })
        $ps.Dispose()
        $rs.Dispose()
        $now = [Environment]::GetEnvironmentVariables()
        foreach ($key in @($now.Keys)) {
            if (-not $saved.Contains($key)) {
                [Environment]::SetEnvironmentVariable($key, $null)
            }
        }
        foreach ($key in @($saved.Keys)) {
            if ($now[$key] -cne $saved[$key]) {
                [Environment]::SetEnvironmentVariable($key, $saved[$key])
            }
        }
    }
    $failed = $errors.Count -gt 0 -or $null -ne $terminating
    if ($null -ne $terminating) { $errors += $terminating }
    $reply = [ordered]@{
        code = if ($failed) { 1 } else { 0 }
        stdout = ($results | ForEach-Object { "$_`n" }) -join ''
        stderr = $errors -join "`n"
    }
    $json = $reply | ConvertTo-Json -Compress -EscapeHandling EscapeNonAscii
    $out.WriteLine($env:OPEN_SESSION_REPLY + $json)
    $out.Flush()
}
"""

_REPLY = "@@reply "

# 시험 본문이 받은 시각 글(`yyyy-MM-dd HH:mm:ss`)을 시각으로 바꾼다. null 이면 null 이다.
_AT = """
$culture = [cultureinfo]::InvariantCulture
$at = {
    param($s)
    if ($null -ne $s) { [datetime]::ParseExact($s, 'yyyy-MM-dd HH:mm:ss', $culture) }
}
"""

_QUIT_MARKER = (
    _AT
    + """
$found = Find-QuitMarker @($given.lines) (& $at $given.since)
if ($null -eq $found) { '(없음)' } else { $found }
"""
)

_MODEL_LINE = """
$found = Read-ModelLine $given.prompt
if ($null -eq $found) { '(없음)' } else { "$($found.Model)|$($found.Effort)|$($found.Step)" }
"""


# 사례 하나에 주는 시간. 서버를 띄우는 시간도 든다. 대기 루프(`Wait-For`)를 부르는 사례가 회귀로
# 끝나지 않아도 pytest 가 멈추지 않고 그 사례가 빨개진다(ADR 0030). 사례 하나는 1초 안팎이고, 가장
# 긴 사례(이 시간 제한을 3초로 재는 사례)도 몇 초다.
_TIMEOUT_SEC = 60.0


class _PwshServer:
    """`_SERVER_SCRIPT` 를 띄운 pwsh 하나. 첫 요청과 서버가 끝난 뒤의 요청이 새로 띄운다.

    시간 제한을 넘기면 서버를 끝내고 그 사례를 실패로 끝낸다. 다음 사례가 서버를 새로 띄운다.
    서버는 띄울 때의 환경을 한 번 물려받으므로, 시험이 파이썬 쪽에서 바꾼 환경 변수는 사례에 닿지
    않는다. 이 파일의 시험은 환경을 본문의 `$env:` 로만 바꾼다. 요청마다 서버의 managed 메모리가 약
    1.3MB씩 남는다(PR 직전 리뷰어가 300요청으로 손으로 쟀고 원인은 가르지 못했다, ADR 0030 이력).
    서버는 pytest 세션 하나만큼 살고, 요청은 이 모듈의 사례 수(백 안쪽)다.
    """

    def __init__(self) -> None:
        self._proc: subprocess.Popen[str] | None = None
        self._lines: queue.Queue[str | None] = queue.Queue()
        self._stderr: IO[bytes] | None = None

    def _start(self) -> subprocess.Popen[str]:
        if self._stderr is not None:
            self._stderr.close()
        self._stderr = tempfile.TemporaryFile()
        try:
            proc = subprocess.Popen(
                ["pwsh", "-NoProfile", "-NonInteractive", "-Command", _SERVER_SCRIPT],
                stdin=subprocess.PIPE,
                stdout=subprocess.PIPE,
                stderr=self._stderr,
                text=True,
                encoding="utf-8",
                errors="replace",
                env={
                    **os.environ,
                    "OPEN_SESSION_SCRIPT": str(SCRIPT),
                    "OPEN_SESSION_REPLY": _REPLY,
                },
            )
        except FileNotFoundError:
            pytest.fail("pwsh 가 없다. 이 테스트는 PowerShell 7 로 스크립트의 함수를 부른다")
        lines: queue.Queue[str | None] = queue.Queue()
        stdout = proc.stdout
        assert stdout is not None

        # 서버가 끝나 EOF 가 오면 이 스레드가 파이프를 닫는다(닫지 않으면 ResourceWarning 이 난다).
        def pump() -> None:
            with stdout:
                for line in stdout:
                    lines.put(line)
            lines.put(None)

        threading.Thread(target=pump, daemon=True).start()
        self._proc, self._lines = proc, lines
        return proc

    def _server_stderr(self) -> str:
        if self._stderr is None:
            return ""
        self._stderr.seek(0)
        return self._stderr.read().decode("utf-8", "replace")[-2000:]

    def _kill(self, proc: subprocess.Popen[str]) -> None:
        proc.kill()
        proc.wait()
        self._proc = None
        # 쓰기가 깨진 뒤의 stdin 에는 보내지 못한 버퍼가 남는다. 지금 닫지 않으면 GC 가 닫으며 다시
        # 써서 던지고, 그 예외는 unraisable 경고(pytest 설정에서 에러)로 엉뚱한 사례를 빨갛게 한다.
        if proc.stdin is not None:
            try:
                proc.stdin.close()
            except OSError:
                pass

    def _send(self, line: str) -> None:
        # 앞 사례 뒤에 서버가 끝났는데 `poll` 이 아직 모르면 쓰기가 깨진다. 그때 한 번 새로 띄운다.
        for attempt in range(2):
            alive = self._proc is not None and self._proc.poll() is None
            proc = self._proc if alive and self._proc is not None else self._start()
            stdin = proc.stdin
            assert stdin is not None
            try:
                stdin.write(line)
                stdin.flush()
                return
            except OSError:
                self._kill(proc)
                if attempt:
                    raise

    def call(
        self, function: str, body: str, given: dict[str, object], timeout: float
    ) -> subprocess.CompletedProcess[str]:
        deadline = time.monotonic() + timeout
        request = {"function": function, "body": body, "given": json.dumps(given)}
        self._send(json.dumps(request) + "\n")
        proc = self._proc
        assert proc is not None
        noise: list[str] = []
        while True:
            try:
                line = self._lines.get(timeout=max(0.0, deadline - time.monotonic()))
            except queue.Empty:
                self._kill(proc)
                pytest.fail(
                    f"pwsh 가 {timeout:g}초 안에 끝나지 않았다. "
                    "대기 루프가 끝나지 않는 회귀일 수 있다"
                )
            if line is None:
                self._kill(proc)
                pytest.fail(f"pwsh 서버가 끝났다: {''.join(noise)}{self._server_stderr()}")
            # 본문이 줄바꿈 없이 콘솔에 쓰면 답 표지가 그 줄 가운데에 붙는다.
            at = line.find(_REPLY)
            if at >= 0:
                noise.append(line[:at])
                break
            noise.append(line)
        reply = json.loads(line[at + len(_REPLY) :])
        return subprocess.CompletedProcess(
            args=["pwsh", function],
            returncode=int(reply["code"]),
            stdout="".join(noise) + str(reply["stdout"]),
            stderr=str(reply["stderr"]),
        )

    def close(self) -> None:
        proc = self._proc
        self._proc = None
        if proc is not None and proc.stdin is not None:
            proc.stdin.close()
            try:
                proc.wait(timeout=10)
            except subprocess.TimeoutExpired:
                proc.kill()
                proc.wait()
        if self._stderr is not None:
            self._stderr.close()
            self._stderr = None


_SERVER = _PwshServer()


@pytest.fixture(autouse=True, scope="session")
def _close_server() -> Iterator[None]:
    yield
    _SERVER.close()


# 이음매의 값을 재는 프로브 .scratch/harness/probes/pwsh_test_seam.py 가 이 `_call` 과 이 파일의
# `_MODEL_LINE`·`_MODEL_LINES`·`DIRECTIVE`·`NOISE`·`MAIN_STARTED` 를 이름으로 불러 쓴다(ADR 0030).
# 사례를 묶는 길을 잰 .scratch/harness/probes/pwsh_case_server.py 는 이 `_call` 과 `_TIMEOUT_SEC` 을
# 이름으로 불러 쓰고 바꿔친다. 이름을 바꾸면 두 프로브도 함께 고친다.
def _call(
    function: str, body: str, given: dict[str, object], timeout: float = _TIMEOUT_SEC
) -> subprocess.CompletedProcess[str]:
    return _SERVER.call(function, body, given, timeout)


def test_끝나지_않는_pwsh_는_기다리지_않고_그_사례를_실패로_끝낸다() -> None:
    with pytest.raises(pytest.fail.Exception, match="3초 안에 끝나지 않았다"):
        _call("", "Start-Sleep -Seconds 30", {}, timeout=3)


# 아래는 `_call` 이 사례를 나르는 pwsh 서버의 규약이다(ADR 0030 이력 2026-10-13 "시간 문턱에 닿아
# 사례를 pwsh 하나에 묶기로 했다"). 서버의 수명과 재기동은 본문의 `$PID` 로 본다.
def _pid() -> str:
    completed = _call("", "$PID", {})
    assert completed.returncode == 0, completed.stderr
    pid = completed.stdout.strip()
    assert pid.isdigit(), pid
    return pid


def test_사례들은_pwsh_서버_하나를_같이_쓴다() -> None:
    assert _pid() == _pid()


def test_시간_제한을_넘기면_서버를_새로_띄워_다음_사례가_돈다() -> None:
    before = _pid()
    with pytest.raises(pytest.fail.Exception, match="3초 안에 끝나지 않았다"):
        _call("", "Start-Sleep -Seconds 30", {}, timeout=3)
    assert _pid() not in ("", before)


def test_서버가_사례_도중에_끝나면_그_사례만_실패하고_다음_사례가_돈다() -> None:
    with pytest.raises(pytest.fail.Exception, match="pwsh 서버가 끝났다"):
        _call("", "[Environment]::Exit(3)", {})
    assert _call("", "'ok'", {}).stdout.strip() == "ok"


def test_잡은_종료_오류는_실패가_아니다() -> None:
    completed = _call("", "try { throw 'x' } catch { 'caught' }", {})
    assert (completed.returncode, completed.stdout.strip()) == (0, "caught"), completed.stderr


def test_오류_스트림에_기록이_남으면_실패하고_오류를_차례대로_낸다() -> None:
    completed = _call("", "Write-Error 'e1'\n'mid'\nWrite-Error 'e2'", {})
    assert completed.returncode == 1
    assert completed.stdout.strip() == "mid"
    assert 0 <= completed.stderr.find("e1") < completed.stderr.find("e2")


def test_출력_뒤의_종료_오류는_앞의_출력을_남기고_실패한다() -> None:
    completed = _call("", "'before'\nthrow 'boom'", {})
    assert completed.returncode == 1
    assert completed.stdout.strip() == "before"
    assert "boom" in completed.stderr


def test_경고와_정보와_호스트_출력을_출력에_차례대로_합친다() -> None:
    body = "'a'\nWrite-Host 'hosted'\nWrite-Warning 'warn'\nWrite-Information 'info'\n'b'"
    completed = _call("", body, {})
    assert completed.returncode == 0, completed.stderr
    assert completed.stdout.split() == ["a", "hosted", "warn", "info", "b"]


def test_사례가_바꾼_환경_변수와_전역_변수는_다음_사례에_보이지_않는다() -> None:
    _call("", "$env:OPEN_SESSION_LEAK_PROBE = 'x'\n$global:leakProbe = 'x'", {})
    seen = _call("", '"[$env:OPEN_SESSION_LEAK_PROBE][$global:leakProbe]"', {})
    assert seen.stdout.strip() == "[][]"


@pytest.mark.parametrize(
    "change",
    ["$env:OPEN_SESSION_SCRIPT = 'changed'", "Remove-Item Env:OPEN_SESSION_SCRIPT"],
    ids=["값을_바꾼다", "지운다"],
)
def test_사례가_건드린_서버의_환경_변수는_다음_사례에서_원래_값이다(change: str) -> None:
    _call("", change, {})
    assert _call("", "$env:OPEN_SESSION_SCRIPT", {}).stdout.strip() == str(SCRIPT)


def test_줄바꿈_없이_콘솔에_쓴_글도_사례의_출력으로_돌아온다() -> None:
    completed = _call("", "[Console]::Out.Write('partial')\n'after'", {})
    assert completed.returncode == 0, completed.stderr
    assert completed.stdout.strip() == "partialafter"


# 앱의 주 프로세스가 선 시각. 실제 사건(2026-09-29)의 모양이다.
MAIN_STARTED = "2026-09-29 10:28:14"

# 표지 없는 로그. 여러 줄 객체의 속(시각이 없는 줄)도 섞는다.
NOISE = [
    "2026-09-29 10:28:14 [info] Starting app {",
    "  appVersion: '2.9939.2',",
    "}",
    "2026-09-29 11:02:03 [info] [updater] Host busy for 1 h; checking for updates anyway",
    "2026-09-29 12:19:26 [info] [stealth-update] Triggering stealth update after idle timeout",
]


def _find_quit_marker(lines: list[str], since: str = MAIN_STARTED) -> str:
    completed = _call("Find-QuitMarker", _QUIT_MARKER, {"lines": lines, "since": since})
    assert completed.returncode == 0, completed.stderr
    return completed.stdout.strip()


def _read_model_line(prompt: str) -> subprocess.CompletedProcess[str]:
    return _call("Get-EffortSteps,Read-ModelLine", _MODEL_LINE, {"prompt": prompt})


def _model_line_of(prompt: str) -> str:
    completed = _read_model_line(prompt)
    assert completed.returncode == 0, completed.stderr
    return completed.stdout.strip()


def _model_line_error(prompt: str) -> str:
    completed = _read_model_line(prompt)
    assert completed.returncode != 0, f"멈춰야 하는데 읽었다: {completed.stdout.strip()}"
    return completed.stderr


@pytest.mark.parametrize(
    "marker",
    [
        # 자동 업데이트가 끝내기 직전에 부르는 처리기가 JA 를 켰다
        "beforeQuitForUpdate handler fired, going down for update",
        # 업데이트를 위한 끝내기 함수가 JA 를 켠 뒤에 찍는 줄 셋
        "Update check still in flight after 15000ms; quitting without relaunch",
        "Session stop before update took 1591ms",
        "[CCD] CLI exit before update: 2 of 2 exited within 1591ms",
        # 정리를 마쳐 XA 를 켰다
        "Successully ran all onQuitCleanup handlers, marking readyForQuit",
    ],
)
def test_주_프로세스가_선_뒤에_끝내기가_시작됐으면_그_줄을_준다(marker: str) -> None:
    line = f"2026-09-29 12:19:28 [info] {marker}"

    found = _find_quit_marker([*NOISE, line])

    assert found == f"2026-09-29 12:19:28 {marker}"


def test_주_프로세스가_서기_전의_끝내기는_지난_일이라_없다() -> None:
    before = "2026-09-29 03:24:28 [info] beforeQuitForUpdate handler fired, going down for update"

    assert _find_quit_marker([before, *NOISE]) == "(없음)"


def test_끝내기_표지가_없으면_없다() -> None:
    assert _find_quit_marker(NOISE) == "(없음)"


def test_끝내기_처리기가_돌았던_표지만으로는_끝나는_중이_아니다() -> None:
    # 그 처리기가 켜는 깃발(YA)은 정리가 끝나면 실패해도 풀린다. 앱은 멀쩡히 딥링크를 받는다.
    lines = [
        *NOISE,
        "2026-09-29 12:30:00 [info] beforeQuit: handler is not yet run, "
        "preventing quit and cleaning things up",
        "2026-09-29 12:30:02 [error] Failed to run onQuitCleanup handlers: boom",
    ]

    assert _find_quit_marker(lines) == "(없음)"


def test_표지가_여럿이면_가장_이른_것을_준다() -> None:
    lines = [
        *NOISE,
        "2026-09-29 12:19:27 [info] [CCD] CLI exit before update: 2 of 2 exited within 1591ms",
        "2026-09-29 12:19:28 [info] beforeQuitForUpdate handler fired, going down for update",
    ]

    assert _find_quit_marker(lines).startswith("2026-09-29 12:19:27 [CCD] CLI exit before update")


# 끝내기 표지를 찾기 전의 선택 둘. 프로세스와 로그 파일을 찾는 일은 `Get-AppQuitMarker` 가 실제
# 실행으로 하고, 무엇을 고를지는 이 둘이 받은 값만으로 정한다.
_MAIN_START = (
    _AT
    + """
$processes = foreach ($p in $given.processes) {
    $created = & $at $p.created
    [pscustomobject]@{ ExecutablePath = $p.path; CommandLine = $p.command; CreationDate = $created }
}
$started = Find-MainStart @($processes)
if ($null -eq $started) { '(없음)' } else { $started.ToString('yyyy-MM-dd HH:mm:ss', $culture) }
"""
)

# 일반 설치(Squirrel)와 MSIX 설치의 앱 경로. 같은 이름의 CLI(`claude.exe`)는 경로가 다르다.
_SQUIRREL_APP = r"C:\Users\u\AppData\Local\AnthropicClaude\app-2.9939.2\Claude.exe"
_MSIX_APP = r"C:\Program Files\WindowsApps\Claude_2.19675.0.0_x64__test\app\Claude.exe"
_CLI = r"C:\Users\u\.local\bin\claude.exe"


def _processes(app: str) -> list[dict[str, str]]:
    """앱이 떠 있을 때의 모양. 주 프로세스보다 먼저 선 CLI, 늦게 선 렌더러와 두 번째 인스턴스."""
    return [
        {
            "path": app,
            "command": f'"{app}" claude://code/new?q=x',
            "created": "2026-09-29 12:00:00",
        },
        {"path": app, "command": f'"{app}" --type=renderer', "created": "2026-09-29 10:28:15"},
        {"path": _CLI, "command": "claude", "created": "2026-09-29 09:00:00"},
        {"path": app, "command": f'"{app}"', "created": MAIN_STARTED},
    ]


def _main_start(processes: Sequence[Mapping[str, str | None]]) -> str:
    completed = _call("Find-MainStart", _MAIN_START, {"processes": processes})
    assert completed.returncode == 0, completed.stderr
    return completed.stdout.strip()


@pytest.mark.parametrize("app", [_SQUIRREL_APP, _MSIX_APP])
def test_주_프로세스는_type_없이_가장_먼저_선_앱_프로세스다(app: str) -> None:
    assert _main_start(_processes(app)) == MAIN_STARTED


def test_렌더러와_CLI_만_떠_있으면_주_프로세스가_없다() -> None:
    processes = [p for p in _processes(_MSIX_APP) if p["path"] == _CLI or "--type=" in p["command"]]

    assert _main_start(processes) == "(없음)"


def test_시각을_모르는_앱_프로세스가_있으면_주_프로세스를_가리지_않는다() -> None:
    # 어느 것이 먼저 섰는지 모르면 늦게 선 두 번째 인스턴스를 주 프로세스로 고를 수 있다.
    processes: list[dict[str, str | None]] = [
        {**p, "created": None} if p["created"] == MAIN_STARTED else {**p}
        for p in _processes(_MSIX_APP)
    ]

    assert _main_start(processes) == "(없음)"


# 후보 폴더마다 main.log 와 그 옆 돌림 파일 main1.log 가 마지막으로 쓰인 시각(없으면 null).
_QUIT_LOGS = (
    _AT
    + """
$dirs = foreach ($d in $given.dirs) {
    [pscustomobject]@{
        Main = "$($d.name)/main.log"; MainWritten = & $at $d.main
        Rotated = "$($d.name)/main1.log"; RotatedWritten = & $at $d.rotated
    }
}
$files = @(Select-QuitLogs @($dirs) (& $at $given.since))
if ($files.Count -eq 0) { '(없음)' } else { $files -join ',' }
"""
)


@pytest.mark.parametrize(
    ("dirs", "files"),
    [
        (  # 가장 최근에 쓰인 main.log 의 폴더를 고르고, 앞선 줄이 든 돌림 파일을 먼저 읽는다
            [
                {"name": "msix", "main": "2026-09-29 12:00:00", "rotated": "2026-09-29 11:00:00"},
                {
                    "name": "roaming",
                    "main": "2026-09-29 12:30:00",
                    "rotated": "2026-09-29 11:30:00",
                },
            ],
            "roaming/main1.log,roaming/main.log",
        ),
        (  # 주 프로세스가 서기 전에 마지막으로 쓰인 돌림 파일은 볼 것이 없다
            [{"name": "roaming", "main": "2026-09-29 12:30:00", "rotated": "2026-09-29 09:00:00"}],
            "roaming/main.log",
        ),
        (  # main.log 도 서기 전에 쓰였으면 읽을 것이 없다
            [{"name": "roaming", "main": "2026-09-29 09:00:00", "rotated": None}],
            "(없음)",
        ),
        (  # main.log 가 없는 폴더는 돌림 파일이 있어도 고르지 않는다
            [{"name": "msix", "main": None, "rotated": "2026-09-29 12:40:00"}],
            "(없음)",
        ),
    ],
)
def test_읽을_로그는_가장_최근_폴더에서_주_프로세스가_선_뒤에_쓰인_것이다(
    dirs: list[dict[str, str | None]], files: str
) -> None:
    completed = _call("Select-QuitLogs", _QUIT_LOGS, {"dirs": dirs, "since": MAIN_STARTED})

    assert completed.returncode == 0, completed.stderr
    assert completed.stdout.strip() == files


# 껍질(`Get-AppQuitMarker`)이 찾은 프로세스와 파일을 선택 둘에 잇는지. 껍질이 만든 속성 이름이
# 선택이 읽는 이름과 갈리면 판정이 늘 null 이라 가드가 조용히 꺼진다(PR 직전 버그·성능 리뷰).
# 프로세스와 파일 시스템은 같은 이름의 함수로 가린다. `Join-Path` 의 구분자가 플랫폼마다 달라 경로는
# `\` 로 맞춰 대 본다.
_SHELL = (
    _AT
    + r"""
$global:read = @()
$files = @{}
foreach ($f in $given.files) { $files[$f.path] = $f }
function Get-CimInstance {
    [CmdletBinding()] param($ClassName, $Filter)
    foreach ($p in $given.processes) {
        $created = & $at $p.created
        [pscustomobject]@{
            ExecutablePath = $p.path; CommandLine = $p.command; CreationDate = $created
        }
    }
}
function Get-ChildItem {
    [CmdletBinding()] param($Path, [switch] $Directory, $Filter)
    foreach ($name in $given.packages) { [pscustomobject]@{ FullName = "$Path\$name" } }
}
function Test-Path {
    param([string] $LiteralPath)
    $files.ContainsKey($LiteralPath.Replace('/', '\'))
}
function Get-Item {
    param([string] $LiteralPath)
    [pscustomobject]@{ LastWriteTime = & $at $files[$LiteralPath.Replace('/', '\')].written }
}
function Get-Content {
    param([string] $LiteralPath, $Encoding)
    $key = $LiteralPath.Replace('/', '\')
    $global:read += $key
    $files[$key].lines
}
$env:LOCALAPPDATA = 'local'
$env:APPDATA = 'roaming'
$found = Get-AppQuitMarker
foreach ($file in $global:read) { "read=$file" }
"marker=$(if ($null -eq $found) { '(없음)' } else { $found })"
"""
)

_SHELL_FUNCTIONS = "Find-QuitMarker,Find-MainStart,Select-QuitLogs,Get-AppQuitMarker"

_MSIX_LOGS = r"local\Packages\Claude_test\LocalCache\Local\Claude\logs"


def test_껍질은_찾은_프로세스와_로그를_선택에_이어_가장_이른_표지를_준다() -> None:
    rotated_marker = "[CCD] CLI exit before update: 2 of 2 exited within 1591ms"
    files = [
        {  # MSIX 설치의 돌림 파일. 주 프로세스가 선 뒤에 쓰였고 앞선 표지가 들었다
            "path": rf"{_MSIX_LOGS}\main1.log",
            "written": "2026-09-29 11:00:00",
            "lines": [f"2026-09-29 10:59:00 [info] {rotated_marker}"],
        },
        {  # 가장 최근에 쓰인 main.log
            "path": rf"{_MSIX_LOGS}\main.log",
            "written": "2026-09-29 12:30:00",
            "lines": [*NOISE, "2026-09-29 12:19:28 [info] beforeQuitForUpdate handler fired"],
        },
        {  # 일반 설치의 main.log. 더 일찍 쓰여 읽지 않는다
            "path": r"roaming\Claude\logs\main.log",
            "written": "2026-09-29 12:00:00",
            "lines": ["2026-09-29 11:30:00 [info] Session stop before update took 1591ms"],
        },
    ]
    given: dict[str, object] = {
        "processes": _processes(_MSIX_APP),
        "packages": ["Claude_test"],
        "files": files,
    }

    completed = _call(_SHELL_FUNCTIONS, _SHELL, given)

    assert completed.returncode == 0, completed.stderr
    assert completed.stdout.strip().splitlines() == [
        rf"read={_MSIX_LOGS}\main1.log",
        rf"read={_MSIX_LOGS}\main.log",
        f"marker=2026-09-29 10:59:00 {rotated_marker}",
    ]


# 지시문의 `모델:` 줄. 줄 머리에서 시작하고(지시문 형식은 불릿이나 인용 없이 줄 머리다), 모델 메뉴의
# 이름과 레벨을 `/` 로 가른다. 칸은 입력창 노력 칸의 차례다
# (.scratch/harness/probes/composer_effort_labels.ps1).
DIRECTIVE = """다음 작업: 기능 x. 요약
다음 단계: 구현
어디서: 새 세션
시작 프롬프트: /implement .scratch/x/issues/01-y.md
브랜치: feature/01-y
{model}
읽을 것: 없음
"""


def test_모델_줄이_없으면_고르지_않는다() -> None:
    assert _model_line_of(DIRECTIVE.format(model="")) == "(없음)"


@pytest.mark.parametrize(
    ("effort", "step"),
    [("low", 0), ("medium", 1), ("high", 2), ("xhigh", 3), ("max", 4)],
)
def test_모델_줄에서_이름과_레벨과_노력_칸을_읽는다(effort: str, step: int) -> None:
    prompt = DIRECTIVE.format(model=f"모델: Opus 5.5 / {effort}")

    assert _model_line_of(prompt) == f"Opus 5.5|{effort}|{step}"


def test_레벨_뒤에_붙은_이유는_읽지_않는다() -> None:
    prompt = DIRECTIVE.format(model="모델: Sonnet 5.5 / high. 결정표의 PR 반영·병합")

    assert _model_line_of(prompt) == "Sonnet 5.5|high|2"


def test_줄_머리가_아닌_모델은_지시문의_줄이_아니다() -> None:
    prompt = DIRECTIVE.format(model="이어받을 상태: 모델: Opus 5.5 / high 로 열었다")

    assert _model_line_of(prompt) == "(없음)"


def test_결정표_칸을_백틱째_옮긴_줄도_읽는다() -> None:
    prompt = DIRECTIVE.format(model="모델: `Sonnet 5.5 / high`. 결정표의 PR 반영·병합")

    assert _model_line_of(prompt) == "Sonnet 5.5|high|2"


@pytest.mark.parametrize(
    ("line", "cause"),
    [
        # 노력 메뉴의 여섯째 칸(Ultracode)은 레벨이 아니다
        ("모델: Opus 5.5 / ultracode", "를 모른다"),
        ("모델: Opus 5.5 / High", "를 모른다"),  # 레벨은 API 이름 그대로 소문자다
        ("모델: Opus 5.5", "읽지 못했다"),  # 레벨이 없다
        ("모델:  / high", "모델 이름이 없다"),
        ("모델: Opus 5.5 / high\n모델: Sonnet 5.5 / high", "줄이 2개다"),
    ],
)
def test_읽을_수_없는_모델_줄이면_까닭과_함께_쏘기_전에_멈춘다(line: str, cause: str) -> None:
    error = _model_line_error(DIRECTIVE.format(model=line))

    assert cause in error


_NEXT_SESSION = Path(__file__).parents[2] / ".claude" / "skills" / "next-session" / "SKILL.md"
_DIRECTIVE = _NEXT_SESSION.with_name("directive.md")

_MODEL_LINES = """
foreach ($prompt in $given.prompts) {
    $found = Read-ModelLine $prompt
    "$($found.Model)|$($found.Effort)|$($found.Step)"
}
"""


def _decision_table_model_cells() -> list[str]:
    """next-session 결정표의 "모델" 칸에서 백틱으로 감싼 값(`<모델> / <레벨>`)을 모두 뽑는다."""
    rows = [
        line
        for line in _NEXT_SESSION.read_text(encoding="utf-8").splitlines()
        if line.startswith("| ")
    ]
    header = next((row for row in rows if "| 모델 |" in row), None)
    assert header, (
        f'{_NEXT_SESSION} 에서 머리 칸에 "모델"이 든 표를 찾지 못했다. 결정표의 열 이름이 바뀌었나'
    )
    column = [cell.strip() for cell in header.strip("|").split("|")].index("모델")
    cells: list[str] = []
    for row in rows[rows.index(header) + 2 :]:
        cell = row.strip("|").split("|")[column]
        cells += re.findall(r"`([^`]+ / [a-z]+)`", cell)
    return cells


_WINDOWS = "Test-ClaudeWindow $given.name $given.process"


@pytest.mark.parametrize(
    "name",
    [
        # 앱 2.x 까지의 창 이름
        "Claude",
        # 앱 19.39161.7.0(2026-12-22)은 보고 있는 세션의 제목을 앞에 붙인다
        "chore/default-models-5-6 — Claude",
        "없음(머리는 dev, 지우지 않는다) — Claude",
    ],
)
def test_데스크톱_앱의_창을_알아본다(name: str) -> None:
    completed = _call("Test-ClaudeWindow", _WINDOWS, {"name": name, "process": "claude"})

    assert completed.returncode == 0, completed.stderr
    assert completed.stdout.strip() == "True"


@pytest.mark.parametrize(
    ("name", "process"),
    [
        ("", "claude"),
        ("Claude Code", "claude"),
        ("claude", "claude"),
        # 브라우저 탭은 제목 뒤에 브라우저 이름이 붙는다
        ("메모 — Claude - Google Chrome", "chrome"),
        ("Claude — Google Chrome", "chrome"),
        # 하이픈은 앱이 쓰는 구분이 아니다
        ("메모 - Claude", "claude"),
        # 이름이 같아도 다른 프로그램의 창은 아니다
        ("메모 — Claude", "notepad"),
        ("Claude", ""),
    ],
)
def test_데스크톱_앱이_아닌_창은_알아보지_않는다(name: str, process: str) -> None:
    completed = _call("Test-ClaudeWindow", _WINDOWS, {"name": name, "process": process})

    assert completed.returncode == 0, completed.stderr
    assert completed.stdout.strip() == "False"


def test_이_저장소의_결정표_모델_칸은_스크립트가_읽는다() -> None:
    cells = _decision_table_model_cells()
    assert len(cells) >= 2, f"결정표에서 모델 칸을 찾지 못했다: {cells}"

    completed = _call(
        "Get-EffortSteps,Read-ModelLine",
        _MODEL_LINES,
        {"prompts": [f"모델: {cell}" for cell in cells]},
    )

    assert completed.returncode == 0, completed.stderr
    read = completed.stdout.strip().splitlines()
    assert [line.rsplit("|", 1)[0].replace("|", " / ") for line in read] == cells


def _ladder_values() -> list[str]:
    """next-session `directive.md` 2의 사다리 문장에서 백틱으로 감싼 값(`<모델> / <레벨>`)을
    뽑는다."""
    line = next(
        (ln for ln in _DIRECTIVE.read_text(encoding="utf-8").splitlines() if "**사다리.**" in ln),
        "",
    )
    assert line, f"{_DIRECTIVE} 에서 사다리 항목을 찾지 못했다. 항목 이름이 바뀌었나"
    return list(dict.fromkeys(re.findall(r"`([^`]+ / [a-z]+)`", line)))


def test_사다리로_올린_값은_스크립트가_읽는다() -> None:
    # 막혀 넘기는 세션은 결정표 칸 대신 directive.md 2의 사다리에서 한 단계 올린 값을 모델 줄에
    # 옮기고 줄 끝에 그 까닭을 적는다(ADR 0029 이력 2026-10-31).
    ladder = _ladder_values()
    assert len(ladder) == 4, f"사다리의 값이 넷이 아니다: {ladder}"

    completed = _call(
        "Get-EffortSteps,Read-ModelLine",
        _MODEL_LINES,
        {"prompts": [f"모델: {value}. 막혀 한 단계 올렸다" for value in ladder]},
    )

    assert completed.returncode == 0, completed.stderr
    read = completed.stdout.strip().splitlines()
    assert [line.rsplit("|", 1)[0].replace("|", " / ") for line in read] == ladder


# 입력창의 `모델:` 버튼 하나가 모델과 노력을 함께 보인다(앱 2.37337.1.0, 한국어). 이름은 `최대`
# 칸에서 `모델: Opus 5.5 최대 3.5× 이상 사용량` 이라 이름으로는 가르지 못하고, 자식 Text 가 [모델,
# 공백, 노력] 이다(composer_effort_labels.ps1, 2026-10-16).
_COMPOSER_TEXTS = """
$read = Split-ComposerTexts @($given.texts)
$step = Get-EffortLabelStep $read.EffortLabel
"$($read.Model)|$($read.EffortLabel)|$(if ($null -eq $step) { '(없음)' } else { $step })"
"""

_COMPOSER_TEXTS_FUNCTIONS = "Get-EffortLabels,Get-EffortLabelStep,Split-ComposerTexts"


@pytest.mark.parametrize(
    ("texts", "read"),
    [
        (["Opus 5.5", " ", "낮음"], "Opus 5.5|낮음|0"),
        (["Sonnet 5.5", " ", "중간"], "Sonnet 5.5|중간|1"),
        (["Opus 5.5", " ", "엑스트라"], "Opus 5.5|엑스트라|3"),
        (["Opus 5.5", " ", "최대"], "Opus 5.5|최대|4"),  # 버튼 이름의 사용량 덧붙임은 Text 에 없다
        (["Opus 5.5", "엑스트라"], "Opus 5.5|엑스트라|3"),  # 공백 Text 가 없어도 같다
        # 고속 모드가 켜지면 모델과 노력 사이에 `빠름` 이 든다(composer_menu_tree.ps1, 2026-10-16)
        (["Opus 5.5", " ", "빠름", " ", "엑스트라"], "Opus 5.5|엑스트라|3"),
        # 레벨이 아닌 칸은 되돌리지 않는다
        (["Opus 5.5", " ", "Ultracode"], "Opus 5.5|Ultracode|(없음)"),
        (["Opus 5.5", " ", "높음이"], "Opus 5.5|높음이|(없음)"),  # 모르는 이름은 칸이 없다
    ],
)
def test_모델_버튼의_자식_글에서_모델과_노력을_읽는다(texts: list[str], read: str) -> None:
    completed = _call(_COMPOSER_TEXTS_FUNCTIONS, _COMPOSER_TEXTS, {"texts": texts})

    assert completed.returncode == 0, completed.stderr
    assert completed.stdout.strip() == read


@pytest.mark.parametrize(
    "texts",
    [
        ["Opus 5.5"],  # 노력이 없다
        ["Opus 5.5", " "],
        [],
    ],
)
def test_모델_버튼의_자식_글이_둘보다_적으면_멈춘다(texts: list[str]) -> None:
    completed = _call(_COMPOSER_TEXTS_FUNCTIONS, _COMPOSER_TEXTS, {"texts": texts})

    assert completed.returncode != 0
    assert "모델 버튼의 글" in completed.stderr


# 메뉴 항목의 이름은 칸 이름 뒤에 덧붙임이 붙을 수 있다(`Sonnet 5.5 기본값`, `중간 추천`,
# `최대 3.5× 이상 사용량`).
_NAME_SHOWS = '"$(Test-NameShows $given.name $given.label)"'


@pytest.mark.parametrize(
    ("name", "label", "shows"),
    [
        ("엑스트라", "엑스트라", "True"),
        ("중간 추천", "중간", "True"),
        ("최대 3.5× 이상 사용량", "최대", "True"),
        ("Sonnet 5.5 기본값", "Sonnet 5.5", "True"),
        ("높음이", "높음", "False"),  # 이름 뒤에 공백 없이 붙은 글은 다른 이름이다
        ("Opus 5.5", "Opus 5", "False"),
        ("opus 5.5", "Opus 5.5", "False"),  # 대소문자를 가린다
    ],
)
def test_메뉴_항목은_이름이_같거나_이름_뒤에_공백이_오면_그_칸이다(
    name: str, label: str, shows: str
) -> None:
    completed = _call("Test-NameShows", _NAME_SHOWS, {"name": name, "label": label})

    assert completed.returncode == 0, completed.stderr
    assert completed.stdout.strip() == shows


# 접근성 패턴 호출을 제한 시간에 끊는다. 가짜 요소의 GetCurrentPattern 이 멈춘 호출을 흉내 낸다.
# 멈춘 호출의 스레드 잡을 지우면(Remove-Job -Force) 그 호출이 끝날 때까지 기다려 제한 시간이 걸리지
# 않았다(PR 직전 버그·성능 리뷰). 스레드 잡은 패턴 식별자를 형식 이름으로 찾는다. 윈도에는 그
# 어셈블리가 있고, CI 의 리눅스 pwsh 에는 없어(`Cannot find path ... UIAutomationClient.dll`) 같은
# 이름의 대역 형식을 정의한다. 시험이 보는 것은 시간이지 패턴이 아니다. 멈춘 호출은 자는 대신
# 풀어 주기를 기다리고, 본문이 시간을 잰 뒤 풀어 준다. 남은 스레드는 pwsh 가 끝날 때도 기다리므로
# 멈춘 호출을 길게 두어도 서버를 닫는 시간이 늘지 않게 하려는 것이다.
_PATTERN_TIMED = r"""
if (-not ('System.Windows.Automation.ExpandCollapsePattern' -as [type])) {
    try { Add-Type -AssemblyName UIAutomationClient -ErrorAction Stop } catch { }
}
if (-not ('System.Windows.Automation.ExpandCollapsePattern' -as [type])) {
    Add-Type -TypeDefinition @'
namespace System.Windows.Automation {
    public class ExpandCollapsePattern { public static object Pattern = null; }
}
'@
}
if (-not ('OpenSessionFakeElement' -as [type])) {
    Add-Type -TypeDefinition @'
using System.Threading;
public class OpenSessionFakePattern { public void Expand() {} }
public class OpenSessionFakeElement {
    public int DelayMs;
    public ManualResetEventSlim Released = new ManualResetEventSlim(false);
    public object GetCurrentPattern(object pattern) {
        Released.Wait(DelayMs);
        return new OpenSessionFakePattern();
    }
}
'@
}
$element = New-Object OpenSessionFakeElement
$element.DelayMs = [int]$given.delay_ms
$watch = [System.Diagnostics.Stopwatch]::StartNew()
$got = Invoke-PatternTimed $element 'expand' ([int]$given.limit_s)
$elapsed = $watch.ElapsedMilliseconds
$element.Released.Set()
"$got|$elapsed|$([int]$script:HungCalls)"
"""


# 제한 안에 끝나야 할 호출에는 제한을 넉넉히 준다. 지연 0 의 호출이 1초 제한으로는 부하에서
# `expand-hung` 으로 빨갰다(대기열 306, ADR 0035 의 2026-10-19 이력 "패턴 호출 시험은 제한 안에
# 끝나야 할 사례에 넉넉한 제한을 준다"). 제한을 일부러 넘기는 호출은 제한을 짧게 두고, 멈춘 호출이
# 끝날 때까지 기다린 판과 걸린 시간이 갈리게 멈춘 호출을 길게 둔다. 그 상한은 함수의 기본 제한(8초)
# 보다 짧아, 받은 제한을 버리고 기본값으로 기다린 판도 빨갛다.
@pytest.mark.parametrize(
    ("delay_ms", "limit_s", "got", "hung", "within_ms"),
    [
        (0, 30, "ok", 0, 30_000),
        (20_000, 1, "expand-hung", 1, 6_000),  # 제한 1초를 넘겨 멈춘 호출. 20초를 기다리지 않는다
    ],
)
def test_패턴_호출은_제한_시간에_돌아오고_멈춘_호출을_센다(
    delay_ms: int, limit_s: int, got: str, hung: int, within_ms: int
) -> None:
    completed = _call(
        "Invoke-PatternTimed", _PATTERN_TIMED, {"delay_ms": delay_ms, "limit_s": limit_s}
    )

    assert completed.returncode == 0, completed.stderr
    result, elapsed, counted = completed.stdout.strip().split("|")
    assert result == got
    assert int(elapsed) < within_ms
    assert int(counted) == hung


# 모르는 동작 이름은 아무것도 부르지 않고 `ok` 로 끝나므로, 이름마다 무엇을 불렀는지를 본다.
_PATTERN_CALLS = r"""
try { Add-Type -AssemblyName UIAutomationClient -ErrorAction Stop } catch { }
foreach ($name in 'ExpandCollapsePattern', 'SelectionItemPattern', 'InvokePattern',
    'TogglePattern') {
    if (-not ("System.Windows.Automation.$name" -as [type])) {
        $body = "public class $name { public static object Pattern = null; }"
        Add-Type -TypeDefinition "namespace System.Windows.Automation { $body }"
    }
}
if (-not ('OpenSessionCalledElement' -as [type])) {
    Add-Type -TypeDefinition @'
public class OpenSessionCalledPattern {
    public OpenSessionCalledElement Owner;
    public void Expand() { Owner.Called += "Expand"; }
    public void Collapse() { Owner.Called += "Collapse"; }
    public void Select() { Owner.Called += "Select"; }
    public void Invoke() { Owner.Called += "Invoke"; }
    public void Toggle() { Owner.Called += "Toggle"; }
}
public class OpenSessionCalledElement {
    public string Called = "";
    public object GetCurrentPattern(object pattern) {
        return new OpenSessionCalledPattern { Owner = this };
    }
}
'@
}
$element = New-Object OpenSessionCalledElement
"$(Invoke-PatternTimed $element $given.action 30)|$($element.Called)"
"""


@pytest.mark.parametrize("action", ["expand", "collapse", "select", "invoke", "toggle"])
def test_동작_이름대로_요소의_함수를_부른다(action: str) -> None:
    completed = _call("Invoke-PatternTimed", _PATTERN_CALLS, {"action": action})

    assert completed.returncode == 0, completed.stderr
    called = completed.stdout.strip()
    assert called == f"ok|{action.capitalize()}", f"부른 것이 다르다: {called}"


# 고르기 전의 값(Read-DraftDefaults 가 돌려주는 모양)을 받아 쓰는 순수 함수들.
_DRAFT = """
$step = if ($null -eq $given.step) { $null } else { [int]$given.step }
$draft = [pscustomobject]@{ Model = $given.model; EffortStep = $step; EffortLabel = '' }
"""

_REPAIR_HINT = _DRAFT + "Get-RepairHint $draft\n"

_DRAFT_CHANGED = (
    _DRAFT
    + """
$pick = [pscustomobject]@{ Model = $given.pick_model; Effort = ''; Step = [int]$given.pick_step }
"$(Test-DraftChanged $draft $pick)"
"""
)


@pytest.mark.parametrize(
    ("model", "step", "pick_model", "pick_step", "changed"),
    [
        ("Opus 5.5", 3, "Opus 5.5", 3, "False"),  # 같으면 되돌릴 것이 없다
        ("Opus 5.5", 3, "Sonnet 5.5", 3, "True"),
        ("Opus 5.5", 3, "Opus 5.5", 2, "True"),
        ("Opus 5.5", None, "Opus 5.5", 3, "True"),  # 원래 노력이 목록 밖이면 고른 칸과 다르다
    ],
)
def test_고른_값이_원래_값과_다를_때만_기본값이_바뀐_것으로_친다(
    model: str, step: int | None, pick_model: str, pick_step: int, changed: str
) -> None:
    given: dict[str, object] = {
        "model": model,
        "step": step,
        "pick_model": pick_model,
        "pick_step": pick_step,
    }
    completed = _call("Test-DraftChanged", _DRAFT_CHANGED, given)

    assert completed.returncode == 0, completed.stderr
    assert completed.stdout.strip() == changed


def test_복구_안내는_원래_값으로_돌리는_명령이다() -> None:
    completed = _call(
        "Get-EffortSteps,Get-RepairHint", _REPAIR_HINT, {"model": "Opus 5.5", "step": 3}
    )

    assert completed.returncode == 0, completed.stderr
    assert completed.stdout.strip() == (
        "친다: pwsh -NoProfile -File tools/open_session.ps1 -Action defaults"
        " -Model 'Opus 5.5' -Effort xhigh"
    )


# 보내기 전에 멈춘 길(`held=`, 고르기·보내기·제출 확인의 실패)이 함께 쓰는 복구 줄. 고르기 전에
# 멈췄으면 $draft 가 없다.
_PENDING_RESTORE = """
$draft = $null
if ($null -ne $given.model) {
    $draft = [pscustomobject]@{ Model = $given.model; EffortStep = [int]$given.step }
}
$pick = [pscustomobject]@{ Model = $given.pick_model; Effort = ''; Step = [int]$given.pick_step }
$line = Get-PendingRestoreLine $draft $pick
if ($null -eq $line) { '(없음)' } else { $line }
"""

_PENDING_RESTORE_FUNCTIONS = (
    "Get-EffortSteps,Get-RepairHint,Test-DraftChanged,Get-PendingRestoreLine"
)


@pytest.mark.parametrize(
    ("model", "pick_model"),
    [
        (None, "Sonnet 5.5"),  # 원래 값을 읽기 전에 멈췄다
        ("Sonnet 5.5", "Sonnet 5.5"),  # 고른 값이 원래 값과 같다
    ],
)
def test_보내기_전에_멈춰도_기본값이_그대로면_복구를_남기지_않는다(
    model: str | None, pick_model: str
) -> None:
    given: dict[str, object] = {"model": model, "step": 3, "pick_model": pick_model, "pick_step": 3}
    completed = _call(_PENDING_RESTORE_FUNCTIONS, _PENDING_RESTORE, given)

    assert completed.returncode == 0, completed.stderr
    assert completed.stdout.strip() == "(없음)"


def test_보내기_전에_멈추면_바뀐_기본값을_되돌리는_명령을_남긴다() -> None:
    given: dict[str, object] = {
        "model": "Opus 5.5",
        "step": 3,
        "pick_model": "Sonnet 5.5",
        "pick_step": 2,
    }
    completed = _call(_PENDING_RESTORE_FUNCTIONS, _PENDING_RESTORE, given)

    assert completed.returncode == 0, completed.stderr
    assert completed.stdout.strip() == (
        "restore=필요: 새 세션 화면의 기본값이 바뀌었을 수 있다. 사람이 보낸 뒤"
        " 친다: pwsh -NoProfile -File tools/open_session.ps1 -Action defaults"
        " -Model 'Opus 5.5' -Effort xhigh"
    )


def test_원래_노력이_목록_밖이면_복구_안내는_화면에서_고르라고_한다() -> None:
    completed = _call(
        "Get-EffortSteps,Get-RepairHint", _REPAIR_HINT, {"model": "Opus 5.5", "step": None}
    )

    assert completed.returncode == 0, completed.stderr
    assert "-Effort" not in completed.stdout
    assert "새 세션 화면에서 모델을 'Opus 5.5' 로" in completed.stdout


# 쏘기 전의 스냅숏, 화면 확인, 입력창 찾기, 제출 확인이 모두 이 비교로 지시문을 알아본다. 앱은
# 딥링크로 온 슬래시 명령의 첫 `/` 를 전각 `／`(U+FF0F)로 바꿔 넣는다. 문화권 비교는 둘을 같게 보지
# 않아, 고치기 전에는 그 화면을 끝내 못 찾았다(PR #50).
_NORMALIZE_SLASH = """
"[$(Normalize-Slash $given.text)]"
"""

_TEST_NEEDLE = """
"$(Test-Needle $given.text $given.needle)"
"""

# 지시문 첫 줄의 앞 24자(`Send-Prompt` 의 needle). 프롬프트 파일에서 온 글이라 슬래시가 반각이다.
NEEDLE = "/implement .scratch/x/is"


@pytest.mark.parametrize(
    ("text", "restored"),
    [
        ("／implement .scratch/x", "/implement .scratch/x"),
        ("x ／implement", "x ／implement"),  # 앱이 바꾸는 것은 첫 글자뿐이다
    ],
)
def test_첫_글자의_전각_슬래시만_반각으로_되돌린다(text: str, restored: str) -> None:
    completed = _call("Normalize-Slash", _NORMALIZE_SLASH, {"text": text})

    assert completed.returncode == 0, completed.stderr
    assert completed.stdout.strip() == f"[{restored}]"


@pytest.mark.parametrize(
    ("text", "found"),
    [
        ("/implement .scratch/x/issues/01-y.md", "True"),
        ("／implement .scratch/x/issues/01-y.md", "True"),  # 앱이 바꿔 넣은 화면
        (None, "False"),  # 이름이 없는 요소
        ("/implement .scratch", "False"),  # 첫 줄의 앞부분만 있다
        ("다음 작업: /implement .scratch/x/issues", "False"),  # 줄 가운데의 같은 글
    ],
)
def test_화면의_글이_지시문_첫_줄로_시작할_때만_그_화면으로_친다(
    text: str | None, found: str
) -> None:
    completed = _call("Normalize-Slash,Test-Needle", _TEST_NEEDLE, {"text": text, "needle": NEEDLE})

    assert completed.returncode == 0, completed.stderr
    assert completed.stdout.strip() == found


_PROMPT_KEPT = """
"$(Test-PromptKept $given.before $given.after $given.needle)"
"""

_PROMPT = NEEDLE + "sues/01-y.md\n\n브랜치: chore/a\n모델: Opus 5.6 / high"


@pytest.mark.parametrize(
    ("before", "after", "kept"),
    [
        (_PROMPT, _PROMPT, "True"),
        ("／" + _PROMPT[1:], "／" + _PROMPT[1:], "True"),  # 앱이 첫 `/` 를 전각으로 바꿔 넣은 글
        (_PROMPT, _PROMPT.replace("chore/a", "chore/b"), "False"),  # 첫 24자는 같다
        (_PROMPT, _PROMPT + "o", "False"),  # 끝에 글자가 더해졌다
        (_PROMPT, _PROMPT.replace("Opus", "opus"), "False"),
        (_PROMPT, _PROMPT + "\u200b", "False"),  # 눈에 보이지 않는 글자
        (_PROMPT, "", "False"),
        ("", "", "False"),  # 두 번 다 읽지 못했다
        ("다른 글", "다른 글", "False"),  # 견주기 전에 이미 다른 글이었다
    ],
)
def test_지시문은_글_전체가_그대로일_때만_그대로라고_본다(
    before: str, after: str, kept: str
) -> None:
    given: dict[str, object] = {"before": before, "after": after, "needle": NEEDLE}
    completed = _call("Normalize-Slash,Test-Needle,Test-PromptKept", _PROMPT_KEPT, given)

    assert completed.returncode == 0, completed.stderr
    answer = completed.stdout.strip()
    assert answer == kept, f"지시문 판정이 다르다: {answer}"


def test_보내기는_메뉴를_만질_때마다_처음_읽어_둔_지시문과_견준다() -> None:
    text = _send_prompt_text()
    remember = "$kept = "
    compare = "if (-not (Test-PromptKept $kept (Get-EditValue $box) $needle)) { throw "
    touches = [
        "Read-ShownFolders $win $box",
        "Repair-ShownFolder $win $box",
        "Set-ComposerModel $win $box",
    ]

    # 도중에 다시 읽으면 그 전에 바뀐 글이 새 기준이 되어 통과한다
    reads = text.count(remember)
    assert reads == 1, f"기준 글을 읽는 곳의 수가 다르다: {reads}"
    at = [text.index(remember + "Get-EditValue $box"), *(text.index(touch) for touch in touches)]
    assert at == sorted(at)
    for touch, start, end in zip(touches, at[1:], [*at[2:], len(text)], strict=True):
        name = touch.split()[0]
        assert compare in text[start:end], f"메뉴를 만진 뒤 견주지 않는다: {name}"


# 첫 줄의 스킬 명령을 스킬 파일을 읽으라는 한 줄로 옮긴다. 딥링크의 슬래시 명령은 앱이 전각으로 바꿔
# 명령이 되지 못한다. 옮기지 못한 줄은 그대로 두고, 쏜 뒤 `held=` 가 받는다.
_START_LINE = """
Convert-StartLine $given.line $given.root
"""


@pytest.fixture
def skills_root(tmp_path: Path) -> Path:
    """스킬 둘이 있는 저장소. `.claude/skills/` 밖의 SKILL.md 도 하나 둔다."""
    for skill in (".claude/skills/implement", ".claude/skills/retro", "docs"):
        (tmp_path / skill).mkdir(parents=True)
        (tmp_path / skill / "SKILL.md").write_text("# x\n", encoding="utf-8")
    return tmp_path


def _start_line(line: str, root: str) -> str:
    completed = _call("Convert-StartLine", _START_LINE, {"line": line, "root": root})
    assert completed.returncode == 0, completed.stderr
    # 끝의 공백까지 본다. 인자가 없는 줄은 '인자:' 로 끝난다.
    return completed.stdout.rstrip("\n")


@pytest.mark.parametrize(
    ("line", "skill", "args"),
    [
        ("/implement .scratch/x/issues/01-y.md", "implement", "인자: .scratch/x/issues/01-y.md"),
        ("/retro", "retro", "인자:"),
    ],
)
def test_첫_줄의_스킬_명령은_그_스킬_파일을_읽으라는_한_줄로_옮긴다(
    skills_root: Path, line: str, skill: str, args: str
) -> None:
    converted = _start_line(line, str(skills_root))

    assert converted.startswith(f".claude/skills/{skill}/SKILL.md 를 읽어 그대로 따른다.")
    assert f"`{skills_root}`" in converted
    assert converted.endswith(args)


@pytest.mark.parametrize(
    ("line", "has_root"),
    [
        pytest.param("/to-spec x", True, id="스킬_파일이_없다"),
        # 대소문자를 가리지 않는 파일 시스템(윈도)에서도 옮기지 않는다
        pytest.param("/Implement x", True, id="이름은_소문자_kebab"),
        pytest.param("/../../docs x", True, id="스킬_폴더_밖을_가리킨다"),
        pytest.param("/implement x", False, id="연_저장소를_모른다"),
    ],
)
def test_이_저장소의_스킬_파일을_가리킬_수_없는_첫_줄은_그대로_둔다(
    skills_root: Path, line: str, *, has_root: bool
) -> None:
    assert _start_line(line, str(skills_root) if has_root else "") == line


def test_옮긴_첫_줄을_받는_세션의_훅이_알아보고_작업_폴더를_가른다(skills_root: Path) -> None:
    """문구의 원천은 이 스크립트이고 훅(`hook_prompt_directive`)은 그것을 글자로 파싱한다.

    고정 머리 뒤만 갈리면 훅이 막지만(fail-closed), 머리까지 바뀌면 조용히 지나가므로 한 체크아웃
    안의 두 문구 대조는 여기서 잡는다(체크아웃 사이는 못 잡는다).
    """
    first = _start_line("/implement .scratch/x/issues/01-y.md", str(skills_root))
    prompt = f"{first}\n\n{DIRECTIVE.format(model='')}"

    assert block_reason_for(prompt, str(skills_root)) is None
    assert block_reason_for(prompt, str(skills_root / "elsewhere")) is not None


# 새 세션이 첫 턴에 스스로 이름을 붙일 때까지 사이드바 행을 기다린다. 스킬은 `-TimeoutSec 90` 을
# 넘기는데, 행을 찾는 함수의 10초가 그 값을 덮고 있었다(PR #60). 앱의 접근성 트리 대신 가짜를 준다.
# UIAutomation 타입은 ubuntu 러너에 없고 윈도의 pwsh 에도 `Add-Type` 전에는 없어
# (.scratch/harness/probes/quit_marker_real_app.ps1), 조건을 만드는 `New-Object` 를 같은 이름의
# 함수로 가리고 `$Auto`·`$Types`·`$Scope` 의 정적 멤버를 클래스로 흉내 낸다. 가짜 요소의 나무는 앱
# 19.39161.7 의 모양이다(.scratch/harness/probes/sidebar_row_menu.ps1). 메인 화면의 제목 줄
# (`header`)이 앞에 있고 거기에도 `<제목> 추가 옵션` 버튼이 있다. 사이드바는 세션마다 이름 없는 묶음
# 하나이고 그 안에 링크(`<제목> <상태>`)와 옵션 버튼이 있다. `rows` 의 원소는 [제목, 상태]이고, 셋째
# 칸이 참이면 옵션 버튼이 묶음 하나 더 안쪽에 있다. 이름이 `사이드바` 인 묶음은 둘이고 앞의 것에는
# 행이 없다. 사이드바 끝의 `#1` 묶음(옵션 버튼의 이름은 `header` 를 따른다)은 실제 앱에서 보지
# 못했고, 이름이 다른 링크를 행으로 치지 않는지 보려고 두었다. `pr` 은 대화 화면(`활동 패널`)에
# 보이는 PR 의 제목이다. 그 줄도 링크와 옵션 버튼이 나란하다.
_SIDEBAR = """
class FakeUia {
    static [string] $NameProperty = 'Name'
    static [string] $ControlTypeProperty = 'Kind'
    static [string] $Button = 'Button'
    static [string] $Hyperlink = 'Hyperlink'
    static [string] $MenuItem = 'MenuItem'
    static [string] $Descendants = 'Descendants'
    static [string] $Children = 'Children'
}
class FakeElement {
    [string] $Kind; [string] $Name; [object[]] $Kids
    [int] $Drawn; [object] $Parent; [object] $Current
    FakeElement([string] $kind, [string] $name, [object[]] $kids) {
        $this.Kind = $kind; $this.Name = $name; $this.Kids = $kids; $this.Current = $this
        $this.Drawn = [int]$global:drawn
        foreach ($kid in $kids) { $kid.Parent = $this }
    }
    [bool] Fits([object] $condition) {
        foreach ($one in $condition.All) {
            if ($this.($one.Property) -cne $one.Value) { return $false }
        }
        return $true
    }
    [object[]] FindAll([string] $scope, [object] $condition) {
        $found = @(foreach ($kid in $this.Kids) {
                if ($kid.Fits($condition)) { $kid }
                if ($scope -eq 'Descendants') { $kid.FindAll($scope, $condition) }
            })
        return $found
    }
    [object] FindFirst([string] $scope, [object] $condition) {
        return ($this.FindAll($scope, $condition) | Select-Object -First 1)
    }
}
$Auto = $Types = $Scope = [FakeUia]
$Walker = [pscustomobject]@{}
$Walker | Add-Member -MemberType ScriptMethod -Name GetParent -Value { param($el) $el.Parent }
function New-Object {
    param([string] $TypeName, [object[]] $ArgumentList)
    if ($TypeName -like '*.AndCondition') { return [pscustomobject]@{ All = @($ArgumentList.All) } }
    $one = [pscustomobject]@{ Property = $ArgumentList[0]; Value = $ArgumentList[1] }
    [pscustomobject]@{ All = @($one) }
}
function New-Options([string] $title) { [FakeElement]::new('Button', "$title 추가 옵션", @()) }
function New-Window([object[]] $rows) {
    $bar = [FakeElement]::new('ToolBar', '세션 도구', @((New-Options $given.header)))
    $groups = @(foreach ($row in $rows) {
            $link = [FakeElement]::new('Hyperlink', "$($row[0]) $($row[1])".Trim(), @())
            $options = New-Options $row[0]
            if ($row[2]) { $options = [FakeElement]::new('Group', '', @($options)) }
            [FakeElement]::new('Group', '', @($link, $options))
        })
    $other = [FakeElement]::new('Hyperlink', '#1', @())
    $groups += [FakeElement]::new('Group', '', @((New-Options $given.header), $other))
    $empty = [FakeElement]::new('Group', '사이드바', @())
    $list = [FakeElement]::new('Group', '탐색', $groups)
    $sidebar = [FakeElement]::new('Group', '사이드바', @($list))
    $pr = @(if ($given.pr) {
            $link = [FakeElement]::new('Hyperlink', $given.pr, @())
            [FakeElement]::new('ListItem', '', @($link, (New-Options $given.pr)))
        })
    $activity = [FakeElement]::new('Group', '활동 패널', $pr)
    [FakeElement]::new('Window', '', @($bar, $empty, $sidebar, $activity))
}
"""

TITLE = "feature/01-y"

# 이 제목의 행이 아닌 것. 인계한 세션은 이 제목으로 시작하고, 다른 세션은 이 제목으로 끝난다.
OTHER_ROWS = [[f"{TITLE} (인계함)", "읽지 않은 응답"], [f"chore/{TITLE}", "실행 중"]]

# 창은 `shows_at` 번째 탐색부터 `rows` 를, 그 전에는 `rows_before` 를 보인다. `stale` 이면
# 사이드바의 첫 행을 처음 읽을 때 한 번, 앱이 그 사이 다시 그린 것처럼 오류를 낸다.
_FOCUS = (
    _SIDEBAR
    + """
$global:stale = $given.stale
$Walker | Add-Member -Force -MemberType ScriptMethod -Name GetParent -Value {
    param($el)
    if ($global:stale -and $el.Parent.Kind -eq 'Group') { $global:stale = $false; throw '무효다' }
    $el.Parent
}
$win = [pscustomobject]@{ Polls = 0 }
$win | Add-Member -MemberType ScriptMethod -Name FindAll -Value {
    param($scope, $condition)
    $this.Polls++
    # @() 가 없으면 행이 하나일 때 바깥 배열이 풀려 [제목, 상태] 가 행 둘로 읽힌다.
    $rows = @(if ($this.Polls -ge $given.shows_at) { $given.rows } else { $given.rows_before })
    (New-Window $rows).FindAll($scope, $condition)
}
function Get-ClaudeWindow { $win }
function Invoke-PatternTimed($el, [string] $action) {
    $global:pressed = "$action $($el.Kind) $($el.Name)"
    $given.invoke
}
$Title = $given.title
$TimeoutSec = $given.timeout
$watch = [Diagnostics.Stopwatch]::StartNew()
try { Focus-Session } catch { "error=$($_.Exception.Message)" }
"pressed=$global:pressed"
"waited=$($watch.Elapsed.TotalSeconds)"
"""
)

_FOCUS_FUNCTIONS = "Wait-For,Find-SessionRow,Use-Pattern,Show-SessionRow,Focus-Session"


def _focus(**given: object) -> dict[str, str]:
    app: dict[str, object] = {
        "title": TITLE,
        "header": TITLE,
        "pr": None,
        "timeout": 5,
        "shows_at": 1,
        "rows_before": [],
        "stale": False,
        "invoke": "ok",
    }
    completed = _call(_FOCUS_FUNCTIONS, _FOCUS, {**app, **given})
    assert completed.returncode == 0, completed.stderr
    lines = completed.stdout.strip().splitlines()
    return {key: value for key, _, value in (line.partition("=") for line in lines)}


def test_focus_는_스킬이_넘긴_시간만큼_행을_기다린다() -> None:
    shown = _focus(timeout=1, rows=OTHER_ROWS)

    assert shown.get("error") == f"1초 안에 사이드바 행 '{TITLE}' 을(를) 찾지 못했다.", shown
    assert float(shown["waited"]) < 9, shown  # 다른 자리의 제한 10초가 아니다
    assert shown["pressed"] == ""


@pytest.mark.parametrize(
    ("row", "link"),
    [
        pytest.param([TITLE, "실행 중 병합됨"], f"{TITLE} 실행 중 병합됨", id="상태가_붙었다"),
        pytest.param([TITLE, ""], TITLE, id="상태가_없다"),
        pytest.param([TITLE, "실행 중", True], f"{TITLE} 실행 중", id="옵션_버튼이_더_안쪽에_있다"),
    ],
)
def test_focus_는_제목이_맞는_행이_나타나면_그_행의_링크를_누른다(
    row: list[object], link: str
) -> None:
    shown = _focus(shows_at=2, rows_before=OTHER_ROWS, rows=[*OTHER_ROWS, row])

    assert "error" not in shown, f"행을 찾지 못했다: {shown}"
    assert shown["focus"].endswith(" via invoke")
    assert shown["pressed"] == f"invoke Hyperlink {link}"


# 인계를 거듭하면 `<브랜치> (인계함)` 인 세션이 쌓인다(2026-12-24 에 셋이 함께 있었다).
def test_제목이_같은_행이_여럿이면_도는_세션을_고른다() -> None:
    shown = _focus(
        rows=[[TITLE, "읽지 않은 응답 열림"], [TITLE, "실행 중"], [TITLE, "읽지 않은 응답"]]
    )

    assert shown["pressed"] == f"invoke Hyperlink {TITLE} 실행 중", f"다른 행을 눌렀다: {shown}"


@pytest.mark.parametrize(
    ("states", "running"),
    [
        pytest.param(["읽지 않은 응답", "읽지 않은 응답"], 0, id="도는_것이_없다"),
        pytest.param(["실행 중", "읽지 않은 응답", "실행 중 열림"], 2, id="도는_것이_둘이다"),
    ],
)
def test_제목이_같은_행을_하나로_가르지_못하면_고르지_않고_알린다(
    states: list[str], running: int
) -> None:
    shown = _focus(timeout=1, rows=[[TITLE, state] for state in states])

    assert shown["pressed"] == "", f"가르지 못했는데 눌렀다: {shown['pressed']}"
    assert shown.get("error") == (
        f"사이드바에 제목이 '{TITLE}'인 세션이 {len(states)}개이고 도는 세션이 {running}개라 "
        "어느 것인지 가를 수 없다."
    ), f"까닭이 다르다: {shown}"


# 새 세션은 첫 턴에 스스로 이름을 붙인다. 그 전에는 제목이 같은 쉬는 세션들만 보일 수 있다.
def test_focus_는_행을_하나로_가르지_못하는_동안에도_제한까지_기다린다() -> None:
    idle = [[TITLE, "읽지 않은 응답"], [TITLE, ""]]

    shown = _focus(shows_at=3, rows_before=idle, rows=[*idle, [TITLE, "실행 중"]])

    assert shown["pressed"] == f"invoke Hyperlink {TITLE} 실행 중", f"기다리지 않았다: {shown}"


# `Find-SessionRow` 의 주석이 적은 "못 보는 것"을 그대로 고정한다. 바라는 동작이 아니라 지금의
# 한계다.
def test_focus_는_새_세션이_이름을_붙이기_전이면_제목이_같은_쉬는_세션을_누른다() -> None:
    idle = [TITLE, "읽지 않은 응답"]

    shown = _focus(shows_at=2, rows_before=[idle], rows=[idle, [TITLE, "실행 중"]])

    assert shown["pressed"] == f"invoke Hyperlink {' '.join(idle)}", f"한계가 달라졌다: {shown}"


# 앱이 사이드바를 다시 그리는 사이에는 행 하나만 읽지 못할 수 있다. 읽은 것만으로 고르면 여럿인 것을
# 하나로 보고 다른 세션을 누른다. 읽지 못하는 첫 행이 도는 세션이다.
def test_행을_읽다_오류가_나면_읽은_것만으로_고르지_않고_다시_찾는다() -> None:
    shown = _focus(stale=True, rows=[[TITLE, "실행 중"], [TITLE, "읽지 않은 응답"]])

    assert shown["pressed"] == f"invoke Hyperlink {TITLE} 실행 중", f"다른 행을 눌렀다: {shown}"


# 대화 화면의 PR 줄은 세션의 행과 모양이 같다. 세션의 제목이 그 PR 제목과 글자까지 같을 때 본다.
def test_focus_는_제목이_같은_PR_링크만_보이면_누르지_않고_행을_기다린다() -> None:
    shown = _focus(timeout=1, rows=OTHER_ROWS, pr=TITLE)

    assert shown["pressed"] == "", f"PR 링크를 눌렀다: {shown['pressed']}"
    assert shown.get("error") == f"1초 안에 사이드바 행 '{TITLE}' 을(를) 찾지 못했다.", shown


def test_제목이_같은_PR_링크가_함께_보여도_쉬는_세션의_행을_고른다() -> None:
    shown = _focus(timeout=1, rows=[[TITLE, "읽지 않은 응답"]], pr=TITLE)

    assert shown["pressed"] == f"invoke Hyperlink {TITLE} 읽지 않은 응답", (
        f"PR 링크를 행으로 셌다: {shown}"
    )


_ROW_HUNG = f"사이드바 행 '{TITLE}': invoke 가 듣지 않았다(invoke-hung)."


def test_focus_는_행을_누르지_못하면_까닭을_알리고_멈춘다() -> None:
    shown = _focus(rows=[[TITLE, "실행 중"]], invoke="invoke-hung")

    assert shown.get("error") == _ROW_HUNG, f"누르지 못한 것을 알리지 않았다: {shown}"


# `split` 은 앞에 있는 창으로 키를 보내지 않는다. 메뉴가 없을 때 보낸 Esc 는 앞에 있는 세션에 들어가
# 도는 턴을 끊을 수 있고(대기열 open-session-split-interrupts-new-session), 메뉴에는 `보관`과
# `삭제`도 있어 Enter 도 위험하다. 메뉴는 패턴으로 펼치고 접으며, 펼쳐졌는지는 그 메뉴를 여는 옵션
# 버튼의 펼침 상태로 본다. 가짜 앱은 열린 메뉴의 층(0 없음, 1 행 메뉴, 2 하위 메뉴까지)을 센다.
# `rows` 는 사이드바의 행, `rows_later` 는 메뉴를 한 번 연 뒤의 행(`None` 이면 그대로다), `opens` 는
# 옵션 버튼과 '다음에서 열기'를 펼친 뒤의 층(0이면 사람이 닫았다), `expand` 는 옵션 버튼을 펼친
# 결과, `split_item` 은 '분할 보기'가 보이는지, `split_invoke` 는 그것을 누른 결과, `collapses` 는
# 접기가 듣는지, `readable` 은 버튼의 상태를 읽을 수 있는지, `looks_closed` 는 메뉴가 열렸는데도
# 버튼이 `Collapsed` 로 읽히는지, `redraws` 는 펼친 뒤 앱이 사이드바를 다시 그려 앞서 잡은 요소가
# 무효가 되는지, `invoke` 는 붙이지 못한 뒤 행의 링크를 누른 결과다. `keys=` 는 앞에 있는 창으로
# 보낸 키, `opened_at=` 은 옵션 버튼을 펼칠 때마다의 층이다(0이 아니면 열린 메뉴 위에서 또 펼쳤다).
_SPLIT = (
    _SIDEBAR
    + """
$global:drawn = 0
$global:depth = 0
$global:searches = 0
$global:collapses = 0
$global:keys = @()
$global:opened = @()
$global:pressed = ''
$global:window = New-Window $given.rows
$win = [pscustomobject]@{}
$win | Add-Member -MemberType ScriptMethod -Name FindAll -Value {
    param($scope, $condition) $global:window.FindAll($scope, $condition)
}
function Get-ClaudeWindow { $win }
function Start-Sleep { }
function Wait-For([scriptblock] $probe, [string] $what, [int] $Seconds) {
    if ($what -like '사이드바 행*') { $global:searches++ }
    $found = & $probe
    if ($found) { return $found }
    throw "찾지 못했다: $what"
}
function Find-ByName($win, [string[]] $names, $type) {
    if ($names -contains '다음에서 열기' -and $global:depth -ge 1) { return 'open-in' }
    $shown = $global:depth -ge 2 -and $given.split_item
    if ($names -contains '분할 보기' -and $shown) { return 'split' }
    return $null
}
function Get-ExpandState($el) {
    if (-not $given.readable -or $el.Drawn -ne $global:drawn) { throw '요소가 무효다' }
    if ($global:depth -gt 0 -and -not $given.looks_closed) { 'Expanded' } else { 'Collapsed' }
}
function Invoke-PatternTimed($el, [string] $action) {
    if ("$el $action" -eq 'open-in expand') { $global:depth = $given.opens[1]; return 'ok' }
    if ("$el $action" -eq 'split invoke') {
        if ($given.split_invoke -eq 'ok') { $global:depth = 0 }
        return $given.split_invoke
    }
    if ($el.Drawn -ne $global:drawn) { return "$action-error: 요소가 무효다" }
    switch ("$($el.Kind) $action") {
        'Button expand' {
            $global:opened += $global:depth
            if ($given.expand -ne 'ok') { return $given.expand }
            if ($given.redraws) { $global:drawn++; $global:window = New-Window $given.rows }
            if ($null -ne $given.rows_later) { $global:window = New-Window $given.rows_later }
            $global:depth = $given.opens[0]
            return 'ok'
        }
        'Button collapse' {
            $global:collapses++
            if ($given.collapses) { $global:depth = 0 }
            return 'ok'
        }
        'Hyperlink invoke' { $global:pressed = $el.Name; return $given.invoke }
    }
    throw "가짜가 모르는 호출: $action $($el.Kind)"
}
function Send-Key([string] $key) { $global:keys += $key }
function Press-Element($el) { Send-Key '{ENTER}' }
$Title = $given.title
try { Split-Session } catch { "error=$($_.Exception.Message)" }
"keys=$($global:keys -join ',')"
"left=$global:depth"
"searches=$global:searches"
"opened_at=$($global:opened -join ',')"
"collapses=$global:collapses"
"pressed=$global:pressed"
"""
)

_SPLIT_FUNCTIONS = (
    "Find-SessionRow,Use-Pattern,Show-SessionRow,Close-ButtonMenu,Close-RowMenu,Split-Session"
)

ROW = [TITLE, "실행 중"]


def _split(**given: object) -> dict[str, str]:
    app: dict[str, object] = {
        "title": TITLE,
        "header": TITLE,
        "pr": None,
        "rows": [*OTHER_ROWS, ROW],
        "rows_later": None,
        "opens": [1, 2],
        "expand": "ok",
        "split_item": False,
        "split_invoke": "ok",
        "collapses": True,
        "readable": True,
        "looks_closed": False,
        "redraws": False,
        "invoke": "ok",
    }
    completed = _call(_SPLIT_FUNCTIONS, _SPLIT, {**app, **given})
    assert completed.returncode == 0, completed.stderr
    lines = completed.stdout.strip().splitlines()
    return {key: value for key, _, value in (line.partition("=") for line in lines)}


_NO_ROW = f"찾지 못했다: 사이드바 행 '{TITLE}'"
_NO_OPEN_IN = "찾지 못했다: '다음에서 열기' 메뉴"
_NO_SPLIT_ITEM = "찾지 못했다: '분할 보기' 메뉴"
_EXPAND_HUNG = "사이드바 행의 옵션 메뉴: expand 가 듣지 않았다(expand-hung)."
_SPLIT_HUNG = "'분할 보기': invoke 가 듣지 않았다(invoke-hung)."


@pytest.mark.parametrize(
    ("given", "opened_at", "failure"),
    [
        pytest.param({"rows": OTHER_ROWS}, "", _NO_ROW, id="행을_못_찾아_메뉴를_연_적이_없다"),
        pytest.param(
            {"rows": OTHER_ROWS, "pr": TITLE}, "", _NO_ROW, id="제목이_같은_PR_링크만_있다"
        ),
        pytest.param({"expand": "expand-hung"}, "0,0,0", _EXPAND_HUNG, id="메뉴를_펼치지_못했다"),
        pytest.param({"opens": [0, 0]}, "0,0,0", _NO_OPEN_IN, id="펼쳤지만_메뉴가_안_보인다"),
        pytest.param(
            {"opens": [1, 0]}, "0,0,0", _NO_SPLIT_ITEM, id="하위_메뉴를_열다_사람이_닫았다"
        ),
        pytest.param({"opens": [1, 1]}, "0,0,0", _NO_SPLIT_ITEM, id="행_메뉴가_남았다"),
        pytest.param({"opens": [1, 2]}, "0,0,0", _NO_SPLIT_ITEM, id="하위_메뉴까지_남았다"),
        pytest.param(
            {"split_item": True, "split_invoke": "invoke-hung"},
            "0,0,0",
            _SPLIT_HUNG,
            id="분할_보기를_누르지_못했다",
        ),
        pytest.param({"collapses": False}, "0", _NO_SPLIT_ITEM, id="메뉴가_접히지_않는다"),
        pytest.param({"readable": False}, "0", _NO_SPLIT_ITEM, id="메뉴의_상태를_읽지_못한다"),
    ],
)
def test_split_은_어느_단계에서_실패해도_앞에_있는_창으로_키를_보내지_않는다(
    given: dict[str, object], opened_at: str, failure: str
) -> None:
    shown = _split(**given)

    said = shown.get("error", "") + shown.get("focus", "").removesuffix(")")
    assert shown["keys"] == "", f"키를 보냈다: {shown['keys']}"
    assert said.endswith(failure), f"다른 단계에서 실패했다: {shown}"
    assert shown["opened_at"] == opened_at, f"펼친 횟수가 다르다: {shown['opened_at']}"


_OPENED = "새 세션은 열려 있다. "
_MENU_LEFT = "연 메뉴가 닫힌 것을 확인하지 못했다. "


@pytest.mark.parametrize(
    ("given", "happened"),
    [
        pytest.param(
            {"rows": OTHER_ROWS},
            f"{_NO_ROW} {_OPENED}마지막 오류: {_NO_ROW}",
            id="행이_없다",
        ),
        pytest.param(
            {"rows_later": [], "collapses": False},
            f"{_NO_ROW} {_OPENED}{_MENU_LEFT}마지막 오류: {_NO_SPLIT_ITEM}",
            id="메뉴가_접히지_않고_행이_사라졌다",
        ),
        pytest.param(
            {"rows_later": [ROW, ROW], "collapses": False},
            f"사이드바에 제목이 '{TITLE}'인 세션이 2개이고 도는 세션이 2개라 어느 것인지 가를 수 "
            f"없다. {_OPENED}{_MENU_LEFT}마지막 오류: {_NO_SPLIT_ITEM}",
            id="메뉴가_접히지_않고_행을_가르지_못하게_됐다",
        ),
        pytest.param(
            {"invoke": "invoke-hung"},
            f"{_ROW_HUNG} {_OPENED}마지막 오류: {_NO_SPLIT_ITEM}",
            id="행을_누르지_못했다",
        ),
    ],
)
def test_split_이_실패를_알리는_글은_두_까닭과_메뉴가_남았을_수_있는지를_말한다(
    given: dict[str, object], happened: str
) -> None:
    shown = _split(**given)

    said = shown.get("error", "")
    assert said == f"옆 패널에 붙이지 못했고 앞에 띄우지도 못했다. {happened}", (
        f"일어난 일과 다르게 알렸다: {said or shown}"
    )


@pytest.mark.parametrize(
    ("given", "collapses"),
    [
        pytest.param({"rows": OTHER_ROWS}, "0", id="연_메뉴가_없으면_접지_않는다"),
        pytest.param({"opens": [1, 0]}, "0", id="사람이_닫은_메뉴는_접지_않는다"),
        pytest.param({"opens": [1, 2]}, "3", id="남은_메뉴는_시도마다_접는다"),
        pytest.param({"redraws": True}, "3", id="버튼이_다시_그려지면_새로_찾아_접는다"),
    ],
)
def test_split_은_남은_메뉴를_접고_세_번까지_다시_시도한다(
    given: dict[str, object], collapses: str
) -> None:
    shown = _split(**given)

    assert shown["left"] == "0", f"메뉴를 연 채로 남겼다: 층 {shown['left']}"
    # 시도 셋과, 붙이지 못한 뒤 앞에 띄우려고 찾는 한 번.
    assert shown["searches"] == "4", f"찾은 횟수가 다르다: {shown['searches']}"
    assert shown["collapses"] == collapses, f"접은 횟수가 다르다: {shown['collapses']}"


@pytest.mark.parametrize(
    ("given", "collapses"),
    [
        pytest.param({"collapses": False}, "1", id="접히지_않는다"),
        pytest.param({"readable": False}, "0", id="상태를_읽지_못한다"),
    ],
)
def test_split_은_메뉴가_닫힌_것을_확인하지_못하면_다시_펼치지_않고_행을_앞에_띄운다(
    given: dict[str, object], collapses: str
) -> None:
    shown = _split(**given)

    assert shown["opened_at"] == "0", f"열린 메뉴 위에서 펼쳤다: 층 {shown['opened_at']}"
    assert shown["collapses"] == collapses, f"접은 횟수가 다르다: {shown['collapses']}"
    assert shown["pressed"] == " ".join(ROW), f"행을 앞에 띄우지 않았다: {shown}"
    focus = shown.get("focus", "")
    assert " via invoke " in focus, f"행을 앞에 띄웠다고 알리지 않았다: {shown}"
    assert _MENU_LEFT in focus, f"남은 메뉴를 알리지 않았다: {focus}"


# `Close-RowMenu` 의 주석이 적은 "못 보는 것"을 그대로 고정한다. 바라는 동작이 아니라 지금의 한계다.
def test_split_은_열린_메뉴의_버튼이_닫힌_것으로_읽히면_그_위에서_다시_펼친다() -> None:
    shown = _split(looks_closed=True)

    assert shown["opened_at"] == "0,2,2", f"한계가 달라졌다: 층 {shown['opened_at']}"
    assert (shown["keys"], shown["collapses"]) == ("", "0"), f"메뉴를 접으려 했다: {shown}"


def test_split_은_분할_보기를_누르면_메뉴를_건드리지_않고_끝난다() -> None:
    shown = _split(split_item=True)

    assert " attempt=1" in shown.get("split", ""), f"한 번에 붙이지 못했다: {shown}"
    assert (shown["keys"], shown["collapses"]) == ("", "0"), f"키나 접기를 썼다: {shown}"
    assert shown["pressed"] == "", f"행을 앞에 띄웠다: {shown['pressed']}"


def test_앞에_있는_창으로_키를_보내는_자리는_시험이_가짜로_바꾸는_함수_하나다() -> None:
    calls = [
        line.strip()
        for line in SCRIPT.read_text(encoding="utf-8").splitlines()
        if "::SendWait(" in line or "::Send(" in line
    ]

    assert calls == [
        "function Send-Key([string] $key) { [System.Windows.Forms.SendKeys]::SendWait($key) }"
    ], f"Send-Key 밖에서 키를 보낸다: {calls}"


# 스킬과 스크립트의 사용·복구 줄이 스크립트를 부르는 명령. 위 focus 시험은 본문이 `$TimeoutSec` 을
# 직접 정의하므로, 명령 줄의 `-<이름>` 이 스크립트의 인자(`param` 블록)에 묶이는 고리는 여기서 잰다.
_OPEN_SESSION_SKILL = Path(__file__).parents[2] / ".claude" / "skills" / "open-session" / "SKILL.md"

_PARAMS = """
$ast.ParamBlock.Parameters | ForEach-Object { $_.Name.VariablePath.UserPath }
"""


def test_스킬과_복구_안내가_넘기는_인자는_모두_스크립트가_받는다() -> None:
    commands = [
        line.split("tools/open_session.ps1", 1)[1]
        for source in (_OPEN_SESSION_SKILL, SCRIPT)
        for line in source.read_text(encoding="utf-8").splitlines()
        if "tools/open_session.ps1 -Action" in line
    ]
    passed = {name for command in commands for name in re.findall(r"(?<!\S)-([A-Z]\w+)", command)}
    assert "TimeoutSec" in passed, commands  # 스킬이 focus 에 넘긴다

    completed = _call("", _PARAMS, {})

    assert completed.returncode == 0, completed.stderr
    params = set(completed.stdout.split())
    assert passed <= params, f"스크립트가 받지 않는 인자: {passed - params}"


# 새 세션 화면은 입력창 묶음 안에 폴더의 전체 경로를 Text 로 보인다(`환경: <폴더 이름>` 버튼과 함께,
# .scratch/harness/probes/composer_folder.ps1, 2026-10-20). 지시문의 문단도 같은 묶음의 Text 라
# 지시문의 줄은 뺀다. 대기열 378: 앱의 마지막 폴더인 다른 워크트리에서 인계 세션이 열려 첫 턴에
# 멈췄다.
_SHOWN_FOLDERS = """
$shown = @(Select-ShownFolders @($given.names) $given.prompt)
$shown -join '|'
"""


@pytest.mark.parametrize(
    ("names", "prompt", "shown"),
    [
        (["새 세션", "agent", "C:\\project\\agent", "보내기"], "지시문", "C:\\project\\agent"),
        # 지시문의 줄은 폴더 표시가 아니다
        (["C:\\project\\agent", "D:\\x"], "첫 줄\nD:\\x\n끝", "C:\\project\\agent"),
        (["C:\\a", "C:\\a", "c:\\b"], "", "C:\\a|c:\\b"),  # 같은 글은 한 번
        # 여러 줄 문단의 Text 는 지시문의 어느 줄과도 같지 않고, 입력창을 읽지 못하면 지시문이
        # 비어도 폴더가 아니다
        (["C:\\project\\agent", "D:\\x\n둘째 줄", "E:\\y\r\n끝"], "", "C:\\project\\agent"),
        (["agent", "환경: agent", "C:/project/agent", "\\\\server\\share"], "", ""),
        ([], "", ""),
    ],
)
def test_새_세션_화면의_글에서_드라이브_경로만_폴더로_고른다(
    names: list[str], prompt: str, shown: str
) -> None:
    completed = _call("Select-ShownFolders", _SHOWN_FOLDERS, {"names": names, "prompt": prompt})

    assert completed.returncode == 0, completed.stderr
    assert completed.stdout.strip() == shown


_FOLDER_MISMATCH = """
$mismatch = Get-FolderMismatch @($given.shown) $given.folder
if ($mismatch) { "멈춤: $mismatch" } else { 'ok' }
"""


@pytest.mark.parametrize(
    ("shown", "folder"),
    [
        (["C:\\project\\agent"], "C:\\project\\agent"),
        (["C:\\project\\agent\\"], "c:/project/agent"),  # 끝의 구분자, 슬래시, 대소문자
    ],
)
def test_보이는_폴더가_모두_Folder_와_같으면_보낸다(shown: list[str], folder: str) -> None:
    completed = _call("Get-FolderMismatch", _FOLDER_MISMATCH, {"shown": shown, "folder": folder})

    assert completed.returncode == 0, completed.stderr
    assert completed.stdout.strip() == "ok"


@pytest.mark.parametrize(
    ("shown", "cause"),
    [
        (
            ["C:\\project\\agent\\.claude\\worktrees\\skill-listing-trim"],
            "'C:\\project\\agent\\.claude\\worktrees\\skill-listing-trim' 이고",
        ),
        (
            ["C:\\project\\agent", "C:\\project\\other"],
            "'C:\\project\\agent, C:\\project\\other' 이고",
        ),
        (["C:\\project\\agent2"], "'C:\\project\\agent2' 이고"),  # 앞부분만 같은 것은 다른 폴더다
        ([], "폴더 경로를 찾지 못했다"),  # 앱이 모양을 바꿨으면 확인하지 못한 채 보내지 않는다
        # 마지막 토막이 같은 다른 폴더는 다른 폴더다. 폴더 버튼의 이름(`agent`)만 보고 통과시키지
        # 않는다
        (["D:\\other\\agent"], "'D:\\other\\agent' 이고"),
        (["C:\\project\\agent\\agent"], "'C:\\project\\agent\\agent' 이고"),
    ],
)
def test_보이는_폴더가_Folder_가_아니면_보내지_않고_멈춘다(shown: list[str], cause: str) -> None:
    completed = _call(
        "Get-FolderMismatch", _FOLDER_MISMATCH, {"shown": shown, "folder": "C:\\project\\agent"}
    )

    assert completed.returncode == 0, completed.stderr
    out = completed.stdout.strip()
    assert out.startswith("멈춤: "), out
    assert cause in out
    assert "보내지 않았다" in out


# 앱 7.37095.0 의 새 세션 화면은 입력창 묶음에 폴더의 전체 경로 Text 를 보이지 않는다(`환경: agent`
# 버튼의 이름은 마지막 토막뿐이다). 전체 경로는 폴더 버튼 메뉴의 `폴더` 하위 메뉴 항목(CheckBox)의
# 도움말에 있고, 그 화면의 폴더는 켜진(On) 항목이다
# (.scratch/harness/probes/composer_folder_source.ps1, 2026-12-21, 손으로 돌렸다). harness 티켓
# open-session-folder-read, 대기열 open-session-folder-path-not-read.
_CHECKED_FOLDER_PATHS = """
$paths = @(Select-CheckedFolderPaths @($given.items))
$paths -join '|'
"""


@pytest.mark.parametrize(
    ("items", "paths"),
    [
        # 켜진 항목의 도움말이 그 화면의 폴더다
        ([{"Help": "C:\\project\\agent", "Checked": True}], "C:\\project\\agent"),
        # 꺼진 항목은 폴더가 아니다
        (
            [
                {"Help": "C:\\project\\agent", "Checked": True},
                {"Help": "C:\\project\\rag-engine", "Checked": False},
            ],
            "C:\\project\\agent",
        ),
        # 세션에 폴더를 더해 둘이 켜졌으면 둘 다 돌려줘 견줌이 멈추게 한다
        (
            [
                {"Help": "C:\\project\\agent", "Checked": True},
                {"Help": "C:\\project\\rag-engine", "Checked": True},
            ],
            "C:\\project\\agent|C:\\project\\rag-engine",
        ),
        # 이름이 같은 다른 폴더는 다른 경로로 보인다
        ([{"Help": "D:\\other\\agent", "Checked": True}], "D:\\other\\agent"),
        # 경로가 아닌 도움말, 줄바꿈이 든 글, 도움말이 없는 항목은 폴더가 아니다
        (
            [
                {"Help": "검색", "Checked": True},
                {"Help": "C:\\a\nD:\\b", "Checked": True},
                {"Help": "", "Checked": True},
                {"Help": None, "Checked": True},
                {"Help": "C:/project/agent", "Checked": True},
            ],
            "",
        ),
        # 같은 경로는 한 번
        (
            [
                {"Help": "C:\\project\\agent", "Checked": True},
                {"Help": "C:\\project\\agent", "Checked": True},
            ],
            "C:\\project\\agent",
        ),
        ([], ""),
        # 켜졌는데 경로로 알아볼 수 없는 항목이 섞이면 알아본 것만으로 통과하지 않는다
        (
            [
                {"Help": "C:\\project\\agent", "Checked": True},
                {"Help": "", "Checked": True},
            ],
            "",
        ),
        (
            [
                {"Help": "C:\\project\\agent", "Checked": True},
                {"Help": "\\\\srv\\share", "Checked": True},
            ],
            "",
        ),
        # 꺼진 항목의 알아볼 수 없는 도움말은 상관없다
        (
            [
                {"Help": "C:\\project\\agent", "Checked": True},
                {"Help": "", "Checked": False},
            ],
            "C:\\project\\agent",
        ),
        # 읽지 못한 항목이 하나라도 있으면 켜졌는지 모르는 항목이 있는 것이라 읽은 폴더도 내놓지
        # 않는다
        (
            [
                {"Help": "C:\\project\\agent", "Checked": True, "Unread": False},
                {"Help": None, "Checked": False, "Unread": True},
            ],
            "",
        ),
    ],
)
def test_폴더_하위_메뉴에서_켜진_항목의_도움말만_화면의_폴더로_읽는다(
    items: list[dict[str, object]], paths: str
) -> None:
    completed = _call("Select-CheckedFolderPaths", _CHECKED_FOLDER_PATHS, {"items": items})

    assert completed.returncode == 0, completed.stderr
    assert completed.stdout.strip() == paths


_CHECKED_THEN_MISMATCH = """
$shown = @(Select-CheckedFolderPaths @($given.items))
$mismatch = Get-FolderMismatch $shown $given.folder
if ($mismatch) { "멈춤: $mismatch" } else { 'ok' }
"""


@pytest.mark.parametrize(
    ("items", "folder", "stops"),
    [
        ([{"Help": "C:\\project\\agent", "Checked": True}], "C:\\project\\agent", False),
        # 마지막 토막만 같은 다른 폴더(드라이브가 다르다, 아래 하위 폴더다)는 멈춘다
        ([{"Help": "D:\\other\\agent", "Checked": True}], "C:\\project\\agent", True),
        ([{"Help": "C:\\other\\agent", "Checked": True}], "C:\\project\\agent", True),
        ([{"Help": "C:\\project\\agent\\agent", "Checked": True}], "C:\\project\\agent", True),
        # 세션에 폴더를 더해 둘이 켜졌으면, 하나가 -Folder 와 같아도 멈춘다
        (
            [
                {"Help": "C:\\project\\agent", "Checked": True},
                {"Help": "C:\\project\\rag-engine", "Checked": True},
            ],
            "C:\\project\\agent",
            True,
        ),
        # 켜진 항목이 없으면(읽지 못했다) 확인하지 못한 채 보내지 않는다
        ([{"Help": "C:\\project\\agent", "Checked": False}], "C:\\project\\agent", True),
    ],
)
def test_메뉴로_읽은_폴더는_견줌까지_이어_다른_폴더를_멈춘다(
    items: list[dict[str, object]], folder: str, *, stops: bool
) -> None:
    completed = _call(
        "Select-CheckedFolderPaths,Get-FolderMismatch",
        _CHECKED_THEN_MISMATCH,
        {"items": items, "folder": folder},
    )

    assert completed.returncode == 0, completed.stderr
    assert completed.stdout.strip().startswith("멈춤:") is stops


_STATES_TO_PATHS = """
$items = @($given.boxes | ForEach-Object { New-FolderMenuItem $_.path $_.state })
@(Select-CheckedFolderPaths $items) -join '|'
"""


@pytest.mark.parametrize(
    ("state", "paths"),
    [
        ("Off", "C:\\project\\agent"),
        ("On", "C:\\project\\agent|C:\\project\\rag-engine"),
        # 켜짐도 꺼짐도 아니면 켜졌는지 모른다. 그 폴더를 빼고 나머지만으로 맞다고 하지 않는다
        ("Indeterminate", ""),
        ("", ""),
    ],
)
def test_폴더_항목은_꺼졌다고_읽힌_때만_꺼진_것으로_친다(state: str, paths: str) -> None:
    boxes = [
        {"path": "C:\\project\\agent", "state": "On"},
        {"path": "C:\\project\\rag-engine", "state": state},
    ]

    completed = _call(
        "New-FolderMenuItem,Select-CheckedFolderPaths",
        _STATES_TO_PATHS,
        {"boxes": boxes},
    )

    assert completed.returncode == 0, completed.stderr
    read = completed.stdout.strip()
    assert read == paths, f"폴더 항목을 잘못 갈랐다: {read}"
    reader = _function_text("Read-FolderMenuItems")
    convert = "New-FolderMenuItem $_.Current.HelpText $state"
    assert convert in reader, "메뉴를 읽는 쪽이 이 변환을 쓰지 않는다"


def test_보내기는_묶음에서_못_읽은_폴더를_폴더_버튼_메뉴로_읽는_길을_부른다() -> None:
    text = _send_prompt_text()

    # 이 줄이 오류를 고친 줄이다. 묶음의 글만 읽는 옛 읽기로 되돌리면 새 화면에서 다시 읽지 못해
    # 멈춘다
    assert "Read-ShownFolders $win $box" in text
    assert text.index("Read-ShownFolderTexts $box") < text.index("Read-ShownFolders $win $box")
    assert text.index("Read-ShownFolders $win $box") < text.index(
        "Get-FolderMismatch $shown $Folder"
    )


def test_접은_메뉴가_사라지지_않으면_읽은_값이_있어도_던지고_다시_펼치지_않는다() -> None:
    menu = _function_text("Use-FolderMenu")

    # 열린 폴더 메뉴가 남은 채 모델 고르기와 보내기(포커스+Enter)가 돌면 Enter 가 폴더 항목을 바꿀
    # 수 있다
    assert menu.index("finally") < menu.index("if (-not $closed) { throw")
    assert menu.rindex("if (-not $closed) { throw") < menu.index("return $result")
    # 읽다가 난 오류의 길(catch)과 성공한 뒤의 길 둘 다 확인한다. 같은 문구라
    # Send-Prompt 가 한 갈래로 잡는다
    assert menu.count("if (-not $closed) { throw") == 2
    assert "사라지지 않았다" in menu
    send = _send_prompt_text()
    # break 는 그 조건의 같은 분기 안에 있어야 한다. 아래 HungCalls 분기의 break 가 대신 맞으면 안
    # 된다
    assert re.search(r"-like '\*사라지지 않았다\*'\) \{ break \}", send)


# 앱을 만지는 함수의 가짜(ADR 0030). 폴더 버튼(부모)과 폴더 하위 메뉴가 열렸는지를 흉내 낸다.
# `sub` 는 하위 메뉴 펼치기의 답이고 `vanishes` 면 하위 메뉴가 읽힌 뒤 접기 없이 사라진다. 접기는
# `stuck` 이면 불러도 닫히지 않고, `lingers` 면 하위 메뉴만 남고, `hangs` 면 제한 시간을 넘긴다.
# 버튼의 상태는 `unread` 번 읽지 못하고, `redrawn` 이면 처음 찾은 버튼으로는 끝내 읽지 못하고,
# `odd` 면 펼쳐져 있는데 펼침도 접힘도 아닌 값을 낸다.
_READ_MENU = r"""
class FakeTypes { static [string] $MenuItem = 'item'; static [string] $Menu = 'menu' }
$Types = [FakeTypes]
$script:parentOpen = $script:menuOpen = $false
$script:unread = [int]$given.unread
$script:HungCalls = $script:found = $script:collapses = 0
function Get-ExpandState($el) {
    if ($script:unread-- -gt 0) { throw '읽지 못했다' }
    if ($given.redrawn -and $el -eq 'button1') { throw '다시 그려져 없어졌다' }
    if ($script:parentOpen -and $given.odd) { return 'LeafNode' }
    if ($script:parentOpen) { 'Expanded' } else { 'Collapsed' }
}
function Test-Expanded($el) { try { (Get-ExpandState $el) -eq 'Expanded' } catch { $false } }
function Start-Sleep { }
function Find-ComposerFolderButton($box) { $script:found++; return "button$script:found" }
function Read-FolderMenuItems($menu) { return @($given.items) }
function Wait-For($probe, $what, $seconds) {
    $hit = & $probe
    if ($hit) { return $hit }
    throw "$what 없음"
}
function Find-FolderByName($win, $type, $name) {
    if ($type -eq 'item' -and $script:parentOpen) { return 'item' }
    if ($type -eq 'menu' -and $script:menuOpen) {
        if ($given.vanishes) { $script:menuOpen = $false }
        return 'menu'
    }
}
function Invoke-PatternTimed($el, $action) {
    if ($action -eq 'collapse') {
        $script:collapses++
        if ($given.hangs) { $script:HungCalls++; return 'hung' }
        if (-not $given.stuck) { $script:parentOpen = $false }
        if (-not $given.stuck -and -not $given.lingers) { $script:menuOpen = $false }
        return 'ok'
    }
    if ($el -ne 'item') { $script:parentOpen = $true; return 'ok' }
    if ($given.sub -ne 'ok') { return $given.sub }
    $script:menuOpen = $true
    return 'ok'
}
$read = try { @(Read-ShownFoldersFromMenu 'win' 'box') -join '|' } catch { $_.Exception.Message }
"열림=$($script:parentOpen) 접기=$($script:collapses) $read"
"""

_READ_MENU_FUNCTIONS = (
    "Read-ShownFoldersFromMenu,Use-FolderMenu,Close-ButtonMenu,Select-CheckedFolderPaths"
)


def _read_menu(**given: object) -> str:
    items = [{"Help": "C:\\project\\agent", "Checked": True}]
    completed = _call(_READ_MENU_FUNCTIONS, _READ_MENU, {"items": items, "sub": "ok", **given})

    assert completed.returncode == 0, completed.stderr
    return completed.stdout.strip()


def test_폴더_메뉴는_읽은_뒤_접고_하위_메뉴를_펼치지_못해도_접는다() -> None:
    assert _read_menu() == "열림=False 접기=1 C:\\project\\agent"

    failed = _read_menu(sub="expand-hung")
    assert failed.startswith("열림=False 접기=1 ")
    assert "펼치지 못했다(expand-hung)" in failed


@pytest.mark.parametrize(
    "given",
    [
        {"stuck": True},
        # 하위 메뉴를 펼치지 못했으면 하위 메뉴는 처음부터 없다. 부모 폴더 버튼이 접혔는지도 본다
        {"stuck": True, "sub": "expand-hung"},
        # 폴더 버튼은 접혔는데 하위 메뉴가 남았다
        {"lingers": True},
        # 하위 메뉴만 사라지고 부모 메뉴는 열려 있는데, 버튼의 상태를 끝내 읽지 못한다
        {"vanishes": True, "unread": 99},
        # 접힌 것으로 읽히지 않았으면 펼침이 아니어도 닫힌 것이 아니다
        {"vanishes": True, "odd": True},
    ],
)
def test_메뉴가_닫힌_것을_확인하지_못하면_읽은_폴더가_있어도_내지_않는다(
    given: dict[str, object],
) -> None:
    read = _read_menu(**given)

    assert "사라지지 않았다" in read, f"닫힌 것을 확인하지 못했는데 이어 갔다: {read}"
    assert "C:\\project\\agent" not in read


@pytest.mark.parametrize("given", [{"unread": 1}, {"redrawn": True}])
def test_버튼의_상태를_뒤늦게_읽으면_그때_접고_읽은_폴더를_낸다(given: dict[str, object]) -> None:
    # 하위 메뉴가 먼저 사라져, 읽지 못한 것을 접힌 것으로 치면 부모 메뉴가 열린 채 폴더를 낸다
    read = _read_menu(vanishes=True, **given)

    assert read == "열림=False 접기=1 C:\\project\\agent", f"뒤늦게 읽고도 접지 않았다: {read}"


@pytest.mark.parametrize("given", [{"hangs": True}, {"stuck": True}])
def test_접기는_멈추거나_먹지_않아도_한_번만_부른다(given: dict[str, object]) -> None:
    # 화면의 상태가 늦게 바뀌는 동안 이미 접힌 메뉴에 또 부르지 않는다
    read = _read_menu(**given)

    assert read.startswith("열림=True 접기=1 "), f"접기를 부른 횟수가 다르다: {read}"
    assert "사라지지 않았다" in read


def test_입력창_묶음에서_경로를_못_읽으면_폴더_버튼_메뉴의_폴더_하위_메뉴로_읽는다() -> None:
    text = _function_text("Read-ShownFolders(")  # `Read-ShownFoldersFromMenu` 와 앞이 같다

    # 묶음의 Text 를 먼저 읽고(옛 앱), 비었을 때만 메뉴를 연다
    assert text.index("Read-ShownFolderTexts") < text.index("Read-ShownFoldersFromMenu")
    assert "$texts.Count -gt 0" in text


def test_메뉴로_읽는_길은_펼친_메뉴를_접고_항목은_켜진_상태와_도움말로_가른다() -> None:
    text = _function_text("Use-FolderMenu")

    # 던지는 길에서도 접는다(펼친 메뉴가 남으면 다음 읽기와 보내기가 그 위에서 돈다)
    assert text.index("finally") < text.index("$closed = Close-ButtonMenu $button")
    reader = _function_text("Read-ShownFoldersFromMenu")
    assert "Select-CheckedFolderPaths (Read-FolderMenuItems $menu)" in reader
    assert "Unread" in _function_text("Read-FolderMenuItems")  # 읽지 못한 항목을 빼지 않고 표시한다
    items = _function_text("Read-FolderMenuItems")
    assert "TogglePattern" in items
    assert "HelpText" in items


def _function_text(name: str) -> str:
    source = SCRIPT.read_text(encoding="utf-8")
    start = source.index(f"\nfunction {name}")
    return source[start : source.index("\nfunction ", start + 1)]


def test_폴더를_고치는_길은_저장소_뿌리_검사_뒤_모델을_고르기_전에_있다() -> None:
    text = _send_prompt_text()

    repair = text.index("= Repair-ShownFolder $win $box $needle $Folder")  # 주석이 아니라 호출
    assert text.index("Test-RepoFolder") < repair
    assert text.index("Get-FolderMismatch $shown $Folder") < repair
    assert repair < text.index("Set-ComposerModel")
    # 화면에서 폴더를 읽었을 때만 고친다. 읽지 못했으면 무엇이 선택돼 있는지 모른다
    assert "$mismatch -and $shown.Count -gt 0" in text
    # 고쳤다고 치는 곳은 다시 읽은 폴더가 -Folder 와 같다고 확인한 반환 뒤뿐이다
    assert text.index("$mismatch = $null") > repair
    assert text.count("$mismatch = $null") == 1


def test_메뉴를_읽다_멈춘_호출이_남으면_되풀이하지_않고_까닭은_회차마다_비운다() -> None:
    text = _send_prompt_text()

    start = text.index("$menuNote = ''")
    loop = text[start : text.index("$mismatch = Get-FolderMismatch", start)]
    # 시간을 넘겨 스레드가 남았으면(Invoke-PatternTimed) 같은 곳에서 또 멈추므로 되풀이하지 않는다
    # break 는 그 조건의 같은 분기 안에 있어야 한다(메뉴 닫힘 오류 분기의 break 가 대신 맞으면 안
    # 된다)
    assert re.search(r"if \(\$script:HungCalls -gt 0\) \{ break \}", loop)
    # 첫 회차의 실패 까닭이 둘째 회차의 성공 뒤에 남아 멈춤 문구에 붙지 않게 회차마다 비운다
    # (루프 앞의 초기화 하나와 루프 안의 하나)
    assert loop.count("$menuNote = ''") == 2
    assert "if ($i -gt 0) { Start-Sleep -Milliseconds 500 }\n        $menuNote = ''" in loop


def test_읽는_사이_입력창이_바뀌어_멈출_때도_모델은_아직_고르지_않았다고_알린다() -> None:
    text = _send_prompt_text()

    assert "$pickNote" in text
    throw_line = next(line for line in text.splitlines() if "폴더를 읽는 사이" in line)
    assert "$pickNote" in throw_line
    assert text.index("$pickNote =") < text.index(throw_line)


def test_읽은_경로_가운데_Folder_가_이미_있으면_폴더를_고르지_않고_멈춘다() -> None:
    text = _send_prompt_text()

    # 낯선 글이 함께 읽혀 불일치로 나왔을 때는 폴더를 골라도 견줌이 같아지지 않아 앱의 마지막 폴더만
    # 헛되이 바뀐다
    assert (
        "@($shown | Where-Object { -not (Get-FolderMismatch @($_) $Folder) }).Count -eq 0" in text
    )


def test_폴더를_고치지_못하고_멈출_때도_지시문을_견준다() -> None:
    text = _send_prompt_text()

    # 그 멈춤 문구를 본 사람이 폴더만 고르고 보내면 바뀐 글이 나간다
    repair = text.index("= Repair-ShownFolder $win $box $needle $Folder")
    stop = text.index("if ($mismatch -and $pick) { $mismatch += $pickNote }")
    between = text[repair:stop]
    compare = "if (-not (Test-PromptKept $kept (Get-EditValue $box) $needle)) { throw "
    assert compare in between, "고치지 못하고 멈추는 길에서 지시문을 견주지 않는다"


# 화면의 폴더가 -Folder 가 아니면 폴더 버튼의 `폴더` 하위 메뉴에서 -Folder 를 고른다(harness 티켓
# open-session-env-menu-and-button). 항목은 도움말이 전체 경로인 체크 상자다. 버튼 이름은
# `환경: <이름>` 이거나 `폴더: <이름>` 이다(`폴더` 하위 메뉴에서 고른 뒤의 `폴더:` 는
# .scratch/harness/probes/composer_folder_toggle.ps1, `환경` 하위 메뉴에서 고르면 `환경:` 인 것은
# rag-engine 의 composer_folder_checkbox.ps1).
_FOLDER_BUTTON_NAME = """
"$(Test-FolderButtonName $given.name)"
"""


@pytest.mark.parametrize(
    ("name", "known"),
    [
        ("환경: agent", True),
        ("폴더: rag-engine", True),
        ("실행 위치: 로컬", False),
        ("모델: Opus 5.6 높음", False),
        ("폴더 열기", False),
        ("", False),
    ],
)
def test_폴더_버튼은_환경이나_폴더로_시작하는_이름이다(name: str, *, known: bool) -> None:
    completed = _call("Test-FolderButtonName", _FOLDER_BUTTON_NAME, {"name": name})

    assert completed.returncode == 0, completed.stderr
    assert completed.stdout.strip() == str(known), f"폴더 버튼의 이름을 잘못 갈랐다: {name}"


# 창에는 분할 보기의 다른 패널(폴더 버튼 둘)과 새 세션의 입력창 묶음이 나란히 있다. `composer` 는 새
# 세션 묶음에 든 버튼의 이름들이다. 묶음은 `모델:` 버튼이 처음 보이는 조상이다.
_COMPOSER_TREE = (
    _SIDEBAR
    + """
$box = [FakeElement]::new('Edit', '', @())
$mine = @(foreach ($name in $given.composer) { [FakeElement]::new('Button', $name, @()) })
$composer = [FakeElement]::new('Group', '', @(@($box) + $mine))
$theirs = @('환경: agent', '환경: 로컬') | ForEach-Object { [FakeElement]::new('Button', $_, @()) }
$panel = [FakeElement]::new('Group', '', @($theirs))
$null = [FakeElement]::new('Window', '', @($panel, $composer))
$said = try {
    $button = Find-ComposerFolderButton $box
    if ($button) { "버튼=$($button.Name)" } else { '버튼 없음' }
} catch { $_.Exception.Message }
$said
"""
)


@pytest.mark.parametrize(
    ("composer", "found"),
    [
        (["환경: agent", "모델: Opus 5.6 높음"], "버튼=환경: agent"),
        (["폴더: rag-engine", "실행 위치: 로컬", "모델: Opus 5.6 높음"], "버튼=폴더: rag-engine"),
        # 묶음에 폴더 버튼이 없으면 위로 올라가 다른 패널의 버튼을 잡지 않는다
        (["모델: Opus 5.6 높음"], "버튼 없음"),
        (["환경: agent", "폴더: agent", "모델: Opus 5.6 높음"], "폴더 버튼이 2개다"),
    ],
)
def test_폴더_버튼은_새_세션의_입력창_묶음_안에서만_찾는다(composer: list[str], found: str) -> None:
    completed = _call(
        "Find-ComposerFolderButton,Test-FolderButtonName", _COMPOSER_TREE, {"composer": composer}
    )

    assert completed.returncode == 0, completed.stderr
    said = completed.stdout.strip()
    assert found in said, f"폴더 버튼을 잘못 찾았다: {said}"


# `폴더` 하위 메뉴의 체크 상자를 누르는 길의 가짜. 누르면 실제 앱은 메뉴를 스스로 닫는데, 닫히는
# 동안에는 버튼이 아직 펼침으로 읽히고 그때 접기를 부르면 부모 메뉴가 다시 열려 남는다
# (rag-engine composer_folder_checkbox.ps1, 2026-12-27). `keeps_open` 이면 앱이 닫지 않고,
# `stuck` 이면 접어도 닫히지 않는다.
_SELECT = r"""
class FakeTypes { static [string] $MenuItem = 'item'; static [string] $Menu = 'menu' }
$Types = [FakeTypes]
$script:parentOpen = $script:menuOpen = $false
$script:HungCalls = $script:collapses = $script:appClosing = 0
$script:toggled = @()
function Start-Sleep { }
function Find-ComposerFolderButton($box) { 'button' }
function Get-ExpandState($el) {
    if ($script:appClosing -gt 0 -and (--$script:appClosing) -eq 0) {
        $script:parentOpen = $script:menuOpen = $false
    }
    if ($script:parentOpen) { 'Expanded' } else { 'Collapsed' }
}
function Read-FolderMenuItems($menu) {
    return @($given.items | ForEach-Object {
            $enabled = [pscustomobject]@{ IsEnabled = -not $_.Disabled }
            $element = [pscustomobject]@{ Path = $_.Help; Current = $enabled }
            [pscustomobject]@{
                Help = $_.Help; Checked = $_.Checked; Unread = $_.Unread; Element = $element
            }
        })
}
function Wait-For($probe, $what, $seconds) {
    $hit = & $probe
    if ($hit) { return $hit }
    throw "$what 없음"
}
function Find-FolderByName($win, $type, $name) {
    if ($type -eq 'item' -and $script:parentOpen) { return 'item' }
    if ($type -eq 'menu' -and $script:menuOpen) { return 'menu' }
}
function Invoke-PatternTimed($el, $action) {
    if ($action -eq 'toggle') {
        $script:toggled += $el.Path
        if (-not $given.keeps_open) { $script:appClosing = 2 }
        return 'ok'
    }
    if ($action -eq 'collapse') {
        $script:collapses++
        if ($script:appClosing -gt 0) {
            $script:appClosing = 0
            $script:menuOpen = $false
            return 'ok'
        }
        if (-not $given.stuck) { $script:parentOpen = $script:menuOpen = $false }
        return 'ok'
    }
    if ($el -ne 'item') { $script:parentOpen = $true; return 'ok' }
    $script:menuOpen = $true
    return 'ok'
}
$said = try { Select-ComposerFolder 'win' 'box' 'C:\project\agent'; '골랐다' }
catch { $_.Exception.Message }
"열림=$($script:parentOpen) 누름=$($script:toggled -join '|') 접기=$($script:collapses) $said"
"""

_SELECT_FUNCTIONS = "Select-ComposerFolder,Use-FolderMenu,Close-ButtonMenu,Get-FolderMismatch"

_WANT = "C:\\project\\agent"


def _folder(path: str, *, checked: bool = False, **more: bool) -> dict[str, object]:
    return {"Help": path, "Checked": checked, **more}


_OTHER_ON = _folder("C:\\project\\rag-engine", checked=True)


def _select(items: list[dict[str, object]], **given: bool) -> str:
    completed = _call(_SELECT_FUNCTIONS, _SELECT, {"items": items, **given})

    assert completed.returncode == 0, completed.stderr
    return completed.stdout.strip()


@pytest.mark.parametrize(
    ("items", "pressed"),
    [
        ([_OTHER_ON, _folder(_WANT)], _WANT),
        # 마지막 토막만 같은 폴더는 누르지 않는다
        ([_OTHER_ON, _folder("D:\\other\\agent"), _folder(_WANT)], _WANT),
        # 대소문자와 끝의 구분자는 같은 폴더다
        ([_OTHER_ON, _folder("c:\\Project\\Agent\\")], "c:\\Project\\Agent\\"),
    ],
)
def test_폴더를_고를_때_전체_경로가_같은_항목만_누른다(
    items: list[dict[str, object]], pressed: str
) -> None:
    said = _select(items)

    assert said == f"열림=False 누름={pressed} 접기=0 골랐다", f"고른 것이 다르다: {said}"


@pytest.mark.parametrize(
    ("items", "cause"),
    [
        ([_OTHER_ON, _folder("D:\\other\\agent")], "0개다"),
        ([_OTHER_ON, _folder(_WANT), _folder(_WANT)], "2개다"),
        # 이미 켜진 항목은 누르면 꺼질 수 있어 누르지 않는다
        ([_folder(_WANT, checked=True)], "이미 켜져 있다"),
        ([_OTHER_ON, _folder(_WANT, Unread=True)], "상태를 읽지 못해"),
        ([_OTHER_ON, _folder(_WANT, Disabled=True)], "비활성이다"),
    ],
)
def test_폴더를_확실히_고를_수_없으면_누르지_않고_멈춘다(
    items: list[dict[str, object]], cause: str
) -> None:
    said = _select(items)

    assert said.startswith("열림=False 누름= "), f"눌렀거나 메뉴를 연 채로 남겼다: {said}"
    assert cause in said
    # 누르지 않았으면 앱의 마지막 폴더는 그대로다
    assert "앱의 마지막 폴더" not in said


def test_폴더를_누른_뒤_앱이_메뉴를_열어_두면_접는다() -> None:
    said = _select([_folder(_WANT)], keeps_open=True)

    assert said == f"열림=False 누름={_WANT} 접기=1 골랐다", said


def test_폴더를_누른_뒤에_난_오류는_마지막_폴더가_바뀌었을_수_있다고_알린다() -> None:
    said = _select([_folder(_WANT)], keeps_open=True, stuck=True)

    assert f"누름={_WANT} " in said
    assert "사라지지 않았다" in said
    missing = f"바뀌었을 수 있다는 말이 없다: {said}"
    needle = "앱의 마지막 폴더는 이미 바뀌었을 수 있다"
    assert needle in said, missing


_REPAIR = r"""
$script:HungCalls = $script:reads = 0
function Start-Sleep { }
function Select-ComposerFolder($win, $box, $folder) {
    $script:selected = $folder
    if ($given.hung_select) { $script:HungCalls++ }
}
function Find-PromptBox { if ($given.two_boxes) { throw '입력창이 2개다.' }; return 'box' }
function Read-ShownFoldersFromMenu {
    $script:reads++
    if ($given.hung_read) { $script:HungCalls++ }
    if ($given.fails) { throw '메뉴를 읽지 못했다' }
    return @($given.shown)
}
$said = try {
    $fixed = Repair-ShownFolder 'win' 'box' 'needle' 'C:\project\agent'
    "고쳤다 $($fixed.Shown -join '|')"
} catch { $_.Exception.Message }
"고른=$($script:selected) 읽기=$($script:reads) $said"
"""


def _repair(**given: object) -> str:
    completed = _call("Repair-ShownFolder,Get-FolderMismatch", _REPAIR, given)

    assert completed.returncode == 0, completed.stderr
    return completed.stdout.strip()


def test_폴더를_고른_뒤_켜진_폴더가_그것_하나면_고쳤다고_한다() -> None:
    assert _repair(shown=[_WANT]) == f"고른={_WANT} 읽기=1 고쳤다 {_WANT}"


def test_고르다가_멈춘_호출이_남으면_메뉴를_다시_펼치지_않는다() -> None:
    # 남은 호출 위에 또 부르면 같은 곳에서 또 멈춘다
    said = _repair(shown=[_WANT], hung_select=True)

    assert f"고른={_WANT} 읽기=0 " in said, f"멈춘 호출 위에 메뉴를 다시 펼쳤다: {said}"
    assert "앱의 마지막 폴더는 이미 바뀌었을 수 있다" in said


def test_접기가_멈췄어도_옳게_읽은_폴더는_고쳤다고_한다() -> None:
    said = _repair(shown=[_WANT], hung_read=True)

    assert said == f"고른={_WANT} 읽기=1 고쳤다 {_WANT}", f"옳게 읽고도 버렸다: {said}"


def test_멈춘_호출이_있으면_폴더를_고치러_가지_않고_까닭을_알린다() -> None:
    text = _send_prompt_text()

    repair = text.index("= Repair-ShownFolder $win $box $needle $Folder")
    condition = text[text.index("$mismatch = Get-FolderMismatch $shown $Folder") : repair]
    assert "$script:HungCalls -eq 0" in condition, "멈춘 호출이 있어도 메뉴를 다시 펼친다"
    assert "멈춘 접근성 호출이 있어" in condition


def test_폴더를_고르는_사이_지시문이_바뀌면_확인_전에는_보내지_말라고_끝맺는다() -> None:
    text = _send_prompt_text()

    # 앞에 붙는 폴더 안내가 "맞춘 뒤 보낸다" 로 끝나므로 마지막 말로 막는다
    throw_line = next(line for line in text.splitlines() if "폴더를 고르는 사이" in line)
    needle = "입력창의 글을 확인하기 전에는 보내지 않는다."
    assert throw_line.rstrip().endswith(needle + '" }'), "확인 전에는 보내지 말라는 말이 없다"


@pytest.mark.parametrize(
    ("given", "cause"),
    [
        # 앱이 바꾸지 않고 더하면 둘이 켜진다
        ({"shown": [_WANT, "C:\\project\\rag-engine"]}, "C:\\project\\rag-engine"),
        ({"shown": ["C:\\project\\rag-engine"]}, "C:\\project\\rag-engine"),
        ({"shown": [], "fails": True}, "메뉴를 읽지 못했다"),
        ({"shown": [_WANT], "two_boxes": True}, "입력창이 2개다"),
    ],
)
def test_켜진_폴더가_그것_하나로_읽히지_않으면_고쳤다고_하지_않는다(
    given: dict[str, object], cause: str
) -> None:
    said = _repair(**given)

    assert "고쳤다" not in said, said
    assert cause in said
    assert "앱의 마지막 폴더" in said


# 기계 전체의 열기 잠금(대기열 360, harness 티켓 014). 잠금을 쥔 쪽은 따로 띄운 pwsh 다. 같은
# 프로세스의 다른 스레드도 막히지만, 실제로 겨루는 것은 다른 세션의 pwsh 라 프로세스로 잰다. 잠금
# 이름은 사례마다 새로 지어 실제 열기와 겨루지 않고, `Global\` 머리는 실제 이름과 같게 둔다. 쥔 쪽은
# 잡았다는 표지 파일을 쓰고, 놓으라는 표지 파일이 생길 때까지(최대 60초) 쥐고 있다가 갈래대로
# 놓거나(`release`, 놓기 직전의 시각을 적는다) 놓지 않고 끝난다(`abandon`).
_HOLDER = r"""
$m = [System.Threading.Mutex]::new($false, $env:LOCK_NAME)
[void]$m.WaitOne()
Set-Content -LiteralPath $env:LOCK_HELD -Value held
$deadline = (Get-Date).AddSeconds(60)
while (-not (Test-Path -LiteralPath $env:LOCK_GO) -and (Get-Date) -lt $deadline) {
    Start-Sleep -Milliseconds 50
}
if ($env:LOCK_MODE -eq 'abandon') { [Environment]::Exit(0) }
Set-Content -LiteralPath $env:LOCK_RELEASED -Value ([DateTime]::UtcNow.Ticks)
$m.ReleaseMutex()
"""

_LOCKED = r"""
Invoke-SendLocked $given.name ([int]$given.timeout) { "acquired=$([DateTime]::UtcNow.Ticks)" }
"""

# 놓으라는 표지는 서버 안에서 핸들 하나를 열어 둔 뒤 1초 있다가 쓴다. 테스트 프로세스의 타이머로
# 쓰던 첫 판은 PC 가 바빠 서버가 늦게 뜨자 쥔 쪽이 먼저 놓거나 끝나 `waited=0s` 로 잡았다
# (2026-10-26. 쥔 쪽이 끝나면 핸들이 없어 뮤텍스도 사라진다). 그래서 기다림도 버려짐도 재지 못했다.
_AFTER_GO = (
    r"""
$keep = [System.Threading.Mutex]::new($false, $given.name)
$signal = Start-ThreadJob -ArgumentList $given.go -ScriptBlock {
    param($go)
    Start-Sleep -Milliseconds 1000
    Set-Content -LiteralPath $go -Value go
}
try {
"""
    + _LOCKED
    + r"""
} finally {
    $signal | Receive-Job -Wait -AutoRemoveJob
    $keep.Dispose()
}
"""
)


class _Holder:
    """잠금을 쥔 다른 pwsh 프로세스."""

    def __init__(self, tmp_path: Path, name: str, mode: Literal["release", "abandon"]) -> None:
        self.held = tmp_path / "held"
        self.go = tmp_path / "go"
        self.released = tmp_path / "released"
        env = {
            **os.environ,
            "LOCK_NAME": name,
            "LOCK_MODE": mode,
            "LOCK_HELD": str(self.held),
            "LOCK_GO": str(self.go),
            "LOCK_RELEASED": str(self.released),
        }
        self.proc = subprocess.Popen(
            ["pwsh", "-NoProfile", "-NonInteractive", "-Command", _HOLDER],
            env=env,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        deadline = time.monotonic() + _TIMEOUT_SEC
        while not self.held.exists():
            if self.proc.poll() is not None or time.monotonic() > deadline:
                self.close()
                pytest.fail("잠금을 쥘 pwsh 가 잡았다는 표지를 쓰지 못했다")
            time.sleep(0.05)

    def close(self) -> None:
        self.go.touch()
        try:
            self.proc.wait(timeout=_TIMEOUT_SEC)
        except subprocess.TimeoutExpired:
            self.proc.kill()
            self.proc.wait(timeout=10)


def _lock_name() -> str:
    return f"Global\\agent-os-open-session-test-{os.getpid()}-{time.monotonic_ns()}"


def _acquired(stdout: str) -> int:
    found = re.search(r"^acquired=(\d+)$", stdout, re.MULTILINE)
    assert found, stdout
    return int(found.group(1))


# 던질 때까지의 시간을 pwsh 안에서 잰다. 서버를 띄우는 시간이 들지 않는다. 쥔 쪽은 최대 60초 쥐므로,
# 받은 제한을 버리고 더 오래 기다린 판은 그만큼 늦게 던진다.
_LOCKED_TIMED = (
    "$watch = [System.Diagnostics.Stopwatch]::StartNew()\ntry {\n"
    + _LOCKED
    + '} catch { "threw=$($watch.ElapsedMilliseconds)|$($_.Exception.Message)" }\n'
)


def test_다른_프로세스가_잠금을_쥐고_있으면_제한_시간에_몸을_돌지_않고_멈춘다(
    tmp_path: Path,
) -> None:
    name = _lock_name()
    holder = _Holder(tmp_path, name, "release")
    try:
        completed = _call("Invoke-SendLocked", _LOCKED_TIMED, {"name": name, "timeout": 1})
    finally:
        holder.close()

    assert completed.returncode == 0, completed.stderr
    assert "acquired=" not in completed.stdout, "잠금을 잡지 못하고도 몸이 돌았다"
    found = re.search(r"^threw=(\d+)\|(.*)$", completed.stdout, re.MULTILINE)
    assert found, completed.stdout
    elapsed, message = int(found.group(1)), found.group(2)
    assert "1초 안에 잠금" in message
    assert "쏘지 않았다" in message
    # 제한은 1초다. 상한은 넉넉히 둔다(`.claude/rules/tests.md` 의 시간 단언).
    assert elapsed < 10_000, f"제한을 넘겨 기다렸다: {elapsed}ms"


def test_쥔_프로세스가_놓을_때까지_기다렸다가_잡고_몸을_돈다(tmp_path: Path) -> None:
    name = _lock_name()
    holder = _Holder(tmp_path, name, "release")
    given: dict[str, object] = {"name": name, "timeout": 30, "go": str(holder.go)}
    try:
        completed = _call("Invoke-SendLocked", _AFTER_GO, given)
    finally:
        holder.close()

    assert completed.returncode == 0, completed.stderr
    lock_line = re.search(r"^lock=\d\d:\d\d:\d\d\.\d{3} waited=[\d.]+s$", completed.stdout, re.M)
    assert lock_line, f"잡은 시각의 줄이 없다: {completed.stdout}"
    # 쥔 쪽이 놓기 직전에 적은 시각보다 몸이 늦게 돌았다. 기다리지 않은 판은 그 앞에 돈다.
    released = int(holder.released.read_text().strip())
    assert _acquired(completed.stdout) >= released, "쥔 쪽이 놓기 전에 몸이 돌았다"


def test_쥔_프로세스가_놓지_않고_끝나도_잡고_그_사실을_알린다(tmp_path: Path) -> None:
    name = _lock_name()
    holder = _Holder(tmp_path, name, "abandon")
    given: dict[str, object] = {"name": name, "timeout": 30, "go": str(holder.go)}
    try:
        completed = _call("Invoke-SendLocked", _AFTER_GO, given)
    finally:
        holder.close()

    assert completed.returncode == 0, completed.stderr
    assert "앞선 열기가 잠금을 놓지 않고 끝났다" in completed.stdout, completed.stdout
    _acquired(completed.stdout)


# 몸이 끝나거나 던져도 잠금을 놓는다. 같은 스레드는 쥔 잠금을 다시 잡을 수 있어 다른 스레드에서
# 잡아 본다. 그동안 핸들 하나를 열어 둔다. 마지막 핸들이 닫히면 잡은 스레드가 살아 있어도 뮤텍스가
# 사라져 다음 핸들이 새 뮤텍스를 잡으므로, 열어 두지 않으면 놓지 않은 판도 놓은 판처럼 보인다
# (2026-10-26 에 같은 이름을 잡고 놓지 않은 채 핸들을 닫은 pwsh 에서, 다른 pwsh 가 열어 둔 핸들이
# 없을 때는 잡았고 있을 때는 잡지 못한 것을 손으로 봤다).
_RELEASED = r"""
$keep = [System.Threading.Mutex]::new($false, $given.name)
try {
    try { Invoke-SendLocked $given.name 5 { if ($given.fail) { throw '몸이 던졌다' } } }
    catch { "threw=$($_.Exception.Message)" }
    $probe = Start-ThreadJob -ArgumentList $given.name -ScriptBlock {
        param($name)
        $m = [System.Threading.Mutex]::new($false, $name)
        try { if ($m.WaitOne(0)) { 'free'; $m.ReleaseMutex() } else { 'held' } }
        catch [System.Threading.AbandonedMutexException] { 'abandoned' }
        finally { $m.Dispose() }
    }
    "state=$($probe | Receive-Job -Wait -AutoRemoveJob)"
} finally { $keep.Dispose() }
"""


@pytest.mark.parametrize("body", ["끝남", "던짐"])
def test_몸이_끝나거나_던지면_잠금을_놓는다(body: str) -> None:
    given: dict[str, object] = {"name": _lock_name(), "fail": body == "던짐"}
    completed = _call("Invoke-SendLocked", _RELEASED, given)

    assert completed.returncode == 0, completed.stderr
    assert ("threw=몸이 던졌다" in completed.stdout) == (body == "던짐"), completed.stdout
    found = re.search(r"^state=(\w*)$", completed.stdout, re.MULTILINE)
    assert found, completed.stdout
    assert found.group(1) == "free", f"몸 뒤에 잠금을 놓지 않았다: {found.group(1)}"


# 몸(과 몸이 부르는 함수)은 `Invoke-SendLocked` 의 인자와 지역 변수를 보지 않는다. PowerShell 은
# 변수를 부른 쪽의 범위로 거슬러 찾으므로, 막지 않으면 `Send-Prompt` 의 `Wait-For` 기본값
# `$TimeoutSec` 이 그 함수의 `$timeoutSec` 이 된다(셀프 리뷰). 몸 안에서 보이는 이름을 바깥에서
# 보이는 이름과 견준다. 이름은 대소문자를 가리지 않아 `$timeoutSec` 은 바깥의 `$TimeoutSec` 과 같은
# 이름으로 세이므로, 그 값은 따로 본다.
_PRIVATE = r"""
$TimeoutSec = 30
$outer = $null
$outer = @(Get-Variable | ForEach-Object Name)
Invoke-SendLocked $given.name 5 {
    "timeout=$TimeoutSec"
    $inner = @(Get-Variable | ForEach-Object Name)
    "leaked=$(@($inner | Where-Object { $_ -notin $outer } | Sort-Object) -join ',')"
}
"""


def test_몸은_잠금_함수의_인자와_지역_변수를_보지_않는다() -> None:
    completed = _call("Invoke-SendLocked", _PRIVATE, {"name": _lock_name()})

    assert completed.returncode == 0, completed.stderr
    found = re.search(r"^leaked=(.*)$", completed.stdout, re.MULTILINE)
    assert found, completed.stdout
    assert found.group(1) == "", f"몸에 샌 이름: {found.group(1)}"
    timeout = re.search(r"^timeout=(\d*)$", completed.stdout, re.MULTILINE)
    assert timeout, completed.stdout
    assert timeout.group(1) == "30", f"몸이 바깥의 TimeoutSec 대신 {timeout.group(1)}을 봤다"


# 딥링크는 잠금 안에서만 쏜다. 이 스크립트의 `Start-Process` 는 딥링크만 연다. 스크립트의 AST 에서
# `Start-Process` 를 부르는 함수와 그 함수를 거쳐 부르는 함수를 모두 모으고(`fires=`), 함수 밖에서
# 그것들을 부르는 자리마다 그것을 감싼 `Invoke-SendLocked` 가 있는지 본다. 함수 안의 호출은 그
# 함수가 다시 모은 쪽에 들어 그 함수를 부르는 자리에서 본다. 보낸 뒤 기본값을 되돌리는 표지 딥링크
# (`Restore-DraftDefaults`)도 그렇게 잠금 안에 든다(2026-10-19 11:50:28 에 끼어든 것이 그 딥링크다).
_LOCKED_CALLS = r"""
$commandType = 'System.Management.Automation.Language.CommandAst' -as [type]
$functionType = 'System.Management.Automation.Language.FunctionDefinitionAst' -as [type]
$isCommand = { param($n) $n -is $commandType }.GetNewClosure()
$functions = @($ast.FindAll({ param($n) $n -is $functionType }.GetNewClosure(), $true))
$calls = @{}
foreach ($f in $functions) {
    $calls[$f.Name] = @($f.Body.FindAll($isCommand, $true) | ForEach-Object { $_.GetCommandName() })
}
$fires = @('Start-Process')
do {
    $more = @($functions | Where-Object {
        $_.Name -notin $fires -and @($calls[$_.Name] | Where-Object { $_ -in $fires }).Count
    } | ForEach-Object Name)
    $fires += $more
} while ($more.Count)
"fires=$((@($fires | Where-Object { $_ -ne 'Start-Process' }) | Sort-Object) -join ',')"
$isTarget = { param($n) $n -is $commandType -and $n.GetCommandName() -in $fires }.GetNewClosure()
foreach ($call in $ast.FindAll($isTarget, $true)) {
    $inFunction = $false
    $locked = $false
    for ($p = $call.Parent; $p; $p = $p.Parent) {
        if ($p -is $functionType) { $inFunction = $true }
        $isLock = $p -is $commandType -and $p.GetCommandName() -eq 'Invoke-SendLocked'
        if ($isLock) { $locked = $true }
    }
    if (-not $inFunction) { "$($call.GetCommandName())=$locked" }
}
"""


def test_딥링크는_잠금_안에서만_쏜다() -> None:
    completed = _call("", _LOCKED_CALLS, {})

    assert completed.returncode == 0, completed.stderr
    lines = completed.stdout.split()
    fires = [line.removeprefix("fires=") for line in lines if line.startswith("fires=")]
    assert len(fires) == 1, completed.stdout
    known = {"Open-MarkerDraft", "Restore-DraftDefaults", "Send-Prompt", "Set-Defaults"}
    assert known <= set(fires[0].split(",")), completed.stdout
    calls = [line for line in lines if not line.startswith("fires=")]
    assert {"Send-Prompt=True", "Set-Defaults=True"} <= set(calls), completed.stdout
    assert all(call.endswith("=True") for call in calls), completed.stdout


# `-PromptFile` 은 새 세션의 입력창에 그대로 실려 가는 파일이고 `-Folder` 는 신뢰
# 대화상자를 수락할 폴더의 기준이다. 둘을 스크립트가 스스로 좁혀야 좁은 허용 규칙
# (`.claude/settings.json`)을 열 수 있다(대기열 498).
_RESOLVE_PROMPT = """
Resolve-PromptFile $given.path $given.root
"""

_REPO_FOLDER = """
Test-RepoFolder $given.folder @($given.roots)
'ok'
"""


@pytest.fixture
def prompt_root(tmp_path: Path) -> Path:
    """`<임시 폴더>/claude` 를 흉내 낸 폴더. 안에 프롬프트 파일이 하나 있다."""
    root = tmp_path / "claude"
    (root / "session" / "scratchpad").mkdir(parents=True)
    (root / "session" / "scratchpad" / "prompt.md").write_text("/implement x\n", encoding="utf-8")
    return root


def _resolve(path: Path | str, root: Path) -> subprocess.CompletedProcess[str]:
    return _call("Resolve-PromptFile", _RESOLVE_PROMPT, {"path": str(path), "root": str(root)})


def _link_dir(link: Path, target: Path) -> None:
    """폴더 링크. 윈도에서는 권한이 필요 없는 junction, 그 밖에서는 심볼릭 링크."""
    if os.name == "nt":
        subprocess.run(
            ["cmd", "/c", "mklink", "/J", str(link), str(target)],
            check=True,
            capture_output=True,
            timeout=30,
        )
    else:
        link.symlink_to(target, target_is_directory=True)


def test_스크래치패드_아래의_프롬프트_파일은_받는다(prompt_root: Path) -> None:
    prompt = prompt_root / "session" / "scratchpad" / "prompt.md"

    completed = _resolve(prompt, prompt_root)

    assert completed.returncode == 0, completed.stderr
    assert completed.stdout.strip().lower() == str(prompt).lower()


def test_점점_경로는_정규화한_뒤_폴더_안이면_받는다(prompt_root: Path) -> None:
    detour = prompt_root / "session" / "scratchpad" / ".." / "scratchpad" / "prompt.md"

    completed = _resolve(detour, prompt_root)

    assert completed.returncode == 0, completed.stderr


def test_폴더_밖의_파일은_읽지_않고_멈춘다(prompt_root: Path) -> None:
    outside = prompt_root.parent / ".env"
    outside.write_text("API_KEY=x\n", encoding="utf-8")

    completed = _resolve(outside, prompt_root)

    assert completed.returncode == 1
    assert "아래가 아니다" in completed.stderr


def test_점점으로_폴더_밖으로_빠져나가는_경로는_멈춘다(prompt_root: Path) -> None:
    (prompt_root.parent / ".env").write_text("API_KEY=x\n", encoding="utf-8")
    escape = prompt_root / "session" / ".." / ".." / ".env"

    completed = _resolve(escape, prompt_root)

    assert completed.returncode == 1
    assert "아래가 아니다" in completed.stderr


def test_이름이_접두만_같은_형제_폴더는_폴더_안이_아니다(prompt_root: Path) -> None:
    sibling = prompt_root.parent / "claude-evil"
    sibling.mkdir()
    (sibling / "prompt.md").write_text("x\n", encoding="utf-8")

    completed = _resolve(sibling / "prompt.md", prompt_root)

    assert completed.returncode == 1
    assert "아래가 아니다" in completed.stderr


def test_없는_파일은_멈춘다(prompt_root: Path) -> None:
    completed = _resolve(prompt_root / "session" / "none.md", prompt_root)

    assert completed.returncode == 1
    assert "없다" in completed.stderr


def test_폴더_밖을_가리키는_링크가_낀_경로는_멈춘다(prompt_root: Path) -> None:
    secret = prompt_root.parent / "secret"
    secret.mkdir()
    (secret / ".env").write_text("API_KEY=x\n", encoding="utf-8")
    _link_dir(prompt_root / "session" / "door", secret)

    completed = _resolve(prompt_root / "session" / "door" / ".env", prompt_root)

    assert completed.returncode == 1
    assert "링크" in completed.stderr


def test_폴더_뿌리_자체가_링크이면_멈춘다(tmp_path: Path) -> None:
    elsewhere = tmp_path / "elsewhere"
    (elsewhere / "session").mkdir(parents=True)
    (elsewhere / "session" / ".env").write_text("API_KEY=x\n", encoding="utf-8")
    root = tmp_path / "claude"
    _link_dir(root, elsewhere)

    completed = _resolve(root / "session" / ".env", root)

    assert completed.returncode == 1
    assert "링크" in completed.stderr


def test_대체_데이터_스트림이_붙은_경로는_멈춘다(prompt_root: Path) -> None:
    prompt = prompt_root / "session" / "scratchpad" / "prompt.md"
    prompt.with_name("prompt.md:secret").write_text("x\n", encoding="utf-8")

    completed = _resolve(f"{prompt}:secret", prompt_root)

    assert completed.returncode == 1
    assert "대체 데이터 스트림" in completed.stderr


_REPO_ROOTS = ["C:\\project\\agent\\.claude\\worktrees\\x", "C:\\project\\agent"]


@pytest.mark.parametrize(
    "folder",
    [
        pytest.param("C:\\project\\agent", id="그대로"),
        pytest.param("C:/project/agent/", id="슬래시와_끝_구분자"),
        pytest.param("c:\\PROJECT\\Agent", id="대소문자"),
    ],
)
def test_저장소_뿌리와_같은_폴더는_받는다(folder: str) -> None:
    given: dict[str, object] = {"folder": folder, "roots": _REPO_ROOTS}

    completed = _call("Test-RepoFolder", _REPO_FOLDER, given)

    assert completed.returncode == 0, completed.stderr
    assert completed.stdout.strip() == "ok"


@pytest.mark.parametrize(
    "folder",
    [
        pytest.param("C:\\project", id="뿌리의_상위"),
        pytest.param("C:\\project\\agent\\src", id="뿌리_안의_하위"),
        pytest.param("C:\\project\\agent-other", id="접두만_같은_형제"),
        pytest.param("D:\\project\\agent", id="다른_드라이브"),
        pytest.param("C:\\Users\\User", id="아무_폴더"),
    ],
)
def test_저장소_뿌리가_아닌_폴더는_멈춘다(folder: str) -> None:
    given: dict[str, object] = {"folder": folder, "roots": _REPO_ROOTS}

    completed = _call("Test-RepoFolder", _REPO_FOLDER, given)

    assert completed.returncode == 1
    assert "저장소의 뿌리" in completed.stderr


def _send_prompt_text() -> str:
    source = SCRIPT.read_text(encoding="utf-8")
    start = source.index("\nfunction Send-Prompt {")
    return source[start : source.index("\nfunction ", start + 1)]


def test_보내기는_두_검사를_파일을_읽기_전에_부르고_링크를_따라가지_않고_읽는다() -> None:
    text = _send_prompt_text()

    assert "Test-RepoFolder $Folder" in text
    assert "Resolve-PromptFile $PromptFile" in text
    read = text.index("Get-Content")
    assert text.index("Test-RepoFolder") < read
    assert text.index("Resolve-PromptFile") < read
    assert "Get-Content -LiteralPath $promptPath" in text
    assert "$PromptFile -Raw" not in text


_ALLOW_PREFIX = (
    "pwsh -NoProfile -File C:\\project\\agent\\tools\\open_session.ps1 -Action send "
    "-Folder C:\\project\\agent -PromptFile "
)


def test_좁은_허용_규칙은_스킬이_가리키는_호출_모양과_글자가_같다() -> None:
    root = SCRIPT.parents[1]
    settings = json.loads((root / ".claude" / "settings.json").read_text(encoding="utf-8"))
    skill = (root / ".claude" / "skills" / "open-session" / "SKILL.md").read_text(encoding="utf-8")

    allow = settings["permissions"]["allow"]

    assert f"PowerShell({_ALLOW_PREFIX}*)" in allow
    assert _ALLOW_PREFIX in skill


def test_허용_규칙의_스크립트는_절대_경로다() -> None:
    """상대 경로이면 작업 폴더를 옮기고 같은 상대 경로에 만든 가짜 스크립트가
    같은 글자로 확인 없이 돈다."""
    root = SCRIPT.parents[1]
    settings = json.loads((root / ".claude" / "settings.json").read_text(encoding="utf-8"))

    scripts = [
        rule.split("-File ", 1)[1].split(" ", 1)[0]
        for rule in settings["permissions"]["allow"]
        if "open_session.ps1" in rule
    ]

    assert scripts, "open_session.ps1 을 가리키는 허용 규칙이 없다"
    assert all(re.match(r"^[A-Za-z]:\\", script) for script in scripts), scripts
