"""Repair only planar cap triangulation of the preserved legacy OneWall model.
No smoothing, hull, voxel remeshing, dimensional scaling or engraving removal.
"""
import pathlib,zipfile,xml.etree.ElementTree as ET,json,hashlib,collections
import numpy as np,trimesh,manifold3d,shapely
from shapely.geometry import LineString,Polygon
from shapely.ops import polygonize
R=pathlib.Path(r'D:\Development\OneWall');OUT=R/'publish/bundle';SRC=R/'publish/bbstusioFile.3mf';NS={'c':'http://schemas.microsoft.com/3dmanufacturing/core/2015/02'}
with zipfile.ZipFile(SRC) as z:
 root=ET.fromstring(z.read('3D/Objects/object_3.model'))
 vertices=np.array([[float(e.get(k)) for k in ('x','y','z')] for e in root.findall('.//c:vertex',NS)])
 faces=np.array([[int(e.get(k)) for k in ('v1','v2','v3')] for e in root.findall('.//c:triangle',NS)])
legacy_floor = np.isclose(vertices[:,2], -35.0499992, atol=1e-7)
assert int(legacy_floor.sum()) == 521 and np.max(np.abs(vertices[legacy_floor,:2])) < 20
vertices[legacy_floor,2] = -59.8  # intended 0.2mm recess, not TextGeometry default 50mm extrusion
m=trimesh.Trimesh(vertices,faces,process=True);v=m.vertices;f=m.faces;zs=[float(v[:,2].min()),float(v[:,2].max())]
planar=np.array([np.all(abs(v[f][:,:,2]-z)<1e-7,axis=1) for z in zs]);keep=f[~planar.any(axis=0)]
edges=np.vstack([keep[:,[0,1]],keep[:,[1,2]],keep[:,[2,0]]]);u,c=np.unique(np.sort(edges,axis=1),axis=0,return_counts=True);assert not np.any(c>2);boundary=u[c==1]
newtri=list(v[keep]);regions=[]
for z in zs:
 be=boundary[np.all(abs(v[boundary][:,:,2]-z)<1e-7,axis=1)]
 assert all(c==2 for c in collections.Counter(be.flatten()).values())
 polys=list(polygonize([LineString(v[e,:2]) for e in be]));shells=[Polygon(p.exterior) for p in polys]
 selected=[p for p in polys if sum(s.covers(p.representative_point()) for s in shells)%2==1]
 for p in selected:
  for tri in shapely.get_parts(shapely.constrained_delaunay_triangles(p)):
   xy=np.array(tri.exterior.coords)[:3];newtri.append(np.column_stack([xy,np.full(3,z)]))
 regions.append({'z':z,'boundary_edges':len(be),'selected_regions':len(selected),'selected_area':sum(p.area for p in selected)})
tri=np.array(newtri);repaired=trimesh.Trimesh(tri.reshape(-1,3),np.arange(len(tri)*3).reshape(-1,3),process=True)
repaired.fix_normals(multibody=True)
assert repaired.is_watertight and repaired.is_winding_consistent
assert np.all(repaired.area_faces>1e-12)
solid=manifold3d.Manifold(manifold3d.Mesh(np.asarray(repaired.vertices,dtype=np.float32),np.asarray(repaired.faces,dtype=np.uint32)))
assert solid.status()==manifold3d.Error.NoError,solid.status()
assert len(repaired.split())==1
# Re-serialization through float32 STL must remain valid, too.
placed=repaired.copy();placed.apply_translation([90,90,60]);stl=placed.export(file_type='stl');stlpath=OUT/'onewall-vase-repaired.stl';stlpath.write_bytes(stl)
reload=trimesh.load(stlpath,force='mesh',process=True);assert reload.is_watertight and reload.is_winding_consistent
# Preserve original project metadata/geometry placement and candidate print settings.
source3mf=OUT/'onewall-vase-candidate.3mf'
mesh=root.find('.//c:mesh',NS);mesh.clear();xmlns=NS['c'];vs=ET.SubElement(mesh,'{'+xmlns+'}vertices');fs=ET.SubElement(mesh,'{'+xmlns+'}triangles')
for p in repaired.vertices:ET.SubElement(vs,'{'+xmlns+'}vertex',dict(zip(('x','y','z'),map(lambda x:format(x,'.10g'),p))))
for t in repaired.faces:ET.SubElement(fs,'{'+xmlns+'}triangle',dict(zip(('v1','v2','v3'),map(str,t))))
ET.register_namespace('',xmlns);ET.register_namespace('p','http://schemas.microsoft.com/3dmanufacturing/production/2015/06');ET.register_namespace('BambuStudio','http://schemas.bambulab.com/package/2021')
with zipfile.ZipFile(source3mf) as z,zipfile.ZipFile(OUT/'onewall-vase-repaired.3mf','w',zipfile.ZIP_DEFLATED) as dest:
 for e in z.infolist():dest.writestr(e,ET.tostring(root,encoding='utf-8',xml_declaration=True) if e.filename=='3D/Objects/object_3.model' else z.read(e.filename))
report={'status':'geometry repaired; slicer and physical verification pending','inspection_date':'2026-11-09','source':str(SRC),'source_sha256':hashlib.sha256(SRC.read_bytes()).hexdigest(),'method':'Retain all non-cap triangles, rebuild only planar minimum/maximum-Z caps with constrained triangulation from existing boundary loops; nested loops retain engraving counters. Fix winding. No smoothing or scaling.','original_faces':len(f),'preserved_noncap_faces':len(keep),'repaired_faces':len(repaired.faces),'vertices':len(repaired.vertices),'regions':regions,'bounds':repaired.bounds.tolist(),'dimensions_mm':repaired.extents.tolist(),'volume_mm3':float(repaired.volume),'corrected_input_signed_volume_mm3':float(m.volume),'watertight':repaired.is_watertight,'winding_consistent':repaired.is_winding_consistent,'components':len(repaired.split()),'manifold_status':str(solid.status()),'stl_roundtrip_watertight':reload.is_watertight,'engraving_preservation':'Letter XY outlines and outer wall unchanged. 521 signature-floor vertices corrected from 24.9500008mm to intended 0.2mm recess. Three.js r160 requires TextGeometry height, not depth.','engraving_depth_mm':0.2,'old_engraving_depth_mm':24.9500008,'solid_floor_above_signature_mm_at_three_0_2mm_layers':0.4,'notes':['Original source unchanged. No new release version assigned by repair. Parent must assign canonical release metadata and slice.','Existing model dimensions and original 3MF placement retained. Not current SCAD defaults.']}
for name in ['onewall-vase-repaired.stl','onewall-vase-repaired.3mf']:report[name+'_sha256']=hashlib.sha256((OUT/name).read_bytes()).hexdigest()
(OUT/'onewall-vase-repaired-validation.json').write_text(json.dumps(report,indent=2),encoding='utf8');print(json.dumps(report,indent=2))


