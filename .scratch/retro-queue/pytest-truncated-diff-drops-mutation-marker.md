# pytest-truncated-diff-drops-mutation-marker: **변이 표의 표지(`expect_output`)로 고른 값이 pytest가 줄여 찍은 diff에 들지 않아, 기대대로 빨간 변이를 `tools/mutate.py`가 두 번 어긋남으로 셌고 시험 인자에 `-vvv`를 붙인 셋째 실행에서야 맞았다**

**상태:** 열림
**어디로:** 다섯 번째에 `tools/mutate.py`: 표지 없음일 때 출력에 pytest가 diff를 줄였다는 줄이 있으면 `-vv`를 붙이라는 힌트를 덧붙인다(만료한 0465의 chai 힌트와 같은 자리다)
**승인:** 자체 승인 2026-12-28, 465의 3회차, 일지 2026-12-28-1207-worker-service-and-compared-models.md. ADR 불필요 4회차(465부터) 2026-12-30, 일지 2026-12-29-2246-settings-changed-while-running.md(사전을 줄여 찍어 어긋난 표지 둘을 diff 줄로 바꿨다). 5회차(465부터) 2026-12-31, 일지 2026-12-31-1221-reveal-and-hide-unfinished-markdown.md(vitest가 긴 문자열의 단언 메시지를 `…`로 줄여, 문자열 끝을 표지로 고른 변이가 `표지 없음`으로 셌다. 반영할 때 힌트를 vitest의 줄임에도 건다).
