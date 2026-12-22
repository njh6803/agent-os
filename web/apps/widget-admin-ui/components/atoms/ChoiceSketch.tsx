// 작은 그림 고르기 카드 위의 회색 도식 그림(portal-admin 티켓 07, 명세 "예시 질문의 모양을 고르는 칸", 시작 프롬프트 "작은 그림 고르기").
// 위젯 상자를 줄여 위쪽 띠, 대화, 입력 자리를 회색 면과 선으로만 그리고, 그 모양이 놓이는 자리를 한 단계 진한 회색으로 칠한다. 그림은
// 꾸밈이라 화면 읽기 프로그램에서 숨기고(카드의 이름과 설명이 뜻을 말한다), 색은 회색 계열 쓰임새 토큰뿐이다.
//
// 모양 열둘은 위젯이 확정한 화면을 보고 그렸다. 예시 질문(`.scratch/widget-login-state/design/README.md`의 "위젯 설정이 더한 화면")과 로그인 전,
// 로그인 시간이 끝남, 고지 전문이다. 칸마다 세 모양이고 그림의 바깥 틀(96×128)과 위쪽 띠, 입력 자리는 같다.

import type { ReactNode } from "react";

/** 그림이 서는 칸. 칸마다 고르는 값 셋이 있다. */
export type SketchKind =
  | "example-list"
  | "example-pills"
  | "example-band"
  | "login-card"
  | "login-input-button"
  | "login-intro-button"
  | "expiry-card"
  | "expiry-overlay"
  | "expiry-banner"
  | "notice-inline"
  | "notice-overlay"
  | "notice-card";

interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** 옅은 선 한 줄(글을 나타낸다). */
function Line({ x, y, width }: { x: number; y: number; width: number }) {
  return <rect x={x} y={y} width={width} height={2} rx={1} className="fill-border" />;
}

/** 칠한 자리. 그 모양이 놓이는 자리라 한 단계 진한 회색이다. */
function Solid({ x, y, width, height }: Box) {
  return <rect x={x} y={y} width={width} height={height} rx={3} className="fill-text-muted" />;
}

/** 테두리만 있는 자리(비어 있는 칸). */
function Outline({ x, y, width, height }: Box) {
  return (
    <rect
      x={x + 0.5}
      y={y + 0.5}
      width={width - 1}
      height={height - 1}
      rx={3}
      className="fill-none stroke-border"
    />
  );
}

/** 모든 그림이 같은 바깥 틀: 위쪽 띠(제목 자리), 위쪽 띠 아래 선, 입력 자리. */
function Frame({
  children,
  input = "outline",
}: {
  children: ReactNode;
  input?: "outline" | "solid";
}) {
  return (
    <svg viewBox="0 0 96 128" width="96" height="128" aria-hidden="true" focusable="false">
      <rect
        x={0.5}
        y={0.5}
        width={95}
        height={127}
        rx={6}
        className="fill-bg-raised stroke-border"
      />
      <Line x={8} y={8} width={34} />
      <rect x={0.5} y={18} width={95} height={0.5} className="fill-border" />
      {input === "solid" ? (
        <Solid x={8} y={104} width={80} height={16} />
      ) : (
        <Outline x={8} y={104} width={80} height={16} />
      )}
      {children}
    </svg>
  );
}

/** 첫 화면 안내의 글 두 줄. */
function Intro({ y = 30 }: { y?: number }) {
  return (
    <>
      <Line x={20} y={y} width={56} />
      <Line x={28} y={y + 6} width={40} />
    </>
  );
}

const SKETCHES = {
  // 예시 질문의 모양: 세로 목록, 감기는 알약, 입력창 위 띠.
  "example-list": (
    <Frame>
      <Intro />
      <Solid x={14} y={50} width={68} height={10} />
      <Solid x={14} y={64} width={68} height={10} />
      <Solid x={14} y={78} width={68} height={10} />
    </Frame>
  ),
  "example-pills": (
    <Frame>
      <Intro />
      <rect x={10} y={52} width={34} height={9} rx={4.5} className="fill-text-muted" />
      <rect x={48} y={52} width={38} height={9} rx={4.5} className="fill-text-muted" />
      <rect x={10} y={66} width={44} height={9} rx={4.5} className="fill-text-muted" />
      <rect x={58} y={66} width={28} height={9} rx={4.5} className="fill-text-muted" />
    </Frame>
  ),
  "example-band": (
    <Frame>
      <Intro />
      <Solid x={4} y={90} width={88} height={10} />
    </Frame>
  ),
  // 로그인 전의 모양: 대화 안의 카드, 입력창 자리를 단추로, 첫 화면 안내 안의 단추.
  "login-card": (
    <Frame>
      <Intro />
      <Solid x={10} y={54} width={76} height={34} />
    </Frame>
  ),
  "login-input-button": (
    <Frame input="solid">
      <Intro />
    </Frame>
  ),
  "login-intro-button": (
    <Frame>
      <Intro />
      <Solid x={26} y={50} width={44} height={12} />
    </Frame>
  ),
  // 로그인 시간이 끝났을 때 알림의 모양: 대화 안의 카드, 위젯을 덮는 상자, 입력창 위 띠.
  "expiry-card": (
    <Frame>
      <Line x={10} y={26} width={50} />
      <Line x={10} y={32} width={36} />
      <Solid x={10} y={66} width={76} height={26} />
    </Frame>
  ),
  "expiry-overlay": (
    <Frame>
      <Line x={10} y={26} width={50} />
      <Line x={10} y={32} width={36} />
      <rect x={1} y={19} width={94} height={107} rx={5} className="fill-bg-active" />
      <Solid x={16} y={46} width={64} height={36} />
    </Frame>
  ),
  "expiry-banner": (
    <Frame>
      <Line x={10} y={26} width={50} />
      <Line x={10} y={32} width={36} />
      <Solid x={4} y={90} width={88} height={10} />
    </Frame>
  ),
  // 고지 전문을 보이는 법: 고지 줄 안에서 펼침, 위젯을 덮는 상자, 대화 안의 카드.
  "notice-inline": (
    <Frame>
      <Intro />
      <Solid x={8} y={74} width={80} height={24} />
      <Line x={12} y={80} width={60} />
      <rect x={12} y={86} width={52} height={2} rx={1} className="fill-bg-raised" />
    </Frame>
  ),
  "notice-overlay": (
    <Frame>
      <Intro />
      <rect x={1} y={19} width={94} height={107} rx={5} className="fill-bg-active" />
      <Solid x={14} y={40} width={68} height={50} />
    </Frame>
  ),
  "notice-card": (
    <Frame>
      <Intro />
      <Solid x={10} y={50} width={76} height={42} />
    </Frame>
  ),
} satisfies Record<SketchKind, ReactNode>;

export function ChoiceSketch({ kind }: { readonly kind: SketchKind }) {
  return SKETCHES[kind];
}
