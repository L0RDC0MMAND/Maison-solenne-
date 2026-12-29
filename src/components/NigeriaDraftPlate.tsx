import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { Html } from '@react-three/drei';
import {
  NIGERIA_GRID,
  PLATE_TOP_Y,
  projectLonLat,
} from '../data/nigeriaGrid';
import { DEFAULT_INK_COLOR } from '../shaders/celOutlineShader';

export interface NigeriaDraftPlateProps {
  showDiscos: boolean;
  showStateLabels: boolean;
}

export function NigeriaDraftPlate({
  showDiscos,
  showStateLabels,
}: NigeriaDraftPlateProps) {
  // Extruded Nigeria border topographic plate
  const { plateGeometry, borderEdgeGeometry, plateOutlineGeo } = useMemo(() => {
    const shape = new THREE.Shape();
    NIGERIA_GRID.borderCoords.forEach(([lon, lat], i) => {
      const [x, z] = projectLonLat(lon, lat);
      // Shape is in XY plane; rotated -PI/2 around X maps (x, y) -> (x, -y) on XZ
      if (i === 0) shape.moveTo(x, -z);
      else shape.lineTo(x, -z);
    });
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: PLATE_TOP_Y,
      bevelEnabled: false,
    });
    geo.rotateX(-Math.PI / 2);
    geo.computeVertexNormals();

    const edges = new THREE.EdgesGeometry(geo, 18);

    // Subtle crisp top border contour slightly elevated so ink reads sharply
    const topPts = NIGERIA_GRID.borderCoords.map(([lon, lat]) => {
      const [x, z] = projectLonLat(lon, lat);
      return new THREE.Vector3(x, PLATE_TOP_Y + 0.004, z);
    });
    const contour = new THREE.BufferGeometry().setFromPoints(topPts);

    return {
      plateGeometry: geo,
      borderEdgeGeometry: edges,
      plateOutlineGeo: contour,
    };
  }, []);

  // River Niger & Benue hydrography lines
  const riverGeometries = useMemo(() => {
    return NIGERIA_GRID.rivers.map((river) => {
      const pts = river.coordinates.map(([lon, lat]) => {
        const [x, z] = projectLonLat(lon, lat);
        return new THREE.Vector3(x, PLATE_TOP_Y + 0.012, z);
      });
      const curve = new THREE.CatmullRomCurve3(pts);
      return {
        name: river.name,
        tube: new THREE.TubeGeometry(curve, Math.max(24, pts.length * 4), 0.048, 6, false),
      };
    });
  }, []);

  // DisCo zone watercolor-ink shapes
  const discoMeshes = useMemo(() => {
    return NIGERIA_GRID.discos.map((disco) => {
      const shape = new THREE.Shape();
      disco.polygon.forEach(([lon, lat], i) => {
        const [x, z] = projectLonLat(lon, lat);
        if (i === 0) shape.moveTo(x, -z);
        else shape.lineTo(x, -z);
      });
      shape.closePath();
      const geo = new THREE.ShapeGeometry(shape);
      geo.rotateX(-Math.PI / 2);
      const edges = new THREE.EdgesGeometry(geo, 1);
      return { ...disco, geo, edges };
    });
  }, []);

  // Engineering lat/lon graticule grid (every 2 degrees)
  const graticuleGeo = useMemo(() => {
    const verts: number[] = [];
    const y = 0.002;
    const minLon = 2;
    const maxLon = 15;
    const minLat = 3.5;
    const maxLat = 14.5;

    for (let lon = 2; lon <= 14; lon += 2) {
      const [x1, z1] = projectLonLat(lon, minLat);
      const [x2, z2] = projectLonLat(lon, maxLat);
      verts.push(x1, y, z1, x2, y, z2);
    }
    for (let lat = 4; lat <= 14; lat += 2) {
      const [x1, z1] = projectLonLat(minLon, lat);
      const [x2, z2] = projectLonLat(maxLon, lat);
      verts.push(x1, y, z1, x2, y, z2);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    return geo;
  }, []);

  // Subtle compass rose geometry at bottom-left margin
  const compassPos = useMemo(() => projectLonLat(3.0, 4.9), []);
  const compassGeo = useMemo(() => {
    const r = 0.65;
    const pts = [
      // North needle
      0, 0, -r, 0, 0, r * 0.45,
      -r * 0.55, 0, 0, r * 0.55, 0, 0,
      0, 0, -r, -0.11, 0, -r + 0.24,
      0, 0, -r, 0.11, 0, -r + 0.24,
    ];
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    return geo;
  }, []);

  // Graticule margin tick labels
  const lonLabels = useMemo(
    () => [4, 6, 8, 10, 12, 14].map((lon) => ({ lon, pos: projectLonLat(lon, 3.6) })),
    []
  );
  const latLabels = useMemo(
    () => [4, 6, 8, 10, 12, 14].map((lat) => ({ lat, pos: projectLonLat(2.05, lat) })),
    []
  );

  useEffect(() => {
    return () => {
      plateGeometry.dispose();
      borderEdgeGeometry.dispose();
      plateOutlineGeo.dispose();
      riverGeometries.forEach((r) => r.tube.dispose());
      discoMeshes.forEach((d) => {
        d.geo.dispose();
        d.edges.dispose();
      });
      graticuleGeo.dispose();
      compassGeo.dispose();
    };
  }, [plateGeometry, borderEdgeGeometry, plateOutlineGeo, riverGeometries, discoMeshes, graticuleGeo, compassGeo]);

  return (
    <group>
      {/* Faint lat/lon engineering graticule */}
      <lineSegments geometry={graticuleGeo}>
        <lineBasicMaterial color={DEFAULT_INK_COLOR} transparent opacity={0.11} />
      </lineSegments>

      {/* Margin coordinate labels */}
      {lonLabels.map(({ lon, pos }) => (
        <Html
          key={`lon-${lon}`}
          position={[pos[0], 0.02, pos[1]]}
          center
          zIndexRange={[1, 10]}
        >
          <span className="graticule-label">{lon}°E</span>
        </Html>
      ))}
      {latLabels.map(({ lat, pos }) => (
        <Html
          key={`lat-${lat}`}
          position={[pos[0], 0.02, pos[1]]}
          center
          zIndexRange={[1, 10]}
        >
          <span className="graticule-label">{lat}°N</span>
        </Html>
      ))}

      {/* Paper shadow catcher underneath the Nigeria relief plate */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.004, 0]} receiveShadow>
        <planeGeometry args={[34, 28]} />
        <shadowMaterial transparent opacity={0.15} color="#5e4b38" />
      </mesh>

      {/* Extruded Nigeria limestone/vellum drafting plate */}
      <mesh geometry={plateGeometry} castShadow receiveShadow>
        <meshStandardMaterial color="#ece3d3" roughness={0.94} metalness={0} />
      </mesh>
      <lineSegments geometry={borderEdgeGeometry}>
        <lineBasicMaterial color={DEFAULT_INK_COLOR} transparent opacity={0.55} />
      </lineSegments>
      <lineLoop geometry={plateOutlineGeo}>
        <lineBasicMaterial color={DEFAULT_INK_COLOR} transparent opacity={0.78} />
      </lineLoop>

      {/* Soft DisCo zone ink washes (toggleable) */}
      {showDiscos &&
        discoMeshes.map((d) => (
          <group key={d.id} position={[0, PLATE_TOP_Y + 0.005, 0]}>
            <mesh geometry={d.geo}>
              <meshBasicMaterial
                color={d.color}
                transparent
                opacity={0.11}
                depthWrite={false}
              />
            </mesh>
            <lineSegments geometry={d.edges}>
              <lineBasicMaterial color={d.color} transparent opacity={0.35} />
            </lineSegments>
          </group>
        ))}

      {/* River Niger & River Benue ink ribbons */}
      {riverGeometries.map((r) => (
        <mesh key={r.name} geometry={r.tube}>
          <meshBasicMaterial color="#7b99a6" transparent opacity={0.52} />
        </mesh>
      ))}

      {/* Minimalist compass rose on bottom-left margin */}
      <group position={[compassPos[0], 0.015, compassPos[1]]}>
        <lineSegments geometry={compassGeo}>
          <lineBasicMaterial color={DEFAULT_INK_COLOR} transparent opacity={0.62} />
        </lineSegments>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.001, 0]}>
          <ringGeometry args={[0.26, 0.28, 32]} />
          <meshBasicMaterial color={DEFAULT_INK_COLOR} transparent opacity={0.35} />
        </mesh>
        <Html position={[0, 0.02, -0.84]} center zIndexRange={[1, 10]}>
          <span className="compass-n">N</span>
        </Html>
      </group>

      {/* Subtle State Name Annotations */}
      {showStateLabels &&
        NIGERIA_GRID.states.map((st) => {
          const [x, z] = projectLonLat(st.coordinates[0], st.coordinates[1]);
          return (
            <Html
              key={st.name}
              position={[x, PLATE_TOP_Y + 0.02, z]}
              center
              zIndexRange={[1, 8]}
            >
              <span className="state-label">{st.name}</span>
            </Html>
          );
        })}
    </group>
  );
}
