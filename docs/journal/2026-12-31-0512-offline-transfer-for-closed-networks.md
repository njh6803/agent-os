# 일지: 인터넷이 막힌 서버로 이미지와 임베딩 모델을 옮긴다 (deploy-package 10)

## 사용자 프롬프트 (원문)

세션을 연 첫 메시지(next-session 지시문). 부모 세션이 보낸 것이고 앱은 "사용자 입력이 아니다"라고 표시했다. 이 절을 쓸 때까지 사용자가 직접 친 말은 없다.

> .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `/home/user/agent-os`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/deploy-package/issues/10-offline-transfer.md
>
> 다음 작업: .scratch/deploy-package/issues/10-offline-transfer.md. 인터넷이 막힌 서버로 이미지와 임베딩 모델을 옮긴다(offline save/load)
> 다음 단계: 구현
> 어디서: 새 세션. 나란히 여는 3 중 3.
> 시작 프롬프트: /implement .scratch/deploy-package/issues/10-offline-transfer.md
> 브랜치: feature/10-offline-transfer
> 모델: Sonnet 5.6 / high
> 읽을 것: docs/journal/2026-12-31-0143-start-both-bundles-joined.md 의 "다음". 나란히 도는 티켓 .scratch/deploy-package/issues/04-setup-env-and-certificates.md, .scratch/deploy-package/issues/07-stop-and-status.md
> 이어받을 상태: 나란히 도는 티켓 04와 07도 deploy/reference/manage.sh 와 tests/tools/test_manage.py 를 고칠 것으로 보인다(어림). 나중에 병합하는 쪽이 dev를 합쳐 푼다. 사용자가 직접 한 지시: "아래 두 작업은 내 PC 세션이 하고 있으니 다음 작업으로 열지 마. 두 PR이 dev에 병합될 때까지 적용하고, 인계할 때 지시문에도 적어 줘. 1. .scratch/pilot-release/issues/01-gemma4-new-file-on-24gb-gpu.md (feature/01-gemma4-new-file-on-24gb-gpu) 2. 대기열 run-checks-out-of-memory-with-parallel-sessions (chore/run-checks-share-memory). tools/run_checks.py를 고치는 다른 대기열 항목도 빼 줘."
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지. 병합은 사용자에게 먼저 묻는다

## 한 일

- `deploy/reference/manage.sh`: `offline save [폴더]`, `offline load [폴더] [--sha256 <값>]`. 모으기는 새로 푼 폴더에 `.env`가 없어 구성 파일과 양식을 임시 폴더에 복사해 읽는다. 올리기는 목록 파일의 해시를 찍고 같다는 답(또는 `--sha256`)을 받은 뒤에만 파일을 대 보고 올린다. `compose.override.yaml`은 serve 이미지의 python이 YAML의 마디(node)만 읽어 `image` 줄을 더하거나 고친다.
- 시험: `tests/tools/test_manage_offline.py`(가짜 docker, override 프로그램은 가짜 docker가 받은 글을 꺼내 따로 돈다). 시험 파일을 따로 둔 것은 나란히 도는 04·07과의 충돌을 줄이려는 것이다. 그래서 `_bash`·`Call` 같은 도우미가 `test_manage.py`와 겹친다.
- 변이 표 `.scratch/deploy-package/probes/offline_mutations.toml`(열 변이, 모두 빨강).
- 진짜 Docker 프로브 `.scratch/deploy-package/probes/offline_real/`.
- 명세 "폐쇄망 반입 돕기"에 부르는 모양, ID를 견주지 않는 까닭, 병합 키를 쓴 override의 처리를 적었다. 티켓 12에 명령 모양과 두 단독 안내의 ID 대조 문제를 넘겼다.

## 진짜 Docker 확인

`offline_real/probe.py`를 고친 최종 코드로 돌려 측정 23회차, 측정 아님 0회차였다(프로브가 찍은 것). 바깥이 막히고 이미지가 없는 두 번째 데몬에서 `offline load`(96초)와 `up`(43초)이 됐고, 옮긴 모델로 임베딩 서버가 길이 1024의 벡터를 냈다. 모은 폴더는 4.06GiB다. 셀프 리뷰 반영 전의 첫 실행은 두 번째 데몬이 뜨지 않아 모으기까지만 쟀다(`ip` 명령이 없었다. 데몬 로그를 손으로 봤다).

## 알게 된 것

