# 클라우드에서 새 세션을 연다

클라우드 세션(`printenv CLAUDE_CODE_REMOTE`가 `true`)이 `SKILL.md`의 순서 대신 따른다. 화면을 조작하지 않고 `mcp__claude-code-remote__create_session` 도구로 연다. 이 도구는 제목, 모델, 노력, 받아 올 브랜치, 푸시할 브랜치를 첫 턴 전에 받으므로 연 뒤에 바꾸거나 되돌릴 것이 없다(ADR 0029 이력 2026-12-29).

**메인 대화에서만 돈다.** 서브에이전트에도 이 도구가 보일 수 있지만, 서브에이전트는 열지 않고 지시문 전문을 보고에 싣는다. 도구의 스키마가 실려 있지 않으면 ToolSearch로 `select:mcp__claude-code-remote__create_session,mcp__claude-code-remote__list_sessions,mcp__claude-code-remote__get_session`을 부른다. 그래도 없으면 지시문 전문과 "사람이 새 세션에 붙여 넣는다" 한 줄을 보고하고 멈춘다.

## 순서

지시문이 여럿이면 `---` 줄로 갈라져 온다. 1은 전부를 놓고 한 번, 2~4는 열 지시문마다 하나씩 차례로, 5는 마지막에 한 번 한다.

1. **열 지시문을 고른다.** 아래 셋을 차례로 본다. 하나라도 걸린 지시문은 열지 않고 까닭을 5에 적는다. 끝: 지시문마다 연다·이미 열었다·열지 않는다 가운데 하나와 까닭이 있다.
   1. **줄.** "브랜치" 줄이 없거나 "모델" 줄에서 모델과 노력을 읽을 수 없으면 `next-session`이 덜 낸 지시문이다. 열지 않는다.
   2. **맡은 세션.** `get_session`(인자 없이)으로 이 세션의 ID를, `list_sessions`(`limit` 100, `mine` true)로 나머지를 읽는다. 실패하면 하나도 열지 않는다. 제목이 지시문의 "브랜치" 줄과 같은 다른 세션이 있으면 `get_session`으로 그 세션의 `sources`를 본다. 다른 저장소의 세션도 같은 목록에 있다. 이 저장소의 것이면 위에서부터 처음 맞는 줄대로 한다.

      | 그 세션 | 할 일 |
      |---|---|
      | 사용자가 그 브랜치를 이어받거나 다시 열라고 했다 | 연다 |
      | `session_status`가 `SESSION_STATUS_ARCHIVED`다 | 없는 것으로 친다 |
      | `parent_session_id`가 이 세션이다 | 이미 열었다(컨텍스트 압축 뒤 다시 들어왔을 때). 다시 열지 않고 4만 한다 |
      | `session_status`가 `SESSION_STATUS_PENDING`(만들어 준비 중)이나 `SESSION_STATUS_RUNNING`이거나, `status_bucket`이 `SESSION_STATUS_BUCKET_WORKING`이다 | 열지 않는다. 그 세션이 하고 있다. 검사나 백그라운드 작업을 기다리는 세션은 `SESSION_STATUS_IDLE`이면서 `WORKING`이다 |
      | `status_bucket`이 `SESSION_STATUS_BUCKET_BLOCKED`다 | 열지 않는다. 사용자의 답을 기다리고 있다 |
      | 그 밖이다(끝났거나 실패했다) | 아래 원격 확인으로 정한다 |

      목록은 만든 때의 순서라 한 쪽에 하루 남짓이 들고, 그보다 먼저 만든 세션은 돌고 있어도 보이지 않는다. 그래서 목록에 없는 브랜치도 원격을 본다. 열린 PR은 `gh api "repos/{owner}/{repo}/pulls?state=open&head={owner}:<브랜치>" --jq '.[].number'`로(`gh pr …`는 클라우드에서 막힌다), 브랜치는 `git ls-remote --exit-code origin refs/heads/<브랜치>`로 본다. 열린 PR이 있거나 브랜치가 이미 원격에 있으면 누가 시작한 일이라 열지 않는다. 지시문이 그 브랜치를 잇는 것이면(이 세션의 브랜치를 넘긴다, "이어받을 상태"가 그 브랜치의 일을 적었다) 연다.
   3. **상한 다섯.** 목록에서 `environment_kind`가 `anthropic_cloud`이고 `PENDING`·`RUNNING`이거나 `WORKING`인 세션을 저장소를 가리지 않고 센다. 이 세션은 뺀다. 다섯에서 그 수를 뺀 만큼만 앞에서부터 열고, 0 이하면 하나도 열지 않는다. 이 세션의 브랜치(`git branch --show-current`)를 넘기는 지시문은 이 세션의 자리를 잇는 것이라 상한으로 거르지 않는다. PC의 세션은 세지 않는다. 일을 넘기고 끝난 PC 세션(제목이 `(인계함)`으로 끝난다)이 `RUNNING`으로 남아 있었다(2026-12-29에 봤다).
