# open-session-denied-path: 허용 규칙에 글자가 맞는 인계 열기도 분류기가 거부할 수 있다는 것을 문서로 확인하고, 거부됐을 때의 길을 handoff.md에 정한다

**What to build:** 인계 열기(`pwsh -NoProfile -File C:\project\agent\tools\open_session.ps1 -Action send …`)를 자동 모드 분류기가 거부해 인계를 못 한 일이 스물세 번 있었다. `.claude/settings.json` 25행의 허용 규칙과 글자까지 맞은 호출도 거부됐다(대기열 항목의 8·11·15·16회차). 이 티켓은 두 가지를 한다.

1. 허용 규칙에 맞는 호출도 분류기가 거부할 수 있는지 공식 문서 원문으로 확인해 아래 "문서 확인"에 남긴다.
2. 거부할 수 있다는 답이 나왔으므로 `.claude/skills/next-session/handoff.md` 4의 열기 단계에 분류기가 거부했을 때의 길을 더한다. 길은 이 세션이 할 일(제목 되돌리기, `인계 못함` 기록, 거부된 정책 이름과 지시문이 든 일지 경로를 사람에게 보이기, 다시 열지 않고 이 세션에서 잇기)까지다. 사람이 고를 몫(권한 모드를 바꾸기, 사람이 지시문을 대신 붙여 넣어 열기, 사람이 대화에서 호출과 대상을 이름 붙여 말해 이 세션이 다시 열게 하기)은 이 티켓이 고르지 않고 handoff.md가 사람에게 그대로 내놓게 한다.

## 문서 확인

공식 문서 두 쪽을 2026-11-30에 읽었다(`https://code.claude.com/docs/en/permission-modes`의 "How the classifier evaluates actions"와 `https://code.claude.com/docs/en/auto-mode-config`의 "Suspend shell allow rules"). 읽은 것이고 이 PC에서 분류기를 따로 재지 않았다.

- 허용 규칙에 맞는 호출은 기본으로 분류기 앞에서 처리된다. 문서의 말은 "Actions matching your allow, ask, or deny rules resolve immediately, with these exceptions"이고 예외 목록(보호 경로 쓰기, `rm`·`rmdir`의 중요 경로 삭제, 호스트 허용이 붙은 셸 명령 등)에 `pwsh -File <스크립트>` 호출은 없다.
- 그러나 자동 모드에 들 때 넓은 허용 규칙이 버려진다. 문서의 말은 "On entering auto mode, broad allow rules that grant arbitrary code execution are dropped"이고 버려지는 것의 예에 "Some wildcarded paths, like Bash($HOME/bin/*) or PowerShell(C:\tools\x.exe *)"가 든다. 이 저장소의 규칙은 스크립트 경로와 고정 인자 뒤에 `-PromptFile *`로 끝나 이 예와 모양이 가깝다. 문서는 어떤 와일드카드 경로 규칙이 버려지고 어떤 것이 남는지 적지 않는다. 그래서 이 규칙이 버려지는지는 문서만으로 가르지 못한다. 규칙이 버려지면 호출은 분류기가 본다.
- 좁은 규칙이 남아도 문서는 "A narrow rule can still let a destructive argument through without the classifier seeing it"라고만 적고, 분류기가 허용 규칙에 맞은 호출을 뒤집지 않는다고 약속하지는 않는다.
- 이 PC의 사용자 설정은 `permissions.defaultMode`가 `auto`이고 `autoMode` 블록과 `classifyAllShell`이 없다(키 이름만 읽었다). 그러므로 `classifyAllShell`이 허용 규칙을 멈춰 거부했다는 설명은 아니다.
- 분류기가 판정을 내지 못해 막는 갈래도 문서에 있다. 문서의 말은 "A dim `Not run · auto mode's check had no usable answer` row ... means Claude Code blocked the call without a verdict from the classifier"이고 문서는 이 갈래를 정책 이름이 붙는 거부와 따로 가른다(대기열 항목의 12·13회차가 "사유 없이 거부"로 적힌 것이 이 갈래인지는 재지 않았다). 같은 쪽 `https://code.claude.com/docs/en/errors`의 "Auto mode cannot determine the safety of an action"은 이 갈래를 분류기 모델의 일시 장애로 적고 "Wait a moment and then try this action again"을 처방한다. handoff.md는 이 갈래를 거부와 갈라 잠시 뒤 한 번만 다시 치게 하고, 또 판정하지 못하면 `분류기가 판정하지 못했다`로 적게 한다. 이름 없이 막힌 거부는 정책 이름 자리에 `이름 없음`을 적는다.
- 분류기의 거부 사유는 정책 이름 하나다. 문서는 `Destructive or Unwanted Actions`, `Sensitive Information Leakage`, `Unauthorized Access`, `Undermining Oversight`, `Unsanctioned Communication` 다섯을 들고 "The policy name is only a category"라고 적는다. 대기열 항목에 적힌 사유(`Unsanctioned Communication`, `Destructive or Unwanted Actions`, `Undermining Oversight`)가 모두 이 다섯 안에 든다.
- 거부된 뒤의 길은 문서에 이렇게 있다. 터미널 세션에서는 거부된 호출을 `/permissions`의 "Recently blocked" 탭에서 사람이 승인하면 다시 시도할 수 있다. 데스크톱 앱에는 그 탭이 없다. 문서의 말은 "In the desktop app, /permissions has no Recently blocked tab. To let Claude retry an action you did intend, name the action and its specifics in your next message"이고, `open-session`은 데스크톱 앱에서만 돌므로 이 저장소의 길은 대화에서 호출과 대상을 이름 붙여 말하는 것이다(처음 쓴 판은 이 문장을 놓쳐 탭이 앱에 있는지 문서가 말하지 않는다고 적었고, 셀프 리뷰의 명세 축이 짚어 원문을 다시 읽고 고쳤다). 승인은 허용 규칙을 더하지 않으므로 다시 시도한 호출은 분류기를 다시 거친다("In auto mode, a retried action goes through the check again, so it can be blocked again"). 연속 3번 또는 모두 20번 거부되면 자동 모드가 멈추고 사람에게 묻는 방식으로 돌아가며 그 문턱은 바꿀 수 없다. `autoMode`의 `allow`·`environment`·`soft_deny`·`hard_deny`·`classifyAllShell`은 `~/.claude/settings.json`과 관리 설정과 `--settings`에서만 읽고 프로젝트의 `.claude/settings.json`에서는 읽지 않는다. 문서는 데스크톱 앱의 `/permissions`에 Auto mode 탭도 없다고 적는다.

