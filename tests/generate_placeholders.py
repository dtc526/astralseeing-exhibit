"""Create original, synthetic abstract landscape studies (not real photography)."""
from pathlib import Path
import numpy as np
from PIL import Image
import json
root=Path(__file__).resolve().parents[1]
# night / coastal / desert / blue hour / fog / monochrome palettes
palettes=[
((7,20,30),(67,110,122),(211,178,123)),
((20,27,36),(99,118,141),(214,188,168)),
((33,23,31),(142,87,78),(239,185,122)),
((11,24,22),(63,106,91),(187,203,166)),
((18,18,30),(80,82,133),(200,178,221)),
((27,27,25),(132,127,114),(225,214,177)),
((9,22,32),(55,94,122),(213,216,195)),
((21,25,29),(105,125,137),(222,228,214)),
((43,24,25),(149,88,64),(237,183,123)),
((17,23,30),(73,89,123),(174,195,233)),
((22,22,26),(88,88,96),(224,220,212)),
((9,21,25),(61,106,113),(191,229,218))]
sizes=[(1600,1067),(1067,1600),(1500,1000),(1280,1280),(1600,1000),(1050,1400),(1600,1067),(1200,1500),(1500,1000),(1280,1280),(1000,1500),(1600,1067)]
records=[]
for i, (pal,(w,h)) in enumerate(zip(palettes,sizes)):
    rng=np.random.default_rng(1964+i*27)
    x,y=np.meshgrid(np.linspace(0,1,w,dtype=np.float32),np.linspace(0,1,h,dtype=np.float32))
    dark,mid,light=map(lambda c:np.array(c,dtype=np.float32),pal)
    horizon=.53+rng.uniform(-.09,.13); cx=.5+rng.uniform(-.28,.28); cy=horizon-.18
    skyglow=np.exp(-((x-cx)**2/.16+(y-cy)**2/.09))
    mist=np.exp(-((y-horizon)/.15)**2)
    t=np.clip(.10+.70*skyglow+.24*mist,0,1)
    rgb=dark[None,None,:]*(1-t[:,:,None])+mid[None,None,:]*t[:,:,None]
    rgb+=skyglow[:,:,None]**3*(light-mid)[None,None,:]*.6
    # drifting, irregular long-exposure cloud bands from low-frequency waves
    cloud=np.zeros_like(x)
    for k in range(6):
        cloud+=np.sin((x*(k+2)*1.3+y*(k+4)*7.2+rng.uniform(-3,3))*np.pi)/(k+2)
    cloud*=np.maximum(0,1-y/horizon)
    rgb+=cloud[:,:,None]*np.array([11,13,15],dtype=np.float32)
    if i%3!=1:
        # naturally diffused celestial disc with a slight haze
        radius=.032+rng.uniform(.005,.022)
        d=np.sqrt(((x-cx)*w/h)**2+(y-cy)**2)
        disc=np.clip((radius-d)*h/3,0,1)
        halo=np.exp(-d*d/(radius*radius*6))*.19
        rgb=rgb*(1-halo[:,:,None])+light[None,None,:]*halo[:,:,None]
        rgb=rgb*(1-disc[:,:,None]*.86)+light[None,None,:]*disc[:,:,None]*.86
    # overlapping topography, softened distant ridges, crisp close silhouettes
    for layer in range(5):
        line=np.full(w,horizon+layer*.076,dtype=np.float32)
        for k in range(5):
            line+=np.sin((x[0]*(k+1)*2+rng.uniform(-2,2))*np.pi)*(.025+.015*layer)/(k+1)**1.4
        line+=.03*np.sin(x[0]*14+i)
        alpha=np.clip((y-line[None,:])/(.006 if layer==0 else .0025),0,1)
        mix=(layer+1)/6
        col=mid*(1-mix)+dark*mix
        fog=np.exp(-np.maximum(0,y-line[None,:])/.065)
        terrain=np.broadcast_to(col,rgb.shape).copy()+fog[:,:,None]*(light-mid)[None,None,:]*(.11/(layer+1))
        terrain+=np.sin(x*80+y*60)[:,:,None]*.7
        rgb=rgb*(1-alpha[:,:,None])+terrain*alpha[:,:,None]
    vignette=np.clip(1-.42*((x-.5)**2+(y-.5)**2),.6,1)
    rgb*=vignette[:,:,None]
    rgb+=rng.normal(0,1.9,(h,w,1))
    im=Image.fromarray(np.clip(rgb,0,255).astype(np.uint8))
    name=f"{i+1:02d}.webp"
    im.save(root/"assets/photographs"/name,"WEBP",quality=85,method=6)
    records.append({"id":f"photo-{i+1:02d}","title":f"Placeholder {i+1:02d}","year":None,"artist":"","image":f"assets/photographs/{name}","alt":f"Synthetic atmospheric landscape study {i+1:02d}; prototype placeholder","description":"","wall":["left","back","right"][i//4],"position":i%4,"width":2.05})
cfg=root/"data/exhibition.json"
data=json.loads(cfg.read_text());data["artworks"]=records;data["placeholderMode"]=True
cfg.write_text(json.dumps(data,indent=2)+"\n")
