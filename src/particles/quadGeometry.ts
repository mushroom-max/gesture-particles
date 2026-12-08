import {
  Float32BufferAttribute,
  InstancedBufferGeometry,
} from 'three';

/** 单位四边形，顶点坐标直接作为 [-0.5, 0.5] 的局部坐标使用。 */
export function createInstancedQuad(instanceCount: number): InstancedBufferGeometry {
  const geometry = new InstancedBufferGeometry();

  geometry.setAttribute(
    'position',
    new Float32BufferAttribute(
      [
        -0.5, -0.5, 0,
        0.5, -0.5, 0,
        0.5, 0.5, 0,
        -0.5, 0.5, 0,
      ],
      3,
    ),
  );
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.instanceCount = instanceCount;

  return geometry;
}
