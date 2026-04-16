'use client';

import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

const FIELD_SIZE = 10;
const FIELD_DEPTH = 0.16;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function moistureToColor(moisturePercent) {
  const moisture = clamp(Number(moisturePercent) || 0, 0, 100) / 100;
  const hue = 0.08 + moisture * 0.27;
  const saturation = 0.62;
  const lightness = 0.26 + moisture * 0.22;
  return new THREE.Color().setHSL(hue, saturation, lightness);
}

export default function FieldZone3DMap({
  zoneMoisture,
  zoneStates,
  className = 'h-80 w-full overflow-hidden rounded-2xl border border-emerald-200/80 bg-[radial-gradient(circle_at_top,#ebf8e6,#d9ebd4_42%,#c5dfbf)]',
}) {
  const containerRef = useRef(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
    camera.position.set(0, 8.4, 8.4);
    camera.lookAt(0, 0, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 6;
    controls.maxDistance = 20;
    controls.minPolarAngle = 0.35;
    controls.maxPolarAngle = 1.45;
    controls.target.set(0, 0, 0);
    controls.update();

    renderer.domElement.style.cursor = 'grab';
    const onPointerDown = () => {
      renderer.domElement.style.cursor = 'grabbing';
    };
    const onPointerUp = () => {
      renderer.domElement.style.cursor = 'grab';
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointerleave', onPointerUp);

    const ambient = new THREE.AmbientLight(0xffffff, 0.58);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.05);
    keyLight.position.set(6, 10, 8);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xb4f0cf, 0.45);
    fillLight.position.set(-7, 6, -4);
    scene.add(fillLight);

    const boardMaterial = new THREE.MeshStandardMaterial({
      color: '#8ca178',
      roughness: 0.9,
      metalness: 0.04,
    });
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(FIELD_SIZE + 0.2, FIELD_DEPTH, FIELD_SIZE + 0.2),
      boardMaterial
    );
    board.position.y = -0.12;
    board.receiveShadow = true;
    scene.add(board);

    const zoneGeometry = new THREE.BoxGeometry(FIELD_SIZE / 2, FIELD_DEPTH, FIELD_SIZE);
    const zoneAMaterial = new THREE.MeshStandardMaterial({
      color: moistureToColor(zoneMoisture?.zoneA),
      roughness: 0.84,
      metalness: 0.03,
    });
    const zoneBMaterial = new THREE.MeshStandardMaterial({
      color: moistureToColor(zoneMoisture?.zoneB),
      roughness: 0.84,
      metalness: 0.03,
    });

    const zoneA = new THREE.Mesh(zoneGeometry, zoneAMaterial);
    zoneA.position.set(-FIELD_SIZE / 4, 0, 0);
    zoneA.castShadow = true;
    zoneA.receiveShadow = true;
    scene.add(zoneA);

    const zoneB = new THREE.Mesh(zoneGeometry, zoneBMaterial);
    zoneB.position.set(FIELD_SIZE / 4, 0, 0);
    zoneB.castShadow = true;
    zoneB.receiveShadow = true;
    scene.add(zoneB);

    const zoneAOutlineMaterial = new THREE.LineBasicMaterial({ color: '#2e9dff', transparent: true, opacity: 0.0 });
    const zoneBOutlineMaterial = new THREE.LineBasicMaterial({ color: '#2e9dff', transparent: true, opacity: 0.0 });

    const zoneAOutline = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(FIELD_SIZE / 2, FIELD_DEPTH + 0.03, FIELD_SIZE)),
      zoneAOutlineMaterial
    );
    zoneAOutline.position.set(-FIELD_SIZE / 4, 0.01, 0);
    scene.add(zoneAOutline);

    const zoneBOutline = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(FIELD_SIZE / 2, FIELD_DEPTH + 0.03, FIELD_SIZE)),
      zoneBOutlineMaterial
    );
    zoneBOutline.position.set(FIELD_SIZE / 4, 0.01, 0);
    scene.add(zoneBOutline);

    const divider = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, FIELD_DEPTH + 0.02, FIELD_SIZE + 0.01),
      new THREE.MeshStandardMaterial({ color: '#4d5f47', roughness: 0.7, metalness: 0.08 })
    );
    divider.position.y = 0.01;
    divider.receiveShadow = true;
    scene.add(divider);

    const fieldOutline = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(FIELD_SIZE + 0.2, FIELD_DEPTH + 0.01, FIELD_SIZE + 0.2)),
      new THREE.LineBasicMaterial({ color: '#3f4d3f' })
    );
    fieldOutline.position.y = -0.12;
    scene.add(fieldOutline);

    const stemMaterial = new THREE.MeshStandardMaterial({ color: '#4c7f3b', roughness: 0.86, metalness: 0.02 });
    const leafMaterial = new THREE.MeshStandardMaterial({ color: '#3ca055', roughness: 0.72, metalness: 0.02 });
    const leafMaterialAlt = new THREE.MeshStandardMaterial({ color: '#2f8f49', roughness: 0.74, metalness: 0.02 });
    const moundMaterial = new THREE.MeshStandardMaterial({ color: '#7a6b51', roughness: 0.95, metalness: 0.01 });

    const createPlant = () => {
      const plant = new THREE.Group();

      const mound = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), moundMaterial);
      mound.scale.set(1.4, 0.45, 1.1);
      mound.position.y = 0.06;
      mound.castShadow = true;
      mound.receiveShadow = true;
      plant.add(mound);

      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.035, 0.34, 10), stemMaterial);
      stem.position.y = 0.23;
      stem.castShadow = true;
      plant.add(stem);

      const leafGeometry = new THREE.ConeGeometry(0.065, 0.23, 8);
      const addLeaf = (angle, elevation, yawOffset, material) => {
        const leaf = new THREE.Mesh(leafGeometry, material);
        leaf.position.set(Math.cos(angle) * 0.06, elevation, Math.sin(angle) * 0.06);
        leaf.rotation.set(Math.PI / 2.2, angle + yawOffset, Math.PI / 2);
        leaf.scale.set(1.0, 1.0, 0.62);
        leaf.castShadow = true;
        plant.add(leaf);
      };

      addLeaf(0.0, 0.31, 0.1, leafMaterial);
      addLeaf(1.22, 0.29, 0.15, leafMaterialAlt);
      addLeaf(2.42, 0.3, -0.08, leafMaterial);
      addLeaf(3.65, 0.28, 0.04, leafMaterialAlt);
      addLeaf(4.86, 0.305, -0.12, leafMaterial);

      const topLeaf = new THREE.Mesh(leafGeometry, leafMaterialAlt);
      topLeaf.position.set(0, 0.36, 0.0);
      topLeaf.rotation.set(Math.PI / 2.05, 0.0, Math.PI / 2);
      topLeaf.scale.set(0.82, 0.86, 0.54);
      topLeaf.castShadow = true;
      plant.add(topLeaf);

      return plant;
    };

    const plantA = createPlant();
    plantA.position.set(-FIELD_SIZE / 4, 0.02, 0.5);
    plantA.scale.setScalar(1.75);
    scene.add(plantA);

    const plantB = createPlant();
    plantB.position.set(FIELD_SIZE / 4, 0.02, -0.5);
    plantB.scale.setScalar(1.75);
    scene.add(plantB);

    const clock = new THREE.Clock();

    const resize = () => {
      if (!container) return;
      const width = Math.max(container.clientWidth, 1);
      const height = Math.max(container.clientHeight, 1);
      renderer.setSize(width, height, true);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    };

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(container);
    resize();

    let frameId = 0;
    const animate = () => {
      const t = clock.getElapsedTime();
      plantA.rotation.z = Math.sin(t * 1.3) * 0.03;
      plantB.rotation.z = Math.sin(t * 1.3 + 1.2) * 0.03;

      const zoneAOn = (zoneStates?.['Zone A'] || 'OFF') === 'ON';
      const zoneBOn = (zoneStates?.['Zone B'] || 'OFF') === 'ON';
      const pulse = 0.35 + 0.3 * (0.5 + 0.5 * Math.sin(t * 2.8));
      zoneAOutlineMaterial.opacity = zoneAOn ? pulse : 0.0;
      zoneBOutlineMaterial.opacity = zoneBOn ? pulse : 0.0;

      controls.update();
      renderer.render(scene, camera);
      frameId = window.requestAnimationFrame(animate);
    };
    animate();

    return () => {
      window.cancelAnimationFrame(frameId);
      resizeObserver.disconnect();
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointerleave', onPointerUp);

      scene.traverse((obj) => {
        if (obj.isMesh) {
          if (obj.geometry) obj.geometry.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else if (obj.material) {
            obj.material.dispose();
          }
        }
      });

      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [zoneMoisture?.zoneA, zoneMoisture?.zoneB, zoneStates?.['Zone A'], zoneStates?.['Zone B']]);

  return (
    <div
      ref={containerRef}
      className={className}
    />
  );
}
