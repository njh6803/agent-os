# pilot-release 01 이어 하기: 빌린 GPU 회차

브랜치 `feature/01-gemma4-new-file-on-24gb-gpu`. 앞 일지는 `docs/journal/2026-12-31-1127-gemma4-review-and-gpu-rounds.md`다.

## 사용자 프롬프트

> 사용자:
>
> ```
> .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `C:\project\agent`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/pilot-release/issues/01-gemma4-new-file-on-24gb-gpu.md
>
> 다음 작업: .scratch/pilot-release/issues/01-gemma4-new-file-on-24gb-gpu.md. 로컬 모델 시험의 Gemma 4를 새 파일로 바꾸고, 24GB GPU를 골라 오래 빌리는 옵션을 더한다
> 다음 단계: 구현
> 어디서: 새 세션. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
> 시작 프롬프트: /implement .scratch/pilot-release/issues/01-gemma4-new-file-on-24gb-gpu.md
> 브랜치: feature/01-gemma4-new-file-on-24gb-gpu
> 모델: Sonnet 5.6 / high. 2의 잇는 지시문
> 읽을 것: docs/journal/2026-12-31-1127-gemma4-review-and-gpu-rounds.md와 docs/journal/2026-12-31-1104-gemma4-new-file-on-24gb-gpu.md의 "남은 일". 나란히 도는 티켓 run-checks-share-memory가 고치는 tools/run_checks.py는 건드리지 않는다
> 이어받을 상태: 인계: 커밋 뒤. 17ca575d까지 커밋했고 푸시하지 않았다. 남은 것은 빌린 GPU 회차(바꾸기 전 기준 회차, 새 파일 회차, A40 함께 띄우기 회차), 회차 기록, 티켓 done, PR(dev), 봇 회차, 병합 조건 시험, 병합, sweep이다. GPU는 아직 빌리지 않았다. 빌릴 때마다 --yes 없이 먼저 쳐 예상 비용을 사용자에게 보이고 확인을 받는다. 연달은 무효 회차 1번(2번이면 멈춰 보고한다). 일지 docs/journal/2026-12-31-1127-gemma4-review-and-gpu-rounds.md에 커밋하지 않은 부분이 있다
> 확인할 선행 조건: 24GB GPU(RTX A5000, RTX 3090) 재고는 이 일의 첫 세션 때 둘 다 없었다. 이 PC에서 전체 검사가 다른 세션과 겹치면 메모리가 모자라 죽은 기록이 있다(대기열 run-checks-out-of-memory-with-parallel-sessions)
> 이번 요청 범위: PR과 병합까지
> ```

## 결정

### 1. 첫 회차는 A40 함께 띄우기(티켓의 회차 3)

2026-12-31 11시 50분 무렵 Runpod 목록 조회(`list-gpu-types`, SECURE, POD)에서 RTX A5000과 RTX 3090은 재고 없음(NONE), A40은 LOW였다. 티켓의 차례는 1(바꾸기 전 기준, 24GB), 2(새 파일, 24GB), 3(A40에 서버 둘)인데 1·2는 재고가 있어야 돈다.

`--yes` 없이 친 예상 비용: `shared | A40 | 파드 1 | 시간당 $0.59 | 어림 30분 $0.29 | 최악 90분 $0.88`.

> 사용자: (선택 화면) "A40 지금 빌리기 (추천)"

그 라벨의 설명 글자 그대로: "약 0.29달러(최대 0.88달러). 새 파일이 A40 한 장에서 뜨는지를 먼저 알 수 있습니다(24GB에서 뜨는지는 따로 봅니다). 시험이 끝나면 서버를 바로 지우고, 못 지워도 90분 뒤 타이머가 지우게 걸립니다(타이머는 5분 값으로만 직접 확인했습니다). A40 재고는 '적음'입니다."

이 승인은 이 회차 한 번의 것이다. 다음에 빌릴 때는 다시 비용을 보이고 확인을 받는다.

## 회차 (A40 함께 띄우기)