- Docker 29는 새 설치의 이미지 저장소가 containerd다. containerd에서 `docker save`한 이미지를 overlay2 데몬에 `docker load`하면 층(RootFS.Layers)은 같고 ID(`.Id`)가 다르다(손으로 봤고 프로브가 다시 본다). 두 단독 배포 안내의 ID 대조는 이 짝에서 다르다고 나온다. 이 티켓의 범위 밖이라 안내는 고치지 않았다.
- Compose의 `config --images <서비스>`는 그 서비스가 기대는 서비스의 이미지까지 낸다. 서비스마다의 이미지는 정규화된 `config` 출력에서 읽는다(2.20.2와 5.8.1에서 손으로 봤다).
- 이 클라우드 컨테이너에는 `ip` 명령이 없다. 프로브의 새 네트워크 이름공간의 `lo`는 ioctl로 켠다.

## 셀프 리뷰

`code-review`를 커밋 전 작업 트리(기점 `125b3a72`)에 두 서브에이전트로 돌렸다. Critical은 없었다. Major 둘이다.

고친 것:
- (명세 축 Major) 윈도 Git Bash에서는 `/`로 시작하는 인자가 윈도 경로로 바뀌어 컨테이너 안의 경로가 깨진다. `MSYS_NO_PATHCONV=1`과 `cygpath -m`을 뒀다. 윈도의 진짜 Docker에서는 돌려 보지 못했다(MSYS의 알려진 동작에 근거한다).
- (표준 축 Major) 변이 표의 표지가 실제 실패 출력에 없던 넷을 고치고 변이를 다시 돌렸다.
- 다음 할 일이 빠진 실패 안내, `C:\…` 폴더, 임시 임베딩 컨테이너를 내리지 못했을 때의 알림, `<<`로 들여온 서비스를 덮는 override 프로그램, `chown` 두 곳의 중복(`own_models`), 도구 컨테이너 주석.
- 시험: 늘 거짓이던 `chown.args[-4:]` 단언, 실패 까닭을 보지 않던 시험들.
- 프로브: "바깥으로 못 나간다"의 대조(기본 경로가 없고 `lo`와 `docker0`만 있다), 두 데몬의 저장 방식 확인.

