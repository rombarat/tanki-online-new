import * as THREE from 'three';
import { Engine } from './game/Engine.js';
import { CameraManager } from './game/Camera.js';
import { Terrain } from './game/Terrain.js';
import { TankModel } from './game/TankModel.js';
import { SocketClient } from './network/SocketClient.js';
import { TankType } from '@shared/tankTypes.js';
import { Controls } from './input/Controls.js';
import { Projectile3D } from './game/Projectile3D.js';
import { Menu } from './ui/Menu.js';

const appDiv = document.getElementById('app');
if (!appDiv) throw new Error('No app div found');

const engine = new Engine(appDiv);
new Terrain(engine.scene, 200);
const cameraManager = new CameraManager(engine.camera);
engine.addUpdatable(cameraManager);

const isLocal = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
const serverUrl =
  (import.meta as any).env?.VITE_SERVER_URL || (isLocal ? 'http://localhost:10000' : location.origin);
const client = new SocketClient(serverUrl);
const controls = new Controls(client, cameraManager);
engine.addUpdatable(controls);

const players: Record<string, TankModel> = {};
const projectiles: Record<string, Projectile3D> = {};
const flags: Record<string, { group: THREE.Group; cloth: THREE.Mesh }> = {};
let prevLocalHp = Infinity;

function teamColor(team: string) {
  return team === 'Red' ? 0xe74c3c : 0x3498db;
}

function makeFlag(team: string): { group: THREE.Group; cloth: THREE.Mesh } {
  const group = new THREE.Group();
  const col = teamColor(team);

  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.09, 4.4, 8),
    new THREE.MeshStandardMaterial({ color: 0xcccccc, metalness: 0.8, roughness: 0.3 })
  );
  pole.position.y = 2.2;
  pole.castShadow = true;
  group.add(pole);

  const cloth = new THREE.Mesh(
    new THREE.PlaneGeometry(1.7, 1.05, 8, 1),
    new THREE.MeshStandardMaterial({
      color: col,
      emissive: col,
      emissiveIntensity: 0.45,
      side: THREE.DoubleSide,
      roughness: 0.6
    })
  );
  cloth.position.set(0.85, 3.6, 0);
  group.add(cloth);

  const finial = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 10, 10),
    new THREE.MeshStandardMaterial({ color: 0xffd34d, emissive: 0xffaa00, emissiveIntensity: 0.6 })
  );
  finial.position.y = 4.5;
  group.add(finial);

  engine.scene.add(group);
  return { group, cloth };
}

// Gentle flag flutter.
engine.addUpdatable({
  update: () => {
    const t = performance.now() * 0.004;
    for (const team in flags) {
      const c = flags[team].cloth;
      c.rotation.y = Math.sin(t) * 0.25;
      c.scale.x = 1 + Math.sin(t * 1.7) * 0.06;
    }
  }
});

// ---------- transient particle FX (explosions) ----------
let FLASH_TEX: THREE.Texture | null = null;
function flashTexture(): THREE.Texture {
  if (FLASH_TEX) return FLASH_TEX;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.4, 'rgba(255,200,90,0.85)');
  g.addColorStop(1, 'rgba(255,80,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  FLASH_TEX = new THREE.CanvasTexture(c);
  return FLASH_TEX;
}

interface FX { update: (dt: number) => boolean }
const activeFX: FX[] = [];
engine.addUpdatable({
  update: (dt) => {
    for (let i = activeFX.length - 1; i >= 0; i--) if (activeFX[i].update(dt)) activeFX.splice(i, 1);
  }
});

function explode(x: number, y: number, z: number) {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  engine.scene.add(group);
  const light = new THREE.PointLight(0xff7a20, 8, 24, 2);
  group.add(light);

  const parts: { s: THREE.Sprite; v: THREE.Vector3 }[] = [];
  for (let i = 0; i < 16; i++) {
    const s = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: flashTexture(),
        color: 0xffb347,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false
      })
    );
    s.scale.setScalar(1.5 + Math.random() * 1.5);
    group.add(s);
    parts.push({
      s,
      v: new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.8 + 0.2, Math.random() - 0.5).multiplyScalar(
        8 + Math.random() * 8
      )
    });
  }
  let t = 0;
  activeFX.push({
    update: (dt) => {
      t += dt;
      for (const p of parts) {
        p.s.position.addScaledVector(p.v, dt);
        p.v.y -= 9 * dt;
        p.s.scale.setScalar(Math.max(0, 2.5 - t * 3));
        (p.s.material as THREE.SpriteMaterial).opacity = Math.max(0, 1 - t * 1.6);
      }
      light.intensity = Math.max(0, 8 - t * 16);
      if (t > 0.7) {
        engine.scene.remove(group);
        return true;
      }
      return false;
    }
  });
}

// ---------- UI helpers ----------
const el = (id: string) => document.getElementById(id)!;
function showGameUI() {
  el('crosshair').style.display = 'block';
  el('scoreboard').style.display = 'block';
  el('vignette').style.display = 'block';
  el('hud').style.display = 'block';
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
}

