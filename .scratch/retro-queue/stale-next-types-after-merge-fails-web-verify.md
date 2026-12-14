# stale-next-types-after-merge-fails-web-verify: 앱 화면 경로를 걷은 dev를 합친 워크트리에서, 무시되는 옛 `web/apps/admin/.next/types`가 걷힌 `app/runs` 화면을 가리켜 pre-commit의 web-verify(`tsc --noEmit`)가 TS2307로 빨갰다

**상태:** 만료 2026-12-13 (ADR 0036)
**어디로:** 하네스 chore: `web/package.json`의 `verify` 첫 단계(`clean:judge-trees`, 남은 판정자 임시 트리를 지우는 `web/tools/judge-trees.ts`가 선례)가 `.gitignore`가 무시하는 앱의 `.next/types`도 지운다. 판정자는 tsc이고(`web/apps/admin/tsconfig.json`의 `include`가 `.next/types/**/*.ts`를 든다) 지우는 단계는 verify의 한 단계라 린터·훅 층이다. 지우는 도구를 고칠 때는 `.claude/rules/tools.md`의 지우는 도구 반박 항목(링크를 따라가지 않는지)을 거친다
**승인:** 자체 승인 2026-11-28, 1회차, 일지 2026-11-28-1131-admin-login-ticket-13.md. ADR 불필요

사건은 admin-login 13 PR에서 origin/dev(티켓 10·11이 `app/runs`와 `app/runs/[runId]` 화면을 걷었다)를 합친 커밋이다. 첫 pre-commit의 `web-verify`가 123.4초 만에 `.next/types/validator.ts(69,39)`와 `(78,39)`의 `TS2307: Cannot find module '../../app/runs/[runId]/page.js'`로 빨갰다(출력 파일을 손으로 읽었다). `web/apps/admin/.next`는 `.gitignore:31`이 무시하는 빌드 산출물이라(`git check-ignore -v`로 봤다) 지우고 같은 커밋을 다시 쳐 통과했다. 옛 `.next`가 원인이라는 판단은 오류 경로와 dev가 그 화면을 걷은 사실을 맞춘 것이고, 지우기 전후만 비교했을 뿐 `.next`를 남긴 채 다른 길로 고쳐 보지는 않았다. 같은 가족(합친 뒤 워크트리의 무시되는 상태가 낡아 web-verify가 빨갛다)의 앞선 사건 0504는 원인(Vite 의존성 캐시)과 처방이 달라 이 항목에서 따로 센다.