남긴 것과 까닭:
- 시험 도우미의 중복: 위 "한 일"의 까닭이다.
- "처음이면 `setup`"이 아직 없는 명령을 알린다: `up`의 안내와 같고 티켓 04가 세운다(PR #871에서 보류한 것과 같다).
- `offline_save`가 길다: 한 흐름이고 판단 항목이다.

## 커밋

첫 커밋은 pre-commit 둘에 막혔다. 변이 표의 표지 하나(`assert 0 == 1`)를 `tools/mutate.py --staged`가 단언 풀이 줄이라 거절해 단언에 메시지를 달았다. `web-verify`는 `TextLink.stories.tsx`를 돌리던 브라우저의 연결이 끊겨(`VITEST_BROWSER_CONNECTION_CLOSED`) 실패했고, 시험 5752개는 통과했다. 그 파일만 다시 돌려 통과한 것을 봤다(`pnpm -C web exec vitest run apps/admin/components/atoms/TextLink.stories.tsx`, 손으로 봤다). 검사를 함께 돌릴 때의 부하 탓으로 어림한다.

## PR 직전 리뷰

CodeRabbit CLI는 이 컨테이너에 없어 대체 둘을 `dev`를 합친 뒤에 돌렸다.

- 보안(`/security-review`, 서브에이전트 하나): HIGH·MEDIUM 지적 0건(코드를 읽어 판단했고 실행은 하지 않았다). 해시 확인 전에는 `docker load`·`run`을 부르지 않는 차례, 표의 값이 옵션이 되지 않는 모양 검사, override를 마디만 읽는 것을 확인했다고 적었다. 해시를 확인한 뒤 폴더가 바뀌는 경합은 이론적이라 뺐다. 지적이 없어 거르는 단계는 돌리지 않았다.

- 버그·성능(`bug-perf-review`): Critical·Major 0건, Minor 3건(유효 2, 보류 1), 오탐 2건. 셋 다 고치는 값이 작아 고쳤다.
  - override 쓰기가 실패하면 보여 주지 않은 줄을 넣으라고 안내하고 임시 사본이 남았다.
  - 모으는 동안 대상 폴더가 생기면 그 안으로 옮기고 성공이라고 알렸다. 옮기지 않고, 모은 것은 지우지 않은 채 그 자리를 알린다.
  - (보류 판정) ARM PC에서 모으면 서버에서 뜨지 못하는 이미지가 모인다. 받는 PC의 Docker가 amd64가 아니면 모으기를 멈춘다.
  - 오탐은 아직 없는 `setup` 안내와 중간에 끊을 때의 정리(세 신호 모두 지웠다고 그 리뷰가 적었다)다.

## 봇 회차

CodeRabbit은 무료 리뷰 한도에 걸려 리뷰가 없었다(`Review rate limited`). claude-review 첫 회차는 Minor 4, Nit 1이었다.

- 고침: 셸 안의 override 프로그램을 타입 우회 판정자가 보지 않는다. 시험이 `tools/check_type_escapes.py`의 `escapes_in`에 그 글을 넣고, 변이로 빨강을 봤다.
- 보류: `read_offline_images`·`read_offline_table`이 부르는 쪽의 배열과 전역 `TOOL_IMAGE`를 채운다. bash에는 값을 돌려줄 길이 좁고, `TOOL_IMAGE`는 끝날 때의 정리(`cleanup` 트랩)가 써서 전역이어야 한다.
- 보류: `offline_save`·`offline_load`가 길다. 한 흐름이고 단계마다 머리 줄이 있다.
- 보류: `sync_override`의 실패 갈래가 `PENDING`을 지운다. 바꿔 끼우기 앞의 새 파일을 정리하는 지금의 길이고 한 번에 하나만 쓴다.
- Nit(시험 이름): 새 시험의 이름은 한국어 행동 문장이다.

## 회고

후보 9건: 승인 6, 기각 3, 넘김 0.

- **표지를 실패 출력을 보지 않고 골라 변이 표의 넷이 틀렸고 하나가 커밋에서 막혔다.** 승인(회차). `mutation-table-checked-late`, 16회차.
- **web-verify의 storybook 브라우저 연결이 끊겨 커밋이 막혔다.** 승인(회차). `storybook-browser-connection-drops-precommit`, 3회차.
- **깊이가 없는 세션에 인계 계기가 커밋마다 왔다.** 승인(회차). `handoff-trigger-repeats-at-depth-limit`, 10회차(병합 때 티켓 07의 세션이 9회차를 먼저 적은 것을 보고 옮겼다).
- **프로브가 두 번째 데몬을 띄우지 못했는데 작업 폴더를 지워 로그가 없었다.** 승인(회차). `probe-long-run-fails-without-logs`, 2회차.
- **두 단독 배포 안내의 ID 대조가 저장 방식이 다르면 거짓으로 다르게 나온다.** 승인(고침, 사건 1). 이 PR의 범위 밖(제품 경로의 안내)이라 대기열 `standalone-guide-image-id-compare-differs-across-stores`에 뒀다.
- **받은 티켓을 `in-progress`로 먼저 바꾸지 않았다.** 승인(회차). `received-ticket-not-marked-in-progress-first`, 1회차.
- 윈도 Git Bash의 경로 바꾸기를 셀프 리뷰가 잡았다: 기각(리뷰가 제 몫을 했다. 스크립트 전체에 `MSYS_NO_PATHCONV=1`을 걸었고 호스트 경로는 `host_path`를 지난다).
- 큰 heredoc, 맨 `python3`, 작업 폴더를 옮기는 `cd`, 게이트를 파이프로 돌린 것: 기각(이미 있는 훅이 그 자리에서 막거나 알렸다).
- 백그라운드 커밋이 도는 중에 환경의 Stop 훅이 커밋과 푸시를 시켰다: 기각(이 저장소의 훅이 아니고 손상이 없었다. 도는 커밋을 기다렸다).

만료할 대기열 항목은 없었다(`tools/queue_open_rows.py`).

## 다음

- PR #880의 봇 회차를 마치면 병합은 사용자에게 먼저 묻는다.
- 병합 뒤의 다음 작업은 `next-session`의 결정표로 정한다.
- 티켓 04(`.scratch/deploy-package/issues/04-setup-env-and-certificates.md`)가 `manage.sh`에 `docker run -v`로 이 기계의 경로(인증서 원본 등)를 넘길 때는 `host_path`를 지나게 한다. 윈도 Git Bash의 경로 바꾸기를 스크립트 전체에서 껐기 때문이다. 모델 폴더의 주인은 `own_models`가 맞춘다.
- 다음 작업으로 열지 않는 것(사용자 지시. 두 PR이 dev에 병합될 때까지): `.scratch/pilot-release/issues/01-gemma4-new-file-on-24gb-gpu.md`, 대기열 `run-checks-out-of-memory-with-parallel-sessions`와 `tools/run_checks.py`를 고치는 다른 대기열 항목.

## 병합 (사용자 승인 뒤)

> 응

"PR #880을 dev에 병합할까요?"에 대한 답이다. 그 사이 티켓 07(#883)이 먼저 병합돼 `manage.sh`, `test_manage.py`, 루트 `README.md`, 프로브 표, 대기열 항목 하나가 충돌했다. `manage.sh`는 07의 판에 반입 쪽 변경을 다시 얹었고 나머지는 양쪽을 남겼다. 07의 `docker` 호출은 기계의 경로를 인자로 넘기지 않아 `MSYS_NO_PATHCONV=1`의 영향이 없는 것을 코드를 읽어 확인했다.

