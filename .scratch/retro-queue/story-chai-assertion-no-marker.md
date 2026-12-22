# story-chai-assertion-no-marker: **스토리의 chai 단언 `expect(...).toBeLessThanOrEqual`은 실패 출력에 표지로 쓸 문구를 남기지 않아, 그 단언을 짚는 변이에 `expect_output` 표지를 고를 수 없었다**(위젯 고지 변이 표의 높이 상한 변이가 그랬다. jest-dom 단언 `toHaveStyle`은 실패 줄에 `- maxHeight: 200px;`를 찍어 표지가 됐다. chai 단언 전체가 그렇다고 잰 것은 아니다)

**상태:** 만료 2026-12-18 (ADR 0036)
**어디로:** `.claude/rules/probes.md` 첫 항목에 한 문장: 스토리 변이의 표지는 실패 출력에 값이 찍히는 jest-dom 단언(`toHaveStyle`, `toHaveAttribute` 등)으로 만들고, chai 단언만 있으면 표지를 고르기 전에 그 단언 앞에 jest-dom 단언을 둔다. 더하는 것이라 5회차에 반영한다. 0579(표지를 고르는 질)와 같은 파일이라 chore를 고른 뒤 함께 묶는다
**승인:** 자체 승인 2026-12-03, 1회차, 일지 2026-12-03-1731-notice-gate-and-line.md. ADR 불필요

0290이 정한 순서(변이를 손으로 넣어 실패 출력을 먼저 본다)대로 해서 이 세션은 어긋남 없이 잡았다. 그래서 0290과 0579의 회차로 세지 않고, 지침에 없는 사실로 따로 센다. 0465는 chai가 긴 기대 글을 `…`로 자르는 경우라 다른 일이다.
