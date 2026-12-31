# pilot-release 01 이어 하기: PR #884의 봇 회차, 로컬 모델 시험, 병합

브랜치 `feature/01-gemma4-new-file-on-24gb-gpu`. 앞 일지는 `docs/journal/2026-12-31-1152-gemma4-gpu-rounds.md`다.

## 사용자 프롬프트

> 사용자:
>
> ```
> .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `C:\project\agent`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/pilot-release/issues/01-gemma4-new-file-on-24gb-gpu.md
>
> 다음 작업: .scratch/pilot-release/issues/01-gemma4-new-file-on-24gb-gpu.md. 로컬 모델 시험의 Gemma 4 새 파일과 24GB 고정 옵션 PR의 봇 회차와 병합
> 다음 단계: PR 반영·병합
> 어디서: 새 세션. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
> 시작 프롬프트: /implement .scratch/pilot-release/issues/01-gemma4-new-file-on-24gb-gpu.md
> 브랜치: feature/01-gemma4-new-file-on-24gb-gpu
> 모델: Sonnet 5.6 / high. 2의 잇는 지시문
> 읽을 것: docs/journal/2026-12-31-1152-gemma4-gpu-rounds.md의 "PR 직전 리뷰"와 "넘긴 지시문"
> 이어받을 상태: 인계: PR 연 뒤. PR njh6803/agent-os#884(base dev). merge.md 2(봇 회차)부터 하고 첫 ＠coderabbitai review 코멘트를 아직 남기지 않았다. 일지의 "PR 직전 리뷰"와 "넘긴 지시문"은 커밋하지 않았으니 다음 커밋에 싣는다. 병합 조건의 로컬 모델 시험은 아직 돌지 않았다. 빌리기 전에 --yes 없이 쳐 예상 비용을 사용자에게 보이고 확인을 받고, 결과는 PR 본문 체크리스트와 코멘트에 적는다(티켓의 4번 칸이 비어 있다). 앱의 Auto-fix는 켜지 않았다. 일지 docs/journal/2026-12-31-1152-gemma4-gpu-rounds.md
> 확인할 선행 조건: Runpod 재고는 시험 직전의 것을 보지 않았다. 이 PC에서 전체 검사가 다른 세션과 겹치면 메모리가 모자라 죽은 기록이 있다(대기열 run-checks-out-of-memory-with-parallel-sessions)
> 이번 요청 범위: PR과 병합까지
> ```

## 봇 회차

첫 회차에서 고칠 지적이 없었다. 둘 다 헤드 `4d1dbce7`을 본 것이다.

- claude-review: PR 코멘트에 "지적 없음".
- CodeRabbit: 저장소 별이 10개 미만이라 자동 리뷰를 건너뛰어 `@coderabbitai review`를 남겼다. 요약 코멘트가 "No actionable comments"였고 인라인 코멘트는 없었다.

`tools/wait_ci.py 884`는 "모두 통과"로 끝났다(`llm`은 SKIPPED).

## 로컬 모델 시험

`--yes` 없이 친 예상 비용을 사용자에게 보였다. 후보는 A5000 두 장($0.54/시간), 3090 두 장($1.00), A40 두 장($1.18), A40 한 장에 서버 둘($0.59)이었다.

> 사용자: "응"

물음은 "병합 전 로컬 모델 시험에 쓸 GPU를 지금 빌릴까요?"였다.

**통과(종료 코드 0, 4건).** 기록 묶음:

| 칸 | 값 |
|---|---|
| 시험한 커밋 | `4d1dbce7aeaf308c16518a5d100a9044e1affeee` |
| 모델 | `RedHatAI/gemma-4-26B-A4B-it-NVFP4`, `openai/gpt-oss-20b` |
| 서빙 엔진 | vLLM 0.33.0 (이미지 `vllm/vllm-openai:v0.33.0`) |
| GPU와 구성 | A40 한 장, `shared` |
| 시험 명령과 종료 코드 | `uv run pytest -m llm_local`, 0 |
| 통과 | 4 |
| 토큰 | 입력 6,194, 출력 356, 호출 4, 트레이스 2 |
| 걸린 시간 | 395.9초(pytest는 73.7초) |
| 시간당 값 | $0.59(가격표 2026-11-13) |
| Terraform 출력에서 가린 것 | 있었다(`terraform_output_masked: true`) |
| 회차 파일 | `round-0011-20261231T074408Z.json` |

서버 옵션은 다음 둘이다.

- `vllm serve RedHatAI/gemma-4-26B-A4B-it-NVFP4 --host 0.0.0.0 --port 8000 --enable-auto-tool-choice --tool-call-parser gemma4 --max-model-len 32768 --revision 3915921bd348e2f4007df67d52eda3fc942f4bc9 --reasoning-parser gemma4 --chat-template examples/tool_chat_template_gemma4.jinja --limit-mm-per-prompt '{"image": 0, "audio": 0}' --default-chat-template-kwargs '{"enable_thinking": true}' --gpu-memory-utilization 0.45 --kv-cache-memory=4294967296`
- `vllm serve openai/gpt-oss-20b --host 0.0.0.0 --port 8001 --enable-auto-tool-choice --tool-call-parser openai --revision 6cee5e81ee83917806bbde320786a8fb61efebee --gpu-memory-utilization 0.45 --kv-cache-memory=4294967296`

