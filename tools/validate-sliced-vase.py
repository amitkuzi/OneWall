import pathlib,re,json,hashlib
p=pathlib.Path(r'D:\Development\OneWall\publish\bundle\sliced-final');s=(p/'plate_1.gcode').read_text();b=re.split(r'; Z_HEIGHT: ([\d.]+)\n',s);layers=[]
for i in range(1,len(b),2):
 z=float(b[i]);body=b[i+1];features=re.findall(r'^; FEATURE: (.+)',body,re.M);zs=[float(x) for x in re.findall(r'^G[01]\b[^\n]*\bZ([\d.]+)',body,re.M)];layers.append({'z':z,'features':sorted(set(features)),'z_move_count':len(zs)})
result=json.loads((p/'result.json').read_text());report={'status':'sliced successfully; physical printing not performed','slicer':'Bambu Studio 02.08.02.61','return_code':result['return_code'],'warning':result['sliced_plates'][0]['warning_message'],'first_layers':layers[:4],'spiral_wall_after_floor':all(not any(f not in ['Outer wall','Custom'] for f in l['features']) for l in layers if l['z']>0.6),'layer_markers_including_end':len(layers),'max_model_z':120,'grams':result['sliced_plates'][0]['filaments'][0]['total_used_g'],'estimated_total_seconds':result['sliced_plates'][0]['total_predication'],'gcode_sha256':hashlib.sha256((p/'plate_1.gcode').read_bytes()).hexdigest()};(p/'layer-validation.json').write_text(json.dumps(report,indent=2));print(json.dumps(report,indent=2))
import matplotlib;matplotlib.use('Agg');import matplotlib.pyplot as plt
from matplotlib.collections import LineCollection
fig,axs=plt.subplots(2,2,figsize=(12,10));x=y=0
for i,ax in enumerate(axs.flat):
 seg=[]
 for line in b[2+2*i].splitlines():
  if not re.match(r'^G[01]\s',line):continue
  vals={k:float(v) for k,v in re.findall(r'([XYE])(-?(?:\d*\.)?\d+)',line)};nx=vals.get('X',x);ny=vals.get('Y',y)
  if vals.get('E',0)>0 and ('X'in vals or 'Y'in vals):seg.append([(x,y),(nx,ny)])
  x,y=nx,ny
 ax.add_collection(LineCollection(seg,linewidths=.22,colors='#173d5c'));ax.set_xlim(20,160);ax.set_ylim(30,150);ax.set_aspect('equal');ax.set_title(f'Layer {i+1}, Z={layers[i]["z"]} mm');ax.set_xlabel('X (mm)');ax.set_ylabel('Y (mm)')
fig.suptitle('OneWall repaired vase: actual Bambu extrusion paths\n0.2 mm engraved first layer; sealed floor above; spiral starts layer 4');fig.tight_layout();fig.savefig(p/'layer-preview.png',dpi=160)

