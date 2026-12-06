const gates = {
  left: {
    opening: 'M 471 797 Q 471 787 484 786 Q 507 779 530 796 L 532 845 Q 499 845 471 837 Z',
    x: 471, y: 798, width: 61, bottom: 849, board: [472, 802, 60, 37],
  },
  right: {
    opening: 'M 714 796 Q 718 785 734 784 Q 755 783 773 796 L 773 837 Q 743 846 713 849 Z',
    x: 713, y: 800, width: 61, bottom: 851, board: [714, 805, 59, 37],
  },
};

export function makeGateDrawing(background) {
  const states = Object.entries(gates).map(([side, gate]) => ({
    side, ...gate, aperture: new Path2D(gate.opening), position: 0,
  }));

  return function drawGates(ctx, open, current, time, rate) {
    if (!open || !background?.complete || !background.naturalWidth) return;
    for (const gate of states) {
      const target = Number(open[gate.side]);
      gate.position += (target - gate.position) * rate;
      if (Math.abs(target - gate.position) < .01) gate.position = target;
      if (!gate.position) continue;

      const { x, y, width, bottom, board, aperture, position } = gate;
      ctx.save();
      ctx.clip(aperture);
      ctx.globalAlpha = Math.min(1, position * 5);
      ctx.drawImage(background, 609, 747, 45, 53, x, y - 22, width, bottom - y + 22);

      const shadow = ctx.createLinearGradient(0, y - 10, 0, bottom);
      shadow.addColorStop(0, '#061614f5');
      shadow.addColorStop(1, current[gate.side] ? '#123d4679' : '#12201abd');
      ctx.fillStyle = shadow;
      ctx.fillRect(x, y - 22, width, bottom - y + 22);
      if (current[gate.side]) {
        ctx.strokeStyle = '#8ad7cf9b';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (let i = 0; i < 3; i++) {
          const rise = Math.sin(time * 5 + i * 2.1) * 1.5;
          const ridge = bottom - 5 - i * 7;
          ctx.moveTo(x + 7 + i * 9, ridge + rise);
          ctx.quadraticCurveTo(x + 19 + i * 9, ridge - 3, x + 30 + i * 9, ridge + rise);
        }
        ctx.stroke();
      }
      ctx.drawImage(background, ...board, board[0], board[1] - position * 38, board[2], board[3]);
      ctx.restore();
    }
  };
}
