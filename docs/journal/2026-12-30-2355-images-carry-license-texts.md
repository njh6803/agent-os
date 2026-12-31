# 일지: 이미지 여섯에 빠진 오픈소스의 라이선스 글을 넣는다 (pilot-release 03)

## 사용자 프롬프트 (원문)

세션을 연 첫 메시지(next-session 지시문). 부모 세션이 만든 것이고 앱은 "사용자 입력이 아니다"라고 표시했다. 그 뒤 사용자가 직접 친 말은 없다.

> .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `/home/user/agent-os`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/pilot-release/issues/03-images-carry-license-texts.md
>
> 다음 작업: .scratch/pilot-release/issues/03-images-carry-license-texts.md. 이미지 여섯에 빠진 오픈소스의 라이선스 글을 넣는다
> 다음 단계: 구현
> 어디서: 새 세션. 나란히 여는 4 중 4.
> 시작 프롬프트: /implement .scratch/pilot-release/issues/03-images-carry-license-texts.md
> 브랜치: feature/03-images-carry-license-texts
> 모델: Sonnet 5.6 / high
> 읽을 것: docs/journal/2026-12-30-1958-license-file-in-repo-and-standalone-bundle.md의 "검사"와 "다음", docs/journal/2026-12-30-2338-live-model-check-and-deploy-guide.md에서 이미지 여섯을 지은 방법(standalone-e2e-cloud-build-needs-proxy-ca로 찾는다). 나란히 도는 티켓 .scratch/answer-eval/issues/16-evals-menu-and-home-screen.md, .scratch/deploy-package/issues/02-pin-doc-search-server-version.md, .scratch/answer-eval/issues/14-report-file-in-three-formats.md
> 이어받을 상태: 없음
> 확인할 선행 조건: 클라우드의 도커 빌드가 프록시 인증서를 믿지 않아 앞 세션 둘이 이미지를 우회해 지었다. 이 티켓이 더하는 둘째 빌드 맥락과 docker-bake.hcl로 짓기가 그 우회와 함께 되는지는 확인하지 못했다
> 이번 요청 범위: PR과 병합까지. 병합은 사용자에게 먼저 묻는다

이 세션의 제목은 `feature/03-images-carry-license-texts`다.

## 한 일

- 남의 패키지 20개의 글을 `deploy/images/third-party/<패키지 이름>/`에 두고 표(`README.md`)를 썼다. 글은 이미지에 든 판의 태그에서 받았다(받는 길은 표에 적었다).
- 이미지 여섯의 Dockerfile에 `LICENSE`와 패키지 폴더의 `COPY`를 경로마다 더했다. 화면 이미지 넷은 저장소 맨 위를 둘째 빌드 맥락 `repo`로 받는다. `docker-bake.hcl`(`_web`의 `contexts`), `stack.ts`의 `docker build`, `joint_runner` 프로브의 빌드 명령, Dockerfile 머리의 짓는 명령을 함께 고쳤다. 파이썬 이미지 둘은 허용 목록에 더했다.
- 프로브 `image_licenses.py`가 채운 자리(`LICENSE`, `third-party/`)를 세고 이미지에 없는 패키지의 폴더를 "남는 폴더"로 적게 고치고 `--local`을 더했다. 결과는 프로브의 `README.md`에 적었다.
- 단독 배포 안내 2절의 `LICENSE` 줄에 글의 자리를 이어 적었다.
- `deploy-package` 13에 둘째 맥락을 주라는 메모를 남겼다.

## 본 것

- 고치기 전 트리(`9e51da4`)로 지은 여섯 이미지에서 프로브가 찾은 글 없는 패키지는 명세의 스물둘과 같았다(이름과 판, 프로브의 출력을 손으로 봤다).
- 원본 태그와 npm 배포 압축에 라이선스 파일이 없는 것은 `@npmcli/agent`, `spdx-exceptions`, `spdx-license-ids`, `@reflink/reflink`와 운영체제 묶음 넷이었고, `client-only`는 등록 정보에 원본 저장소가 없고 배포 압축에도 없었다. 명세가 든 셋보다 많다. `chownr`은 태그에는 없고 같은 판의 배포 압축에 `LICENSE.md`가 있었다(손으로 봤다).
- LGPL 묶음의 고지 표는 태그 `v1.3.4`에서 29줄이고, 이미지의 `versions.json` 라이브러리 28개가 모두 그 표에 있었다. 명세의 "서른하나"는 `main` 가지의 표를 센 값이다(손으로 봤다).
- `www.gnu.org`는 이 컨테이너의 프록시에서 연결이 끊겨(curl 종료 35, `ws_closed_mid_exchange`) LGPL·GPL 글은 SPDX 저장소 `v3.29.0`에서 받았다.