**커밋하지 않은 판으로 돌렸다.** `tools/llm_local.py`의 `candidates()`를 A40 `shared` 하나만 내게 작업 폴더에서 잠시 고쳤다. 기록 묶음의 커밋 `17ca575d`만 보면 이 고침이 없는 것처럼 읽힌다. 회차 뒤 `git checkout -- tools/llm_local.py`로 되돌렸다.

결과는 4건 통과, 종료 코드 0, 전체 337.4초였다(도구의 기록 묶음). 회차 파일은 `round-0002-20261231T025824Z.json`이다. 회차 뒤 `list-pods`가 `pods: []`를 돌려줬다(손으로 봤다). 자세한 값과 서버 기록의 경고 둘은 `.scratch/pilot-release/probes/README.md`의 "회차 A"에 옮겼다. 연달은 무효 회차는 이 통과로 0이 된다(도구의 `consecutive_invalid_rounds`를 코드로 읽었다).

## 24GB 재고 기다리기

A40 회차 뒤(2026-12-31 12시 무렵) `list-gpu-types`를 다시 쳐도 RTX A5000과 RTX 3090은 `NONE`이었다(손으로 봤다). 명세가 24GB 한 종류를 고정해 재라고 해서, 30분마다 두 GPU만 다시 조회한다. 재고가 생기면 비용을 보이고 확인을 받은 뒤 빌린다.

## 다른 24GB GPU 검토

> 사용자: (다음 걸음 상자) "다른 GPU 검토"

2026-12-31 12시 무렵 Runpod 조회(SECURE, POD)에서 본 것(손으로 봤다).

- RTX A5000: `NONE`.
- RTX 3090: `LOW`로 돌아왔지만 지금 있는 서버의 CUDA 버전이 12.8뿐이었다(`get-gpu-type`의 `cudaVersions`). vLLM 0.33.0 이미지의 바탕은 CUDA 13.0.3이다(서브에이전트가 태그 v0.33.0의 `docker/Dockerfile`과 `versions.json`을 읽었다. 배포된 이미지가 그 기본값으로 지어졌는지는 보지 않았다). 12.8 서버에서는 컨테이너가 뜨지 않을 것으로 어림한다. 띄워 보지 않았다.
- RTX 4090(Ada, $0.89), L4(Ada, $0.69), RTX PRO 4000(Blackwell, $0.57), PRO 6000 MIG 24GB(Blackwell, $0.69): 모두 `LOW`이고 CUDA 13.2였다.
- FP4를 직접 계산하는 것은 Blackwell부터라고 아는 대로 적는다(원문을 대 보지 않았다). A5000·3090이 못 한다는 것은 ADR 0073이 vLLM 소스를 읽어 적었다.

검토를 보고 사용자가 A5000·3090을 기다리기로 골랐다.

> 사용자: "기다리기"

### 2. A5000 회차 둘 승인

30분 뒤 조회에서 RTX A5000이 `LOW`, CUDA 13.2였다(`get-gpu-type`, 손으로 봤다). `--gpu "RTX A5000"`을 `--yes` 없이 친 예상 비용: `pods | RTX A5000 | 파드 2 | 시간당 $0.54 | 어림 30분 $0.27 | 최악 90분 $0.81`.

> 사용자: (선택 화면) "두 회차 모두 승인 (추천)"

그 라벨의 설명 글자 그대로: "기준 회차가 끝나면 파일을 되돌리고 같은 명령으로 새 파일 회차를 바로 이어 빌립니다. 합쳐 약 0.54달러(최대 1.62달러). 재고가 적어 그 사이에 없어질 위험이 줄어듭니다. 무효 회차(띄우지 못함 등)가 연달아 두 번 나면 멈추고 알립니다."

이 승인은 회차 둘(기준, 새 파일)의 것이다.

## 회차 1 다시: 바꾸기 전 파일 (A5000)

**커밋하지 않은 판으로 돌렸다.** `tools/llm_local.py`의 `MODELS`를 바꾸기 전 값(`GotoAI-Inc/gemma-4-26B-A4B-it-W4A16`, `--max-model-len 32768 --revision fdb4e380603cf157783227bd790bfbe921b64610`, gpt-oss는 옵션 없음)으로 작업 폴더에서 잠시 고쳤다. 시험 컨테이너는 `docker compose -f compose.test.yaml up -d --wait`로 띄워 뒀다. 명령은 `ASSISTANT_LLM_MODELS=local ... run --gpu "RTX A5000" --yes -- uv run pytest -m llm tests/test_assistant_llm.py`다.

