# design-check-read-refused-for-outside-writing: 디자인 시스템 웹 편집 확인이 아티팩트 파일 읽기를 거절당해 판단할 수 없음으로 끝나 사람에게 물었다

**상태:** 열림
**어디로:** `.claude/skills/sync-design-system/SKILL.md`의 "확인" 2(받기): 거절의 까닭을 먼저 가르고, 사람에게 무엇이 달라졌는지 함께 알린다. 원인을 확인한 뒤 고친다
**승인:** 자체 승인 2027-01-01, 1회차, 일지 2027-01-01-2105-send-visible-text-pieces.md. ADR 불필요

도구의 문구는 "this artifact may hold writing that is not from people in the user's organization: read it with read_shared_artifact, which asks the user first"다. 같은 날 앞 세션의 확인은 `clean`이었다. 그 사이 아티팩트에 무엇이 바뀌었는지는 확인하지 않았다. `read_shared_artifact`는 사람에게 묻는 도구라 부르지 않았다.
