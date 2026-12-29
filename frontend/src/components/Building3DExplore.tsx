import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

interface Building3DExploreProps {
  onPositionUpdate?: (pos: { x: number; y: number; z: number; floor: number; room: string }) => void;
}

const Building3DExplore: React.FC<Building3DExploreProps> = ({ onPositionUpdate }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isLocked, setIsLocked] = useState(false);
  const [currentRoom, setCurrentRoom] = useState('Outside Entrance');
  const [currentFloorNum, setCurrentFloorNum] = useState(1);

  useEffect(() => {
    if (!containerRef.current) return;

    const container = containerRef.current;
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    // Scene setup
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x87CEEB); // Sky blue exterior

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const camera = new THREE.PerspectiveCamera(75, width / height, 0.1, 500);
    camera.position.set(0, 1.7, 18);

    // Lighting matching reference photos
    const ambient = new THREE.AmbientLight(0xffffff, 0.7);
    scene.add(ambient);

    const sun = new THREE.DirectionalLight(0xfff8e7, 1.5);
    sun.position.set(25, 40, 20);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 2048;
    sun.shadow.mapSize.height = 2048;
    scene.add(sun);

    const materials = {
      concrete: new THREE.MeshStandardMaterial({ color: 0x555555, roughness: 0.8 }),
      concreteLight: new THREE.MeshStandardMaterial({ color: 0x777777, roughness: 0.7 }),
      charcoal: new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.9 }),
      glass: new THREE.MeshStandardMaterial({ color: 0x88aacc, roughness: 0.1, metalness: 0.8, transparent: true, opacity: 0.35, side: THREE.DoubleSide }),
      oak: new THREE.MeshStandardMaterial({ color: 0x8b6914, roughness: 0.7 }),
      oakDark: new THREE.MeshStandardMaterial({ color: 0x5d4510, roughness: 0.75 }),
      stone: new THREE.MeshStandardMaterial({ color: 0xd4d4c8, roughness: 0.8 }),
      metalBlack: new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.4, metalness: 0.9 }),
      tile: new THREE.MeshStandardMaterial({ color: 0x1e1e2f, roughness: 0.6 }),
      carpet: new THREE.MeshStandardMaterial({ color: 0x2d2d35, roughness: 0.9 }),
      grass: new THREE.MeshStandardMaterial({ color: 0x2d4a2d, roughness: 1.0 }),
      serverBlack: new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.3, metalness: 0.8 }),
      ledBlue: new THREE.MeshStandardMaterial({ color: 0x00aaff, emissive: 0x00aaff, emissiveIntensity: 0.8 })
    };

    const building = new THREE.Group();
    scene.add(building);

    const colliders: THREE.Box3[] = [];

    const createBox = (w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material, addCollider = true) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      building.add(mesh);

      if (addCollider) {
        const box = new THREE.Box3().setFromObject(mesh);
        colliders.push(box);
      }
      return mesh;
    };

    // ================= BUILDING GEOMETRY (STRICTLY 2 FLOORS + ROOF) =================
    const W = 22; // Building width
    const D = 18; // Building depth
    const FH = 4; // Floor height

    // Ground Plane & Walkway
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), materials.grass);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.02;
    ground.receiveShadow = true;
    scene.add(ground);

    const walkway = new THREE.Mesh(new THREE.PlaneGeometry(10, 16), materials.stone);
    walkway.rotation.x = -Math.PI / 2;
    walkway.position.set(0, 0, 10);
    walkway.receiveShadow = true;
    scene.add(walkway);

    // --- GROUND FLOOR (Y: 0 to 4) ---
    // Floor Slab & Ceiling Slab
    createBox(W, 0.3, D, 0, -0.15, 0, materials.concreteLight, true);
    createBox(W, 0.3, D, 0, FH - 0.15, 0, materials.concreteLight, true);

    // Exterior Walls (with doors/windows gaps)
    createBox(W, FH, 0.3, 0, FH/2, -D/2, materials.concrete, true); // Back wall
    createBox(0.3, FH, D, -W/2, FH/2, 0, materials.concrete, true); // Left wall
    createBox(0.3, FH, D, W/2, FH/2, 0, materials.concrete, true);  // Right wall
    // Front wall split for 3.5m glass entrance doors
    createBox(7.25, FH, 0.3, -7.375, FH/2, D/2, materials.concrete, true);
    createBox(7.25, FH, 0.3, 7.375, FH/2, D/2, materials.concrete, true);
    // Glass double entrance doors
    createBox(3.5, 2.8, 0.1, 0, 1.4, D/2, materials.glass, false);

    // Entrance Canopy & Columns (Ref image 01, 02)
    createBox(8, 0.4, 5, 0, FH + 1.0, D/2 + 2.5, materials.charcoal, false);
    createBox(0.3, FH + 1.0, 0.3, -3.7, (FH + 1.0)/2, D/2 + 2.0, materials.metalBlack, true);
    createBox(0.3, FH + 1.0, 0.3, 3.7, (FH + 1.0)/2, D/2 + 2.0, materials.metalBlack, true);

    // Interior Layout - Ground Floor
    // Main Lobby & Corridor Floor tiles
    createBox(14, 0.05, 14, 0, 0.02, 0, materials.tile, false);

    // Central Reception Desk & Wood-slat feature wall (Ref image 03, 04)
    createBox(3.2, 1.1, 1.0, 0, 0.55, -1.5, materials.charcoal, true);
    createBox(3.2, 0.1, 1.0, 0, 1.1, -1.5, materials.oak, false);
    // Slat feature wall behind reception
    for (let i = -1.5; i <= 1.5; i += 0.2) {
      createBox(0.08, 3.5, 0.15, i, 1.75, -3.8, materials.oakDark, false);
    }

    // Ground Floor Offices (Left & Right partitions with 1.2m open doorways)
    // Left Office Wall separating Lobby (-6 to 6)
    createBox(0.3, FH, 8, -5, FH/2, 1, materials.concrete, true);
    // Right Office / Server Room Wall
    createBox(0.3, FH, 8, 5, FH/2, 1, materials.concrete, true);

    // Server Room Enclosure (Back Right)
    createBox(6, FH, 0.3, 8, FH/2, -5, materials.concrete, true);
    // Server Racks with blue LEDs
    for (let i = 0; i < 3; i++) {
      createBox(1.2, 3, 0.8, 6.5 + i * 1.5, 1.5, -6.5, materials.serverBlack, true);
      createBox(1.0, 2.6, 0.05, 6.5 + i * 1.5, 1.5, -6.1, materials.ledBlue, false);
    }

    // Staircase to First Floor (Ref image 07) - Dual flight / straight rise at Left side
    for (let i = 0; i < 16; i++) {
      createBox(2.2, 0.25, 0.6, -8.5, (i + 1) * 0.125, -4 + (i * 0.35), materials.stone, true);
    }
    // Staircase Landing
    createBox(2.5, 0.3, 2.5, -8.5, 2.1, 2.0, materials.stone, true);


    // --- FIRST FLOOR (Y: 4 to 8) ---
    const F2Y = FH;
    // Ceiling slab for Floor 2
    createBox(W, 0.3, D, 0, F2Y + FH - 0.15, 0, materials.concreteLight, true);

    // Exterior Walls Floor 2
    createBox(W, FH, 0.3, 0, F2Y + FH/2, -D/2, materials.concrete, true);
    createBox(0.3, FH, D, -W/2, F2Y + FH/2, 0, materials.concrete, true);
    createBox(0.3, FH, D, W/2, F2Y + FH/2, 0, materials.concrete, true);
    createBox(W, FH, 0.3, 0, F2Y + FH/2, D/2, materials.concrete, true);

    // First Floor Interior Corridor & Offices (Ref image 08)
    createBox(14, 0.05, 14, 0, F2Y + 0.02, 0, materials.tile, false);
    // Left & Right Partition Walls
    createBox(0.3, FH, 12, -5, F2Y + FH/2, 0, materials.concrete, true);
    createBox(0.3, FH, 12, 5, F2Y + FH/2, 0, materials.concrete, true);

    // Security Room (Front Right on First Floor)
    createBox(5, FH, 0.3, 7.5, F2Y + FH/2, 6, materials.concrete, true);
    createBox(0.3, FH, 5, 5, F2Y + FH/2, 7.5, materials.concrete, true);


    // ================= FIRST-PERSON PLAYER & CONTROLS =================
    const playerPos = new THREE.Vector3(0, 1.7, 16); // Start outside entrance
    const euler = new THREE.Euler(0, 0, 0, 'YXZ');
    const move = { forward: false, backward: false, left: false, right: false };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'KeyW' || e.code === 'ArrowUp') move.forward = true;
      if (e.code === 'KeyS' || e.code === 'ArrowDown') move.backward = true;
      if (e.code === 'KeyA' || e.code === 'ArrowLeft') move.left = true;
      if (e.code === 'KeyD' || e.code === 'ArrowRight') move.right = true;
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'KeyW' || e.code === 'ArrowUp') move.forward = false;
      if (e.code === 'KeyS' || e.code === 'ArrowDown') move.backward = false;
      if (e.code === 'KeyA' || e.code === 'ArrowLeft') move.left = false;
      if (e.code === 'KeyD' || e.code === 'ArrowRight') move.right = false;
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    const handleMouseMove = (e: MouseEvent) => {
      if (document.pointerLockElement !== container) return;
      euler.y -= e.movementX * 0.002;
      euler.x -= e.movementY * 0.002;
      euler.x = Math.max(-Math.PI / 2.2, Math.min(Math.PI / 2.2, euler.x));
      camera.quaternion.setFromEuler(euler);
    };
    window.addEventListener('mousemove', handleMouseMove);

    const handleClick = () => {
      if (document.pointerLockElement !== container) {
        container.requestPointerLock();
      }
    };
    container.addEventListener('click', handleClick);

    const handleLockChange = () => {
      setIsLocked(document.pointerLockElement === container);
    };
    document.addEventListener('pointerlockchange', handleLockChange);

    // Determine current room & floor based on X, Y, Z coordinates
    const updateRoomAndTelemetry = (pos: THREE.Vector3) => {
      let floor = 1;
      if (pos.y >= 3.5 && pos.y < 7.5) floor = 2;
      if (pos.y >= 7.5) floor = 3;

      setCurrentFloorNum(floor);

      let roomName = 'Outside Entrance';
      if (pos.z > 9) {
        roomName = 'Outside Entrance Walkway';
      } else if (floor === 1) {
        if (pos.x > 5 && pos.z < -3) roomName = 'Server Room';
        else if (pos.x < -4) roomName = 'Office Wing (Left)';
        else if (pos.x > 4) roomName = 'Office Wing (Right)';
        else if (pos.z > -3 && pos.z < 4) roomName = 'Lobby / Main Reception';
        else roomName = 'Ground Floor Corridor';
      } else if (floor === 2) {
        if (pos.x > 4 && pos.z > 4) roomName = 'Security Room';
        else if (pos.x < -4) roomName = 'First Floor Office Left';
        else if (pos.x > 4) roomName = 'First Floor Office Right';
        else roomName = 'First Floor Corridor / Landing';
      }

      setCurrentRoom(roomName);

      if (onPositionUpdate) {
        onPositionUpdate({ x: pos.x, y: pos.y, z: pos.z, floor, room: roomName });
      }
    };

    // Animation / Movement Loop with Collision Detection
    let animationFrameId: number;
    const animate = () => {
      animationFrameId = requestAnimationFrame(animate);

      if (document.pointerLockElement === container) {
        const speed = 0.08;
        const v = new THREE.Vector3();
        if (move.forward) v.z -= 1;
        if (move.backward) v.z += 1;
        if (move.left) v.x -= 1;
        if (move.right) v.x += 1;
        v.normalize();
        v.applyEuler(new THREE.Euler(0, euler.y, 0));

        const nextPos = playerPos.clone().add(v.multiplyScalar(speed));

        // Staircase vertical transition & floor height clamping
        if (nextPos.x < -7 && nextPos.x > -10 && nextPos.z > -5 && nextPos.z < 4) {
          // On staircase zone, smoothly step up/down based on Z
          const stairProgress = (nextPos.z + 4) / 9; // 0 to 1
          const targetY = 1.7 + Math.min(4, Math.max(0, stairProgress * 4));
          nextPos.y = targetY;
        } else {
          // Normal floor height clamp
          if (playerPos.y >= 3.5 && playerPos.y < 7.5) {
            nextPos.y = 5.7; // Floor 2 eye height
          } else {
            nextPos.y = 1.7; // Ground floor eye height
          }
        }

        // Box collision check against colliders
        const pRadius = 0.35;
        const playerBox = new THREE.Box3(
          new THREE.Vector3(nextPos.x - pRadius, nextPos.y - 1.7, nextPos.z - pRadius),
          new THREE.Vector3(nextPos.x + pRadius, nextPos.y, nextPos.z + pRadius)
        );

        let collided = false;
        for (const box of colliders) {
          if (box.intersectsBox(playerBox)) {
            collided = true;
            break;
          }
        }

        if (!collided) {
          playerPos.copy(nextPos);
          updateRoomAndTelemetry(playerPos);
        }
      }

      camera.position.copy(playerPos);
      renderer.render(scene, camera);
    };
    animate();

    const handleResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('mousemove', handleMouseMove);
      container.removeEventListener('click', handleClick);
      document.removeEventListener('pointerlockchange', handleLockChange);
      window.removeEventListener('resize', handleResize);
      renderer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div ref={containerRef} className="relative w-full h-full min-h-[500px] bg-sky-300 cursor-crosshair">
      {/* Center Crosshair */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10">
        <div className="w-1.5 h-1.5 bg-perimeter-lime rounded-full opacity-80 border border-black" />
      </div>

      {/* Live HUD Telemetry overlay */}
      <div className="absolute top-4 left-4 z-20 bg-black/75 text-white p-4 rounded font-mono text-xs space-y-1.5 shadow-2xl border border-perimeter-gray-800 backdrop-blur">
        <div className="text-perimeter-lime font-bold uppercase tracking-wider flex items-center justify-between gap-4">
          <span>First-Person 3D Simulation</span>
          <span className={`w-2.5 h-2.5 rounded-full ${isLocked ? 'bg-perimeter-lime animate-pulse' : 'bg-yellow-500'}`} />
        </div>
        <div className="text-xs opacity-90">Floor: <span className="text-perimeter-lime font-bold">Floor {currentFloorNum}</span></div>
        <div className="text-xs opacity-90">Current Room: <span className="text-white font-bold">{currentRoom}</span></div>
        <div className="text-xs text-perimeter-gray-400 pt-1 border-t border-gray-700">
          {isLocked ? '🟢 Pointer Locked (Active)' : '🟡 Click canvas to enter 3D explore'}
        </div>
      </div>
    </div>
  );
};

export default Building3DExplore;