// 정보 탭 칸 이름에 맞는 선 그림 (2026-12-31 덕주 결정). 칸 이름은 진행용 파일마다 달라 낱말로 고르고, 없으면 쪽지 그림을 쓴다.
// 글자색으로 칠할 수 있게 그림이 아니라 CSS mask(--si)로 쓴다. 앱 안에 있어 인터넷이 없어도 보인다.

const ICONS = [
  [/비상|긴급|연락처/, '<path d="M6 3h3l1.5 4.5-2 1.5a12 12 0 0 0 6 6l1.5-2 4.5 1.5v3a2 2 0 0 1-2 2A15.5 15.5 0 0 1 4 5a2 2 0 0 1 2-2z"/>'],
  [/숙소|호텔/, '<path d="M3 19V6M3 15h18v4M21 15v-3a3 3 0 0 0-3-3h-7v6"/><circle cx="7" cy="11" r="2"/>'],
  [/스탬프/, '<path d="M9 13c.5-2-1-3.5-1-5.5a4 4 0 0 1 8 0c0 2-1.5 3.5-1 5.5h2.5a2 2 0 0 1 2 2v2h-15v-2a2 2 0 0 1 2-2zM5 20.5h14"/>'],
  [/예약 일정|일정/, '<rect x="4" y="5" width="16" height="15" rx="2.5"/><path d="M4 10h16M8.5 3v4M15.5 3v4M9 15l2 2 4-4"/>'],
  [/예매|예약|입장권/, '<path d="M3 7h18v3.5a1.5 1.5 0 0 0 0 3V17H3v-3.5a1.5 1.5 0 0 0 0-3z"/><path d="M14.5 8.5v7"/>'],
  [/Suica|교통카드|카드/, '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3 10h18M7 15h4"/>'],
  [/돈|결제|비용|환전/, '<rect x="3" y="6" width="18" height="12" rx="2.5"/><circle cx="12" cy="12" r="2.6"/>'],
  [/날씨/, '<circle cx="9" cy="9" r="3.5"/><path d="M9 2.5v1M2.5 9h1M4.4 4.4l.7.7M13.6 4.4l-.7.7M10 19h7.5a3.5 3.5 0 0 0 0-7 5 5 0 0 0-9 2A2.6 2.6 0 0 0 10 19z"/>'],
  [/공항|비행/, '<path d="M10.5 21l1.5-7 5-5a1.8 1.8 0 0 0-2.5-2.5l-5 5-7 1.5-1 1 5.5 2 2 5.5z"/>'],
  [/수하물|짐/, '<rect x="5" y="8" width="14" height="12" rx="2.5"/><path d="M9 8V4h6v4M9.5 12v4M14.5 12v4"/>'],
  [/준비물|챙길/, '<path d="M4 6l1.5 1.5L8 5M4 12l1.5 1.5L8 11M4 18l1.5 1.5L8 17M12 6.5h8M12 12.5h8M12 18.5h8"/>'],
  [/교통|버스|열차/, '<rect x="4.5" y="3.5" width="15" height="14" rx="2.5"/><path d="M4.5 11h15M7.5 20.5v-3M16.5 20.5v-3M8 14.3h.5M15.5 14.3h.5"/>'],
  [/지킬|주의|안전/, '<path d="M12 3l7.5 3v5.5c0 4.5-3 7.5-7.5 9.5-4.5-2-7.5-5-7.5-9.5V6z"/><path d="M9 12l2 2 4-4"/>'],
  [/화장실/, '<path d="M12 3c3.5 4.5 6 7.5 6 11a6 6 0 0 1-12 0c0-3.5 2.5-6.5 6-11z"/>'],
  [/길|코스/, '<circle cx="6" cy="18.5" r="2"/><circle cx="18" cy="5.5" r="2"/><path d="M8 18.5h8a3.2 3.2 0 0 0 0-6.5H8a3.2 3.2 0 0 1 0-6.5h8"/>'],
  [/생활|편의점/, '<path d="M6 8h12l-1 12H7zM9 8a3 3 0 0 1 6 0"/>'],
];
const NOTE = '<path d="M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6"/>';

/** 칸 이름 → 그림 (SVG 안쪽 글). 괄호 속 설명은 보지 않는다. */
export function infoIcon(title) {
  const name = title.replace(/\s*\(.*$/, '');
  return ICONS.find(([re]) => re.test(name))?.[1] ?? NOTE;
}

/** 그 그림의 CSS 값: style="--si: url(…)" */
export function infoIconStyle(title) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${infoIcon(title)}</svg>`;
  return `--si: url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}