**무효(종료 코드 2).** 파드 둘 가운데 첫째는 만들어졌고 둘째가 `no longer any instances available`(HTTP 400)로 실패했다. 도구가 첫째를 지웠고 `list-pods`가 `pods: []`였다(손으로 봤다). 시험은 돌지 않았다. 전체 6.6초였고 회차 파일은 `round-0003-20261231T033116Z.json`이다. 연달은 무효 회차 1번(2번이면 멈춰 보고한다). 뒤에 `git checkout -- tools/llm_local.py`로 되돌렸다.

### 3. 다시 빌리기 한 번 승인

> 사용자: (다음 걸음 상자) "한 번 다시 빌리기"

묻는 말은 "A5000이 다시 보이면 묻지 않고 한 번 다시 빌려도 될까요?"였다. 재고가 다시 보이면 같은 명령으로 기준 회차를 한 번 더 빌리고, 성공하면 승인받은 새 파일 회차까지 잇는다. 다시 무효면 연달은 두 번이라 멈추고 보고한다.

2026-12-31 12시 40분 무렵 A5000이 `LOW`(CUDA 13.2)였고 `MODELS`를 옛 값으로 다시 고쳐 빌렸다. 파드 둘이 모두 `no longer any instances available`(HTTP 400)로 실패해 종료 코드 2였다(전체 1.9초, `round-0004-20261231T034720Z.json`). 만든 파드와 비용이 없고 `list-pods`가 `pods: []`였다(손으로 봤다). `git checkout -- tools/llm_local.py`로 되돌렸다. **연달은 무효 회차 2번이라 멈추고 보고했다.**

### 4. Gemma만 GPU 한 장에

> 사용자: (다음 걸음 상자) "Gemma만 돌리기"

묻는 말은 "24GB 회차를 Gemma만 GPU 한 장에 올려 돌릴까요?"였다. 함께 보인 설명: 파일이 바뀌는 모델은 Gemma뿐이라 속도 비교에 필요한 값은 A5000 한 장으로도 얻을 수 있다고 보고, 회차 하나에 30분 약 0.14달러(90분을 다 채우면 약 0.41달러)로 어림했다. 티켓의 "두 모델로"를 바꾼 사실은 기록한다. 다른 고른 말은 "두 장 기다리기"였다.

확인한 것(2026-12-31 13시 무렵, `MODELS`를 옛 Gemma 하나로 작업 폴더에서 잠시 고친 판):

- `ASSISTANT_LLM_MODELS=local uv run pytest -m llm tests/test_assistant_llm.py --collect-only -q`가 `14 tests collected`였고 모두 `local-model-1`이었다.
- `--gpu "RTX A5000"`을 `--yes` 없이 치니 `pods | RTX A5000 | 파드 1 | 시간당 $0.27 | 어림 30분 $0.14 | 최악 90분 $0.41`이었다.
- `get-gpu-type`에서 A5000과 3090이 모두 `NONE`이었다(손으로 봤다). `git checkout -- tools/llm_local.py`로 되돌렸다.

### 5. 재고가 나오면 묻지 않고 빌리기

> 사용자: (선택 화면) "A5000과 3090 모두 (추천)"

물음은 "지금은 RTX A5000과 RTX 3090 재고가 모두 없습니다. 다시 나오면 묻지 않고 한 장을 빌려 Gemma 회차 둘(바꾸기 전 파일, 새 파일)을 돌려도 될까요?"였다. 고른 라벨의 설명 글자 그대로: "먼저 보이는 쪽을 빌리고(둘 다면 A5000), 두 회차는 같은 종류로 맞춥니다. 회차마다 A5000은 30분 0.14달러(최대 90분 0.41달러), 3090은 도구의 단가로 계산해 30분 0.25달러(최대 0.75달러)입니다. CUDA 13 이상인 서버만 보일 때 빌립니다. 서버를 만들지도 못한 실패(비용 없음)만 두 번 더 시도하고, 그 밖의 실패는 바로 멈춥니다."

