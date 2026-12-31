# pilot-release 01: 로컬 모델 시험의 Gemma 4 새 파일과 24GB GPU 고정

브랜치 `feature/01-gemma4-new-file-on-24gb-gpu`, 워크트리 `.claude/worktrees/01-gemma4-new-file-on-24gb-gpu`. 인계 전 세션의 제목은 브랜치 이름 그대로였다(Sonnet 5.6 / high).

## 사용자 프롬프트

> 사용자:
>
> ```
> .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `C:\project\agent`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/pilot-release/issues/01-gemma4-new-file-on-24gb-gpu.md
>
> 다음 작업: .scratch/pilot-release/issues/01-gemma4-new-file-on-24gb-gpu.md. 로컬 모델 시험의 Gemma 4를 새 파일로 바꾸고, 24GB GPU를 골라 오래 빌리는 옵션을 더한다
> 다음 단계: 구현
> 어디서: 새 세션. 나란히 여는 2 중 1. GPU를 빌리는 키가 있는 사용자의 PC에서 연다. 주 체크아웃에서 브랜치를 따지 않고 EnterWorktree(name은 브랜치의 마지막 토막)로 새 워크트리에 먼저 들어가 거기서 브랜치를 바꾼다
> 시작 프롬프트: /implement .scratch/pilot-release/issues/01-gemma4-new-file-on-24gb-gpu.md
> 브랜치: feature/01-gemma4-new-file-on-24gb-gpu
> 모델: Sonnet 5.6 / high
> 읽을 것: 나란히 도는 티켓 .scratch/harness/issues/run-checks-share-memory.md(받는 세션이 쓴다. tools/run_checks.py를 고치므로 이 세션은 그 파일을 건드리지 않는다)
> 이어받을 상태: 없음
> 확인할 선행 조건: RUNPOD_API_KEY가 있는지 확인하지 못했다. 이 세션의 셸 환경에는 없었고, .env는 읽기가 막혀 있어 열지 않았다. GPU를 빌릴 때마다 --yes 없이 먼저 쳐 예상 비용을 사용자에게 보이고 확인을 받는다. 이 PC에서 전체 검사가 다른 세션과 겹치면 메모리가 모자라 죽은 기록이 있다(대기열 run-checks-out-of-memory-with-parallel-sessions)
> 이번 요청 범위: PR과 병합까지
> ```

> 사용자: 최신 브랜치에서 하는거지?

> 사용자: A5000으로 돌려

"A5000으로 돌려"는 회차 한 번의 승인이고 아래 회차 1에 썼다. 새로 빌릴 때는 GPU가 같아도 비용을 다시 보이고 확인을 받는다.

## 결정

- 서버 옵션의 따옴표는 Terraform이 아니라 파이썬(`shlex.quote`)에서 씌운다. 새 Gemma 옵션에 JSON 값 둘이 있어 그대로 넘기면 셸이 쪼갠다.
- `--gpu`로 고정하면 그 GPU만 시도하고 다른 GPU나 구성으로 넘어가지 않는다. `--minutes`는 90~1440이다. 옵션이 없을 때의 비용 표는 바꾸기 전과 글자까지 같다(옛 판의 출력과 대 봤다).
- `--gpu-memory-utilization 0.90`은 모델마다 파드를 따로 띄울 때만 붙인다(`solo_args`). 한 GPU에 함께 띄우면 지금처럼 0.45씩이다.
- 옛 모델 파일을 가리키는 살아 있는 문서를 훑으니 ADR 0058·0073의 결정·이력 글과 pilot-release 명세·계획만 나왔고, 모두 "바꾸기로 한다"를 적은 글이다. 고치지 않는 쪽으로 읽었다. 셀프 리뷰에서 한 번 더 본다.

## 회차 1: 무효 (A5000 재고 없음)

파드 둘을 만드는 요청이 모두 API 400 "no longer any instances available"로 거절됐다. 5.4초 만에 종료 코드 2로 끝났고 만든 것과 비용이 없다. 연달은 무효 회차 1번이다(2번이면 멈춰 보고한다).

- **커밋하지 않은 판으로 돌렸다.** 기록의 커밋 `a1e17611ef614531f28ec359abdb3250e034b9e0` 위에 `--gpu`를 더한 작업 폴더의 변경이 있었고, 모델은 바꾸기 전의 둘(GotoAI Gemma, gpt-oss-20b)로 잠시 되돌려 돌렸다. 서버 옵션 없음, GPU 없음, 통과 수 없음
- 시험 명령 `uv run pytest -m llm tests/test_assistant_llm.py`는 돌지 않았다. 도구의 종료 코드가 2다
- 기록 파일 `~/.agent-os/llm-local/feature%2F01-gemma4-new-file-on-24gb-gpu/records/round-0001-20261231T015842Z.json`

## 재고 (2026-12-31 11시 무렵, Runpod 목록 조회)

- 도구의 표에 있는 24GB 둘(RTX A5000, RTX 3090)은 재고 없음(SECURE, NONE). A40(48GB)은 LOW.
- 표에 없는 24GB(L4, RTX 4090, RTX PRO 4000, PRO 6000 MIG 24GB)는 LOW였다. 표에 더하는 것은 이 티켓에 없어 하지 않았다.

