// 등록 화면의 고지 전문에 든 날 수는 공유 패키지(`@agent-os/portal-policy`)의 수에서 온다(portal-admin 티켓 09). 그 수를 이 파일 안에서만
// 다른 수로 바꿔, 화면에 선 글이 바뀐 수를 따르는지 본다. 30을 그대로 견주면 30을 글자로 박은 구현도 지나기 때문이다.

import { screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import { openNewSite } from "../../testing/newSitePage";

vi.mock("@agent-os/portal-policy", async (importOriginal) => {
  const original = await importOriginal<typeof import("@agent-os/portal-policy")>();
  return { ...original, COOKIE_LIFETIME_DAYS: 45 };
});

describe("등록 화면의 고지 전문은", () => {
  test("공유 패키지의 날 수를 따른다", async () => {
    const user = await openNewSite();

    await user.click(screen.getByRole("tab", { name: /^고지/ }));

    const full = screen.getByRole("textbox", { name: /^고지 전문/ });
    expect(full).toHaveProperty(
      "value",
      expect.stringContaining("마지막으로 질문한 뒤 45일 동안 남습니다."),
    );
    expect(full).not.toHaveProperty("value", expect.stringContaining("30일"));
  });
});
