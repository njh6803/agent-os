# 2026-12-22 (15:51) ADR 0064에 portal-login의 순서가 바뀐 이력과 포인터 둘을 더한다

클라우드 세션이고 브랜치는 앱이 정한 `claude/funny-pasteur-e13e3v`다. 지시문 없이 연 세션이다. 기준 커밋 `0deb78d9`(`origin/dev`). 커밋 직전에 `origin/dev`가 `12de426`으로 움직여 이 브랜치를 그 끝으로 옮겼다(아래 "커밋 직전에 기준 브랜치가 움직였다"). 파일 이름과 이 머리의 시각은 컨테이너의 시계(`date`)이고 UTC다.

## 사용자 프롬프트

> 사용자: ADR 0064의 본문 문장 둘이 2026-12-17부터 사실과 다른데, 그 ADR에 이력도 `(바뀜: …)` 포인터도 없다. 고쳐 달라.
>
> ## 무엇이 어긋났나
>
> 파일: `docs/adr/0064-widget-admin-server-keeps-widget-settings-in-its-own-postgres-and-operators-register-them-on-a-widget-admin-ui-with-agent-os-accounts.md`
>
> 1. 결정 "기능 행"의 문장: "그 행과 그 뒤의 portal-login이 운영자 로그인(admin-login)과 나란히 갈 수 있다."
> 2. Consequences "순서"의 문장 가운데 "widget-admin-server 뒤에 widget-login-state, portal-login, step-up-login이 차례로 서고" 부분.
>
> 2026-12-17에 portal-login의 명세를 쓰면서 portal-login이 portal-admin을 기다리게 됐다. 근거는 `.scratch/portal-login/plan.md`의 "명세가 정한 것(2026-12-17 …)" 대목에 있는 "`**Blocked by:**`에 portal-admin을 더했다"는 문장이다. portal-admin은 admin-login을 기다리므로(`.scratch/portal-admin/plan.md`의 `**Blocked by:**` 줄), portal-login은 admin-login과 나란히 갈 수 없다.
>
> ## 할 일
>
> - `.claude/rules/adr.md`를 Read 도구로 열어 포인터 규칙을 따른다(명세가 ADR 본문의 사실을 거짓으로 만들었을 때: 그 ADR의 이력에 무엇이 바뀌었는지와 명세의 경로를 적고, 본문 문장 바로 뒤에 `(바뀜: 이력 YYYY-MM-DD "제목")` 포인터를 단다. 제목은 이력의 `###` 줄에서 날짜 뒤를 글자 그대로 옮긴다).
> - 먼저 위 두 문장이 지금도 포인터 없이 남아 있는지, 그리고 기능 계획의 `**Blocked by:**` 줄이 위 설명과 같은지 확인한다. 이미 고쳐져 있으면 아무것도 바꾸지 않고 그렇게 보고한다.
> - ADR 0064에 이력 항목 하나를 더하고 두 문장 뒤에 포인터를 단다. 본문의 다른 글자는 고치지 않는다.
> - 같은 ADR의 다른 문장에 ADR 0069 포인터가 이미 달려 있을 수 있다(portal-login-admin과 portal-login의 앞뒤가 바뀐 것). 그 포인터는 건드리지 않는다.
>
> ## 끝났다고 볼 기준
>
> - `uv run python tools/check_adr_pointers.py`가 종료 코드 0으로 끝난다.
> - `uv run python tools/check_md_tables.py`와 `uv run python tools/check_line_separators.py`도 종료 코드 0이다.
> - 저장소의 작업 규약(`CLAUDE.md`)대로 커밋 전에 `/code-review`로 셀프 리뷰를 한다.

## 고치기 전에 확인한 것

모두 기준 커밋의 파일을 읽어 봤다.

- ADR 0064 34행(결정 "기능 행")의 "그 행과 그 뒤의 portal-login이 운영자 로그인(admin-login)과 나란히 갈 수 있다." 뒤에 포인터가 없었다.
- 62행(Consequences "순서")의 "widget-admin-server 뒤에 widget-login-state, portal-login, step-up-login이 차례로 서고, portal-admin은 admin-login과 widget-login-state가 모두 끝난 뒤에 선다." 뒤에도 포인터가 없었다.
- 그 ADR의 이력은 2026-12-14 항목이 마지막이고, portal-login의 순서를 적은 항목이 없었다.
- `.scratch/portal-login/plan.md` 3행은 `**Blocked by:** pilot-portal, widget-login-state, portal-admin`이고, 본문의 "명세가 정한 것(2026-12-17 …)" 대목에 "`**Blocked by:**`에 portal-admin을 더했다"가 있다. 그 줄을 바꾼 커밋은 명세를 쓴 `c48e5e3`(PR 733)이다(`git show c48e5e3 -- .scratch/portal-login/plan.md`로 봤다).
- `.scratch/portal-admin/plan.md` 3행은 `**Blocked by:** widget-admin-server, admin-login, widget-login-state`다.
- 이 브랜치의 ADR 0064에는 ADR 0069 포인터가 없었다. 그때 `docs/adr/`에 0069 파일도 없었다. ADR 0069 포인터는 그때 PR이 없던 다른 클라우드 세션의 브랜치 `origin/claude/peaceful-curie-am9hpo`(커밋 `c121476`)에만 있었다. 그 뒤에 그 브랜치가 번호를 0070으로 옮겼다(아래 "나란히 도는 브랜치").