## 검사

- 클라우드의 도커 빌드는 프록시 인증서를 믿지 않아, 바탕 이미지 둘에 `ca-bundle.crt`와 환경 변수를 더한 임시 이미지를 저장소 밖에 만들고 `--build-arg`(`PYTHON_IMAGE`, `NODE_IMAGE`)로 바꿔 끼웠다. 저장소의 Dockerfile은 고치지 않았다. 둘째 빌드 맥락도 bake도 이 길과 함께 됐다(실행).
- `docker buildx bake -f deploy/images/docker-bake.hcl`(바탕 둘을 `--set`으로 바꾸고 `cache-from`·`cache-to`를 비움): 여섯이 지어졌다(실행). 프로브는 `빠진 것 없음` 6(실행).
- 대조: 글 둘을 지우고 폴더 하나를 더한 이미지에서 프로브가 `빠진 것 있음` 2, `남는 폴더 있음` 1을 냈다(실행).
- 단독 배포 e2e(실제 모델 포함): 42 통과, 1 건너뜀(네트워크 없는 MCP 실행 사례, 실제 모델 모드의 정상 동작)(실행). `docker build`에만 바탕 인자를 더하는 앞단 스크립트를 `PATH` 앞에 두고 `AGENT_OS_STANDALONE_LLM=1`로 쳤다. `stack.ts`가 둘째 맥락을 주고 지은 이미지다.

## 셀프 리뷰

`/code-review`, 고정점 `9e51da4`(`origin/dev`), 커밋 0, 파일 16, 미추적은 `deploy/images/third-party/`와 일지다. 표준 축(sonnet·high) Critical 0, Major 1(판단), 명세 축 빠진 구현 0, 틀려 보이는 것 4.

**고친 것**

- Major(두 축): 배포 안내의 새 문장 "이미지에 든 오픈소스의 라이선스 글은 저마다의 패키지 폴더에 있고"가 보편 주장이라 반례가 있었다(LGPL 묶음 속 라이브러리의 글은 어디에도 없고, 데비안 패키지의 글은 `/usr/share/doc`에 있다). "파이썬 패키지와 node 패키지의 라이선스 글"로 좁혔다.
- 명세의 "서른하나": 묶음의 라이브러리 수를 세어 말하던 세 자리에서 수를 뺐고, 396줄의 `main` 가지 측정 옆에 이미지에 든 판의 표가 29행임을 적었다.
- "29줄"은 표의 행 수라 "29행"으로(파일은 42줄이다). "`agent-os-widget-admin`에는 남의 것이 없다"는 "채울 남의 글이 없다"로.
- 프로브의 불리언 인자(`python: bool`, `local: bool`)는 `CODING_STANDARDS.md`의 "불리언 플래그 인자를 만들지 않는다"에 걸려 열거(`Kind`, `Source`)와 함수 나누기(`fetch`, `export`)로 바꿨다. 고친 프로브를 같은 이미지에 다시 돌려 출력이 같았다(실행).
- 프로브 독스트링의 "남는 폴더"가 빈 폴더는 세지 않는 것을 적었다. 화면 Dockerfile 넷의 머리 주석에 경로를 하나씩 적는 까닭(맨 위의 `.env`)을 더했다.

**남긴 것**

- Nit(중복 코드): 화면 Dockerfile 셋의 같은 `COPY` 줄. 티켓이 경로를 적어 복사하라고 정했다.
- 참고(명세 축): `client-only`와 `@reflink/*`는 등록 정보에 만든 사람 칸이 없어 배포 계정을 적었고 그 사정을 글에 밝혔다. 그대로 둔다.

