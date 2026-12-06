/**
 * VECTOR HORIZON - HUD / menu overlay
 *
 * The original app used a React + Tailwind HUD. This is the same information
 * and flow (title stage select, reticle, boss bar, pause, results, control dock)
 * rebuilt with plain DOM so the game can be mounted as a normal WFS game.
 */

export const HUD_CSS = `
.vh-root {
  --accent: #00f0ff;
  --secondary: #ff2a85;
  --panel: rgba(5, 6, 22, .84);
  --panel-strong: rgba(4, 5, 18, .94);
  --line: rgba(170, 226, 255, .18);
  --line-soft: rgba(170, 226, 255, .09);
  --text: #eaf9ff;
  --muted: #8ca6ba;
  --font: "Bahnschrift", "DIN Alternate", "Segoe UI", "Yu Gothic UI", "Meiryo", "Noto Sans JP", sans-serif;
  --mono: "Cascadia Mono", "Consolas", "SFMono-Regular", "Menlo", monospace;
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: #05030e;
  color: var(--text);
  font-family: var(--font);
  -webkit-font-smoothing: antialiased;
  user-select: none;
  outline: none;
}
.vh-root *, .vh-root *::before, .vh-root *::after { box-sizing: border-box; }
.vh-root [hidden] { display: none !important; }
.vh-canvas { position: absolute; inset: 0; outline: none; }
.vh-canvas canvas { display: block; width: 100%; height: 100%; }
.vh-scan {
  position: absolute; inset: 0; z-index: 1; pointer-events: none;
  background: repeating-linear-gradient(to bottom, rgba(0,0,0,.16) 0 1px, transparent 1px 3px);
  opacity: .28;
}
.vh-vignette {
  position: absolute; inset: 0; z-index: 1; pointer-events: none;
  box-shadow: inset 0 0 140px rgba(0,0,0,.65);
}
.vh-hud { position: absolute; inset: 0; z-index: 2; pointer-events: none; }

/* ---------- damage / reticle / locks ---------- */
.vh-damage {
  position: absolute; inset: 0; pointer-events: none; opacity: 0;
  box-shadow: inset 0 0 120px 38px rgba(255, 20, 80, .88);
  transition: opacity .07s linear;
}
.vh-reticle {
  position: absolute; width: 54px; height: 54px; margin: -27px 0 0 -27px;
  color: var(--accent); pointer-events: none; will-change: left, top;
  filter: drop-shadow(0 0 5px currentColor);
  transition: color .08s linear;
}
.vh-reticle svg { width: 100%; height: 100%; display: block; transition: transform .1s ease-out; }
.vh-reticle.lock { color: #ffd166; }
.vh-reticle.lock svg { transform: rotate(45deg) scale(1.28); }
.vh-locks { position: absolute; inset: 0; pointer-events: none; }
.vh-lock {
  position: absolute; width: 42px; height: 42px; margin: -21px 0 0 -21px;
  color: #ffd166; filter: drop-shadow(0 0 5px rgba(255, 209, 102, .75));
}
.vh-lock svg { width: 100%; height: 100%; display: block; }
.vh-lock span {
  position: absolute; left: 50%; bottom: -13px; transform: translateX(-50%);
  font: 700 10px/1 var(--mono); color: #ffd166;
}

/* ---------- top bar ---------- */
.vh-top {
  position: absolute; inset: 0 0 auto 0; display: flex; align-items: flex-start;
  justify-content: space-between; gap: 14px; padding: 14px 16px;
}
.vh-panel {
  background: var(--panel); border: 1px solid var(--line); border-radius: 10px;
  padding: 10px 14px; box-shadow: 0 12px 30px rgba(0,0,0,.32);
}
.vh-left { min-width: 250px; }
.vh-kicker { display: flex; align-items: baseline; gap: 7px; color: var(--muted); font-size: 11px; letter-spacing: .06em; }
.vh-kicker b { color: var(--accent); font: 700 11px/1 var(--mono); }
.vh-score { margin-top: 1px; font: 700 27px/1.05 var(--mono); letter-spacing: -.04em; color: #fff; }
.vh-combo { display: flex; align-items: center; gap: 8px; margin-top: 5px; }
.vh-combo-x { font: 700 16px/1 var(--font); color: var(--secondary); }
.vh-combo-bar { width: 56px; height: 4px; background: rgba(255,255,255,.12); overflow: hidden; border-radius: 2px; }
.vh-combo-bar i { display: block; height: 100%; width: 100%; background: var(--secondary); transform-origin: left; }
.vh-progress { margin-top: 9px; }
.vh-progress-head { display: flex; justify-content: space-between; gap: 10px; margin-bottom: 4px; color: var(--muted); font: 600 10px/1 var(--mono); letter-spacing: .04em; }
.vh-bar { height: 5px; background: rgba(255,255,255,.11); overflow: hidden; border-radius: 3px; }
.vh-bar i { display: block; height: 100%; width: 100%; background: var(--accent); transform-origin: left; }
.vh-center { flex: 1; max-width: 470px; display: flex; flex-direction: column; align-items: center; gap: 8px; padding-top: 1px; }
.vh-boss {
  width: 100%; background: rgba(12, 4, 24, .88); border: 1px solid rgba(255, 88, 126, .48);
  border-radius: 10px; padding: 8px 13px; box-shadow: 0 0 26px rgba(255, 40, 100, .12);
}
.vh-boss-head { display: flex; justify-content: space-between; gap: 12px; margin-bottom: 5px; color: #ff9eb6; font: 700 11px/1.2 var(--font); letter-spacing: .08em; }
.vh-boss-head span:last-child { font-family: var(--mono); color: #fff; }
.vh-boss .vh-bar { height: 7px; }
.vh-boss .vh-bar i { background: #ff3d68; box-shadow: 0 0 10px rgba(255, 61, 104, .7); }
.vh-warning {
  background: rgba(5, 6, 22, .9); border: 1px solid rgba(255,255,255,.3); border-radius: 7px;
  padding: 6px 18px; font: 700 12px/1.3 var(--font); letter-spacing: .12em; text-align: center;
  animation: vh-warn 1.1s ease-in-out infinite;
}
@keyframes vh-warn { 50% { border-color: var(--accent); box-shadow: 0 0 18px rgba(0, 240, 255, .18); } }
.vh-right { display: flex; align-items: flex-start; gap: 9px; }
.vh-resources { min-width: 210px; }
.vh-res-row { display: flex; align-items: center; justify-content: space-between; gap: 14px; color: #b9cfdd; font-size: 11px; margin-bottom: 4px; }
.vh-res-row span:last-child { font: 700 12px/1 var(--mono); color: #fff; }
.vh-resources .vh-bar { margin-bottom: 8px; }
.vh-resources .vh-bar:last-child { margin-bottom: 0; }
.vh-energy i { background: #ffc857; }
.vh-buttons {
  display: flex; gap: 6px; background: var(--panel); border: 1px solid var(--line);
  border-radius: 10px; padding: 5px; pointer-events: auto;
}
.vh-icon-btn {
  display: inline-flex; align-items: center; justify-content: center; width: 34px; height: 34px;
  border: 0; border-radius: 7px; background: transparent; color: #dceaf3; cursor: pointer;
  transition: background .15s, color .15s;
}
.vh-icon-btn:hover { background: rgba(255,255,255,.1); color: #fff; }
.vh-icon-btn svg { width: 17px; height: 17px; fill: currentColor; }
.vh-icon-btn.off { color: #718797; }

/* ---------- screens ---------- */
.vh-overlay {
  position: absolute; inset: 0; display: flex; align-items: center; justify-content: center;
  padding: 78px 18px 58px; pointer-events: none;
}
.vh-screen {
  width: min(100%, 960px); max-height: 100%; overflow: auto; pointer-events: auto;
  background: var(--panel-strong); border: 1px solid var(--line); border-radius: 14px;
  box-shadow: 0 26px 80px rgba(0,0,0,.62), 0 0 50px rgba(0, 240, 255, .04);
}
.vh-screen::-webkit-scrollbar { width: 8px; }
.vh-screen::-webkit-scrollbar-thumb { background: rgba(255,255,255,.16); border-radius: 4px; }
.vh-title-screen { padding: 28px 30px 26px; }
.vh-title-top { display: flex; align-items: flex-end; justify-content: space-between; gap: 24px; padding-bottom: 18px; border-bottom: 1px solid var(--line-soft); }
.vh-eyebrow { margin: 0 0 3px; color: var(--accent); font: 600 11px/1.3 var(--mono); letter-spacing: .22em; }
.vh-title {
  margin: 0; font-size: clamp(36px, 6.6vw, 66px); line-height: .92; font-weight: 800; letter-spacing: -.035em;
  background: linear-gradient(100deg, #ffffff 4%, var(--accent) 52%, var(--secondary) 100%);
  -webkit-background-clip: text; background-clip: text; color: transparent;
  filter: drop-shadow(0 0 24px rgba(0, 240, 255, .2));
}
.vh-hi { text-align: right; flex: 0 0 auto; }
.vh-hi-label { color: var(--muted); font-size: 10px; letter-spacing: .14em; }
.vh-hi-value { font: 700 26px/1.05 var(--mono); color: #ffd166; }
.vh-section-title { margin: 18px 0 9px; color: #b6ccda; font-size: 11px; letter-spacing: .1em; }
.vh-stage-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 9px; }
.vh-stage-card {
  position: relative; overflow: hidden; text-align: left; padding: 11px 12px 10px;
  border: 1px solid var(--line-soft); border-radius: 9px; background: rgba(255,255,255,.025);
  color: var(--text); cursor: pointer; transition: border-color .15s, background .15s, transform .15s;
}
.vh-stage-card::before { content: ""; position: absolute; inset: 0 auto 0 0; width: 3px; background: var(--card-accent); opacity: .65; }
.vh-stage-card:hover { background: rgba(255,255,255,.06); border-color: rgba(255,255,255,.23); transform: translateY(-1px); }
.vh-stage-card.active { border-color: var(--card-accent); background: rgba(255,255,255,.08); box-shadow: 0 0 20px rgba(0,0,0,.25), inset 0 0 22px rgba(255,255,255,.025); }
.vh-card-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; color: var(--card-accent); font: 700 10px/1 var(--mono); letter-spacing: .1em; }
.vh-swatch { width: 12px; height: 12px; border-radius: 3px; background: linear-gradient(135deg, var(--card-accent), var(--card-secondary)); box-shadow: 0 0 9px var(--card-accent); }
.vh-card-name { margin-top: 8px; font: 700 14px/1.15 var(--font); letter-spacing: .015em; }
.vh-card-sub { margin-top: 3px; color: var(--muted); font-size: 10px; line-height: 1.35; }
.vh-title-bottom { display: flex; align-items: center; justify-content: space-between; gap: 26px; margin-top: 18px; padding-top: 16px; border-top: 1px solid var(--line-soft); }
.vh-controls { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 5px 26px; color: #b8cedb; font-size: 11px; }
.vh-controls b { color: #fff; font: 600 11px/1.2 var(--mono); }
.vh-controls span { color: var(--muted); }
.vh-primary {
  display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: 46px;
  padding: 0 28px; border: 0; border-radius: 8px; background: var(--accent); color: #041014;
  font: 800 15px/1 var(--font); letter-spacing: .06em; cursor: pointer; white-space: nowrap;
  box-shadow: 0 0 28px rgba(0, 240, 255, .22); transition: transform .12s, filter .12s;
}
.vh-primary:hover { filter: brightness(1.12); }
.vh-primary:active { transform: scale(.97); }
.vh-secondary {
  display: inline-flex; align-items: center; justify-content: center; min-height: 42px; padding: 0 20px;
  border-radius: 8px; border: 1px solid var(--line); background: rgba(255,255,255,.055);
  color: #dcecf5; font: 600 13px/1 var(--font); cursor: pointer; transition: background .15s, border-color .15s;
}
.vh-secondary:hover { background: rgba(255,255,255,.1); border-color: rgba(255,255,255,.28); }
.vh-linklike { border: 0; background: transparent; color: #9db4c5; font: 500 12px/1 var(--font); cursor: pointer; padding: 10px 12px; }
.vh-linklike:hover { color: #fff; }

.vh-pause-screen, .vh-result-screen { width: min(100%, 470px); padding: 26px 26px 22px; text-align: center; }
.vh-screen-kicker { color: var(--accent); font: 600 10px/1.3 var(--mono); letter-spacing: .2em; }
.vh-screen-title { margin: 4px 0 6px; font: 800 30px/1.05 var(--font); letter-spacing: -.01em; color: #fff; }
.vh-screen-sub { margin: 0 0 18px; color: var(--muted); font-size: 12px; }
.vh-menu-stack { display: flex; flex-direction: column; gap: 8px; margin-top: 18px; }
.vh-menu-stack .vh-primary, .vh-menu-stack .vh-secondary { width: 100%; }
.vh-stats { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin: 18px 0 16px; text-align: left; }
.vh-stat { background: rgba(255,255,255,.04); border: 1px solid var(--line-soft); border-radius: 8px; padding: 9px 11px; }
.vh-stat-label { color: var(--muted); font-size: 10px; letter-spacing: .05em; }
.vh-stat-value { margin-top: 2px; font: 700 18px/1.1 var(--mono); color: #fff; }
.vh-result-actions { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; }
.vh-result-actions .vh-primary { min-height: 42px; }
.vh-note { margin: 13px 0 0; color: #7590a5; font-size: 10px; line-height: 1.5; }

/* ---------- bottom dock ---------- */
.vh-dock {
  position: absolute; left: 50%; bottom: 10px; transform: translateX(-50%);
  display: flex; flex-direction: column; align-items: center; pointer-events: auto;
}
.vh-dock-toggle {
  display: inline-flex; align-items: center; gap: 6px; padding: 4px 13px; border: 1px solid var(--line);
  border-bottom: 0; border-radius: 7px 7px 0 0; background: var(--panel); color: #9fb7c7;
  font: 500 10px/1.4 var(--font); cursor: pointer;
}
.vh-dock-toggle:hover { color: #fff; }
.vh-dock-body {
  display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 10px;
  padding: 7px 14px; background: var(--panel); border: 1px solid var(--line); border-radius: 8px;
  color: #a9c0cf; font-size: 10px; box-shadow: 0 8px 22px rgba(0,0,0,.4);
}
.vh-dot { color: rgba(255,255,255,.2); }
.vh-roll {
  border: 1px solid rgba(0, 240, 255, .4); border-radius: 5px; padding: 5px 11px;
  background: rgba(0, 240, 255, .13); color: var(--accent); font: 700 10px/1 var(--font);
  cursor: pointer; transition: background .15s;
}
.vh-roll:hover:not(:disabled) { background: rgba(0, 240, 255, .23); }
.vh-roll:disabled { border-color: var(--line); background: rgba(255,255,255,.04); color: #617585; cursor: default; }

/* ---------- hearts / dialogue / keyboard focus ---------- */
.vh-hearts { display: flex; gap: 3px; margin-top: 6px; font: 700 13px/1 var(--font); color: rgba(255,255,255,.18); }
.vh-hearts i { font-style: normal; }
.vh-hearts i.on { color: #ff4f9a; text-shadow: 0 0 8px rgba(255, 79, 154, .8); }
.vh-root.vh-menu-only .vh-left, .vh-root.vh-menu-only .vh-resources { display: none; }
.vh-root.vh-menu-only .vh-overlay { padding: 16px 18px; }
.vh-dialog {
  position: absolute; left: 50%; bottom: 18px; transform: translateX(-50%); width: min(calc(100% - 28px), 760px);
  display: flex; gap: 14px; align-items: flex-start; padding: 13px 16px 14px; pointer-events: auto; cursor: pointer;
  background: var(--panel-strong); border: 1px solid var(--line); border-radius: 12px;
  box-shadow: 0 18px 50px rgba(0,0,0,.55), 0 0 30px rgba(0, 240, 255, .06);
}
.vh-dialog-face { flex: 0 0 auto; width: 84px; height: 84px; border-radius: 10px; overflow: hidden; border: 1px solid var(--line); background: #0a0c22; }
.vh-dialog-face img { width: 100%; height: 100%; display: block; object-fit: cover; }
.vh-dialog-face.ai { display: flex; align-items: center; justify-content: center; }
.vh-dialog-face.ai span { width: 46px; height: 46px; border-radius: 50%; border: 3px solid var(--accent); box-shadow: 0 0 18px var(--accent), inset 0 0 14px var(--accent); animation: vh-ai 1.6s ease-in-out infinite; }
@keyframes vh-ai { 50% { transform: scale(.82); opacity: .7; } }
.vh-dialog-body { flex: 1; min-width: 0; }
.vh-dialog-name { color: var(--accent); font: 700 12px/1.2 var(--font); letter-spacing: .12em; margin-bottom: 5px; }
.vh-dialog-text { color: #fff; font: 500 15px/1.6 var(--font); min-height: 48px; }
.vh-dialog-next { float: right; color: var(--muted); font-size: 10px; margin-top: 4px; animation: vh-warn 1.1s ease-in-out infinite; }
.vh-result-face { width: 84px; height: 84px; margin: 0 auto 6px; border-radius: 50%; overflow: hidden; border: 2px solid var(--line); background: #0a0c22; }
.vh-result-face img { width: 100%; height: 100%; object-fit: cover; object-position: center 20%; display: block; }
.vh-root .kbd { outline: 2px solid #ffd166; outline-offset: 2px; }

@media (max-width: 820px) {
  .vh-stage-grid { grid-template-columns: 1fr; }
  .vh-title-bottom { flex-direction: column; align-items: stretch; gap: 14px; }
  .vh-primary { width: 100%; }
  .vh-left { min-width: 190px; }
  .vh-resources { min-width: 0; }
  .vh-title-screen { padding: 20px; }
}
@media (max-width: 620px) {
  .vh-right .vh-resources { display: none; }
  .vh-top { padding: 9px; gap: 8px; }
  .vh-panel { padding: 8px 10px; }
  .vh-overlay { padding: 74px 8px 52px; }
  .vh-controls { grid-template-columns: 1fr; }
  .vh-kicker { font-size: 9px; }
  .vh-score { font-size: 22px; }
}
.vh-result-screen.has-face { padding-top: 18px; }
.vh-result-screen.has-face .vh-screen-sub { margin-bottom: 10px; }
.vh-result-screen.has-face .vh-stats { margin: 10px 0 12px; }
@media (max-height: 640px) {
  .vh-result-screen .vh-stat { padding: 6px 10px; }
  .vh-result-screen .vh-stat-value { font-size: 16px; }
  .vh-screen-title { font-size: 26px; }
}
@media (max-height: 560px) {
  .vh-title-screen { padding: 16px 20px; }
  .vh-title { font-size: 34px; }
  .vh-section-title { margin: 10px 0 6px; }
  .vh-title-bottom { margin-top: 10px; padding-top: 10px; }
}
`;

