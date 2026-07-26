from pathlib import Path
from PIL import Image, ImageDraw
import numpy as np
import torch
from segment_anything import sam_model_registry, SamPredictor

ROOT=Path('D:/ai/kaltsit-companion')
ckpt=ROOT/'assets/live2d/models/sam_vit_b_01ec64.pth'
src=ROOT/'assets/live2d/variants/05-swimsuit.png'
out=ROOT/'assets/live2d/psd-work/swimsuit/sam-tests'
out.mkdir(parents=True,exist_ok=True)
rgba=np.array(Image.open(src).convert('RGBA'))
white=np.full_like(rgba[:,:,:3],255)
a=rgba[:,:,3:4]/255.0
rgb=(rgba[:,:,:3]*a+white*(1-a)).astype(np.uint8)
h,w=rgb.shape[:2]
model=sam_model_registry['vit_b'](checkpoint=str(ckpt)); model.to('cpu')
p=SamPredictor(model); p.set_image(rgb)
# Percent boxes and positive point at part center. image-left/right naming.
prompts={
'Ear_L':((.26,.01,.43,.105),(.34,.055)), 'Ear_R':((.57,.01,.74,.105),(.66,.055)),
'Face':((.34,.085,.66,.195),(.50,.15)),
'Hair_Front':((.30,.04,.70,.16),(.50,.09)), 'Hair_Side_L':((.21,.08,.43,.20),(.30,.145)), 'Hair_Side_R':((.57,.08,.79,.20),(.70,.145)),
'Arm_L':((.04,.18,.32,.50),(.22,.32)), 'Arm_R':((.68,.18,.96,.50),(.78,.32)),
'Hand_L':((.03,.44,.16,.53),(.09,.49)), 'Hand_R':((.84,.44,.97,.53),(.91,.49)),
'Swimsuit_Top':((.28,.19,.72,.32),(.50,.275)), 'Swimsuit_Bottom':((.27,.37,.73,.47),(.50,.43)),
'Leg_L':((.22,.43,.51,.96),(.39,.66)), 'Leg_R':((.49,.43,.78,.96),(.61,.66)),
'Shoe_L':((.34,.84,.50,.98),(.43,.94)), 'Shoe_R':((.50,.84,.66,.98),(.57,.94)),
'Pouch_L':((.17,.37,.34,.44),(.25,.41)), 'ThighStrap_R':((.50,.48,.76,.56),(.63,.515)),
}
entries=[]
for name,(b,pnt) in prompts.items():
 box=np.array([b[0]*w,b[1]*h,b[2]*w,b[3]*h],dtype=np.float32)
 point=np.array([[pnt[0]*w,pnt[1]*h]],dtype=np.float32)
 masks,scores,_=p.predict(point_coords=point,point_labels=np.array([1]),box=box,multimask_output=True)
 for i,(m,score) in enumerate(zip(masks,scores)):
  # restrict to approved source alpha; SAM may include white background.
  m=m & (rgba[:,:,3]>0)
  layer=np.zeros_like(rgba); layer[m]=rgba[m]
  path=out/f'{name}_{i}_s{score:.3f}.png'; Image.fromarray(layer).save(path)
  # build enlarged tile
  im=Image.fromarray(layer); im.thumbnail((190,270),Image.Resampling.LANCZOS)
  tile=Image.new('RGB',(220,320),'white'); d=ImageDraw.Draw(tile)
  for y in range(0,280,20):
   for x in range(0,220,20):
    if (x//20+y//20)%2: d.rectangle((x,y,x+19,y+19),fill=(225,225,225))
  tile.paste(im,((220-im.width)//2,(280-im.height)//2),im)
  d.text((5,287),f'{name} #{i} {score:.3f}',fill='black')
  entries.append(tile)
cols=6; rows=(len(entries)+cols-1)//cols
sheet=Image.new('RGB',(cols*220,rows*320),(200,200,200))
for i,t in enumerate(entries): sheet.paste(t,((i%cols)*220,(i//cols)*320))
sheet.save(out/'sam-prompt-candidates.jpg',quality=94)
print(out/'sam-prompt-candidates.jpg',len(entries))