## 쓴 것

`.claude/rules/adr.md`를 Read로 열고, 이력을 쓰기 전에 Skill 도구로 `domain-modeling`을 불렀다. 새 용어도 새 ADR도 없다.

- ADR 0064 `## 이력` 끝에 `### 2026-12-22 portal-login이 portal-admin을 기다리게 되어 admin-login과 나란히 가지 못한다`를 더했다. 무엇이 바뀌었는지(portal-login이 portal-admin을, 그래서 admin-login을 기다린다), 명세의 경로(`.scratch/portal-login/spec.md`의 "선행 기능에 기대는 것"), 맞지 않게 된 본문 문장 둘, 포인터를 달지 않은 자리와 그 까닭을 적었다.
- 34행과 62행의 두 문장 바로 뒤에 `(바뀜: 이력 2026-12-22 "portal-login이 portal-admin을 기다리게 되어 admin-login과 나란히 가지 못한다")`를 달았다. 본문의 다른 글자는 고치지 않았다.

## 판단한 것

- **브랜치 이름.** 저장소 규약으로는 ADR과 일지만 바꾸는 일이 면제 모양이라 티켓 없이 `docs/<slug>` 브랜치다(`docs/agents/issue-tracker.md` 규약 첫 항목, 선례는 PR 527의 `docs/adr-0051-doc-permission-answer`). 세션을 여는 훅도 앱이 만든 `claude/<이름>` 브랜치의 이름을 바꾸라고 알렸다. 그러나 이 클라우드 세션은 앱이 정한 브랜치에만 올리게 되어 있어 이름을 그대로 둔다. 같은 날의 다른 클라우드 세션도 그렇게 했다(브랜치 `origin/claude/peaceful-curie-am9hpo`의 `docs/journal/2026-12-22-1236-portal-login-admin-design.md` 3행에서 읽었다. 그 일지는 이 브랜치에 없다). 바뀐 파일이 모두 면제 모양이라 커밋 검사는 판정 4에서 지난다(`tools/check_ticket.py`의 독스트링을 읽었다).
- **이력의 날짜.** 사실이 바뀐 날은 2026-12-17이고 이력을 쓴 날은 2026-12-22다. 이력의 `###` 줄은 쓴 날로 적고, 바뀐 날은 이력의 첫 문장에 적었다.
- **둘째 포인터의 자리.** 사용자가 짚은 것은 문장의 앞 절이고, 규칙은 포인터를 문장 바로 뒤에 달게 한다. 그 문장의 끝("… 모두 끝난 뒤에 선다.") 뒤에 달았다. 뒷 절(portal-admin이 admin-login과 widget-login-state 뒤에 선다)은 그대로라는 것을 이력에 적었다.
- **포인터를 달지 않은 자리.** Consequences "명세가 짓는 것"의 조건을 단 문장들, Considered Options의 거부한 안의 근거, Consequences "다른 행"의 그때 기능 계획을 고친 기록에는 달지 않았다. 까닭은 이력에 적었다.

## 나란히 도는 브랜치

처음 봤을 때는 이랬다. `origin/claude/peaceful-curie-am9hpo`(그때 PR 없음, 커밋 `c121476`. portal-login-admin의 설계를 ADR 0069로 남긴 커밋이다)가 ADR 0064의 여러 줄에 `(바뀜: ADR 0069)` 포인터를 달았고, 그 ADR 0069는 그때 열려 있던 PR 751(`docs/answer-eval-design`)의 ADR 0069와 번호도 겹쳤다.

커밋 직전에 다시 보니 달라져 있었다. PR 751이 dev에 병합됐고(`12de426`), 그 브랜치는 번호를 0070으로 옮긴 커밋 `d62143d`를 더해 PR 753을 열었다. 번호 겹침은 그쪽에서 풀렸다. 그 브랜치가 ADR 0064에 단 `(바뀜: ADR 0070)` 포인터는 열이고 자리는 23·24·32·34·35·62·66·67·70행이다(32행에 둘. `git grep -n -o`로 그 브랜치의 파일을 봤다). 34행과 62행은 이 브랜치도 고친 줄이다. 문단 하나가 한 줄이라, 두 브랜치 가운데 늦게 병합되는 쪽에서 그 두 줄이 충돌한다. 두 쪽이 단 포인터는 서로 다른 문장 뒤라 둘 다 남기면 된다. `.scratch/portal-login/spec.md`는 그 브랜치가 5행에 문단을 더한 것이라 이 브랜치가 고친 17행과 줄이 겹치지 않는다. 이 브랜치의 일이 아니라 고치지 않았고 사용자에게 알린다.

## 셀프 리뷰 (`/code-review`)

고정점은 `origin/dev`이고 base는 `0deb78d9`다. 범위는 파일 하나(ADR 0064), 커밋 0개, 미추적 0개였다(일지는 리뷰를 띄운 뒤에 만들어 범위에 들지 않았다). 표준 축은 sonnet·high로, 명세 축은 모델을 주지 않고 띄웠다. 명세는 티켓이 없어 사용자 프롬프트를 요구로 넘겼다.

