# pilot-release 01 이어 하기: 셀프 리뷰, 커밋, 빌린 GPU 회차

브랜치 `feature/01-gemma4-new-file-on-24gb-gpu`. 앞 일지는 `docs/journal/2026-12-31-1104-gemma4-new-file-on-24gb-gpu.md`다.

## 사용자 프롬프트

> 사용자:
>
> ```
> .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `C:\project\agent`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/pilot-release/issues/01-gemma4-new-file-on-24gb-gpu.md
>
> 다음 작업: .scratch/pilot-release/issues/01-gemma4-new-file-on-24gb-gpu.md. 로컬 모델 시험의 Gemma 4를 새 파일로 바꾸고, 24GB GPU를 골라 오래 빌리는 옵션을 더한다
> 다음 단계: 구현
> 어디서: 새 세션. GPU를 빌리는 키가 있는 사용자의 PC에서 연다. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
> 시작 프롬프트: /implement .scratch/pilot-release/issues/01-gemma4-new-file-on-24gb-gpu.md
> 브랜치: feature/01-gemma4-new-file-on-24gb-gpu
> 모델: Sonnet 5.6 / high. 2의 잇는 지시문
> 읽을 것: docs/journal/2026-12-31-1104-gemma4-new-file-on-24gb-gpu.md. 나란히 도는 티켓 .scratch/harness/issues/run-checks-share-memory.md의 세션이 tools/run_checks.py를 고치므로 그 파일은 건드리지 않는다
> 이어받을 상태: 인계: 셀프 리뷰 직전. 커밋하지 않은 변경이 워크트리에 있고 셀프 리뷰(/code-review)부터 한다. GPU를 빌릴 때마다 --yes 없이 먼저 쳐 예상 비용을 사용자에게 보이고 확인을 받는다. 바꾸기 전 기준 회차는 아직 없고, 파일이 이미 바뀌어 있어 일지 "남은 일"대로 옛 값으로 잠시 되돌려 돌린다. 연달은 무효 회차 1번(2번이면 멈춰 보고한다). 일지 docs/journal/2026-12-31-1104-gemma4-new-file-on-24gb-gpu.md
> 확인할 선행 조건: 24GB GPU(RTX A5000, RTX 3090) 재고는 인계 때 둘 다 없었다. 이 PC에서 전체 검사가 다른 세션과 겹치면 메모리가 모자라 죽은 기록이 있다(대기열 run-checks-out-of-memory-with-parallel-sessions)
> 이번 요청 범위: PR과 병합까지
> ```

## 셀프 리뷰 (고정점 `a1e17611`, 커밋 0, 파일 7, 미추적 1)

표준 축(sonnet/high)과 명세 축이 Critical 0, Major 0을 냈다.

**고친 것**
- `solo_args` 주석이 `server_args`의 일부라고 잘못 적었다.
- `sweep`의 종료 코드 문장에 인자 오류(4)를 더했다.
- SIGTERM도 Ctrl-C와 같은 갈래라, 무효 회차의 화면 문구와 독스트링의 종료 코드 문단에 SIGTERM을 적었다.
- 독스트링의 "못 보는 것"에 옛 파일로 본 것과 새 파일은 아직 띄워 보지 않았다는 것, SIGHUP과 윈도의 Ctrl-Break·창 닫기를 더했다.
- `MODELS` 주석의 고정 근거를 명세 "남의 모델 파일"로 바로잡고, 틀 파일 경로의 근거(Dockerfile을 읽었다)를 적었다.
- A40 거절 시험의 표지를 "24GB"(다른 갈래에도 나온다)에서 "48GB"로 바꿨다.
- 90분보다 오래 켤 때의 `/invocations` 안내를 시험이 보게 했다.
- `CHILD_RESERVE_MINUTES`를 `READY_LIMIT_SECONDS`에서 계산하게 했다.
- 앞 일지의 틀린 문장(변이 수, 회차 1의 커밋하지 않은 판, 시험 명령의 종료 코드)과 기준 회차 명령의 `ASSISTANT_LLM_MODELS=local` 접두를 고쳤다.

**남긴 것과 이유**
- `docs/constitution/operations.md`의 무효 회차 목록은 "Ctrl-C"만 든다. 헌법 문서의 개정은 ADR과 승인이 필요하고, 지금 문장이 틀린 것은 아니다(SIGTERM은 Ctrl-C와 같게 다룬다).
- 신호를 바꾸고 되돌리는 두 함수의 겹침(`terminate_as_interrupt`, `interrupts_ignored`)과 시험의 `_bash` 겹침은 판단 항목이고 짧아 둔다.

**다시 돌린 것**
- `tests/tools/test_llm_local*.py` 111개 통과, `ruff check`와 `ruff format --check` 통과, `pyright` 0건.
- 새 변이 표 `.scratch/pilot-release/probes/llm_local_gpu_mutations.toml`의 11개가 모두 빨개졌다. 옛 표 `llm_local_mutations.toml`의 18개는 원문이 한 번씩 있다(`--check`).
- `tools/sibling_overlap.py`: 번호 겹침과 함께 고친 파일 없음. `origin/dev`는 분기 뒤 앞서 있다.

