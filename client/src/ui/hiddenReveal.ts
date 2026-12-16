import { sfx } from "../audio/sfx";
import { isSoftScreen } from "../settings";

/**
 * 39단계: 히든 캐릭터 해금 연출 (오래된 격투 게임의 숨은 캐릭터 등장 느낌)
 * 쿠구구궁 → 화면 1.5초 흔들림 → 하얀색·금색 번쩍 → 아기 달토끼가 위에서 "드득" 착지 + 먼지
 * → 큰 글씨 → 반짝이 → 선택 화면에 달토끼 칸 (onSlot)
 *
 * - 빨간색은 쓰지 않음. 번쩍임은 두 번, 0.45초 간격 (1초에 3번 넘지 않게)
 * - 부드러운 화면(33단계)이면 흔들림·번쩍임을 약하게
 * - DOM 으로 그려서 직업 선택 창 위에도 같이 보임. 효과음은 모두 코드로 합성 (sfx.rumble/thud/twinkle)
 */
let playing = false;

export function isRevealPlaying(): boolean {
  return playing;
}

export function playHiddenReveal(opts: { cls?: string; names?: string[]; onSlot?: () => void }) {
  if (playing) return;
  if (opts.cls === "boxcat") return playBoxReveal(opts);
  playing = true;
  const soft = isSoftScreen();
  const root = document.createElement("div");
  root.id = "hidden-reveal";
  const flash = document.createElement("div");
  flash.className = "hr-flash";
  const art = document.createElement("img");
  art.className = "hr-art";
  art.src = "assets/hidden/moonbunny_reveal_x4.png";
  art.alt = "아기 달토끼";
  art.draggable = false;
  const title = document.createElement("div");
  title.className = "hr-title";
  title.textContent = "✨ 히든 캐릭터 해금! 아기 달토끼 ✨";
  const sub = document.createElement("div");
  sub.className = "hr-sub";
  const names = (opts.names ?? []).filter(Boolean);
  sub.textContent =
    names.length >= 2 ? `${names[0]} 님 덕분에 모두 숨은 친구를 만났어요!` : names.length === 1 ? `${names[0]} 님이 숨은 친구를 찾았어요!` : "숨은 친구를 찾았어요!";
  root.append(flash, art, title, sub);
  document.body.append(root);

  const at = (ms: number, fn: () => void) => window.setTimeout(fn, ms);
  // 1) 쿠구구궁 + 흔들림 1.5초
  sfx.rumble();
  const shakeCls = soft ? "hr-shake-soft" : "hr-shake";
  document.body.classList.add(shakeCls);
  at(1500, () => document.body.classList.remove(shakeCls));
  // 2) 하얀색 → 금색 번쩍 (0.45초 간격 = 1초에 3번 미만)
  const peak = soft ? 0.3 : 0.85;
  const doFlash = (color: string) => {
    flash.style.transition = "none";
    flash.style.background = color;
    flash.style.opacity = String(peak);
    void flash.offsetWidth;
    flash.style.transition = "opacity 380ms ease-out";
    flash.style.opacity = "0";
  };
  at(1500, () => doFlash("#ffffff"));
  at(1950, () => doFlash("#ffd34d"));
  // 3) 위에서 "드득" 착지 + 먼지
  at(2250, () => art.classList.add("land"));
  at(2670, () => {
    sfx.thud();
    dust(root, art);
    if (!soft) {
      document.body.classList.add("hr-shake-soft");
      at(400, () => document.body.classList.remove("hr-shake-soft"));
    }
  });
  // 4) 큰 글씨 + 반짝이
  at(2950, () => {
    title.classList.add("show");
    sub.classList.add("show");
    sfx.twinkle();
    sparkles(root, 26);
  });
  at(3500, () => sparkles(root, 18));
  // 5) 선택 화면에 달토끼 칸
  at(3300, () => opts.onSlot?.());
  // 끝
  at(5600, () => (root.style.opacity = "0"));
  at(6150, () => {
    root.remove();
    playing = false;
  });
}

function dust(root: HTMLElement, art: HTMLElement) {
  const r = art.getBoundingClientRect();
  const y = r.bottom - 14;
  for (let i = 0; i < 12; i++) {
    const d = document.createElement("span");
    d.className = "hr-dust";
    const left = i < 6;
    const x = left ? r.left + r.width * 0.25 : r.right - r.width * 0.25;
    d.style.left = `${x - 13}px`;
    d.style.top = `${y - 13}px`;
    d.style.setProperty("--dx", `${(left ? -1 : 1) * (40 + Math.random() * 90)}px`);
    d.style.setProperty("--dy", `${-10 - Math.random() * 40}px`);
    root.append(d);
    window.setTimeout(() => d.remove(), 800);
  }
}