### 표준 축의 보고

Critical·Major 없음. Minor 셋, Nit 하나였다(서브에이전트의 보고를 줄여 옮긴다).

1. Minor. 새 이력 첫 문단의 "portal-admin의 티켓 둘이 끝난 모양에 기대기 때문이다"가 셋 가운데 둘만 적었다. 명세의 "선행 기능에 기대는 것"은 끝난 티켓 13(운영자 문)에도 기댄다고 적고, "둘"은 명세를 쓸 때 아직 열려 있던 것이다.
2. Minor. `.scratch/portal-login/spec.md` 17행의 "이 명세가 ADR에 더한 이력은 넷이다(ADR 0065에 하나, ADR 0059에 셋)"가 이번 ADR 0064 이력을 세지 않는다.
3. Minor. 병합되지 않은 브랜치 `claude/peaceful-curie-am9hpo`가 ADR 0064의 34행과 62행에 `(바뀜: ADR 0069)`를 달아 충돌이 나고, 그 브랜치가 portal-login의 Blocked by에 portal-login-admin을 더해, 먼저 병합되면 새 이력의 "다른 행의 순서는 그대로다"와 차례를 적은 문장을 다시 봐야 한다.
4. Nit. "계정 문장을 넣는 길은 짓지 않았다"는 portal-login이 구현 전이라 "짓지 않기로 했다"가 맞다.

확인했다고 적은 것: 본문에서 거짓이 되거나 범위가 바뀌는 문장은 34행과 62행 둘뿐이다(23·35·55·66·70행의 portal-login 문장은 그대로 참이거나 달지 않는 것에 든다). 기준 커밋의 `**Blocked by:**` 줄로 차례가 맞다. `c48e5e3`(PR 733)이 명세를 쓰고 Blocked by에 portal-admin을 더했으며 ADR 0064는 건드리지 않았다. 따옴표 인용 둘과 절 이름이 원문 그대로다. 포인터는 문장 바로 뒤에 있고 제목이 `###` 줄과 같으며 diff는 더한 것뿐이다.

### 표준 축의 판정

- 1은 맞다. 명세 453~458행을 읽으니 기대는 것이 넷(열린 티켓 15·16, 끝난 티켓 13, 끝난 widget-login-state)이고 "이 명세가 기대는 둘은 아직 열려 있다"고 적혀 있다. 고쳤다.
- 3의 앞 절(충돌)은 위 "나란히 도는 브랜치"에 적은 그대로이고 이 브랜치에서 풀 수 없다. 뒷 절은 맞다. "다른 행의 순서는 그대로다"는 그 브랜치가 병합되면 낡는 보편 주장이라 뺐다. 차례를 적은 문장은 네 행의 앞뒤라 그 브랜치가 병합된 뒤에도 참이다(그 브랜치의 `.scratch/portal-login/plan.md`와 `.scratch/portal-login-admin/plan.md`의 `**Blocked by:**` 줄을 `git diff`로 읽었다).
- 4는 맞다. 고쳤다.
- 2는 아래 "남긴 것과 고친 것"에서 명세 축의 보고와 함께 판정한다.

### 고친 것 (새로 쓴 문장의 원문)

- "그 명세가 명세를 쓸 때 아직 열려 있던 portal-admin의 티켓 둘이 끝난 모양에 기대기 때문이다."
- "이 이력이 적는 것은 portal-login이 서는 자리 하나다."(행을 나눈 결정과 다른 행의 순서가 그대로라고 적었던 문장을 대신한다. 그 문장은 지웠다.)
- "portal-login이 먼저 끝나는 동안은 생기지 않아 계정 문장을 넣는 길은 짓지 않기로 했다"

### 명세 축의 보고

Critical·Major 없음. Minor 하나, Nit 둘이었다(서브에이전트의 보고를 줄여 옮긴다. 이 축은 위 "고친 것"을 반영하기 전의 판을 봤다).

1. Minor. 이력의 날짜 2026-12-22가 UTC 날짜다. 파일을 고친 시각은 한국 시각으로 2026-12-23 00:55이고, 저장소의 날짜는 한국 시각을 따라 왔다. 시간대를 정한 규칙 문장은 찾지 못했다고 했고, 판단을 본 세션과 사용자에게 넘겼다.
2. Nit. "portal-admin의 티켓 둘이 끝난 모양에 기대기 때문이다"는 "아직 열려 있던 티켓 둘"이 정확하다(표준 축의 1과 같다).
3. Nit. "포인터를 달지 않은 자리" 문단에 같은 꼴의 문장 하나가 빠졌다. 결정 "승인 때 함께 확인받는 세부"의 끝 문장이다. 여전히 참이라 포인터는 필요 없다.

