# claude-review-edit-denied-no-comment: PR 봇 claude-review가 리뷰 초안을 Edit로 고치려다 권한이 거부되자 코멘트를 게시하지 않고 끝나, 검사가 빨갛게 됐다

**상태:** 열림
**어디로:** `.github/workflows/claude-code-review.yml`의 프롬프트 5(완료 조건): 초안을 고칠 때는 Edit가 아니라 Write로 파일 전체를 다시 쓰고, 거부가 나도 게시까지 마친다. 권한 목록은 넓히지 않는다. 이 워크플로를 고치는 PR은 다른 파일과 함께 싣지 않는다
**승인:** 자체 승인 2026-12-31, 1회차(고침), 일지 2026-12-31-0143-start-both-bundles-joined.md. ADR 불필요

PR #871의 실행 52898263087에서 봇이 `review-comment.md`를 쓴 뒤 Edit를 불렀고 거부됐다(실행 로그를 읽었다). 허용 목록에는 `Write`만 있고 `Edit`가 없다.
