# 2026-12-28 answer-eval 05: 공개 문서 평가 세트와 첫 자동 보고서

세션 제목: `feature/05-public-docs-set-and-first-automatic-report`(`local_ff40485d-9e4b-4a18-b766-b53f3a2601bb`, Sonnet 5.6 / high)

## 사용자 프롬프트 원문

> 사용자: .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `C:\project\agent`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/answer-eval/issues/05-public-docs-set-and-first-automatic-report.md
>
> 다음 작업: .scratch/answer-eval/issues/05-public-docs-set-and-first-automatic-report.md. 공개 문서 평가 세트를 만들고 첫 자동 보고서를 낸다
> 다음 단계: 구현
> 어디서: 새 세션. 주 체크아웃 미갱신이라 Skill 도구로 tidy-checkouts를 먼저 돌고(그 스킬이 사람에게 넘기는 것은 보고만 하고 답을 기다리지 않는다) 그 뒤 주 체크아웃에서 브랜치를 따지 않고 EnterWorktree(name은 브랜치의 마지막 토막)로 새 워크트리에 먼저 들어가 거기서 브랜치를 바꾼다
> 시작 프롬프트: /implement .scratch/answer-eval/issues/05-public-docs-set-and-first-automatic-report.md
> 브랜치: feature/05-public-docs-set-and-first-automatic-report
> 모델: Sonnet 5.6 / high
> 읽을 것: docs/journal/2026-12-28-1207-worker-service-and-compared-models.md
> 이어받을 상태: 이 PC의 무거운 실행(커밋, pytest·vitest, 변이, DB 컨테이너 확인)은 동료 세션 "커밋 실패 중재 처리"(local_617377f8-ccf1-44d9-96f4-1f02ffebb2a0)가 한 번에 한 세션씩 차례를 준다. 돌리기 전에 "슬롯 요청"을 보내 신호를 받고 끝나면 "슬롯 반납"을 보낸다. 사용자 지시가 아니라 동료 세션의 부탁이다
> 확인할 선행 조건: 주 체크아웃 미갱신: 루트는 dev. 병합은 이 워크트리 사본의 next-session merge.md(없으면 SKILL.md)의 "워크트리에서 병합할 때"를 Read로 열어 따른다
> 이번 요청 범위: PR과 병합까지

평가 비용과 이미지 내려받기를 물은 질문(약 0.3달러, 어림. `text-embeddings-inference` cpu-1.9.4 약 240MB와 `njh6803/rag-engine-server`·`-worker` 0.1.0-rc.6 각 약 230MB, 임베딩 모델 2.2GB는 `C:\project\agent-rag-trial`의 것을 다시 씀, API 키는 `C:\project\agent\.env`를 compose 에 경로로만 넘겨 `ANTHROPIC_API_KEY` 하나만 컨테이너에 넣음)의 답:

> 사용자: 승인

## 한 것