따라서 답은 "거부할 수 있다"이다. 근거는 둘이다. 문서는 넓은 규칙만 버려진다고 하고 이 규칙이 그 예와 모양이 가까운지는 가르지 않으며, 대기열 항목은 글자까지 맞은 호출이 실제로 거부된 회차(8·11·15·16)를 적는다. 문서만으로는 거부를 증명하지 못하고, 기록된 거부가 이 결론을 받친다. 허용 규칙은 이 길을 열어 주지 않고, 규칙을 더 넣어 풀 수 있다고 기대하지 않는다.

## 사용자에게 넘기는 몫

이 티켓은 다음을 고르지 않는다.

- **권한 모드.** 자동 모드(안전 검사기가 호출을 하나씩 판정하는 방식)를 쓰지 않거나 `~/.claude/settings.json`의 `autoMode`(검사기에 "이 호출은 믿어도 된다"고 알리는 설정)에 항목을 넣는 것은 사용자의 보안 설정이다.
- **사람이 대신 치기.** 인계 열기가 거부될 때마다 사람이 일지의 지시문을 새 세션에 붙여 넣을지, 대화에서 호출과 대상을 이름 붙여 말해 이 세션이 다시 열게 할지, 이 세션에서 그냥 이을지는 사용자가 고른다.
- **호출 모양 바꾸기.** 와일드카드 없는 규칙(고정 파일 이름으로 지시문을 쓰고 `-PromptFile` 값을 고정)으로 바꾸면 문서가 말하는 "좁은 규칙"에 들 가능성이 있다. 이것은 스크립트와 스킬 세 파일을 고치는 설계이고 효과를 문서만으로 알 수 없어 이 티켓에 넣지 않는다.

**대기열:** open-session-send-denied-despite-allow-rule

**Status:** done

## 수용 기준

- [x] 허용 규칙에 맞는 호출도 분류기가 거부할 수 있는지를 공식 문서 원문으로 확인해 위 "문서 확인"에 남겼다. 읽은 것과 재지 않은 것이 갈려 적혀 있다
- [x] `handoff.md` 4의 열기 단계에 분류기가 호출을 거부했을 때의 길이 있다. 이 세션이 하는 일과 사람에게 내놓는 선택이 갈려 있고, 사람의 선택을 이 세션이 고르지 않는다. 사유가 없는 거부(`이름 없음`)와 사람이 다시 열라고 말한 뒤의 순서가 정해져 있다
- [x] 사용자가 고를 몫(권한 모드, 사람이 대신 치기, 호출 모양 바꾸기)이 "사용자에게 넘기는 몫"에 있고 이 PR이 고르지 않았다
- [x] 검증 명령이 모두 초록이다(손으로 치는 명령 전부와 `uv run python tools/run_checks.py`. 커밋 직전의 pre-commit이 갈음하는 것은 그 결과로 갈음한다)
