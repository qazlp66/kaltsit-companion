from pathlib import Path
from PIL import Image, ImageDraw
import numpy as np
from scipy.ndimage import distance_transform_edt, binary_dilation
from segment_anything import sam_model_registry, SamPredictor
import json

ROOT=Path('D:/ai/kaltsit-companion')
SRC=ROOT/'assets/live2d/variants/05-swimsuit.png'
OUT=ROOT/'assets/live2d/psd-work/swimsuit-v2'
OUT.mkdir(parents=True,exist_ok=True)
rgba=np.array(Image.open(SRC).convert('RGBA'))
h,w=rgba.shape[:2]
subject=rgba[:,:,3]>0
rgb=rgba[:,:,:3]

white=np.full_like(rgb,255); a=rgba[:,:,3:4]/255.0
sam_rgb=(rgb*a+white*(1-a)).astype(np.uint8)
model=sam_model_registry['vit_b'](checkpoint=str(ROOT/'assets/live2d/models/sam_vit_b_01ec64.pth'))
model.to('cpu'); predictor=SamPredictor(model); predictor.set_image(sam_rgb)

def sam(box,point,index):
    b=np.array([box[0]*w,box[1]*h,box[2]*w,box[3]*h],np.float32)
    p=np.array([[point[0]*w,point[1]*h]],np.float32)
    masks,scores,_=predictor.predict(point_coords=p,point_labels=np.array([1]),box=b,multimask_output=True)
    return masks[index] & subject

def shape(kind,coords):
    im=Image.new('L',(w,h),0); d=ImageDraw.Draw(im)
    if kind=='ellipse': d.ellipse(tuple(round(v*(w if i%2==0 else h)) for i,v in enumerate(coords)),fill=255)
    elif kind=='rect': d.rectangle(tuple(round(v*(w if i%2==0 else h)) for i,v in enumerate(coords)),fill=255)
    elif kind=='poly': d.polygon([(round(x*w),round(y*h)) for x,y in coords],fill=255)
    return np.array(im)>0

def nearest_layer(source_mask,target_mask,alpha=255):
    source_mask=source_mask.astype(bool); target_mask=target_mask.astype(bool)
    if not source_mask.any(): raise RuntimeError('empty source mask')
    _,inds=distance_transform_edt(~source_mask,return_indices=True)
    out=np.zeros_like(rgba)
    yy,xx=np.where(target_mask); sy=inds[0,yy,xx]; sx=inds[1,yy,xx]
    out[yy,xx,:3]=rgb[sy,sx]; out[yy,xx,3]=alpha
    return out

def cut(mask):
    out=np.zeros_like(rgba); m=mask & subject; out[m]=rgba[m]; return out

def dilated_cut(mask,radius=4):
    target=binary_dilation(mask,iterations=radius)
    return nearest_layer(mask,target)

# SAM-derived major parts.
ear_l=sam((.26,.01,.43,.105),(.34,.055),0)
ear_r=sam((.57,.01,.74,.105),(.66,.055),1)
face_visible=sam((.34,.085,.66,.195),(.50,.15),2)
hair_front_sam=sam((.30,.04,.70,.16),(.50,.09),1)
hair_side_l=sam((.21,.08,.43,.20),(.30,.145),0)
hair_side_r=sam((.57,.08,.79,.20),(.70,.145),0)
arm_l=sam((.04,.18,.32,.50),(.22,.32),0)
arm_r=sam((.68,.18,.96,.50),(.78,.32),1)
hand_l=sam((.03,.44,.16,.53),(.09,.49),0)
hand_r=sam((.84,.44,.97,.53),(.91,.49),0)
top=sam((.28,.19,.72,.32),(.50,.275),1)
bottom=sam((.27,.37,.73,.47),(.50,.43),1)
leg_l=sam((.22,.43,.51,.96),(.39,.66),2)
leg_r=sam((.49,.43,.78,.96),(.61,.66),1)
shoe_l=sam((.34,.84,.50,.98),(.43,.94),0)
shoe_r=sam((.50,.84,.66,.98),(.57,.94),0)
pouch=sam((.17,.37,.34,.44),(.25,.41),2)
thighstrap=sam((.50,.48,.76,.56),(.63,.515),0)

# Head decomposition.
head_zone=shape('rect',(.18,.0,.82,.205))
mx=rgb.max(axis=2); mn=rgb.min(axis=2); sat=mx-mn; mean=rgb.mean(axis=2)
hair_color=((sat<72)&(mean>82))|(mx<105)
hair_all=head_zone & subject & hair_color
face_target=shape('ellipse',(.35,.075,.65,.195))
# Skin source excludes eye/mouth patches, then extends under fringe.
features=shape('rect',(.375,.105,.625,.172))
skin_color=(rgb[:,:,0]>125)&(rgb[:,:,1]>90)&(rgb[:,:,2]>85)&(rgb[:,:,0]>=rgb[:,:,1]*.92)&(sat<105)
face_skin_source=face_visible & skin_color & ~features
face_base=nearest_layer(face_skin_source,face_target)
# Split back and side hair by image side; front fringe includes SAM crown plus central silver pixels.
hair_front=(hair_front_sam | (hair_all & shape('poly',[(.30,.045),(.70,.045),(.66,.165),(.55,.14),(.50,.18),(.45,.14),(.34,.165)]))) & ~ear_l & ~ear_r
hair_back_remaining=hair_all & ~hair_front & ~ear_l & ~ear_r
hair_back_l=hair_back_remaining & shape('rect',(.0,0,.51,.22))
hair_back_r=hair_back_remaining & shape('rect',(.49,0,1,.22))

