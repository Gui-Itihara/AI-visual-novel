import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { DEFAULT_FACE } from "@/lib/faceRig";

function canvasTexture(w,h,draw){
  const canvas=document.createElement("canvas");canvas.width=w;canvas.height=h;
  draw(canvas.getContext("2d"),w,h);
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;return texture;
}

const averageColor=(image,y0,y1,fallback,kind="shirt")=>{
  if(!image)return fallback;
  try{
    const canvas=document.createElement("canvas");canvas.width=40;canvas.height=64;
    const g=canvas.getContext("2d");g.drawImage(image,0,0,40,64);
    const pixels=g.getImageData(0,0,40,64).data;let r=0,b=0,green=0,n=0;
    for(let y=y0;y<y1;y++)for(let x=8;x<32;x++){
      const i=(y*40+x)*4,pr=pixels[i],pg=pixels[i+1],pb=pixels[i+2],max=Math.max(pr,pg,pb),min=Math.min(pr,pg,pb);
      const skinLike=pr>pg*1.04&&pg>pb*1.04&&pr-pb>28;
      const chroma=max-min>22,denimBlue=pb>pr*1.04&&pb>pg*.92;
      const clothSample=kind==="skin"||(kind==="pants"?chroma&&denimBlue:chroma&&!skinLike);
      if(pixels[i+3]>120&&max<246&&max>32&&clothSample){
        r+=pr;green+=pg;b+=pb;n++;
      }
    }
    return n?`rgb(${Math.round(r/n)},${Math.round(green/n)},${Math.round(b/n)})`:fallback;
  }catch{return fallback;}
};

