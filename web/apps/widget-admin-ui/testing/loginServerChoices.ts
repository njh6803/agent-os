// 사이트 화면과 사이트 등록 화면의 스토리가 나눠 쓰는 "로그인 서버" 칸의 값(portal-login-admin 티켓 11). 주소의 틀은 스토리의 위젯 테스트
// 페이지 주소(`https://visit.example.com`)를 따른다. `lab` 하나만 로그인 서버에서도 함께 로그아웃한다. 생성 타입을 거쳐 적어 계약이 바뀌면
// 컴파일에서 깨진다. 스토리는 브라우저에서 돌아 이 파일은 MSW 나 testing-library 를 import 하지 않는다.
import type { LoginServerChoices } from "../lib/site-form/form";

export const STORY_LOGIN_SERVERS = {
  kind: "ready",
  servers: [
    { name: "corp", logout: "local" },
    { name: "lab", logout: "login_server" },
    { name: "partner", logout: "local" },
  ],
  addresses: {
    accepted_by_sites: true,
    login: "https://visit.example.com/portal/login/{name}",
    login_callback: "https://visit.example.com/portal/login/{name}/callback",
    logout: "https://visit.example.com/portal/logout/{name}",
    logout_done: "https://visit.example.com/portal/logout/{name}/done",
  },
} satisfies LoginServerChoices;