표준 축은 원본 글과 고지 파일을 받아 둔 태그와, SPDX 글을 `v3.29.0`에서 다시 받은 것과 바이트로 맞댔고, 명세 축은 reflink의 운영체제 묶음 셋(이 세션이 받지 않았던 것)의 배포 압축에도 라이선스 파일이 없음을 보았다. 이 세션도 뒤에 셋을 받아 확인했다(`tar -tzf`, 손으로 봤다).

## 커밋

- 첫 커밋 시도의 pre-commit은 pytest 하나가 빨갰다(`tests/channel/http/test_end_user.py::test_구독이_트레이스를_읽는_바로_그때_실행이_움직여도_빠짐도_중복도_없다`의 `asyncio.timeout(5)` 초과, 11,494 통과, web-verify는 통과). 이 변경은 `src/`를 건드리지 않는다. 그 파일만 돌리면 107 통과였다(실행). 부하에서만 나는 시간 시험으로 본다(어림). 코드를 고치지 않고 다시 커밋했다.
- 그 첫 시도 중에 커널이 `chrome-headless` 하나를 메모리 부족으로 죽였다는 기록이 있었다(`dmesg`를 손으로 봤다). web-verify는 통과했다.
- 둘째 시도의 pre-commit은 모두 통과해 `14690cc`가 됐다(pytest 1076.5s, web-verify 464.1s). 앞에서 빨갛던 시험도 통과했다. ruff 둘도 통과했다. `-m llm_local`은 돌리지 않았다. 이 변경은 `docs/constitution/operations.md`의 병합 조건 범위에 들지 않는다(`deploy/images/`, 프로브, 문서, e2e의 짓기 명령).
- 커밋 앞에 dev의 #859(헌법 문장)를 fast-forward로 받았다. 겹친 파일은 없었다. 열린 PR #858이 `.scratch/pilot-release/spec.md`의 다른 자리(284줄과 611줄 근처)를 고친다(`gh api`의 patch를 손으로 봤다).

## 인계 (커밋 뒤)

이 세션의 제목은 `feature/03-images-carry-license-texts`다. 커밋 뒤에 세션 컨텍스트가 인계 문턱을 넘었다는 계기를 받아 넘긴다(계기 문장의 값 438,943 토큰).

- 한 것: 커밋 `14690cc`(제품 변경, 프로브, 안내, 일지)를 만들고 이 일지 커밋을 푸시한다. 검증은 위 "검사"와 "커밋"에 있다.
- 남은 단계: 티켓을 `done`으로 바꾸고 체크박스를 표시한 커밋(`uv run python tools/plan_table.py`를 돌려 `.scratch/plan.md`까지), PR 열기(base `dev`, `.github/PULL_REQUEST_TEMPLATE.md`, 제목 꼬리 `(pilot-release 03)`, 느낌표 없음), `next-session` `merge.md` 2(봇 회차), 일지의 회고와 "다음", 병합, 뒷정리, 다음 작업 정하기. 기능의 마지막 티켓이 아니라 `**끝:**` 줄과 기능 단락은 없다. `upgrade/` 원고도 없다(운영자가 올릴 때 손댈 것이 없다).
- 병합은 사용자에게 먼저 묻는다.
- PR 본문에 적을 것: 이미지는 프록시 인증서 때문에 바탕 이미지 둘을 바꿔 끼워 지었다(저장소의 Dockerfile은 그대로). LGPL 묶음의 라이브러리마다의 글은 두지 않는다(명세의 결정, 법률 검토 없음). 계약(`sdk/`, `openapi.json`, `widget-admin/openapi.json`, 헌법)은 바뀌지 않는다. `deploy-package` 13에 둘째 빌드 맥락 메모를 남겼다.
- 답을 기다리는 질문은 없다. 사용자의 PC에는 붙어 있지 않았다. 이어서 쓸 스크래치패드 파일은 없다(이미지를 다시 지어야 하면 위 "검사"의 길대로 바탕 이미지를 새로 만든다).

## 회고에서 볼 것