## 돌린 검사 (커밋 전, 모두 이 세션이 명령으로 돌려 출력을 봤다. 옛 비용 표와의 대조와 시작 스크립트는 저장소에 없는 스크래치패드 스크립트로 손으로 봤다)

- `ruff check`와 `ruff format` 통과, `pyright`(도구와 그 시험) 0건
- `tests/tools/test_llm_local*.py` 111개 통과
- `tools/mutate.py --check .scratch/local-model/probes/llm_local_mutations.toml`로 그 표의 변이 18개의 원문이 한 번씩 있음
- `terraform validate` 통과. `terraform fmt -check`는 `main.tf`의 마지막 수정 뒤에 다시 치지 않았다
- 시작 스크립트를 실제 Git Bash에서 가짜 `vllm`으로 돌려, 옵션이 하나씩 갈려 넘어가는 것을 봤다
- 치지 않은 것: 전체 검사, `lint-imports`, `/code-review`

## 고친 것 (세션 안)

- 시험 `test_모델마다_덧붙인_서버_옵션은_...`의 모델별 확인 반복문을 고치던 중에 지웠다가 되살렸다.

## 남은 일

1. `/code-review`부터(이 세션은 부르기만 하고 인계 계기가 와 밟지 않았다)
2. 티켓 체크리스트의 빌리기 차례. **파일이 이미 바뀌어 있으므로**, 바꾸기 전 기준 회차는 `tools/llm_local.py`의 `MODELS`를 잠시 옛 값으로 되돌려 돌리고 다시 되돌린다. 명령은 `.scratch/local-model/probes/README.md` 2026-11-16 절처럼 `ASSISTANT_LLM_MODELS=local`을 앞에 붙인다. 빠뜨리면 사례 열넷이 로컬 모델이 아니라 기본 모델로 돈다(1번 `GotoAI-Inc/gemma-4-26B-A4B-it-W4A16`, `--max-model-len 32768 --revision fdb4e380603cf157783227bd790bfbe921b64610`, `solo_args` 없음. gpt-oss는 옵션 없음). 커밋하지 않은 판으로 돌렸다고 적고, 케이스별 시간은 다음 회차 전에 `junit.xml`에서 옮긴다
3. A40 함께 띄우기 회차(후보 순서를 잠시 바꾼다). A40은 재고가 있어 24GB를 기다리는 동안 먼저 돌 수 있는지 본다
4. 회차 기록을 `.scratch/pilot-release/probes/README.md`에(회차 1 포함), 명세의 "재지 못한 것" 갱신
5. 커밋(pre-commit, 백그라운드), 티켓 done과 `tools/plan_table.py`, PR(dev), 봇 회차, 병합 조건 시험, 병합, `tools/llm_local.py sweep`

## 넘긴 지시문 (셀프 리뷰 직전 인계)

```
다음 작업: .scratch/pilot-release/issues/01-gemma4-new-file-on-24gb-gpu.md. 로컬 모델 시험의 Gemma 4를 새 파일로 바꾸고, 24GB GPU를 골라 오래 빌리는 옵션을 더한다
다음 단계: 구현
어디서: 새 세션. GPU를 빌리는 키가 있는 사용자의 PC에서 연다. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: /implement .scratch/pilot-release/issues/01-gemma4-new-file-on-24gb-gpu.md
브랜치: feature/01-gemma4-new-file-on-24gb-gpu
모델: Sonnet 5.6 / high. 2의 잇는 지시문
읽을 것: docs/journal/2026-12-31-1104-gemma4-new-file-on-24gb-gpu.md. 나란히 도는 티켓 .scratch/harness/issues/run-checks-share-memory.md의 세션이 tools/run_checks.py를 고치므로 그 파일은 건드리지 않는다
이어받을 상태: 인계: 셀프 리뷰 직전. 커밋하지 않은 변경이 워크트리에 있고 셀프 리뷰(/code-review)부터 한다. GPU를 빌릴 때마다 --yes 없이 먼저 쳐 예상 비용을 사용자에게 보이고 확인을 받는다. 바꾸기 전 기준 회차는 아직 없고, 파일이 이미 바뀌어 있어 일지 "남은 일"대로 옛 값으로 잠시 되돌려 돌린다. 연달은 무효 회차 1번(2번이면 멈춰 보고한다). 일지 docs/journal/2026-12-31-1104-gemma4-new-file-on-24gb-gpu.md
확인할 선행 조건: 24GB GPU(RTX A5000, RTX 3090) 재고는 인계 때 둘 다 없었다. 이 PC에서 전체 검사가 다른 세션과 겹치면 메모리가 모자라 죽은 기록이 있다(대기열 run-checks-out-of-memory-with-parallel-sessions)
이번 요청 범위: PR과 병합까지
```

open-session을 부른다 2026-12-31T02:07:06Z

열기 결과(`tools/open_session.ps1`의 출력): `page=`까지 나온 뒤 "새 세션 화면의 입력창 묶음에서 폴더 경로를 찾지 못했다. 보내지 않았다"로 종료 코드 1이었다. 오류문은 환경 메뉴에서도 '환경:' 버튼을 찾지 못했다고 적었다. 지시문은 새 세션 화면에 남아 있고 모델은 고르지 않았다. 같은 파일로 다시 돌리지 않고, 사람에게 환경·모델을 맞춰 보내 달라고 부탁했다.