앞의 세 후보는 `no longer any instances available`(HTTP 400)로 서지 못했다. A5000과 A40 두 장 후보는 파드 하나가 만들어진 뒤 둘째가 실패했고, 도구가 다음 후보로 넘어갔다. 만들어졌던 파드에는 Terraform의 옛 속성 조회(GraphQL)가 401이라는 경고가 찍혔다. 비용 검사가 읽는 값은 `main.tf`의 `pods` 출력이 든 `cost`이고(코드를 읽었다), 이 회차에서는 시간당 $0.59가 읽혔다. 경고가 말한 옛 속성과는 다른 값으로 어림한다.

`list-pods`는 따로 치지 않았다. 응답의 시작 명령에 서버 키가 실리기 때문이다(대기열 `runpod-list-pods-shows-server-key`). 파드가 지워졌다는 근거는 도구의 종료 코드 0이다(지우기에 실패하면 3이라고 `tools/llm_local.py`의 독스트링이 적는다). 병합 뒤 `sweep`을 친다.

티켓의 4번 칸은 티켓이 적은 대로 비워 두고 결과는 PR 본문과 코멘트에 적는다.

## 검사

- 로컬 모델 시험: LLM 토큰 합계 6,550(입력 6,194, 출력 356). 트레이스 2개, 모델 호출 4건. 트레이스를 남기지 않은 LLM 테스트 2개는 세지 못했다.

## 회고

후보 둘: 승인 0, 기각 2, 넘김 0. 만료할 대기열 항목은 없었다(작업 폴더와 `origin/dev` 둘 다).

- 기각: Runpod 재고를 GPU 두 장 기준(`count: 2`)으로 조회했는데 도구는 파드마다 한 장을 빌린다. 사용자에게 조회 기준을 함께 밝혔고, 이 값으로 정한 것이 없어 비용이 나지 않았다.
- 기각: `queue_open_rows.py`의 출력이 1만 자를 넘었다. 이미 있는 큰 결과 훅이 그 자리에서 알렸다.

## 다음

PR [njh6803/agent-os#884](https://github.com/njh6803/agent-os/pull/884)를 병합하고 `tools/llm_local.py sweep`을 친다. 봇 지적 가운데 뒤로 넘긴 것은 없다.

pilot-release에 남은 티켓 06~11은 `Blocked by`가 다른 기능이나 앞 티켓을 가리킨다(티켓 파일의 그 줄을 읽었다). 지금 풀린 티켓이 있는지와 다음 작업은 `next-session`이 `.scratch/plan.md`로 고른다.

## 넘긴 지시문 (커밋 뒤 인계)

이 세션의 제목은 `feature/01-gemma4-new-file-on-24gb-gpu`(Sonnet 5.6 / high)였다. 일지 커밋 `1a3c9dc8` 뒤에 인계 훅의 계기가 와 넘긴다. 위 "다음" 가운데 남은 것은 아래 지시문이 든다.

```
다음 작업: .scratch/pilot-release/issues/01-gemma4-new-file-on-24gb-gpu.md. 로컬 모델 시험의 Gemma 4 새 파일과 24GB 고정 옵션 PR의 푸시와 병합
다음 단계: PR 반영·병합
어디서: 새 세션. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: /implement .scratch/pilot-release/issues/01-gemma4-new-file-on-24gb-gpu.md
브랜치: feature/01-gemma4-new-file-on-24gb-gpu
모델: Sonnet 5.6 / high. 2의 잇는 지시문
읽을 것: docs/journal/2026-12-31-1644-gemma4-llm-local-and-merge.md의 "로컬 모델 시험"과 "넘긴 지시문"
이어받을 상태: 인계: 커밋 뒤. 일지 커밋 1a3c9dc8까지 했고 푸시하지 않았다. 일지의 "넘긴 지시문"은 커밋하지 않았으니 푸시 전에 커밋해 한 번에 올린다. PR njh6803/agent-os#884(base dev)는 열려 있고 봇 첫 회차는 지적 없이 끝났다. 로컬 모델 시험은 4d1dbce7에서 통과했고 PR 코멘트와 본문에 적었다. 남은 것은 푸시, 그 푸시의 봇 회차(둘째라 Critical·Major만 고친다), 병합, tools/llm_local.py sweep, 다음 작업 지시문이다. 일지 docs/journal/2026-12-31-1644-gemma4-llm-local-and-merge.md
확인할 선행 조건: 없음
이번 요청 범위: PR과 병합까지
```

open-session을 부른다 2026-12-31T07:49:45Z