- 클라우드의 도커 빌드가 프록시 인증서를 믿지 않아 이번에도 우회했다(대기열 `standalone-e2e-cloud-build-needs-proxy-ca`). 이번에는 `--build-arg`로 바탕 이미지만 바꿔 저장소 파일을 고치지 않는 길이 됐다. 다만 바탕의 환경 변수가 최종 이미지에 남는다.
- `www.gnu.org`가 클라우드 프록시에서 끊겨 SPDX 저장소로 받았다.
- 전체 검사 중 `test_end_user.py`의 5초 시간 시험이 한 번 빨갰고 커널이 `chrome-headless`를 죽인 기록이 있었다.
- PreToolUse 훅이 `cd`, 긴 heredoc, `python3`, 파이프 판정 명령을 여러 번 막거나 알렸다(이 세션이 몇 번 다시 쳤다).

## 이어받은 세션 (커밋 뒤)

이 세션의 제목은 `feature/03-images-carry-license-texts`다. 세션을 연 첫 메시지(부모 세션이 만든 next-session 지시문, 앱은 "사용자 입력이 아니다"라고 표시했다)의 원문은 아래와 같다.

> .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `/home/user/agent-os`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/pilot-release/issues/03-images-carry-license-texts.md
>
> 다음 작업: .scratch/pilot-release/issues/03-images-carry-license-texts.md. 이미지 여섯에 라이선스 글을 넣는 일의 남은 단계(티켓 닫기, PR, 봇 리뷰, 병합)
> 다음 단계: 구현
> 어디서: 새 세션. 파일을 읽거나 고치기 전에 git fetch origin feature/03-images-carry-license-texts, git switch feature/03-images-carry-license-texts, git merge --ff-only origin/feature/03-images-carry-license-texts 를 차례로 치고 하나라도 실패하면 아무것도 고치지 말고 사용자에게 알린다
> 시작 프롬프트: /implement .scratch/pilot-release/issues/03-images-carry-license-texts.md
> 브랜치: feature/03-images-carry-license-texts
> 모델: Sonnet 5.6 / high. 2의 잇는 지시문
> 읽을 것: docs/journal/2026-12-30-2355-images-carry-license-texts.md
> 이어받을 상태: 인계: 커밋 뒤. 구현, 셀프 리뷰, 검증, 커밋, 푸시가 끝났다. implement 스킬의 시작 단계(티켓을 in-progress로, 구현)는 다시 밟지 않는다. 남은 것은 티켓을 done으로 바꾸고 체크박스를 표시한 커밋(tools/plan_table.py를 돌려 .scratch/plan.md까지), PR 열기(base dev), next-session merge.md 2(봇 회차), 일지의 회고와 "다음", 병합, 뒷정리, 다음 작업 정하기다. 일이 끝나거나 막히면 session_01HXNnb4JxVWNTa2QYcPeaBz 에 결과를 한 줄 보낸다. 일지: docs/journal/2026-12-30-2355-images-carry-license-texts.md
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지. 병합은 사용자에게 먼저 묻는다

- 티켓을 `done`으로 바꾼 커밋은 `2837373`이다. pre-commit을 통과했고 푸시했다(실행). `tools/plan_table.py`는 `.scratch/plan.md`를 바꾸지 않았다.
- 그 커밋 뒤에 인계 계기(200,649 토큰)를 받았다. 지시문의 "이어받을 상태"가 `인계: 커밋 뒤`로 시작해 `handoff.md`의 인계하지 않는 때 셋째에 들므로 넘기지 않았다.

## PR 직전 리뷰

- CodeRabbit CLI는 이 컨테이너에 없다(`command -v coderabbit` 종료 1, 실행). 대체 둘을 돌린다.
- 클론에 `origin/HEAD`가 없어 `git remote set-head origin dev`를 쳤다(실행).
- `/security-review`: 발견 0. 조사 서브에이전트 하나가 파일을 읽고 검색한 정적 검토이고, 거를 지적이 없어 거르기 서브에이전트는 띄우지 않았다. 이미지를 짓거나 코드를 실행하지는 않았다. 저장소 맨 위의 `.env`는 `--from=repo`의 `COPY`가 경로를 하나씩 적어 이미지 층에 들어가지 않는다고 읽었다. BuildKit이 `repo` 맥락의 어느 파일까지 빌더로 보내는지는 재 보지 않았다.
- `bug-perf-review` 서브에이전트: 이슈 없음. 기준 `28d4cad`, 파일 51개를 읽고 검색해 판정했고 이미지를 다시 짓지는 않았다. 남의 라이선스 글 본문은 대부분 줄 수만 봤다(서브에이전트 보고).

