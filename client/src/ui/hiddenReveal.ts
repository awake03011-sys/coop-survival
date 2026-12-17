import { sfx } from "../audio/sfx";
import { portraitUrl } from "../assets/sprites";
import { isSoftScreen } from "../settings";
import { FOX_LINES } from "../../../shared/src/data/gentfox";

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
  if (opts.cls === "painter") return playPainterReveal(opts);
  if (opts.cls === "gentfox") return playFoxReveal(opts);
  playing = true;
  const soft = isSoftScreen();
  const root = document.createElement("div");
  root.id = "hidden-reveal";
  const flash = document.createElement("div");
  flash.className = "hr-flash";
  const art = document.createElement("img");
  art.className = "hr-art hr-portrait";
  art.src = portraitUrl("moonbunny"); // 47단계: 새 그림 (부드럽게)
  art.alt = "아기 달토끼";
  art.draggable = false;
  const title = document.createElement("div");
  title.className = "hr-title";
  title.textContent = "✨ 히든 캐릭터 해금! 아기 달토끼 ✨";
  const sub = document.createElement("div");
  sub.className = "hr-sub";
  const names = (opts.names ?? []).filter(Boolean);
  sub.textContent =
    names.length >= 2 ? `${names[0]} 님 덕분에 모두 숨은 친구를 만났어요!` : names.length === 1 ? `🏆 업적 달성! ${names[0]} 님이 숨은 친구를 만났어요` : "숨은 친구를 찾았어요!";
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
  return n.length >= 2 ? `${n[0]} 님 덕분에 모두 숨은 친구를 만났어요!` : n.length === 1 ? `🏆 업적 달성! ${n[0]} 님이 숨은 친구를 만났어요` : "숨은 친구를 찾았어요!";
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

/**
 * 42단계: 숨은 화가 해금 연출 "숨은 관리자 모드"
 * 화면 위쪽 작은 글씨 "관리자 모드…" 가 타자기처럼 쳐짐 → 무지개 붓 자국이 화면을 크게 쓱 가로지름
 * → 가운데에 화가(painter_reveal.png)가 붓을 들고 등장 → "✨ 히든 캐릭터 해금! 숨은 화가 ✨" → 선택 화면에 칸 (onSlot)
 *
 * - 빨간색 없음 (붓 자국은 노랑 · 연두 · 하늘 · 보라 · 분홍). 번쩍임은 붓이 지나간 뒤 한 번뿐 (1초에 2번 이하)
 * - 부드러운 화면이면 번쩍임 · 붓 흔들림을 약하게. 효과음은 새로 합성 (sfx.typeKey · rainbowSweep · twinkle)
 */
function playPainterReveal(opts: { names?: string[]; onSlot?: () => void }) {
  playing = true;
  const soft = isSoftScreen();
  // 설정 창은 닫고 (직업 선택 창 위에서 연출이 보이게)
  const settings = document.getElementById("settings-modal");
  if (settings) settings.hidden = true;
  const root = document.createElement("div");
  root.id = "hidden-reveal";
  root.className = "painter-reveal";
  if (soft) root.classList.add("soft");
  const flash = document.createElement("div");
  flash.className = "hr-flash";
  const type = document.createElement("div");
  type.className = "pr-type";
  const typed = document.createElement("span");
  const caret = document.createElement("i");
  caret.className = "pr-caret";
  type.append(typed, caret);
  const sweep = document.createElement("div");
  sweep.className = "pr-sweep";
  const stroke = document.createElement("img");
  stroke.src = "assets/hidden/brush_stroke.png";
  stroke.alt = "";
  stroke.draggable = false;
  sweep.append(stroke);
  const stage = document.createElement("div");
  stage.className = "pr-stage";
  const art = document.createElement("img");
  art.className = "pr-art";
  art.src = "assets/hidden/painter_reveal.png";
  art.alt = "숨은 화가";
  art.draggable = false;
  stage.append(art);
  const title = document.createElement("div");
  title.className = "hr-title";
  title.textContent = "✨ 히든 캐릭터 해금! 숨은 화가 ✨";
  const by = document.createElement("div");
  by.className = "hr-sub";
  by.textContent = finderLine(opts.names);
  root.append(flash, type, sweep, stage, title, by);
  document.body.append(root);

  const at = (ms: number, fn: () => void) => window.setTimeout(fn, ms);
  // 1) "관리자 모드…" 타자기
  const text = "관리자 모드…";
  [...text].forEach((ch, i) =>
    at(120 + i * 115, () => {
      typed.textContent += ch;
      sfx.typeKey(0.8);
    }),
  );
  // 2) 무지개 붓 자국이 화면을 크게 쓱 (왼쪽 → 오른쪽으로 칠해짐)
  at(1250, () => {
    sweep.classList.add("go");
    sfx.rainbowSweep();
  });
  // 붓이 지나간 뒤 부드러운 빛 한 번 (흰 보라)
  at(2000, () => {
    flash.style.background = "#f8f0ff";
    flash.style.opacity = String(soft ? 0.18 : 0.55);
    void flash.offsetWidth;
    flash.style.transition = "opacity 520ms ease-out";
    flash.style.opacity = "0";
  });
  // 3) 화가가 붓을 들고 등장
  at(2150, () => {
    stage.classList.add("in");
    type.classList.add("done");
  });
  // 4) 큰 글씨 · 찾은 사람
  at(2850, () => {
    title.classList.add("show");
    by.classList.add("show");
    sfx.twinkle(0.7);
    sparkles(root, 22);
    sweep.classList.add("fade");
  });
  at(3250, () => opts.onSlot?.());
  at(5800, () => (root.style.opacity = "0"));
  at(6350, () => {
    root.remove();
    playing = false;
  });
}

