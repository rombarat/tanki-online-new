export class Menu {
  private container: HTMLElement;

  constructor(onJoin: (name: string, tankType: string, team: string, mode: string) => void) {
    this.container = document.createElement('div');
    Object.assign(this.container.style, {
      position: 'absolute',
      inset: '0',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      color: '#e8eefc',
      zIndex: '100',
      pointerEvents: 'auto',
      background:
        'radial-gradient(1200px 600px at 50% -10%, rgba(60,90,160,0.35), transparent), linear-gradient(160deg, #070b14 0%, #0d1626 60%, #060a12 100%)',
      fontFamily: "'Segoe UI', system-ui, sans-serif"
    } as CSSStyleDeclaration);

    this.container.innerHTML = `
      <div style="text-align:center; margin-bottom:6px;">
        <h1 style="margin:0; font-size:64px; letter-spacing:8px; font-weight:800;
          background:linear-gradient(90deg,#ffb347,#ff5e3a,#ff2d55);
          -webkit-background-clip:text; background-clip:text; color:transparent;
          text-shadow:0 0 40px rgba(255,90,40,0.35);">TANK&nbsp;ARENA</h1>
        <div style="opacity:.7; letter-spacing:3px; font-size:13px; margin-top:-4px;">REAL-TIME ARMORED COMBAT</div>
      </div>

      <div style="width:380px; max-width:90vw; padding:24px; border-radius:18px;
        background:rgba(16,24,40,0.72); backdrop-filter:blur(8px);
        border:1px solid rgba(120,160,255,0.18); box-shadow:0 20px 60px rgba(0,0,0,0.55);
        display:flex; flex-direction:column; gap:14px;">

        <input type="text" id="playerName" placeholder="Callsign" value="Player" style="
          padding:12px 14px; font-size:16px; border-radius:10px; border:1px solid #2a3a5a;
          background:#0c1422; color:#e8eefc; outline:none;">

        <label style="font-size:12px; opacity:.7; margin-bottom:-8px;">TANK CLASS</label>
        <select id="tankType" style="${this.sel()}">
          <option value="Scout">⚡ Scout — fast & nimble</option>
          <option value="Warrior" selected>🛡 Warrior — balanced</option>
          <option value="Titan">🐢 Titan — heavy armor</option>
          <option value="Sniper">🎯 Sniper — hypervelocity</option>
          <option value="Flamer">🔥 Flamer — fire spray (fuel)</option>
        </select>

        <div style="display:flex; gap:12px;">
          <div style="flex:1;">
            <label style="font-size:12px; opacity:.7;">TEAM</label>
            <select id="team" style="${this.sel()}">
              <option value="Red">🔴 Red</option>
              <option value="Blue">🔵 Blue</option>
            </select>
          </div>
          <div style="flex:1;">
            <label style="font-size:12px; opacity:.7;">MODE</label>
            <select id="mode" style="${this.sel()}">
              <option value="TEAM">Team Battle</option>
              <option value="FFA">Free For All</option>
              <option value="CTF">Capture Flag</option>
            </select>
          </div>
        </div>

        <button id="joinBtn" style="
          margin-top:6px; padding:15px; font-size:19px; font-weight:700; letter-spacing:2px;
          border:none; border-radius:12px; cursor:pointer; color:#fff;
          background:linear-gradient(90deg,#ff6a3d,#ff2d55);
          box-shadow:0 10px 30px rgba(255,60,60,0.35); transition:transform .08s ease;">
          JOIN BATTLE
        </button>
        <div style="font-size:12px; opacity:.6; text-align:center; line-height:1.5;">
          WASD drive · Mouse aim · Click fire · Hold to flame
        </div>
      </div>
    `;

    document.getElementById('ui-layer')?.appendChild(this.container);

    const btn = document.getElementById('joinBtn') as HTMLButtonElement;
    btn.addEventListener('mousedown', () => (btn.style.transform = 'scale(0.97)'));
    btn.addEventListener('mouseup', () => (btn.style.transform = 'scale(1)'));
    btn.addEventListener('click', () => {
      const name = (document.getElementById('playerName') as HTMLInputElement).value || 'Player';
      const tankType = (document.getElementById('tankType') as HTMLSelectElement).value;
      const team = (document.getElementById('team') as HTMLSelectElement).value;
      const mode = (document.getElementById('mode') as HTMLSelectElement).value;
      onJoin(name, tankType, team, mode);
      this.hide();
    });
  }

  private sel(): string {
    return `width:100%; padding:11px 12px; font-size:15px; border-radius:10px;
      border:1px solid #2a3a5a; background:#0c1422; color:#e8eefc; outline:none; cursor:pointer;`;
  }

  public hide() {
    this.container.style.display = 'none';
  }

  public show() {
    this.container.style.display = 'flex';
  }
}
