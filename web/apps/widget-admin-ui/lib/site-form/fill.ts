// 로그인 서버를 고르면 "로그인과 로그아웃" 탭의 로그인 주소와 로그아웃 주소를 채우고 비우는 규칙, 그것을 알리는 글, 주소가 고른 것과
// 맞지 않을 때의 글(portal-login-admin 티켓 11, 명세 "로그인 주소와 로그아웃 주소를 저절로 채운다"). 채우는 규칙은 화면에만 있고 서버는
// 모른다. 모두 순수 함수다. 시험은 화면 부품(`SitePage.login-fill.test.tsx`)에서 본다.
//
// 지금 쓰는 로그인 서버는 "로그인 서버" 칸이 보일 때 고른 이름이고 칸이 없으면 없다. 그 값이 바뀌는 고침에서만 채우거나 비운다. 고르기,
// "익명"이나 담지 않음으로 바꾸기, 저장하지 않고 되돌아오기가 모두 이 값의 바뀜이다. 주소는 주소의 틀에 이름을 넣은 것이라, 지금 목록에
// 없는 이름(그사이 지워졌거나 이름이 바뀐 것)도 채웠던 것을 알아본다.

import { hasLoginServerField, type LoginServerChoices, type SiteForm } from "./form";

/** 알리는 글이 서는 자리. 방금 바꾼 칸 아래다. 로그인 서버 칸이 사라지는 바꿈이면 신원 확인 방식의 묶음이나 담는다의 체크박스다. */
export type FillPlace = "login_server" | "assurance" | "portal_enabled";

export interface FillNote {
  readonly place: FillPlace;
  readonly text: string;
}

export interface Fill {
  /** 고침에 함께 더할 칸. 건드릴 것이 없으면 비어 있다. */
  readonly patch: Partial<SiteForm>;
  /**
   * 새 알리는 글. null 이면 앞의 글이 남는다. 채우지 못하는 때에 쓰던 항목을 내려놓아 직접 지우라고 알리는 고침은, 건드린 칸이 없어도
   * 글이 있다.
   */
  readonly note: FillNote | null;
}

const NOTHING: Fill = { patch: {}, note: null };

const BOTH_FILLED = '"로그인과 로그아웃" 탭의 로그인 주소와 로그아웃 주소를 채웠다.';
const CLEARED = '"로그인과 로그아웃" 탭에서 화면이 채웠던 주소를 비웠다.';
const KEPT =
  '로그인 주소와 로그아웃 주소를 그대로 뒀다. 이 사이트에서 로그인을 받지 않으려면 "로그인과 로그아웃" 탭에서 두 주소를 직접 지운다.';
const WRONG_LOGIN =
  "로그인 주소가 이 로그인 서버의 주소와 다르다. 위젯의 로그인 단추가 다른 곳을 연다.";
const WRONG_METHOD =
  '이 로그인 서버는 로그인 서버에서도 함께 로그아웃한다. "로그아웃을 부르는 방법"을 "새 창으로 열기"로 골라야 그렇게 된다.';

const onlyFilled = (label: string) =>
  `"로그인과 로그아웃" 탭의 ${label}를 채웠다. 다른 주소는 적어 둔 값 그대로다.`;

/** 지금 쓰는 로그인 서버의 이름. 칸이 보이지 않으면 골라 둔 것이 있어도 없다. */
function serverInUse(form: SiteForm): string | null {
  return hasLoginServerField(form) ? form.login_server : null;
}

/** 항목 이름의 두 주소. 주소의 틀이 없거나 사이트가 그 주소를 받지 않으면 null 이다(채우지도 비우지도 않는다). */
function addressesOf(
  choices: LoginServerChoices,
  name: string,
): { readonly login: string; readonly logout: string } | null {
  if (choices.kind !== "ready" || choices.addresses === null) {
    return null;
  }
  const { login, logout, accepted_by_sites: accepted } = choices.addresses;
  return accepted
    ? { login: login.replace("{name}", name), logout: logout.replace("{name}", name) }
    : null;
}

