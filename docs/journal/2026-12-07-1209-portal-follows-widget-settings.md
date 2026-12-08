# 2026-12-07 (12:09) 위젯 테스트 페이지는 사이트 이름만 넘긴다: 합치기, 다시 확인, 셀프 리뷰

브랜치 `feature/12-portal-follows-widget-settings`, 워크트리 `.claude/worktrees/12-portal-follows-widget-settings`. 모델 Sonnet 5.5(지시문의 high). 구현 커밋 `0a1a09abf`(2026-12-04)는 앞 세션이 지었고, 이 세션은 최신 `origin/dev`(`d2cf0bac7`)를 합쳐 다시 확인하고 셀프 리뷰를 반영하고 마무리했다. 티켓은 `.scratch/widget-login-state/issues/12-portal-follows-widget-settings.md`다.

## 사용자 프롬프트

> 사용자: .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. … 인자: .scratch/widget-login-state/issues/12-portal-follows-widget-settings.md
>
> 다음 작업: .scratch/widget-login-state/issues/12-portal-follows-widget-settings.md. 위젯 테스트 페이지는 사이트 이름만 넘기고 나머지는 위젯이 그린다. 구현 커밋은 이미 브랜치에 있고, 남은 일은 최신 `dev`를 합쳐 다시 확인하고 셀프 리뷰와 마무리 커밋을 하는 것이다
> 브랜치: feature/12-portal-follows-widget-settings
> 이번 요청 범위: 구현·리뷰·커밋까지

## 한 것

- 세션 제목을 브랜치 이름으로 바꾸고 `tidy-checkouts`를 돌았다. 주 체크아웃을 `134aa26df`에서 `d2cf0bac7`로 당겼고, 병합된 `ops-backup-upgrade-tickets` 워크트리와 브랜치를 지웠다. 이 브랜치의 워크트리에 `EnterWorktree(path)`로 들어갔다.
- `origin/dev`의 여덟 커밋을 충돌 없이 합쳤다(`git merge`). 합치기 커밋의 pre-commit이 저장소 상태 시험 하나에서 빨갰다. 기능 계획 `.scratch/widget-login-state/plan.md`에 `**끝:**` 줄이 없었다. 이 티켓이 기능의 마지막 열린 티켓이라 끝 줄 `2026-12-07`과 기능 단락 `docs/release-notes/features/widget-login-state.md`를 같은 커밋에 싣고 `tools/plan_table.py`를 돌렸다.
- 이 티켓이 건드린 영역의 시험을 합친 뒤의 코드로 다시 돌렸다. 위젯 테스트 페이지 e2e 36개, 위젯 e2e 57개, 단독 배포 e2e 28개가 모두 통과했다. `-m llm_portal`은 1개 통과했다(LLM 토큰 합계 6,997, 입력 6,925, 출력 72, 모델 호출 2건, 트레이스 1개). 사진 비교는 이 티켓이 `packages/ui`, `apps/widget`, `apps/admin`을 건드리지 않아 돌리지 않았다.

## 셀프 리뷰

범위는 구현 커밋 하나(`8f24b93b1..0a1a09abf`), 파일 40개, 미추적 파일은 기능 단락 하나(리뷰 대상 아님)다. 표준 축은 sonnet·high, 명세 축은 세션의 모델이 돌았다. Critical은 없었다.

고친 것:

