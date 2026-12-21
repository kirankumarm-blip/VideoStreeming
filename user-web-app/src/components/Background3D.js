import React, { useEffect, useRef } from 'react';

const createWaveGridPoints = (rows, cols, spacing) => {
  const points = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      points.push({
        x: (c - cols / 2) * spacing,
        y: 0,
        z: (r - rows / 2) * spacing,
        origX: (c - cols / 2) * spacing,
        origZ: (r - rows / 2) * spacing
      });
    }
  }
  return points;
};

const projectWavePoint = (p, frame) => {
  const { time, cosX, sinX, cosY, sinY, focalLength, centerX, centerY } = frame;
  const distance = Math.hypot(p.origX, p.origZ);
  const y = Math.sin(distance * 0.012 - time * 2) * 45 + Math.cos(p.origX * 0.005 + time) * 20;

  const x1 = p.origX * cosY - p.origZ * sinY;
  const z1 = p.origX * sinY + p.origZ * cosY;

  const y2 = y * cosX - z1 * sinX;
  const z2 = y * sinX + z1 * cosX;

  const cameraZ = z2 + 600;
  if (cameraZ <= 0) return null;

  const scale = focalLength / cameraZ;
  return {
    x: x1 * scale + centerX,
    y: y2 * scale + centerY,
    z: cameraZ,
    opacity: Math.min(1, Math.max(0, 1 - cameraZ / 1100))
  };
};

const getEdgeColor = (alpha, isLight, isVertical) => {
  if (isVertical) {
    return isLight ? `rgba(25, 75, 210, ${alpha * 1.5})` : `rgba(37, 99, 235, ${alpha * 3.5})`;
  }
  return isLight ? `rgba(90, 40, 200, ${alpha * 1.5})` : `rgba(147, 51, 234, ${alpha * 3.5})`;
};

const drawNodeDot = (ctx, point, isLight) => {
  const alpha = point.opacity * 0.65;
  ctx.fillStyle = isLight ? `rgba(219, 39, 119, ${alpha * 1.8})` : `rgba(236, 72, 153, ${alpha * 2.8})`;
  ctx.beginPath();
  ctx.arc(point.x, point.y, 2.2 * point.opacity, 0, Math.PI * 2);
  ctx.fill();
};

const drawNeighborEdge = (ctx, p1, pNeighbor, isLight, isVertical) => {
  if (!pNeighbor) return;
  const alpha = ((p1.opacity + pNeighbor.opacity) / 2) * 0.45;
  ctx.strokeStyle = getEdgeColor(alpha, isLight, isVertical);
  ctx.beginPath();
  ctx.moveTo(p1.x, p1.y);
  ctx.lineTo(pNeighbor.x, pNeighbor.y);
  ctx.stroke();
};

const drawGridCell = (ctx, projected, r, c, rows, cols, isLight) => {
  const idx = r * cols + c;
  const p1 = projected[idx];
  if (!p1) return;

  if (c < cols - 1) {
    drawNeighborEdge(ctx, p1, projected[idx + 1], isLight, false);
  }
  if (r < rows - 1) {
    drawNeighborEdge(ctx, p1, projected[idx + cols], isLight, true);
  }
  if (r % 2 === 0 && c % 2 === 0) {
    drawNodeDot(ctx, p1, isLight);
  }
};

const drawGridMesh = (ctx, projected, rows, cols, isLight) => {
  ctx.lineWidth = isLight ? 1.6 : 1.8;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      drawGridCell(ctx, projected, r, c, rows, cols, isLight);
    }
  }
};

const drawBackgroundGlow = (ctx, centerX, centerY, width, height, isLight) => {
  const grad = ctx.createRadialGradient(centerX, centerY - 50, 50, centerX, centerY, width * 0.4);
  if (isLight) {
    grad.addColorStop(0, 'rgba(37, 99, 235, 0.08)');
    grad.addColorStop(0.5, 'rgba(124, 58, 237, 0.04)');
    grad.addColorStop(1, 'rgba(248, 250, 252, 0)');
  } else {
    grad.addColorStop(0, 'rgba(139, 92, 246, 0.35)');
    grad.addColorStop(0.5, 'rgba(229, 9, 20, 0.18)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);
};

const Background3D = () => {
  const canvasRef = useRef(null);
  const mouseRef = useRef({ x: 0, y: 0, targetX: 0, targetY: 0 });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const rows = 28;
    const cols = 28;
    const spacing = 40;
    const points = createWaveGridPoints(rows, cols, spacing);

    const focalLength = 350;
    const rotationX = 0.6;
    const rotationY = 0.5;
    let time = 0;

    const handleResize = () => {
      if (!canvas) return;
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };

    const handleMouseMove = (e) => {
      mouseRef.current.targetX = (e.clientX / window.innerWidth) - 0.5;
      mouseRef.current.targetY = (e.clientY / window.innerHeight) - 0.5;
    };

    window.addEventListener('resize', handleResize);
    window.addEventListener('mousemove', handleMouseMove);

    const render = () => {
      time += 0.015;

      const mouse = mouseRef.current;
      mouse.x += (mouse.targetX - mouse.x) * 0.05;
      mouse.y += (mouse.targetY - mouse.y) * 0.05;

      const camRotX = rotationX + mouse.y * 0.4;
      const camRotY = rotationY + mouse.x * 0.5;

      const isLight = document.body.classList.contains('light-theme');
      ctx.fillStyle = isLight ? '#f8fafc' : '#000000';
      ctx.fillRect(0, 0, width, height);

      const frame = {
        time,
        cosX: Math.cos(camRotX),
        sinX: Math.sin(camRotX),
        cosY: Math.cos(camRotY),
        sinY: Math.sin(camRotY),
        focalLength,
        centerX: width / 2,
        centerY: height / 2 + 50
      };

      const projected = points.map((p) => projectWavePoint(p, frame));
      drawGridMesh(ctx, projected, rows, cols, isLight);
      drawBackgroundGlow(ctx, frame.centerX, frame.centerY, width, height, isLight);

      animationFrameId = requestAnimationFrame(render);
    };

    render();

    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('mousemove', handleMouseMove);
      cancelAnimationFrame(animationFrameId);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        width: '100%',
        height: '100%',
        zIndex: 0,
        pointerEvents: 'none',
        display: 'block'
      }}
    />
  );
};

export default Background3D;