/** 로그아웃 주소를 채울 때 맞추는 부르는 방법. 목록에 없는 항목은 알 수 없어 맞추지 않는다. */
function logoutMethodOf(
  choices: LoginServerChoices,
  name: string,
): SiteForm["logout_method"] | null {
  if (choices.kind !== "ready") {
    return null;
  }
  const found = choices.servers.find((server) => server.name === name);
  if (found === undefined) {
    return null;
  }
  return found.logout === "login_server" ? "new_window" : "background";
}

function placeOf(patch: Partial<SiteForm>, after: SiteForm): FillPlace {
  if (hasLoginServerField(after)) {
    return "login_server";
  }
  return patch.portal_enabled === false ? "portal_enabled" : "assurance";
}

/** 비어 있거나 앞서 쓰던 항목의 주소와 글자가 같은 칸만 새 값(`next`)이 된다. 바꿀 것이 없으면 undefined 다. */
function newAddress(value: string, previous: string | null, next: string): string | undefined {
  const free = value === "" || value === previous;
  return free && value !== next ? next : undefined;
}

/** 고침 한 번(`patch`)이 쓰는 로그인 서버를 바꾸면, 두 주소에 더할 칸과 알릴 글. */
export function fillFor(
  before: SiteForm,
  patch: Partial<SiteForm>,
  choices: LoginServerChoices,
): Fill {
  const after = { ...before, ...patch };
  const previous = serverInUse(before);
  const next = serverInUse(after);
  if (previous === next) {
    return NOTHING;
  }
  const place = placeOf(patch, after);
  const name = next ?? previous;
  if (name === null || addressesOf(choices, name) === null) {
    // 채우지 못하면 건드리지 않는다. 쓰던 항목을 내려놓는데 주소가 남아 있으면 직접 지우라고 알린다.
    const written = after.login_url !== "" || after.logout_url !== "";
    return next === null && written ? { patch: {}, note: { place, text: KEPT } } : NOTHING;
  }
  const old = previous === null ? null : addressesOf(choices, previous);
  const nowAt = next === null ? null : addressesOf(choices, next);
  const login = newAddress(after.login_url, old?.login ?? null, nowAt?.login ?? "");
  const logout = newAddress(after.logout_url, old?.logout ?? null, nowAt?.logout ?? "");
  if (login === undefined && logout === undefined) {
    return NOTHING;
  }
  const method = next === null || logout === undefined ? null : logoutMethodOf(choices, next);
  const addresses: Partial<SiteForm> = {
    ...(login === undefined ? {} : { login_url: login }),
    ...(logout === undefined ? {} : { logout_url: logout }),
  };
  return {
    patch: { ...addresses, ...(method === null ? {} : { logout_method: method }) },
    note: { place, text: noteText(next, addresses) },
  };
}

/** 고친 것을 알리는 글. `addresses`에는 이번에 건드린 주소만 든다. */
function noteText(next: string | null, addresses: Partial<SiteForm>): string {
  if (next === null) {
    return CLEARED;
  }
  if (addresses.login_url !== undefined && addresses.logout_url !== undefined) {
    return BOTH_FILLED;
  }
  return onlyFilled(addresses.login_url !== undefined ? "로그인 주소" : "로그아웃 주소");
}

/**
 * 주소가 지금 쓰는 로그인 서버와 맞지 않을 때의 글. 채우지 못하는 때에는 세우지 않는다. 로그인 주소는 비어 있어도 다른 것이고, 로그아웃
 * 방법은 그 항목의 로그아웃 주소를 적었는데 항목이 함께 로그아웃하며 "창 없이 부르기"일 때만 말한다.
 */
export function mismatchesOf(form: SiteForm, choices: LoginServerChoices): readonly string[] {
  const name = serverInUse(form);
  const addresses = name === null ? null : addressesOf(choices, name);
  if (name === null || addresses === null) {
    return [];
  }
  const together = logoutMethodOf(choices, name) === "new_window";
  return [
    ...(form.login_url === addresses.login ? [] : [WRONG_LOGIN]),
    ...(together && form.logout_url === addresses.logout && form.logout_method === "background"
      ? [WRONG_METHOD]
      : []),
  ];
}
