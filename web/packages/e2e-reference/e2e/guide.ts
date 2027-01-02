// 통합 배포 안내가 문서 검색 서버 안내의 절을 가리키는 꼴을 읽고, 묶음 안의 그 안내에 그 절이 있는지 본다. 순수한 글 처리다.
// 문서 검색 서버 안내는 이 저장소에 없어, 묶음을 지은 시험에서만 볼 수 있다(deploy-package 명세 Testing Decisions "안내 문서").

export interface SectionReference {
  readonly section: number;
  /** 절 번호와 함께 따옴표로 적은 이름. 그 절의 제목이거나 그 안의 소제목이다. 번호만 적었으면 null 이다. */
  readonly name: string | null;
}

// "안내 14절", "안내 17절 "이름"", "안내 14절의 "이름"", "안내 16절(그 안의 "이름")".
const REFERENCE = /문서 검색 서버 안내 (\d+)절(?:(?:\(그 안의 |의 | )"([^"]+)")?/gu;

export function referencedSections(guide: string): readonly SectionReference[] {
  return Array.from(guide.matchAll(REFERENCE), (found) => ({
    section: Number(found[1]),
    name: found[2] ?? null,
  }));
}

/** 절 번호(`## 14. 제목`)마다 그 절의 제목과 소제목. */
function sectionNames(searchGuide: string): ReadonlyMap<number, ReadonlySet<string>> {
  const sections = new Map<number, Set<string>>();
  let current: Set<string> | undefined;
  for (const line of searchGuide.split("\n")) {
    const section = /^## (\d+)\. (.+)$/u.exec(line);
    if (section !== null) {
      current = new Set([plain(section[2] ?? "")]);
      sections.set(Number(section[1]), current);
      continue;
    }
    if (line.startsWith("## ")) {
      current = undefined;
      continue;
    }
    const subheading = /^#{3,4} (.+)$/u.exec(line);
    if (subheading !== null) {
      current?.add(plain(subheading[1] ?? ""));
    }
  }
  return sections;
}

function plain(title: string): string {
  return title.replaceAll("`", "").trim();
}

/** 문서 검색 서버 안내에 없는 참조. 알릴 글로 돌려준다. */
export function missingSections(
  references: readonly SectionReference[],
  searchGuide: string,
): readonly string[] {
  const sections = sectionNames(searchGuide);
  return references
    .filter(({ section, name }) => {
      const names = sections.get(section);
      return names === undefined || (name !== null && !names.has(plain(name)));
    })
    .map(({ section, name }) =>
      name === null ? `${String(section)}절` : `${String(section)}절의 "${name}"`,
    );
}