- 짧은 고지 한 줄이 말없이 사라지는 길(표준 축 Major). 옛 페이지는 짧은 고지를 코드에 박아 늘 그렸는데, 지금 위젯은 위젯 설정의 `notice_summary`가 있을 때만 그린다(`web/apps/widget/lib/widgetSettings.ts`, `NoticeLine`). 배포 안내 "위젯 설정 넣기"에 선택 칸 `notice_summary`를 더하고 올리기 노트 4단계에 같은 줄을 넣는 길을 적었다. 예시 SQL과 e2e의 `INSERT`는 같은 꼴을 지켜 바꾸지 않았다.
- 등록되지 않은 사이트 이름의 알림 문구. 올리기 노트와 안내가 "설정을 받지 못했다"고 적었는데, 이름이 등록되지 않으면 404이고 위젯은 "위젯 설정이 올바르지 않습니다."를 그린다(안내 13절과 `EMBED.md`). 둘 다 고쳤다.
- 판 "1" 거부 글이 가리키는 경로. 글이 `deploy/standalone/README.md`를 가리켰는데 운영자가 푼 묶음에는 그 경로가 없다(`tools/release.py`의 `DEFAULT_SOURCE`가 `deploy/standalone`이고 묶음은 `agent-os-<N>/` 안에 틀의 파일을 둔다). `web/apps/portal/server/config.ts`의 `MOVE_HINT`를 묶음의 `README.md`의 "위젯 설정 넣기"로 고치고 시험과 올리기 노트도 맞췄다.
- 변이 색인 `.scratch/pilot-portal/probes/README.md`의 세 행(변이 수 14→3, 23→9, 23→22와 걷어 낸 변이의 설명). 변이 표 넷은 `uv run python tools/mutate.py --check`로 원문 확인만 했고(22, 19, 3, 9개 모두 한 번씩), 변이를 다시 돌리지는 않았다. 색인의 "잰 판" 칸에 그렇게 적었다.
- 안내 4절의 `### 위젯 설정 넣기` 소절 끝에 `### 방문자 쪽 확인하기` 제목을 더해 방문자 확인 문단이 앞 소절에 딸리지 않게 했다.
- `web/apps/portal/server/paths.ts` 주석의 "상태" 끝점 잔존, `.scratch/pilot-portal/spec.md`의 옛 요약(덮개를 페이지가 그린다, 둘 다 사이트의 비활성 단추, `notice` 칸)과 "여섯 갈래" 주석.
- 티켓의 두 체크박스 문장에 실제를 덧붙였다. `tokenProvider` 단위 시험은 번들 없는 고전 스크립트라 불러올 수 없어 e2e가 순서를 본다. 준비의 `psql`은 `deployment.e2e.ts` 안의 함수라 불러 쓰지 못한다.

남긴 것:

- ADR 0050이 상태 끝점과 401을 옛 그대로 말하고(결정 "경로"와 "테스트"), ADR 0061에 이를 가리키는 이력이나 포인터가 없다. ADR 개정은 초안을 보여 승인받는 몫이라 고치지 않았다(`CLAUDE.md` 작업 규약 5).
- 고지 세 문단과 쿠키 문장 "30일"의 사본이 안내, 올리기 노트, `web/packages/e2e-standalone/e2e/files.ts`, 위젯 테스트 페이지 e2e(`sites.ts`)에 따로 있고 이를 대 보는 시험이 없다. 지금은 모두 같다(두 리뷰 서브에이전트가 각자 스크립트로 글자까지 대 봤다고 보고했다. 이 세션이 다시 대 보지는 않았다). 대 보는 시험을 두는 일은 이 티켓의 체크박스 밖이다.
- 이 커밋이 더한 주석과 시험 이름 15줄에 용어집이 피하라는 옛 이름 "위젯 미리보기 페이지"가 쓰였다. 이름 바꾸기가 저장소 전체에 걸쳐 있어(`chore/rename-portal-to-widget-preview`) 이 티켓에서 일부만 고치지 않았다.
- `CONTEXT.md`의 "운영자가 위젯 관리 화면에서 등록한다"는 화면이 아직 없는 지금은 앞선 말이다. 화면은 portal-admin이 짓는다.

다시 돌린 명령: 고친 뒤 `pnpm -C web/apps/portal exec vitest run server/config.test.ts`(111개 통과)와 `uv run python tools/mutate.py --check`(변이 표 넷)를 돌렸다. 나머지는 커밋의 pre-commit 결과로 갈음한다. 첫 커밋 시도는 `web/apps/portal/server/config.ts`의 `MOVE_HINT`가 Prettier 형식(따옴표 모양)에 걸려 web-verify에서 빨갰다. 그 한 줄을 고치고 `pnpm -C web verify` 전체(3,802개 통과)를 돌린 뒤 다시 커밋해 pre-commit이 통과했다.

## PR 직전 리뷰

