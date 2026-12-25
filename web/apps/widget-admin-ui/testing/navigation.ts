// 화면이 코드로 옮겨 간 주소들(`router.push`). 페이지 시험은 앱 라우터 없이 jsdom 에 그려, `next/navigation` 의 `useRouter` 를 setup.ts 가
// 이 기록으로 바꿔 둔다. 시험은 어디로 갔는지를 이 목록으로 본다. 링크를 눌러 가는 이동은 이 목록이 아니라 시험이 문서에 건 감시자로 본다.

export const pushed: string[] = [];

/** 화면이 지금 주소를 갈아 끼워 옮겨 간 주소들(`router.replace`). 뒤로 가도 옛 주소로 돌아가지 않는다. */
export const replaced: string[] = [];
