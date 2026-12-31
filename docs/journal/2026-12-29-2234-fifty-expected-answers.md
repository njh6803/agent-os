# 일지: answer-eval 티켓 24, 질문 50개에 기대하는 답의 요지를 쓴다

브랜치 `feature/24-write-fifty-expected-answers`, 클라우드 세션(워크트리 없음), 기준 `origin/dev` `80b9482a`.

## 사용자 프롬프트

세션을 연 지시문(원문).

> .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `/home/user/agent-os`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/answer-eval/issues/24-write-fifty-expected-answers.md
>
> 다음 작업: .scratch/answer-eval/issues/24-write-fifty-expected-answers.md. 질문 50개에 기대하는 답의 요지를 쓴다
> 다음 단계: 구현
> 어디서: 새 세션. 나란히 여는 3 중 3.
> 시작 프롬프트: /implement .scratch/answer-eval/issues/24-write-fifty-expected-answers.md
> 브랜치: feature/24-write-fifty-expected-answers
> 모델: Sonnet 5.6 / high
> 읽을 것: docs/journal/2026-12-29-1842-judge-model-and-accuracy.md의 "다음". 나란히 도는 티켓은 .scratch/answer-eval/issues/11-human-verdict-routes.md, .scratch/answer-eval/issues/12-settings-changed-while-running.md
> 이어받을 상태: answer-eval 09는 다른 세션이 PR #835로 하고 있어 이 묶음에서 뺐다
> 확인할 선행 조건: 앞의 클라우드 세션에는 `-m llm`에 쓸 `ANTHROPIC_API_KEY`가 없었고, `request_credential`의 입력 칸은 Anthropic 주소를 받지 않았다
> 이번 요청 범위: PR과 병합까지. 병합은 사용자에게 먼저 묻는다

인계받아 이어 한 세션을 연 지시문(원문).

> .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `/home/user/agent-os`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/answer-eval/issues/24-write-fifty-expected-answers.md
>
> 다음 작업: .scratch/answer-eval/issues/24-write-fifty-expected-answers.md. 질문 50개에 기대하는 답의 요지를 쓴다
> 다음 단계: 구현
> 어디서: 새 세션. 파일을 읽거나 고치기 전에 git fetch origin feature/24-write-fifty-expected-answers, git switch feature/24-write-fifty-expected-answers, git merge --ff-only origin/feature/24-write-fifty-expected-answers를 차례로 치고 하나라도 실패하면 아무것도 고치지 말고 사용자에게 알린다
> 시작 프롬프트: /implement .scratch/answer-eval/issues/24-write-fifty-expected-answers.md
> 브랜치: feature/24-write-fifty-expected-answers
> 모델: Sonnet 5.6 / high. 2의 잇는 지시문
> 읽을 것: docs/journal/2026-12-29-2234-fifty-expected-answers.md의 "남은 단계"
> 이어받을 상태: 인계: 커밋 뒤. 요지와 안내와 시험과 셀프 리뷰 반영과 단독 배포 e2e까지 끝내 커밋하고 푸시했다. 남은 것은 티켓 done 처리, PR 전 리뷰, PR, 병합이다. 병합은 사용자에게 먼저 묻는다. 이 일을 처음 맡긴 세션은 session_01Jrpw5WQYMTdNYj3461ragg라, 끝나거나 막히면 거기에 짧게 알린다. 일지: docs/journal/2026-12-29-2234-fifty-expected-answers.md
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지. 병합은 사용자에게 먼저 묻는다

## 한 일

