# pasted-command-breaks-as-written: 0140의 2회차. 프로브 독스트링이 `docker run` 명령을 여러 줄로 나눠 적으며 줄 끝의 `\`를 빠뜨려, 그대로 붙여 넣으면 깨지는 것을 셀프 리뷰 표준 축이 잡았다

**상태:** 열림
**어디로:** 대상 미정, 회차 감시. 지침은 `CLAUDE.md` 원칙에 이미 있다(붙여 넣을 값은 실제로 돌려 본 뒤에 준다). 다섯 번째에, 프로브 독스트링과 README의 셸 명령이 줄을 넘는데 이음 글자가 없는 것을 알리는 검사를 고른다
**승인:** 자체 승인 2026-12-23, 0140의 2회차, 일지 2026-12-23-1443-answer-eval-spec.md. ADR 불필요 3회차 2026-12-29, 일지 2026-12-29-2234-fifty-expected-answers.md. 4회차 2026-12-31, 일지 2026-12-31-1800-end-to-end-check-and-guides.md(단독 배포 안내에 더한 `docker compose run … cat` 명령을 쳐 보지 않고 실었고 CodeRabbit이 잡았다).