`coderabbit-review` 서브에이전트가 `coderabbit review --agent --include-untracked --base origin/dev`를 돌렸다(CLI 0.7.5, 파일 54개, 종료 코드 0). `auth status`는 `Plan: Free`, `Seat: not assigned`였는데 `review_completed`가 났으므로 CLI 축이다. 지적 2건은 모두 오탐이고 유효와 보류는 0건이다. 즉시 고칠 것은 없었다.

- `web/apps/portal/e2e/acknowledge.e2e.ts` 140~143행, 토큰 응답을 기다리지 않고 호출 순서를 본다는 지적. 오탐이다. 덮개는 마지막 답이 `notice-required`가 아니게 될 때만 걷히고(`ConnectedWidget.tsx`의 `noticeRequired`, 이 세션이 읽어 확인했다), 걷힌 시점에는 토큰 요청이 이미 나간 뒤다. 확인 기록이 토큰 요청보다 먼저 가는 순서는 `browser/portal.ts`의 `tokenProviderOf`가 `acknowledgedNow`일 때 `recordAcknowledgement`를 기다린 뒤 토큰을 묻는 코드로 보장한다(이 세션이 읽어 확인했다).
- `web/apps/portal/server/handler.ts` 253행, `notice-required` 응답을 위젯의 토큰 처리기에서 따로 가르라는 지적. 오탐이다. 위젯 쪽 처리는 이 기능의 앞 티켓(09~11)이 이미 넣었고, 포털의 응답 규약은 `acknowledge.e2e.ts`가 실제 끝점으로 본다.

서브에이전트가 직접 읽은 `server/` 여덟 파일과 `browser/portal.ts`, e2e-standalone의 `files.ts`·`stack.ts`, 배포 틀 둘에서 보안·버그·성능 문제는 더 나오지 않았다.

## 회고

후보 다섯, 승인 0, 기각 5, 넘김 0이다. 사용자에게 물을 것이 없어 답을 기다리지 않았다.

- 합치기 커밋의 pre-commit이 전체 검사를 11분 넘게 돈 뒤에야 기능 계획의 `**끝:**` 줄 누락이 드러났다(pytest 607.5초, 러너 출력에서 읽었다). 기각. 이미 있는 지침과 검사가 그 자리에서 잡았다. `docs/agents/issue-tracker.md` 전체 계획 절의 "나란히 돈 마지막 티켓 둘"이 늦게 병합하는 세션이 기준 브랜치를 합치고 저장소 상태 시험을 돌리라고 하고, `tests/test_plan_status.py`가 끝 줄 누락을 막았다. 느린 한 바퀴는 열린 항목 `docs-only-commit-precommit-slow-again`이 맡는다. 그 항목은 문서만 바꾼 커밋의 경우라, 합치기 커밋은 그 회차로 세지 않았다.
- 구현 세션이 쓴 문서의 사실 주장(짧은 고지 칸 `notice_summary`가 빠진 것, 등록 안 된 이름의 알림 문구, 묶음에 없는 경로)이 어긋나 두 축 리뷰가 잡았다. 기각. 리뷰가 제 몫을 한 사건이다(4단계의 "리뷰가 잡도록 둔 기준" 갈래).
- `git status --porcelain`이 약 16,000자를 내어 큰 결과 알림 훅이 알렸다. 기각. 이미 있는 훅이 알렸다.
- 도구 호출 앞의 중간 문장이 한국어가 아니라고 `PreToolUse` 훅이 알렸다. 기각. 이미 있는 훅이 그 자리에서 알렸다.
- 셀프 리뷰 보고를 받은 턴이 아니라 반영을 마친 뒤에 일지로 옮겼다(열린 항목 `0536`이 맡는 것). 압축이 끼지 않아 보고 원문을 찾는 데 든 비용이 없었다. 비용 없는 사건이라 회차로 세지 않았다.

만료: `uv run python tools/queue_open_rows.py`와 `--ref origin/dev` 두 출력에 모두 든 여덟 항목(`directive-length-bound-at-writing`, `git-add-all-staged-leftover-judge-tree`, `interview-first-question-assumes-planned-shape`, `llm-local-record-uncommitted-tree`, `open-session-focus-sidebar-row-not-found`, `ruff-format-hook-skips-staged-markdown`, `subagent-report-line-numbers-wrong`, `ticket-only-harness-pr-blocked-at-ci`)의 상태 줄을 `만료 2026-12-07 (ADR 0036)`로 고쳤다. 새 항목은 쓰지 않았고 기존 항목에 회차를 더하지도 않았다.

