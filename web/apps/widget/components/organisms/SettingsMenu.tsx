// 설정 단추와 그 메뉴(화면 디자인 갈래 1의 안 4, widget-login-state 명세 "화면의 뼈대와 덮개"의 설정 단추와 메뉴). 위쪽 띠의
// 테두리 없는 톱니 단추를 누르면 그 아래에 메뉴가 뜨고, 메뉴에 드는 것은 "다크 모드" 스위치 하나다. 스위치를 숨긴 위젯은
// 메뉴가 비므로 이 부품을 그리지 않는다(부르는 쪽이 정한다).
//
// - 단추는 `aria-expanded` 로 열렸는지를 알리고 열렸을 때만 `aria-controls` 로 메뉴를 가리킨다. 메뉴는 이름이 "설정"인 묶음이다.
//   디자인 시스템에 메뉴 부품이 없어 브라우저 기본 요소로 짓고(디자인 `README.md`), 위젯 창 다음의 두 번째 떠 있는 것이라
//   `shadow-float` 를 쓴다(`.claude/rules/web-design.md` 의 그림자 규칙). 메뉴 안의 항목이 스위치 하나라 `role="menu"` 가
//   아니라 열고 닫는 펼침으로 서고, 열려도 포커스는 단추에 남아 Tab 이 메뉴 안의 스위치로 간다.
// - 포커스가 단추로 돌아오며 닫히는 길은 셋이다. 단추를 다시 누른다, 위젯 안의 메뉴 밖을 누른다, Esc 를 누른다. 위젯 안의 메뉴
//   밖을 누를 때는 누른 자리가 포커스를 받을 수 있으면 포커스가 그리로 가고, 받을 수 없는 자리면
//   마우스 누름의 기본 동작이 끝난 뒤 단추로 돌아온다(그 동작이 포커스를 문서로 내려놓기 때문이다). 키로 메뉴 밖으로
//   나가면(Tab) 포커스를 옮기지 않고 메뉴만 닫는다. 페이지 안 방식에서 위젯 밖(사이트 페이지)을 누르면 메뉴만 닫고 포커스를
//   위젯으로 끌어오지 않는다. iframe 방식에서 부모 페이지를 누르면 그 누름이 iframe 문서에 닿지 않아 메뉴가 열린 채 남는다.
//   이 경우는 고치지 않았다(포커스가 iframe 밖으로 나가는 신호 `relatedTarget === null` 이 창 전환에서도 나서 가르려면 재 봐야 한다).
// - 위젯 안의 누름은 문서에서 듣는다. shadow root 안의 위젯(페이지 안 방식)에서는 문서가 보는 대상이 호스트 요소로 바뀌어,
//   대상 대신 `composedPath()` 로 메뉴 안인지 본다.
import { IconButton, Switch } from "@agent-os/ui";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";

export interface ModeSwitch {
  /** 지금 보이는 밝기가 어둡다. 기기의 설정을 따르는 중이면 그 설정이 어두운지다. */
  readonly dark: boolean;
  readonly onChange: (dark: boolean) => void;
}

export function SettingsMenu({ dark, onChange }: ModeSwitch) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) {
      return;
    }
    const closeOnOutsidePress = (event: PointerEvent) => {
      const path = event.composedPath();
      const inside = root.current !== null && path.includes(root.current);
      if (!inside) {
        setOpen(false);
        // 누른 자리가 위젯 밖(페이지 안 방식에서 사이트 페이지의 자리)이면 메뉴만 닫고 포커스는 옮기지 않는다. 위젯의 뿌리
        // (shadow root 나 iframe 문서)가 누른 길에 들었는지로 가른다.
        const widgetRoot = root.current?.getRootNode();
        if (widgetRoot === undefined || !path.includes(widgetRoot)) {
          return;
        }
        // 누른 자리가 포커스를 받는 요소이면 이 뒤의 마우스 누름의 기본 동작이 포커스를 그리로 옮기고, 받지 못하는 자리이면
        // 포커스를 문서로 내려놓는다. 그 기본 동작이 끝난 뒤에 문서에 내려놓였을 때만 단추로 돌린다.
        window.setTimeout(() => {
          const active = document.activeElement;
          if (active === null || active === document.body) {
            button.current?.focus({ preventScroll: true });
          }
        }, 0);
      }
    };
    document.addEventListener("pointerdown", closeOnOutsidePress, true);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsidePress, true);
    };
  }, [open]);

  const onKeyDown = (event: KeyboardEvent) => {
    if (open && event.key === "Escape") {
      event.stopPropagation();
      setOpen(false);
      button.current?.focus();
    }
  };

  return (
    <div
      ref={root}
      className="relative"
      onKeyDown={onKeyDown}
      onBlur={(event) => {
        const next = event.relatedTarget;
        if (open && next instanceof Node && !event.currentTarget.contains(next)) {
          setOpen(false);
        }
      }}
    >
      <IconButton
        ref={button}
        icon="settings"
        label="설정"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => {
          setOpen(!open);
        }}
      />
      {open ? (
        <div
          id={menuId}
          role="group"
          aria-label="설정"
          className="absolute top-full right-0 z-10 mt-3 flex w-max flex-col gap-3 rounded-m border border-border bg-bg-raised p-3 shadow-float"
        >
          <Switch label="다크 모드" checked={dark} onChange={onChange} />
        </div>
      ) : null}
    </div>
  );
}
