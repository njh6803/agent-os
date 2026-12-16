// 로그인 확인 클라이언트의 타입 시험. 실행하지 않고 컴파일만 한다(`@ts-expect-error` 는 이 파일에서만 쓴다).

import { expectTypeOf } from "vitest";
import type { LoginClient, LoginPaths } from "./login";

// 로그인 확인 클라이언트는 "지금 누구인지"와 "갱신" 둘만 안다. 서버가 Agent OS 에 부르는 경로가 둘뿐이라는 것을 타입이 막는다.
expectTypeOf<keyof LoginPaths>().toEqualTypeOf<"/auth/me" | "/auth/refresh">();

declare const 로그인: LoginClient;

export async function 로그인_확인_클라이언트로_로그인_경로를_부르면_컴파일이_실패한다(): Promise<void> {
  await 로그인.GET("/auth/me");
  await 로그인.POST("/auth/refresh");
  // @ts-expect-error: 로그인 확인 클라이언트는 로그인 경로를 모른다. 서버는 비밀번호를 받지 않는다
  await 로그인.POST("/auth/login", { body: { name: "kim", password: "pw" } });
  // @ts-expect-error: 관리 경로도 모른다
  await 로그인.GET("/plugins");
}
