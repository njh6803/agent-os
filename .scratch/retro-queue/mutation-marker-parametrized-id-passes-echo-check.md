# mutation-marker-parametrized-id-passes-echo-check: 변이 표지를 매개변수 ID가 붙은 시험 이름(`함수이름[사례]`)으로 골랐는데 `tools/mutate.py`의 메아리 판정이 지나쳤다

**상태:** 열림
**어디로:** `tools/mutate.py`: 메아리 판정이 `함수이름[사례]` 꼴의 표지도 본다. 대괄호 앞의 이름이 시험 파일의 함수 이름이면 알린다. 그 시험과 변이 표
**승인:** 자체 승인 2026-12-29, 0502의 6회차(고침), 일지 2026-12-28-1532-tool-and-phrase-checks-and-rounds.md. ADR 불필요

(answer-eval 06의 `tool_phrase_mutations.toml`에서 대소문자 변이의 표지가 시험 ID였다. 단언에 닿기 전에 예외가 나도 `FAILED` 줄에 같은 글자가 실려 `.claude/rules/probes.md` 첫 항목을 어긴다. PR의 CodeRabbit이 Minor로 잡았다. 셀프 리뷰와 `--check`는 지나쳤다.)
