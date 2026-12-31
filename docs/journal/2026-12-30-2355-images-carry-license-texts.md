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