/** 반짝이: 금색·하얀색·연보라·하늘색 (빨간색 없음) */
const SPARK_COLORS = ["#fff6c8", "#ffd34d", "#ffffff", "#d8c8ff", "#c8f0ff"];
function sparkles(root: HTMLElement, n: number) {
  const w = window.innerWidth;
  const h = window.innerHeight;
  for (let i = 0; i < n; i++) {
    const s = document.createElement("span");
    s.className = "hr-spark";
    const c = SPARK_COLORS[i % SPARK_COLORS.length];
    s.style.background = c;
    s.style.boxShadow = `0 0 8px ${c}`;
    s.style.left = `${w * (0.2 + Math.random() * 0.6)}px`;
    s.style.top = `${h * (0.25 + Math.random() * 0.5)}px`;
    s.style.animationDelay = `${Math.random() * 300}ms`;
    s.style.setProperty("--dx", `${(Math.random() - 0.5) * 160}px`);
    s.style.setProperty("--dy", `${-30 - Math.random() * 90}px`);
    root.append(s);
    window.setTimeout(() => s.remove(), 1700);
  }
}

/** 누가 찾았는지 한 줄 */
function finderLine(names?: string[]): string {
  const n = (names ?? []).filter(Boolean);
  return n.length >= 2 ? `${n[0]} 님 덕분에 모두 숨은 친구를 만났어요!` : n.length === 1 ? `${n[0]} 님이 숨은 친구를 찾았어요!` : "숨은 친구를 찾았어요!";
}

/**
 * 41단계: 상자 고양이 해금 연출 — "차원이 열리는" 느낌 (달토끼의 쿠구궁 착지와 다르게)
 * 화면이 종이처럼 살짝 말리며 3D 로 기울어짐 → 가운데 틈이 열림 → 틈에서 상자 고양이(3D 렌더)가 빙글 돌며 떨어져 "툭"
 * → 머리 위 "?" → 큰 글씨 · 작은 글씨 "어? 여기 왜 다 납작해?" → 선택 화면에 칸 (onSlot)
 *
 * - 빨간색 없음 (보라 · 하늘 · 하얀색). 번쩍임은 틈이 열릴 때 한 번뿐 (1초에 2번 이하)
 * - 부드러운 화면이면 기울기 · 번쩍임 약하게. 효과음은 새로 합성 (sfx.dimension · boxLand · huh · twinkle)
 */
function playBoxReveal(opts: { names?: string[]; onSlot?: () => void }) {
  playing = true;
  const soft = isSoftScreen();
  const root = document.createElement("div");
  root.id = "hidden-reveal";
  root.className = "box-reveal";
  const flash = document.createElement("div");
  flash.className = "hr-flash";
  const rift = document.createElement("div");
  rift.className = "br-rift";
  const stage = document.createElement("div");
  stage.className = "br-stage";
  const art = document.createElement("img");
  art.className = "br-art";
  art.src = "assets/hidden/boxcat_reveal_x2.png";
  art.alt = "상자 고양이";
  art.draggable = false;
  const huh = document.createElement("span");
  huh.className = "br-huh";
  huh.textContent = "?";
  stage.append(art, huh);
  const title = document.createElement("div");
  title.className = "hr-title";
  title.textContent = "✨ 히든 캐릭터 해금! 상자 고양이 ✨";
  const sub = document.createElement("div");
  sub.className = "hr-sub";
  sub.textContent = "어? 여기 왜 다 납작해?";
  const by = document.createElement("div");
  by.className = "hr-sub br-by";
  by.textContent = finderLine(opts.names);
  root.append(flash, rift, stage, title, sub, by);
  document.body.append(root);

  const at = (ms: number, fn: () => void) => window.setTimeout(fn, ms);
  // 1) 화면이 종이처럼 말리며 3D 로 기울어짐
  sfx.dimension();
  document.body.classList.add(soft ? "br-curl-soft" : "br-curl");
  // 2) 가운데 틈이 열림 (하얀빛 한 번)
  at(700, () => {
    rift.classList.add("open");
    flash.style.background = "#f4f0ff";
    flash.style.opacity = String(soft ? 0.25 : 0.7);
    void flash.offsetWidth;
    flash.style.transition = "opacity 500ms ease-out";
    flash.style.opacity = "0";
  });
  // 3) 틈에서 빙글 돌며 떨어짐 → "툭"
  at(1250, () => stage.classList.add("fall"));
  at(2150, () => {
    sfx.boxLand();
    stage.classList.add("landed");
    dust(root, art);
  });
  // 4) 머리 위 "?"
  at(2450, () => {
    huh.classList.add("show");
    sfx.huh();
  });
  // 5) 큰 글씨 · 작은 글씨 → 틈이 닫히고 화면이 펴짐
  at(2800, () => {
    title.classList.add("show");
    sub.classList.add("show");
    by.classList.add("show");
    sfx.twinkle(0.7);
    sparkles(root, 20);
    rift.classList.remove("open");
    document.body.classList.remove("br-curl", "br-curl-soft");
  });
  at(3200, () => opts.onSlot?.());
  at(5600, () => (root.style.opacity = "0"));
  at(6150, () => {
    root.remove();
    playing = false;
  });
}
