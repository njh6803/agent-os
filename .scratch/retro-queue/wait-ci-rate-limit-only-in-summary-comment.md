# wait-ci-rate-limit-only-in-summary-comment: **CodeRabbit이 한도로 리뷰를 못 하면서 그 사실을 요약 코멘트의 체크박스 글자(`Review rate limited - (Check again to try again)`)로만 알리면, `tools/wait_ci.py`가 체크 런 제목(`Review skipped: manual review required`)만 읽고 `끝: CodeRabbit 리뷰가 요청되지 않았다. `@coderabbitai review` 를 남기고 다시 띄운다`(종료 4)로 끝내, 안내대로 요청을 되풀이해도 같은 끝이 난다**(PR 721에서 요청 코멘트를 22:37과 22:58(UTC)에 남기고 `wait_ci`를 네 번 띄웠으나 23:28까지 약 50분 동안 체크 런과 상태 설명이 그대로였다. 23:28에 요약 코멘트의 `Trigger review` 체크박스를 켜자 같은 코멘트의 그 줄이 `Review rate limited`로 바뀌었다)

**상태:** 열림
**어디로:** `tools/wait_ci.py`: 요청 코멘트(`@coderabbitai review`)가 건너뜀 체크 런보다 늦게 있고 CodeRabbit의 요약 코멘트(`coderabbit-ai-generated` 표지)에 `Review rate limited`가 있으면, 요청 전의 건너뜀이 아니라 한도로 리뷰 없음으로 읽어 통과 줄에 그렇게 적고 끝낸다(`Review rate limited`를 체크 런 제목으로 읽는 기존 갈래와 같은 끝). 그 시험과 변이, 독스트링의 CodeRabbit 상태 문단, 그 끝 줄을 읽는 `next-session` `merge.md` 2의 대기 문장. 같은 도구의 파일 수 한도 사례는 0374(만료)이고 체크 런 제목 변경은 0499다
**승인:** 자체 승인 2026-12-15, 0374의 2회차, 일지 2026-12-15-0900-move-widget-parts-to-widget-ui-package.md. ADR 불필요

한도에 걸린 시각은 모른다. 첫 요청 뒤 코멘트에 반응이 전혀 없었고(형제 PR 717~720은 요청 뒤 10여 분 안에 리뷰가 달렸다), 한도로 읽힌 것은 체크박스를 켠 뒤다. 그래서 요청 코멘트만으로는 한도가 걸렸는지 알 수 없고 요약 코멘트가 유일한 단서였다 **[어림]**. 손상은 없다(병합 전 대기 시간 1시간 20분 남짓).
