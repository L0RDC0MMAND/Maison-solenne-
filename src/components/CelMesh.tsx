import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import {
  DEFAULT_INK_COLOR,
  createCelMaterial,
  createOutlineMaterial,
  createSmoothOutlineGeometry,
} from '../shaders/celOutlineShader';

export interface CelMeshProps {
  geometry: THREE.BufferGeometry;
  color: THREE.ColorRepresentation;
  shadowColor?: THREE.ColorRepresentation;
  highlightColor?: THREE.ColorRepresentation;
  inkColor?: THREE.ColorRepresentation;
  lightDir: THREE.Vector3;
  bands: number;
  outlineThickness: number;
  hatching: boolean;
  rimStrength?: number;
  creaseThreshold?: number;
  edgeOpacity?: number;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number | [number, number, number];
  castShadow?: boolean;
  receiveShadow?: boolean;
}

export function CelMesh({
  geometry,
  color,
  shadowColor,
  highlightColor,
  inkColor = DEFAULT_INK_COLOR,
  lightDir,
  bands,
  outlineThickness,
  hatching,
  rimStrength = 0.35,
  creaseThreshold = 25,
  edgeOpacity = 0.72,
  position,
  rotation,
  scale,
  castShadow = true,
  receiveShadow = true,
}: CelMeshProps) {
  const celMaterial = useMemo(
    () =>
      createCelMaterial({
        color,
        shadowColor,
        highlightColor,
        inkColor,
        lightDir,
        bands,
        rimStrength,
        hatching,
      }),
    [color, shadowColor, highlightColor, inkColor, lightDir, bands, rimStrength, hatching]
  );

  const outlineMaterial = useMemo(
    () =>
      createOutlineMaterial({
        color: inkColor,
        thickness: outlineThickness,
      }),
    [inkColor, outlineThickness]
  );

  const outlineGeometry = useMemo(() => createSmoothOutlineGeometry(geometry), [geometry]);

  const edgesGeometry = useMemo(() => {
    if (creaseThreshold === undefined || creaseThreshold < 0) return null;
    return new THREE.EdgesGeometry(geometry, creaseThreshold);
  }, [geometry, creaseThreshold]);

  useEffect(() => {
    return () => {
      celMaterial.dispose();
      outlineMaterial.dispose();
    };
  }, [celMaterial, outlineMaterial]);

  useEffect(() => {
    return () => {
      outlineGeometry.dispose();
    };
  }, [outlineGeometry]);

  useEffect(() => {
    return () => {
      edgesGeometry?.dispose();
    };
  }, [edgesGeometry]);

  return (
    <group position={position} rotation={rotation} scale={scale}>
      <mesh
        geometry={geometry}
        material={celMaterial}
        castShadow={castShadow}
        receiveShadow={receiveShadow}
      />
      {outlineThickness > 0 && (
        <mesh geometry={outlineGeometry} material={outlineMaterial} />
      )}
      {edgesGeometry && (
        <lineSegments geometry={edgesGeometry}>
          <lineBasicMaterial color={inkColor} transparent opacity={edgeOpacity} />
        </lineSegments>
      )}
    </group>
  );
}