- `deploy/standalone/evaluation-sets/public-docs.jsonl`의 항목 50개에 `criterion`(기대하는 답의 요지)을 넣었다. 고르는 규칙은 명세대로 `floor(i × 155 / 50)`번째다. 고른 50개는 근거 문서 40개에 걸치고 분야마다 7~9개였다(개인정보 9, 공공데이터 8, 근로·주거 8, 소비자 7, 문화 9, 전파 9). 명세의 수와 같다.
- 안내(`README.md`)에 판정 기준이 50개에 붙어 있고 판정 모델을 골라야 시작된다고 적었다.
- `tests/tools/test_bundled_evaluation_sets.py`에 판정 기준이 명세의 50개에 붙는다는 시험을 먼저 써서 빨강(0개)을 본 뒤 요지를 넣었다.
- 문서 검색 서버 저장소(`njh6803/rag-engine`, 공개 저장소, `bd1ecd5`)를 읽기로 받았다. 그 자료로 `tools/convert_public_docs.py`를 다시 돌렸고, 세트 파일과 안내의 sha256이 돌리기 전과 같았다. 요지는 남는다.

## 요지를 대 본 모델

- 모델: `claude-haiku-5-5`(서브에이전트의 기록에서 읽었다). 요지를 쓴 세션은 `claude-sonnet-5-6`이다.
- 처음 대 본 결과는 맞음 48개, 어긋남 2개였다.
  - `cult-23`: 구절에 연도가 없다고 했다. 원문 표의 머리글이 `구분 | 2013 | 2014`여서 고치지 않았다.
  - `radi-10`: 구절에 인도네시아가 없다고 했다. 원문에서 694건은 한국과 인도네시아의 주관청 간 위성망 조정회의를 적은 그 문장의 수여서 고치지 않았다.
- 고친 요지는 2개다. 대 본 모델이 참고로 적은 `labr-25`의 "(월세라면 석 달 치)"와, 같은 종류인 `labr-03`의 "(10%)"를 뺐다. 둘 다 근거 구절에 없는 풀이였다.
- 원문 발췌를 주고 네 항목을 다시 대 보게 했더니 모두 맞음이었다(50개 중 50개).
- 셀프 리뷰 뒤에 3개를 더 고쳤다(아래 절). 줄인 요지를 다시 대 보게 하자 `labr-06`의 "9억원이다"가 '넘으면'이라는 조건을 빠뜨렸다고 해서 "9억원을 넘으면"이라는 조건을 되살렸고, 다시 대 본 결과는 맞음이었다.
- 모두 합쳐 요지 5개를 고쳤고(`labr-25`, `labr-03`, `cons-02`, `priv-25`, `labr-06`), 대 본 모델의 마지막 판정은 50개 모두 맞음이다.
- `cult-20`의 구절은 표의 숫자 한 줄뿐이다. 원문 PDF의 표와 본문에서 20대의 인터넷 포털 뉴스·언론사 사이트 칸이 42.6%인 것을 확인했다.

## 셀프 리뷰 (커밋 전, `/code-review` 두 축)

범위: base `80b9482a`, 커밋 0개, 바뀐 파일 4개, 미추적 0개. 두 축 모두 Critical과 Major는 없었다. 표준 축은 Minor 1과 Nit 3, 명세 축은 Minor 3과 Nit 4였다.

### 고친 것

- 요지 3개를 줄였다(명세 축 Minor 2, Nit 1). 판정 모델은 요지에 있는 것이 하나라도 빠지면 틀림으로 본다.
  - `cons-02`: "금지되나요"에 답만 남겼다. 행위의 정의까지 요구하지 않는다.
  - `priv-25`: 법의 고유식별정보 정의를 빼고 "해당한다"와 근거(시행령)만 남겼다.
  - `labr-06`: "9억원이다"로 줄였다가 조건을 되살렸다. 지금 글은 처음 요지에서 "서울특별시는"만 뺀 것이다.
- 첫 보고서 프로브(`first_report/drive.py`)는 판정 모델 없이 평가를 시작해 지금의 세트로는 거절된다(두 축이 같이 짚었다. `run_admin.py`의 코드를 읽었고 돌려 보지 않았다). 프로브는 티켓 05의 기록이라 두고, 프로브 안내의 '다시 돌 때 필요한 것' 칸에 `b496edf6`을 체크아웃해 친다고 적었다.
- 안내에서 "판정 모델"을 처음 쓰는 자리에 풀이를 붙이고, 절의 첫 문장에 "답이 맞는지"를 더했다(표준 축 Nit).