## PR 봇 첫 회차

PR #691(헤드 `c149272`)에서 검사 열두 개가 모두 초록이었고 봇 둘이 코멘트를 남겼다. 둘 다 첫 회차다.

- CodeRabbit 인라인 지적 1건(Minor), 올리기 노트가 옛 `intro = ""`를 그대로 옮기라고 읽힐 수 있다. 유효. `widget-admin/src/widget_admin/migrations/versions/0001_sites.py` 60행이 글 칸마다 `<> ''` 제약을 걸어 빈 글 한 칸이 `INSERT` 전체를 거부한다(이 세션이 읽어 확인했다). 올리기 노트 4단계에 빈 글로 적어 둔 칸은 옮기지 않고 뺀다는 문장을 더해 고쳤다.
- claude-review 지적 5건(Minor 4, Nit 1). 이미 이 PR 본문의 "남긴 위험"에 적힌 것이 셋이다(ADR 0050이 옛 끝점 계약 그대로, 고지 사본 대조 시험 없음, 옛 이름 "위젯 미리보기 페이지"). 고치지 않는다. 네 번째, `server/site-check.ts`가 시작 때 에이전트 이름을 더는 대 보지 않아 잘못 적힌 에이전트는 질문 때 `serve`가 거절하는데, 그 새 실패 경로를 덮는 시험이 있는지는 확인하지 못했다. 이 PR이 만든 경로가 아니라 위젯 설정 쪽의 몫이므로 아래 "다음"에 적었다. 다섯째 Nit(`bandHtml`이 배열을 돌려준다)은 동작이 맞고 작성자 재량이라 고치지 않는다.

## 인계

컨텍스트가 인계 문턱(20만 토큰)을 넘은 채 커밋 뒤 경계에 와서 새 세션에 넘기려 했으나 열지 못했다. 사용자의 이번 요청은 "pr 열고 병합"이다.

- 한 것: 브랜치를 푸시하고 PR #691(`feat!:`, 헤드 `c149272`)을 열었다. 봇 첫 회차가 끝났고 CodeRabbit의 빈 `intro` 지적을 반영한 커밋 하나가 로컬에만 있었다(이 절 뒤에 푸시한다).
- 남은 것: 그 커밋을 푸시하고 `merge.md` 2(봇 회차)부터 병합까지. 이 세션이 잇는다.

open-session을 부른다 2026-12-07T10:46Z

인계 못함 커밋 뒤: 새 세션 화면이 30초 안에 그려지지 않아(`fired=`만 나오고 `page=`와 `sent=`가 없었다. 첫 줄 `idle=`이 4,235,257초로 찍혀 PC가 오래 입력이 없던 것으로 읽힌다) 보내지 못했다. 같은 파일로 다시 돌리지 않았고, 제목은 원래대로 되돌렸으며, 이 세션이 `merge.md` 2부터 이어 간다.

## 다음

- 이 브랜치로 PR을 열 때 제목 접두에 느낌표를 붙인다(`feat!:`). 올릴 때 할 일은 `docs/release-notes/upgrade/portal-follows-widget-settings.md`에 이미 있다.
- 위젯 설정에 적힌 에이전트가 사이트 파일이 그 사이트에 연 에이전트 안에 없을 때(질문 때 `serve`가 거절한다) 위젯이 무엇을 보이는지 덮는 시험이 있는지 본다. 없으면 시험을 더한다(claude-review 지적, 이 PR의 몫이 아니다).
- 이 PR이 병합되면 기능이 끝난다(`**끝:**` 줄이 선다). 끝 줄을 적은 커밋이 dev에 병합되면 출시 PR(dev→main)을 여는 계기다(`next-session` `merge.md`의 "출시 PR").
- ADR 0050에 상태 끝점 폐기와 401 폐기의 이력을 더하는 초안은 사용자 승인이 필요하다.
