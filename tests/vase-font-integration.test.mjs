// Optional installed-tool integration; set THREE_ROOT and MANIFOLD_JS for release validation.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import vm from 'node:vm';
import { carveVaseMesh, validateClosedMesh } from '../assets/vase-export.js';
if (!process.env.THREE_ROOT || !process.env.MANIFOLD_JS) {
 console.log('SKIP real Three/font integration: set THREE_ROOT and MANIFOLD_JS');
} else {
 const load=p=>import(pathToFileURL(p).href), root=process.env.THREE_ROOT;
 const THREE=await load(join(root,'build/three.module.js'));
 assert.equal(THREE.REVISION,'160');
 const {TextGeometry}=await load(join(root,'examples/jsm/geometries/TextGeometry.js'));
 const {FontLoader}=await load(join(root,'examples/jsm/loaders/FontLoader.js'));
 const {mergeVertices}=await load(join(root,'examples/jsm/utils/BufferGeometryUtils.js'));
 const font=new FontLoader().parse(JSON.parse(readFileSync(join(root,'examples/fonts/helvetiker_regular.typeface.json'),'utf8')));
 const {default:init}=await load(process.env.MANIFOLD_JS);const MF=await init();MF.setup();
 const src=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 const pStart=src.indexOf('const P = {'),pEnd=src.indexOf('\n};',pStart)+3;
 const math=src.slice(src.indexOf('const D2R'),src.indexOf('const canvas'));
 const sig=src.slice(src.indexOf('function makeSigCarveGeometry()'),src.indexOf('// Build the geometry shared by STL, STEP and 3MF'));
 const ctx={THREE,TextGeometry,mergeVertices,svaseFont:font,console};vm.createContext(ctx);
 vm.runInContext(src.slice(pStart,pEnd)+'\n'+math+'\n'+sig+'\nglobalThis.P=P;',ctx);
 const body=ctx.buildGeometry().geom,cut=ctx.makeSigCarveGeometry();cut.computeBoundingBox();
 assert.ok(Math.abs(cut.boundingBox.min.z+0.3)<1e-6);assert.ok(Math.abs(cut.boundingBox.max.z-0.2)<1e-6);
 const data=g=>({p:Array.from(g.attributes.position.array),i:g.index?Array.from(g.index.array):Array.from({length:g.attributes.position.count},(_,i)=>i)});
 const result=carveVaseMesh(MF,data(body),data(cut));
 const volume=validateClosedMesh(result);assert.ok(volume>0);
 const z=result.p.filter((_,i)=>i%3===2);assert.ok(Math.abs(Math.min(...z))<1e-5);assert.ok(Math.abs(Math.max(...z)-ctx.P.height)<1e-5);
 assert.ok(z.some(v=>Math.abs(v-0.2)<1e-5),'real engraved floor at0.2mm');
 assert.ok(!z.some(v=>Math.abs(v-24.95)<1e-5),'no legacy24.95mm cavity');
 ctx.svaseFont=null;assert.throws(()=>ctx.makeSigCarveGeometry(),/font/);
 body.dispose();cut.dispose();
 console.log(`9 passed, 0 failed (actual Three r160 helvetiker + current vase generator + Manifold3D; ${result.i.length/3} triangles; volume ${volume})`);
}
