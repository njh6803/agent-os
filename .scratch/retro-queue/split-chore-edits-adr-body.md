# split-chore-edits-adr-body: 문서를 나누는 chore가 옮긴 절을 가리키게 하려고 ADR 본문의 파일 이름을 바꿨고, 셀프 리뷰 표준 축이 Major로 잡았다

**상태:** 열림
**어디로:** 검사 후보: 바뀐 ADR의 본문 줄이 기준 브랜치 판의 글을 그대로 두고 포인터를 덧붙이기만 했는지 본다. 만료한 `rename-chore-edits-record-lines`가 든 카나리아 결과 줄의 검사와 한 자리에 둘 수 있다. 새 검사라 같은 실수의 다섯 번째이거나 손상이 한 번 났을 때 더한다
**승인:** 자체 승인 2026-12-30, `rename-chore-edits-record-lines`의 2회차, 일지 2026-12-29-1933-merge-md-split-release-path.md. ADR 불필요

(사건: `merge.md`를 둘로 나누며 ADR 0043과 0056 본문의 `merge.md`를 `release.md`로 바꿨다. `.claude/rules/adr.md`는 본문의 글자를 포인터 말고는 고치지 않는다고 정한다. 기준 커밋의 글자로 되돌렸다)