도구는 연달은 무효 2번에서 "다시 띄우지 말고 멈춰 사용자에게 보고한다"를 찍었고 그대로 멈춰 보고했다. 위 승인은 그 뒤의 새 시도다. 더 느리면 하는 생각 끄기 회차는 이 승인에 들지 않는다.

- 2026-12-31 13시 21분(KST) 무렵 A5000이 `LOW`(CUDA 13.2)라 옛 Gemma 하나로 빌렸다. `no longer any instances available`로 파드를 만들지 못해 종료 코드 2였다(1.9초, `round-0005-20261231T042141Z.json`, `list-pods` 빈 목록). 이 승인의 시도 1번째이고 두 번 더 남았다. 임시 수정은 되돌렸다.
- 13시 32분 무렵 같은 모양의 시도 2번째도 파드를 만들지 못했다(1.4초, `round-0006-20261231T043218Z.json`, `list-pods` 빈 목록). 한 번 남았다.
- 13시 47분 무렵 A5000과 3090이 모두 `LOW`였고 승인대로 A5000을 빌렸다. 시도 3번째도 파드를 만들지 못했다(1.3초, `round-0007-20261231T044757Z.json`, `list-pods` 빈 목록). 승인받은 시도를 다 써서 임시 수정을 되돌리고 멈춰 보고했다. 도구의 연달은 무효 회차 수는 5번이다. 3090으로는 한 번도 빌려 보지 않았다.

### 6. 3090으로 시도

> 사용자: "응"

물음은 "RTX 3090으로 기준 회차를 시도할까요?"였다. 함께 보인 설명: 회차 하나에 30분 0.25달러(90분을 다 채우면 0.75달러), 회차는 둘, 서버를 만들지 못한 실패만 두 번 더 시도하고 멈춘다. 다른 선택지는 "24GB 비교를 미루고 PR부터 열기"였다.

3090이 `LOW`(CUDA 13.2)였고 옛 Gemma 하나로 `--gpu "RTX 3090" --yes`를 쳤다.

결과(14시 6분 무렵 끝): 파드가 만들어졌고 3개 통과, 11개 실패(종료 코드 1, pytest 552.12초, 전체 1030.0초). 사례별 시간과 실패는 `.scratch/pilot-release/probes/README.md`의 회차 B. 새 파일 회차를 같은 승인으로 바로 이었다(`MODELS`에서 gpt-oss만 뺀 커밋하지 않은 판, `--gpu "RTX 3090" --yes`).

새 파일 회차(14시 23분 무렵 끝): 14개 모두 통과, 생각한 글 없음, 서버는 생성 9분 26초 뒤 준비됐다. 사례 시간의 가운데 값이 17.0초에서 22.5초로 33% 길어져 명세의 20% 선을 넘었다. 명세는 생각하기만 끈 회차를 한 번 더 돌리고 세 값을 보이라고 한다. 그 회차는 앞의 승인에 들지 않아 비용 확인을 받는다. `list-pods`는 빈 목록이었고 `tools/llm_local.py`는 되돌렸다.

### 7. 생각 끈 회차 승인

> 사용자: "응"

물음은 "생각하기를 끈 회차를 3090으로 한 번 더 돌릴까요?"였다. 함께 보인 설명: RTX 3090 한 장 30분 0.25달러(90분을 다 채우면 0.75달러), 서버를 만들지 못한 실패만 두 번 더 시도하고 멈춘다. 다른 선택지는 "이대로 가기"였다. 직후의 조회에서 3090이 `NONE`이라 재고를 기다린다. 비교를 같은 GPU로 해야 해서 A5000으로 바꾸지 않는다.

생각 끈 회차(14시 49분 무렵 끝): 7개 통과, 7개 실패, 가운데 값 10.9초. 옛 파일 17.0초, 새 파일(생각 켬) 22.5초와 견주면 느려진 것은 생각하기 탓으로 읽는다(어림). 세 값의 표는 `.scratch/pilot-release/probes/README.md`. `list-pods` 빈 목록, `tools/llm_local.py` 되돌림. 명세대로 세 값을 보이고 그대로 갈지 묻는다.

