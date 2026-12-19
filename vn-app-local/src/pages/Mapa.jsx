import React, { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { ArrowLeft, Users, Eye, UserRound } from "lucide-react";
import { Character } from "@/lib/localdb";
import { getVrm } from "@/lib/vrmStore";
import { LAYOUT, CELL, ROOM_NAMES, isWall, findCell } from "@/lib/mapLayout";
import { createAvatarModel } from "@/lib/avatarModel3d";
import { createAvatarLocomotion } from "@/lib/avatarLocomotion";
import { applyCustomization, loadPlayerCustomization, normalizeCustomization } from "@/lib/avatarCustomization";

const EYE = 1.55;
const SPEED = 3.2; // m/s
const TURN = 2.2; // rad/s
const RADIUS = 0.35;
const REACH = 2.6;
const SAVE_KEY = "vn_map_pos_bairro_v2";
const REL_KEY = "vn_map_relationships";
const MAP_SCENE_KEY = "vn_map_scene_snapshot";

function canvasTexture(w, h, draw) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext("2d"), w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function nameTag(name) {
  const tex = canvasTexture(256, 64, (g, w, h) => {
    g.fillStyle = "rgba(10,8,20,0.8)";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#fff";
    g.font = "600 30px sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(name, w / 2, h / 2, w - 16);
  });
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex }));
  sprite.scale.set(0.8, 0.2, 1);
  return sprite;
}

// Usado quando o personagem não tem imagem ou ela não carrega.
function makeMapAvatar(name, imageTexture) {
  const group = new THREE.Group();
  let shirt="#526b91", hair="#352b29", skin="#d4a17d";
  if (imageTexture?.image) {
    try {
      const c=document.createElement("canvas");c.width=32;c.height=64;
      const g=c.getContext("2d");g.drawImage(imageTexture.image,0,0,32,64);
      const data=g.getImageData(0,0,32,64).data; let r=0,gg=0,b=0,n=0;
      for(let y=25;y<56;y++) for(let x=5;x<27;x++){const i=(y*32+x)*4;if(data[i+3]>120){r+=data[i];gg+=data[i+1];b+=data[i+2];n++;}}
      if(n) shirt=`rgb(${Math.round(r/n)},${Math.round(gg/n)},${Math.round(b/n)})`;
      r=0;gg=0;b=0;n=0;
      for(let y=1;y<15;y++)for(let x=7;x<25;x++){const i=(y*32+x)*4;if(data[i+3]>120){r+=data[i];gg+=data[i+1];b+=data[i+2];n++;}}
      if(n) hair=`rgb(${Math.round(r/n)},${Math.round(gg/n)},${Math.round(b/n)})`;
    } catch { /* imagem remota sem permissÃ£o de leitura; usa cores padrÃ£o */ }
  }
  const skinMat=new THREE.MeshStandardMaterial({color:skin,roughness:.83});
  const shirtMat=new THREE.MeshStandardMaterial({color:shirt,roughness:.8});
  const hairMat=new THREE.MeshStandardMaterial({color:hair,roughness:.88});
  const pantsMat=new THREE.MeshStandardMaterial({color:"#363b49",roughness:.9});
  const add=(geometry,material,x,y,z)=>{const m=new THREE.Mesh(geometry,material);m.position.set(x,y,z);group.add(m);return m;};
  add(new THREE.CapsuleGeometry(.3,.55,4,8),shirtMat,0,1.02,0);
  add(new THREE.SphereGeometry(.23,12,10),skinMat,0,1.64,0);
  add(new THREE.SphereGeometry(.24,12,8,0,Math.PI*2,0,Math.PI*.56),hairMat,0,1.69,.015);
  const limb=(a,b,r1,r2,mat)=>{const d=new THREE.Vector3().subVectors(b,a),m=new THREE.Mesh(new THREE.CylinderGeometry(r2,r1,d.length(),8),mat);m.position.copy(a).add(b).multiplyScalar(.5);m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize());group.add(m);return m;};
  const arms=[],legs=[];
  for(const side of [-1,1]){
    arms.push(limb(new THREE.Vector3(side*.25,1.25,0),new THREE.Vector3(side*.39,.76,0),.105,.075,shirtMat));
    legs.push(limb(new THREE.Vector3(side*.12,.76,0),new THREE.Vector3(side*.13,.13,0),.12,.09,pantsMat));
    add(new THREE.BoxGeometry(.2,.12,.32),new THREE.MeshStandardMaterial({color:"#ebe4d7",roughness:.78}),side*.13,.07,-.04);
  }
  if(imageTexture?.image){
    const face=canvasTexture(128,128,(g)=>{g.clearRect(0,0,128,128);try{g.drawImage(imageTexture.image,imageTexture.image.width*.2,imageTexture.image.height*.03,imageTexture.image.width*.6,imageTexture.image.height*.32,0,0,128,128);}catch{}});
    const faceMat=new THREE.MeshBasicMaterial({map:face,transparent:true,depthWrite:false,side:THREE.DoubleSide});
    const features=new THREE.Mesh(new THREE.PlaneGeometry(.25,.29),faceMat);features.position.set(0,1.64,-.216);group.add(features);
  }
  group.userData.walkParts=[...arms,...legs]; group.userData.faceYaw=0; group.name=name;
  return group;
}

function makeDetailedAvatar(name,imageTexture){
  const group=new THREE.Group();let shirt="#536b89",hair="#382b28";
  const sample=(y0,y1,fallback)=>{try{if(!imageTexture?.image)return fallback;const c=document.createElement("canvas");c.width=32;c.height=64;const g=c.getContext("2d");g.drawImage(imageTexture.image,0,0,32,64);const d=g.getImageData(0,0,32,64).data;let r=0,gg=0,b=0,n=0;for(let y=y0;y<y1;y++)for(let x=4;x<28;x++){const i=(y*32+x)*4;if(d[i+3]>120){r+=d[i];gg+=d[i+1];b+=d[i+2];n++;}}return n?`rgb(${Math.round(r/n)},${Math.round(gg/n)},${Math.round(b/n)})`:fallback;}catch{return fallback;}};
  shirt=sample(26,55,shirt);hair=sample(1,14,hair);
  const fabric=canvasTexture(128,128,g=>{g.fillStyle=shirt;g.fillRect(0,0,128,128);for(let y=0;y<128;y+=3){g.strokeStyle="rgba(255,255,255,.07)";g.beginPath();g.moveTo(0,y);g.lineTo(128,y+1);g.stroke();}for(let x=0;x<128;x+=4){g.strokeStyle="rgba(18,18,22,.05)";g.beginPath();g.moveTo(x,0);g.lineTo(x,128);g.stroke();}});
  const shirtMat=new THREE.MeshStandardMaterial({map:fabric,roughness:.9}),hairMat=new THREE.MeshStandardMaterial({color:hair,roughness:.88}),skinMat=new THREE.MeshStandardMaterial({color:"#c99473",roughness:.84});
  const denim=canvasTexture(128,128,g=>{g.fillStyle="#355479";g.fillRect(0,0,128,128);for(let i=0;i<220;i++){g.strokeStyle=`rgba(195,211,222,${Math.random()*.12})`;g.beginPath();const x=Math.random()*128,y=Math.random()*128;g.moveTo(x,y);g.lineTo(x+2,y+3);g.stroke();}});
  const pantsMat=new THREE.MeshStandardMaterial({map:denim,roughness:.94}),shoeMat=new THREE.MeshStandardMaterial({color:"#302c29",roughness:.78});
  const add=(geo,mat,x,y,z)=>{const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);group.add(m);return m;};
  const limb=(a,b,r1,r2,mat)=>{const d=new THREE.Vector3().subVectors(b,a),m=new THREE.Mesh(new THREE.CylinderGeometry(r2,r1,d.length(),12,2),mat);m.position.copy(a).add(b).multiplyScalar(.5);m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize());group.add(m);return m;};
  // Silhueta humana com ombros, cintura e quadril definidos.
  const torso=new THREE.LatheGeometry([new THREE.Vector2(.22,0),new THREE.Vector2(.28,.08),new THREE.Vector2(.26,.2),new THREE.Vector2(.22,.35),new THREE.Vector2(.27,.49),new THREE.Vector2(.34,.63),new THREE.Vector2(.3,.72),new THREE.Vector2(.16,.76)],24);add(torso,shirtMat,0,.69,0);
  const hips=new THREE.LatheGeometry([new THREE.Vector2(.2,0),new THREE.Vector2(.28,.08),new THREE.Vector2(.3,.2),new THREE.Vector2(.22,.3)],20);add(hips,pantsMat,0,.43,0);
  add(new THREE.CylinderGeometry(.105,.12,.2,14),skinMat,0,1.49,0);
  const head=add(new THREE.SphereGeometry(.225,28,22),skinMat,0,1.72,0);head.scale.set(.9,1.08,.93);
  if(imageTexture?.image){
    const face=canvasTexture(256,256,g=>{try{g.drawImage(imageTexture.image,imageTexture.image.width*.2,imageTexture.image.height*.025,imageTexture.image.width*.6,imageTexture.image.height*.34,0,0,256,256);}catch{}});
    const faceGeo=new THREE.SphereGeometry(.227,28,20,Math.PI,Math.PI,.25,2.5);faceGeo.scale(.9,1.08,.94);
    add(faceGeo,new THREE.MeshBasicMaterial({map:face,transparent:true,alphaTest:.04,side:THREE.DoubleSide}),0,1.72,-.002);
  }
  const cap=add(new THREE.SphereGeometry(.236,24,14,0,Math.PI*2,0,Math.PI*.57),hairMat,0,1.78,.01);cap.scale.set(1.04,1.12,1.02);
  // Cabelo em mechas curvas atrás da cabeça, lido como volume ao girar o avatar.
  for(let i=0;i<9;i++){const x=-.18+i*.045,curve=new THREE.CatmullRomCurve3([new THREE.Vector3(x,1.85,.11),new THREE.Vector3(x*1.16,1.68,.23),new THREE.Vector3(x*1.12,1.4,.17),new THREE.Vector3(x*.9,1.28,.08)]);group.add(new THREE.Mesh(new THREE.TubeGeometry(curve,12,.034,7,false),hairMat));}
  const arms=[],legs=[];
  for(const side of[-1,1]){
    const shoulder=new THREE.Vector3(side*.29,1.35,0),elbow=new THREE.Vector3(side*.39,1.04,-.01),wrist=new THREE.Vector3(side*.4,.78,-.035);
    arms.push(limb(shoulder,elbow,.105,.08,shirtMat),limb(elbow,wrist,.08,.055,shirtMat));add(new THREE.SphereGeometry(.067,12,9),skinMat,side*.4,.72,-.04);
    const hip=new THREE.Vector3(side*.14,.58,0),knee=new THREE.Vector3(side*.15,.35,-.015),ankle=new THREE.Vector3(side*.15,.12,-.02);
    legs.push(limb(hip,knee,.14,.105,pantsMat),limb(knee,ankle,.105,.075,pantsMat));add(new RoundedBoxGeometry(.2,.13,.34,3,.04),shoeMat,side*.15,.07,-.1);
  }
  const trim=add(new THREE.TorusGeometry(.12,.022,6,18),new THREE.MeshStandardMaterial({color:"#e6e0d6",roughness:.9}),0,1.42,0);trim.rotation.x=Math.PI/2;
  group.userData.walkParts=[...arms,...legs];group.name=name;return group;
}

