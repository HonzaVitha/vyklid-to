"""Run with pyosmium, numpy and pyproj on Geofabrik Czechia 2026-12-28 OSM extract. Output to roads.cpp."""
import osmium as o, pyproj,numpy as np,sys,struct
proj=pyproj.Transformer.from_crs(4326,5514,always_xy=True)
speeds=dict(motorway=115,trunk=90,primary=73,secondary=62,tertiary=54,residential=28,living_street=12,unclassified=37)
for k in list(speeds)[:5]:speeds[k+'_link']=38
f=sys.stdout.buffer
buf=[]
def flush():
 if not buf:return
 t=np.array(buf,dtype='i8,i4,i4')
 idx=t['f0']>0
 x,y=proj.transform(t['f1'][idx]*1e-7,t['f2'][idx]*1e-7)
 t['f1'][idx]=np.rint(-x);t['f2'][idx]=np.rint(-y)
 f.write(t.tobytes());buf.clear()
proc=o.FileProcessor(sys.argv[1]).with_locations('sparse_mem_array').with_filter(o.filter.EntityFilter(o.osm.WAY)).with_filter(o.filter.TagFilter(*[('highway',k) for k in speeds]))
for w in proc:
 t=w.tags; k=t['highway']
 if t.get('motorcar',t.get('motor_vehicle',t.get('vehicle',t.get('access','yes')))) in ('no','private','agricultural','forestry') or t.get('area')=='yes':continue
 speed=speeds[k]
 lim=t.get('maxspeed','')
 if lim.isdigit():speed=max(8,min(speed,int(lim)))
 one=t.get('oneway','yes' if k=='motorway' or t.get('junction')=='roundabout' else 'no')
 ns=[(n.ref,n.x,n.y) for n in w.nodes if n.location.valid()]
 if len(ns)<2:continue
 if one=='-1':ns.reverse()
 buf.append((0,speed, int(one in ('yes','1','true','-1'))+2*int(k.startswith(('motorway','trunk')))))
 buf.extend(ns)
 if len(buf)>250000:flush()
flush()
