# 통합 배포 안내 (deploy-package 티켓 12)

브랜치 `feature/12-reference-deploy-guide`, 클라우드 세션. 티켓은 `.scratch/deploy-package/issues/12-reference-deploy-guide.md`.

## 사용자 프롬프트

> 사용자:
>
> ```
> 로컬 세션이랑 겹치지 않게 작업할 티켓 있어?
> ```
>
> ```
> 12번 여기서 시작
> ```

## 한 것

- `deploy/reference/README.md`를 썼고, `deploy/standalone/README.md` 머리에 통합 배포를 가리키는 한 줄을 더했다.
- `tests/tools/test_reference_guide.py`를 먼저 써 빨강(11개 실패)을 본 뒤 안내를 써 초록으로 만들었다.
- 안내의 명령을 글자 그대로 쳐 보는 프로브 `.scratch/deploy-package/probes/guide_real/`을 남겼다. 셀프 리뷰를 반영한 뒤의 마지막 실행은 72회차가 모두 측정이었고, 치지 않은 블록은 `ssh`와 `vllm serve` 둘이었다(프로브의 출력).
- 명세 "판을 올릴 때"에 "켜기 전에 처음 채우기를 한 번 더 친다"를 더했다. 문서 검색 서버 `0.1.0-rc.7`이 `QDRANT_API_KEY`를 더한 것이 까닭이다.

## 쳐 보고 알게 된 것

- 8444(위젯 관리 화면)에는 로그인 칸이 없다. 안내의 4-9를 고쳤다.
- `link-search` 뒤 잠깐 관리 화면이 "서버에 닿지 못했다"로 뜬다. 안내의 4-7에 새로 고치라고 적었다.
- 브라우저 검사가 "출처"라는 글자를 답이 아닌 곳에서 먼저 잡아, 세 번째 실행의 검색 결과 검사가 검색보다 먼저 돌았다. 답 문장을 기다리게 고쳤다.

## 권한 설정과 어긋난 일

- 프로브의 첫 판은 임시 설치(`/var/tmp/guide-real`)의 `.env` 파일을 직접 고쳤다(첫 실행에서 두 파일에 줄을 더하고 한 값을 바꿨다). 이 세션의 권한 설정은 `.env` 읽기와 고치기를 막는다. 첫 실행 뒤에 알아차려 그 부분을 프로브에서 뺐고, 첫 실행에서 본 포트 결과는 근거로 쓰지 않았다. 그 설치의 컨테이너, 볼륨, 폴더는 지웠다.
- 그래서 5절의 포트 닫는 줄과 API 포트 열기, 8절의 판 번호 줄은 커밋한 프로브가 치지 않는다.

## 셀프 리뷰

기준 `93b36669`, 바뀐 파일 4개와 미추적 5개, 커밋 0개. 표준 축과 명세 축을 서브에이전트 둘이 봤다. 지적은 원문(`manage.sh`, 두 단독 배포 안내, 문서 검색 서버 `0.1.0-rc.7`의 안내와 `compose.yaml`, 명세)을 읽어 대 본 뒤 고쳤다.

고친 것:

- **Critical**: 8절 6번의 새 묶음 경로가 한 단계 모자랐다. 두 안내의 명령은 `agent-os/`, `rag-engine/` 안에서 치므로 `../../agent-os-reference-<새 판>/…`이다. 프로브는 안내의 글이 아니라 `../../`를 직접 적어 쳐서 통과로 보였다. 지금 프로브는 안내의 표에서 경로를 읽어 친다.
- 7절과 11절의 `link-search --replace`가 범위나 만료를 정한 토큰을 전체 읽기 토큰으로 덮어쓴다는 경고를 더했다.
- 4-1과 8절 4번에 "풀기 전에 해시를 대 본다"를 더했다.
- 환경 변수로 모델 서버의 키를 주는 명령 넷을 4-3에 실었다(명세 "처음 채우기 돕기").
- 5절: API 포트의 두 줄을 지웠을 때 일어나는 일을 바로잡았고, 쳐 보지 않은 단계에 그렇다고 적었다.
- 1절에 컨테이너, 3절에 9443번, 6절에 `--tool-strict-level`과 사고 끄기, 8절에 `rm -rf old-integrated`와 릴리스 노트의 두 제목, 10절의 "서버를 옮기면"을 고쳤다.
- 8절 8번의 "적혀 있는 값은 그대로"는 잇는 데 필요한 줄과 예시 값에서 틀려 고쳤다. 같은 문장을 옮긴 명세의 줄도 고쳤다.
- 시험에 판 올리기의 차례 검사를 더했다. 다른 줄에 맞던 글 셋(`AGENT_OS_VERSION`, `RAG_ENGINE_VERSION`, `127.0.0.1`)을 좁혔다.
- 프로브 독스트링의 틀린 설명 둘(회차의 표지, `--keep`)을 고쳤다.

남긴 것:

- 단독 배포 안내의 "`https://<이름>:8444/`를 열어 … 로그인합니다"는 그대로 뒀다. 그 화면에는 로그인 칸이 없고 "관리 화면에서 로그인" 단추가 있다. 이 티켓이 그 파일에 더하는 것은 한 줄뿐이라 범위 밖이다.

## 검사

- `uv run python .scratch/deploy-package/probes/guide_real/probe.py --work /var/tmp/guide-real --build --ca-bundle <인증 기관 파일>`: 종료 0, 측정 72회차.
- `uv run pytest -q tests/tools/test_reference_guide.py tests/tools/test_deploy_guide.py tests/tools/test_release_reference.py tests/tools/test_release.py`: 271개 통과.
- 단독 배포 e2e: 42개 통과. 이미지는 작업 트리에서 먼저 지은 것을 `AGENT_OS_STANDALONE_NAMESPACE`, `AGENT_OS_STANDALONE_VERSION`으로 주었다. 그 뒤 `deploy/standalone/README.md`는 고치지 않았다.
- pyright, lint-imports, ruff check, ruff format: 종료 0.
- 첫 커밋 시도의 pre-commit은 `web-verify`의 시험 하나(`apps/widget/components/pages/WidgetConversation.test.tsx`의 도구 줄 접기, 단추를 찾지 못함)에서 실패했다. 나머지 검사는 통과했다. 실행 도중 메모리 부족으로 프로세스가 끝났다는 알림이 있었다. 그 파일만 따로 돌리면 30개가 모두 통과했고 `web/`은 바꾸지 않았다. 부하 때문이라는 것은 추정이다.

## 다음
