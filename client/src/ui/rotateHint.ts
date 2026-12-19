// 67단계: 화면 기준은 PC(1920×1080 · 1366×768) · 스팀 덱(1280×800) 같은 가로 화면.
// 세로로 든 폰 · 아이패드는 더 다듬지 않고, 화면 가운데에 "📱 가로로 돌려 주세요" 안내를 띄움.
// - 게임은 멈추지 않음 (안내는 화면 위에 얹힌 창일 뿐)
// - [그래도 계속] 을 누르면 이번에 연 동안(새로고침 전까지)은 다시 안 뜸
// - 가로로 돌리면 저절로 사라짐 · 다시 세로로 들면 (닫지 않았다면) 다시 뜸
// - ?quick=1 (자동 테스트 · 개발용 바로 시작) 이면 뜨지 않음 — 옛 세로 폰 테스트가 가려지지 않게. ?rotate=1 이면 그래도 뜸
// - 🛠 운영자 [나] 탭의 [📱 세로 화면 안내 보기] 로 PC 에서도 바로 볼 수 있음

const DISMISS_KEY = "coop-survival.rotateHintOff";

let el: HTMLDivElement | null = null;
let forced = false;
let enabled = true;

function dismissed(): boolean {
  try {
    return sessionStorage.getItem(DISMISS_KEY) === "1";
  } catch {
    return false;
  }
}

/** 세로 화면인가 (터치 기기만 — PC 창을 좁게 줄인 것은 안내하지 않음) */
export function isPortraitTouch(): boolean {
  const touch = document.body.classList.contains("touch");
  return touch && window.innerHeight > window.innerWidth;
}

function ensure(): HTMLDivElement {
  if (el) return el;
  el = document.createElement("div");
  el.id = "rotate-hint";
  el.hidden = true;
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-label", "가로로 돌려 주세요");
  el.innerHTML = `
    <div class="rh-card">
      <div class="rh-phone" aria-hidden="true">📱</div>
      <b class="rh-title">가로로 돌려 주세요</b>
      <p class="rh-sub">이 게임은 가로 화면에 맞춰 만들었어요.<br>세로로 두면 버튼이 겹칠 수 있어요.</p>
      <button type="button" class="rh-go">그래도 계속</button>
    </div>`;
  el.querySelector(".rh-go")!.addEventListener("click", () => {
    try {
      sessionStorage.setItem(DISMISS_KEY, "1");
    } catch {
      /* 저장소를 못 쓰면 이번 한 번만 닫힘 */
    }
    forced = false;
    update();
  });
  // 안내 위를 눌러도 게임 조작으로 새지 않게 (게임은 뒤에서 그대로 흘러감)
  for (const t of ["pointerdown", "touchstart", "keydown"]) el.addEventListener(t, (e) => e.stopPropagation());
  document.body.append(el);
  return el;
}

function update() {
  const show = forced || (enabled && !dismissed() && isPortraitTouch());
  const box = show ? ensure() : el;
  if (box) box.hidden = !show;
  document.body.classList.toggle("rotate-hint-on", show);
}

/** 운영자 시험 버튼: 기기 방향과 상관없이 바로 보여 줌 ([그래도 계속] 으로 닫힘) */
export function showRotateHintNow() {
  forced = true;
  update();
}

export function setupRotateHint() {
  const q = new URLSearchParams(window.location.search);
  enabled = !q.has("quick") || q.has("rotate");
  update();
  const later = () => window.setTimeout(update, 250); // 돌리는 도중엔 옛 크기를 알려 줄 때가 있어서 조금 뒤에 한 번 더
  window.addEventListener("resize", () => {
    update();
    later();
  });
  window.addEventListener("orientationchange", later);
  screen.orientation?.addEventListener?.("change", later);
}
