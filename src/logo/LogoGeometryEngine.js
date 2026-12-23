import { BufferAttribute, BufferGeometry } from 'three';

// Each vertex stores a distance along the closed curve and its position
// around the tube. No vertex buffers are rebuilt during animation.
export function tubeGeometry(ultra, rings = ultra ? 128 : 72, sides = ultra ? 12 : 7) {
  const points = [], indices = [];
  for (let i=0;i<=rings;i++) {
    for (let j=0;j<sides;j++) {
      const angle = 2*Math.PI*j/sides;
      points.push(i/rings, Math.cos(angle), Math.sin(angle));
      if (i===rings) continue;
      const a=i*sides+j, b=i*sides+(j+1)%sides;
      indices.push(a,b,a+sides,b,b+sides,a+sides);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position',new BufferAttribute(new Float32Array(points),3));
  geometry.setIndex(indices);
  return geometry;
}