## 커밋

`17ca575d`. pre-commit이 전체를 돌려 모두 초록이었다(병렬 검사 941.6초. pytest 938.4초, web-verify 622.7초, pyright·pyright-linux·lint-imports 통과. 커밋 출력에서 읽었다). `canary specs`, `constitution version`, `probe citations`는 해당 파일이 없어 `Skipped`였다.

## 인계 (커밋 뒤)

- 이 세션의 지금 제목: `feature/01-gemma4-new-file-on-24gb-gpu`
- 컨텍스트가 문턱(20만 토큰)을 넘어 `커밋 뒤` 경계에서 넘긴다. GPU는 아직 빌리지 않았고 비용도 없다.
- 남은 일은 앞 일지의 "남은 일" 2~5다. 2(바꾸기 전 기준 회차)의 `MODELS`는 커밋한 판 위에서 잠시 옛 값으로 고치고, 회차 뒤 `git checkout -- tools/llm_local.py`로 되돌리면 커밋한 판으로 돌아온다. `--gpu`는 커밋에 들었으므로 되돌려도 남는다.
- `origin/dev`는 분기 뒤 앞서 있다(answer-eval 14, harness cloud-session-sets-origin-head 등). `tools/llm_local.py`와는 겹치지 않는 것을 `tools/sibling_overlap.py`로 봤다.

## 넘긴 지시문 (커밋 뒤 인계)

```
다음 작업: .scratch/pilot-release/issues/01-gemma4-new-file-on-24gb-gpu.md. 로컬 모델 시험의 Gemma 4를 새 파일로 바꾸고, 24GB GPU를 골라 오래 빌리는 옵션을 더한다
다음 단계: 구현
어디서: 새 세션. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: /implement .scratch/pilot-release/issues/01-gemma4-new-file-on-24gb-gpu.md
브랜치: feature/01-gemma4-new-file-on-24gb-gpu
모델: Sonnet 5.6 / high. 2의 잇는 지시문
읽을 것: docs/journal/2026-12-31-1127-gemma4-review-and-gpu-rounds.md와 docs/journal/2026-12-31-1104-gemma4-new-file-on-24gb-gpu.md의 "남은 일". 나란히 도는 티켓 run-checks-share-memory가 고치는 tools/run_checks.py는 건드리지 않는다
이어받을 상태: 인계: 커밋 뒤. 17ca575d까지 커밋했고 푸시하지 않았다. 남은 것은 빌린 GPU 회차(바꾸기 전 기준 회차, 새 파일 회차, A40 함께 띄우기 회차), 회차 기록, 티켓 done, PR(dev), 봇 회차, 병합 조건 시험, 병합, sweep이다. GPU는 아직 빌리지 않았다. 빌릴 때마다 --yes 없이 먼저 쳐 예상 비용을 사용자에게 보이고 확인을 받는다. 연달은 무효 회차 1번(2번이면 멈춰 보고한다). 일지 docs/journal/2026-12-31-1127-gemma4-review-and-gpu-rounds.md에 커밋하지 않은 부분이 있다
확인할 선행 조건: 24GB GPU(RTX A5000, RTX 3090) 재고는 이 일의 첫 세션 때 둘 다 없었다. 이 PC에서 전체 검사가 다른 세션과 겹치면 메모리가 모자라 죽은 기록이 있다(대기열 run-checks-out-of-memory-with-parallel-sessions)
이번 요청 범위: PR과 병합까지
```

open-session을 부른다 2026-12-31T02:45:41Z

열기 결과(`tools/open_session.ps1`의 출력): `page=11:46:33.078`까지 나온 뒤 "새 세션 화면의 입력창 묶음에서 폴더 경로를 찾지 못했다. 보내지 않았다"로 종료 코드 1이었다. 환경 메뉴에서도 '환경:' 버튼을 찾지 못했다고 적었다. 앞 세션의 열기와 같은 실패다. 같은 파일로 다시 돌리지 않았다.

인계 못함 커밋 뒤: 스크립트가 보내지 못했다. 지시문이 남은 새 세션 화면을 사람이 보내면 넘어간다. 그래서 이 세션은 다음 단계를 잇지 않고, 제목은 `(인계함)`으로 둔다(받는 세션이 같은 제목의 세션을 보고 멈추지 않게).

## 가중치 판의 근거(원문)

2026-12-31에 `curl`로 받은 Hugging Face API 응답의 `sha`와 `lastModified`다.

- `https://huggingface.co/api/models/openai/gpt-oss-20b`: `6cee5e81ee83917806bbde320786a8fb61efebee`, `2025-08-26T17:25:47.000Z`
- `https://huggingface.co/api/models/RedHatAI/gemma-4-26B-A4B-it-NVFP4`: `3915921bd348e2f4007df67d52eda3fc942f4bc9`, `2026-12-02T19:44:06.000Z`