const ICONS = {
  soundOn: '<svg viewBox="0 0 24 24"><path d="M3 9v6h4l5 4V5L7 9H3zm13.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4zm-2.5-9v2.1a7 7 0 0 1 0 13.8V21a9 9 0 0 0 0-18z"/></svg>',
  soundOff: '<svg viewBox="0 0 24 24"><path d="M3 9v6h4l5 4V5L7 9H3zm13.6 3l2.2-2.2-1.4-1.4L15.2 10.6l-2.2-2.2-1.4 1.4 2.2 2.2-2.2 2.2 1.4 1.4 2.2-2.2 2.2 2.2 1.4-1.4-2.2-2.2z"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M8 5l12 7-12 7z"/></svg>',
};

function setText(el, value) {
  const next = String(value);
  if (el.textContent !== next) el.textContent = next;
}

function setScale(el, ratio, axis = 'x') {
  const v = Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 0));
  const t = axis === 'x' ? `scaleX(${v})` : `scaleY(${v})`;
  if (el.dataset.scale !== t) {
    el.dataset.scale = t;
    el.style.transform = t;
  }
}

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[ch]));
}

export function createHud(root, options) {
  const { text, stages, callbacks } = options;

  const el = document.createElement('div');
  el.className = 'vh-hud';
  el.innerHTML = `
    <div class="vh-damage"></div>
    <div class="vh-reticle" hidden>
      <svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2">
        <circle cx="32" cy="32" r="22" stroke-width="1.6" stroke-dasharray="8 6" opacity=".9"></circle>
        <path d="M32 4v10M32 50v10M4 32h10M50 32h10"></path>
        <circle cx="32" cy="32" r="2.2" fill="currentColor" stroke="none"></circle>
      </svg>
    </div>
    <div class="vh-locks"></div>

    <header class="vh-top">
      <section class="vh-panel vh-left">
        <div class="vh-kicker"><b class="vh-stage-no"></b><span class="vh-stage-name"></span></div>
        <div class="vh-score">0</div>
        <div class="vh-hearts" title="${esc(text.hearts)}"><i>♥</i><i>♥</i><i>♥</i><i>♥</i><i>♥</i></div>
        <div class="vh-combo" hidden><span class="vh-combo-x">2x</span><span class="vh-combo-bar"><i></i></span></div>
        <div class="vh-progress">
          <div class="vh-progress-head"><span class="vh-progress-label">${esc(text.progress)}</span><span class="vh-progress-pct">0%</span></div>
          <div class="vh-bar"><i></i></div>
        </div>
      </section>

      <section class="vh-center">
        <div class="vh-boss" hidden>
          <div class="vh-boss-head"><span class="vh-boss-name"></span><span class="vh-boss-pct">100%</span></div>
          <div class="vh-bar"><i></i></div>
        </div>
        <div class="vh-warning" hidden></div>
      </section>

      <section class="vh-right">
        <div class="vh-panel vh-resources" hidden>
          <div class="vh-res-row"><span>${esc(text.shield)}</span><span class="vh-shield-val">100 / 100</span></div>
          <div class="vh-bar vh-shield-bar"><i></i></div>
          <div class="vh-res-row"><span>${esc(text.energy)}</span><span class="vh-energy-val">100%</span></div>
          <div class="vh-bar vh-energy"><i></i></div>
        </div>
        <div class="vh-buttons">
          <button type="button" class="vh-icon-btn" data-vh-act="mute" title="${esc(text.mute)}" aria-label="${esc(text.mute)}"></button>
          <button type="button" class="vh-icon-btn" data-vh-act="pause" title="${esc(text.pauseTitle)}" aria-label="${esc(text.pauseTitle)}" hidden></button>
        </div>
      </section>
    </header>

    <main class="vh-overlay">
      <section class="vh-screen vh-title-screen" data-screen="title" hidden>
        <div class="vh-title-top">
          <div>
            <p class="vh-eyebrow">${esc(text.eyebrow)}</p>
            <h1 class="vh-title">VECTOR HORIZON</h1>
          </div>
          <div class="vh-hi">
            <div class="vh-hi-label">${esc(text.highScore)}</div>
            <div class="vh-hi-value">0</div>
          </div>
        </div>
        <div class="vh-section-title">${esc(text.stageSelect)} <span style="color:var(--muted);font-weight:400">${esc(text.stageSelectHint)}</span></div>
        <div class="vh-stage-grid"></div>
        <div class="vh-title-bottom">
          <div class="vh-controls">
            <div><b>WASD / ↑↓←→</b> <span>${esc(text.ctrlMove)}</span></div>
            <div><b>LMB / SPACE</b> <span>${esc(text.ctrlShot)}</span></div>
            <div><b>RMB / F</b> <span>${esc(text.ctrlLock)}</span></div>
            <div><b>SHIFT / E</b> <span>${esc(text.ctrlRoll)}</span></div>
            <div><b>ESC / P</b> <span>${esc(text.ctrlPause)}</span></div>
            <div><b>MOUSE</b> <span>${esc(text.ctrlAim)}</span></div>
          </div>
          <button type="button" class="vh-primary" data-vh-act="start">${esc(text.start)}</button>
        </div>
      </section>

      <section class="vh-screen vh-pause-screen" data-screen="pause" hidden>
        <div class="vh-screen-kicker">STANDBY</div>
        <h2 class="vh-screen-title">${esc(text.paused)}</h2>
        <p class="vh-screen-sub vh-pause-sub"></p>
        <div class="vh-menu-stack">
          <button type="button" class="vh-primary" data-vh-act="resume">${esc(text.resume)}</button>
          <button type="button" class="vh-secondary" data-vh-act="restart-stage">${esc(text.restartStage)}</button>
          <button type="button" class="vh-linklike" data-vh-act="give-up">${esc(text.giveUp)}</button>
        </div>
      </section>

      <section class="vh-screen vh-result-screen" data-screen="result" hidden>
        <div class="vh-result-face" hidden><img alt=""></div>
        <div class="vh-screen-kicker"></div>
        <h2 class="vh-screen-title"></h2>
        <p class="vh-screen-sub vh-result-sub"></p>
        <div class="vh-stats">
          <div class="vh-stat"><div class="vh-stat-label">${esc(text.score)}</div><div class="vh-stat-value vh-result-score">0</div></div>
          <div class="vh-stat"><div class="vh-stat-label">${esc(text.highScore)}</div><div class="vh-stat-value vh-result-hi">0</div></div>
          <div class="vh-stat"><div class="vh-stat-label">${esc(text.destroyed)}</div><div class="vh-stat-value vh-result-kills">0</div></div>
          <div class="vh-stat"><div class="vh-stat-label">${esc(text.accuracy)}</div><div class="vh-stat-value vh-result-acc">0%</div></div>
        </div>
        <div class="vh-result-actions">
          <button type="button" class="vh-primary" data-vh-act="next">${esc(text.nextStage)}</button>
          <button type="button" class="vh-primary" data-vh-act="continue"></button>
          <button type="button" class="vh-secondary" data-vh-act="give-up">${esc(text.giveUp)}</button>
          <button type="button" class="vh-primary" data-vh-act="retry">${esc(text.retry)}</button>
          <button type="button" class="vh-secondary" data-vh-act="title">${esc(text.backToTitle)}</button>
        </div>
        <p class="vh-note vh-result-note"></p>
      </section>
    </main>

    <section class="vh-dialog" hidden>
      <div class="vh-dialog-face"></div>
      <div class="vh-dialog-body">
        <div class="vh-dialog-name"></div>
        <div class="vh-dialog-text"></div>
        <div class="vh-dialog-next">${esc(text.dialogNext)}</div>
      </div>
    </section>

    <footer class="vh-dock" hidden>
      <button type="button" class="vh-dock-toggle" data-vh-act="dock">${esc(text.dockHide)}</button>
      <div class="vh-dock-body">
        <span><b style="color:#fff">WASD</b> ${esc(text.ctrlMove)}</span><span class="vh-dot">·</span>
        <span><b style="color:#fff">LMB / SPACE</b> ${esc(text.ctrlShot)}</span><span class="vh-dot">·</span>
        <span><b style="color:#fff">RMB / F</b> ${esc(text.ctrlLock)}</span><span class="vh-dot">·</span>
        <button type="button" class="vh-roll" data-vh-act="roll">${esc(text.roll)}</button>
      </div>
    </footer>
  `;
  root.appendChild(el);

  const q = (selector) => el.querySelector(selector);
  const els = {
    damage: q('.vh-damage'),
    reticle: q('.vh-reticle'),
    locks: q('.vh-locks'),
    stageNo: q('.vh-stage-no'),
    stageName: q('.vh-stage-name'),
    score: q('.vh-score'),
    combo: q('.vh-combo'),
    comboX: q('.vh-combo-x'),
    comboBar: q('.vh-combo-bar i'),
    progressLabel: q('.vh-progress-label'),
    progressPct: q('.vh-progress-pct'),
    progressBar: q('.vh-progress .vh-bar i'),
    boss: q('.vh-boss'),
    bossName: q('.vh-boss-name'),
    bossPct: q('.vh-boss-pct'),
    bossBar: q('.vh-boss .vh-bar i'),
    warning: q('.vh-warning'),
    resources: q('.vh-resources'),
    shieldVal: q('.vh-shield-val'),
    shieldBar: q('.vh-shield-bar i'),
    energyVal: q('.vh-energy-val'),
    energyBar: q('.vh-energy i'),
    mute: q('[data-vh-act="mute"]'),
    pause: q('[data-vh-act="pause"]'),
    title: q('[data-screen="title"]'),
    titleHi: q('.vh-hi-value'),
    stageGrid: q('.vh-stage-grid'),
    pauseScreen: q('.vh-pause-screen'),
    pauseSub: q('.vh-pause-sub'),
    result: q('.vh-result-screen'),
    resultKicker: q('.vh-result-screen .vh-screen-kicker'),
    resultTitle: q('.vh-result-screen .vh-screen-title'),
    resultSub: q('.vh-result-sub'),
    resultScore: q('.vh-result-score'),
    resultHi: q('.vh-result-hi'),
    resultKills: q('.vh-result-kills'),
    resultAcc: q('.vh-result-acc'),
    resultNote: q('.vh-result-note'),
    next: q('[data-vh-act="next"]'),
    retry: q('.vh-result-actions [data-vh-act="retry"]'),
    cont: q('.vh-result-actions [data-vh-act="continue"]'),
    giveUpResult: q('.vh-result-actions [data-vh-act="give-up"]'),
    titleResult: q('.vh-result-actions [data-vh-act="title"]'),
    resultFace: q('.vh-result-face'),
    hearts: [...el.querySelectorAll('.vh-hearts i')],
    dialog: q('.vh-dialog'),
    dialogFace: q('.vh-dialog-face'),
    dialogName: q('.vh-dialog-name'),
    dialogText: q('.vh-dialog-text'),
    dock: q('.vh-dock'),
    dockToggle: q('.vh-dock-toggle'),
    dockBody: q('.vh-dock-body'),
    roll: q('.vh-roll'),
  };

  let selectedStage = 0;
  let dockCollapsed = false;
  let muted = false;
  let lastHud = null;
  let lockSignature = '';
  // flow set by index.js: over = "choice" (continue / give up) | "final" (after giving up); bonus = all 5 hearts
  let flow = { over: null, bonus: false };
  let dialog = null; // { lines, i, done }
  let kbdIndex = -1;
  let kbdScreen = null;

  function stageCardMarkup(stage, index) {
    return `
      <button type="button" class="vh-stage-card" data-vh-act="select-stage" data-stage="${index}"
        style="--card-accent:${esc(stage.cssAccent)};--card-secondary:${esc(stage.cssSecondary)}">
        <div class="vh-card-top"><span>${esc(text.sectorLabel)} ${esc(stage.number)}</span><span class="vh-swatch"></span></div>
        <div class="vh-card-name">${esc(text.stageNames[index] || stage.name)}</div>
        <div class="vh-card-sub">${esc(text.stageSubtitles[index] || '')}</div>
      </button>`;
  }

  function buildStageCards() {
    els.stageGrid.innerHTML = stages.map(stageCardMarkup).join('');
  }
  buildStageCards();

  function setSelectedStage(index) {
    selectedStage = index;
    for (const card of els.stageGrid.querySelectorAll('.vh-stage-card')) {
      card.classList.toggle('active', Number(card.dataset.stage) === index);
    }
  }
  setSelectedStage(0);

  function setMuted(next) {
    muted = !!next;
    const key = muted ? "off" : "on";
    if (els.mute.dataset.muteState === key) return;
    els.mute.dataset.muteState = key;
    els.mute.innerHTML = muted ? ICONS.soundOff : ICONS.soundOn;
    els.mute.classList.toggle('off', muted);
  }

  function renderLocks(targets) {
    const signature = targets.map((t) => `${t.id}:${t.order}`).join(',');
    if (signature !== lockSignature) {
      lockSignature = signature;
      els.locks.innerHTML = targets.map((t) => `
        <div class="vh-lock" data-lock-id="${t.id}">
          <svg viewBox="0 0 46 46"><polygon points="23,3 43,23 23,43 3,23" fill="rgba(255,209,102,.12)" stroke="currentColor" stroke-width="2"></polygon></svg>
          <span>${t.order}</span>
        </div>`).join('');
    }
    const nodes = els.locks.children;
    for (let i = 0; i < nodes.length && i < targets.length; i++) {
      nodes[i].style.left = `${targets[i].x * 100}%`;
      nodes[i].style.top = `${targets[i].y * 100}%`;
    }
  }

  function update(hud) {
    lastHud = hud;
    const stage = stages[hud.stageIndex] || stages[0];
    root.style.setProperty('--accent', stage.cssAccent);
    root.style.setProperty('--secondary', stage.cssSecondary);

    setText(els.stageNo, `${text.sectorLabel} ${stage.number}`);
    setText(els.stageName, text.stageNames[hud.stageIndex] || stage.name);
    setText(els.score, hud.score.toLocaleString());
    setText(els.titleHi, hud.highScore.toLocaleString());
    setText(els.progressPct, `${Math.round(hud.progress * 100)}%`);
    setScale(els.progressBar, hud.progress);
    els.progressLabel.textContent = hud.bossActive ? text.bossEncounter : text.progress;
    els.combo.hidden = !(hud.combo > 1);
    if (hud.combo > 1) {
      setText(els.comboX, `${hud.combo}x`);
      setScale(els.comboBar, hud.comboTimer);
    }

    const playing = hud.phase === 'playing';
    const showHud = hud.phase !== 'title' && hud.phase !== 'story';
    root.classList.toggle('vh-menu-only', !showHud);
    for (let i = 0; i < els.hearts.length; i++) els.hearts[i].classList.toggle('on', i < (hud.hearts || 0));
    els.resources.hidden = !showHud;
    els.resources.style.opacity = '';
    setText(els.shieldVal, `${hud.shield} / ${hud.maxShield}`);
    setScale(els.shieldBar, hud.shield / hud.maxShield);
    setText(els.energyVal, `${hud.energy}%`);
    setScale(els.energyBar, hud.energy / 100);

    els.boss.hidden = !(hud.bossActive && playing);
    if (hud.bossActive && playing) {
      setText(els.bossName, hud.bossName);
      setText(els.bossPct, `${Math.ceil(hud.bossHpRatio * 100)}%`);
      setScale(els.bossBar, hud.bossHpRatio);
    }
    els.warning.hidden = !(hud.stageWarning && playing);
    if (hud.stageWarning && playing) setText(els.warning, hud.stageWarning);

    els.reticle.hidden = !playing;
    if (playing) {
      els.reticle.style.left = `${hud.reticleX * 100}%`;
      els.reticle.style.top = `${hud.reticleY * 100}%`;
      els.reticle.classList.toggle('lock', !!hud.lockMode);
      renderLocks(hud.lockedTargets || []);
    } else {
      renderLocks([]);
    }

    els.damage.style.opacity = hud.damageFlash > 0.02 ? String(hud.damageFlash * 0.72) : '0';

    const talking = !!dialog;
    els.title.hidden = hud.phase !== 'title' || talking;
    els.pauseScreen.hidden = hud.phase !== 'paused';
    const resultPhase = !talking && (hud.phase === 'stage_clear' || hud.phase === 'victory' || hud.phase === 'game_over');
    els.result.hidden = !resultPhase;

    if (hud.phase === 'paused') {
      setText(els.pauseSub, `${text.sectorLabel} ${stage.number} · ${text.stageNames[hud.stageIndex] || stage.name}`);
    }

    if (resultPhase) {
      const over = hud.phase === 'game_over';
      const victory = hud.phase === 'victory';
      els.resultKicker.textContent = over ? text.signalLost : victory ? text.allLiberated : text.stageComplete(stage.number);
      els.resultKicker.style.color = over ? '#ff3d68' : stage.cssAccent;
      els.resultTitle.textContent = over ? text.gameOver : victory ? text.victory : text.stageClear;
      els.resultSub.textContent = over ? text.gameOverSub : victory ? text.victorySub : text.clearSub;
      els.resultScore.textContent = hud.score.toLocaleString();
      els.resultHi.textContent = hud.highScore.toLocaleString();
      els.resultKills.textContent = String(hud.enemiesDestroyed);
      els.resultAcc.textContent = `${hud.accuracyShots > 0 ? Math.min(100, Math.round((hud.accuracyHits / hud.accuracyShots) * 100)) : 0}%`;
      const choice = over && flow.over !== 'final';
      els.next.hidden = hud.phase !== 'stage_clear';
      els.cont.hidden = !choice;
      els.giveUpResult.hidden = !choice;
      setText(els.cont, text.continueFrom(stage.number));
      els.retry.hidden = !victory;
      els.retry.textContent = text.playAgain;
      els.titleResult.hidden = !(victory || (over && flow.over === 'final'));
      if (choice) els.resultKicker.textContent = text.signalLost;
      els.resultSub.textContent = choice ? text.continueSub : over ? text.gameOverSub : victory ? text.victorySub : text.clearSub;
      els.resultNote.textContent = choice ? text.continueNote : over ? text.imageGameOver : victory ? text.imageEnding : flow.bonus ? text.imagePrivate : text.imageStage;
      const face = options.faceUrl?.(over ? 'shock' : 'smile');
      els.resultFace.hidden = !face;
      els.result.classList.toggle('has-face', !!face);
      if (face) {
        const img = els.resultFace.firstElementChild;
        if (img.dataset.src !== face) { img.dataset.src = face; img.src = face; }
      }
      els.resultNote.style.color = over ? '#b56a86' : '#7590a5';
    }

    els.pause.hidden = !(hud.phase === 'playing' || hud.phase === 'paused');
    const pauseIcon = hud.phase === 'paused' ? 'play' : 'pause';
    if (els.pause.dataset.icon !== pauseIcon) {
      els.pause.dataset.icon = pauseIcon;
      els.pause.innerHTML = hud.phase === 'paused' ? ICONS.play : ICONS.pause;
    }
    els.pause.title = text.pauseTitle;
    els.pause.setAttribute('aria-label', text.pauseTitle);

    els.dock.hidden = !playing;
    if (playing) {
      const cooling = hud.barrelRollCooldown > 0;
      els.roll.disabled = cooling;
      els.roll.textContent = cooling ? `${text.rollCharge} ${Math.ceil(hud.barrelRollCooldown * 100)}%` : text.roll;
    }

    setMuted(muted);
    syncKbd();
  }

  // ---------- keyboard / gamepad menus ----------
  function activeScreen() {
    if (dialog) return null;
    for (const sc of [els.title, els.pauseScreen, els.result]) if (!sc.hidden) return sc;
    return null;
  }
  function menuButtons(sc) {
    if (!sc) return [];
    const sel = sc === els.title ? '.vh-stage-card, [data-vh-act="start"]' : '[data-vh-act]';
    return [...sc.querySelectorAll(sel)].filter((b) => !b.hidden && b.offsetParent !== null);
  }
  function syncKbd() {
    const sc = activeScreen();
    if (sc !== kbdScreen) {
      kbdScreen = sc;
      kbdIndex = -1;
      el.querySelectorAll('.kbd').forEach((n) => n.classList.remove('kbd'));
      // menus start on their first button so Enter / A works right away
      if (sc && sc !== els.title) {
        kbdIndex = 0;
        markKbd(menuButtons(sc));
      }
    }
  }
  function markKbd(btns) {
    el.querySelectorAll('.kbd').forEach((n) => n.classList.remove('kbd'));
    btns[kbdIndex]?.classList.add('kbd');
  }
  function menu(action) {
    if (dialog) {
      if (action === 'ok' || action === 'back') advanceDialog();
      return true;
    }
    const sc = activeScreen();
    if (!sc) return false;
    if (sc === els.title) {
      if (action === 'left' || action === 'up') { api.selectNext(action === 'up' ? -3 : -1); return true; }
      if (action === 'right' || action === 'down') { api.selectNext(action === 'down' ? 3 : 1); return true; }
      if (action === 'ok') { callbacks.onStart?.(selectedStage); return true; }
      return false;
    }
    const btns = menuButtons(sc);
    if (!btns.length) return false;
    if (action === 'q' && sc === els.pauseScreen) { callbacks.onGiveUp?.(); return true; }
    if (action === 'up' || action === 'left') { kbdIndex = kbdIndex <= 0 ? btns.length - 1 : kbdIndex - 1; markKbd(btns); return true; }
    if (action === 'down' || action === 'right') { kbdIndex = (kbdIndex + 1) % btns.length; markKbd(btns); return true; }
    if (action === 'ok') { (btns[Math.max(0, kbdIndex)] || btns[0]).click(); return true; }
    return false;
  }

  // ---------- dialogue ----------
  function showLine() {
    const line = dialog.lines[dialog.i];
    const who = line.speaker;
    els.dialogName.textContent = options.speakerName?.(who) || '';
    els.dialogName.hidden = who === 'narr';
    els.dialogFace.className = 'vh-dialog-face' + (who === 'ai' ? ' ai' : '');
    const url = who === 'heroine' ? options.faceUrl?.(line.face || 'icon') : null;
    els.dialogFace.innerHTML = who === 'ai' ? '<span></span>' : url ? `<img alt="" src="${esc(url)}">` : '';
    els.dialogFace.hidden = who === 'narr' || (who === 'heroine' && !url);
    els.dialogText.textContent = line.text;
  }
  function showDialogue(lines, done) {
    const list = (lines || []).filter((l) => l && l.text);
    if (!list.length) { done?.(); return; }
    dialog = { lines: list, i: 0, done };
    els.dialog.hidden = false;
    showLine();
    if (lastHud) update(lastHud);
  }
  function advanceDialog() {
    if (!dialog) return;
    dialog.i++;
    if (dialog.i < dialog.lines.length) { showLine(); return; }
    const done = dialog.done;
    dialog = null;
    els.dialog.hidden = true;
    if (lastHud) update(lastHud);
    done?.();
  }
  els.dialog.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    advanceDialog();
  });

  function setDockCollapsed(next) {
    dockCollapsed = !!next;
    els.dockBody.hidden = dockCollapsed;
    els.dockToggle.textContent = dockCollapsed ? text.dockShow : text.dockHide;
  }
  setDockCollapsed(false);

  el.addEventListener('click', (event) => {
    const target = event.target.closest('[data-vh-act]');
    if (!target) return;
    event.preventDefault();
    event.stopPropagation();
    if (target instanceof HTMLElement) target.blur();
    const action = target.dataset.vhAct;
    if (action === 'select-stage') {
      const index = Number(target.dataset.stage);
      if (Number.isFinite(index)) {
        setSelectedStage(index);
        callbacks.onSelectStage?.(index);
      }
    } else if (action === 'start') {
      callbacks.onStart?.(selectedStage);
    } else if (action === 'next') {
      callbacks.onNext?.();
    } else if (action === 'continue') {
      callbacks.onContinue?.();
    } else if (action === 'give-up') {
      callbacks.onGiveUp?.();
    } else if (action === 'retry') {
      const stageIndex = lastHud ? (lastHud.phase === 'victory' ? 0 : lastHud.stageIndex) : 0;
      callbacks.onRetry?.(stageIndex);
    } else if (action === 'resume') {
      callbacks.onResume?.();
    } else if (action === 'restart-stage') {
      callbacks.onRestartStage?.(lastHud ? lastHud.stageIndex : 0);
    } else if (action === 'title') {
      callbacks.onTitle?.();
    } else if (action === 'mute') {
      callbacks.onToggleMute?.();
    } else if (action === 'pause') {
      callbacks.onTogglePause?.();
    } else if (action === 'roll') {
      callbacks.onRoll?.();
    } else if (action === 'dock') {
      setDockCollapsed(!dockCollapsed);
    }
  });

  const api = {
    el,
    update,
    menu,
    showDialogue,
    isTalking: () => !!dialog,
    cancelDialogue() {
      dialog = null;
      els.dialog.hidden = true;
      if (lastHud) update(lastHud);
    },
    setFlow(next) {
      flow = { ...flow, ...next };
      kbdScreen = null; // the buttons change: start again on the first one
      if (lastHud) update(lastHud);
    },
    setSelectedStage,
    setMuted,
    selectNext(dir) {
      const next = (selectedStage + (stages.length + dir)) % stages.length;
      setSelectedStage(next);
      callbacks.onSelectStage?.(next);
    },
    getSelectedStage() {
      return selectedStage;
    },
    destroy() {
      el.remove();
    },
  };
  return api;
}