function updateScoreboard(state: any) {
  const rows = Object.keys(state.players)
    .map((id) => ({ name: state.players[id].name, score: state.scores?.[id] ?? 0 }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 8)
    .map((r) => `<div class="score-row"><span>${escapeHtml(r.name)}</span><b>${r.score}</b></div>`)
    .join('');
  el('score-list').innerHTML = rows;
}

// ---------- network callbacks ----------
client.onRespawn = (id, x, _y, z) => {
  if (id === client.id) {
    controls.setPosition(x, z);
    controls.setDead(false);
  }
  if (players[id]) players[id].updateState(x, 0, z, 0, 0);
};

client.onTankDied = (id) => {
  const t = players[id];
  if (t) explode(t.root.position.x, 1, t.root.position.z);
  // Only shake the camera when WE die — not for every kill across the map.
  if (id === client.id) cameraManager.addShake(0.35);
};

// Give a remote firing tank a muzzle flash (local tank flashes via Controls).
client.onProjectileFired = (_id, x, _y, z) => {
  let best: string | null = null;
  let bestD = 9;
  for (const pid in players) {
    if (pid === client.id) continue;
    const t = players[pid];
    const dx = t.root.position.x - x;
    const dz = t.root.position.z - z;
    const d = dx * dx + dz * dz;
    if (d < bestD) {
      bestD = d;
      best = pid;
    }
  }
  if (best) players[best].fire();
};

client.onStateUpdate = (state) => {
  for (const id in state.players) {
    const pState = state.players[id];

    if (!players[id]) {
      players[id] = new TankModel(engine.scene, pState.tankType, pState.team === 'Red' ? '#e74c3c' : '#3498db');
      engine.addUpdatable(players[id]);
      if (id === client.id) {
        players[id].setLocal(true);
        cameraManager.setTarget(players[id].root);
        controls.attach(players[id], pState.tankType, pState.x, pState.z);
        showGameUI();
        if (pState.maxFuel > 0) el('fuel-wrap').style.display = 'block';
      }
    }

    // Remote tanks follow the server; the local tank is driven by Controls' prediction.
    if (id !== client.id) {
      players[id].updateState(pState.x, pState.y, pState.z, pState.rotation, pState.turretRotation);
    }
    players[id].setFlaming(!!pState.flaming && !pState.isDead);

    // Floating health bar.
    let hb = document.getElementById(`hb-${id}`);
    if (!hb) {
      hb = document.createElement('div');
      hb.id = `hb-${id}`;
      hb.className = 'hb';
      const inner = document.createElement('div');
      inner.id = `hb-inner-${id}`;
      inner.className = 'hb-inner';
      hb.appendChild(inner);
      el('health-bars').appendChild(hb);
    }
    if (pState.isDead || id === client.id) {
      hb.style.display = 'none';
    } else {
      const pos = new THREE.Vector3(pState.x, pState.y + 2.6, pState.z);
      pos.project(engine.camera);
      if (pos.z < 1) {
        hb.style.display = 'block';
        hb.style.left = `${(pos.x * 0.5 + 0.5) * window.innerWidth}px`;
        hb.style.top = `${(pos.y * -0.5 + 0.5) * window.innerHeight}px`;
        const inner = document.getElementById(`hb-inner-${id}`);
        if (inner) inner.style.width = `${Math.max(0, pState.hp / pState.maxHp) * 100}%`;
      } else {
        hb.style.display = 'none';
      }
    }

    // Local HUD.
    if (id === client.id) {
      el('hud-hp').innerText = Math.max(0, Math.round(pState.hp)).toString();
      el('hud-maxHp').innerText = pState.maxHp.toString();
      el('hud-hp-bar').style.width = `${Math.max(0, pState.hp / pState.maxHp) * 100}%`;

      if (pState.maxFuel > 0) {
        el('fuel-wrap').style.display = 'block';
        el('hud-fuel-bar').style.width = `${Math.max(0, pState.fuel / pState.maxFuel) * 100}%`;
      }

      if (pState.hp < prevLocalHp - 0.5 && prevLocalHp !== Infinity) {
        const f = el('dmg-flash');
        f.style.background = 'rgba(255,0,0,0.28)';
        setTimeout(() => (f.style.background = 'rgba(255,0,0,0)'), 90);
        cameraManager.addShake(0.12);
      }
      prevLocalHp = pState.hp;

      controls.setDead(pState.isDead);
      el('death').style.display = pState.isDead ? 'flex' : 'none';
    }
  }

  // Remove disconnected.
  for (const id in players) {
    if (!state.players[id]) {
      engine.removeUpdatable(players[id]);
      players[id].dispose(engine.scene);
      delete players[id];
      document.getElementById(`hb-${id}`)?.remove();
    }
  }

  updateScoreboard(state);

  // Capture-the-flag flags.
  const stateFlags = state.flags || [];
  const liveTeams = new Set(stateFlags.map((f: any) => f.team));
  for (const f of stateFlags) {
    if (!flags[f.team]) flags[f.team] = makeFlag(f.team);
    const fm = flags[f.team];
    fm.group.position.set(f.x, 0, f.z);
    // Tilt the pole when the flag is being carried.
    fm.group.rotation.z = f.carrier ? 0.5 : 0;
  }
  for (const team in flags) {
    if (!liveTeams.has(team)) {
      engine.scene.remove(flags[team].group);
      delete flags[team];
    }
  }

  // Projectiles.
  for (const p of state.projectiles) {
    if (!projectiles[p.id]) projectiles[p.id] = new Projectile3D(engine.scene, p.id, p.x, p.y, p.z, p.type);
    else projectiles[p.id].updatePosition(p.x, p.y, p.z);
  }
  const live = new Set(state.projectiles.map((p: any) => p.id));
  for (const id in projectiles) {
    if (!live.has(id)) {
      const pr = projectiles[id];
      explode(pr.mesh.position.x, pr.mesh.position.y, pr.mesh.position.z);
      pr.destroy(engine.scene);
      delete projectiles[id];
    }
  }
};

engine.start();

new Menu((name, tankType, team, mode) => {
  client.join(name, tankType as TankType, team, mode);
  document.body.requestPointerLock();
});