const loadSaved = () => {
  try {
    const s = JSON.parse(sessionStorage.getItem(SAVE_KEY));
    if (s && !isWall(s.x, s.z) && Number.isFinite(s.yaw)) return s;
  } catch { /* sem posição salva */ }
  return { ...findCell("P"), yaw: 0 };
};

// Há parede entre os dois pontos?
const blocked = (a, b) => {
  for (let i = 1; i < 10; i++) {
    const t = i / 10;
    if (isWall(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t)) return true;
  }
  return false;
};

const placeAt=(pos)=>{
  const col=Math.floor(pos.x/CELL),row=Math.floor(pos.z/CELL);
  return ROOM_NAMES.find(([c0,c1,r0,r1])=>col>=c0&&col<=c1&&row>=r0&&row<=r1)?.[4]||"Avenida da Escola";
};

function disposeSceneResources(root) {
  const geometries = new Set();
  const materials = new Set();
  const textures = new Set();
  root?.traverse((object) => {
    if (object.geometry) geometries.add(object.geometry);
    for (const material of (Array.isArray(object.material) ? object.material : [object.material])) {
      if (!material) continue;
      materials.add(material);
      for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
    }
  });
  textures.forEach((texture) => texture.dispose());
  materials.forEach((material) => material.dispose());
  geometries.forEach((geometry) => geometry.dispose());
}