## 인계 (PR 연 뒤)

이 세션의 지금 제목은 `feature/03-images-carry-license-texts`다. PR #862(base `dev`)를 연 직후 인계 계기(241,831 토큰)를 받아 넘긴다. 새로 친 사용자 프롬프트는 없다.

- 한 것: 티켓 `done`, PR 직전 리뷰(발견 0, 이슈 없음), PR #862 열기.
- 남은 단계: `next-session` `merge.md` 2(봇 회차, 첫 `@coderabbitai review` 코멘트부터), 일지의 회고와 "다음", 병합, 뒷정리, 다음 작업 정하기.
- 병합은 사용자에게 먼저 묻는다.
- 결과 보고: 일이 끝나거나 막히면 `session_01HXNnb4JxVWNTa2QYcPeaBz`에 한 줄을 보낸다.
- 답을 기다리는 질문, 이어서 쓸 스크래치패드 파일, 사용자의 PC 연결은 없다.

## 이어받은 세션 (PR 연 뒤)

세션을 연 첫 메시지(부모 세션이 만든 next-session 지시문, 앱은 "사용자 입력이 아니다"라고 표시했다)의 원문은 아래와 같다. 그 뒤 일지를 쓰는 때까지 사용자가 직접 친 말은 없다.

> .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `/home/user/agent-os`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/pilot-release/issues/03-images-carry-license-texts.md
>
> 다음 작업: .scratch/pilot-release/issues/03-images-carry-license-texts.md. PR #862의 봇 리뷰 반영과 병합
> 다음 단계: PR 반영·병합
> 어디서: 새 세션. 파일을 읽거나 고치기 전에 git fetch origin feature/03-images-carry-license-texts, git switch feature/03-images-carry-license-texts, git merge --ff-only origin/feature/03-images-carry-license-texts 를 차례로 치고 하나라도 실패하면 아무것도 고치지 말고 사용자에게 알린다
> 시작 프롬프트: /implement .scratch/pilot-release/issues/03-images-carry-license-texts.md
> 브랜치: feature/03-images-carry-license-texts
> 모델: Sonnet 5.6 / high. 2의 잇는 지시문
> 읽을 것: docs/journal/2026-12-30-2355-images-carry-license-texts.md
> 이어받을 상태: 인계: PR 연 뒤. PR #862(base dev)를 열었다. implement 스킬의 시작 단계, 티켓 닫기, PR 직전 리뷰, PR 열기는 다시 밟지 않는다. 남은 것은 next-session merge.md 2(봇 회차, 첫 @coderabbitai review 코멘트부터), 일지의 회고와 "다음", 병합, 뒷정리, 다음 작업 정하기다. 일이 끝나거나 막히면 session_01HXNnb4JxVWNTa2QYcPeaBz 에 결과를 한 줄 보낸다. 일지: docs/journal/2026-12-30-2355-images-carry-license-texts.md
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지. 병합은 사용자에게 먼저 묻는다

## 봇 회차

