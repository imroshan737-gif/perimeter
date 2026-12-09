import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import buildingData from '../config/building.json';

const BuildingScene: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [currentFloor] = useState<number>(1);

  useEffect(() => {
    if (!containerRef.current) return;

    const container = containerRef.current;
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0f172a');

    const camera = new THREE.PerspectiveCamera(75, width / height, 0.1, 1000);
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const ambientLight = new THREE.AmbientLight(0xffffff, 1.2);
    scene.add(ambientLight);
    const dirLight = new THREE.DirectionalLight(0xffffff, 1.5);
    dirLight.position.set(20, 40, 20);
    dirLight.castShadow = true;
    scene.add(dirLight);

    const buildingGroup = new THREE.Group();
    scene.add(buildingGroup);

    const WALL_T = 0.25;
    const DOOR_W = 0.9;

    const carpetMat = new THREE.MeshStandardMaterial({ color: '#2a2a36', roughness: 0.9 });
    const tileMat = new THREE.MeshStandardMaterial({ color: '#1a1a2e', roughness: 0.7 });
    const concMat = new THREE.MeshStandardMaterial({ color: '#2a2a2a', roughness: 0.95 });
    const wallMat = new THREE.MeshStandardMaterial({ color: '#4a4a5a', roughness: 0.85 });
    const extWallMat = new THREE.MeshStandardMaterial({ color: '#3a3a4a', roughness: 0.9 });
    const rstrMat = new THREE.MeshStandardMaterial({ color: '#5a2a2a', roughness: 0.8 });
    const glassMat = new THREE.MeshStandardMaterial({ color: '#8aa0c0', roughness: 0.1, metalness: 0.8, transparent: true, opacity: 0.75 });
    const doorMat = new THREE.MeshStandardMaterial({ color: '#2d1b1b', roughness: 0.8 });
    const doorFrmMat = new THREE.MeshStandardMaterial({ color: '#1a1a1a', roughness: 0.9 });
    const lightGlow = new THREE.MeshStandardMaterial({ color: '#fff6e0', emissive: '#fff6e0', emissiveIntensity: 0.9 });

    const colliders: THREE.Box3[] = [];

    const createBox = (w: number, h: number, d: number, x: number, y: number, z: number, material: THREE.Material) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      buildingGroup.add(mesh);
    };

    const addCollider = (x: number, y: number, z: number, w: number, h: number, d: number) => {
      colliders.push(new THREE.Box3(
        new THREE.Vector3(x - w / 2, y, z - d / 2),
        new THREE.Vector3(x + w / 2, y + h, z + d / 2)
      ));
    };

    const addLight = (x: number, y: number, z: number, intensity = 1.4) => {
      const l = new THREE.PointLight(0xfff6e0, intensity, 16);
      l.position.set(x, y, z);
      l.castShadow = true;
      scene.add(l);
      const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.06, 0.2), lightGlow);
      bulb.position.set(x, y, z);
      buildingGroup.add(bulb);
    };

    const addRoomWall = (cx: number, cz: number, ww: number, hh: number, axis: 'x' | 'z', y: number, mat: THREE.Material, doors: any[]) => {
      const door = axis === 'z'
        ? doors.find((dr: any) => Math.abs(dr.position.x - cx) < 0.75)
        : doors.find((dr: any) => Math.abs(dr.position.z - cz) < 0.75);
      const gap = DOOR_W;
      if (door) {
        const leftW = Math.max(0, (ww - gap) / 2);
        if (leftW > 0.25) {
          const off = (ww + gap) / 4;
          const px = axis === 'x' ? cx : cx - off;
          const pz = axis === 'x' ? cz - off : cx;
          createBox(leftW, hh, WALL_T, px, y + hh / 2, pz, mat);
          createBox(leftW, hh, WALL_T, px + 0.15, y + hh / 2, pz + 0.15, mat);
        }
        const f1x = axis === 'x' ? cx - gap / 2 - 0.1 : cx;
        const f1z = axis === 'x' ? cz : cz - gap / 2 - 0.1;
        const f2x = axis === 'x' ? cx + gap / 2 + 0.1 : cx;
        const f2z = axis === 'x' ? cz : cz + gap / 2 + 0.1;
        createBox(0.15, hh, WALL_T + 0.05, f1x, y + hh / 2, f1z, doorFrmMat);
        createBox(0.15, hh, WALL_T + 0.05, f2x, y + hh / 2, f2z, doorFrmMat);
        createBox(axis === 'z' ? gap : WALL_T, hh, axis === 'z' ? WALL_T : gap, axis === 'x' ? cx : cx, y + hh / 2, axis === 'x' ? cz : cz, doorMat);
      } else {
        createBox(ww, hh, WALL_T, cx, y + hh / 2, cz, mat);
      }
    };

    const buildBuilding = () => {
      const floors = buildingData.floors;

      floors.forEach((floor) => {
        const fy = floor.y;
        const fh = floor.level === 2 ? 2 : 4;

        createBox(22, 0.3, 18, 0, fy - 0.15, 0, tileMat);
        if (floor.level < 2) {
          createBox(22, 0.3, 18, 0, fy + fh + 0.15, 0, concMat);
        }

        createBox(22, fh, WALL_T, 0, fy + fh / 2, -9, extWallMat);
        createBox(22, fh, WALL_T, 0, fy + fh / 2, 9, extWallMat);
        createBox(WALL_T, fh, 18, -11, fy + fh / 2, 0, extWallMat);
        createBox(WALL_T, fh, 18, 11, fy + fh / 2, 0, extWallMat);
        addCollider(0, fy, -9, 22, fh, WALL_T);
        addCollider(0, fy, 9, 22, fh, WALL_T);
        addCollider(-11, fy, 0, WALL_T, fh, 18);
        addCollider(11, fy, 0, WALL_T, fh, 18);

        if (floor.level === 0) {
          createBox(4, fh, WALL_T, -3, fy + fh / 2, 9, extWallMat);
          createBox(4, fh, WALL_T, 3, fy + fh / 2, 9, extWallMat);
        }

        if (floor.level < 2) {
          createBox(2, 1.6, 0.2, -4.5, fy + 1.8, -9.1, glassMat);
          createBox(2, 1.6, 0.2, 4.5, fy + 1.8, -9.1, glassMat);
          createBox(0.2, 1.6, 2, -11.1, fy + 1.8, -2.5, glassMat);
          createBox(0.2, 1.6, 2, 11.1, fy + 1.8, 2.5, glassMat);
        }

        addLight(0, fy + fh - 0.5, 0, 1.0);

        floor.rooms.forEach((room: any) => {
          const { w, d } = room.dimensions;
          const { x, z } = room.position;
          const y = fy;
          const hh = room.level === 2 ? 2 : 4;
          const mat = room.restricted ? rstrMat : wallMat;
          const doors = (room.doors || []);
          const hw = w / 2;
          const hd = d / 2;

          const roomFloor = room.restricted
            ? new THREE.MeshStandardMaterial({ color: '#1a1212', roughness: 0.8 })
            : carpetMat;
          createBox(w, 0.12, d, x, y + 0.06, z, roomFloor);

          addRoomWall(x, z - hd, w, hh, 'z', y, mat, doors);
          addRoomWall(x, z + hd, w, hh, 'z', y, mat, doors);
          addRoomWall(x - hw, z, d, hh, 'x', y, mat, doors);
          addRoomWall(x + hw, z, d, hh, 'x', y, mat, doors);
        });
      });
    };

    buildBuilding();

    const pos = { x: 0, y: 0.5, z: 12 };
    const rot = { yaw: 0, pitch: 0 };
    const keys: { [key: string]: boolean } = {};

    const checkCollisions = (p: { x: number; y: number; z: number }) => {
      const box = new THREE.Box3(
        new THREE.Vector3(p.x - 0.32, p.y, p.z - 0.32),
        new THREE.Vector3(p.x + 0.32, p.y + 1.7, p.z + 0.32)
      );
      return colliders.some(c => c.intersectsBox(box));
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      keys[e.code] = true;
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      keys[e.code] = false;
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    const handleMouseMove = (e: MouseEvent) => {
      if (document.pointerLockElement === container) {
        rot.yaw -= e.movementX * 0.003;
        rot.pitch -= e.movementY * 0.003;
        rot.pitch = Math.max(-Math.PI / 2.2, Math.min(Math.PI / 2.2, rot.pitch));
      }
    };
    window.addEventListener('mousemove', handleMouseMove);

    const handleClick = () => {
      container.requestPointerLock();
    };
    container.addEventListener('click', handleClick);

    let animationFrameId: number;
    const animate = () => {
      animationFrameId = requestAnimationFrame(animate);
      const delta = 0.016;
      const speed = 6.0 * delta;

      const forward = new THREE.Vector3(-Math.sin(rot.yaw), 0, -Math.cos(rot.yaw));
      const right = new THREE.Vector3(Math.cos(rot.yaw), 0, -Math.sin(rot.yaw));
      const move = new THREE.Vector3();

      if (keys['KeyW']) move.add(forward);
      if (keys['KeyS']) move.sub(forward);
      if (keys['KeyA']) move.sub(right);
      if (keys['KeyD']) move.add(right);

      if (move.length() > 0) {
        move.normalize().multiplyScalar(speed);
        const nextPos = {
          x: pos.x + move.x,
          y: pos.y,
          z: pos.z + move.z
        };

        if (!checkCollisions(nextPos)) {
          pos.x = nextPos.x;
          pos.z = nextPos.z;
        }
      }

      camera.position.set(pos.x, pos.y, pos.z);
      camera.quaternion.setFromEuler(new THREE.Euler(rot.pitch, rot.yaw, 0, 'YXZ'));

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
      window.removeEventListener('resize', handleResize);
      container.removeEventListener('click', handleClick);
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
      renderer.dispose();
    };
  }, []);

  return (
    <div ref={containerRef} className="relative w-full h-full min-h-[400px] bg-slate-900 cursor-crosshair">
      <div className="absolute top-4 left-4 z-20 bg-black/50 p-4 text-white text-xs font-mono rounded">
        <div className="text-green-400 font-bold uppercase tracking-wider">
          Immersive 3D Intruder Simulation
        </div>
        <div>Current Floor: Floor {currentFloor}</div>
      </div>
    </div>
  );
};

export default BuildingScene;