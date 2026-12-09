import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';

const TestScene: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!containerRef.current) return;
    const container = containerRef.current;

    // Setup
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#333333');

    const camera = new THREE.PerspectiveCamera(75, container.clientWidth / container.clientHeight, 0.1, 1000);
    camera.position.set(0, 2, 5);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(container.clientWidth, container.clientHeight);
    container.appendChild(renderer.domElement);

    // Lighting
    const ambient = new THREE.AmbientLight(0xffffff, 1.0);
    scene.add(ambient);

    // Visible geometry
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(10, 0.1, 10),
      new THREE.MeshStandardMaterial({ color: 0x00ff00 })
    );
    scene.add(floor);

    const wall = new THREE.Mesh(
      new THREE.BoxGeometry(10, 3, 0.1),
      new THREE.MeshStandardMaterial({ color: 0xff0000 })
    );
    wall.position.set(0, 1.5, -5);
    scene.add(wall);

    // Animation
    const animate = () => {
      requestAnimationFrame(animate);
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      renderer.dispose();
      container.removeChild(renderer.domElement);
    };
  }, []);

  return <div ref={containerRef} style={{ width: '100%', height: '500px' }} />;
};

export default TestScene;