### 8. 새 파일로 그대로 가기

> 사용자: "응"

물음은 "새 파일을 생각하기를 켠 채로 그대로 갈까요?"였다. 다른 선택지는 "파일 다시 고르기"였다. 새 파일 `RedHatAI/gemma-4-26B-A4B-it-NVFP4`를 생각하기를 켠 지금 옵션 그대로 둔다.

## 반영

- 회차 기록을 `.scratch/pilot-release/probes/README.md`에 옮기고 명세 "재지 못한 것"의 첫 항목을 고쳤다.
- `tools/llm_local.py`의 "못 보는 것"과 주석에서 새 파일을 아직 띄워 보지 않았다는 문장을 본 범위로 고쳤다. 동작은 바꾸지 않았다.
- 티켓의 칸을 채우고 "두 모델" 대신 Gemma만 돌린 것을 티켓에 적었다.

## 셀프 리뷰 (고정점 `17ca575d`, 커밋 0, 파일 5, 미추적 1)

리뷰를 띄운 뒤 회고가 대기열 항목과 일지 회고 절을 더 고쳤고, 그 부분은 두 축이 보지 않았다.

- 명세 축: 체크한 칸 가운데 거짓인 것은 찾지 못했다. 지적 다섯(정확도를 재지 않았다는 말이 빠짐과 생각 끈 회차의 실패, 무효 회차 1의 시간, 독스트링의 낡은 `cost` 문장, 회차 A의 사례별 값과 무효 회차의 커밋, 명세 "모델 서버"의 지금 파일).
- 표준 축: 단단한 위반 넷(프로브가 아닌 손으로 본 것을 쟀다고 적음, 무효 회차 1의 시간, 3~7에서 1이 빠짐, 낡은 `cost` 문장)과 판단 항목 여섯.
- 고친 것: 위 지적 모두. 새로 쓴 사실 문장의 근거는 회차 파일의 `commit`·`elapsed_seconds`·`cost_per_hour`를 읽어 댔다.
- 남긴 것: ADR 0073 Consequences의 한 번도 띄워 보지 않았다는 문장은 결정 시점의 사실이라 두었다.
- 다시 돌린 것: 다음 커밋의 pre-commit 결과로 갈음한다. 첫 커밋 시도는 README 표 세 줄에서 로그 글자의 세로줄이 칸을 나눠 표 검사와 그 시험 1건이 실패했고(시험 11515개는 통과), 세로줄을 이스케이프해 다시 커밋했다.

## PR 직전 리뷰

`coderabbit-review` 서브에이전트가 `--base origin/dev`로 돌렸다. CodeRabbit CLI 0.7.5가 `review_completed`, findings 0건으로 끝났고 바뀐 파일 15개가 모두 대상이었다(서브에이전트의 보고다). `coderabbit auth status`는 `Seat: not assigned`, `Plan: Free`였다. 고친 것과 남긴 것은 없다.

## 회고

후보 넷: 승인 2, 기각 2, 넘김 0.

- 승인(3회차, 대기열 `backtick-inside-double-quoted-code-runs-as-command`): 회고 도중 대기열 파일을 큰따옴표로 감싼 `python -c`로 써서, 코드 안의 백틱이 명령 치환으로 풀렸다. bash가 `tools/llm_local.py`를 셸 스크립트로 실행하며 그 설명 글의 백틱까지 다시 풀었고, `main.tf`의 앞부분과 문서 넷의 머리 몇 줄도 읽었다. 실제로 돈 것은 서버 주소 없이 4건이 실패한 `uv run pytest -m llm_local`(`.pytest_cache`의 `lastfailed`)과 도움말을 찍는 `uv run`이었다. 확인한 것: `list-pods` 빈 목록, `git status --ignored`와 `git reflog`에 뜻밖의 변화 없음, 워크트리와 주 체크아웃 맨 위와 홈과 `~/.agent-os`에서 뜻밖의 새 파일 없음. 대기열 파일은 글자가 빠진 채 쓰여 Write 도구로 다시 썼다. 잃은 것이 없어 손상으로 세지 않는다. 처방(큰따옴표 인자 안의 백틱을 알리는 훅)은 다섯 번째에 더한다.