export default function Mapa() {
  const navigate = useNavigate();
  const mountRef = useRef(null);
  const miniRef = useRef(null);
  const nearRef = useRef(null);
  const nearPlaceRef = useRef("");
  const snapshotRef = useRef(null);
  const playerAvatarLoaderRef = useRef(null);
  const playerAvatarVariantRef = useRef("production");
  const [characters, setCharacters] = useState(null);
  const [near, setNear] = useState(null);
  const [room, setRoom] = useState("");
  const [error, setError] = useState("");
  const [topView, setTopView] = useState(false);
  const topViewRef = useRef(false);
  const [thirdPerson, setThirdPerson] = useState(false);
  const thirdPersonRef = useRef(false);
  const [playerAvatarVariant, setPlayerAvatarVariant] = useState(() => loadPlayerCustomization().modelId);
  const [playerAvatarLoading, setPlayerAvatarLoading] = useState(false);
  const [playerAvatarError, setPlayerAvatarError] = useState("");
  const [relationships, setRelationships] = useState(() => {
    try { return JSON.parse(localStorage.getItem(REL_KEY) || "{}"); } catch { return {}; }
  });
  const [socialOpen, setSocialOpen] = useState(false);

  useEffect(() => { localStorage.setItem(REL_KEY, JSON.stringify(relationships)); }, [relationships]);
  useEffect(() => { topViewRef.current = topView; }, [topView]);
  useEffect(() => { thirdPersonRef.current = thirdPerson; }, [thirdPerson]);

  useEffect(() => {
    Character.list().then(setCharacters);
  }, []);

  const talk = () => {
    if (nearRef.current) {
      const id = nearRef.current.id;
      setRelationships((prev) => ({ ...prev, [id]: Math.min(100, (prev[id] || 0) + 5) }));
      const place=nearPlaceRef.current||"Sala de aula";
      const mapScene=snapshotRef.current?.()||"";
      navigate(`/novel?id=${id}&from=mapa&place=${encodeURIComponent(place)}`,{state:{mapScene}});
    }
  };

  useEffect(() => {
    if (!characters) return undefined;
    const mount = mountRef.current;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "low-power", preserveDrawingBuffer: true });
    } catch {
      setError("Este navegador não conseguiu abrir o 3D (WebGL).");
      return undefined;
    }
    renderer.setPixelRatio(1);
    renderer.outputColorSpace=THREE.SRGBColorSpace;
    renderer.toneMapping=THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure=1.08;
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#1a1530");
    scene.fog = new THREE.Fog("#b8b8ae", 30, 78);
    const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 130);
    scene.add(new THREE.HemisphereLight(0xfff3dc, 0x57584e, 2.1));
    const sun = new THREE.DirectionalLight(0xffe6bd, 2.4);
    sun.position.set(-8, 14, -5);
    scene.add(sun);
    const fillLight=new THREE.DirectionalLight(0xd9e5ff,.75);fillLight.position.set(8,5,10);scene.add(fillLight);
    const rimLight=new THREE.DirectionalLight(0xffd8b3,1.05);rimLight.position.set(-3,6,12);scene.add(rimLight);

    const cols = LAYOUT[0].length;
    const rows = LAYOUT.length;
    const width = cols * CELL;
    const depth = rows * CELL;

    const floorTex = canvasTexture(512, 512, (g) => {
      g.fillStyle="#a78054";g.fillRect(0,0,512,512);
      for(let row=0;row<8;row++)for(let col=-1;col<3;col++){
        const x=col*256+(row%2)*128,y=row*64;
        g.fillStyle=`hsl(${28+Math.random()*8} 36% ${44+Math.random()*14}%)`;g.fillRect(x+2,y+2,252,60);
        for(let v=0;v<14;v++){const gy=y+Math.random()*64;g.strokeStyle=`rgba(52,30,14,${Math.random()*.18})`;g.lineWidth=.5+Math.random()*2;g.beginPath();g.moveTo(x+5,gy);g.bezierCurveTo(x+80,gy-3+Math.random()*6,x+175,gy-3+Math.random()*6,x+251,gy);g.stroke();}
        g.fillStyle="rgba(42,26,15,.35)";g.fillRect(x+3,y+3,250,1);g.fillRect(x+3,y+60,250,1);
      }
      g.strokeStyle="rgba(45,28,17,.5)";g.lineWidth=2;for(let y=0;y<=512;y+=64){g.beginPath();g.moveTo(0,y);g.lineTo(512,y);g.stroke();}
    });
    const floorBump = canvasTexture(256,256,(g)=>{g.fillStyle="#888";g.fillRect(0,0,256,256); for(let i=0;i<1600;i++){const v=100+Math.random()*55;g.fillStyle=`rgb(${v},${v},${v})`;g.fillRect(Math.random()*256,Math.random()*256,1+Math.random()*4,1+Math.random()*3);}});
    const concreteTex=canvasTexture(128,128,(g)=>{g.fillStyle="#8b8981";g.fillRect(0,0,128,128);for(let i=0;i<1200;i++){const v=90+Math.random()*70;g.fillStyle=`rgba(${v},${v},${v},.28)`;g.fillRect(Math.random()*128,Math.random()*128,1+Math.random()*3,1+Math.random()*3);}g.strokeStyle="rgba(55,53,48,.28)";g.strokeRect(1,1,126,126);});
    const roadTex=canvasTexture(128,128,(g)=>{g.fillStyle="#3b3d3e";g.fillRect(0,0,128,128);for(let i=0;i<1800;i++){const v=30+Math.random()*60;g.fillStyle=`rgba(${v},${v},${v},.22)`;g.fillRect(Math.random()*128,Math.random()*128,1+Math.random()*3,1+Math.random()*2);}g.strokeStyle="rgba(20,20,20,.24)";g.lineWidth=2;for(let i=0;i<4;i++){g.beginPath();let x=Math.random()*128,y=Math.random()*128;g.moveTo(x,y);g.lineTo(x+8+Math.random()*14,y+Math.random()*12);g.stroke();}});
    const grassTex=canvasTexture(128,128,(g)=>{g.fillStyle="#58724e";g.fillRect(0,0,128,128);for(let i=0;i<2400;i++){const hue=85+Math.random()*40,light=25+Math.random()*25;g.fillStyle=`hsl(${hue} 30% ${light}%)`;g.fillRect(Math.random()*128,Math.random()*128,1+Math.random()*2,1+Math.random()*4);}});
    const woodMat=new THREE.MeshStandardMaterial({map:floorTex,bumpMap:floorBump,bumpScale:.035,roughness:.82});
    const floorMats={g:new THREE.MeshStandardMaterial({map:grassTex,roughness:1}),r:new THREE.MeshStandardMaterial({map:roadTex,roughness:.96}),s:new THREE.MeshStandardMaterial({map:concreteTex,roughness:.92}),wood:woodMat};
    const tileGeo=new THREE.PlaneGeometry(CELL,CELL);tileGeo.rotateX(-Math.PI/2);
    const tiles={g:[],r:[],s:[],wood:[]};
    LAYOUT.forEach((line,row)=>[...line].forEach((ch,col)=>{if(ch==="#")return;const surface=(ch==="r"||ch==="s"||ch==="g")?ch:"wood";tiles[surface].push([(col+.5)*CELL,.006,(row+.5)*CELL]);}));
    for(const [type,positions]of Object.entries(tiles)){const mesh=new THREE.InstancedMesh(tileGeo,floorMats[type],positions.length);const temp=new THREE.Object3D();positions.forEach(([x,y,z],i)=>{temp.position.set(x,y,z);temp.updateMatrix();mesh.setMatrixAt(i,temp.matrix);});scene.add(mesh);}
    const schoolCeiling=new THREE.Mesh(new THREE.PlaneGeometry(34,26),new THREE.MeshStandardMaterial({color:"#d8d0c2",roughness:.95,side:THREE.DoubleSide}));schoolCeiling.rotation.x=-Math.PI/2;schoolCeiling.position.set(17,3,13);scene.add(schoolCeiling);
    // Faixas de pedestres e marcação central da avenida.
    const paintMat=new THREE.MeshStandardMaterial({color:"#eee5cf",roughness:.85});
    for(let i=0;i<6;i++){
      const stripe=new THREE.Mesh(new THREE.PlaneGeometry(5.2,.17),paintMat);stripe.rotation.x=-Math.PI/2;stripe.position.set(43,.018,31+i*.45);scene.add(stripe);
      const cross=new THREE.Mesh(new THREE.PlaneGeometry(.17,5.2),paintMat);cross.rotation.x=-Math.PI/2;cross.position.set(40+i*.45,.019,33);scene.add(cross);
    }
    for(let x=2;x<cols;x+=4)for(const z of[33]){const dash=new THREE.Mesh(new THREE.PlaneGeometry(2,.09),new THREE.MeshStandardMaterial({color:"#ddc887",roughness:.8}));dash.rotation.x=-Math.PI/2;dash.position.set(x*CELL,.019,z);scene.add(dash);}
    for(let z=2;z<rows;z+=4){const dash=new THREE.Mesh(new THREE.PlaneGeometry(.09,2),new THREE.MeshStandardMaterial({color:"#ddc887",roughness:.8}));dash.rotation.x=-Math.PI/2;dash.position.set(43,.019,z*CELL);scene.add(dash);}

    const wallTex = canvasTexture(128, 192, (g) => {
      g.fillStyle = "#d8d1c4";
      g.fillRect(0, 0, 128, 192);
      for(let i=0;i<1400;i++){const a= .025+Math.random()*.055;g.fillStyle=`rgba(75,68,57,${a})`;g.fillRect(Math.random()*128,Math.random()*192,1+Math.random()*2,1+Math.random()*3);}
      g.fillStyle = "rgba(255,252,244,.28)";g.fillRect(0,0,128,5);
      g.fillStyle = "rgba(95,83,67,.12)";g.fillRect(0,187,128,5);
      g.fillStyle = "rgba(40,35,30,.16)"; g.fillRect(0, 0, 3, 192);
    });
    const plasterBump = canvasTexture(128,192,(g)=>{g.fillStyle="#888";g.fillRect(0,0,128,192);for(let i=0;i<1800;i++){const v=105+Math.random()*80;g.fillStyle=`rgb(${v},${v},${v})`;g.fillRect(Math.random()*128,Math.random()*192,1+Math.random()*3,1+Math.random()*3);}});
    const houses=[
      {x:26,z:3,w:9,d:9,door:"west",siding:"#e8d7b7",roof:"#66463b"},
      {x:27,z:21,w:9,d:8,door:"west",siding:"#d6ddcc",roof:"#526052"},
      {x:5,z:21,w:9,d:8,door:"east",siding:"#e0c7b0",roof:"#75513d"},
    ];
    const houseAt=(x,z)=>houses.findIndex(h=>x>=h.x&&x<h.x+h.w&&z>=h.z&&z<h.z+h.d);
    const wallEdges=[];
    LAYOUT.forEach((line,row)=>[...line].forEach((ch,col)=>{
      if(ch==="#")return;
      const home=houseAt(col,row);
      if(isWall((col+.5)*CELL,(row-.01)*CELL))wallEdges.push([(col+.5)*CELL,row*CELL,0,home]);
      if(isWall((col+.5)*CELL,(row+1.01)*CELL))wallEdges.push([(col+.5)*CELL,(row+1)*CELL,0,home]);
      if(isWall((col-.01)*CELL,(row+.5)*CELL))wallEdges.push([col*CELL,(row+.5)*CELL,Math.PI/2,home]);
      if(isWall((col+1.01)*CELL,(row+.5)*CELL))wallEdges.push([(col+1)*CELL,(row+.5)*CELL,Math.PI/2,home]);
    }));
    const makeWallRun=(height,centerY,thickness,material,filter=()=>true)=>{
      const edges=wallEdges.filter((e)=>filter(e[3]));
      const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(CELL,height,thickness),material,edges.length);
      const m=new THREE.Matrix4();edges.forEach(([x,z,yaw],i)=>mesh.setMatrixAt(i,m.compose(new THREE.Vector3(x,centerY,z),new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),yaw),new THREE.Vector3(1,1,1))));scene.add(mesh);
    };
    const schoolEdge=(idx)=>idx<0;
    makeWallRun(2.08,1.96,.16,new THREE.MeshStandardMaterial({map:wallTex,bumpMap:plasterBump,bumpScale:.025,roughness:.94}),schoolEdge);
    makeWallRun(.82,.44,.2,new THREE.MeshStandardMaterial({color:"#74634f",roughness:.76}),schoolEdge);
    makeWallRun(.065,.9,.24,new THREE.MeshStandardMaterial({color:"#e2d4b7",roughness:.6}),schoolEdge);
    makeWallRun(.11,1.03,.22,new THREE.MeshStandardMaterial({color:"#b18b58",metalness:.12,roughness:.48}),schoolEdge);
    houses.forEach((h,index)=>{
      const material=new THREE.MeshStandardMaterial({map:wallTex,color:h.siding,bumpMap:plasterBump,bumpScale:.02,roughness:.88});
      makeWallRun(3,1.5,.18,material,(i)=>i===index);
    });

    // Mobiliário escolar estilizado, espalhado pelas salas para dar escala e contexto.
    const woodTex = canvasTexture(128,128,(g)=>{g.fillStyle="#93613f";g.fillRect(0,0,128,128);for(let i=0;i<55;i++){g.strokeStyle=`rgba(45,25,14,${Math.random()*.22})`;g.lineWidth=1+Math.random()*2;g.beginPath();const y=Math.random()*128;g.moveTo(0,y);g.bezierCurveTo(38,y-8,84,y+10,128,y-3);g.stroke();}});
    const wood = new THREE.MeshStandardMaterial({ map:woodTex, roughness:.68 });
    const darkWood = new THREE.MeshStandardMaterial({ color: "#634431", roughness:.7 });
    const green = new THREE.MeshStandardMaterial({ color: "#55765b", roughness:.8 });
    const chalk = new THREE.MeshStandardMaterial({ color: "#263b3a", roughness:.94 });
    const addBox = (x, z, w, d, h, mat, y = h / 2, rounded = false) => {
      const geometry=rounded?new RoundedBoxGeometry(w,h,d,3,Math.min(.055,w/5,d/5,h/5)):new THREE.BoxGeometry(w,h,d);
      const m = new THREE.Mesh(geometry, mat);
      m.position.set(x, y, z); scene.add(m); return m;
    };
    const upholstery=(base)=>canvasTexture(128,128,g=>{g.fillStyle=base;g.fillRect(0,0,128,128);for(let y=0;y<128;y+=4){g.strokeStyle="rgba(255,255,255,.075)";g.beginPath();g.moveTo(0,y);g.lineTo(128,y);g.stroke();}for(let x=0;x<128;x+=4){g.strokeStyle="rgba(20,20,20,.05)";g.beginPath();g.moveTo(x,0);g.lineTo(x,128);g.stroke();}});
    const sofaMat=new THREE.MeshStandardMaterial({map:upholstery("#77776e"),roughness:1});
    const cushionMat=new THREE.MeshStandardMaterial({map:upholstery("#a99c82"),roughness:1});
    const bedMat=new THREE.MeshStandardMaterial({map:upholstery("#e6e0d5"),roughness:1});
    houses.forEach((h,index)=>{
      const cx=(h.x+h.w/2)*CELL,cz=(h.z+h.d/2)*CELL;
      // Sala: sofá acolchoado modular, almofadas, tapete, mesa e televisão.
      addBox(cx,cz+3.1,2.6,.86,.24,darkWood,.43,true);
      addBox(cx,cz+3.24,2.38,.8,.34,sofaMat,.67,true);
      addBox(cx,cz+3.58,2.42,.32,.78,sofaMat,.84,true);
      for(const side of[-1,1]){addBox(cx+side*1.35,cz+3.12,.32,.94,.62,sofaMat,.65,true);addBox(cx+side*.67,cz+3.12,.62,.62,.14,cushionMat,.88,true);}
      addBox(cx,cz+.45,1.55,.9,.12,wood,.55,true);for(const[a,b]of[[-.62,-.32],[.62,-.32],[-.62,.32],[.62,.32]])addBox(cx+a,cz+.45+b,.055,.055,.5,darkWood,.25,true);
      addBox(cx,cz-2.25,1.75,.14,.95,darkWood,1.5,true);
      addBox(cx,cz-2.34,1.52,.035,.7,new THREE.MeshStandardMaterial({color:"#11191a",emissive:"#13242a",emissiveIntensity:.32,roughness:.2}),1.52,true);
      // Cozinha com armários inferiores, bancada de pedra, pia e fogão.
      const counterZ=cz-5.5;
      for(const dx of[-2.25,-.75,.75,2.25]){
        addBox(cx+dx,counterZ,.9,.76,.9,new THREE.MeshStandardMaterial({color:index===1?"#dde0d5":"#d2c6b2",roughness:.78}),.48,true);
        addBox(cx+dx,counterZ-.39,.04,.035,.68,darkWood,.46,true);
        addBox(cx+dx,counterZ-.43,.06,.06,.03,new THREE.MeshStandardMaterial({color:"#b3a58d",metalness:.42,roughness:.38}),.68,true);
      }
      addBox(cx,counterZ,5.1,.88,.13,new THREE.MeshStandardMaterial({color:"#bdb7a8",roughness:.38}),.97,true);
      const sink=new THREE.Mesh(new THREE.BoxGeometry(.9,.06,.55),new THREE.MeshStandardMaterial({color:"#777f7e",metalness:.55,roughness:.28}));sink.position.set(cx-1.55,.999,counterZ);scene.add(sink);
      const faucet=new THREE.Mesh(new THREE.TorusGeometry(.19,.025,8,16,Math.PI),new THREE.MeshStandardMaterial({color:"#c0c3c0",metalness:.8,roughness:.22}));faucet.position.set(cx-1.55,1.18,counterZ-.22);faucet.rotation.z=Math.PI;scene.add(faucet);
      // Mesa de jantar com cadeiras encostadas no tampo.
      addBox(cx,cz-1.1,1.85,1.15,.13,wood,.82,true);
      for(const[a,b]of[[-.75,-.4],[.75,-.4],[-.75,.4],[.75,.4]])addBox(cx+a,cz-1.1+b,.07,.07,.75,darkWood,.38,true);
      for(const [dx,dz]of[[-1.35,0],[1.35,0],[0,-1]]){
        const sx=cx+dx,sz=cz-1.1+dz;addBox(sx,sz,.48,.48,.1,wood,.48,true);
        for(const[a,b]of[[-.18,-.18],[.18,-.18],[-.18,.18],[.18,.18]])addBox(sx+a,sz+b,.04,.04,.45,darkWood,.225,true);
        addBox(sx,sz+.18,.42,.06,.63,wood,.78,true);
      }
      // Quarto com cama, colcha dobrada, travesseiro e criado-mudo.
      const bx=cx+4.2,bz=cz-1.7;
      addBox(bx,bz,2.15,3.25,.42,darkWood,.35,true);
      addBox(bx,bz,2.02,3.1,.24,bedMat,.68,true);
      addBox(bx,bz+.72,2.04,1.25,.08,new THREE.MeshStandardMaterial({map:upholstery(index===0?"#8d5550":index===1?"#61768d":"#6b806b"),roughness:1}),.84,true);
      addBox(bx-.53,bz-1.18,.72,.48,.15,bedMat,.88,true);
      addBox(bx+1.5,bz-1.1,.66,.7,.82,wood,.44,true);
      addBox(bx+1.5,bz-1.1,.68,.74,.08,darkWood,.88,true);
      addBox(bx+1.5,bz-1.1,.09,.09,.07,new THREE.MeshStandardMaterial({color:"#c9aa63",metalness:.55,roughness:.28}),.82,true);
      // Guarda-roupa com portas e puxadores.
      addBox(bx,bz+4.15,2.25,.72,2.15,wood,1.12,true);
      for(const dx of[-.55,.55]){addBox(bx+dx,bz+3.77,.04,.035,.46,darkWood,1.12,true);addBox(bx+dx+(dx<0?.14:-.14),bz+3.77,.045,.045,.06,new THREE.MeshStandardMaterial({color:"#bd9b5b",metalness:.6,roughness:.28}),1.14,true);}
    });
    const roofs=[];
    const roofTileTex=canvasTexture(128,128,(g)=>{g.fillStyle="#67554a";g.fillRect(0,0,128,128);for(let y=0;y<128;y+=16)for(let x=0;x<128;x+=24){g.fillStyle=`hsl(${22+Math.random()*12} 18% ${27+Math.random()*18}%)`;g.beginPath();g.roundRect(x+(y/16%2)*12,y,23,17,4);g.fill();g.strokeStyle="rgba(20,16,13,.5)";g.stroke();}});
    houses.forEach((h,index)=>{
      const cx=(h.x+h.w/2)*CELL,cz=(h.z+h.d/2)*CELL,span=h.w*CELL/2,length=h.d*CELL+.35,pitch=.24;
      const roof=new THREE.Group();roof.position.set(cx,0,cz);scene.add(roof);roofs.push(roof);
      const roofMat=new THREE.MeshStandardMaterial({map:roofTileTex,color:h.roof,roughness:.86,side:THREE.DoubleSide});
      for(const side of[-1,1]){
        const panel=new THREE.Mesh(new THREE.BoxGeometry(span*1.1,.18,length),roofMat);
        panel.position.set(side*span/2,3+Math.tan(pitch)*span/2,0);panel.rotation.z=-side*pitch;roof.add(panel);
      }
      const gableShape=new THREE.Shape();gableShape.moveTo(-span/2,3);gableShape.lineTo(0,3+Math.tan(pitch)*span);gableShape.lineTo(span/2,3);gableShape.closePath();
      const gableGeo=new THREE.ShapeGeometry(gableShape);
      for(const zside of[-1,1]){const gable=new THREE.Mesh(gableGeo,new THREE.MeshStandardMaterial({color:h.siding,roughness:.92,side:THREE.DoubleSide}));gable.position.set(0,0,zside*length/2);roof.add(gable);}
      const roofline=new THREE.Mesh(new THREE.CylinderGeometry(.075,.075,length,8),new THREE.MeshStandardMaterial({color:"#453a32",roughness:.85}));roofline.rotation.x=Math.PI/2;roofline.position.set(0,3+Math.tan(pitch)*span,0);roof.add(roofline);
      // Porta com moldura, painéis e maçaneta de latão.
      const doorRow=h.z+Math.floor(h.d/2), doorX=h.door==="west"?h.x*CELL:(h.x+h.w)*CELL,doorZ=(doorRow+.5)*CELL;
      const frameMat=new THREE.MeshStandardMaterial({color:"#efe3ca",roughness:.75}),doorMat=new THREE.MeshStandardMaterial({map:woodTex,color:["#724a35","#57705a","#83573d"][index],roughness:.7}),brass=new THREE.MeshStandardMaterial({color:"#bd9a56",metalness:.65,roughness:.3});
      for(const dz of[-.62,.62])addBox(doorX,doorZ+dz,.16,.13,2.22,frameMat,1.11,true);
      addBox(doorX,doorZ,.16,1.38,.15,frameMat,2.15,true);
      const leaf=addBox(doorX+(h.door==="west"?.12:-.12),doorZ+.48,.1,1.05,1.96,doorMat,1.02,true);leaf.rotation.y=Math.PI/2;
      addBox(leaf.position.x+(h.door==="west"?-.07:.07),doorZ-.36,.045,.05,.045,brass,1.02,true);
      // Janelas envidraçadas com peitoril, caixilho e montante central.
      for(const xoff of[-span/2+2.2,span/2-2.2]){
        const wx=cx+xoff,wz=h.z*CELL-.09,wy=1.92;
        const glass=new THREE.Mesh(new THREE.PlaneGeometry(1.45,1.05),new THREE.MeshPhysicalMaterial({color:"#9dc5ce",roughness:.18,metalness:.08,transparent:true,opacity:.68,side:THREE.DoubleSide}));glass.position.set(wx,wy,wz);scene.add(glass);
        for(const sx of[-.76,.76])addBox(wx+sx,wz, .09,.16,1.2,frameMat,wy,true);
        for(const sy of[-.57,.57])addBox(wx,wz,1.6,.16,.09,frameMat,wy+sy,true);
        addBox(wx,wz, .055,.17,1.05,frameMat,wy,true);
        addBox(wx,wz-.04,1.72,.24,.12,woodMat,wy-.64,true);
      }
      // Caixa de correio, degrau e canteiro diante da casa.
      const frontX=h.door==="west"?doorX-1:doorX+1;
      addBox(frontX,doorZ+.95,.55,.45,.16,new THREE.MeshStandardMaterial({color:"#aaa08d",roughness:.9}),.08,true);
      const post=new THREE.Mesh(new THREE.CylinderGeometry(.07,.1,.85,8),darkWood);post.position.set(frontX, .43,doorZ+1.5);scene.add(post);
      addBox(frontX,doorZ+1.5,.28,.38,.24,new THREE.MeshStandardMaterial({color:index===0?"#486b8b":"#984a3d",metalness:.2,roughness:.55}),.91,true);
    });
    // Luminárias de rua, bancos e árvores ao longo da avenida e da praça.
    const lampMat=new THREE.MeshStandardMaterial({color:"#393c3c",metalness:.68,roughness:.4});
    const bulbMat=new THREE.MeshStandardMaterial({color:"#fff0c2",emissive:"#ffe29a",emissiveIntensity:1.4,roughness:.3});
    for(const z of[14,19])for(const x of[5,16,27,36]){
      const pole=new THREE.Mesh(new THREE.CylinderGeometry(.055,.09,4.3,8),lampMat);pole.position.set(x*CELL,2.15,z*CELL);scene.add(pole);
      const arm=addBox(x*CELL+ .42,z*CELL,.08,.08,1.1,lampMat,4.12,true);arm.rotation.z=-.7;
      const bulb=new THREE.Mesh(new THREE.SphereGeometry(.18,12,8),bulbMat);bulb.position.set(x*CELL+.82,4.05,z*CELL);scene.add(bulb);
    }
    for(const [x,z]of[[15,23],[18,23],[15,27],[18,27]]){
      const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.12,.2,2.2,9),darkWood);trunk.position.set(x*CELL,1.1,z*CELL);scene.add(trunk);
      const crown=new THREE.Mesh(new THREE.SphereGeometry(1.05,12,10),new THREE.MeshStandardMaterial({color:"#52734b",roughness:1}));crown.position.set(x*CELL,2.65,z*CELL);scene.add(crown);
      for(let i=0;i<4;i++){const b=new THREE.Mesh(new THREE.SphereGeometry(.58,9,8),new THREE.MeshStandardMaterial({color:i%2?"#627f50":"#486a43",roughness:1}));b.position.set(x*CELL+(Math.random()-.5)*.8,2.7+Math.random()*.65,z*CELL+(Math.random()-.5)*.8);scene.add(b);}
    }
    const addDesk = (x, z) => {
      addBox(x,z,1.12,.76,.14,wood,.79,true);
      [[-.47,-.3],[.47,-.3],[-.47,.3],[.47,.3]].forEach(([a,b])=>addBox(x+a,z+b,.065,.065,.72,darkWood,.36,true));
      addBox(x,z-.25,.7,.42,.25,wood,.56,true);
      addBox(x,z-.25,.46,.025,.035,green,.56,true);
      addBox(x,z+.58,.55,.13,.55,green,.34,true);
      addBox(x,z+.65,.42,.07,.035,wood,.55,true);
      // Cadeira de madeira com assento, pernas, montantes e encosto em painel.
      const cz=z+1.05;
      addBox(x,cz,.55,.52,.1,wood,.48,true);
      for(const [a,b] of [[-.21,-.19],[.21,-.19],[-.21,.19],[.21,.19]])addBox(x+a,cz+b,.045,.045,.47,darkWood,.235,true);
      for(const a of [-.21,.21])addBox(x+a,cz+.2,.045,.05,.9,darkWood,.72,true);
      addBox(x,cz+.2,.43,.055,.48,wood,.62,true);
    };
    const centers = Object.fromEntries(ROOM_NAMES.map(([c0,c1,r0,r1,name]) => [name, { x:(c0+c1+1)*CELL/2,z:(r0+r1+1)*CELL/2 }]));
    const classroom = centers["Sala de aula"];
    if (classroom) {
      addBox(classroom.x,classroom.z-2.3,3.1,.16,1.35,wood,1.62,true);
      addBox(classroom.x,classroom.z-2.38,2.65,.035,1.06,chalk,1.67,true);
      addBox(classroom.x,classroom.z-2.3,2.9,.11,.08,darkWood,1.08,true);
      for (const z of [-1.25, .25, 1.7]) for (const x of [-1.15, 1.15]) addDesk(classroom.x+x, classroom.z+z);
      addBox(classroom.x,classroom.z-1.35,1.55,.76,.14,darkWood,.82,true);
      addBox(classroom.x-.48,classroom.z-1.35,.42,.66,.55,wood,.49,true);
      for(let i=0;i<3;i++){addBox(classroom.x-.48,classroom.z-1.35,.32,.018,.025,green,.65+i*.12,true);addBox(classroom.x-.48,classroom.z-1.69,.08,.03,.025,darkWood,.65+i*.12,true);}
    }
    const library = centers.Biblioteca;
    if (library) for (const z of [-1.5, 0, 1.5]) {
      addBox(library.x,library.z+z,2.85,.28,1.95,wood,.99,true);
      for(const y of [.42,.88,1.34,1.79])addBox(library.x,library.z+z-.16,2.62,.055,.065,darkWood,y,true);
      for(let shelf=0;shelf<3;shelf++)for(let i=0;i<8;i++){
        const colors=[green,wood,chalk,darkWood],bh=.2+((i+shelf)%3)*.055;
        addBox(library.x-1.1+i*.31,library.z+z-.2,.22,.14,bh,colors[(i+shelf)%4],.5+shelf*.45+bh/2,true);
      }
    }
    const cafeteria = centers["RefeitÃ¡rio"] || centers["Refeitório"];
    if (cafeteria) for (const z of [-1.25,1.25]) {
      addBox(cafeteria.x,cafeteria.z+z,2.65,.85,.16,wood,.8,true);
      for(const [a,b]of[[-1.05,-.27],[1.05,-.27],[-1.05,.27],[1.05,.27]])addBox(cafeteria.x+a,cafeteria.z+z+b,.09,.09,.73,darkWood,.365,true);
      for(const x of[-.85,0,.85]){
        const cx=cafeteria.x+x,cz=cafeteria.z+z+.79;
        addBox(cx,cz,.48,.5,.09,wood,.48,true);
        for(const[a,b]of[[-.18,-.18],[.18,-.18],[-.18,.18],[.18,.18]])addBox(cx+a,cz+b,.04,.04,.45,darkWood,.225,true);
        addBox(cx,cz+.18,.43,.06,.68,wood,.78,true);addBox(cx,cz+.18,.34,.045,.44,green,.78,true);
      }
    }
    const music = centers["Sala de mÃºsica"] || centers["Sala de música"];
    if (music) {
      addBox(music.x,music.z,1.45,.78,.92,darkWood,.53,true);
      addBox(music.x,music.z-.42,1.32,.08,.3,chalk,1.16,true);
      for(let i=0;i<7;i++)addBox(music.x-.48+i*.16,music.z-.45,.055,.035,.2,wood,.9,true);
      addBox(music.x,music.z+.75,1.1,.32,.1,wood,.55,true);
      for(const x of[-.45,.45])addBox(music.x+x,music.z+.75,.055,.055,.5,darkWood,.25,true);
      const drum=new THREE.Mesh(new THREE.CylinderGeometry(.32,.32,.36,16),new THREE.MeshStandardMaterial({color:"#d8d0bb",roughness:.6}));drum.position.set(music.x-1.25,.9,music.z+.6);scene.add(drum);
    }
    const infirmary = centers.Enfermaria;
    if (infirmary) for(const z of [-.8,.9]) {
      const linen=new THREE.MeshStandardMaterial({color:"#eee9dd",roughness:.92});
      addBox(infirmary.x,infirmary.z+z,2,.88,.22,wood,.4,true);
      addBox(infirmary.x,infirmary.z+z,1.88,.78,.28,linen,.62,true);
      addBox(infirmary.x-.68,infirmary.z+z-.18,.48,.48,.1,new THREE.MeshStandardMaterial({color:"#faf7ee",roughness:.98}),.81,true);
      addBox(infirmary.x,infirmary.z+z-.45,2,.09,.82,green,.75,true);
      for(const x of[-.8,.8])for(const dz of[-.3,.3]){const wheel=new THREE.Mesh(new THREE.CylinderGeometry(.065,.065,.045,10),darkWood);wheel.rotation.z=Math.PI/2;wheel.position.set(infirmary.x+x,.08,infirmary.z+z+dz);scene.add(wheel);}
    }
    // Plantas nos cantos do corredor e junto à entrada.
    for (const [x,z] of [[CELL*5, CELL*5],[CELL*11,CELL*5],[CELL*5,CELL*7],[CELL*11,CELL*7]]) {
      addBox(x,z,.45,.45,.45,darkWood,.23);
      const bush = new THREE.Mesh(new THREE.SphereGeometry(.55,8,6),green); bush.position.set(x,.8,z); scene.add(bush);
    }

    let disposed = false;
    const loader = new THREE.TextureLoader();
    const people = characters
      .map((c, i) => ({ character: c, pos: findCell(String(i + 1)) }))
      .filter((p) => p.pos);

    snapshotRef.current=()=>{
      const visibility=[];
      try{
        for(const p of people){
          visibility.push([p.body,p.body?.visible],[p.tag,p.tag?.visible]);
          if(p.body)p.body.visible=false;
          if(p.tag)p.tag.visible=false;
        }
        renderer.render(scene,camera);
        const image=renderer.domElement.toDataURL("image/jpeg",.88);
        sessionStorage.setItem(MAP_SCENE_KEY,image);
        return image;
      }catch{
        try{sessionStorage.removeItem(MAP_SCENE_KEY);}catch{ /* armazenamento indisponÃ­vel */ }
        return "";
      }finally{
        for(const [object,visible]of visibility)if(object)object.visible=visible;
        try{renderer.render(scene,camera);}catch{ /* a cena pode estar desmontando */ }
      }
    };

    for (const person of people) {
      const { character, pos } = person;
      person.pos = { ...pos }; person.origin = { ...pos }; person.target = { ...pos }; person.nextThink = 2 + Math.random()*5;
      person.walkCycle = Math.random() * Math.PI * 2;
      const show = (tex) => {
        if (disposed) { tex?.dispose(); return; }
        person.body = createAvatarModel(character.name, tex, character.avatar_face);
        const appearance = normalizeCustomization(character.avatar_customization, "production");
        applyCustomization(person.body, appearance, "production");
        person.body.scale.setScalar(appearance.scale);
        person.body.position.set(pos.x,0,pos.z);
        scene.add(person.body);
        tex?.dispose();
      };
      const loadPng=()=>character.avatar_url?loader.load(character.avatar_url,(tex)=>{tex.colorSpace=THREE.SRGBColorSpace;show(tex);},undefined,()=>show(null)):show(null);
      const mapVrmId=character.map_vrm_id||character.vrm_id;
      const modelFile=mapVrmId?getVrm(mapVrmId):fetch('/models/map-avatar-rigged.glb').then(r=>r.ok?r.blob():null);
      if(modelFile){
        modelFile.then(async(file)=>{
          if(!file)throw new Error("Modelo 3D ausente");
          const [{GLTFLoader},vrmApi]=await Promise.all([import("three/examples/jsm/loaders/GLTFLoader.js"),file.name?.toLowerCase().endsWith(".vrm")?import("@pixiv/three-vrm"):Promise.resolve(null)]);
          const modelLoader=new GLTFLoader();if(vrmApi)modelLoader.register((parser)=>new vrmApi.VRMLoaderPlugin(parser));
          const gltf=await modelLoader.parseAsync(await file.arrayBuffer(),"");
          const vrm=gltf.userData.vrm,model=vrm?.scene||gltf.scene;
          if(!model)throw new Error("Modelo 3D invalido");
          if(disposed){if(vrm)vrmApi.VRMUtils.deepDispose(model);return;}
          if(vrm)vrmApi.VRMUtils.rotateVRM0(vrm);
          const appearance=normalizeCustomization(character.avatar_customization,vrm?"vrm":"production");
          applyCustomization(model,appearance,vrm?"vrm":"production");
          model.traverse((object)=>{object.frustumCulled=false;});model.updateMatrixWorld(true);
          const bounds=new THREE.Box3().setFromObject(model),height=bounds.getSize(new THREE.Vector3()).y||1.7,scale=1.78/height*appearance.scale;
          const root=new THREE.Group();root.add(model);root.scale.setScalar(scale);root.position.set(pos.x,-bounds.min.y*scale,pos.z);root.rotation.y=Math.PI;
          person.body=root;person.vrm=vrm||null;person.gltfModel=vrm?null:model;person.walkCycle=Math.random()*Math.PI*2;
          person.boneRest={};
          const boneNames=vrm?["leftUpperLeg","rightUpperLeg","leftUpperArm","rightUpperArm"]:["thigh.L","thigh.R","upperArm.L","upperArm.R"];
          for(const boneName of boneNames){const bone=vrm?vrm.humanoid.getNormalizedBoneNode(boneName):model.getObjectByName(boneName);if(bone)person.boneRest[boneName]={bone,rotation:bone.rotation.clone()};}
          scene.add(root);
        }).catch(loadPng);
      }else loadPng();
      const tag = nameTag(character.name);
      tag.position.set(pos.x, 2.08, pos.z);
      person.tag = tag;
      scene.add(tag);
    }

    const resize = () => {
      const { clientWidth: w, clientHeight: h } = mount;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();

    const player = loadSaved();
    const previewRoots = new Map();
    const previewLoads = new Map();
    let activePreviewVariant = null;
    let previewRequestId = 0;
    const previewUrl = (variant) => variant === "einar"
      ? "/models/experimental/einar-baked-experimental.glb"
      : "/models/map-avatar-rigged.glb";
    const activatePlayerPreview = async (variant) => {
      const requestId = ++previewRequestId;
      if (disposed) return;
      setPlayerAvatarError("");
      let root = previewRoots.get(variant);
      if (!root) {
        setPlayerAvatarLoading(true);
        let pending = previewLoads.get(variant);
        if (!pending) {
          pending = (async () => {
            const [{ GLTFLoader }, response] = await Promise.all([
              import("three/examples/jsm/loaders/GLTFLoader.js"),
              fetch(previewUrl(variant)),
            ]);
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const gltf = await new GLTFLoader().parseAsync(await response.arrayBuffer(), "");
            const model = gltf.scene;
            if (!model) throw new Error("O GLB não contém uma cena.");
            if (disposed) {
              disposeSceneResources(model);
              return null;
            }
            model.traverse((object) => { object.frustumCulled = false; });
            const appearance = loadPlayerCustomization();
            applyCustomization(model, appearance, variant);
            const locomotion = createAvatarLocomotion(model, { mechanicalRightArm: variant === "einar" });
            if (variant === "einar" && !locomotion.available) {
              disposeSceneResources(model);
              throw new Error("O rig do Einar não expõe ossos compatíveis com locomoção procedural.");
            }
            model.updateMatrixWorld(true);
            const bounds = new THREE.Box3().setFromObject(model);
            const height = bounds.getSize(new THREE.Vector3()).y || 1.78;
            const scale = 1.78 / height * appearance.scale;
            const avatarRoot = new THREE.Group();
            avatarRoot.name = `player-avatar-preview-${variant}`;
            avatarRoot.add(model);
            avatarRoot.scale.setScalar(scale);
            avatarRoot.position.set(player.x, -bounds.min.y * scale, player.z);
            avatarRoot.rotation.y = player.yaw + Math.PI;
            avatarRoot.visible = false;
            avatarRoot.userData.groundOffset = -bounds.min.y * scale;
            avatarRoot.userData.locomotion = locomotion;
            avatarRoot.userData.animationSpeed = 0;
            scene.add(avatarRoot);
            previewRoots.set(variant, avatarRoot);
            return avatarRoot;
          })();
          previewLoads.set(variant, pending);
        }
        try {
          root = await pending;
        } catch (loadError) {
          if (requestId === previewRequestId && !disposed) {
            setPlayerAvatarLoading(false);
            setPlayerAvatarError(`Falha ao carregar o avatar: ${loadError.message}`);
            if (variant === "einar") setPlayerAvatarVariant("production");
          }
          return;
        } finally {
          if (previewLoads.get(variant) === pending) previewLoads.delete(variant);
        }
      }
      if (!root || disposed || requestId !== previewRequestId) return;
      activePreviewVariant = variant;
      for (const [key, avatarRoot] of previewRoots) {
        avatarRoot.visible = key === variant && (topViewRef.current || thirdPersonRef.current);
      }
      setPlayerAvatarLoading(false);
    };
    playerAvatarLoaderRef.current = activatePlayerPreview;
    const spectator = { x:player.x, y:4.5, z:player.z+2.5, yaw:0, pitch:-.52 };
    const thirdCamera = { yaw: 0, pitch: 0.28, initialized: false };
    const keys = new Set();
    let dragX = null, dragY = null;

    const free = (x, z) =>
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].every(([dx, dz]) => !isWall(x + dx * RADIUS, z + dz * RADIUS)) &&
      people.every((p) => Math.hypot(x - p.pos.x, z - p.pos.z) > 0.8);

    const onKeyDown = (e) => {
      if (e.code.startsWith("Arrow")) e.preventDefault();
      if (e.code === "KeyE" && !e.repeat && !topViewRef.current) talk();
      keys.add(e.code);
    };
    const onKeyUp = (e) => keys.delete(e.code);
    const onBlur = () => { keys.clear(); dragX = null; };
    const onDown = (e) => { dragX = e.clientX; dragY = e.clientY; renderer.domElement.setPointerCapture(e.pointerId); };
    const onMove = (e) => {
      if (dragX === null) return;
      const dx=e.clientX-dragX, dy=e.clientY-dragY;
      if(topViewRef.current){ spectator.yaw-=dx*.004; spectator.pitch=Math.max(-1.48,Math.min(-.12,spectator.pitch-dy*.004)); }
      else if (thirdPersonRef.current) { thirdCamera.yaw -= dx * 0.005; thirdCamera.pitch = Math.max(0.08, Math.min(0.72, thirdCamera.pitch + dy * 0.003)); }
      else player.yaw -= dx * 0.005;
      dragX = e.clientX; dragY=e.clientY;
    };
    const onUp = () => { dragX = null; dragY=null; };
    window.addEventListener("resize", resize);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    const el = renderer.domElement;
    el.style.touchAction = "none";
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onUp);

    const mini = miniRef.current.getContext("2d");
    const drawMini = () => {
      const s = 8;
      mini.clearRect(0, 0, cols * s, rows * s);
      LAYOUT.forEach((line, row) =>
        [...line].forEach((ch, col) => {
          mini.fillStyle = ch==="#"?"#d2c6b1":ch==="r"?"#303536":ch==="s"?"#9d9a8e":ch==="g"?"#476447":ch==="h"?"#855d45":"rgba(10,8,20,0.72)";
          mini.fillRect(col * s, row * s, s, s);
        }),
      );
      const dot = (x, z, color) => {
        mini.fillStyle = color;
        mini.beginPath();
        mini.arc((x / CELL) * s, (z / CELL) * s, 3, 0, Math.PI * 2);
        mini.fill();
      };
      people.forEach((p) => dot(p.pos.x, p.pos.z, "#f0abfc"));
      dot(player.x, player.z, "#fff");
      if(topViewRef.current)dot(spectator.x,spectator.z,"#58e4f5");
      mini.strokeStyle = "#fff";
      mini.beginPath();
      mini.moveTo((player.x / CELL) * s, (player.z / CELL) * s);
      mini.lineTo((player.x / CELL) * s - Math.sin(player.yaw) * 9, (player.z / CELL) * s - Math.cos(player.yaw) * 9);
      mini.stroke();
    };

    const axis = (a, b, c, d) => (keys.has(a) || keys.has(b) ? 1 : 0) - (keys.has(c) || keys.has(d) ? 1 : 0);
    const clock = new THREE.Clock();
    let raf;
    const animate = () => {
      raf = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      roofs.forEach((roof)=>{roof.visible=!topViewRef.current&&!thirdPersonRef.current;});
      schoolCeiling.visible=!topViewRef.current&&!thirdPersonRef.current;
      for (const p of people) {
        p.vrm?.update(dt);
        p.nextThink -= dt;
        if (p.nextThink <= 0 || Math.hypot(p.pos.x-p.target.x,p.pos.z-p.target.z)<.22) {
          p.nextThink = 3 + Math.random()*6;
          if (Math.random() < .7) {
            for(let attempt=0;attempt<12;attempt++) {
              const tx=p.origin.x+(Math.random()-.5)*4.5, tz=p.origin.z+(Math.random()-.5)*4.5;
              if (!isWall(tx,tz) && !blocked(p.pos,{x:tx,z:tz}) && !people.some(q=>q!==p&&Math.hypot(tx-q.pos.x,tz-q.pos.z)<.9)) { p.target={x:tx,z:tz}; break; }
            }
          } else p.target={...p.origin};
        }
        const vx=p.target.x-p.pos.x, vz=p.target.z-p.pos.z, distance=Math.hypot(vx,vz);
        const desiredSpeed=distance > .12 ? .65 : 0;
        p.moveSpeed=THREE.MathUtils.damp(p.moveSpeed||0,desiredSpeed,desiredSpeed>0?4.5:8,dt);
        let walking=false;
        if(distance>.12&&p.moveSpeed>.035){
          const step=Math.min(distance,dt*p.moveSpeed),nx=p.pos.x+vx/distance*step,nz=p.pos.z+vz/distance*step;
          if(!isWall(nx,nz)){
            walking=p.moveSpeed>.08;p.pos.x=nx;p.pos.z=nz;
            if(p.body&&walking){
              const targetYaw=Math.atan2(-vx,-vz)+((p.vrm||p.gltfModel)?Math.PI:0),delta=Math.atan2(Math.sin(targetYaw-p.body.rotation.y),Math.cos(targetYaw-p.body.rotation.y));
              p.body.rotation.y+=delta*Math.min(1,dt*5.5);
            }
          }
        }
        const stride=Math.min(1,p.moveSpeed/.65);
        if(p.vrm||p.gltfModel){p.walkCycle+=dt*(1.6+stride*5.4);for(const[name,entry]of Object.entries(p.boneRest||{})){const bone=entry.bone||p.vrm?.humanoid.getNormalizedBoneNode(name),base=entry.rotation||entry;if(bone){const phase=name.toLowerCase().includes("arm")?Math.PI:0,amount=.025+stride*.24;bone.rotation.x=base.x+Math.sin(p.walkCycle+phase)*amount;}}}
        else if(p.body?.userData.walkParts){
          p.walkCycle+=dt*(1.6+stride*5.4);
          const strength=.04+stride*.96,swingAxis=new THREE.Vector3(1,0,0);
          for(const part of p.body.userData.walkParts){
            const phase=part.userData.walkPhase||0,amplitude=part.userData.walkAmplitude||.16;
            const swing=new THREE.Quaternion().setFromAxisAngle(swingAxis,Math.sin(p.walkCycle+phase)*amplitude*strength);
            if(part.userData.restQuaternion)part.quaternion.copy(part.userData.restQuaternion).premultiply(swing);
          }
          const head=p.body.userData.head;
          if(head){head.rotation.z=Math.sin(p.walkCycle*.5)*.018;head.rotation.x=Math.sin(p.walkCycle)*.012*strength;}
          p.body.position.y=stride>.05?Math.abs(Math.sin(p.walkCycle*2))*.015*stride:Math.sin(p.walkCycle*.5)*.003;
        }
        if(p.body){p.body.position.x=p.pos.x;p.body.position.z=p.pos.z;}
        p.tag.position.set(p.pos.x,2.08,p.pos.z);
      }
      const turnInput = axis("ArrowLeft", "ArrowLeft", "ArrowRight", "ArrowRight");
      if (thirdPersonRef.current && !topViewRef.current) thirdCamera.yaw += turnInput * TURN * dt;
      else if (!topViewRef.current) player.yaw += turnInput * TURN * dt;
      const forward = axis("KeyW", "ArrowUp", "KeyS", "ArrowDown");
      const side = axis("KeyD", "KeyD", "KeyA", "KeyA");
      const len = Math.hypot(forward, side) || 1;
      const running = keys.has("ShiftLeft") || keys.has("ShiftRight");
      const moveYaw = thirdPersonRef.current && !topViewRef.current ? player.yaw + thirdCamera.yaw : player.yaw;
      const step = (SPEED * (running ? 1.65 : 1) * dt) / len;
      const sin = Math.sin(moveYaw);
      const cos = Math.cos(moveYaw);
      const dx = (-sin * forward + cos * side) * step;
      const dz = (-cos * forward - sin * side) * step;
      // Um eixo de cada vez, para deslizar ao longo das paredes.
      let playerMoveSpeed = 0;
      if (!topViewRef.current) {
        const oldX = player.x, oldZ = player.z;
        if (free(player.x + dx, player.z)) player.x += dx;
        if (free(player.x, player.z + dz)) player.z += dz;
        const movedX = player.x - oldX, movedZ = player.z - oldZ;
        playerMoveSpeed = dt > 0 ? Math.hypot(movedX, movedZ) / dt : 0;
        if (thirdPersonRef.current && playerMoveSpeed > 0.04) {
          const targetYaw = Math.atan2(-movedX, -movedZ);
          const delta = Math.atan2(Math.sin(targetYaw - player.yaw), Math.cos(targetYaw - player.yaw));
          const appliedTurn = delta * Math.min(1, dt * 9);
          player.yaw += appliedTurn;
          thirdCamera.yaw -= appliedTurn;
        }
        for (const [variant, avatarRoot] of previewRoots) {
          avatarRoot.visible = variant === activePreviewVariant && (thirdPersonRef.current || topViewRef.current);
        }
      } else {
        const speed=9*dt, sf=Math.sin(spectator.yaw), cf=Math.cos(spectator.yaw);
        spectator.x += (-sf*forward+cf*side)*speed;
        spectator.z += (-cf*forward-sf*side)*speed;
        spectator.y += (keys.has("KeyE")?speed:0)-(keys.has("KeyQ")?speed:0);
        spectator.yaw += axis("ArrowLeft","ArrowLeft","ArrowRight","ArrowRight")*1.7*dt;
      }
      for (const avatarRoot of previewRoots.values()) {
        avatarRoot.userData.animationSpeed = playerMoveSpeed;
        avatarRoot.userData.locomotion?.update(playerMoveSpeed, dt, running && playerMoveSpeed > SPEED * 0.9);
      }

      for (const [variant, avatarRoot] of previewRoots) {
        avatarRoot.position.set(player.x, avatarRoot.userData.groundOffset, player.z);
        avatarRoot.rotation.y = player.yaw + Math.PI;
        avatarRoot.visible = variant === activePreviewVariant && (topViewRef.current || thirdPersonRef.current);
      }

      if (topViewRef.current) {
        camera.up.set(0,1,0); camera.position.set(spectator.x,spectator.y,spectator.z);
        camera.rotation.order="YXZ"; camera.rotation.set(spectator.pitch,spectator.yaw,0);
      } else if (thirdPersonRef.current) {
        const lookX = player.x, lookY = 0.92, lookZ = player.z;
        const cameraYaw = player.yaw + thirdCamera.yaw;
        let distance = 4.2;
        for (let i = 1; i <= 14; i++) {
          const t = i / 14;
          const sampleX = player.x + Math.sin(cameraYaw) * distance * t;
          const sampleZ = player.z + Math.cos(cameraYaw) * distance * t;
          if (isWall(sampleX, sampleZ)) { distance = Math.max(1.35, distance * t - 0.35); break; }
        }
        const targetPosition = new THREE.Vector3(
          player.x + Math.sin(cameraYaw) * distance,
          lookY + Math.sin(thirdCamera.pitch) * distance,
          player.z + Math.cos(cameraYaw) * distance,
        );
        if (!thirdCamera.initialized) { camera.position.copy(targetPosition); thirdCamera.initialized = true; }
        else camera.position.lerp(targetPosition, 1 - Math.exp(-7 * dt));
        camera.up.set(0,1,0);
        camera.lookAt(lookX, lookY, lookZ);
      } else {
        camera.up.set(0,1,0); camera.position.set(player.x, EYE, player.z);
        camera.rotation.set(0, player.yaw, 0);
      }

      // Personagem mais próximo que está à frente e visível.
      let best = null;
      let bestDist = REACH;
      for (const p of people) {
          const vx = p.pos.x - player.x;
        const vz = p.pos.z - player.z;
        const d = Math.hypot(vx, vz);
        const facing = (-Math.sin(player.yaw) * vx - Math.cos(player.yaw) * vz) / d;
        if (d < bestDist && facing > 0.6 && !blocked(player, p.pos)) {
          best = p.character;
          bestDist = d;
        }
      }
      if (best?.id !== nearRef.current?.id) {
        nearRef.current = best;
        setNear(best);
      }
      nearPlaceRef.current=best?placeAt(people.find((p)=>p.character.id===best.id)?.pos||player):"";
      const focus=topViewRef.current?spectator:player;
      const col = Math.floor(focus.x / CELL);
      const row = Math.floor(focus.z / CELL);
      const found = ROOM_NAMES.find(([c0, c1, r0, r1]) => col >= c0 && col <= c1 && row >= r0 && row <= r1);
      if (found) setRoom(found[4]);

      drawMini();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      disposed = true;
      snapshotRef.current=null;
      cancelAnimationFrame(raf);
      try {
        sessionStorage.setItem(SAVE_KEY, JSON.stringify(player));
      } catch { /* armazenamento bloqueado */ }
      window.removeEventListener("resize", resize);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      playerAvatarLoaderRef.current = null;
      disposeSceneResources(scene);
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
      nearRef.current = null;
    };
  }, [characters]);

  useEffect(() => {
    playerAvatarVariantRef.current = playerAvatarVariant;
    if (topView || thirdPerson) playerAvatarLoaderRef.current?.(playerAvatarVariant);
  }, [playerAvatarVariant, topView, thirdPerson]);

  return (
    <div className="fixed inset-0 overflow-hidden bg-[#1a1530] text-white select-none">
      <div ref={mountRef} className="absolute inset-0 cursor-grab active:cursor-grabbing" />
      <Link to="/" className="absolute left-5 top-5 inline-flex items-center gap-2 rounded-full bg-black/50 px-4 py-2 text-sm text-white/70 hover:text-white">
        <ArrowLeft className="h-4 w-4" /> Galeria
      </Link>
      <div className="absolute left-5 top-16 flex max-w-[calc(100vw-2.5rem)] flex-wrap gap-2">
        <button onClick={() => { setThirdPerson(false); setTopView(v=>!v); }} className="inline-flex items-center gap-2 rounded-full bg-black/60 px-4 py-2 text-sm hover:bg-black/80"><Eye className="h-4 w-4"/>{topView ? "Voltar à primeira pessoa" : "Ver de cima"}</button>
        <button onClick={() => { setTopView(false); setThirdPerson(v=>!v); }} aria-pressed={thirdPerson} className="inline-flex items-center gap-2 rounded-full bg-black/60 px-4 py-2 text-sm hover:bg-black/80"><UserRound className="h-4 w-4"/>{thirdPerson ? "Primeira pessoa" : "Terceira pessoa"}</button>
        <button onClick={() => setSocialOpen(v=>!v)} className="inline-flex items-center gap-2 rounded-full bg-black/60 px-4 py-2 text-sm hover:bg-black/80"><Users className="h-4 w-4"/>Relações</button>
        <Link to="/personalizar" className="inline-flex items-center gap-2 rounded-full bg-black/60 px-4 py-2 text-sm hover:bg-black/80"><UserRound className="h-4 w-4"/>Personagens</Link>
      </div>
      {(topView || thirdPerson) && <div className="absolute left-5 top-28 rounded-xl border border-white/10 bg-black/65 p-3 shadow-lg backdrop-blur">
        <p className="mb-2 text-[11px] uppercase tracking-wide text-white/55">Avatar de inspeção</p>
        <div className="flex gap-1" role="group" aria-label="Variante do avatar do jogador">
          {[['production', 'Produção'], ['einar', 'Einar']].map(([variant, label]) => <button key={variant} type="button" aria-pressed={playerAvatarVariant === variant} onClick={() => setPlayerAvatarVariant(variant)} className={`rounded-lg px-3 py-1.5 text-xs transition ${playerAvatarVariant === variant ? 'bg-white text-slate-900' : 'bg-white/10 text-white/75 hover:bg-white/20'}`}>{label}</button>)}
        </div>
        {playerAvatarLoading && <p className="mt-2 text-xs text-white/65">Carregando avatar…</p>}
        {playerAvatarError && <p role="status" className="mt-2 max-w-56 text-xs text-rose-200">{playerAvatarError}</p>}
      </div>}
      {socialOpen && <div className={`absolute left-5 ${topView || thirdPerson ? "top-44" : "top-28"} w-64 rounded-2xl border border-white/10 bg-slate-950/90 p-4 shadow-xl backdrop-blur`}>
        <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold"><Users className="h-4 w-4"/>Laços da escola</h2>
        <p className="mb-3 text-xs text-white/50">Converse para fortalecer seus vínculos.</p>
        <div className="space-y-3">{(characters||[]).map(c=>{const score=relationships[c.id]||0;return <div key={c.id} className="flex items-center justify-between gap-2 text-sm"><span className="flex min-w-0 items-center gap-2 truncate"><UserRound className="h-4 w-4 shrink-0 text-fuchsia-300"/>{c.name}</span><span className="shrink-0 text-amber-300">{"★".repeat(Math.max(1,Math.min(5,Math.round(score/20)+1)))}<span className="text-white/20">{"★".repeat(4-Math.max(0,Math.min(4,Math.round(score/20))))}</span></span></div>})}</div>
      </div>}
      <div className="pointer-events-none absolute right-5 top-5 flex flex-col items-end gap-2">
        <canvas ref={miniRef} width={LAYOUT[0].length * 8} height={LAYOUT.length * 8} className="rounded-lg" />
        <span className="rounded-full bg-black/50 px-3 py-1 text-xs text-white/70">{room}</span>
      </div>
      <p className="pointer-events-none absolute bottom-5 left-5 rounded-2xl bg-black/50 px-4 py-2 text-xs text-white/60">
        {topView ? "Modo espectador: WASD move a câmera · Q/E ajusta a altura · arraste para olhar" : thirdPerson ? "W A S D para andar · Shift para correr · arraste ou use ← → para orbitar a câmera · E para conversar" : "W A S D para andar · arraste o mouse ou use ← → para olhar · E para conversar"}
      </p>
      {near && !topView && (
        <button onClick={talk} className="absolute bottom-20 left-1/2 -translate-x-1/2 rounded-full bg-white px-6 py-3 text-sm font-medium text-slate-900">
          E · Conversar com {near.name}
        </button>
      )}
      {(error || characters?.length === 0) && (
        <p className="absolute left-1/2 top-20 -translate-x-1/2 rounded-2xl bg-black/70 px-5 py-3 text-sm">
          {error || <>Nenhum personagem no mapa. <Link to="/editor" className="underline">Criar o primeiro</Link></>}
        </p>
      )}
    </div>
  );
}
