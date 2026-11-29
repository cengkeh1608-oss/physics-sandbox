// TIMBERFALL — render. One job: draw the world on the canvas.
// Materials read by weight: wood grain, steel rivets, rope weave; beams glow amber→red
// as strain rises so the player sees a break coming before it happens.

import { COLORS, MATERIALS, VIEW_W, VIEW_H } from './config.js';

export class Render {
  constructor(ctx) {
    this.ctx = ctx;
  }

  draw(world, tools, time) {
    const ctx = this.ctx;
    const phys = world.phys;
    ctx.save();
    if (phys.shake > 0.3) {
      ctx.translate((Math.random() - 0.5) * phys.shake, (Math.random() - 0.5) * phys.shake);
    }
    this.drawSky(ctx, time);
    this.drawTerrain(ctx, world.contract.terrain);
    this.drawGoalMarkers(ctx, world);
    this.drawSticks(ctx, phys);
    this.drawCircles(ctx, phys);
    this.drawAnchors(ctx, world);
    this.drawParticles(ctx, world);
    this.drawGhost(ctx, tools);
    ctx.restore();
  }

  drawSky(ctx, time) {
    const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    g.addColorStop(0, COLORS.skyTop);
    g.addColorStop(0.55, COLORS.skyMid);
    g.addColorStop(1, COLORS.skyLow);
    ctx.fillStyle = g;
    ctx.fillRect(-20, -20, VIEW_W + 40, VIEW_H + 40);
    // Sun.
    ctx.fillStyle = COLORS.sun;
    ctx.beginPath();
    ctx.arc(1080, 110, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,217,138,0.25)';
    ctx.beginPath();
    ctx.arc(1080, 110, 62, 0, Math.PI * 2);
    ctx.fill();
    // Drifting clouds.
    ctx.fillStyle = COLORS.cloud;
    for (let i = 0; i < 4; i++) {
      const cx = ((i * 340 + time * (6 + i * 2)) % (VIEW_W + 320)) - 160;
      const cy = 70 + i * 46;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 90, 20, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 50, cy + 8, 60, 15, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Distant crane silhouettes — the yard feels built, not empty.
    ctx.fillStyle = 'rgba(30,32,48,0.55)';
    this.crane(ctx, 120, 640, 0.7);
    this.crane(ctx, 1160, 640, 0.55);
  }

  crane(ctx, x, groundY, s) {
    ctx.save();
    ctx.translate(x, groundY);
    ctx.scale(s, s);
    ctx.fillRect(-6, -260, 12, 260);
    ctx.fillRect(-6, -260, 190, 10);
    ctx.fillRect(120, -260, 8, 60);
    ctx.beginPath();
    ctx.moveTo(-6, -260); ctx.lineTo(-6, -190); ctx.lineTo(60, -260);
    ctx.closePath(); ctx.fill();
    ctx.fillRect(178, -200, 3, 60);
    ctx.fillRect(172, -142, 16, 12);
    ctx.restore();
  }

  drawTerrain(ctx, terrain) {
    ctx.beginPath();
    ctx.moveTo(-20, VIEW_H + 20);
    for (const seg of terrain) ctx.lineTo(seg.x1, seg.y1);
    const last = terrain[terrain.length - 1];
    ctx.lineTo(last.x2, last.y2);
    ctx.lineTo(VIEW_W + 20, VIEW_H + 20);
    ctx.closePath();
    ctx.fillStyle = COLORS.dirt;
    ctx.fill();
    // Grass lip along the top edges.
    ctx.strokeStyle = COLORS.grass;
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    for (const seg of terrain) {
      if (seg.y2 === seg.y1 && seg.y1 < 700) {
        ctx.beginPath();
        ctx.moveTo(seg.x1, seg.y1 - 2);
        ctx.lineTo(seg.x2, seg.y2 - 2);
        ctx.stroke();
      }
    }
    // Dirt speckles.
    ctx.fillStyle = COLORS.dirtDark;
    for (let i = 0; i < terrain.length; i++) {
      const seg = terrain[i];
      if (seg.y1 === seg.y2 && seg.y1 < 700) {
        for (let x = seg.x1 + 14; x < seg.x2; x += 46) {
          ctx.fillRect(x, seg.y1 + 16, 10, 4);
          ctx.fillRect(x + 22, seg.y1 + 30, 7, 4);
        }
      }
    }
  }

  drawGoalMarkers(ctx, world) {
    const c = world.contract;
    ctx.save();
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    if (c.goal === 'tower' || c.goal === 'demolish') {
      const y = c.towerLine;
      ctx.strokeStyle = 'rgba(255,80,80,0.85)';
      ctx.setLineDash([10, 8]);
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(60, y); ctx.lineTo(VIEW_W - 60, y); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#ff6b6b';
      ctx.fillText(c.goal === 'tower' ? '▲ REACH THIS LINE — HOLD 10 s' : '▼ TOPPLE THE TOWER BELOW THIS LINE', VIEW_W / 2, y - 12);
    }
    if (c.goal === 'launch') {
      ctx.fillStyle = '#ffd166';
      ctx.fillText('★ LAND PAST THE FLAG ★', 1120, 600);
      ctx.fillRect(1090, 560, 4, 40);
      ctx.beginPath();
      ctx.moveTo(1094, 560); ctx.lineTo(1124, 570); ctx.lineTo(1094, 580);
      ctx.closePath(); ctx.fill();
    }
    if (c.goal === 'cart') {
      ctx.fillStyle = '#ffd166';
      ctx.fillText('★ FINISH — ROLL PAST HERE ★', 1050, 600);
      ctx.fillRect(1020, 560, 4, 40);
      ctx.beginPath();
      ctx.moveTo(1024, 560); ctx.lineTo(1054, 570); ctx.lineTo(1024, 580);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  drawSticks(ctx, phys) {
    for (const s of phys.sticks) {
      if (s.broken || s.erased) continue;
      const pa = phys.points[s.a], pb = phys.points[s.b];
      const mat = MATERIALS[s.mat];
      const strain = Math.min(1, s.strain || 0);
      // Base beam.
      ctx.strokeStyle = mat.color;
      ctx.lineWidth = mat.width;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); ctx.stroke();
      // Grain / rivet line.
      ctx.strokeStyle = mat.light;
      ctx.lineWidth = Math.max(1, mat.width - 4);
      ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); ctx.stroke();
      // Stress glow: amber then red as it nears breaking.
      if (strain > 0.35) {
        ctx.strokeStyle = strain > 0.7 ? `rgba(255,60,40,${0.35 + strain * 0.5})` : `rgba(255,180,40,${strain})`;
        ctx.lineWidth = mat.width + 3;
        ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); ctx.stroke();
      }
      // Joint dots.
      ctx.fillStyle = mat.dark;
      ctx.beginPath(); ctx.arc(pa.x, pa.y, 3.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(pb.x, pb.y, 3.5, 0, Math.PI * 2); ctx.fill();
    }
  }

  drawCircles(ctx, phys) {
    for (const c of phys.circles) {
      const p = phys.points[c.p];
      if (p.x < -100) continue; // erased
      ctx.save();
      ctx.translate(p.x, p.y);
      if (c.kind === 'ball' || c.kind === 'cart') {
        const g = ctx.createRadialGradient(-5, -6, 2, 0, 0, c.r + 2);
        g.addColorStop(0, '#ff8a5c');
        g.addColorStop(1, COLORS.cartDark);
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(0, 0, c.r, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.35)';
        ctx.lineWidth = 2;
        ctx.stroke();
        if (c.kind === 'cart') {
          ctx.fillStyle = '#fff';
          ctx.font = 'bold 13px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('▸', 0, 5);
        }
      } else if (c.kind === 'wheel') {
        ctx.fillStyle = '#2b2b33';
        ctx.beginPath(); ctx.arc(0, 0, c.r, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#c9c9d4';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(0, 0, c.r - 3, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-c.r + 3, 0); ctx.lineTo(c.r - 3, 0);
        ctx.moveTo(0, -c.r + 3); ctx.lineTo(0, c.r - 3);
        ctx.stroke();
      } else if (c.kind === 'wreckball') {
        const g = ctx.createRadialGradient(-8, -9, 3, 0, 0, c.r + 2);
        g.addColorStop(0, '#8a94a6');
        g.addColorStop(1, '#23262e');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(0, 0, c.r, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#454b59';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.25)';
        ctx.beginPath(); ctx.arc(-8, -9, 6, 0, Math.PI * 2); ctx.fill();
      } else if (c.kind === 'lantern') {
        ctx.fillStyle = COLORS.lanternGlass;
        ctx.beginPath(); ctx.arc(0, 0, c.r, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#b8860b';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = COLORS.lantern;
        ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
  }

  drawAnchors(ctx, world) {
    for (const i of world.anchorPoints) {
      const p = world.phys.points[i];
      ctx.fillStyle = COLORS.anchor;
      ctx.beginPath(); ctx.arc(p.x, p.y, 8, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = COLORS.anchorRing;
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(p.x, p.y, 8, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = COLORS.anchorRing;
      ctx.beginPath(); ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2); ctx.fill();
    }
  }

  drawParticles(ctx, world) {
    for (const pt of world.particles) {
      ctx.globalAlpha = Math.max(0, pt.life * 1.6);
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
    }
    ctx.globalAlpha = 1;
  }

  drawGhost(ctx, tools) {
    const g = tools.ghostBeam();
    if (!g) return;
    const mat = MATERIALS[g.mat];
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = mat.light;
    ctx.lineWidth = mat.width;
    ctx.setLineDash([6, 5]);
    ctx.beginPath(); ctx.moveTo(g.x1, g.y1); ctx.lineTo(g.x2, g.y2); ctx.stroke();
    ctx.restore();
    // Snap dots at both ends.
    ctx.fillStyle = COLORS.ghost;
    ctx.beginPath(); ctx.arc(g.x1, g.y1, 4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(g.x2, g.y2, 4, 0, Math.PI * 2); ctx.fill();
  }
}
