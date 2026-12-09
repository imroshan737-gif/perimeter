import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';

interface BuildingVizProps {
  intrusionActive: boolean;
  securityState: string;
}

const BuildingViz: React.FC<BuildingVizProps> = ({ intrusionActive, securityState }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [currentFloor, setCurrentFloor] = React.useState(1);

  useEffect(() => {
    if (!containerRef.current) return;

    const width = containerRef.current.clientWidth;
    const height = containerRef.current.clientHeight;

    // Scene setup
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0B0B0C');

    // Camera setup - Isometric feel
    const aspect = width / height;
    const d = 10;
    const camera = new THREE.OrthographicCamera(-d * aspect, d * aspect, d, -d, 1, 1000);
    camera.position.set(20, 20, 20);
    camera.lookAt(0, 0, 0);

    // Renderer
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(width, height);
    containerRef.current.appendChild(renderer.domElement);

    // Building layout
    const buildingGroup = new THREE.Group();
    scene.add(buildingGroup);

    // Helper to create wireframe rooms
    const createRoom = (w: number, h: number, d: number, x: number, y: number, z: number, color = '#FFFFFF') => {
      const geometry = new THREE.BoxGeometry(w, h, d);
      const edges = new THREE.EdgesGeometry(geometry);
      const line = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.3 }));
      line.position.set(x, y, z);

      // Semi-transparent floor
      const planeGeom = new THREE.PlaneGeometry(w, d);
      const planeMat = new THREE.MeshBasicMaterial({ color: '#1C1C1E', side: THREE.DoubleSide, transparent: true, opacity: 0.2 });
      const plane = new THREE.Mesh(planeGeom, planeMat);
      plane.rotation.x = Math.PI / 2;
      plane.position.set(x, y - h/2, z);

      buildingGroup.add(line);
      buildingGroup.add(plane);
      return { line, plane, y };
    };

    // Create Floor 1
    createRoom(12, 4, 8, 0, 2, 0, '#4A4A4A'); // Main Hall
    createRoom(4, 4, 4, -8, 2, 2, '#4A4A4A'); // Office 1
    createRoom(4, 4, 4, -8, 2, -2, '#4A4A4A'); // Server Room
    createRoom(4, 4, 4, 8, 2, 0, '#4A4A4A'); // Lobby

    // Create Floor 2
    createRoom(12, 4, 8, 0, 6, 0, '#6A6A6A'); // Tech Lab
    createRoom(4, 4, 4, 8, 6, 2, '#6A6A6A');  // Secure Storage
    createRoom(4, 4, 4, -8, 6, 2, '#6A6A6A'); // Archive

    // Wall separating Server Room and Office 1
    const wallGeom = new THREE.BoxGeometry(0.5, 4, 4);
    const wallMat = new THREE.MeshBasicMaterial({ color: '#2C2C2C', transparent: true, opacity: 0.5 });
    const wall = new THREE.Mesh(wallGeom, wallMat);
    wall.position.set(-6, 2, 0);
    buildingGroup.add(wall);

    // Sensor Marker
    const sensorGeom = new THREE.SphereGeometry(0.3, 16, 16);
    const sensorMat = new THREE.MeshBasicMaterial({ color: '#C6F432' });
    const sensor = new THREE.Mesh(sensorGeom, sensorMat);
    sensor.position.set(-8, 2, 2); // Positioned in Office 1
    buildingGroup.add(sensor);

    // Alarm indicator
    const alarmGeom = new THREE.BoxGeometry(4.1, 4.1, 4.1);
    const alarmEdges = new THREE.EdgesGeometry(alarmGeom);
    const alarmLine = new THREE.LineSegments(alarmEdges, new THREE.LineBasicMaterial({ color: '#FF0000', transparent: true, opacity: 0 }));
    alarmLine.position.set(-8, 2, 2);
    buildingGroup.add(alarmLine);

    // Animation loop
    let frame = 0;
    const animate = () => {
      requestAnimationFrame(animate);
      frame += 0.01;

      // Subtle building rotation
      buildingGroup.rotation.y += 0.001;

      // Floor visibility toggle
      buildingGroup.children.forEach((child: any) => {
        if (child.position.y > 0) { // Only toggle building parts
          const floorY = child.position.y < 5 ? 1 : 2;
          child.visible = currentFloor === floorY;
        }
      });

      // Handle intrusion visual state
      if (intrusionActive) {
        const pulse = (Math.sin(frame * 10) + 1) / 2;
        sensor.material.color.setRGB(1, 0, 0);
        alarmLine.material.opacity = pulse * 0.8;
        alarmLine.scale.set(1 + pulse * 0.1, 1 + pulse * 0.1, 1 + pulse * 0.1);
      } else {
        sensor.material.color.setHex(0xC6F432);
        alarmLine.material.opacity = 0;
      }

      // If disarmed, fade building more
      buildingGroup.children.forEach((child: any) => {
        if (child.material && child !== sensor && child !== alarmLine) {
          child.material.opacity = securityState === 'disarmed' ? 0.1 : 0.3;
        }
      });

      renderer.render(scene, camera);
    };

    animate();

    // Cleanup
    return () => {
      renderer.dispose();
      if (containerRef.current) {
        containerRef.current.removeChild(renderer.domElement);
      }
    };
  }, [intrusionActive, securityState, currentFloor]);

  return (
    <div ref={containerRef} className="w-full h-full min-h-[350px] relative overflow-hidden">
      {/* Floor selector */}
      <div className="absolute top-4 right-4 z-10 flex gap-1 bg-perimeter-gray-900/80 backdrop-blur-sm rounded border border-perimeter-gray-700 p-1">
        <button
          onClick={() => setCurrentFloor(1)}
          className={`px-3 py-1 text-[10px] font-mono uppercase tracking-widest rounded transition-colors ${
            currentFloor === 1 ? 'bg-perimeter-lime text-perimeter-black' : 'text-perimeter-gray-400 hover:text-perimeter-lime'
          }`}
        >
          Floor 1
        </button>
        <button
          onClick={() => setCurrentFloor(2)}
          className={`px-3 py-1 text-[10px] font-mono uppercase tracking-widest rounded transition-colors ${
            currentFloor === 2 ? 'bg-perimeter-lime text-perimeter-black' : 'text-perimeter-gray-400 hover:text-perimeter-lime'
          }`}
        >
          Floor 2
        </button>
      </div>

      <div className="absolute top-4 left-4 font-mono text-[10px] text-perimeter-gray-400 space-y-1 pointer-events-none uppercase tracking-widest">
        <div>Isometric Building Visualization</div>
        <div>Sensor: BCM_PIN_04 (Office 1)</div>
        <div className="flex items-center gap-2">
            <span className={`w-1.5 h-1.5 rounded-full ${intrusionActive ? 'bg-red-500 animate-pulse' : 'bg-perimeter-lime'}`} />
            <span>Zone A-1 Status: {intrusionActive ? 'BREACH' : 'SECURE'}</span>
        </div>
      </div>
    </div>
  );
};

export default BuildingViz;