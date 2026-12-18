// 고지 전문의 처음 값에 든 날 수는 공유 패키지(`@agent-os/portal-policy`)의 수에서 온다(portal-admin 티켓 09). 그 수를 이 파일 안에서만
// 다른 수로 바꿔, 30을 글자로 박은 구현이 지나지 못하게 한다. 30을 그대로 견주면 박은 구현도 지난다.

import { describe, expect, test, vi } from "vitest";
import { siteFixture } from "../../testing/site";
import { newSiteForm } from "./new-site";
import { initialNewState, initialState, reduce } from "./state";

vi.mock("@agent-os/portal-policy", async (importOriginal) => {
  const original = await importOriginal<typeof import("@agent-os/portal-policy")>();
  return { ...original, COOKIE_LIFETIME_DAYS: 45 };
});

describe("고지 전문의 처음 값은", () => {
  test("등록 화면에서 공유 패키지의 날 수를 따른다", () => {
    const notice = newSiteForm().notice_full;

    expect(notice).toContain("마지막으로 질문한 뒤 45일 동안 남습니다.");
    expect(notice).not.toContain("30일");
  });

  test("담기를 켤 때 비어 있던 고지 전문에도 같은 날 수로 들어간다", () => {
    const state = initialState(siteFixture({ portal_enabled: false, notice_full: "" }));

    const turnedOn = reduce(state, { type: "edit", patch: { portal_enabled: true } });

    expect(turnedOn.form.notice_full).toContain("마지막으로 질문한 뒤 45일 동안 남습니다.");
  });

  test("등록 화면의 처음 상태가 그 값을 든다", () => {
    expect(initialNewState().form.notice_full).toContain("45일");
  });
});