빠지거나 덜 된 요구는 없고 요구에 없는 변경도 없다고 했다(이력 끝의 두 문단은 "이력 항목 하나" 안으로 봤다). 확인했다고 적은 것: 포인터 둘이 두 문장 바로 뒤에 있고 제목이 `###` 줄과 글자 그대로다. 포인터 둘과 새 이력을 빼면 본문이 base와 같고 지워진 글자가 없다. 따옴표 인용이 모두 원문에 있다. "문장 둘"이 맞고 셋째는 없다(ADR 0046·0050·0059·0060·0061·0065의 본문에도 같은 순서를 적은 문장이 없다고 했다). 검사 셋을 다시 돌려 모두 종료 코드 0이었다고 했다. `domain-modeling`을 불렀는지는 diff로 알 수 없다고 했다(불렀다. 위 "쓴 것").

### 명세 축의 판정

- 1은 고치지 않았다. 일지 이름의 규칙은 Bash의 `date`로 짓게 하고(`docs/constitution/operations.md` 브랜치와 병합), 이 컨테이너의 `date`는 UTC다. 이력의 날짜를 정한 규칙은 찾지 못해 일지와 같은 시계로 맞췄다. 같은 날의 다른 클라우드 세션도 컨테이너의 시계로 적었다(그 브랜치의 커밋 `c121476`의 시각이 2026-12-22 15:32 +0000이고 ADR 0069의 `date:`와 일지 머리가 2026-12-22다. `git log -1 --format=%ci`와 `git show`로 봤다). 한국 시각으로는 2026-12-23이라는 것을 사용자에게 알린다.
- 2는 표준 축의 1로 이미 고쳤다.
- 3은 맞다. 본문 35행에 같은 꼴의 문장이 있다. 문단에 그 절의 이름을 더했다.

### 남긴 것과 고친 것 (두 축을 받은 뒤)

- 고친 것: 이력의 "포인터를 달지 않은 자리" 문단의 첫 문장을 "결정 "승인 때 함께 확인받는 세부"와 Consequences "명세가 짓는 것"이 portal-login과 portal-admin 가운데 뒤에 끝나는 행의 명세에 맡긴 문장들과, …"로 고쳤다.
- 고친 것(표준 축의 2): `.scratch/portal-login/spec.md` 17행 문단의 끝에 세 문장을 더했다. "이 넷 밖에 하나가 더 있다. 이 명세가 이 기능을 portal-admin 뒤에 세운 것("선행 기능에 기대는 것")이 ADR 0064 본문의 문장 둘을 맞지 않게 했는데, 명세를 쓸 때 그 이력을 쌓지 않아 2026-12-22에 따로 더했다. ADR 0064의 이력 2026-12-22 "portal-login이 portal-admin을 기다리게 되어 admin-login과 나란히 가지 못한다"이고 포인터는 두 자리다(결정 "기능 행"과 Consequences "순서")." 그 문단은 이 명세 때문에 생긴 ADR 이력을 세는 자리이고 명세는 아직 티켓으로 쪼개지 않은 살아 있는 문서다. 머리의 "넷"은 그 명세의 작업이 더한 수라 그대로 두었다. 사용자가 짚은 파일은 ADR 0064 하나라, 명세에 더한 것을 사용자에게 따로 알린다.
- 남긴 것: 이력의 날짜를 한국 시각의 날짜로 바꾸는 일(위 판정 1). 다른 브랜치와의 줄 충돌(위 "나란히 도는 브랜치"). 둘 다 사용자에게 알린다.

### 다시 돌린 명령

고친 뒤에 셋을 하나씩 다시 쳤고 셋 다 종료 코드 0이었다(명령 뒤에 `echo`로 종료 코드를 찍어 봤다).

- `uv run python tools/check_adr_pointers.py`
- `uv run python tools/check_md_tables.py`
- `uv run python tools/check_line_separators.py`

포인터 검사가 새 포인터를 보는지는 `docs/adr`를 세션 스크래치패드에 베껴 34행 포인터의 제목 끝을 바꾼 사본으로 봤다. 그 사본에서는 "가리킨 이력 제목이 없다"를 찍고 종료 코드 1이었다(손으로 봤다. `uv run python tools/check_adr_pointers.py <사본 폴더>`).

ADR 본문에서 지워진 글자가 없는 것은 `git diff --word-diff=porcelain 0deb78d9 -- docs/adr/0064-*.md`의 `-` 줄이 0개인 것으로 봤다.

## 그 밖에 돌린 것

- `uv run python tools/sibling_overlap.py`: 종료 코드 0. 형제로 `origin/dev`의 `0deb78d`와 PR 751을 찍었고, 번호 겹침도 함께 고친 파일도 없다고 찍었다. PR이 없는 브랜치 `claude/peaceful-curie-am9hpo`는 이 도구가 보지 않는다(위 "나란히 도는 브랜치"는 손으로 봤다).
- `SKIP=pytest,web-verify uv run python tools/run_checks.py`: 종료 코드 0. `check-ticket`, `zizmor`, `check-notes`, `lint-imports`, `check-instructions`, `check-type-escapes`, `run-hooks`, `pyright`가 Passed였고 `pytest`와 `web-verify`는 Skipped였다. 이때는 스테이지한 것이 없었다.

## 이 컨테이너에서 돌지 못하는 검사