- claude-review 첫 회차(`41b4abb`): "지적 없음"(PR 코멘트를 `gh api`로 읽었다. 어느 커밋의 것인지는 코멘트 시각과 워크플로 실행 시각으로 가렸다).
- claude-review 둘째 회차(`3fe2a55`): Minor 1건, Critical·Major 0. 화면 Dockerfile의 `COPY` 줄과 표가 손으로 맞춰야 하는 같은 사실이라 검사를 붙이거나 후속 티켓으로 남기라는 것이다. 둘째 회차라 고치지 않고 이유를 PR 코멘트에 남겼다.
- CodeRabbit: 한도에 걸려 리뷰가 없었다(PR의 요약 코멘트 "Review limit reached"). 보안·버그 축은 PR 직전에 돈 대체 둘의 결과가 PR 본문에 있다.
- CI: `3fe2a55`의 첫 실행에서 `web` 잡이 15분 제한에 걸려 취소됐고 `verify`가 빨갰다. `playwright install-deps chromium` 단계가 00:52:54Z부터 01:02:13Z까지 걸렸다(GitHub API의 잡 단계 기록을 읽었다). 코드의 실패가 아니라고 보고(어림) 실패한 잡만 다시 돌렸다. 그 실행의 결과를 보기 전에 dev(`4e0167e`, #858)를 합치고 이 일지를 푸시한다.

## 인계 (커밋 뒤, 봇 회차 도중)

이 세션의 지금 제목은 `feature/03-images-carry-license-texts`다. 일지 커밋(`dd1fc77`) 뒤 인계 계기(250,720 토큰)를 받아 넘긴다.

- 한 것: claude-review 두 회차 반영(고칠 것 없음, Minor 1건 보류 코멘트), 실패한 CI 잡 다시 돌리기, dev(`4e0167e`) 합치기, 회고, "다음".
- 남은 단계: 푸시한 헤드에 `@coderabbitai review`를 남기고 `tools/wait_ci.py`로 기다리기(`merge.md` 2), 새 봇 지적 처리(둘째 회차부터라 Critical·Major만), 병합, 뒷정리, 다음 작업 정하기.
- 병합은 사용자에게 먼저 묻는다.
- 결과 보고: 일이 끝나거나 막히면 `session_01HXNnb4JxVWNTa2QYcPeaBz`에 한 줄을 보낸다.
- 답을 기다리는 질문, 이어서 쓸 스크래치패드 파일, 사용자의 PC 연결은 없다.

## 회고

후보 8건: 승인 3, 기각 2, 넘김 0, 일지에만 3.

- 승인: CI의 브라우저 의존 패키지 설치가 9분 넘게 걸려 `web` 잡이 취소됐다. 열린 항목이 이미 처방한 사건이다. 대기열 `ci-browser-deps-install-stalls` 5회차. 이 PR에서 고치지 않는다. 처방이 단계의 소요 시간 기록을 먼저 모으라고 하고, 이 티켓의 범위 밖이다. 새 훅·검사가 아니라 `hook_report.py`는 돌리지 않았다.
- 승인: 클라우드의 도커 빌드가 프록시 인증서를 믿지 않아 우회했다. 대기열 `standalone-e2e-cloud-build-needs-proxy-ca` 8회차. 이번 우회(`--build-arg`로 바탕 이미지만 바꿈)는 저장소 파일을 고치지 않았다.
- 승인: `gh pr checks`가 클라우드에서 HTTP 403이었다(GraphQL이 막혀 있다). 대기열 `skills-call-gh-pr-blocked-in-cloud` 17회차.
- 기각: `www.gnu.org`가 프록시에서 끊겨 SPDX 저장소로 받았다. 한 번이고 고칠 자리가 없다.
- 기각: PreToolUse 훅이 `cd`, 긴 heredoc, `python3`, 파이프를 막거나 알렸다. 있는 훅이 그 자리에서 잡았다.
- 일지에만: 클론에 `origin/HEAD`가 없었다(대기열 `cloud-session-clone-has-no-origin-head`). 열린 PR #861이 그 항목 파일을 고치고 있어 회차를 더하지 않았다.
- 일지에만: `test_end_user.py`의 5초 시간 시험이 부하에서 한 번 빨갰다. 받아들여 닫은 종류(대기열 306)다.
- 일지에만: 전체 검사 중 커널이 `chrome-headless`를 메모리 부족으로 죽였다. 검사는 통과했다.
- 만료: 후보 `git-commit-graph-merge-crash`는 열린 PR #860이 그 파일을 고치고 있어 닫지 않았다.

## 다음

- PR #862의 검사가 초록이면 사용자에게 병합을 묻고, 승인을 받으면 squash로 병합한 뒤 `session_01HXNnb4JxVWNTa2QYcPeaBz`에 한 줄을 보낸다.
- 뒤로 넘긴 일: 라이선스 글이 빠졌는지는 `.scratch/pilot-release/issues/10-release-0-1-0-after-approval.md`의 4단계가 후보 이미지에 `image_licenses.py`를 돌려 본다. 글이 이미지에 든 판의 것인지는 어느 검사도 보지 않는다. `deploy/images/third-party/README.md`의 표에 적은 판을 패키지를 올릴 때 손으로 맞춘다.
- 병합 뒤의 다음 작업은 `next-session` 결정표로 정한다.

