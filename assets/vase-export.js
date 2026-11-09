// Shared fail-closed vase engraving; geometry data is independent of Three.js.
export function validateClosedMesh({ p, i }) {
  if (!p?.length || p.length % 3 || !i?.length || i.length % 3 || !p.every(Number.isFinite))
    throw new Error('Invalid or empty export mesh');
  const edges = new Map(); let volume = 0;
  for (let t = 0; t < i.length; t += 3) {
    const ids = i.slice(t, t + 3);
    if (ids.some(n => !Number.isInteger(n) || n < 0 || n * 3 >= p.length) || new Set(ids).size !== 3)
      throw new Error('Invalid export triangle');
    const [a,b,c] = ids.map(n => p.slice(3*n,3*n+3));
    const u=b.map((x,k)=>x-a[k]), v=c.map((x,k)=>x-a[k]);
    const cross=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
    if (Math.hypot(...cross) < 1e-12) throw new Error('Degenerate export triangle');
    volume += (a[0]*(b[1]*c[2]-b[2]*c[1])+a[1]*(b[2]*c[0]-b[0]*c[2])+a[2]*(b[0]*c[1]-b[1]*c[0]))/6;
    for(let e=0;e<3;e++) { const x=ids[e], y=ids[(e+1)%3], key=x<y?`${x},${y}`:`${y},${x}`;
      const old=edges.get(key)||[0,0]; old[0]++;old[1]+=x<y?1:-1;edges.set(key,old); }
  }
  if ([...edges.values()].some(([n,d])=>n!==2 || d!==0)) throw new Error('Export mesh is not a closed oriented solid');
  if (!Number.isFinite(volume) || volume <= 0) throw new Error('Export mesh has no positive volume');
  return volume;
}
export function carveVaseMesh(engine, body, cutter) {
  if (!engine?.Mesh || !engine?.Manifold) throw new Error('Geometry engine not loaded; wait and retry export');
  const owned=[];
  const make=data=> { const mesh=new engine.Mesh({numProp:3,vertProperties:Float32Array.from(data.p),triVerts:Uint32Array.from(data.i)});
    mesh.merge();const solid=new engine.Manifold(mesh);owned.push(solid);return solid; };
  const unpack=solid=> { const m=solid.getMesh();return {p:Array.from(m.vertProperties),i:Array.from(m.triVerts)}; };
  try {
    const a=make(body), b=make(cutter); const before=validateClosedMesh(unpack(a));validateClosedMesh(unpack(b));
    const result=a.subtract(b);owned.push(result);const output=unpack(result);const after=validateClosedMesh(output);
    if (before-after <= Math.max(1e-7,before*1e-10)) throw new Error('Engraving did not remove material; check its position and depth');
    return output;
  } finally { for(const solid of owned) solid.delete(); }
}
