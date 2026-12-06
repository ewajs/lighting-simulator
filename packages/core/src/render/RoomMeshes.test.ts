import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { emptyScene, room } from '../test-fixtures';
import { addWindow } from '../windows';
import { zoneOpenings } from '../zones';
import { RoomMeshes } from './RoomMeshes';

/** The area of a mesh's triangles, in m². */
function area(mesh: THREE.Mesh): number {
  const geometry = mesh.geometry.toNonIndexed();
  const position = geometry.getAttribute('position') as THREE.BufferAttribute;
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  let total = 0;
  for (let i = 0; i < position.count; i += 3) {
    a.fromBufferAttribute(position, i);
    b.fromBufferAttribute(position, i + 1);
    c.fromBufferAttribute(position, i + 2);
    total += new THREE.Triangle(a, b, c).getArea();
  }
  return total;
}

describe('RoomMeshes', () => {
  it('cuts a hole for each window in its own surface only', () => {
    // DEFAULT_ROOM is 5 × 4 × 2.7 m; a 1.2 m window on the back wall, a 0.9 m skylight.
    const scene = addWindow(addWindow(emptyScene, 'window', 'w'), 'skylight', 's');
    const meshes = new RoomMeshes();
    meshes.update(room, scene.windows, [], 'realistic', () => undefined);
    const areas = meshes.group.children.map((mesh) => area(mesh as THREE.Mesh));
    // Floor, ceiling, back, front, left and right, in the order RoomMeshes builds them;
    // positions are 32-bit floats.
    const expected = [5 * 4, 5 * 4 - 0.9 * 0.9, 5 * 2.7 - 1.2 * 1.2, 5 * 2.7, 4 * 2.7, 4 * 2.7];
    areas.forEach((value, i) => expect(value).toBeCloseTo(expected[i]!, 5));
    meshes.dispose();
  });

  it('cuts a door as a notch in its wall’s bottom edge, overlapping doors as one (ADR 0087)', () => {
    // A 0.9 × 2.05 m door and a 2.5 × 2.2 m garage door, apart, then a second door over the first.
    let scene = addWindow(emptyScene, 'door', 'd', { position: { x: -1.5, y: 0, z: 0 } });
    scene = addWindow(scene, 'garage-door', 'g', { position: { x: 1, y: 0, z: 0 } });
    scene = addWindow(scene, 'door', 'e', { position: { x: -1.2, y: 0, z: 0 } });
    const meshes = new RoomMeshes();
    meshes.update(room, scene.windows, [], 'realistic', () => undefined);
    const back = area(meshes.group.children[2] as THREE.Mesh);
    // The two small doors span x from −1.95 to −0.75: 1.2 m, 2.05 m high.
    expect(back).toBeCloseTo(5 * 2.7 - 1.2 * 2.05 - 2.5 * 2.2, 5);
    meshes.dispose();
  });

  it('finishes a zone’s floor apart, and opens the ceiling of one open to the sky, at its edge (ADR 0089)', () => {
    // A zone over the right 2 m, the whole depth: its floor finished, open to the sky.
    const zone = {
      id: 'p',
      name: 'Patio',
      position: { x: 1.5, y: 0, z: 0 },
      width: 2,
      depth: 4,
      open: true,
      floor: { color: '#777777', reflectance: 0.2 },
    };
    const meshes = new RoomMeshes();
    const scene = { room, zones: [zone] };
    meshes.update(room, zoneOpenings(scene), [zone], 'realistic', () => undefined);
    const byArea = meshes.group.children.map((mesh) => area(mesh as THREE.Mesh));
    // Floor (the room's, then the zone's), ceiling with the open part left out, then the walls.
    expect(byArea[0]).toBeCloseTo(3 * 4, 5);
    expect(byArea[1]).toBeCloseTo(2 * 4, 5);
    expect(byArea[2]).toBeCloseTo(3 * 4, 5);
    const zoneFloor = meshes.group.children[1] as THREE.Mesh;
    expect((zoneFloor.material as THREE.MeshStandardMaterial).color.getHexString()).toBe('777777');
    meshes.dispose();
  });
});