### 두었다

- 판정 모델이 "근거 없는 문장이 섞였나"도 묻는 것은 안내에 적지 않았다(표준 축 Nit). 티켓이 시킨 것은 판정 기준의 수와 판정 모델 선택이다.
- 변환 도구의 `README_TEMPLATE`에는 새 단락이 없다(두 축 Nit). 안내가 없을 때만 쓰는 틀이고, 커밋한 폴더에는 안내가 있어 쓰이지 않는다.
- `labr-03`에 기준금리를 넣지 않았다(명세 축 Nit). 근거 구절에 없다.
- `open-12`에 "또는 법인"을 넣지 않았다(명세 축 Nit). 질문은 단체를 물었고, 넣으면 바른 답이 틀림이 될 수 있다.

## 검증

- 커밋 `47162b17`이 pre-commit의 전체 검사를 지났다(pytest 1017초, web-verify 422초, pyright, lint-imports 등이 Passed). 인용 대조 경고 3건은 일지의 따옴표였고 이 뒤 커밋에서 고쳤다.
- 단독 배포 e2e는 42개가 모두 통과했다(4.9분). 첫 실행은 이미지 안의 `uv sync`가 `invalid peer certificate: UnknownIssuer`로 실패했다. 클라우드 컨테이너의 프록시 인증서가 `docker build` 안에 없어서다(`/root/.ccr/README.md`의 docker build 절). 둘째 실행은 `PATH` 앞에 스크래치패드의 `docker` 대신 스크립트를 두었다. 그 스크립트는 `build`일 때만 각 `FROM` 뒤에 프록시 인증서를 `COPY`하고 `SSL_CERT_FILE`·`NODE_EXTRA_CA_CERTS`를 주는 임시 Dockerfile로 짓는다. 저장소의 Dockerfile은 고치지 않았다. 그래서 이 통과는 커밋한 Dockerfile 그대로의 이미지가 아니라 인증서를 더한 이미지의 것이다.
- `-m llm` 계열은 돌리지 않았다. `src/`와 `web/`을 고치지 않았다.

## PR 전 리뷰

이 컨테이너에는 CodeRabbit CLI가 없어 대체 둘(`/security-review`, `bug-perf-review`)을 돌렸다. 범위는 `80b9482a..bb4d0f07`이다.

- 보안(`/security-review`): High와 Medium 지적이 없다. 그 리뷰의 서브에이전트가 diff와 코드를 읽고 키·토큰·개인 식별 정보 모양을 검색해 낸 판정이다(실행해 본 것은 없다). 더해진 것은 원래 있던 선택 칸 `criterion`의 글과 문서와 시험이라 코드 경로가 바뀌지 않았다.
- 버그·성능(`bug-perf-review`): 유효 1(Minor), 오탐 5, 보류 0이다.
  - 고쳤다: 프로브 안내가 `b496edf6`을 체크아웃해 치라고 했는데 그 커밋에는 `drive.py`가 없다. `git ls-tree --name-only b496edf6 .scratch/answer-eval/probes/`에서 `first_report`가 보이지 않았고, 그 파일을 처음 더한 커밋은 `e2de151`이다(`git log --diff-filter=A`). 안내를 `e2de151`로 바꿨다. 위 '셀프 리뷰'의 `b496edf6`도 같은 잘못이다. 그 커밋에서 도구를 돌려 보지는 않았다.
  - 오탐 5: 기존 사용처가 깨짐, 파일 크기와 파일 검사, 변환 도구를 다시 돌리면 글이 바뀜, 안내 문장이 제품과 다름, 변환 도구의 안내 틀에 새 단락이 없음. 그 서브에이전트가 코드를 읽고 관련 시험을 돌려 낸 판정이다.

## PR 리뷰 (PR #838, 첫 회차, `cdb585ff`)