/**
 * 43단계: 여우신사 해금 연출
 * 직업 선택 창 구석의 여우신사가 "흠~ 자네, 나와 함께 가겠나?" → 또각또각 걸어 나와 화면 가운데로
 * → 나비넥타이를 고치며 반짝 → 큰 그림 + "✨ 히든 캐릭터 해금! 여우신사 ✨" · "흠~ 잘 부탁하네" → 선택 화면에 칸 (onSlot)
 *
 * - 빨간색 없음 (금색 · 하늘 · 하얀색). 번쩍임은 나비넥타이 반짝 한 번뿐 (1초에 2번 이하)
 * - 부드러운 화면이면 번쩍임 · 통통 걸음을 약하게. 효과음은 새로 합성 (sfx.foxHum · foxStep · tieSparkle · twinkle)
 */
function playFoxReveal(opts: { names?: string[]; onSlot?: () => void }) {
  playing = true;
  const soft = isSoftScreen();
  const settings = document.getElementById("settings-modal");
  if (settings) settings.hidden = true;
  const corner = document.getElementById("class-fox");
  const from = corner && !corner.hidden && corner.getBoundingClientRect().width > 0 ? corner.querySelector(".cf-art")!.getBoundingClientRect() : null;
  const W = window.innerWidth;
  const H = window.innerHeight;
  const size = 64;
  const x0 = from ? from.left : W - size - 12;
  const y0 = from ? from.top : H - size - 12;
  corner?.classList.add("away");

  const root = document.createElement("div");
  root.id = "hidden-reveal";
  root.className = "fox-reveal";
  if (soft) root.classList.add("soft");
  const flash = document.createElement("div");
  flash.className = "hr-flash";
  const walker = document.createElement("div");
  walker.className = "fx-walker";
  walker.style.left = `${x0}px`;
  walker.style.top = `${y0}px`;
  const body = document.createElement("div");
  body.className = "fx-body";
  walker.append(body);
  const bubble = document.createElement("div");
  bubble.className = "fx-bubble";
  bubble.textContent = FOX_LINES.invite;
  walker.append(bubble);
  const stage = document.createElement("div");
  stage.className = "fx-stage";
  const art = document.createElement("img");
  art.className = "fx-art";
  art.src = "assets/hidden/gentfox_reveal_x2.png";
  art.alt = "여우신사";
  art.draggable = false;
  stage.append(art);
  const title = document.createElement("div");
  title.className = "hr-title";
  title.textContent = "✨ 히든 캐릭터 해금! 여우신사 ✨";
  const sub = document.createElement("div");
  sub.className = "hr-sub fx-thanks";
  sub.textContent = FOX_LINES.thanks;
  const by = document.createElement("div");
  by.className = "hr-sub";
  by.textContent = finderLine(opts.names);
  root.append(flash, walker, stage, title, sub, by);
  document.body.append(root);

  const at = (ms: number, fn: () => void) => window.setTimeout(fn, ms);
  // 1) 구석에서 "흠~ 자네, 나와 함께 가겠나?"
  at(60, () => {
    bubble.classList.add("show");
    sfx.foxHum(0.9);
  });
  // 2) 또각또각 걸어 나와 화면 가운데로
  const cx = W / 2 - size / 2;
  const cy = H * 0.42 - size / 2;
  at(1500, () => {
    bubble.classList.remove("show");
    walker.classList.add("walk");
    walker.style.left = `${cx}px`;
    walker.style.top = `${cy}px`;
  });
  for (let i = 0; i < 6; i++) at(1560 + i * 270, () => sfx.foxStep(0.8));
  // 3) 가운데에서 크게 → 나비넥타이를 고치며 반짝 (번쩍임 한 번)
  at(3200, () => {
    walker.classList.remove("walk");
    walker.classList.add("big");
  });
  at(3650, () => {
    body.classList.add("tie");
    walker.classList.add("shine");
    sfx.tieSparkle();
    flash.style.background = "#fff8dc";
    flash.style.opacity = String(soft ? 0.18 : 0.5);
    void flash.offsetWidth;
    flash.style.transition = "opacity 520ms ease-out";
    flash.style.opacity = "0";
  });
  // 4) 큰 그림 + 큰 글씨 · "흠~ 잘 부탁하네"
  at(4400, () => {
    walker.classList.add("gone");
    stage.classList.add("in");
    title.classList.add("show");
    sub.classList.add("show");
    by.classList.add("show");
    sfx.twinkle(0.7);
    sparkles(root, 20);
  });
  at(4800, () => opts.onSlot?.());
  at(7300, () => (root.style.opacity = "0"));
  at(7850, () => {
    root.remove();
    corner?.classList.remove("away");
    playing = false;
  });
}
