import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import buildingData from '../config/building.json';

interface Room {
  id: string;
  name: string;
  dimensions: { w: number; h: number; d: number };
  position: { x: number; y: number; z: number };
  restricted: boolean;
}

interface Floor {
  id: string;
  name: string;
  level: number;
  y: number;
  rooms: Room[];
}

interface BuildingData {
  floors: Floor[];
}

const RoomMesh = ({ room }: { room: Room }) => {
  const { w, h, d } = room.dimensions;
  const { x, y, z } = room.position;
  const color = room.restricted ? '#FF4D4D' : '#4A4A4A';

  return (
    <group position={[x, y, z]}>
      {/* Walls/Frame */}
      <mesh>
        <boxGeometry args={[w, h, d]} />
        <meshBasicMaterial color={color} wireframe />
      </mesh>
      {/* Floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -h / 2, 0]}>
        <planeGeometry args={[w, d]} />
        <meshBasicMaterial color="#1C1C1E" side={THREE.DoubleSide} transparent opacity={0.5} />
      </mesh>
    </group>
  );
};

export const Building3D = () => {
  const rooms: Room[] = (buildingData as BuildingData).floors.flatMap((f: Floor) =>
    f.rooms.map((r: Room) => r)
  );

  return (
    <div className="w-full h-full bg-perimeter-black">
      <Canvas camera={{ position: [20, 20, 20], fov: 45 }}>
        <ambientLight intensity={0.5} />
        <pointLight position={[10, 10, 10]} />
        <OrbitControls />
        <group>
          {rooms.map((room) => (
            <RoomMesh key={room.id} room={room} />
          ))}
        </group>
      </Canvas>
    </div>
  );
};