- claude-review: 지적 없음(PR의 `claude[bot]` 코멘트를 `gh api`로 읽었다).
- CodeRabbit: 시간당 무료 한도에 걸려 리뷰가 없었다(같은 방법으로 읽은 `coderabbitai[bot]` 코멘트의 'Review limit reached'). 보안·버그·성능 축은 위 'PR 전 리뷰'의 대체 둘이 본 것이다.
- 반영할 지적이 없어 이 뒤의 푸시는 일지와 대기열만 싣는다.
- CI(`caf022b7`, 실행 52634112220): `visual` 잡이 1장 실패, 255장 통과였고 `verify`가 그에 따라 빨갰다. 실패한 것은 관리 화면의 `organisms-backuplist--loading-320-dark.png`이고 543픽셀이 달랐다(`gh api repos/njh6803/agent-os/actions/jobs/162879898581/logs`의 출력). 이 PR은 `web/`을 고치지 않았고(`git diff --stat origin/dev...HEAD -- web`이 비었다), 대기열의 흔들림과 사진 이름과 픽셀 수가 같다. 실패한 그림은 열어 보지 못했다(산출물 저장소의 주소를 이 컨테이너의 네트워크 설정이 막았다). 다음 커밋의 실행으로 다시 판정한다.

## 회고

낸 후보 4: 승인 3, 기각 1, 넘김 0. 이 세션에서 반영한 것은 없다. 승인한 셋은 모두 이 PR의 범위 밖이다.

1. 승인: 클라우드 세션의 클론에 `origin/HEAD`가 없었다(`git symbolic-ref refs/remotes/origin/HEAD`가 `not a symbolic ref`로 끝났다. `/security-review` 전에 `git remote set-head origin dev`를 손으로 쳤다). 조건은 열린 항목이 처방한 사건이다. `cloud-session-clone-has-no-origin-head`에 14회차를 더했다.
2. 승인: 프로브 안내에 확인하지 않은 체크아웃 커밋을 적었다(위 'PR 전 리뷰'의 `b496edf6`). 조건은 구현 때 실리는 지침(`CLAUDE.md` 원칙의 '실제로 돌려 본 뒤에 준다')을 어겨 리뷰가 잡은 사건이다. `pasted-command-breaks-as-written`에 3회차를 더했다.
3. 승인: 클라우드 컨테이너에서 단독 배포 e2e의 이미지 짓기가 인증서 오류로 실패해 `docker` 대신 스크립트를 손으로 만들었다(위 '검증'). 조건은 사건이 있고 PR 하나로 되돌릴 수 있는 것이다. 더하는 것이라 새 항목 `cloud-docker-build-lacks-proxy-cert`(1회차)로 두었다.
4. 기각: 이 세션이 맨 `python3`을 한 번, 40줄이 넘는 heredoc을 한 번 쳤다. 조건은 이미 있는 훅이 그 자리에서 막은 것이다.

회고 뒤의 CI에서 사진 흔들림이 한 번 더 나 `admin-backuplist-loading-photo-flake`에 5회차를 더했다(위 'PR 리뷰'). 조건은 열린 항목이 처방한 사건이다. 5회차라 chore 배치의 조건을 채웠다. 이 PR에서는 고치지 않는다.

만료할 항목은 없었다(`uv run python tools/queue_open_rows.py`의 "만료할 항목" 줄이 `(없음)`).

## 다음

- PR #838(base `dev`)의 CI와 CodeRabbit 결과를 보고 지적을 반영한다.
- 병합은 사용자에게 먼저 묻는다. 운영자가 올릴 때 손댈 것이 없어 느낌표와 `upgrade/` 원고는 없고, 기능의 마지막 티켓이 아니라 끝 줄과 기능 단락도 없다.
- 병합 뒤의 지시문은 `next-session` 결정표로 고른다. `answer-eval`에는 `ready-for-agent` 티켓이 남아 있다.
- 이 일을 처음 맡긴 세션(`session_01Jrpw5WQYMTdNYj3461ragg`)에 끝나거나 막히면 짧게 알린다.