이 컨테이너는 기본 `node`가 v22.24.0이고, Docker 데몬이 떠 있지 않으며(`docker info`가 소켓이 없다고 답했다), 세션이 root로 돌고 CPU가 넷이다(`node --version`, `docker info`, `id -un`, `nproc`으로 봤다). 같은 날의 다른 클라우드 세션은 같은 조건에서 pre-commit의 pytest와 web-verify를 통과시키지 못했다고 적었다(그 브랜치의 `.scratch/retro-queue/cloud-session-precommit-needs-node24-and-test-database.md`에서 읽었다. 이 세션은 두 검사를 돌려 보지 않았다).

스테이지한 뒤 `SKIP=pytest,web-verify uv run pre-commit run`을 커밋 없이 한 번 돌렸다. 종료 코드 0이었고, 러너의 여덟 검사와 마크다운 표·줄 구분 문자·변이 표 검사가 Passed였다. 인용 대조가 이 일지의 세 줄(다른 브랜치의 커밋 제목, 지운 문장, 도구의 출력)을 경고해 세 줄의 따옴표를 풀어 썼다.

### 이 커밋만 두 검사를 건너뛴다

선택 화면의 질문은 이랬다.

> ADR 0064 수정과 셀프 리뷰가 끝나 커밋할 차례인데, 커밋할 때 자동으로 도는 검사 가운데 둘(파이썬 시험 pytest, 웹 검사 web-verify)은 이 클라우드 컨테이너에서 통과할 수 없는 조건입니다(시험용 데이터베이스 컨테이너를 띄울 Docker가 꺼져 있고, 기본 Node가 22판이며, 관리자 계정으로 돕니다. 오늘 다른 클라우드 세션도 같은 조건에서 두 검사가 막혔다고 기록했습니다. 저는 두 검사를 직접 돌려 보지는 않았습니다). 바꾼 파일은 마크다운 문서 셋뿐이고, 나머지 검사(타입, 층 경계, 지침, 훅, 티켓, 문서 모양)는 미리 돌려 모두 통과했습니다. 이번 커밋에서 두 검사를 건너뛰어도 될까요?

> 사용자: "두 검사만 건너뛰고 올린다 (Recommended)" (설명: 이번 커밋 한 번만 파이썬 시험과 웹 검사를 건너뜁니다. 나머지 검사는 그대로 돌린 뒤 브랜치 claude/funny-pasteur-e13e3v에 올리고, dev로 가는 PR을 엽니다. 건너뛴 두 검사는 PR을 열면 CI의 python 잡과 web 잡이 돌립니다(.github/workflows/ci.yml을 읽어 확인했습니다).)

고르지 않은 것은 둘이다. "커밋하지 않고 둔다"(설명: 커밋도 푸시도 하지 않습니다. 고친 문서는 이 클라우드 컨테이너 안에만 남고, 세션을 오래 쉬거나 끝내면 컨테이너가 회수되어 사라질 수 있습니다.)와 "두 검사를 먼저 돌려 본다"(설명: 건너뛰지 않고 이 컨테이너에서 두 검사를 실제로 돌려 결과를 본 뒤 다시 여쭙니다. 다른 세션의 기록에는 파이썬 시험이 14분에 40%까지 갔다고 적혀 있어 한 바퀴에 30분 남짓 걸릴 것으로 어림하고, 환경 때문에 실패할 것으로 어림합니다.)다.

훅이 이 화면을 한 번 막아, 올리기 전에 질문의 사실을 대 봤다. `web/package.json`의 `engines.node`가 `>=24 <25`이고, `.github/workflows/ci.yml`은 `pull_request`마다 `python` 잡(`uv run pytest -q`)과 `web` 잡(`pnpm -C web verify`)을 돈다(둘 다 파일을 읽었다).

그래서 이 커밋은 `SKIP=pytest,web-verify`로 한다. 승인은 이 커밋 하나의 것이다.

## 커밋 직전에 기준 브랜치가 움직였다

`git fetch origin dev`가 `0deb78d..12de426`을 찍었다. 새 커밋은 PR 751의 병합 하나다(에이전트 평가의 설계를 ADR 0069로 남긴 PR). 이 브랜치에는 커밋이 없어 `git merge --ff-only origin/dev`로 끝을 옮겼고, 스테이지한 변경은 그대로 남았다.

- 그 병합이 바꾼 파일에 ADR 0064와 portal-login의 명세는 없다. `.claude/`, `tools/`, `CLAUDE.md`, `docs/constitution/`, `docs/agents/`도 없어 새로 따를 규약이 없다(`git diff --name-only 0deb78d 12de426`과 `git diff --stat`으로 봤다).
- 사용자가 든 ADR 0069 포인터는 이제 그 브랜치에서 ADR 0070 포인터다(위 "나란히 도는 브랜치"). 이 브랜치의 ADR 0064에는 없고, 건드린 것도 없다.
- `uv run python tools/sibling_overlap.py`를 다시 쳤다. 종료 코드 0이고 형제로 `origin/dev`의 `12de426`, PR 752, PR 753을 찍었다. 번호 겹침은 없고, 함께 고친 파일로 PR 753의 ADR 0064와 portal-login의 명세를 찍었다.

## PR 직전 리뷰

