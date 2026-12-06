/* Seat geometry for the panorama. The close-up desk uses its own renderer. */
window.RoomArt = (function () {
  const art = window.ROOM_ART_V2;
  const shaftX = CFG.SCENE_W / 1920;
  const shaftY = CFG.SCENE_H / 1080;

  function outfitId(outfit) {
    const id = typeof outfit === 'string' ? outfit : outfit?.id;
    return id === 'beanie' ? 'hat' : id || 'base';
  }

  function layout(seat, index, room, outfit, pose = 'idle') {
    const panorama = art[room.id];
    const [view, seatX, seatY, height, adjustment] = panorama.seats[index];
    const requested = pose === 'write' ? 'read' : pose === 'read' || pose === 'doze' ? pose : 'idle';
    const outfitKey = `${view}/${outfitId(outfit)}`;
    const idleFrame = panorama.frames[`${outfitKey}/idle`];
    const poseFrame = panorama.frames[`${outfitKey}/${requested}`]
      || (!idleFrame && panorama.frames[`${view}/base/${requested}`]);
    const frame = poseFrame || idleFrame || panorama.frames[`${view}/base/idle`];
    const isFar = seat.facing === 'front';
    const tableOffsetY = isFar && poseFrame ? (panorama.farTableSeatOffsetY?.[requested] ?? 0) : 0;
    const hipY = seatY + tableOffsetY;
    const scale = height / frame.referenceHeight;
    const [width, frameHeight] = frame.sourceSize;
    const cx = seatX * shaftX;
    const cy = hipY * shaftY;
    // Keep the hips on the seat while fitting the narrower side view of the chair.
    const transform = adjustment
      ? `translate(${cx} ${cy}) rotate(${adjustment.angle}) scale(${adjustment.scaleX} ${adjustment.scaleY}) translate(${-cx} ${-cy})`
      : null;
    return {
      id: `${room.id}-${String(index + 1).padStart(2, '0')}`,
      view, facing: seat.facing, isFar, depth: seatY,
      x: (seatX - frame.hip[0] * scale) * shaftX,
      y: (hipY - frame.hip[1] * scale) * shaftY,
      cx, bottom: (hipY + (frameHeight - frame.hip[1]) * scale) * shaftY,
      w: width * scale * shaftX, h: frameHeight * scale * shaftY,
      href: frame.href, flip: false, transform,
      clipPath: panorama.seatOcclusions?.[index] ? `url(#roomSeatClip${index})` : null,
    };
  }

  const urls = (room) => Object.values(art[room.id].frames).map((frame) => frame.href);
  const masks = (room) => art[room.id];
  return { layout, urls, masks, outfitId };
})();
