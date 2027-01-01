# 출시 PR·핫픽스의 길

next-session `SKILL.md`의 상황마다 여는 파일 표가 가리키는 둘째 길이다. 머리가 `hotfix/*`인 PR을 병합하는 세션, 결정표의 첫 두 줄(main→dev 합치기, dev→main 출시 PR)을 고른 세션, 그 PR을 연 뒤 잇는 세션, 판 내기를 기다리다 끊긴 것을 잇는 세션이 이 파일을 Read로 연다. 종류별 병합 방법의 표("병합 방법"), 병합 전의 절차("병합 전"), 워크트리의 병합 길("워크트리에서 병합할 때")은 같은 폴더의 `merge.md`에 있다. 마치면 `SKILL.md`의 순서 2로 돌아간다.

## 얕은 클론

이 파일의 이력 판정(`git merge-base --is-ancestor`, `git log <a>..<b>`, 커밋 둘을 견주는 `git diff`)을 치기 전에, `git rev-parse --is-shallow-repository`가 `true`면 `git fetch --unshallow origin`을 먼저 친다. 받지 못하면 그 판정을 하지 않고 오류를 보고에 써 사용자에게 넘긴다. 까닭은 `SKILL.md` "다음 작업 결정표"의 머리에 있다.

## 보호 설정