CodeRabbit CLI는 이 컨테이너에 깔려 있지 않다(`which coderabbit`이 아무것도 찍지 않고 종료 코드 1이었다). 그래서 대체 둘을 쓴다(`docs/constitution/operations.md` 리뷰 파이프라인 2). 버그·성능은 `bug-perf-review` 서브에이전트가 커밋 전의 변경을 봤다. 보안의 내장 `/security-review`는 커밋한 뒤에 돌게 되어 있어 이 커밋에 결과를 싣지 못한다. 결과는 PR 본문의 체크리스트에 적는다.

### 버그·성능 축의 보고

범위는 파일 셋이었다(ADR 0064, portal-login의 명세, 이 일지). 다섯 건이고 Minor 셋, Nit 둘이며 오탐은 없다고 했다. Critical과 Major는 없다. 성능은 코드가 없어 해당 없음이라고 했다(서브에이전트의 보고를 줄여 옮긴다).

1. Minor. 이 일지가 상대 브랜치의 포인터 자리를 여섯 줄로 적었는데 셋(24·35·67행)이 빠졌다.
2. Minor. 이 일지가 상대 브랜치를 PR 없는 브랜치, ADR 0069, PR 751과 번호 겹침으로 현재형으로 적어 낡았다. 기준이 움직인 것도 일지에 없다.
3. Minor(PR 753이 병합되면). 새 이력의 포인터를 달지 않은 자리 문단이 결정 "승인 때 함께 확인받는 세부"와 Consequences "명세가 짓는 것"의 문장을 글자 그대로 참이라고 적는데, PR 753이 병합되면 그 두 절의 문장(35행, 70행)에 ADR 0070 포인터가 붙는다. 이 이력의 변화로는 참이라고 범위를 좁히라고 했다.
4. Nit. 이 일지의 명세 줄 범위가 한 줄 모자란다(458행까지다).
5. Nit(PR 753이 병합되면, 고치지 않아도 된다고 했다). 새 이력의 차례 문장에 portal-login-admin이 없다. 앞뒤 관계는 참이고 같은 62행의 ADR 0070 포인터가 알린다고 했다.

지적 없이 확인했다고 적은 것: 포인터 둘의 자리와 제목, 기능 계획 다섯(portal-login, portal-admin, step-up-login, widget-login-state, deploy-package)의 `**Blocked by:**` 줄, `c48e5e3`이 한 일, 명세에 더한 세 문장, `.claude/rules/adr.md` 첫 항목의 인용, `tools/check_ticket.py`의 판정 4와 `web/package.json`과 `ci.yml`에 관한 이 일지의 문장이다. 검사 셋은 다시 돌리지 않았다고 했다.

### 버그·성능 축의 지적을 반영했다

원문을 열어 대 본 뒤 넷을 고쳤다. 틀린 지적은 없었다.

- 1은 맞다. 그 브랜치의 파일에서 포인터 열과 줄 번호를 다시 뽑아 "나란히 도는 브랜치"를 고쳤다.
- 2는 맞다. "나란히 도는 브랜치"를 처음 본 때와 커밋 직전으로 나눠 다시 쓰고, 위 "커밋 직전에 기준 브랜치가 움직였다"를 더했다.
- 3은 맞다. 그 브랜치의 word-diff에서 35행과 70행에 포인터가 붙는 것을 봤다. ADR 0064의 새 이력에서 그 문단의 첫 두 문장을 고쳤다. 첫 문장은 이 이력의 포인터를 달지 않은 자리라고 범위를 밝히고, 둘째 문장의 끝은 portal-login이 portal-admin 뒤에 서게 된 것으로는 거짓이 되지 않는다로 바꿨다. 병합 순서와 관계없이 참이다.
- 4는 맞다. 명세 451~459행을 출력해 보고 458행으로 고쳤다.
- 5는 고치지 않았다. 차례 문장은 네 행의 앞뒤만 말하고, 표준 축의 판정 3에서 이미 그 브랜치가 병합된 뒤에도 참인 것을 봤다.

## 회고

후보 일곱을 냈다. 승인 셋(기존 항목에 회차 하나, 새 항목 하나, 이 브랜치에서 적지 못한 회차 하나), 기각 넷, 넘김은 없다. 만료할 항목은 없었다(`uv run python tools/queue_open_rows.py`의 만료할 항목이 없음이었다). 이 세션에서 반영한 것은 없고 승인한 것은 대기열에 둔다.