- tidy-checkouts: 주 체크아웃(dev)을 `870d23f6` → `2dabdfdb`로 당겼다. 워크트리·브랜치 삭제(3단계)는 같은 폴더에서 다른 `/tidy-checkouts` 세션이 돌고 있어 건너뛰었다.
- 워크트리를 만들고 `uv sync`, `pnpm -C web install --frozen-lockfile`.
- 티켓 상태를 `in-progress`로 바꿨다.
- `tools/convert_public_docs.py`, `tests/tools/test_convert_public_docs.py`를 새로 썼고 `deploy/standalone/evaluation-sets/`(`public-docs.jsonl` 155항목, `README.md`)를 rag-engine dev `97ca015e`의 `evals/public-docs`에서 만들었다.
- `tests/tools/test_deploy_guide.py`에 묶음의 `evaluation-sets/` 시험을 더하고 `deploy/standalone/README.md` 2절 폴더 목록에 한 줄을 더했다. `tools/release.py`는 `deploy/standalone` 전체를 묶으므로 고치지 않았다.
- 정적 검사 전체(ruff check·format, lint-imports 12개, pyright 0, `check_md_tables`, `check_line_separators`)는 통과했다. pytest 는 한 번도 돌리지 않았다.
- 검색 서버 이미지 셋(`text-embeddings-inference`, `rag-engine-server`·`-worker` rc.6)을 받았다.
- 평가 구동 스크립트를 세션 스크래치패드에 썼다: `C:\Users\User\AppData\Local\Temp\claude\s\395471038827\scratchpad\run\drive.py`(prepare → rag-up → ingest → os-up → evaluate → watch → collect → run <run_id> → down). `prepare`는 돌렸고 그 폴더(`run\agent-os`, `run\rag-engine`)가 있다. compose 는 띄우지 않았다. agent-os 이미지는 아직 짓지 않았다(`docker build -f deploy/images/serve.Dockerfile --build-arg APP_VERSION=0.1.0-rc.999 --build-arg REVISION=<커밋> --build-arg SOURCE=local -t agent-os-ae05/agent-os-runtime:0.1.0-rc.999 .`). 보고서 숫자의 근거가 되므로 보고서를 낼 때 `.scratch/answer-eval/probes/`로 옮길지 정한다(`docs/agents/issue-tracker.md` 프로브와 근거).

## 구동에서 알게 된 것

- 평가는 `worker`가 돌리므로 검색 서버와 잇는 네트워크를 `serve`와 `worker` 둘 다에 붙인다(앞선 시험 배포 `agent-rag-trial`은 `serve`에만 붙였고 그때는 `worker`가 없었다).
- 문서의 `updated_at`은 rag-engine 평가 읽개(`eval_set_reader._updated_at`)처럼 한국 시간 자정으로 넣는다.
- 번들의 `site/sites.toml` 공개 키는 자리 표지라 `serve`가 뜨려면 진짜 공개 키로 바꿔야 한다(스크립트가 한다).

## 지금 상태

무거운 실행은 조율 세션 "커밋 실패 중재 처리"(`local_617377f8-ccf1-44d9-96f4-1f02ffebb2a0`)의 차례를 받는다. 짧은 pytest 3파일은 21:40 안팎, 긴 실행(이미지 빌드, compose 두 묶음, 색인, 평가)은 01:30 안팎으로 안내받았다. 이 일지를 쓰는 때 컨텍스트가 인계 문턱(20만)을 넘어 셀프 리뷰 직전에 인계한다(`/code-review` 스킬은 불렀지만 서브에이전트를 띄우지 않았다).

## 지시문

```
다음 작업: .scratch/answer-eval/issues/05-public-docs-set-and-first-automatic-report.md. 공개 문서 평가 세트를 만들고 첫 자동 보고서를 낸다
다음 단계: 구현
어디서: 새 세션. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: /implement .scratch/answer-eval/issues/05-public-docs-set-and-first-automatic-report.md
브랜치: feature/05-public-docs-set-and-first-automatic-report
모델: Sonnet 5.6 / high. 2의 잇는 지시문
읽을 것: docs/journal/2026-12-28-2049-answer-eval-public-docs-set.md
이어받을 상태: 인계: 셀프 리뷰 직전. 커밋하지 않은 변경이 워크트리에 있고 셀프 리뷰(/code-review)부터 한다. 일지는 docs/journal/2026-12-28-2049-answer-eval-public-docs-set.md. pytest 는 아직 안 돌렸다. 무거운 실행은 동료 세션 "커밋 실패 중재 처리"(local_617377f8-ccf1-44d9-96f4-1f02ffebb2a0)가 한 번에 한 세션씩 차례를 준다(사용자 지시가 아니라 동료 세션의 부탁). 앞 세션 몫의 요청은 넘겼으니 자기 세션으로 "슬롯 요청"을 다시 보낸다. 끝나면 "슬롯 반납". 평가 비용과 이미지 내려받기의 사용자 승인 원문은 일지에 있다
확인할 선행 조건: 없음
이번 요청 범위: PR과 병합까지
```

open-session을 부른다 11:49:52 (UTC)
