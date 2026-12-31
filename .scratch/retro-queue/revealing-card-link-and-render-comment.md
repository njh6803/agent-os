# revealing-card-link-and-render-comment: `RevealingMarkdown.md`의 `[Markdown.md](Markdown.md)` 링크가 아티팩트의 폴더 배치에서 깨지고, showcase 스토리 `UseStopped`에 `render`가 없어 `web/tools/sync-design-system/assemble.ts` 머리의 설명(showcase 스토리는 모두 `render`를 가진다)이 틀려졌다

**상태:** 열림
**어디로:** 고침: `web/packages/ui/src/components/molecules/RevealingMarkdown.md`의 링크를 글자로 바꾸고, `RevealingMarkdown.stories.tsx`의 `UseStopped`에 다른 showcase 스토리처럼 `render`를 더한다. 카드의 폭 감싸개가 빠지는지는 화면에서 보지 않았다(코드를 읽었다). 고친 뒤에는 디자인 시스템을 다시 올린다
**승인:** 자체 승인 2026-12-31, 1회차(고침), 일지 2026-12-31-1221-reveal-and-hide-unfinished-markdown.md. ADR 불필요
