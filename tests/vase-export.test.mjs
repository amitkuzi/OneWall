import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import vm from 'node:vm';
import { validateClosedMesh, carveVaseMesh } from '../assets/vase-export.js';
let pass=0;const check=(name,fn)=>{fn();pass++;console.log('  OK '+name);};
const cube={p:[0,0,0, 1,0,0, 1,1,0, 0,1,0, 0,0,1, 1,0,1, 1,1,1, 0,1,1],i:[0,2,1,0,3,2,4,5,6,4,6,7,0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7]};
check('closed real cube volume',()=>assert.ok(Math.abs(validateClosedMesh(cube)-1)<1e-10));
for(const [name,mesh] of [['open',{...cube,i:cube.i.slice(3)}],['empty',{p:[],i:[]}],['NaN',{...cube,p:[NaN,...cube.p.slice(1)]}],['degenerate',{...cube,i:[0,0,1,...cube.i.slice(3)]}],['wrong winding',{...cube,i:[0,1,2,...cube.i.slice(3)]}]])check(name+' fails',()=>assert.throws(()=>validateClosedMesh(mesh)));
check('missing engine fails',()=>assert.throws(()=>carveVaseMesh(null,cube,cube),/engine/));
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const sig=html.slice(html.indexOf('function makeSigCarveGeometry()'),html.indexOf('// Build the geometry shared by STL, STEP and 3MF'));
let captured,translation;
class Text {constructor(text,options){captured=options;}center(){}rotateY(){}translate(...x){translation=x;}computeVertexNormals(){} }
const ctx={P:{sealed:false,sig_enabled:true,sig_text:'Test',sig_depth:0.2,sig_size:4},svaseFont:{},TextGeometry:Text,mergeVertices:g=>g,console};vm.createContext(ctx);vm.runInContext(sig,ctx);
check('r160 explicit height prevents default50mm',()=>{ctx.makeSigCarveGeometry();assert.equal(captured.height,0.5);assert.equal(captured.depth,undefined);assert.ok(Math.abs(translation[2]+0.05)<1e-10);});
check('missing font fails closed',()=>{ctx.svaseFont=null;assert.throws(()=>ctx.makeSigCarveGeometry(),/font/);ctx.svaseFont={};});
check('disabled signature intentionally returns null',()=>{ctx.P.sig_enabled=false;assert.equal(ctx.makeSigCarveGeometry(),null);ctx.P.sig_enabled=true;});
check('zero depth fails',()=>{ctx.P.sig_depth=0;assert.throws(()=>ctx.makeSigCarveGeometry(),/depth/);ctx.P.sig_depth=0.2;});
// Execute the actual shared browser orchestration, not just a source regex.
const prep=html.slice(html.indexOf('async function prepareExportRoot('),html.indexOf('function disposeExportRoot('));
let disposed=0;Object.assign(ctx,{MODE:{mode:'onewall'},FP:{enabled:false},MF:null,printGroup:{raw:true},binMesh:{geometry:{}},stats:{},performance,requestAnimationFrame:f=>f(),geomToMesh:()=>cube,carveVaseMesh,makeSigCarveGeometry:()=>({dispose(){disposed++;}})});
vm.runInContext(prep,ctx);
for(const fmt of ['STL','STEP','3MF']) {const out=await ctx.prepareOrReport(fmt);assert.equal(out,null);pass++;console.log('  OK '+fmt+' blocks when engraving engine unavailable');}
check('failed export disposes cutter',()=>assert.equal(disposed,3));
ctx.FP.enabled=true;assert.equal(await ctx.prepareOrReport('STL'),null);assert.match(ctx.stats.textContent,/has not loaded/);pass++;console.log('  OK 45° fins never fall back to a part without fins');ctx.FP.enabled=false;
let MF=null;try {const mod=process.env.MANIFOLD_JS?await import(pathToFileURL(process.env.MANIFOLD_JS).href):await import('manifold-3d');MF=await mod.default();MF.setup();}catch{console.log('  SKIP actual manifold subtraction: MANIFOLD_JS unavailable');}
if(MF){
 const shifted=(dx,dy,dz)=>({...cube,p:cube.p.map((x,i)=>x+[dx,dy,dz][i%3])});
 check('actual manifold subtraction gives closed positive reduced volume',()=>{const out=carveVaseMesh(MF,cube,shifted(0.5,0.5,-0.5));assert.ok(Math.abs(validateClosedMesh(out)-0.875)<1e-6);});
 check('no-overlap fails closed',()=>assert.throws(()=>carveVaseMesh(MF,cube,shifted(3,3,3)),/remove/));
 check('empty result fails closed',()=>assert.throws(()=>carveVaseMesh(MF,cube,cube)));
 check('invalid body fails closed',()=>assert.throws(()=>carveVaseMesh(MF,{...cube,i:cube.i.slice(3)},cube)));
}
console.log(`${pass} passed, 0 failed`);