1. **승인(회차).** portal-login 명세 세션(PR 733)이 기능 계획의 `**Blocked by:**`에 portal-admin을 더해 ADR 0064 본문의 문장 둘을 거짓으로 만들었는데 이력도 포인터도 쌓지 않았다. `.claude/rules/adr.md`의 첫 항목을 어긴 것이고, 이 세션 하나가 그 값이다. 열린 `adr-pointer-missed-on-uncited-sentence`에 11회차를 더했다. 그 항목의 처방(이력을 쓴 뒤 본문을 다시 읽는다)은 이력을 아예 쓰지 않은 이 꼴을 잡지 못한다는 것을 회차 줄에 적었다. PR 753도 그 항목의 같은 줄을 고쳐, 늦게 병합되는 쪽에서 그 줄이 충돌하고 회차 수를 다시 매겨야 한다.
2. **승인(더하는 것, 새 항목).** 컨테이너의 시계가 UTC라 일지 이름과 ADR 0064 이력의 날짜가 한국 날짜보다 하루 이르다. 사건은 위 "명세 축의 판정" 1이다. 새 항목 `cloud-session-clock-utc-date-behind-korea`를 썼고 1회차다. 층은 지침 한 문장이고(클라우드 환경의 변수는 저장소 밖이다) 다섯 번째에 더한다. 같은 일을 다룬 항목은 찾지 못했다(`tools/queue_open_rows.py --search`에 UTC, 시간대, 시계, 날짜를 넣어 봤다).
3. **승인(회차, 이 브랜치에서 적지 못했다).** pre-commit의 pytest와 web-verify가 이 컨테이너에서 초록이 될 수 없는 조건이라 사용자에게 건너뛰기를 물었다. 같은 사건을 처방한 항목 `cloud-session-precommit-needs-node24-and-test-database`는 PR 753의 브랜치에만 있다(`git diff --stat`으로 그 브랜치가 더한 파일을 봤다). 같은 이름의 파일을 여기서 만들면 양쪽에서 더함 충돌이 나서 만들지 않았다. PR 753이 병합된 뒤 그 항목에 회차를 더한다(아래 "다음").
4. **기각.** 인용 대조 경고 셋이다. 저장소에 없는 글(다른 브랜치의 커밋 제목, 지운 문장, 도구의 출력)을 따옴표로 옮긴 것을 검사가 그 자리에서 알렸고 따옴표를 풀었다. 열린 0563이 다루는 꼴(선택 화면의 글)과 다르다.
5. **기각.** 훅이 막은 것 둘이다(heredoc 본문의 40줄 상한, 선택 화면의 사실 대조). 그 자리에서 고쳤고, 선택 화면의 사실은 대 본 뒤에도 그대로였다.
6. **기각.** 세션을 여는 훅이 `claude/<이름>` 브랜치의 이름을 바꾸라고 알렸는데, 클라우드 세션은 앱이 정한 브랜치에만 올린다(위 "판단한 것"). 한 줄로 판단했고 값이 없었다. 그 훅을 좁히는 것은 가드레일을 느슨하게 하는 일이라, 값이 생기면 그때 사용자에게 넘긴다.
7. **기각.** 셀프 리뷰 두 축과 PR 직전 리뷰가 낸 Minor와 Nit이다(열려 있던 티켓 둘, 보편 주장, 명세의 이력 셈, 낡은 브랜치 상태, 줄 번호). 리뷰가 제 몫을 한 것이다.

## PR을 연 뒤

커밋 `cedac08`을 올리고 PR 754를 dev로 열었다.

- **보안 축.** 내장 `/security-review`를 커밋 뒤에 불렀다. 범위를 잡도록 이 컨테이너의 사본에 `git remote set-head origin dev`를 먼저 쳤다. 취약점을 찾는 하위 작업 하나를 띄웠고 발견은 없었다. 바뀐 파일 다섯이 모두 마크다운이고, 더한 줄에서 비밀 값과 개인 정보의 꼴(개인 키 머리, 토큰 꼴, 계정이 든 주소, 긴 16진수와 base64, 이메일)을 찾아 걸린 것은 문서 경로와 커밋 해시뿐이었다고 했다. 발견이 없어 오탐을 거르는 하위 작업은 띄우지 않았다. 결과는 PR 본문의 체크리스트에 적었다.
- **봇과 CI.** PR에 CodeRabbit 리뷰를 청하는 코멘트를 남겼다. CodeRabbit은 무료 한도에 걸려 리뷰하지 못했다(요약 코멘트가 한도에 닿았다고 적었다). claude-review는 지적 없음이었다. CI는 `verify`, `python`, `web`, `ticket`, `visual`, e2e 다섯이 모두 success였다(`gh api`로 그 커밋의 check-runs를 봤다). 이 커밋이 건너뛴 pytest와 web-verify가 CI에서 초록이었다.
- **다른 세션의 요청.** PR 753을 맡은 클라우드 세션이 PR 754의 병합을 PR 753 뒤로 미뤄 달라고 메시지를 보냈다. 까닭은 둘이었다. 충돌을 푸는 일이 파일 다섯인 이쪽에서 적다는 것과, 이력의 차례 문장을 ADR 0070과 다시 대 봐야 한다는 것이다. 사용자에게 그대로 알렸다. 그 세션에 보낸 답장은 그 세션이 신뢰하는 기기를 요구해 전달되지 않았다.
- **사용자의 답.** PR 754를 지켜보며 지적을 반영하고 PR 753이 병합된 뒤에 dev에 병합할지 물었고, 답은 이랬다.

> 사용자: 응

### dev를 합쳤다

PR 753이 2026-12-22 17:08(UTC)에 병합됐다(`6f65789`. 그 앞에 PR 752도 병합됐다). PR 754가 충돌로 바뀌어 `git merge --no-commit --no-ff origin/dev`로 합쳤다. 충돌한 파일은 둘이었다.