출시 PR과 운영에서 개발로 합치기 PR은 보호 설정에 걸리면 병합하지 않고 사용자에게 넘긴다. 보호 설정은 main이 `tools/protection.json`, dev가 `tools/protection-dev.json`이고 2026-11-12에 사용자가 정했다(`dev-branch-create`). 두 브랜치 모두 선형 이력을 강제하지 않아 merge 커밋을 받는다. dev는 strict가 아니라 머리가 main인 운영에서 개발로 합치기 PR이 뒤처진 것으로 막히지 않는다. main은 strict라 출시 PR은 dev가 main의 머리를 품어야 병합되는데, 앞 출시 PR의 merge 커밋은 dev에 없으므로 그 커밋을 dev에 합치지 않으면 둘째 출시 PR부터 `BEHIND`가 날 것으로 본다(커밋 관계로 따진 어림이다). 그래서 출시 PR을 병합한 세션이 바로 main을 dev에 합친다(아래 "출시 PR"의 병합 뒤). 보호 설정을 바꾸는 두 길(출시 PR만 `gh pr merge --admin`으로 병합하기, main의 strict 끄기)은 2026-11-12에 사용자가 고르지 않았으므로(`dev-release-pr-step`) 출시 PR에 `--admin`을 붙이지 않는다. 저장소의 자동 삭제(`delete_branch_on_merge`)가 머리(dev, main)를 지우지 않는다고 본다. GitHub 자동 삭제 문서(웹 요약)는 보호 규칙이 자동 삭제를 막을 수 있다고만 하고 어느 설정이 막는지는 말하지 않으며, 두 파일은 모두 삭제를 막는다(`allow_deletions: false`). 첫 출시 PR(#542)과 운영에서 개발로 합치기 PR(#543)을 병합한 직후 `ls-remote`가 0이었고 기본 브랜치도 dev였다(손으로 봤다). 병합 직후에서 끊긴 뒤 `fetch --prune`이 `origin/dev`를 걷는 길은 보지 못했다.

## 정식 판의 통과 기록

정식 판이 나는 출시 PR은 열기 전(아래 "출시 PR"의 전제 확인)과 합치는 명령 바로 앞("기다리고 병합한다")의 두 자리에서 이 확인을 한다. 열린 PR을 이어받은 세션은 전제 확인을 건너뛰고, 기다리는 동안 PR의 머리가 움직이기도 한다.

- **올릴 커밋.** 열기 전에는 `git rev-parse origin/dev`이고, 합치기 앞에서는 그 PR의 `headRefOid`다.
- **정식 판인지.** `git show <올릴 커밋>:deploy/release.toml`에 `candidate_for` 줄이 없으면 정식 판이다. 줄이 있으면 출시 후보이므로 이 확인을 하지 않는다.
- **확인.** `docs/constitution/operations.md` LLM 테스트의 "제품 판을 내기 전"대로 통과 기록을 확인하고, 그 기록(시험한 커밋과 일지)을 PR 본문의 `## 전제`에 적는다. 다시 돌렸으면 그 일지의 PR이 dev에 병합되어 올릴 커밋이 바뀌므로, 바뀐 커밋으로 확인을 잇는다. 다시 돌리지 못했거나 통과하지 못했으면 PR을 열지 않고, 이미 열었으면 합치지 않고 `출시 보류: <까닭>` 한 줄을 보고에 쓴다.

## `v0.1.0`이 나올 때까지: 승인받은 것과 견주기

`v0.1.0`이 나올 때까지: 이 절은 0.1.0에만 쓰므로, 지울 때는 제목부터 다음 `##` 제목 앞까지 통째로 지운다. 정식 판이 나는 main 병합은 합치는 명령 바로 앞에서 사용자가 승인한 것과 견준다. 출시 PR은 올릴 커밋의 `deploy/release.toml`에 `candidate_for` 줄이 없을 때가 해당하고, 열기 전의 전제 확인에서도 견준다. 출시 후보를 내는 출시 PR은 견주지 않는다. main으로 바로 가는 핫픽스는 `git show origin/main:deploy/release.toml`에 그 줄이 없고 고친 것이 제품 변경(`tools/release.py`의 `PRODUCT_PATHS`)일 때가 해당한다.

`v0.1.0`이 나올 때까지: `v0.1.0`이 나왔는지는 태그가 아니라 공개된 릴리스로 본다. `gh api repos/njh6803/agent-os/releases/tags/v0.1.0`이 성공하면 이미 나온 것이므로 견주지 않는다. 404면 아직 나오지 않은 것이다. 성공도 404도 아니면(권한 오류, 시간 초과) 모르는 것이므로, 나오지 않은 것으로 보고 견준다.

`v0.1.0`이 나올 때까지: 승인 기록은 `.scratch/pilot-release/issues/10-release-0-1-0-after-approval.md`의 "승인 기록" 표다. `git fetch origin` 뒤 `git show origin/dev:.scratch/pilot-release/issues/10-release-0-1-0-after-approval.md`로 읽는다. 표에 줄이 없으면 승인이 없는 것이므로, 해당하는 출시 PR은 열지도 합치지도 않고 해당하는 핫픽스는 합치지 않는다.

`v0.1.0`이 나올 때까지: 표의 가장 아래 줄의 커밋을 기준으로 `git diff --stat <가장 아래 줄의 커밋> <합칠 PR의 머리 커밋> -- src web plugins uv.lock deploy widget-admin LICENSE docs/release-notes`를 친다. PR을 열기 전에는 이 절의 "합칠 PR의 머리 커밋" 자리에 `git rev-parse origin/dev`의 값을 둔다. 나와도 되는 차이는 `deploy/release.toml` 하나다. 그 파일은 `git diff <기준 커밋> <머리 커밋> -- deploy/release.toml`로 열어 `candidate_for` 줄과 머리의 주석만 바뀌었는지 본다. 기준 커밋이 로컬에 없으면 `gh api repos/njh6803/agent-os/commits/<커밋>/pulls --jq '.[].number'`로 그 커밋의 PR을 찾아 `git fetch origin pull/<번호>/head`로 받는다. 명령이 실패하면 차이가 없는 것이 아니므로 합치지 않는다.

`v0.1.0`이 나올 때까지: 다른 것이 나오면 합치지 않고, 달라진 것을 처음 보는 사람이 판단할 수 있는 말로 사용자에게 보이고 다시 승인을 받는다. 승인하면 표 아래에 줄(날짜, 승인받은 차이, 합칠 PR의 머리 커밋 40자, 사용자의 답 글자 그대로)을 더해 문서 PR(`docs/<slug>`)로 dev에 싣고, 다시 견준 뒤 합친다. 승인하지 않으면 합치지 않고, 아직 PR을 열기 전이면 열지도 않는다.

## 출시 PR

dev의 머리를 main에 올린다. 병합 방법은 `merge.md` "병합 방법"의 표, 사용자 승인은 받지 않는다(ADR 0043). `v0.1.0`이 나올 때까지: 정식 판이 나는 출시 PR은 예외이고, `.scratch/pilot-release/issues/10-release-0-1-0-after-approval.md`의 승인 기록과 견주어 승인받은 것만 열고 합친다(`gh api repos/njh6803/agent-os/releases/tags/v0.1.0`이 성공하면 이 예외는 끝났다. 절차는 위 "승인받은 것과 견주기"다). 이 절의 끝 줄은 맨 뒤에 있다.

**이어받기.** 이 세션이나 앞 세션이 연 출시 PR이 열린 채 끊겼으면(압축 뒤, 인계 뒤, 검사 빨강, 머리 이동) 계기와 전제 확인과 열기를 건너뛰고 기다림부터 한다. `gh pr list --base main --head dev --state open`이 그 PR의 번호를 낸다. 번호와 `headRefOid`는 PR을 연 직후 일지에 적어 두고(압축 뒤에도 남게), 이어받을 때는 `gh pr view <번호> --json headRefOid`로 다시 읽는다. 결정표의 출시 줄은 열린 출시 PR이 없을 때만 고르므로(열린 PR을 두 세션이 함께 잇지 않게), 이어받기는 앞 세션의 지시문이나 일지 "다음"이 이 절을 가리킬 때 한다.

**계기.** 기능 계획의 `**끝:**` 줄을 적은 커밋이 dev에 있고 main에 없으며, 열린 출시 PR이 없으면 출시할 때다. `git fetch origin` 뒤 `git log origin/main..origin/dev -G'^\*\*끝:\*\*' --format='%h %s' -- '.scratch/*/plan.md'`가 한 줄 이상이고 `gh pr list --base main --head dev --state open`이 비었다. 기능의 마지막 티켓을 병합한 세션이 보통 그 세션이다(그 PR의 커밋이 끝 줄을 적는다. `docs/agents/issue-tracker.md` "끝 줄을 적는 때"). 그 세션이 못 했거나 보류했으면 다음 병합 뒤에 결정표가 같은 상태를 보고 같은 줄을 고른다. 하네스 변경(끝 줄이 없는 harness 티켓)은 계기가 아니다. 다음 기능의 출시 PR에 실려 오른다.

**전제 확인.** 모두 맞을 때만 연다. 어긋나면 열지 않고 `출시 보류: <까닭>` 한 줄을 보고에 쓰고 결정표의 원래 줄로 돌아간다.
1. main CI가 초록이다. `gh run list --branch main --workflow ci.yml --event push --limit 1 --json status,conclusion,headSha,url`의 `headSha`가 `git rev-parse origin/main`과 같고 `status`가 `completed`, `conclusion`이 `success`다. `--event push`가 없으면 머리가 main인 운영에서 개발로 합치기 PR의 실행이 첫 줄에 올 수 있어 push 실행이 진행 중이거나 빨강이어도 초록으로 읽힌다(#543을 연 뒤 `gh run list --branch main`의 첫 줄이 같은 `headSha`의 `pull_request` 실행이었고 push 실행은 둘째 줄이었다. 손으로 봤다). `--event push`를 붙인 명령은 지금 `afe4b7f86`의 push 실행을 `success`로 냈다(손으로 봤다). 어긋나면 열지 않는다. `headSha`가 `origin/main`과 다르면(방금 병합돼 실행이 아직 없다) `출시 보류: main CI 아직 없음 <origin/main의 SHA>`, `status`가 `completed`가 아니면 `출시 보류: main CI 진행 중`, `conclusion`이 `success`가 아니면(`failure`, `cancelled`) `출시 보류: main CI <conclusion> <url>`이다. 빨간 main은 이 절차가 고치지 않는다.
2. dev가 main의 끝 커밋을 품었다. `git merge-base --is-ancestor origin/main origin/dev`가 0이다. 1이면 먼저 아래 "운영에서 개발로 합치기"를 마친다. main이 strict라 이것이 아니면 출시 PR이 `BEHIND`로 막힌다.
3. 정식 판이 나는 출시 PR이면 위 "정식 판의 통과 기록"의 확인을 지난다.
4. `v0.1.0`이 나올 때까지: 정식 판이 나는 출시 PR이면 `.scratch/pilot-release/issues/10-release-0-1-0-after-approval.md`의 승인 기록과 `origin/dev`를 견주어 지나야 한다(`gh api repos/njh6803/agent-os/releases/tags/v0.1.0`이 성공하면 하지 않는다. 절차는 위 "승인받은 것과 견주기"다).

**열기.** 제목은 `chore: <끝낸 기능 slug들>을 main에 출시한다`이고(slug는 계기 명령에 `--name-only`를 더해 읽은 `.scratch/<slug>/plan.md`의 `<slug>`다. 한 커밋이 여러 plan.md의 끝 줄을 한꺼번에 채운 일괄 편집이면 그 커밋의 slug는 쓰지 않고 마지막 티켓 PR의 제목을 읽는다), 본문은 `.github/PULL_REQUEST_TEMPLATE.md`가 아니라 아래 넷이다. 그 서식은 티켓 PR의 "왜"와 "남긴 위험"과 체크리스트를 묻는데, 출시 PR은 새 변경 없이 dev의 커밋을 그대로 올리고 리뷰 봇도 돌지 않는다(머리가 dev이면 claude-review는 건너뛰고 CodeRabbit은 요청하지 않는다. `dev-review-bot-off`).
- `## 올리는 기능`: 끝 줄을 적은 기능의 slug와 그 마지막 티켓 PR 번호.
- `## 함께 오르는 진행 중 조각`: `.scratch/plan.md`에서 상태가 in-progress인 기능의 slug. 없으면 "없음". dev의 티켓 PR은 모두 dev의 CI를 지났고(문서만의 PR은 줄인 검사, ADR 0035 이력 2026-12-25) 출시 PR도 같은 검사 열한 잡(단독 배포 e2e `e2e-standalone`, 통합 배포 e2e `e2e-reference`, 위젯 관리 화면 e2e `e2e-widget-admin` 포함)과 `verify`를 다시 지나며(main으로 가는 PR과 main 푸시에서만 실제로 도는 검사는 `llm` 잡과 배포 e2e 잡 둘(단독, 통합)의 시험이다. `llm` 잡은 참고 모드다, `ci.yml` 머리 주석), 끝나지 않은 기능의 조각이 올라도 머리는 그 검사를 지난 상태다. 그래서 막지 않고 알리기만 한다.
- `## 전제`: 전제 확인 1의 실행 주소와 `headSha`, 2의 `--is-ancestor`가 0이라는 것. 정식 판이면 "정식 판의 통과 기록"의 기록도 적는다.
- `## 병합`: `merge 커밋, 사용자 승인 없음(ADR 0043), 병합 뒤 main을 dev에 합친다`. `v0.1.0`이 나올 때까지: 정식 판이 나는 출시 PR은 `사용자 승인 없음(ADR 0043)` 대신 `.scratch/pilot-release/issues/10-release-0-1-0-after-approval.md`의 승인 기록 가장 아래 줄(날짜와 커밋)을 적는다(`gh api repos/njh6803/agent-os/releases/tags/v0.1.0`이 성공하면 원래 글을 적는다).

```
gh pr create --base main --head dev --title "<제목>" --body-file <본문 파일>
```

**기다리고 병합한다.** 봇 회차를 하지 않으므로 `uv run python tools/wait_ci.py <번호> --head <dev의 SHA> --expect verify`를 백그라운드로 띄우고 턴을 끝낸다(`<dev의 SHA>`는 `git rev-parse origin/dev`. 운영에서 개발로 합치기 PR의 기다림과 같다). 끝은 운영에서 개발로 합치기 PR의 기다림과 같다. 종료 4와 `끝: CodeRabbit 리뷰가 요청되지 않았다`가 정상이고(`wait_ci`가 CodeRabbit의 건너뜀 상태를 요청 전으로 읽는다), 검사 줄에서 CodeRabbit과 `claude-review`(둘 다 SKIPPED)를 뺀 전부가 SUCCESS이면, 아래 "합치기 앞의 확인"을 지난 뒤 `merge.md` "워크트리에서 병합할 때" 1~2대로 병합한다(`--merge`, `--admin` 없음. 머리가 dev라 3은 건너뛴다). PR을 연 직후 번호와 `headRefOid`를 일지에 적어 둔다(이어받기가 읽는다).

**합치기 앞의 확인.** 합치는 명령 바로 앞에서, 합칠 `headRefOid`를 두고 한다.
- 정식 판이면 위 "정식 판의 통과 기록"의 확인.
- `v0.1.0`이 나올 때까지: 정식 판이면 `.scratch/pilot-release/issues/10-release-0-1-0-after-approval.md`의 승인 기록과 `headRefOid`를 견준다(`gh api repos/njh6803/agent-os/releases/tags/v0.1.0`이 성공하면 하지 않는다. 절차는 위 "승인받은 것과 견주기"다).

기다리는 동안과 병합 명령이 실패한 때는 다음처럼 한다.
- dev는 움직이는 머리다. 기다리는 동안 다른 티켓 PR이 dev에 병합되면 PR의 머리가 바뀌어 `wait_ci`가 "헤드가 바뀌었다"로 끝나거나(종료 4) 병합이 `--match-head-commit` 불일치로 거절된다. 둘 다 새 `headRefOid`와 `git rev-parse origin/dev`로 기다림부터 다시 한다. 새로 올라온 조각은 `## 함께 오르는 진행 중 조각`에 더한다. `wait_ci`가 종료 1(검사 실패)이면 병합하지 않고 실패한 검사를 보고에 쓴 뒤 사용자에게 넘긴다. 빨간 dev는 이 절차가 고치지 않는다.
- `mergeStateStatus`가 `BEHIND`면 병합하지 않는다. 전제 확인 2가 맞은 뒤에 main이 움직인 것(핫픽스)이다. "운영에서 개발로 합치기"를 마치고 새 `headRefOid`로 기다림부터 다시 한다.
- `CONFLICTING`이거나 보호 설정이 병합을 거절하면 병합하지 않고 사용자에게 넘긴다.

**병합 뒤.**
1. dev가 원격에 남았는지 본다. `git fetch --prune origin` 뒤 `git ls-remote --exit-code --heads origin refs/heads/dev`가 0이면 남았다. 저장소의 자동 삭제(`delete_branch_on_merge`)는 첫 출시 PR(#542)에서 머리 dev를 지우지 않았다(한 번 본 것이다). 2면 지워진 것이다. 적어 둔 `headRefOid`로 `git push origin <headRefOid>:refs/heads/dev`로 되살리고 `gh repo view --json defaultBranchRef`로 기본 브랜치를 본 뒤, 운영에서 개발로 합치기(2)를 되살린 dev에 대고 마치고 나서 사용자에게 넘긴다. 이 갈래는 밟은 적이 없다. 이 확인은 `merge.md` "워크트리에서 병합할 때" 3을 대신한다(그 절은 머리가 dev인 PR에서 건너뛴다).
2. 판 내기를 기다린다 시작. 일지에 `판 내기:` 줄을 적고, 실행을 찾아 끝까지 보는 명령을 백그라운드로 띄운다. 아래 "판 내기를 기다린다"의 기록과 1~2다.
3. main을 dev에 합친다. 아래 "운영에서 개발로 합치기"의 1~5다. 병합한 출시 PR의 merge 커밋이 dev에 없으므로 1의 판정이 1로 나온다. 이 단계 전에 끊기면 결정표의 첫 줄(운영에서 개발로 합치기)이 같은 상태를 읽고 이어 간다. 그 첫 줄을 마친 세션은 아래 "운영에서 개발로 합치기"의 끝대로 일지의 `판 내기:` 줄을 먼저 본다. dev가 원격에서 지워진 채 끊겼으면 그 첫 줄의 조건(`origin/dev`가 있고)이 맞지 않으므로 이 1부터 다시 한다.
4. 판 내기의 결과를 받아 적는다. 아래 "판 내기를 기다린다"의 3~4다. 이 단계 전에 끊기면 일지의 `판 내기:` 줄이 이어받는 입구다(아래 "판 내기를 기다린다"의 이어받기).
5. 보고에 `출시: PR <번호>, main <git rev-parse origin/main>, 판: <판 번호 또는 결과>`를 쓴다.

끝: 출시 PR이 병합됐고, 병합 뒤의 1~4가 끝났거나 사용자에게 넘긴 사유가 보고에 있다. 전제 확인이 어긋나 열지 않았거나 합치기 앞의 확인에 걸려 합치지 않았으면 `출시 보류: <까닭>` 한 줄이 보고에 있다.

## 판 내기를 기다린다

main에 병합한 핫픽스와 출시 PR은 판 내기 워크플로(`.github/workflows/release.yml`)를 일으킨다. 병합한 세션이 그 실행이 끝날 때까지 보고 결과를 적는다. 판의 차례와 실패의 갈래별 절차는 `docs/constitution/operations.md` "판이 나는 차례와 실패한 판을 다시 돌리는 절차"가 원천이다. 이 절의 끝 줄은 맨 뒤에 있다.

**기록.** main에 병합한 직후 그 턴에 일지에 `판 내기: 병합 커밋 <해시>`를 적는다. 해시는 `gh pr view <번호> --json mergeCommit --jq .mergeCommit.oid`다. 번호도 해시도 모르면 `gh pr list --base main --state merged --limit 1 --json number,mergeCommit`의 가장 나중 줄이다. 실행을 찾으면 같은 줄에 `실행 <번호>`를, 3의 결과를 받으면 `결과: <갈래와 주소>`를 덧붙인다.

**이어받기.** 끊긴 뒤 이어받은 세션은 일지(이 브랜치의 일지는 `uv run python tools/sibling_overlap.py --journal`)에서 `판 내기:` 줄을 찾는다. 줄이 있고 `결과:`가 없으면 운영에서 개발로 합치기를 마쳤든 아니든 이 절을 한다. 줄에 해시만 있으면 1부터, 실행 번호까지 있으면 2부터다. 앞 세션이 띄운 `gh run watch`는 이 세션에서 보이지 않으므로 다시 띄운다. 끊을 때(인계 계기 포함)는 "이어받을 상태"에 판 내기를 기다리는 중이라는 것, 그 일지 줄의 자리, `release.md` "판 내기를 기다린다"의 이어받기로 잇는다는 것을 적는다.

1. **실행을 찾는다.** 위 기록의 해시로 `gh run list --workflow release.yml --event push --commit <해시> --json databaseId,status,conclusion,url`이 한 줄을 낼 때까지 30초 간격으로 다섯 번까지 친다. 포그라운드 `sleep`은 막혀 있으므로 간격은 `Monitor`의 `until` 루프로 기다린다. 끝내 비면 `판 내기 실행 없음: <해시>` 한 줄을 보고에 쓰고 사용자에게 넘긴다.
2. **끝까지 본다.** `gh run watch <실행 번호> --exit-status --interval 30`을 백그라운드로 띄운다. 그동안 병합 뒤의 다른 단계를 한다. 이 세션이 띄운 명령은 끝 알림이 오기 전에 다시 치지 않는다.
3. **결과를 가른다.** `gh run view <실행 번호> --json status,conclusion,jobs,headSha,url`로 읽는다.
   - **판을 냈다.** `conclusion`이 `success`이고 잡 `publish`의 `conclusion`도 `success`다. `git fetch origin --tags` 뒤 `git tag --points-at <그 실행의 headSha>`가 낸 `v<판 번호>`와 `gh release view v<판 번호> --json url --jq .url`의 주소를 보고에 쓴다.
   - **판 없이 성공했다.** `conclusion`이 `success`이고 잡 `publish`가 `skipped`다. 제품 변경이 없어 판을 내지 않았다고 쓴다.
   - **밀려 취소됐다.** `conclusion`이 `cancelled`이고 `gh run list --workflow release.yml --event push --branch main --limit 5`에 이 커밋보다 나중 커밋의 실행이 있다. 그 나중 실행의 `headSha`로 일지의 `판 내기:` 줄을 고쳐 1~3을 다시 한다. 취소된 실행은 다시 돌리지 않는다(남은 실행이 그 변경까지 싣는다). 나중 실행이 없는 취소는 사람이 한 것이므로 사용자에게 넘긴다.
   - **실패했다.** `conclusion`이 `failure`나 `timed_out`이다. `gh run view <실행 번호> --json jobs --jq '.jobs[] | select(.conclusion != "success" and .conclusion != "skipped") | {job: .name, steps: [.steps[] | select(.conclusion != "success" and .conclusion != "skipped") | .name]}'`로 실패한 잡과 단계를 읽고, 위 `operations.md`의 표에서 그 단계의 줄을 찾는다. 제한 시간 초과로 멈춘 단계는 `cancelled`나 `failure`로 읽힐 것으로 보고(돌려 보지 않았다) 위 식이 둘 다 고른다. 줄이 정하는 원인의 자리(저장소 안인지 밖인지)와 번호 태그를 붙인 뒤였는지에 따라 다음 작업(실패한 잡만 다시 돌리기, 핫픽스 지시문, 사용자에게 초안 공개나 삭제 청하기)을 고른다. 표에 그 단계가 없으면 추측하지 않고 사용자에게 넘긴다.
   - **그 밖의 값이다.** `conclusion`이 위의 어느 것도 아니면(`startup_failure`, `action_required` 같은 것) 판단하지 않고 값과 주소를 보고에 쓰고 사용자에게 넘긴다.
4. **적는다.** 결과와 실행 주소를 보고와 일지의 `판 내기:` 줄에 쓰고, 실패면 고른 다음 작업을 다음 지시문의 "이어받을 상태"에 옮긴다.

끝: 실행이 끝났고, 위 갈래 가운데 하나의 결과가 보고와 일지의 `판 내기:` 줄에 있다. 실패면 다음 작업이나 사용자에게 청한 일이 "이어받을 상태"에 있다.

## 운영에서 개발로 합치기

핫픽스나 출시 PR을 main에 병합한 세션이 바로 한다. 결정표의 첫 줄이 가리킨 세션도 한다(병합하고 잊은 경우다). 끝낸 세션은 일지에 `판 내기:` 줄이 있고 `결과:`가 없으면 "판 내기를 기다린다"의 이어받기를 먼저 하고, 그 뒤 결정표로 돌아가 원래 줄을 고른다. 핫픽스는 main을 dev에 합치지 않으면 dev에 없다. 그 위에 쌓이는 dev의 변경은 핫픽스 없이 시험되고, 같은 곳을 고쳤으면 다음 출시 PR(dev→main)에서 충돌한다(ADR 0043의 "되돌려 합치기" 항목은 이를 "사라진다"고 적었다. 임시 저장소에서 핫픽스가 다른 줄이면 출시 뒤에도 main에 남는 것을 봤다). 출시 PR은 내용이 같아도 그 merge 커밋이 dev에 없어, main을 dev에 합치지 않으면 main의 strict 때문에 다음 출시 PR이 막힌다.

**PR로 한다.** 머리가 `main`이고 base가 `dev`인 PR을 열어 merge 커밋으로 병합한다. 로컬에서 합치고 `dev`로 푸시하는 길은 쓰지 않는다. `dev` 위의 커밋을 막는 훅은 `git commit`만 보므로 병합 커밋을 지나가지만(`tools/hook_git_main_commit.py` 독스트링), CI가 합친 결과를 돌려 보지 못한 채 dev의 머리가 필수 검사 없이 바뀐다(관리자 우회에 기댄다). 머리가 main인 PR은 커밋 검사(`check_ticket`)가 티켓 없이 지난다.

이 PR에는 `merge.md` "병합 전"의 봇 회차와 일지를 하지 않는다. 합치는 내용은 핫픽스 PR이 그 절차를 이미 거쳤다.

1. **필요한지 본다.** `git fetch origin` 뒤 `git ls-remote --exit-code --heads origin refs/heads/dev`가 2로 끝나면 dev가 없다. dev를 아직 따기 전이면 합칠 곳이 없으니 끝이다(핫픽스가 main에 오르는 것이 곧 기준 브랜치에 오르는 것이다). 출시 PR을 방금 병합했는데 2이면 dev가 지워진 것이므로 끝내지 않고 "출시 PR"의 병합 뒤 1(되살리기)로 간다. dev가 있고 `git merge-base --is-ancestor origin/main origin/dev`가 1이면 main에만 있는 커밋이 있다(핫픽스, 또는 출시 PR의 merge 커밋). 0이면 dev가 main의 끝을 품었으니 끝이다. 내용 diff(`git diff --quiet origin/dev...origin/main`)로 가르지 않는다. 출시 PR의 merge 커밋만 main에 더 있으면 diff는 0이지만(장면 일곱을 임시 저장소로 쟀다, `.scratch/harness/probes/backmerge_diff_check.sh`) 그 커밋을 dev가 품지 않으면 다음 출시 PR이 막힌다. `gh pr list --base dev --head main --state open`에 PR이 이미 있으면 새로 열지 않고 그것으로 3으로 간다.
2. **연다.** `gh pr create --base dev --head main --title "chore: main을 dev에 합친다" --body "<main에만 있는 변경의 PR 번호들과 한 줄>"`. 번호는 `git log origin/dev..origin/main --oneline`에서 읽는다. 핫픽스를 방금 병합한 세션이 아니어도 이 명령으로 알 수 있다.
3. **기다린다.** `merge.md` "병합 전" 2의 대기대로 `tools/wait_ci.py`를 백그라운드로 띄우고 턴을 끝낸다. 이 PR은 봇 회차를 하지 않아 CodeRabbit을 요청하지 않으므로 `wait_ci`는 종료 4와 `끝: CodeRabbit 리뷰가 요청되지 않았다`로 끝난다. 이 PR에서는 그것이 정상이다. 출력의 검사 줄에서 `verify`를 포함해 CodeRabbit(SKIPPED)을 뺀 전부가 SUCCESS이면 4로 간다. `claude-review`는 이 PR에서 돌아 SUCCESS였다(#543, 머리 main, 손으로 봤다). 하나라도 SUCCESS가 아니면 병합하지 않는다. 명령은 `uv run python tools/wait_ci.py <번호> --head <main의 SHA> --expect verify`다. `--head`를 빼면 이 세션의 로컬 HEAD를 기다릴 헤드로 읽어 어긋난다. `<main의 SHA>`는 `git rev-parse origin/main`이다. `--expect verify`가 CodeRabbit 줄을 없애지는 못한다(출시 PR #542와 이 PR #543 모두에서 손으로 봤다, 둘 다 종료 4).
4. **병합한다.** `gh pr view <번호> --json mergeable,mergeStateStatus,headRefOid`로 보고 `gh pr merge <번호> --merge --match-head-commit <headRefOid>`를 친다. 그새 main이 앞서 이 명령이 머리 SHA 불일치로 거절되면 새 `headRefOid`로 3부터 다시 한다. `--delete-branch`는 쓰지 않는다. 머리가 main이다. 아래 세 경우에는 병합하지 않고 사용자에게 넘긴다. 셋째는 위 "보호 설정" 절이 적은 것이다.
   - `mergeable`이 `CONFLICTING`이다. 핫픽스와 dev의 변경이 같은 곳을 고쳤으니 어느 쪽을 남길지 사람이 정한다.
   - `mergeStateStatus`가 `BEHIND`다. base(dev)에 "최신 브랜치만 병합"(strict) 보호가 걸렸을 때 나온다(이 저장소에서 본 적은 없다). dev는 strict가 아니므로(`tools/protection-dev.json`) 나오면 보호 설정이 바뀐 것이다. 머리가 main이라 dev에 늘 뒤처져 보인다. `gh pr update-branch`나 웹의 "Update branch"를 누르지 않는다. 그 동작은 dev를 main에 합친다. 관리자 우회로 병합할지는 사용자가 정한다.
   - `gh pr merge`가 보호 설정(필수 검사 미충족 등)에 거절된다. 거절 문구를 사용자에게 넘긴다.
5. **확인한다.** `git fetch origin` 뒤 `git merge-base --is-ancestor origin/main origin/dev`가 0이다.

끝: dev가 아직 없거나(1), 위 5의 판정이 0이거나, 사용자에게 넘긴 사유(`CONFLICTING`, `BEHIND`, 보호 설정의 거절 문구)를 보고와 일지에 적었다. 사용자에게 넘긴 채 끝났으면 열린 PR(`gh pr list --base dev --head main --state open`)이 남아 `--is-ancestor`가 계속 1이다. 결정표 첫 줄은 이 열린 PR이 있으면 고르지 않는다.