# Facial features. Eye patches sit over an inpainted face base.
eye_l=shape('ellipse',(.385,.115,.485,.145)) & subject
eye_r=shape('ellipse',(.515,.115,.615,.145)) & subject
iris_l=shape('ellipse',(.425,.121,.458,.143)) & subject
iris_r=shape('ellipse',(.542,.121,.575,.143)) & subject
eye_base_l=nearest_layer((eye_l & (mean>150) & (sat<55)),eye_l)
eye_base_r=nearest_layer((eye_r & (mean>150) & (sat<55)),eye_r)
# Source pixels for irises and dark lashes.
iris_color=(rgb[:,:,1]>rgb[:,:,0]*.98)&(rgb[:,:,1]>rgb[:,:,2]*1.12)&(rgb[:,:,1]>80)
iris_layer_l=cut(iris_l & iris_color); iris_layer_r=cut(iris_r & iris_color)
dark=mean<105
lash_l=cut(eye_l & dark & ~iris_l); lash_r=cut(eye_r & dark & ~iris_r)
highlight_l=cut(iris_l & (mean>205)); highlight_r=cut(iris_r & (mean>205))
brow_l=cut(shape('rect',(.38,.102,.49,.12)) & dark)
brow_r=cut(shape('rect',(.51,.102,.62,.12)) & dark)
mouth=cut(shape('rect',(.465,.154,.535,.171)) & ((rgb[:,:,0]>rgb[:,:,1]*1.04)|(mean<150)))

# Body hidden-area bases and articulated splits.
torso_target=shape('poly',[(.31,.175),(.69,.175),(.73,.30),(.66,.43),(.34,.43),(.27,.30)])
torso_source=torso_target & subject & skin_color & ~top & ~bottom
torso_base=nearest_layer(torso_source,torso_target)
neck_target=shape('rect',(.44,.165,.56,.215)); neck_source=neck_target & subject & skin_color
neck_base=nearest_layer(neck_source,neck_target)

# Split with intentional overlap at joints and nearest-pixel extension under adjacent parts.
upper_l=arm_l & shape('rect',(0,.18,1,.355)); lower_l=arm_l & shape('rect',(0,.335,1,.475))
upper_r=arm_r & shape('rect',(0,.18,1,.355)); lower_r=arm_r & shape('rect',(0,.335,1,.475))
thigh_l=leg_l & shape('rect',(0,.42,1,.675)); calf_l=leg_l & shape('rect',(0,.65,1,.875))
thigh_r=leg_r & shape('rect',(0,.42,1,.675)); calf_r=leg_r & shape('rect',(0,.65,1,.875))

# Enrich costume masks with nearby dark fabric/straps while keeping source pixels.
dark_fabric=subject & (mean<125)
top |= dark_fabric & shape('rect',(.27,.185,.73,.325))
bottom |= dark_fabric & shape('rect',(.25,.375,.76,.47))

layers=[
 ('Hair_Back_L',dilated_cut(hair_back_l,5)),('Hair_Back_R',dilated_cut(hair_back_r,5)),
 ('Torso_Skin_Base_Painted',torso_base),('Neck_Base_Painted',neck_base),
 ('Arm_L_Upper',dilated_cut(upper_l,5)),('Arm_L_Lower',dilated_cut(lower_l,5)),('Hand_L',dilated_cut(hand_l,3)),
 ('Arm_R_Upper',dilated_cut(upper_r,5)),('Arm_R_Lower',dilated_cut(lower_r,5)),('Hand_R',dilated_cut(hand_r,3)),
 ('Leg_L_Thigh',dilated_cut(thigh_l,6)),('Leg_L_Calf',dilated_cut(calf_l,6)),
 ('Leg_R_Thigh',dilated_cut(thigh_r,6)),('Leg_R_Calf',dilated_cut(calf_r,6)),
 ('Face_Base_Painted',face_base),('Ear_L',dilated_cut(ear_l,3)),('Ear_R',dilated_cut(ear_r,3)),
 ('Shoe_L',cut(shoe_l)),('Shoe_R',cut(shoe_r)),
 ('Swimsuit_Top',cut(top)),('Swimsuit_Bottom',cut(bottom)),('Pouch_L',cut(pouch)),('ThighStrap_R',cut(thighstrap)),
 ('EyeWhite_L_Painted',eye_base_l),('Iris_L',iris_layer_l),('EyeHighlight_L',highlight_l),('Lash_L',lash_l),('Brow_L',brow_l),
 ('EyeWhite_R_Painted',eye_base_r),('Iris_R',iris_layer_r),('EyeHighlight_R',highlight_r),('Lash_R',lash_r),('Brow_R',brow_r),
 ('Mouth',mouth),('Hair_Side_L',cut(hair_side_l)),('Hair_Side_R',cut(hair_side_r)),('Hair_Front',cut(hair_front)),
]
# Drop only genuinely empty extracted feature layers.
layers=[(n,a) for n,a in layers if np.count_nonzero(a[:,:,3])>0]
for p in OUT.glob('*.png'): p.unlink()
manifest=[]
for i,(name,arr) in enumerate(layers,1):
 p=OUT/f'{i:02d}_{name}.png'; Image.fromarray(arr).save(p,optimize=True)
 manifest.append({'name':name,'file':p.as_posix(),'pixels':int(np.count_nonzero(arr[:,:,3]))})
ref=OUT/'00_REFERENCE.png'; Image.fromarray(rgba).save(ref)
spec={'id':'swimsuit-v2','source':SRC.as_posix(),'width':w,'height':h,'reference':ref.as_posix(),'layers':manifest,
      'hiddenAreasPainted':True,'jointOverlapPixels':5,'status':'sam-assisted-live2d-cut-v2'}
(OUT/'layers.json').write_text(json.dumps(spec,ensure_ascii=False,indent=2),encoding='utf-8')
print('layers',len(layers),'output',OUT)