- 승인(1회차, 대기열 `runpod-list-pods-shows-server-key`): 서버 기록을 읽으려고 `list-pods`를 부르자 응답의 시작 명령에 서버 키가 들어 있어 대화에 실렸다. 사건이 있고, 도구가 파드 id를 찍는 것으로 PR 하나에 되돌릴 수 있다. 키는 그 파드에만 쓰이고 파드는 지웠으므로 손상으로 세지 않아 지금 더하지 않는다.
- 기각: 작업 폴더를 고친 채 돈 회차 넷의 기록 묶음에 커밋 `17ca575d`만 찍힌다. 일지와 README에 손으로 적어 잘못 읽힌 일은 없었다. 같은 일을 다룬 `llm-local-record-uncommitted-tree`는 만료 상태이고 이번에 실수가 다시 난 것은 아니다.
- 기각: 긴 주석 줄(ruff E501)과 `.env`에 닿는 Grep glob. 둘 다 이미 있는 훅이 그 자리에서 알리거나 막았다.

일지에만 남기는 것: `get-gpu-type`이 `LOW`를 보인 직후에도 RTX A5000 파드 만들기가 거듭 거절됐다. 재고 표시는 빌릴 수 있다는 보장이 아니다.

## 다음

기록 커밋 `71577bb8`은 pre-commit을 지났다. 인계 훅의 계기가 왔지만, 이 세션을 연 지시문이 `인계: 커밋 뒤`로 시작해 같은 경계라 넘기지 않고 잇는다(`handoff.md` 1).

남은 것: PR(dev), 봇 회차, 병합 조건의 로컬 모델 시험(빌리기 전에 비용 확인), 병합, `tools/llm_local.py sweep`.

## 넘긴 지시문 (PR 연 뒤 인계)

이 세션의 제목은 `feature/01-gemma4-new-file-on-24gb-gpu`(Sonnet 5.6 / high)였다. PR [njh6803/agent-os#884](https://github.com/njh6803/agent-os/pull/884)를 연 뒤 인계 훅의 계기가 와 넘긴다. 위 "다음"은 PR을 열기 전에 적은 것이고, 남은 것은 아래 지시문이 든다.

```
다음 작업: .scratch/pilot-release/issues/01-gemma4-new-file-on-24gb-gpu.md. 로컬 모델 시험의 Gemma 4 새 파일과 24GB 고정 옵션 PR의 봇 회차와 병합
다음 단계: PR 반영·병합
어디서: 새 세션. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: /implement .scratch/pilot-release/issues/01-gemma4-new-file-on-24gb-gpu.md
브랜치: feature/01-gemma4-new-file-on-24gb-gpu
모델: Sonnet 5.6 / high. 2의 잇는 지시문
읽을 것: docs/journal/2026-12-31-1152-gemma4-gpu-rounds.md의 "PR 직전 리뷰"와 "넘긴 지시문"
이어받을 상태: 인계: PR 연 뒤. PR njh6803/agent-os#884(base dev). merge.md 2(봇 회차)부터 하고 첫 @coderabbitai review 코멘트를 아직 남기지 않았다. 일지의 "PR 직전 리뷰"와 "넘긴 지시문"은 커밋하지 않았으니 다음 커밋에 싣는다. 병합 조건의 로컬 모델 시험은 아직 돌지 않았다. 빌리기 전에 --yes 없이 쳐 예상 비용을 사용자에게 보이고 확인을 받고, 결과는 PR 본문 체크리스트와 코멘트에 적는다(티켓의 4번 칸이 비어 있다). 앱의 Auto-fix는 켜지 않았다. 일지 docs/journal/2026-12-31-1152-gemma4-gpu-rounds.md
확인할 선행 조건: Runpod 재고는 시험 직전의 것을 보지 않았다. 이 PC에서 전체 검사가 다른 세션과 겹치면 메모리가 모자라 죽은 기록이 있다(대기열 run-checks-out-of-memory-with-parallel-sessions)
이번 요청 범위: PR과 병합까지
```

open-session을 부른다 2026-12-31T07:03:46Z