2. **첫 메시지를 짓는다.** 첫 줄은 시작 프롬프트, 빈 줄 하나, 지시문 전문이다. 전문은 줄이거나 고치지 않는다. 시작 프롬프트가 이 저장소의 스킬을 부르는 슬래시 명령(`/<이름> <인자>`이고 `.claude/skills/<이름>/SKILL.md`가 있다)이면 그 한 줄만 아래 틀로 바꾼다. `<루트>`는 `git rev-parse --show-toplevel`의 출력이고, 인자가 없으면 `인자:`에서 끝난다. 그 밖의 줄은 그대로 둔다.

   ```
   .claude/skills/<이름>/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `<루트>`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: <인자>
   ```

   새 세션의 첫 턴 훅(`tools/hook_prompt_directive.py`)이 이 글을 글자로 읽는다. `tools/open_session.ps1`이 PC에서 짓는 글과 같고, 둘이 갈리면 시험이 빨강이다. 끝: 첫 메시지가 정해졌다.
3. **연다.** 새 세션은 저장소를 새로 받아 이 컨테이너의 파일을 보지 못한다. 지시문이 이 세션의 브랜치를 넘기는데 커밋하지 않은 변경이나 푸시하지 않은 커밋이 있으면 먼저 커밋하고 푸시한다. 검사가 빨개 커밋할 수 없으면 열지 않고, 무엇이 막았는지 5에 적는다. `create_session`을 아래 인자로 한 번 부른다.

   | 인자 | 값 |
   |---|---|
   | `title`, `outcome_branch` | 둘 다 지시문의 "브랜치" 줄 |
   | `source_url` | 이 세션의 `sources`에 있는 주소(`https://github.com/<owner>/<repo>`) |
   | `source_revision` | 그 브랜치가 원격에 있으면 그 브랜치, 없으면 기준 브랜치의 이름(`dev`. `hotfix/*`면 `main`) |
   | `model` | "모델" 줄의 이름을 ID로 바꾼 것. 소문자로 쓰고 빈칸과 점을 하이픈으로 바꾼 뒤 앞에 `claude-`를 붙인다. `Sonnet 5.6`은 `claude-sonnet-5-6` |
   | `effort` | "모델" 줄의 노력 |
   | `prompt` | 2의 첫 메시지 |

   `outcome_branch`를 빼면 새 세션은 앱이 지은 `claude/<이름>` 브랜치에만 푸시하라는 지시를 받고, 커밋 검사(`tools/check_ticket.py`)는 그 이름에서 티켓 작업의 커밋을 막는다. `source_revision`을 빼면 기본 브랜치인 main에서 시작한다. 권한 모드와 환경은 적지 않는다. 이 세션의 것을 잇는다. 끝: 응답에 새 세션의 `id`가 있다.
4. **맞는지 본다.** 연 직후 `get_session`에 그 `id`를 주어 `session_context`의 `model`, `effort_level`, `sources`의 `revision`, `outcomes`의 브랜치가 3의 값인지 본다. 1분 뒤(Bash의 `sleep 60`) 한 번 더 불러 첫 턴이 돌았는지 본다. `external_metadata`의 `last_served_model`이 3의 모델이면 돌았다. `SESSION_STATUS_PENDING`이면 준비 중이다. `status_bucket`이 `SESSION_STATUS_BUCKET_FAILED`이거나, 턴이 끝났는데 `last_served_model`이 없으면 시작하지 못한 것이다(쓸 수 없는 모델 ID는 만들 때가 아니라 첫 턴에서 실패할 수 있고, 첫 턴 훅은 폴더가 다르면 막는다). 다르거나 시작하지 못했어도 고치거나 다시 열지 않고 5에 적는다. 이미 연 세션을 압축 뒤에 다시 보는 것이면 `outcomes`는 견주지 않는다. 그 세션이 브랜치를 바꾸면 따라 바뀐다. 끝: 값 넷과 첫 턴의 상태를 적을 수 있다.
5. **보고하고 멈춘다.** 연 세션마다 제목, `https://claude.ai/code/<id>`, 모델과 노력, 첫 턴의 상태를 한 줄로 적는다. 열지 않은 지시문은 까닭과 전문을 적고, 상한 때문이면 "자리가 나면 열라고 말해 달라"를 더한다. 사람이 열라고 하면 그 지시문들로 1부터 다시 돈다. 새 세션에 메시지를 보내거나 그 질문에 답을 만들지 않는다. 끝: 보고가 나갔고 이 세션은 턴을 끝낸다.

## 막히면

`create_session`이 거부되거나 실패하면 다시 치지 않고, 다른 도구(`send_message`, `create_trigger`, `spawn_task`)로 돌아가지도 않는다. 까닭과 지시문 전문을 보고하고 멈춘다. 응답 없이 끊겨 만들어졌는지 모르면 1의 목록에서 `parent_session_id`가 이 세션인 것을 찾아 가른다.

세션이 연 세션이 또 세션을 여는 깊이에는 한도가 있어 보인다. 이 세션의 `get_session` 응답에 `lineage`의 `depth`와 `limit`이 나온다(사람이 연 세션에서 0과 8이었다. 한도에 닿아 보지는 않았다). 그 까닭으로 거부되면 사람이 새 세션을 만들어 지시문을 붙여 넣으면 된다고 보고한다.