- **ADR 0064.** dev 쪽 판을 받은 뒤 이 브랜치의 것 셋을 다시 얹었다. 두 문장 뒤의 포인터 둘과 이력 항목이다. 결정 "기능 행"에서는 이 브랜치의 포인터가 dev의 포인터와 다른 문장 뒤에 있다. Consequences "순서"에서는 이 브랜치의 포인터가 순서 문장 바로 뒤에 오고, dev의 `(바뀜: ADR 0070)`은 그다음 문장(portal-login-admin의 자리) 뒤에 온다.
- **차례 문장.** dev에서 portal-login은 portal-login-admin도 기다리고 portal-login-admin은 portal-admin을 기다린다(두 기능 계획의 `**Blocked by:**` 줄을 `git show origin/dev:`로 봤다). 이력의 차례 문장 끝에 괄호 하나를 더했다. portal-admin과 portal-login 사이에 portal-login-admin이 서는 것은 ADR 0070이 정했다는 것이다. 버그·성능 축의 지적 5를 그때는 두었는데, 그 행이 dev에 들어와 이제 적었다.
- **대기열.** `adr-pointer-missed-on-uncited-sentence`는 dev 쪽이 11회차를 먼저 가져가 이 세션의 회차를 12회차로 옮겼다(위 회고 1이 적은 11회차다). `cloud-session-precommit-needs-node24-and-test-database`가 dev에 들어와 이 세션의 회차를 더했다(0138의 4회차, 위 회고 3). `uv run python tools/queue_open_rows.py --search`로 세 항목의 회차가 12, 4, 1로 읽히는 것을 봤다.
- `.scratch/portal-login/spec.md`는 줄이 겹치지 않아 git이 스스로 합쳤다.

합친 상태에서 다시 돌린 것은 이렇다. 명령마다 종료 코드를 봤고 모두 0이었다.

- `uv run python tools/check_adr_pointers.py`, `tools/check_md_tables.py`, `tools/check_line_separators.py`
- `SKIP=pytest,web-verify uv run python tools/run_checks.py`: 여덟 검사가 Passed, `pytest`와 `web-verify`는 Skipped
- `uv run ruff check .`와 `uv run ruff format --check .`
- dev와 견준 차이는 파일 여섯이고(이 브랜치의 다섯과 회차를 더한 대기열 항목 하나), ADR 0064에서 지워진 글자는 0개다(`git diff --cached --word-diff=porcelain origin/dev`의 지움 줄로 봤다)

### 합친 커밋도 두 검사를 건너뛴다

선택 화면의 질문은 이랬다.

> PR 753이 dev에 병합되어 PR 754에 충돌이 생겼고, dev를 이 브랜치에 합쳐 충돌을 풀어 두었습니다. 이 합치는 커밋도 지난번처럼 파이썬 시험(pytest)과 웹 검사(web-verify)를 건너뛰어야 커밋할 수 있습니다(이 클라우드 컨테이너에는 시험용 데이터베이스를 띄울 Docker가 없고 기본 Node가 22판입니다). 두 검사는 PR 754의 앞 커밋에서 CI가 돌려 통과했고, 나머지 검사(타입, 층 경계, 지침, 훅, 티켓, 문서 모양, 린트)는 합친 상태에서 방금 돌려 모두 통과했습니다. 이 합치는 커밋에서 두 검사를 건너뛰어도 될까요?

> 사용자: "두 검사만 건너뛰고 커밋한다 (Recommended)" (설명: 합치는 커밋 한 번만 파이썬 시험과 웹 검사를 건너뛰고 브랜치 claude/funny-pasteur-e13e3v에 올립니다. 올리면 CI가 두 검사를 포함해 전부 다시 돌고(CI 설정 파일을 읽어 확인했습니다), 모두 통과하면 앞서 승인하신 대로 PR 754를 dev에 병합합니다.)

고르지 않은 것은 하나다. 커밋하지 않고 두는 길이고, 설명은 PR 754가 충돌이 남은 채 열려 있고 푼 내용이 컨테이너 안에만 남는다는 것이었다.

훅이 이 화면을 한 번 막아 질문의 사실을 대 봤다. `node --version`은 v22.24.0이고 `docker info`는 데몬에 붙지 못했다. `.github/workflows/ci.yml`의 `on:`은 `pull_request`에 `types`를 두지 않아 푸시마다 돈다(파일을 읽었다). 앞 커밋 `cedac08`의 check-runs에서 `python`과 `web`은 success였다.

## 다음

- **이 브랜치.** dev를 합친 커밋을 `claude/funny-pasteur-e13e3v`에 올리고, CI가 초록이면 PR 754를 squash로 병합한다. 사용자가 PR 753 뒤의 병합을 승인했다(위 "PR을 연 뒤"). 기준 브랜치는 `origin/dev`이고 `6f65789`까지 합쳤다.
- **병합 뒤.** 이 일에서 남는 것은 없다. 지시문 없이 연 한 번짜리 문서 고침이다.
- **대기열.** 이번 회고로 새 항목 `cloud-session-clock-utc-date-behind-korea`가 생겼다. `adr-pointer-missed-on-uncited-sentence`는 12회차로 회차 5 이상이라 chore 계기다(`next-session` 결정표).
- **사용자에게 알린 것.** 요청에 없던 파일인 portal-login의 명세에 세 문장을 더한 것, 이력의 날짜가 컨테이너 시계(UTC)의 날짜라 한국 날짜보다 하루 이른 것, PR 753과의 충돌과 그것을 푼 것이다.
