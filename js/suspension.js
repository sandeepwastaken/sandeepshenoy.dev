import * as T from "three";

// Two Verlet chains share a rigid bottom link, the top rail of the frame.
// Units are metres and seconds. The anchor points never move.
export function suspend(scene, frame, width, height, center, brass, phase) {
  const steps = 9,
    span = width * 0.38,
    top = 4.47 - 0.14 * span;
  const offset = height / 2 + 0.23;
  const segment = (top - center - offset) / steps;
  const links = new T.InstancedMesh(new T.CylinderGeometry(0.008, 0.008, 1, 7), brass, steps * 2);
  links.frustumCulled = false;
  scene.add(links);
  const unit = new T.Object3D(),
    up = new T.Vector3(0, 1, 0);
  const rightAxis = new T.Vector3(1, 0, 0);
  const direction = new T.Vector3(),
    velocity = new T.Vector3();
  const origin = frame.position.x;
  const ropes = [-1, 1].map((side) =>
    Array.from({ length: steps + 1 }, (_, i) => {
      const p = new T.Vector3(origin + side * span, top - i * segment, 0);
      return { p, last: p.clone(), massInv: i === 0 ? 0 : i === steps ? 0.18 : 1 };
    }),
  );
  function constrain(a, b, length) {
    direction.subVectors(b.p, a.p);
    const scale = (1 - length / Math.max(1e-6, direction.length())) / (a.massInv + b.massInv);
    a.p.addScaledVector(direction, scale * a.massInv);
    b.p.addScaledVector(direction, -scale * b.massInv);
  }
  const left = ropes[0][steps],
    right = ropes[1][steps];
  let remaining = 0;
  const step = 1 / 100;
  return function update(t, dt, speed) {
    remaining += dt;
    const draft = -0.94 * Math.tanh(speed * 0.16);
    while (remaining >= step) {
      remaining -= step;
      for (let s = 0; s < 2; s++) {
        const rope = ropes[s];
        for (let j = 1; j <= steps; j++) {
          const { p, last } = rope[j];
          velocity.subVectors(p, last).multiplyScalar(0.984);
          last.copy(p);
          p.add(velocity);
          const breeze = 0.038 * Math.sin(t * 1.3 + phase + j * 0.09);
          p.x += step * step * (draft * (0.65 + (j / steps) * 0.5) + breeze);
          p.y -= step * step * 9.81;
          p.z += step * step * (draft * (s - 0.32) + 0.062 * Math.sin(t * 1.73 + phase + s));
        }
      }
      for (let pass = 0; pass < 12; pass++) {
        for (const rope of ropes) for (let j = 1; j <= steps; j++) constrain(rope[j - 1], rope[j], segment);
        constrain(left, right, 2 * span);
      }
    }
    direction.subVectors(right.p, left.p).normalize();
    frame.quaternion.setFromUnitVectors(rightAxis, direction);
    frame.position
      .lerpVectors(left.p, right.p, 0.5)
      .add(direction.set(0, -offset, 0).applyQuaternion(frame.quaternion));
    let index = 0;
    for (const rope of ropes)
      for (let j = 1; j <= steps; j++) {
        const a = rope[j - 1].p,
          b = rope[j].p;
        unit.position.lerpVectors(a, b, 0.5);
        direction.subVectors(b, a);
        unit.scale.y = direction.length() + 0.003;
        unit.quaternion.setFromUnitVectors(up, direction.normalize());
        unit.updateMatrix();
        links.setMatrixAt(index++, unit.matrix);
      }
    links.instanceMatrix.needsUpdate = true;
  };
}