/** Procedural full-body avatar using the portrait for its face and natural coloring. */
export function createAvatarModel(name,imageTexture,face=DEFAULT_FACE){
  const root=new THREE.Group();
  const shirtColor="#d981a8";
  const pantsColor="#426f99";
  // The portrait's top rows are usually background, so sample them only as a
  // gentle tint around a stable warm brunette base.
  const hairColor="#4f3028";
  const skinColor=averageColor(imageTexture?.image,10,23,"#c99473","skin");
  const fabric=canvasTexture(128,128,(g)=>{
    g.fillStyle=shirtColor;g.fillRect(0,0,128,128);
    for(let y=0;y<128;y+=2){g.strokeStyle=y%4?"rgba(255,255,255,.035)":"rgba(255,255,255,.075)";g.beginPath();g.moveTo(0,y);g.lineTo(128,y+1);g.stroke();}
    for(let x=0;x<128;x+=3){g.strokeStyle="rgba(18,18,22,.045)";g.beginPath();g.moveTo(x,0);g.lineTo(x,128);g.stroke();}
    for(let i=0;i<52;i++){
      const x=Math.random()*128,y=24+Math.random()*96;
      g.strokeStyle=`rgba(105,48,72,${Math.random()*.055})`;g.lineWidth=.5;
      g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+4,y+3,x+Math.random()*8,y+10);g.stroke();
    }
    g.strokeStyle="rgba(255,255,255,.22)";g.lineWidth=1;g.beginPath();g.moveTo(4,6);g.lineTo(4,122);g.moveTo(124,6);g.lineTo(124,122);g.stroke();
  });
  const fabricBump=canvasTexture(128,128,(g)=>{
    g.fillStyle="#808080";g.fillRect(0,0,128,128);
    for(let y=0;y<128;y+=2){g.strokeStyle=y%4?"#777":"#898989";g.beginPath();g.moveTo(0,y);g.lineTo(128,y+1);g.stroke();}
    for(let x=0;x<128;x+=3){g.strokeStyle="#818181";g.beginPath();g.moveTo(x,0);g.lineTo(x,128);g.stroke();}
  });fabricBump.colorSpace=THREE.NoColorSpace;
  const denim=canvasTexture(128,128,(g)=>{
    g.fillStyle=pantsColor;g.fillRect(0,0,128,128);
    for(let i=0;i<520;i++){g.strokeStyle=`rgba(195,211,222,${Math.random()*.09})`;g.beginPath();const x=Math.random()*128,y=Math.random()*128;g.moveTo(x,y);g.lineTo(x+2,y+3);g.stroke();}
    g.strokeStyle="rgba(210,220,225,.32)";g.beginPath();g.moveTo(64,0);g.lineTo(64,128);g.stroke();
    g.strokeStyle="rgba(20,28,36,.24)";g.beginPath();g.moveTo(60,0);g.lineTo(60,128);g.moveTo(68,0);g.lineTo(68,128);g.stroke();
  });
  const denimBump=canvasTexture(128,128,(g)=>{
    g.fillStyle="#808080";g.fillRect(0,0,128,128);
    for(let y=-128;y<256;y+=4){g.strokeStyle=y%8?"#777":"#898989";g.beginPath();g.moveTo(0,y);g.lineTo(128,y+128);g.stroke();}
  });denimBump.colorSpace=THREE.NoColorSpace;
  const skinTexture=canvasTexture(128,128,(g)=>{g.fillStyle=skinColor;g.fillRect(0,0,128,128);for(let i=0;i<850;i++){const v=Math.random()>.5?255:92;g.fillStyle=`rgba(${v},${v*.86},${v*.78},${Math.random()*.075})`;g.fillRect(Math.random()*128,Math.random()*128,1,1);}});
  const hairTexture=canvasTexture(128,128,(g)=>{
    g.fillStyle=hairColor;g.fillRect(0,0,128,128);
    for(let i=0;i<280;i++){
      const x=Math.random()*128,light=i%3!==0,alpha=.045+Math.random()*.13;
      g.strokeStyle=light?`rgba(255,229,202,${alpha})`:`rgba(28,20,18,${alpha*.8})`;
      g.lineWidth=.35+Math.random()*.8;g.beginPath();g.moveTo(x,0);
      g.bezierCurveTo(x-9,42,x+10,84,x-4,128);g.stroke();
    }
  });
  const shirtMat=new THREE.MeshStandardMaterial({map:fabric,bumpMap:fabricBump,bumpScale:.012,roughness:.95});
  const pantsMat=new THREE.MeshStandardMaterial({map:denim,bumpMap:denimBump,bumpScale:.018,roughness:.94});
  const skinMat=new THREE.MeshStandardMaterial({map:skinTexture,roughness:.86});
  const hairMat=new THREE.MeshStandardMaterial({map:hairTexture,color:0xffffff,emissive:hairColor,emissiveIntensity:.18,roughness:.96});
  const seamMat=new THREE.MeshStandardMaterial({color:"#d8c7a9",roughness:.9});
  const jeanThreadMat=new THREE.MeshStandardMaterial({color:"#8daac0",roughness:.95});
  const leatherMat=new THREE.MeshStandardMaterial({color:"#423128",roughness:.83});
  const shoeMat=new THREE.MeshStandardMaterial({color:"#302c29",roughness:.78});
  const soleMat=new THREE.MeshStandardMaterial({color:"#d3cec5",roughness:.82});
  const metalMat=new THREE.MeshStandardMaterial({color:"#b5a27d",metalness:.45,roughness:.38});
  shirtMat.userData.appearanceSlot="upper";pantsMat.userData.appearanceSlot="lower";skinMat.userData.appearanceSlot="skin";hairMat.userData.appearanceSlot="hair";shoeMat.userData.appearanceSlot="shoes";soleMat.userData.appearanceSlot="shoes";leatherMat.userData.appearanceSlot="shoes";
  const add=(parent,geometry,material,x=0,y=0,z=0)=>{const mesh=new THREE.Mesh(geometry,material);mesh.position.set(x,y,z);parent.add(mesh);return mesh;};
  const limb=(a,b,r1,r2,material,phase=0,amplitude=.2)=>{
    const direction=new THREE.Vector3().subVectors(b,a);
    const length=direction.length(),pivot=new THREE.Group();
    pivot.position.copy(a);pivot.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),direction.normalize());
    pivot.userData.restQuaternion=pivot.quaternion.clone();pivot.userData.worldRestQuaternion=pivot.quaternion.clone();
    pivot.userData.length=length;pivot.userData.walkPhase=phase;pivot.userData.walkAmplitude=amplitude;
    const mesh=new THREE.Mesh(new THREE.CylinderGeometry(r2,r1,length+.025,36,12),material);
    mesh.scale.z=.86;mesh.position.y=length*.5;pivot.add(mesh);root.add(pivot);return pivot;
  };
  const attachLimb=(parent,child)=>{
    child.position.set(0,parent.userData.length,0);
    child.quaternion.copy(parent.userData.worldRestQuaternion).invert().multiply(child.userData.worldRestQuaternion);
    child.userData.restQuaternion=child.quaternion.clone();parent.add(child);return child;
  };
  const endpoint=(parent)=>{
    const point=new THREE.Group();point.position.set(0,parent.userData.length,0);
    point.quaternion.copy(parent.userData.worldRestQuaternion).invert();parent.add(point);return point;
  };

  // Build the shirt as a smooth ring surface. A soft forward chest contour is
  // blended into the mesh, avoiding the two obvious spheres of a mannequin.
  const torsoProfile=new THREE.SplineCurve([
    new THREE.Vector2(.2,0),new THREE.Vector2(.245,.08),new THREE.Vector2(.225,.2),
    new THREE.Vector2(.205,.35),new THREE.Vector2(.225,.49),new THREE.Vector2(.25,.63),
    new THREE.Vector2(.24,.72),new THREE.Vector2(.19,.76),
  ]);
  const torsoRows=44,torsoSegments=48,torsoPositions=[],torsoUvs=[],torsoIndices=[];
  for(let row=0;row<=torsoRows;row++){
    const t=row/torsoRows,profile=torsoProfile.getPoint(t),r=Math.max(.02,profile.x),y=profile.y;
    for(let segment=0;segment<=torsoSegments;segment++){
      const angle=segment/torsoSegments*Math.PI*2,front=Math.max(0,Math.cos(angle));
      const chest=.025*Math.exp(-Math.pow((t-.61)/.13,2))*Math.pow(front,4);
      torsoPositions.push(Math.sin(angle)*r,y,-Math.cos(angle)*(r*.78+chest));
      torsoUvs.push(segment/torsoSegments,1-t);
      if(row<torsoRows&&segment<torsoSegments){
        const a=row*(torsoSegments+1)+segment,b=a+torsoSegments+1;
        torsoIndices.push(a,b,a+1,a+1,b,b+1);
      }
    }
  }
  const torsoGeometry=new THREE.BufferGeometry();
  torsoGeometry.setAttribute("position",new THREE.Float32BufferAttribute(torsoPositions,3));
  torsoGeometry.setAttribute("uv",new THREE.Float32BufferAttribute(torsoUvs,2));
  torsoGeometry.setIndex(torsoIndices);torsoGeometry.computeVertexNormals();
  // Torso and hips use smooth profiles, with visible seams and garment details.
  const torso=torsoGeometry;
  add(root,torso,shirtMat,0,.68,0);
  const hips=new THREE.LatheGeometry([new THREE.Vector2(.16,0),new THREE.Vector2(.205,.08),new THREE.Vector2(.22,.2),new THREE.Vector2(.18,.3)],40);
  const hipMesh=add(root,hips,pantsMat,0,.65,0);hipMesh.scale.z=.82;
  const belt=add(root,new THREE.TorusGeometry(.188,.01,8,40),leatherMat,0,.70,0);belt.rotation.x=Math.PI/2;belt.scale.z=.82;
  add(root,new RoundedBoxGeometry(.065,.042,.012,3,.008),metalMat,0,.70,-.163);
  // Fine stitch material is reused for clothing seams that follow the mesh.
  const seamLine=(points,r=.003,material=seamMat)=>add(root,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(([x,y,z])=>new THREE.Vector3(x,y,z))),24,r,5,false),material);
  const neckGeo=new THREE.LatheGeometry([
    new THREE.Vector2(.053,-.072),new THREE.Vector2(.058,-.045),
    new THREE.Vector2(.055,0),new THREE.Vector2(.05,.045),new THREE.Vector2(.048,.078),
  ],32);
  add(root,neckGeo,skinMat,0,1.59,0);

  const arms=[],legs=[];
  for(const side of[-1,1]){
    const shoulder=new THREE.Vector3(side*.29,1.35,0),elbow=new THREE.Vector3(side*.39,1.04,-.01),wrist=new THREE.Vector3(side*.4,.78,-.035);
    const armPhase=side<0?Math.PI:0;
    const upperArm=limb(shoulder,elbow,.073,.058,shirtMat,armPhase,.2);
    const forearm=limb(elbow,wrist,.058,.043,shirtMat,armPhase+.55,.1);
    attachLimb(upperArm,forearm);arms.push(upperArm,forearm);
    const elbowFrame=endpoint(upperArm),wristFrame=endpoint(forearm);
    const elbowJoint=add(elbowFrame,new THREE.SphereGeometry(1,20,14),shirtMat,0,0,0);elbowJoint.scale.set(.058,.061,.056);
    const cuff=add(wristFrame,new THREE.CylinderGeometry(.044,.047,.035,20),shirtMat,0,.018,0);cuff.rotation.z=side*.05;
    add(wristFrame,new THREE.SphereGeometry(.041,18,14),skinMat,0,-.035,-.005);
    for(let finger=0;finger<4;finger++){
      const fx=(finger-1.5)*.019;
      add(wristFrame,new THREE.CapsuleGeometry(.008,.04,3,6),skinMat,fx,-.074,-.027);
    }
    const hip=new THREE.Vector3(side*.14,.78,0),knee=new THREE.Vector3(side*.15,.42,-.015),ankle=new THREE.Vector3(side*.15,.12,-.02);
    const legPhase=side<0?0:Math.PI;
    const thigh=limb(hip,knee,.108,.082,pantsMat,legPhase,.27);
    const calf=limb(knee,ankle,.082,.058,pantsMat,legPhase+.65,.13);
    attachLimb(thigh,calf);legs.push(thigh,calf);
    const kneeFrame=endpoint(thigh),footFrame=endpoint(calf);
    const kneeJoint=add(kneeFrame,new THREE.SphereGeometry(1,24,16),pantsMat,0,0,0);kneeJoint.scale.set(.07,.056,.067);
    // Pocket stitching follows the curved fabric surface instead of floating as a box.
    for(const front of[true,false]){
      const pocket=[[-.04,.67],[-.04,.61],[0,.575],[.04,.61],[.04,.67]].map(([dx,y])=>{
        const t=(.78-y)/.36,cx=side*(.14+.01*t),cz=-.015*t,r=.082+.026*t;
        const surface=.86*Math.sqrt(Math.max(.001,r*r-dx*dx));
        return[cx+dx,y,cz+(front?-surface:surface)];
      });
      const inverse=thigh.userData.worldRestQuaternion.clone().invert();
      const localPocket=pocket.map(([x,y,z])=>new THREE.Vector3(x,y,z).sub(thigh.position).applyQuaternion(inverse));
      const stitch=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(localPocket),20,.0014,5,false),jeanThreadMat);
      thigh.add(stitch);
    }
    add(footFrame,new RoundedBoxGeometry(.16,.09,.27,4,.035),shoeMat,0,-.05,-.09);
    add(footFrame,new RoundedBoxGeometry(.162,.023,.275,4,.009),soleMat,0,-.1085,-.09);
  }

  const headRadius=.137;
  const head=new THREE.Group();head.position.set(0,1.68,0);head.scale.set(.94,1.02,.92);root.add(head);
  const shapeHead=(geometry)=>{
    const positions=geometry.attributes.position;
    for(let i=0;i<positions.count;i++){
      const y=positions.getY(i)/headRadius;
      const jawT=THREE.MathUtils.clamp((y+.92)/1.12,0,1),jaw=.78+.22*jawT;
      const crown=1-.045*Math.max(0,y-.15);
      positions.setXYZ(i,positions.getX(i)*jaw*crown,positions.getY(i)*1.08,positions.getZ(i)*.94);
    }
    geometry.computeVertexNormals();return geometry;
  };
  const skull=add(head,shapeHead(new THREE.SphereGeometry(headRadius,48,36)),skinMat);
  if(imageTexture?.image){
    const calibrated=face||DEFAULT_FACE,eyeY=((calibrated.eyeL?.y||.36)+(calibrated.eyeR?.y||.36))/2,mouthY=((calibrated.mouthL?.y||.52)+(calibrated.mouthR?.y||.52))/2;
    const eyeDistance=Math.abs((calibrated.eyeR?.x||.62)-(calibrated.eyeL?.x||.38));
    const cropWidth=Math.min(.8,Math.max(.42,eyeDistance*2.35)),cropTop=Math.max(0,eyeY-eyeDistance*.55),cropHeight=Math.min(.8,Math.max(.28,mouthY-cropTop+eyeDistance*.4));
    const cropLeft=Math.max(0,Math.min(1-cropWidth,((calibrated.eyeL?.x||.38)+(calibrated.eyeR?.x||.62))/2-cropWidth/2));
    const faceTexture=canvasTexture(256,256,(g)=>{try{
      g.save();g.beginPath();g.ellipse(128,130,119,124,0,0,Math.PI*2);g.clip();
      g.drawImage(imageTexture.image,imageTexture.image.width*cropLeft,imageTexture.image.height*cropTop,imageTexture.image.width*cropWidth,imageTexture.image.height*cropHeight,0,0,256,256);g.restore();
      const pixels=g.getImageData(0,0,256,256),data=pixels.data;
      for(let y=0;y<256;y++)for(let x=0;x<256;x++){
        const d=Math.sqrt(((x-128)/119)**2+((y-130)/124)**2),i=(y*256+x)*4;
        data[i+3]=Math.round(data[i+3]*THREE.MathUtils.clamp((1-d)/.12,0,1));
      }
      g.putImageData(pixels,0,0);
    }catch{}});
    // A small, curved frontal patch keeps the portrait in front of the skull
    // instead of wrapping the eyes and mouth around the sides of a sphere.
    const w=72,h=88,pos=[],uv=[],idx=[];
    for(let iy=0;iy<=h;iy++)for(let ix=0;ix<=w;ix++){
      const u=ix/w,v=iy/h,x=(u-.5)*.233,y=(.5-v)*.252;
      const q=Math.max(.001,1-(x/.132)**2-(y/.153)**2);
      const z=-headRadius*.94*Math.sqrt(q)-.003;
      pos.push(x,y,z);uv.push(u,1-v);
      if(ix<w&&iy<h){const a=iy*(w+1)+ix,b=a+w+1;idx.push(a,b,a+1,a+1,b,b+1);}
    }
    const faceGeometry=new THREE.BufferGeometry();faceGeometry.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));faceGeometry.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));faceGeometry.setIndex(idx);faceGeometry.computeVertexNormals();
    const faceMat=new THREE.MeshBasicMaterial({map:faceTexture,transparent:true,alphaTest:.025,side:THREE.DoubleSide,depthWrite:false});
    add(head,faceGeometry,faceMat,0,-.002,0);
  }
  for(const side of[-1,1]){
    const ear=add(head,new THREE.SphereGeometry(1,16,12),skinMat,side*.12,-.005,0);ear.scale.set(.022,.04,.018);
  }
  const nose=add(head,new THREE.SphereGeometry(1,20,14),skinMat,0,-.018,-.133);nose.scale.set(.009,.016,.011);
  // A smooth fitted cap with a slightly curved hairline; its front edge stays
  // above the eyes while the long strands form the shoulder-length style.
  const capGeo=new THREE.SphereGeometry(headRadius*1.035,48,28,0,Math.PI*2,0,.95);
  const capPos=capGeo.attributes.position,capUv=capGeo.attributes.uv;
  for(let i=0;i<capPos.count;i++)if(capUv.getY(i)<.0001){
    const x=capPos.getX(i),wave=.018*(Math.abs(x)/headRadius)-.006*Math.cos(x/headRadius*Math.PI*2);
    capPos.setY(i,capPos.getY(i)+wave);capPos.setZ(i,capPos.getZ(i)+.009);
  }
  capGeo.computeVertexNormals();
  const capMat=new THREE.MeshBasicMaterial({map:hairTexture,color:0xffffff,side:THREE.DoubleSide});
  add(head,capGeo,capMat,0,.012,.005);
  const backHairGeo=new THREE.LatheGeometry([
    new THREE.Vector2(0,.15),new THREE.Vector2(.075,.12),new THREE.Vector2(.125,.06),
    new THREE.Vector2(.14,-.04),new THREE.Vector2(.135,-.15),new THREE.Vector2(.11,-.23),
    new THREE.Vector2(.075,-.28),new THREE.Vector2(0,-.29),
  ],32);
  const backHair=add(head,backHairGeo,hairMat,0,0,.055);backHair.scale.z=.72;
  for(let i=0;i<37;i++){
    const t=i/36,x=-.14+t*.28,offset=Math.sin(i*2.17)*.014;
    const curl=new THREE.CatmullRomCurve3([
      new THREE.Vector3(x*.78,.09,.045),
      new THREE.Vector3(x,.015,.105+offset),
      new THREE.Vector3(x*1.08,-.105,.126+offset),
      new THREE.Vector3(x*.9,-.2-Math.cos(i*1.7)*.02,.065+offset),
    ]);
    add(head,new THREE.TubeGeometry(curl,24,.0048+(i%5)*.00045,7,false),hairMat);
  }

  const calibrated=face||DEFAULT_FACE;
  const points={eyeL:calibrated.eyeL||DEFAULT_FACE.eyeL,eyeR:calibrated.eyeR||DEFAULT_FACE.eyeR,mouthL:calibrated.mouthL||DEFAULT_FACE.mouthL,mouthR:calibrated.mouthR||DEFAULT_FACE.mouthR};
  const localPoint=(point)=>({x:(point.x-.5)*.34,y:(.45-point.y)*.45});
  const eyeCovers=[];
  const mouthL=localPoint(points.mouthL),mouthR=localPoint(points.mouthR),mouthCenter={x:(mouthL.x+mouthR.x)/2,y:(mouthL.y+mouthR.y)/2};
  const mouthZ=-Math.sqrt(Math.max(.001,headRadius*headRadius-mouthCenter.x*mouthCenter.x-mouthCenter.y*mouthCenter.y))*.94-.008;
  const mouth=add(head,new THREE.SphereGeometry(1,16,12),new THREE.MeshStandardMaterial({color:"#55242b",roughness:.72}),mouthCenter.x,mouthCenter.y,mouthZ);
  mouth.scale.set(Math.max(.018,Math.abs(mouthR.x-mouthL.x)/2),.002,.008);
  mouth.visible=false;
  const collar=add(root,new THREE.TorusGeometry(.067,.009,8,24),shirtMat,0,1.425,0);collar.rotation.x=Math.PI/2;

  const shadowTexture=canvasTexture(128,128,(g)=>{const gradient=g.createRadialGradient(64,64,4,64,64,62);gradient.addColorStop(0,"rgba(18,16,14,.3)");gradient.addColorStop(.5,"rgba(18,16,14,.13)");gradient.addColorStop(1,"rgba(18,16,14,0)");g.fillStyle=gradient;g.fillRect(0,0,128,128);});
  const shadow=new THREE.Mesh(new THREE.PlaneGeometry(.85,.58),new THREE.MeshBasicMaterial({map:shadowTexture,transparent:true,depthWrite:false}));shadow.rotation.x=-Math.PI/2;shadow.position.y=.012;root.add(shadow);

  root.userData.walkParts=[...arms,...legs];root.userData.head=head;root.userData.mouth=mouth;root.userData.baseMouthWidth=mouth.scale.x;root.userData.eyeCovers=eyeCovers;root.name=name;
  return root;
}
