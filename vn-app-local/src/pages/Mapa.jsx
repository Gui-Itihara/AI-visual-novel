import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import * as THREE from "three";
import { Sky } from "three/addons/objects/Sky.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { ArrowLeft, Users, Eye, UserRound } from "lucide-react";
import { Character, CHARACTERS_STORAGE_KEY } from "@/lib/localdb";
import { getVrm } from "@/lib/vrmStore";
import { LAYOUT, CELL, ROOM_NAMES, BUILDINGS, isWall, findCell, findNpcPath } from "@/lib/mapLayout";
import { RESIDENTIAL_HOUSES, getResidentialNavigationBlockedCells } from "@/lib/residentialHouseCatalog";
import { createResidentialHouse } from "@/lib/residentialHouseBuilder";
import { createCommercialBuilding } from "@/lib/commercialBuildingBuilder";
import { createAvatarModel } from "@/lib/avatarModel3d";
import { createAvatarLocomotion } from "@/lib/avatarLocomotion";
import { applyCustomization, generateAra3DAvatar, loadPlayerCustomization, normalizeCustomization } from "@/lib/avatarCustomization";
import { createCachedAvatarInstance } from "@/lib/avatarModelCache";
import { availableForSocial, completeActivity, endSocial, startSocial, urgentNeed } from "@/lib/npcSimulation/brain";
import { catchUpWorld, pickPartner, recentHappenings, resolveEncounter } from "@/lib/npcSimulation/social";
import { mergeSimulationSnapshot } from "@/lib/npcSimulation/persistence";
import { appendMemory } from "@/lib/npcSimulation/memory";
import { ACTIVITY_LABELS, reservationKey } from "@/lib/npcSimulation/affordances";
import { attachNpcSimulation, createNpcState, decideNpcActivity, updateNpcNeeds } from "@/lib/npcSimulation/manager";
import { loadSimulation } from "@/lib/npcSimulation/persistence";
import { getRelationship, relationshipKey } from "@/lib/npcSimulation/relationships";
import { affordancesFor } from "@/lib/npcSimulation/affordances";
import { mayRunAutonomy } from "@/lib/npcSimulation/playerIntent";
import { loadSocialRelationships, loadSocialWorld, relationshipStage, saveSocialWorld, expireDueEvents, makeAutonomousInitiative } from "@/lib/npcSimulation/narrativeState";
import Novel from "@/pages/Novel";

const EYE = 1.55;
const SPEED = 3.2; // m/s
const TURN = 2.2; // rad/s
const RADIUS = 0.35;
const REACH = 2.6;
const SAVE_KEY = "vn_map_pos_bairro_v2";
const MAP_SCENE_KEY = "vn_map_scene_snapshot";
const POLYHAVEN_MODELS = "/assets/world/furniture/polyhaven";
const NPC_ROUTINE_KEY = "vn_map_npc_routines_v1";
const npcRandom = (seed) => { let value = seed >>> 0; return () => { value = (Math.imul(value, 1664525) + 1013904223) >>> 0; return value / 4294967296; }; };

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
    if (object.geometry && !object.userData?.sharedAvatarGeometry) geometries.add(object.geometry);
    for (const material of (Array.isArray(object.material) ? object.material : [object.material])) {
      if (!material) continue;
      materials.add(material);
      if (!material.userData?.sharedAvatarTextures) for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
    }
  });
  textures.forEach((texture) => texture.dispose());
  materials.forEach((material) => material.dispose());
  geometries.forEach((geometry) => geometry.dispose());
}

const faceToward=(p,x,z)=>{if(!p.body)return;const dx=x-p.pos.x,dz=z-p.pos.z;if(Math.hypot(dx,dz)<.05)return;p.body.rotation.set(0,Math.atan2(-dx,-dz)+((p.vrm||p.gltfModel)?Math.PI:0),0);};

export default function Mapa() {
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
  const [mapOpen, setMapOpen] = useState(false);
  const mapOpenRef = useRef(false);
  const [thirdPerson, setThirdPerson] = useState(false);
  const thirdPersonRef = useRef(false);
  const [playerAvatarVariant, setPlayerAvatarVariant] = useState(() => loadPlayerCustomization().modelId);
  const [playerAvatarLoading, setPlayerAvatarLoading] = useState(false);
  const [playerAvatarError, setPlayerAvatarError] = useState("");
  const [relationships, setRelationships] = useState(() => loadSocialRelationships());
  const relationshipsRef = useRef(relationships);
  const [socialOpen, setSocialOpen] = useState(false);
  const [insideBuildingName, setInsideBuildingName] = useState("");
  const [worldTimeLabel, setWorldTimeLabel] = useState("15:00");
  const [diagnosticNpc, setDiagnosticNpc] = useState(null);
  const [diagnosticOpen, setDiagnosticOpen] = useState(false);
  const [diagnosticData, setDiagnosticData] = useState([]);
  const [conversationNpcId, setConversationNpcId] = useState(null);
  const [conversationMinimized, setConversationMinimized] = useState(false);
  const [visualConversation, setVisualConversation] = useState(false);
  const [conversationScene, setConversationScene] = useState("");
  const [conversationPlace, setConversationPlace] = useState("");
  const visualConversationRef = useRef(false);

  useEffect(() => { relationshipsRef.current = relationships; }, [relationships]);
  useEffect(() => { topViewRef.current = topView; }, [topView]);
  useEffect(() => { thirdPersonRef.current = thirdPerson; }, [thirdPerson]);

  useEffect(() => {
    let live = true;
    const refreshCharacters = () => {
      Character.list().then((items) => { if (live) setCharacters(items); }).catch((reason) => console.error("Falha ao atualizar personagens do mapa", reason));
    };
    const onStorage = (event) => { if (event.key === CHARACTERS_STORAGE_KEY) refreshCharacters(); };
    const onVisibility = () => { if (document.visibilityState === "visible") refreshCharacters(); };
    refreshCharacters();
    window.addEventListener("vn-characters-updated", refreshCharacters);
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", refreshCharacters);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      live = false;
      window.removeEventListener("vn-characters-updated", refreshCharacters);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", refreshCharacters);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  const talk = () => {
    if (nearRef.current) {
      const id = nearRef.current.id;
      if(conversationNpcId&&conversationNpcId!==id)window.__vnMapNpcConversation?.(conversationNpcId,false);
      try {
        const routines=JSON.parse(sessionStorage.getItem(NPC_ROUTINE_KEY)||"{}");
        const live=window.__vnMapNpcRoutineSnapshot?.();
        if(live?.[id])routines[id]=live[id];
        sessionStorage.setItem(NPC_ROUTINE_KEY,JSON.stringify(routines));
      } catch { /* a conversa pode continuar sem salvar a rotina */ }
      setConversationScene(snapshotRef.current?.()||"");
      setConversationPlace(nearPlaceRef.current||room||"");
      setConversationNpcId(id);
      setConversationMinimized(false);
      setVisualConversation(false);
      visualConversationRef.current=false;
      window.__vnMapNpcConversation?.(id,true);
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
    renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
    mount.appendChild(renderer.domElement);

    const cols = LAYOUT[0].length;
    const rows = LAYOUT.length;
    const width = cols * CELL;
    const depth = rows * CELL;

    const scene = new THREE.Scene();
    const sky = new Sky(); sky.scale.setScalar(4500); scene.add(sky);
    const skyUniforms=sky.material.uniforms;
    skyUniforms.turbidity.value=7.2;skyUniforms.rayleigh.value=2.1;skyUniforms.mieCoefficient.value=.006;skyUniforms.mieDirectionalG.value=.82;
    const nightFog=new THREE.Color("#111a2c"),dayFog=new THREE.Color("#c2d2cf"),sunsetFog=new THREE.Color("#d78d68");
    scene.fog = new THREE.Fog(dayFog, 40, 148);
    const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 260);
    const hemisphere=new THREE.HemisphereLight(0xd8e9ff,0x5c6254,1.15);scene.add(hemisphere);
    const sun = new THREE.DirectionalLight(0xffe7c4,2.2);sun.position.set(-8,35,-5);scene.add(sun);
    sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);sun.shadow.camera.left=-58;sun.shadow.camera.right=58;sun.shadow.camera.top=58;sun.shadow.camera.bottom=-58;sun.shadow.camera.near=.5;sun.shadow.camera.far=220;sun.shadow.camera.updateProjectionMatrix();sun.shadow.bias=-.00018;sun.shadow.normalBias=.035;
    sun.target.position.set(width/2,0,depth/2);scene.add(sun.target);
    const fillLight=new THREE.DirectionalLight(0xc6d6ef,.24);fillLight.position.set(8,12,10);scene.add(fillLight);
    const rimLight=new THREE.DirectionalLight(0xffc28d,.35);rimLight.position.set(-3,8,12);scene.add(rimLight);
    const starGeometry=new THREE.BufferGeometry(),starPositions=new Float32Array(1200*3);
    let starSeed=91827;const starRandom=()=>{starSeed=(Math.imul(starSeed,1664525)+1013904223)>>>0;return starSeed/4294967296;};
    for(let i=0;i<1200;i++){const angle=starRandom()*Math.PI*2,elevation=.12+starRandom()*1.35,radius=310;starPositions[i*3]=width/2+Math.cos(angle)*Math.cos(elevation)*radius;starPositions[i*3+1]=70+Math.sin(elevation)*radius;starPositions[i*3+2]=depth/2+Math.sin(angle)*Math.cos(elevation)*radius;}
    starGeometry.setAttribute("position",new THREE.BufferAttribute(starPositions,3));
    const stars=new THREE.Points(starGeometry,new THREE.PointsMaterial({color:"#dbe8ff",size:1.1,sizeAttenuation:false,transparent:true,opacity:.85,depthWrite:false}));stars.visible=false;scene.add(stars);
    const moon=new THREE.Mesh(new THREE.SphereGeometry(3.4,20,16),new THREE.MeshBasicMaterial({color:"#e9edf0",fog:false}));moon.position.set(width*.72,78,depth*.76);moon.visible=false;scene.add(moon);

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
    const loader = new THREE.TextureLoader();
    const loadPbrMap=(path,color=false,repeat=2)=>{const texture=loader.load(path);texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.repeat.set(repeat,repeat);if(color)texture.colorSpace=THREE.SRGBColorSpace;return texture;};
    const woodMaps={map:loadPbrMap("/assets/world/materials/polyhaven/brown_planks_03/brown_planks_03_diff_1k.jpg",true,1),normalMap:loadPbrMap("/assets/world/materials/polyhaven/brown_planks_03/brown_planks_03_nor_gl_1k.jpg",false,1),roughnessMap:loadPbrMap("/assets/world/materials/polyhaven/brown_planks_03/brown_planks_03_rough_1k.jpg",false,1)};
    const woodMat=new THREE.MeshStandardMaterial({...woodMaps,bumpMap:floorBump,bumpScale:.018,roughness:.82});
    const floorMats={g:new THREE.MeshStandardMaterial({map:grassTex,roughness:1}),r:new THREE.MeshStandardMaterial({map:roadTex,roughness:.96}),s:new THREE.MeshStandardMaterial({map:concreteTex,roughness:.92}),wood:woodMat};
    const tileGeo=new THREE.PlaneGeometry(CELL,CELL);tileGeo.rotateX(-Math.PI/2);
    const tiles={g:[],r:[],s:[],wood:[]};
    LAYOUT.forEach((line,row)=>[...line].forEach((ch,col)=>{if(ch==="#")return;const surface=(ch==="r"||ch==="s"||ch==="g")?ch:"wood";tiles[surface].push([(col+.5)*CELL,.006,(row+.5)*CELL]);}));
    for(const [type,positions]of Object.entries(tiles)){const mesh=new THREE.InstancedMesh(tileGeo,floorMats[type],positions.length);const temp=new THREE.Object3D();positions.forEach(([x,y,z],i)=>{temp.position.set(x,y,z);temp.updateMatrix();mesh.setMatrixAt(i,temp.matrix);});scene.add(mesh);}
    const schoolCeiling=new THREE.Mesh(new THREE.PlaneGeometry(34,26),new THREE.MeshStandardMaterial({color:"#d8d0c2",roughness:.95,side:THREE.DoubleSide}));schoolCeiling.rotation.x=-Math.PI/2;schoolCeiling.position.set(19,3,15);scene.add(schoolCeiling);
    // Faixas de pedestres e marcação central da avenida.
    const paintMat=new THREE.MeshStandardMaterial({color:"#eee5cf",roughness:.85});
    for(let i=0;i<6;i++){
      const stripe=new THREE.Mesh(new THREE.PlaneGeometry(5.2,.17),paintMat);stripe.rotation.x=-Math.PI/2;stripe.position.set(43,.018,31+i*.45);scene.add(stripe);
      const cross=new THREE.Mesh(new THREE.PlaneGeometry(.17,5.2),paintMat);cross.rotation.x=-Math.PI/2;cross.position.set(40+i*.45,.019,33);scene.add(cross);
    }
    for(let x=2;x<cols;x+=4)for(const z of[33]){const dash=new THREE.Mesh(new THREE.PlaneGeometry(2,.09),new THREE.MeshStandardMaterial({color:"#ddc887",roughness:.8}));dash.rotation.x=-Math.PI/2;dash.position.set(x*CELL,.019,z);scene.add(dash);}
    for(let z=2;z<rows;z+=4){const dash=new THREE.Mesh(new THREE.PlaneGeometry(.09,2),new THREE.MeshStandardMaterial({color:"#ddc887",roughness:.8}));dash.rotation.x=-Math.PI/2;dash.position.set(43,.019,z*CELL);scene.add(dash);}
    const crosswalks=[];
    for(const roadX of[21,44,66])for(const roadZ of[16.5,33.5,51.5,69.5]){
      for(let i=0;i<7;i++){
        crosswalks.push({x:roadX*CELL-3.1+i*.52,z:roadZ*CELL-3.35,w:.34,d:3.6});
        crosswalks.push({x:roadX*CELL+3.1+i*.52,z:roadZ*CELL+3.35,w:.34,d:3.6});
        crosswalks.push({x:roadX*CELL-3.35,z:roadZ*CELL-3.1+i*.52,w:3.6,d:.34});
        crosswalks.push({x:roadX*CELL+3.35,z:roadZ*CELL+3.1+i*.52,w:3.6,d:.34});
      }
    }
    const stripeGeo=new THREE.PlaneGeometry(1,1);stripeGeo.rotateX(-Math.PI/2);
    const stripeMesh=new THREE.InstancedMesh(stripeGeo,paintMat,crosswalks.length),stripeMatrix=new THREE.Matrix4();
    crosswalks.forEach((stripe,i)=>{stripeMatrix.compose(new THREE.Vector3(stripe.x,.021,stripe.z),new THREE.Quaternion(),new THREE.Vector3(stripe.w,1,stripe.d));stripeMesh.setMatrixAt(i,stripeMatrix);});scene.add(stripeMesh);

    const wallTex = canvasTexture(128, 192, (g) => {
      g.fillStyle = "#d8d1c4";
      g.fillRect(0, 0, 128, 192);
      for(let i=0;i<1400;i++){const a= .025+Math.random()*.055;g.fillStyle=`rgba(75,68,57,${a})`;g.fillRect(Math.random()*128,Math.random()*192,1+Math.random()*2,1+Math.random()*3);}
      g.fillStyle = "rgba(255,252,244,.28)";g.fillRect(0,0,128,5);
      g.fillStyle = "rgba(95,83,67,.12)";g.fillRect(0,187,128,5);
      g.fillStyle = "rgba(40,35,30,.16)"; g.fillRect(0, 0, 3, 192);
    });
    const plasterBump = canvasTexture(128,192,(g)=>{g.fillStyle="#888";g.fillRect(0,0,128,192);for(let i=0;i<1800;i++){const v=105+Math.random()*80;g.fillStyle=`rgb(${v},${v},${v})`;g.fillRect(Math.random()*128,Math.random()*192,1+Math.random()*3,1+Math.random()*3);}});
    const houses=BUILDINGS;
    let insideBuilding=null;
    let insideCommercial=null;
    const commercialAssemblies=[];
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
    const makeWallRun=(height,centerY,thickness,material,filter=()=>true,parent=scene)=>{
      const edges=wallEdges.filter((e)=>filter(e[3],e));
      const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(CELL,height,thickness),material,edges.length);
      const m=new THREE.Matrix4();edges.forEach(([x,z,yaw],i)=>mesh.setMatrixAt(i,m.compose(new THREE.Vector3(x,centerY,z),new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),yaw),new THREE.Vector3(1,1,1))));parent.add(mesh);
    };
    // Keep the school shell on the same instanced path as other map walls.
    // Hundreds of one-off wall meshes during scene startup could starve the
    // first render on the integrated GPU and present as a blank map.
    const schoolEdge=(_idx,edge)=>edge[0]>=1.9&&edge[0]<=36.1&&edge[1]>=1.9&&edge[1]<=28.1;
    makeWallRun(2.08,1.96,.16,new THREE.MeshStandardMaterial({map:wallTex,bumpMap:plasterBump,bumpScale:.025,roughness:.94}),schoolEdge);
    makeWallRun(.82,.44,.2,new THREE.MeshStandardMaterial({color:"#74634f",roughness:.76}),schoolEdge);
    const buildingShells=[];
    const wallMapCache={};
    const wallMaps=(surface)=>wallMapCache[surface]||(wallMapCache[surface]={
      map:loadPbrMap(`/assets/world/materials/polyhaven/${surface}/${surface}_diff${surface==="brick_wall_001"?"use":""}_1k.jpg`,true,2),
      normalMap:loadPbrMap(`/assets/world/materials/polyhaven/${surface}/${surface}_nor_gl_1k.jpg`,false,2),
      roughnessMap:loadPbrMap(`/assets/world/materials/polyhaven/${surface}/${surface}_rough_1k.jpg`,false,2),
    });
    houses.forEach((h,index)=>{
      if(h.kind!=="apartments")return;
      const surface=h.style==="traditional"||h.style==="brick"?"brick_wall_001":h.style==="industrial"||h.style==="townhouse"?"brown_planks_03":"beige_wall_001";
      const material=new THREE.MeshStandardMaterial({...wallMaps(surface),color:h.siding,bumpMap:plasterBump,bumpScale:.012,roughness:.88});
      const shell=new THREE.Group();shell.name=`building-shell-${h.id}`;scene.add(shell);buildingShells[index]=shell;
      const height=3*h.floors;
      makeWallRun(height,height/2,.18,material,(i)=>i===index,shell);
    });

    // Mobiliário escolar estilizado, espalhado pelas salas para dar escala e contexto.
    const woodTex = canvasTexture(128,128,(g)=>{g.fillStyle="#93613f";g.fillRect(0,0,128,128);for(let i=0;i<55;i++){g.strokeStyle=`rgba(45,25,14,${Math.random()*.22})`;g.lineWidth=1+Math.random()*2;g.beginPath();const y=Math.random()*128;g.moveTo(0,y);g.bezierCurveTo(38,y-8,84,y+10,128,y-3);g.stroke();}});
    const wood = new THREE.MeshStandardMaterial({ map:woodTex, roughness:.68 });
    const darkWood = new THREE.MeshStandardMaterial({ color: "#634431", roughness:.7 });
    const green = new THREE.MeshStandardMaterial({ color: "#55765b", roughness:.8 });
    const chalk = new THREE.MeshStandardMaterial({ color: "#263b3a", roughness:.94 });
    const addBox = (x, z, w, d, h, mat, y = h / 2, rounded = false, parent = furnitureParent) => {
      const geometry=rounded?new RoundedBoxGeometry(w,h,d,3,Math.min(.055,w/5,d/5,h/5)):new THREE.BoxGeometry(w,h,d);
      const m = new THREE.Mesh(geometry, mat);
      m.position.set(x, y, z); parent.add(m); return m;
    };
    const upholstery=(base)=>canvasTexture(128,128,g=>{g.fillStyle=base;g.fillRect(0,0,128,128);for(let y=0;y<128;y+=4){g.strokeStyle="rgba(255,255,255,.075)";g.beginPath();g.moveTo(0,y);g.lineTo(128,y);g.stroke();}for(let x=0;x<128;x+=4){g.strokeStyle="rgba(20,20,20,.05)";g.beginPath();g.moveTo(x,0);g.lineTo(x,128);g.stroke();}});
    const sofaMat=new THREE.MeshStandardMaterial({map:upholstery("#77776e"),roughness:1});
    const bedMat=new THREE.MeshStandardMaterial({map:upholstery("#e6e0d5"),roughness:1});
    const interiorGroups=houses.map((h,index)=>{if(h.kind!=="apartments")return null;const group=new THREE.Group();group.name=`interior-${h.id}`;group.userData.buildingIndex=index;group.visible=false;scene.add(group);return group;});
    let furnitureParent=scene;
    houses.forEach((h,index)=>{
      if(h.kind!=="apartments")return;
      furnitureParent=interiorGroups[index];
      const cx=(h.x+h.w/2)*CELL,cz=(h.z+h.d/2)*CELL;
        const counterMat=new THREE.MeshStandardMaterial({color:h.kind==="cafe"||h.kind==="restaurant"?"#77523d":"#c9c7bc",roughness:.58});
        if(h.kind==="cafe"||h.kind==="restaurant"||h.kind==="bakery"){
          addBox(cx,cz-4.7,Math.min(h.w*CELL-3,6),.82,1.05,counterMat,.55,true);
          addBox(cx,cz-4.7,Math.min(h.w*CELL-2.6,6.4),.9,.14,new THREE.MeshStandardMaterial({color:"#d8c8a9",roughness:.34}),1.12,true);
          for(const xoff of[-2.2,0,2.2])for(const zoff of[-1.2,1.8]){
            if(Math.abs(xoff)>h.w*.78)continue;
            addBox(cx+xoff,cz+zoff,.9,.9,.08,wood,.76,true);
            for(const side of[-1,1])addBox(cx+xoff+side*.7,cz+zoff,.38,.38,.08,sofaMat,.46,true);
          }
          addBox(cx,cz-3.9,1.2,.13,.28,new THREE.MeshStandardMaterial({color:"#f3d89c",emissive:"#f3a84c",emissiveIntensity:.16,roughness:.8}),1.48,true);
        }else if(h.kind==="gym"){
          for(const xoff of[-2.4,-.8,.8,2.4]){
            addBox(cx+xoff,cz-3,1.2,.7,.9,new THREE.MeshStandardMaterial({color:"#3d4548",metalness:.58,roughness:.35}),.48,true);
            addBox(cx+xoff,cz-3,.12,.12,1.5,new THREE.MeshStandardMaterial({color:"#aeb6b4",metalness:.75,roughness:.24}),1.25,true);
          }
          addBox(cx,cz+3,5,.22,1.1,darkWood,.6,true);
        }else{
          for(const zoff of[-3.1,-.8,1.5,3.8]){
            const shelfW=Math.min(h.w*CELL-3,6.4);
            addBox(cx,cz+zoff,shelfW,.48,1.8,wood,.92,true);
            for(let level=0;level<3;level++)addBox(cx,cz+zoff-.27,shelfW-.2,.04,.045,darkWood,.42+level*.48,true);
            for(let item=0;item<7;item++){
              const hue=(h.seed+item*41+Math.round(zoff*10))%360;
              addBox(cx-shelfW*.42+item*shelfW*.14,cz+zoff-.3,.24,.18,.28,new THREE.MeshStandardMaterial({color:new THREE.Color(`hsl(${hue} 28% 57%)`),roughness:.68}),.61,true);
            }
          }
          addBox(cx,cz+5.1,Math.min(h.w*CELL-3,6),.72,.92,counterMat,.48,true);
        }
        const display=new THREE.Mesh(new THREE.PlaneGeometry(Math.min(4.6,h.w*CELL-2.4),1.25),new THREE.MeshPhysicalMaterial({color:"#9ac3c7",roughness:.15,metalness:.12,transparent:true,opacity:.55,emissive:"#a5d8df",emissiveIntensity:.12,side:THREE.DoubleSide}));
        display.position.set(cx,1.95,h.z*CELL+.1);furnitureParent.add(display);
    });
    furnitureParent=scene;
    const roofs=[];
    const windowMaterials=[];
    const buildingEntries=[];
    const roofTileTex=canvasTexture(128,128,(g)=>{g.fillStyle="#67554a";g.fillRect(0,0,128,128);for(let y=0;y<128;y+=16)for(let x=0;x<128;x+=24){g.fillStyle=`hsl(${22+Math.random()*12} 18% ${27+Math.random()*18}%)`;g.beginPath();g.roundRect(x+(y/16%2)*12,y,23,17,4);g.fill();g.strokeStyle="rgba(20,16,13,.5)";g.stroke();}});
    houses.forEach((h,index)=>{
      if(h.kind!=="apartments")return;
      const cx=(h.x+h.w/2)*CELL,cz=(h.z+h.d/2)*CELL,width=h.w*CELL,length=h.d*CELL,topY=3*h.floors,pitch=.28;
      const roof=new THREE.Group();roof.name=`roof-${h.id}`;roof.position.set(cx,0,cz);scene.add(roof);roofs[index]=roof;
      const roofMat=new THREE.MeshStandardMaterial({map:roofTileTex,color:h.roof,roughness:.86,side:THREE.DoubleSide});
      if(["minimal","industrial","modern","contemporary"].includes(h.style)){
        const slab=new THREE.Mesh(new THREE.BoxGeometry(width+.5,.24,length+.5),roofMat);slab.position.y=topY+.12;roof.add(slab);
        const parapetMat=new THREE.MeshStandardMaterial({color:h.trim,roughness:.75});
        for(const x of[-width/2,width/2]){const rail=new THREE.Mesh(new THREE.BoxGeometry(.18,.65,length),parapetMat);rail.position.set(x,topY+.42,0);roof.add(rail);}
      }else if(h.style==="traditional"){
        const hipHeight=Math.min(3.1,width*.19),radius=Math.hypot(width/2,length/2)*1.015;
        const hip=new THREE.Mesh(new THREE.ConeGeometry(radius,hipHeight,4,1),roofMat);hip.rotation.y=Math.PI/4;hip.position.y=topY+hipHeight/2;roof.add(hip);
        const chimneyMat=new THREE.MeshStandardMaterial({color:"#81594b",roughness:.9});
        const chimney=new THREE.Mesh(new THREE.BoxGeometry(.9,2.2,.9),chimneyMat);chimney.position.set(-width*.27,topY+hipHeight+.7,-length*.2);roof.add(chimney);
        const cap=new THREE.Mesh(new THREE.BoxGeometry(1.12,.16,1.12),new THREE.MeshStandardMaterial({color:"#55443b",roughness:.82}));cap.position.set(chimney.position.x,chimney.position.y+1.17,chimney.position.z);roof.add(cap);
      }else{
        const span=width/2;
        for(const side of[-1,1]){const panel=new THREE.Mesh(new THREE.BoxGeometry(span*1.1,.2,length+.45),roofMat);panel.position.set(side*span/2,topY+Math.tan(pitch)*span/2,0);panel.rotation.z=-side*pitch;roof.add(panel);}
        const gableShape=new THREE.Shape();gableShape.moveTo(-span/2,topY);gableShape.lineTo(0,topY+Math.tan(pitch)*span);gableShape.lineTo(span/2,topY);gableShape.closePath();
        const gableGeo=new THREE.ShapeGeometry(gableShape);
        for(const zside of[-1,1]){const gable=new THREE.Mesh(gableGeo,new THREE.MeshStandardMaterial({color:h.siding,roughness:.92,side:THREE.DoubleSide}));gable.position.set(0,0,zside*length/2);roof.add(gable);}
        const roofline=new THREE.Mesh(new THREE.CylinderGeometry(.075,.075,length,8),new THREE.MeshStandardMaterial({color:"#453a32",roughness:.85}));roofline.rotation.x=Math.PI/2;roofline.position.set(0,topY+Math.tan(pitch)*span,0);roof.add(roofline);
      }
      const side=h.doorSide||"west",vertical=side==="west"||side==="east";
      const doorX=side==="west"?h.x*CELL:side==="east"?(h.x+h.w)*CELL:cx;
      const doorZ=vertical?(h.z+Math.floor(h.d/2)+.5)*CELL:side==="north"?h.z*CELL:(h.z+h.d)*CELL;
      const boundary=side==="west"?doorX+.09:side==="east"?doorX-.09:side==="north"?doorZ+.09:doorZ-.09;
      const outward=side==="west"?-1:side==="east"?1:side==="north"?-1:1;
      const facade=new THREE.Group();facade.name=`facade-${h.id}`;scene.add(facade);
      const doorGroup=new THREE.Group();doorGroup.name=`door-${h.id}`;doorGroup.userData.open=false;
      doorGroup.position.set(vertical?boundary:doorX,0,vertical?doorZ:boundary);facade.add(doorGroup);
      const frameMat=new THREE.MeshStandardMaterial({color:h.trim,roughness:.62});
      const doorMat=new THREE.MeshStandardMaterial({map:woodTex,color:h.trim,roughness:.64});
      const doorWidth=h.style==="townhouse"?.92:h.style==="contemporary"?1.32:1.08;
      const doorHeight=h.style==="townhouse"?2.28:h.style==="traditional"?2.12:1.98;
      const leaf=new THREE.Mesh(new THREE.BoxGeometry(vertical?.12:doorWidth,doorHeight,vertical?doorWidth:.12),doorMat);leaf.position.y=doorHeight/2;doorGroup.add(leaf);
      const facadeSpan=(vertical?length:width)*h.facadeRatio;
      const addFacadeVolume=(along,span,depth,height,material,y=height/2)=>{
        const safeDepth=Math.max(.12,Math.abs(depth));
        const mesh=new THREE.Mesh(new THREE.BoxGeometry(vertical?safeDepth:span,height,vertical?span:safeDepth),material);
        mesh.position.set(vertical?boundary-outward*depth/2:cx+along,y,vertical?cz+along:boundary-outward*depth/2);
        facade.add(mesh);return mesh;
      };
      const windowPlan={
        traditional:{count:3,width:1.42,height:1.34,sill:.82},
        contemporary:{count:2,width:2.8,height:1.82,sill:.48},
        suburban:{count:3,width:1.72,height:1.28,sill:.78},
        townhouse:{count:3,width:1.08,height:1.72,sill:.92},
      }[h.style]||{count:Math.max(2,Math.floor((vertical?h.d:h.w)/3)),width:1.7,height:1.15,sill:.65};
      for(let floor=0;floor<h.floors;floor++){
        const count=windowPlan.count;
        for(let pane=0;pane<count;pane++){
          const along=(pane-(count-1)/2)*Math.min(facadeSpan/(count+1),3.2);
          if(floor===0&&Math.abs(along)<(h.style==="contemporary"?2.05:1.35))continue;
          if(h.style==="townhouse"&&floor===0&&Math.abs(along)>facadeSpan*.25)continue;
          if(h.style==="suburban"&&floor===0&&Math.abs(along-(vertical?length*.24:width*.24))<2.45)continue;
          const paneWidth=windowPlan.width,paneHeight=windowPlan.height;
          const floorBase=floor===0?0:floor*3;
          const sill=floor===0?windowPlan.sill:floorBase+.84;
          const windowBoundary=h.style==="townhouse"&&floor>0?boundary+outward*.72:boundary;
          const pos=new THREE.Vector3(vertical?windowBoundary:cx+along,floorBase+sill+paneHeight/2,vertical?cz+along:windowBoundary);
          const glassMat=new THREE.MeshPhysicalMaterial({color:"#9dc5ce",roughness:.16,metalness:.12,transparent:true,opacity:.72,emissive:"#dfa86a",emissiveIntensity:0,side:THREE.DoubleSide});windowMaterials.push({material:glassMat,weight:h.windowLight});
          const glass=new THREE.Mesh(new THREE.PlaneGeometry(paneWidth,paneHeight),glassMat);glass.position.copy(pos);if(vertical)glass.rotation.y=Math.PI/2;facade.add(glass);
          const frameDepth=.18;
          const lintel=new THREE.Mesh(new THREE.BoxGeometry(vertical?frameDepth:paneWidth+.3,.16,vertical?paneWidth+.3:frameDepth),frameMat);lintel.position.copy(pos);lintel.position.y+=paneHeight/2+.08;facade.add(lintel);
          const sillMesh=new THREE.Mesh(new THREE.BoxGeometry(vertical?frameDepth:paneWidth+.38,.16,vertical?paneWidth+.38:frameDepth),new THREE.MeshStandardMaterial({color:h.baseColor,roughness:.8}));sillMesh.position.copy(pos);sillMesh.position.y-=paneHeight/2+.06;facade.add(sillMesh);
          const mullion=new THREE.Mesh(new THREE.BoxGeometry(vertical?.09:.09,paneHeight,vertical?paneWidth:.09),frameMat);mullion.position.copy(pos);facade.add(mullion);
        }
      }
      if(h.floors>1){
        const balcony=new THREE.Mesh(new THREE.BoxGeometry(vertical?.22:Math.min(width-2,7),.18,vertical?Math.min(length-2,7):.75),new THREE.MeshStandardMaterial({color:h.trim,metalness:.18,roughness:.55}));
        balcony.position.set(vertical?boundary+(side==="west"?.48:-.48):cx,3.03,vertical?cz:boundary+(side==="north"?.48:-.48));facade.add(balcony);
        const railing=new THREE.Mesh(new THREE.BoxGeometry(vertical?.08:Math.min(width-2,7),.72,vertical?Math.min(length-2,7):.08),frameMat);railing.position.copy(balcony.position);railing.position.y+=.43;facade.add(railing);
      }
      if(h.sign){
        const signTex=canvasTexture(512,96,(g)=>{g.fillStyle="#182329";g.fillRect(0,0,512,96);g.fillStyle="#f4d59a";g.font="700 38px sans-serif";g.textAlign="center";g.textBaseline="middle";g.fillText(h.sign,256,48,480);});
        const sign=new THREE.Mesh(new THREE.PlaneGeometry(Math.min(width-1,8),.72),new THREE.MeshBasicMaterial({map:signTex,side:THREE.DoubleSide}));sign.position.set(vertical?boundary+(side==="west"?.13:-.13):cx,2.55,vertical?cz:boundary+(side==="north"?.13:-.13));if(vertical)sign.rotation.y=Math.PI/2;facade.add(sign);
      }
      if(h.style==="contemporary"||h.style==="suburban"){
        const canopy=new THREE.Mesh(new THREE.BoxGeometry(vertical?.28:4.4,.16,vertical?4.4:.72),new THREE.MeshStandardMaterial({color:h.roof,roughness:.72}));canopy.position.set(vertical?boundary+(side==="west"?.75:-.75):cx,2.8,vertical?doorZ:boundary+(side==="north"?.75:-.75));facade.add(canopy);
        for(const offset of[-1.7,1.7]){const post=new THREE.Mesh(new THREE.BoxGeometry(.12,2.7,.12),frameMat);post.position.set(vertical?canopy.position.x:cx+offset,1.35,vertical?doorZ+offset:canopy.position.z);facade.add(post);}
      }
      if(h.style==="suburban"&&vertical){
        const garageCenterZ=cz+length*.24;
        const garage=new THREE.Mesh(new THREE.BoxGeometry(.12,2.25,3.5),new THREE.MeshStandardMaterial({color:"#bfc5c0",roughness:.78}));garage.position.set(boundary,1.2,garageCenterZ);facade.add(garage);
        for(let line=0;line<5;line++){const seam=new THREE.Mesh(new THREE.BoxGeometry(.14,.035,3.42),frameMat);seam.position.set(boundary+(side==="west"?-.08:.08),.45+line*.38,garageCenterZ);facade.add(seam);}
        const drive=new THREE.Mesh(new THREE.PlaneGeometry(4.2,4.3),new THREE.MeshStandardMaterial({color:"#9a9990",roughness:.95}));drive.rotation.x=-Math.PI/2;drive.position.set(doorX+(side==="west"?-2.7:2.7),.025,garageCenterZ);facade.add(drive);
      }
      buildingEntries[index]={data:h,facade,roof,shell:buildingShells[index],door:doorGroup,doorPosition:{x:doorX,z:doorZ,side}};
    });
    Promise.all(BUILDINGS.filter((building)=>building.kind!=="apartments").map((building)=>createCommercialBuilding(building,scene))).then((assemblies)=>{
      if(disposed){assemblies.forEach((assembly)=>{scene.remove(assembly.group);disposeSceneResources(assembly.group);});return;}
      commercialAssemblies.push(...assemblies);
    }).catch((error)=>console.error("Commercial building library failed to load",error));
    const residentialAssemblies=[];
    let residentialLabel="";
    // Initialize the player before starting asynchronous house builders. Their
    // completion callbacks may run as soon as this effect yields.
    const player = loadSaved();
    const housesReady=Promise.all(RESIDENTIAL_HOUSES.map((definition)=>createResidentialHouse(definition,scene,()=>!disposed))).then((assemblies)=>{
      assemblies=assemblies.filter(Boolean);
      if(disposed){assemblies.forEach((house)=>{scene.remove(house.group);disposeSceneResources(house.group);});return;}
      residentialAssemblies.push(...assemblies);
      const blockingHouse=assemblies.find((house)=>house.isBlocked(player.x,player.z,RADIUS));
      if(blockingHouse){
        const safe=blockingHouse.getExteriorSafeSpawn();
        player.x=safe.x;player.z=safe.z;
        console.info("Player moved to the residential entrance because the saved position intersected the new house.");
      }
      return Promise.all(assemblies.map((house)=>house.ready()));
    }).catch((error)=>console.error("Residential component library failed to load",error));
    const interiorSpawn=(entry)=>{
      const {data:h,doorPosition}=entry,inset=1.25;
      if(doorPosition.side==="west")return{x:h.x*CELL+inset,z:doorPosition.z};
      if(doorPosition.side==="east")return{x:(h.x+h.w)*CELL-inset,z:doorPosition.z};
      if(doorPosition.side==="north")return{x:doorPosition.x,z:h.z*CELL+inset};
      return{x:doorPosition.x,z:(h.z+h.d)*CELL-inset};
    };
    const interiorLights=houses.map((h)=>{if(h.kind!=="apartments")return null;const light=new THREE.PointLight("#ffd9a6",0,19,2);light.position.set((h.x+h.w/2)*CELL,2.5,(h.z+h.d/2)*CELL);light.visible=false;scene.add(light);return light;});
    const interiorFurnitureColliders=[];
    const interiorModelLoaderPromise=import("three/addons/loaders/GLTFLoader.js").then(({GLTFLoader})=>new GLTFLoader());
    // Shared street-light geometry, instanced across the arterial and neighborhood streets.
    const lampMat=new THREE.MeshStandardMaterial({color:"#34393b",metalness:.72,roughness:.38});
    const bulbMat=new THREE.MeshStandardMaterial({color:"#fff2d2",emissive:"#ffd58a",emissiveIntensity:0,roughness:.28});
    const lampPositions=[];
    for(const row of[14,19,31,36,49,54,67,72])for(let col=4;col<cols-3;col+=9)lampPositions.push([(col+.5)*CELL,(row+.5)*CELL]);
    for(const col of[19,23,42,46,64,68])for(let row=4;row<rows-3;row+=9)lampPositions.push([(col+.5)*CELL,(row+.5)*CELL]);
    const poleGeo=new THREE.CylinderGeometry(.055,.095,4.6,8),poleMesh=new THREE.InstancedMesh(poleGeo,lampMat,lampPositions.length);
    const bulbGeo=new THREE.SphereGeometry(.17,12,8),bulbMesh=new THREE.InstancedMesh(bulbGeo,bulbMat,lampPositions.length),lampMatrix=new THREE.Matrix4(),lampScale=new THREE.Vector3(1,1,1),lampLights=[];
    lampPositions.forEach(([x,z],i)=>{
      lampMatrix.compose(new THREE.Vector3(x,2.3,z),new THREE.Quaternion(),lampScale);poleMesh.setMatrixAt(i,lampMatrix);
      lampMatrix.compose(new THREE.Vector3(x+.48,4.45,z),new THREE.Quaternion(),lampScale);bulbMesh.setMatrixAt(i,lampMatrix);
      if(i%4===0){const light=new THREE.PointLight("#ffd5a1",0,15,2);light.position.set(x+.5,4.1,z);scene.add(light);lampLights.push(light);}
    });
    scene.add(poleMesh,bulbMesh);

    // Deterministic park trees use a few shared instanced species, rather than cloned mesh trees.
    const treeCandidates=[];
    let foliageSeed=73421;const foliageRandom=()=>{foliageSeed=(Math.imul(foliageSeed,1664525)+1013904223)>>>0;return foliageSeed/4294967296;};
    for(let attempt=0;attempt<180&&treeCandidates.length<38;attempt++){
      const col=3+Math.floor(foliageRandom()*(cols-6)),row=3+Math.floor(foliageRandom()*(rows-6));
      if(LAYOUT[row]?.[col]!=="g")continue;
      if(treeCandidates.some(([x,z])=>Math.hypot((col-x)*CELL,(row-z)*CELL)<5.8))continue;
      treeCandidates.push([col,row,foliageRandom()]);
    }
    const trunkMat=new THREE.MeshStandardMaterial({color:"#594434",roughness:.96});
    const leafMats=[new THREE.MeshStandardMaterial({color:"#456b43",roughness:1}),new THREE.MeshStandardMaterial({color:"#617b4e",roughness:1}),new THREE.MeshStandardMaterial({color:"#3c604c",roughness:1})];
    const trunkMesh=new THREE.InstancedMesh(new THREE.CylinderGeometry(.12,.25,2.35,8),trunkMat,treeCandidates.length);
    const leafMeshes=leafMats.map((mat)=>new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,1),mat,treeCandidates.length));
    const treeObject=new THREE.Object3D();
    treeCandidates.forEach(([col,row,species],index)=>{
      const x=(col+.5)*CELL,z=(row+.5)*CELL,scale=.78+species*.62;
      treeObject.position.set(x,1.15*scale,z);treeObject.scale.set(scale,scale,scale);treeObject.rotation.set(0,foliageRandom()*Math.PI,0);treeObject.updateMatrix();trunkMesh.setMatrixAt(index,treeObject.matrix);
      const crownY=2.6*scale;treeObject.position.set(x,crownY,z);treeObject.scale.set(1.15*scale,1.25*scale,1.15*scale);treeObject.updateMatrix();
      leafMeshes.forEach((mesh)=>mesh.setMatrixAt(index,new THREE.Matrix4().makeScale(0,0,0)));leafMeshes[Math.floor(species*3)%3].setMatrixAt(index,treeObject.matrix);
    });
    scene.add(trunkMesh,...leafMeshes);
    // A small civic fountain anchors the park junction and adds a navigable landmark.
    const fountainX=145,fountainZ=55;
    const basin=new THREE.Mesh(new THREE.CylinderGeometry(2.45,2.7,.62,32),new THREE.MeshStandardMaterial({color:"#aaa79c",roughness:.55}));basin.position.set(fountainX,.31,fountainZ);scene.add(basin);
    const water=new THREE.Mesh(new THREE.CylinderGeometry(2.14,2.14,.12,32),new THREE.MeshPhysicalMaterial({color:"#6fa9b4",roughness:.12,metalness:.18,transparent:true,opacity:.82}));water.position.set(fountainX,.64,fountainZ);scene.add(water);
    const jet=new THREE.Mesh(new THREE.CylinderGeometry(.16,.3,1.3,12),new THREE.MeshStandardMaterial({color:"#8c918d",metalness:.45,roughness:.35}));jet.position.set(fountainX,1.3,fountainZ);scene.add(jet);
    const benchMat=new THREE.MeshStandardMaterial({color:"#70543d",roughness:.77});
    for(const [dx,dz,rotation] of [[0,-4,0],[0,4,Math.PI],[4,0,Math.PI/2],[-4,0,-Math.PI/2]]){
      const bench=new THREE.Group();bench.position.set(fountainX+dx,.48,fountainZ+dz);bench.rotation.y=rotation;scene.add(bench);
      const seat=new THREE.Mesh(new THREE.BoxGeometry(2.2,.12,.52),benchMat);seat.position.y=.48;bench.add(seat);
      const back=new THREE.Mesh(new THREE.BoxGeometry(2.2,.72,.1),benchMat);back.position.set(0,.84,-.2);bench.add(back);
      for(const side of[-.82,.82]){const leg=new THREE.Mesh(new THREE.BoxGeometry(.12,.48,.38),lampMat);leg.position.set(side,.22,0);bench.add(leg);}
    }
    const flowerGeometry=new THREE.SphereGeometry(.12,7,5),flowerMat=new THREE.MeshStandardMaterial({color:"#d99ab0",roughness:.9});
    const flowerPositions=[];for(let i=0;i<44;i++){const a=i/44*Math.PI*2,r=5.2+(i%3)*.45;flowerPositions.push([fountainX+Math.cos(a)*r,fountainZ+Math.sin(a)*r]);}
    const flowers=new THREE.InstancedMesh(flowerGeometry,flowerMat,flowerPositions.length),flowerMatrix=new THREE.Matrix4();
    flowerPositions.forEach(([x,z],i)=>{flowerMatrix.compose(new THREE.Vector3(x,.16+(i%4)*.035,z),new THREE.Quaternion(),new THREE.Vector3(1,1+(i%3)*.45,1));flowers.setMatrixAt(i,flowerMatrix);});scene.add(flowers);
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
    const centers = Object.fromEntries(ROOM_NAMES.slice(0,7).map(([c0,c1,r0,r1,name]) => [name, { x:(c0+c1+1)*CELL/2+CELL,z:(r0+r1+1)*CELL/2+CELL }]));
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
    // The numbered character markers are classroom positions, while NPC A*
    // routes intentionally stay outside buildings. Start them on the school
    // forecourt so their first route cannot send them into the school wall.
    const people = characters.slice(0, 8).map((character, index) => ({
      character,
      pos: { x: (2 + index * 2 + 0.5) * CELL, z: 14.5 * CELL },
    }));
    const npcBlockedCells=new Set();
    for(const [col,row,species] of treeCandidates){
      const radius=.25*(.78+species*.62)+.65;
      for(let z=Math.max(0,row-2);z<=Math.min(rows-1,row+2);z++)for(let x=Math.max(0,col-2);x<=Math.min(cols-1,col+2);x++)if(Math.hypot((x-col)*CELL,(z-row)*CELL)<radius)npcBlockedCells.add(`${x},${z}`);
    }
    const addNpcObstacle=(x,z,radius)=>{
      for(let row=Math.max(0,Math.floor((z-radius)/CELL));row<=Math.min(rows-1,Math.floor((z+radius)/CELL));row++)for(let col=Math.max(0,Math.floor((x-radius)/CELL));col<=Math.min(cols-1,Math.floor((x+radius)/CELL));col++)if(Math.hypot((col+.5)*CELL-x,(row+.5)*CELL-z)<radius)npcBlockedCells.add(`${col},${row}`);
    };
    addNpcObstacle(145,55,3.1);
    for(const [dx,dz] of [[0,-4],[0,4],[4,0],[-4,0]])addNpcObstacle(145+dx,55+dz,1.25);
    for(const cell of getResidentialNavigationBlockedCells(CELL))npcBlockedCells.add(cell);
    const npcPointClear=(x,z)=>{
      const clearance=.34;
      return [[0,0],[clearance,0],[-clearance,0],[0,clearance],[0,-clearance],[clearance,clearance],[clearance,-clearance],[-clearance,clearance],[-clearance,-clearance]].every(([dx,dz])=>{
        const col=Math.floor((x+dx)/CELL),row=Math.floor((z+dz)/CELL),tile=LAYOUT[row]?.[col];
        return ["g","s","r"].includes(tile)&&!npcBlockedCells.has(`${col},${row}`);
      });
    };
    let savedRoutines = {};
    try { savedRoutines = JSON.parse(sessionStorage.getItem(NPC_ROUTINE_KEY) || "{}"); } catch { savedRoutines = {}; }
    const destinations = [];
    const objectReservations=new Map();
    LAYOUT.forEach((line,row)=>[...line].forEach((tile,col)=>{
      if (["s","r"].includes(tile) && ((row % 13 === 2 && col % 17 === 4) || (col % 19 === 3 && row % 15 === 5))) destinations.push({x:(col+.5)*CELL,z:(row+.5)*CELL,kind:"street"});
    }));
    for (const building of BUILDINGS) {
      const side=building.doorSide, along=Math.floor((side==="west"||side==="east"?building.d:building.w)/2);
      const col=building.x+(side==="west"?-.8:side==="east"?building.w+.8:along), row=building.z+(side==="north"?-.8:side==="south"?building.d+.8:along);
      const base={x:(col+.5)*CELL,z:(row+.5)*CELL,kind:"place",buildingId:building.id,buildingKind:building.kind,name:building.name};
      // Vários pontos de uso ao longo da fachada permitem encontros no mesmo lugar.
      for(const [slot,offset] of [0,-2,2].entries()){
        const point=side==="west"||side==="east"?{x:base.x,z:base.z+offset}:{x:base.x+offset,z:base.z};
        if(slot===0||npcPointClear(point.x,point.z))destinations.push({...base,...point,slotId:`${building.id}#${slot}`});
      }
    }
    for(const [index,point] of [[145,49],[145,61],[139,55],[151,55]].entries())destinations.push({x:point[0],z:point[1],kind:"park",buildingId:`park-bench-${index}`,name:"parque"});
    let socialCache=loadSocialWorld();
    // Toda escrita parte do que está salvo, para não desfazer o que a conversa gravou.
    const commitSocial=(change)=>{socialCache=change(loadSocialWorld());saveSocialWorld(socialCache);relationshipsRef.current=socialCache.relationships;setRelationships(socialCache.relationships);return socialCache;};
    const persistPeople=()=>commitSocial((world)=>mergeSimulationSnapshot(world,people));
    const rememberFor=(p,summary,importance=55)=>commitSocial((world)=>({...world,characters:{...world.characters,[p.character.id]:appendMemory(world.characters[p.character.id]||{},{id:`world:${p.character.id}:${Date.now()}`,source:"world",type:"shared_experience",summary,at:Date.now(),participants:["player",p.character.id],importance,relevance:importance,shareable:true})}}));
    const destinationByKey=(key)=>destinations.find((d)=>reservationKey(d)===key||d.buildingId===key);
    const placeName=(key)=>destinationByKey(key)?.name||"";
    people.forEach((person,index)=>{
      let seed=2166136261;for(const ch of String(person.character.id))seed=Math.imul(seed^ch.charCodeAt(0),16777619);
      person.random=npcRandom(seed>>>0);person.speed=.72+person.random()*.35;
      attachNpcSimulation(person,createNpcState(person.character,{...loadSimulation(),...(savedRoutines[person.character.id]?.simulation?{[person.character.id]:savedRoutines[person.character.id].simulation}:{})}));
      person.pauseChance=.16+person.random()*.24;person.distanceBias=.2+person.random()*.8;
      person.regionBias=Math.floor(person.random()*4);person.placeBias=.2+person.random()*.8;
      person.visits={};person.activity="idle";person.path=[];person.wait=person.random()*2.5;
      const saved=savedRoutines[person.character.id];
      person.relationWith=(otherId)=>relationshipsRef.current[relationshipKey(person.character.id,otherId)];
      if(saved?.position&&Number.isFinite(saved.position.x)&&Number.isFinite(saved.position.z)&&npcPointClear(saved.position.x,saved.position.z))person.pos={...saved.position};
      if(saved?.simulation?.interaction&&saved?.target&&Number.isFinite(saved.target.x)&&Number.isFinite(saved.target.z)){
        person.interaction=saved.simulation.interaction;person.target=saved.target;person.visits=saved.visits||{};person.activity=saved.activity||"interacting";person.path=person.activity==="walk"?findNpcPath(person.pos,saved.target,npcBlockedCells):[];person.wait=0;
      } else if(saved?.target&&Number.isFinite(saved.target.x)&&Number.isFinite(saved.target.z)){
        person.path=findNpcPath(person.pos,saved.target,npcBlockedCells);person.target=saved.target;person.visits=saved.visits||{};
        person.activity=person.path.length?(saved.activity==="pause"?"pause":"walk"):"idle";person.wait=person.path.length?(saved.activity==="pause"?Math.max(.5,saved.wait||1):0):1+person.random()*2;
      } else if(person.simulation.interaction&&person.simulation.target){person.interaction=person.simulation.interaction;person.target=person.simulation.target;person.activity=person.simulation.activity||"interacting";person.path=person.activity==="walk"?findNpcPath(person.pos,person.target,npcBlockedCells):[];person.wait=0;}
      else { person.target={...person.pos};person.wait=1+person.random()*5; }
      if(person.activity==="social"){person.activity="idle";person.interaction=null;person.wait=1;}
      if(person.interaction?.objectId)objectReservations.set(person.interaction.objectId,person.character.id);
      person.command=saved?.simulation?.command||person.simulation.command||null;
    });
    {const caught=catchUpWorld(loadSocialWorld(),people);if(caught.encounters){for(const p of people)p.simulation.needs=p.needs;commitSocial(()=>caught.world);}}
    persistPeople();
    const snapshotNpcRoutines=()=>Object.fromEntries(people.map((p)=>[p.character.id,{position:p.pos,target:p.target,activity:p.activity,wait:p.wait,visits:p.visits,simulation:{...p.simulation,position:p.pos,target:p.target,needs:p.needs,personality:p.personality,visits:p.visits,lastAction:p.lastAction,decision:p.decision,interaction:p.interaction||null,command:p.command||null,activity:p.activity}}]));
    const saveNpcRoutines=()=>{try{sessionStorage.setItem(NPC_ROUTINE_KEY,JSON.stringify(snapshotNpcRoutines()));}catch{ /* armazenamento indisponível */ }};
    window.__vnMapNpcRoutineSnapshot=snapshotNpcRoutines;
    const freeSeat=(p,key)=>{if(key&&objectReservations.get(key)===p.character.id)objectReservations.delete(key);};
    const releaseInteraction=(p)=>{if(p.activity==="social"){const q=people.find((o)=>o.character.id===p.socialPartner);if(q&&q.activity==="social")endSocial(q);freeSeat(p,p.interaction?.held);p.resume=null;p.socialPartner=null;p.activity="idle";}const reserved=p.interaction?.objectId;if(reserved&&objectReservations.get(reserved)===p.character.id)objectReservations.delete(reserved);p.interaction=null;};
    const startRoute=(p,target,command)=>{const path=findNpcPath(p.pos,target,npcBlockedCells);if(!path.length)return false;releaseInteraction(p);p.command=command;p.target={x:target.x,z:target.z};p.path=path;p.activity="walk";p.wait=0;p.pathPause=0;p.stuck=0;p.followRepathAt=0;return true;};
    const planMeetup=(p,q)=>{
      const wanted=["cafe","park","restaurant","bookshop"].sort(()=>p.random()-.5);
      for(const kind of wanted){
        const spots=destinations.filter((d)=>(kind==="park"?d.kind==="park":d.buildingKind===kind)&&!objectReservations.has(reservationKey(d))).sort((a,b)=>Math.hypot(a.x-p.pos.x,a.z-p.pos.z)-Math.hypot(b.x-p.pos.x,b.z-p.pos.z));
        const first=spots[0],second=spots.find((d)=>d!==first&&(kind==="park"||d.buildingId===first?.buildingId));
        if(!first||!second)continue;
        const routes=[[p,q,first],[q,p,second]].map(([self,other,d])=>({self,other,d,path:findNpcPath(self.pos,d,npcBlockedCells)}));
        if(routes.some((r)=>!r.path.length))continue;
        for(const {self,other,d,path} of routes){releaseInteraction(self);const objectId=reservationKey(d);objectReservations.set(objectId,self.character.id);self.command={type:"meetup",partner:other.character.id};self.interaction={action:"social",effects:{social:28,fun:14},duration:60,remaining:60,objectId,place:d.buildingId,animation:"sit"};self.target={x:d.x,z:d.z};self.path=path;self.activity="walk";self.wait=0;self.stuck=0;}
        return true;
      }
      return false;
    };
    // As casas carregam depois: só então os moradores ganham endereço.
    housesReady.then(()=>{
      if(disposed)return;
      for(const house of residentialAssemblies){const spawn=house.getExteriorSafeSpawn();destinations.push({x:spawn.x,z:spawn.z,kind:"home",buildingId:house.id,name:"casa"});}
      if(residentialAssemblies.length)people.forEach((p,index)=>{p.homeId=residentialAssemblies[index%residentialAssemblies.length].id;});
    });
    window.__vnMapNpcConversation=(npcId,active)=>{const p=people.find((entry)=>entry.character.id===npcId);if(!p)return false;p.playerConversationActive=Boolean(active);if(active&&p.command?.type==="meetup")p.command=null;if(active&&!p.command){releaseInteraction(p);p.path=[];p.target={...p.pos};p.activity="idle";}return true;};
    window.__vnMapNpcCommand=(npcId,intent)=>{
      const p=people.find((entry)=>entry.character.id===npcId);if(!p||!intent)return {ok:false,message:"Não encontrei esse personagem no mapa."};
      const stop=()=>{if(p.command?.type==="follow"&&Date.now()-(p.command.since||Date.now())>30_000)rememberFor(p,"O jogador e eu passeamos juntos pelo bairro.",65);releaseInteraction(p);p.command=null;p.path=[];p.activity="idle";p.target={...p.pos};p.wait=1;return {ok:true};};
      if(intent.type==="stop_follow"){if(p.command?.type==="follow")return stop();return {ok:true,message:"Tudo bem, não vou acompanhar você."};}
      if(intent.type==="resume_routine"){stop();return {ok:true};}
      if(intent.type==="follow"){const distance=Math.hypot(p.pos.x-player.x,p.pos.z-player.z),angle=player.yaw,target={x:player.x+Math.sin(angle)*2.1,z:player.z+Math.cos(angle)*2.1};if(distance<2.7){p.command={type:"follow",since:Date.now()};releaseInteraction(p);p.path=[];p.activity="idle";return {ok:true};}return startRoute(p,target,{type:"follow",since:Date.now()})?{ok:true}:{ok:false,message:"Não encontrei um caminho seguro para acompanhar você."};}
      if(intent.type==="wait"){releaseInteraction(p);p.command={type:"wait",at:{...p.pos},createdAt:Date.now()};p.path=[];p.target={...p.pos};p.activity="idle";return {ok:true};}
      if(intent.type==="go_to"){
        const choices=destinations.filter((d)=>d.kind==="place"&&d.buildingKind===intent.destination&&!objectReservations.has(reservationKey(d))).map((d)=>({destination:d,path:findNpcPath(p.pos,d,npcBlockedCells)})).filter((item)=>item.path.length).sort((a,b)=>a.path.length-b.path.length),chosen=choices[0];
        if(!chosen)return {ok:false,message:"Não encontrei um caminho acessível até esse lugar."};const action=affordancesFor(chosen.destination)[0];if(!startRoute(p,chosen.destination,{type:"go_to",destination:intent.destination}))return {ok:false,message:"Não encontrei um caminho seguro até lá."};const objectId=reservationKey(chosen.destination);objectReservations.set(objectId,p.character.id);p.interaction={place:chosen.destination.buildingId,action:action.id,effects:action.needs,duration:action.duration,remaining:action.duration,objectId,animation:action.animation};p.target={x:chosen.destination.x,z:chosen.destination.z};p.path=chosen.path;p.destinationKey=objectId;return {ok:true};
      }
      if(intent.type==="sit_together"){
        const seats=destinations.filter((d)=>d.kind==="park"||d.buildingKind==="cafe").filter((d)=>!objectReservations.has(reservationKey(d))).map((d)=>({destination:d,path:findNpcPath(p.pos,d,npcBlockedCells),playerDistance:Math.hypot(d.x-player.x,d.z-player.z)})).filter((item)=>item.path.length&&item.playerDistance<13).sort((a,b)=>a.playerDistance-b.playerDistance||a.path.length-b.path.length),chosen=seats[0];
        if(!chosen)return {ok:false,message:"Não achei um assento livre perto de você."};const objectId=reservationKey(chosen.destination);releaseInteraction(p);objectReservations.set(objectId,p.character.id);p.command={type:"sit_together",destination:objectId};p.target={x:chosen.destination.x,z:chosen.destination.z};p.path=chosen.path;p.activity="walk";p.interaction={action:"sit",effects:{comfort:8,social:5},duration:90,remaining:90,objectId,animation:"sit"};return {ok:true};
      }
      if(intent.type==="stand"){if(p.command?.type==="sit_together")return stop();return {ok:true,message:"Já estou de pé."};}
      if(intent.type==="go_home"){
        const home=residentialAssemblies.find((house)=>house.id===p.homeId);if(!home)return {ok:false,message:"Ainda não tenho uma casa acessível no mapa."};const destination=home.getExteriorSafeSpawn(),path=findNpcPath(p.pos,destination,npcBlockedCells);if(!path.length)return {ok:false,message:"Não encontrei um caminho seguro para casa."};releaseInteraction(p);p.command={type:"go_home",homeId:home.id};p.target=destination;p.path=path;p.activity="walk";p.interaction={action:"return_home",effects:{comfort:3},duration:18,remaining:18,objectId:null,animation:"idle"};return {ok:true};
      }
      return {ok:false,message:"Não consigo executar esse pedido aqui."};
    };
    window.__vnMapNpcPersist=()=>{saveNpcRoutines();persistPeople();};
    const cachedAvatarReleases = [];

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
      const { character } = person;
      const pos = person.pos;
      // Routine restoration runs before avatar loading; do not overwrite its
      // saved position or destination when the visual model is created.
      person.origin = { ...person.pos };
      person.target ||= { ...person.pos };
      person.nextThink = 2 + Math.random()*5;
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
      const appearance=normalizeCustomization(character.avatar_customization, mapVrmId ? "vrm" : "production");
      const customModelId = appearance.modelId === "ara3d-female" ? "ara3d-female" : appearance.modelId === "ara3d-male" ? "ara3d-male" : "production";
      const customAvatar = customModelId.startsWith("ara3d-") && !mapVrmId;
      const avatarPath = "/models/map-avatar-rigged.glb";
      const modelFile=customAvatar?Promise.resolve(null):mapVrmId?getVrm(mapVrmId):fetch(avatarPath).then(r=>r.ok?r.blob():null);
      if(modelFile){
        modelFile.then(async(file)=>{
          let gltf,vrmApi=null,cachedInstance=null;
          if(customAvatar){
            cachedInstance=await createCachedAvatarInstance(customModelId, appearance, character.name);
            if(disposed){cachedInstance.release();return;}
            cachedAvatarReleases.push(cachedInstance.release);
            gltf={scene:cachedInstance.scene,animations:cachedInstance.animations};
          }else{
            if(!file)throw new Error("Modelo 3D ausente");
            const [{GLTFLoader},{MeshoptDecoder},api]=await Promise.all([import("three/examples/jsm/loaders/GLTFLoader.js"),import("three/examples/jsm/libs/meshopt_decoder.module.js"),file.name?.toLowerCase().endsWith(".vrm")?import("@pixiv/three-vrm"):Promise.resolve(null)]);
            vrmApi=api;
            const modelLoader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);if(vrmApi)modelLoader.register((parser)=>new vrmApi.VRMLoaderPlugin(parser));
            gltf=await modelLoader.parseAsync(await file.arrayBuffer(),"");
          }
          const vrm=gltf.userData?.vrm,model=vrm?.scene||gltf.scene;
          if(!model)throw new Error("Modelo 3D invalido");
          if(disposed){if(vrm)vrmApi.VRMUtils.deepDispose(model);return;}
          if(vrm)vrmApi.VRMUtils.rotateVRM0(vrm);
          const renderAppearance=normalizeCustomization(character.avatar_customization,vrm?"vrm":customAvatar?customModelId:"production");
          if(!customAvatar) applyCustomization(model,renderAppearance,vrm?"vrm":"production");
          model.traverse((object)=>{object.frustumCulled=false;});model.updateMatrixWorld(true);
          const bounds=new THREE.Box3().setFromObject(model),height=bounds.getSize(new THREE.Vector3()).y||1.7,scale=1.78/height*renderAppearance.scale;
          const root=new THREE.Group();root.add(model);root.scale.set(scale*renderAppearance.body.width,scale*renderAppearance.body.height,scale*renderAppearance.body.depth);root.position.set(pos.x,-bounds.min.y*scale*renderAppearance.body.height,pos.z);root.rotation.y=Math.PI;
          person.body=root;person.vrm=vrm||null;person.gltfModel=vrm?null:model;person.walkCycle=Math.random()*Math.PI*2;
          person.araAvatar=customModelId.startsWith("ara3d-")?cachedInstance:null;
          if(gltf.animations.length){
            person.mixer=new THREE.AnimationMixer(model);
            person.idleAction=person.mixer.clipAction(customModelId.startsWith("ara3d-") ? gltf.animations.find(clip=>/idle/i.test(clip.name))||gltf.animations[0] : gltf.animations.find(clip=>/idle|rest|stand/i.test(clip.name))||gltf.animations[0]);
            person.walkAction=person.mixer.clipAction(gltf.animations.find(clip=>/walk/i.test(clip.name))||gltf.animations[0]);
            person.currentAction=person.idleAction;person.idleAction.play();
          }

          person.boneRest={};
          const boneNames=vrm?["leftUpperLeg","rightUpperLeg","leftUpperArm","rightUpperArm"]:["thigh.L","thigh.R","upperArm.L","upperArm.R"];
          for(const boneName of boneNames){const bone=vrm?vrm.humanoid.getNormalizedBoneNode(boneName):model.getObjectByName(boneName);if(bone)person.boneRest[boneName]={bone,rotation:bone.rotation.clone()};}
          scene.add(root);
        }).catch((reason)=>{ if(customAvatar)setError(`NÃ£o foi possÃ­vel gerar Ara para ${character.name}: ${reason?.message||"erro desconhecido"}. O mapa usarÃ¡ o avatar reserva.`); console.error(`Falha ao carregar Ara para ${character.name}; usando fallback do mapa`, reason); loadPng(); });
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

    try {
      const savedBuildingId=sessionStorage.getItem("vn_map_inside_building");
      const index=buildingEntries.findIndex((entry)=>entry?.data?.id===savedBuildingId);
      if(index>=0){insideBuilding=index;const entry=buildingEntries[index];const spawn=interiorSpawn(entry);player.x=spawn.x;player.z=spawn.z;entry.shell.visible=false;entry.roof.visible=false;entry.facade.visible=false;if(entry.exterior)entry.exterior.visible=false;interiorGroups[index].visible=true;interiorLights[index].visible=true;setInsideBuildingName(entry.data.name);}
    } catch { /* sessão sem armazenamento */ }
    const previewRoots = new Map();
    const previewLoads = new Map();
    let activePreviewVariant = null;
    let previewRequestId = 0;
    const previewUrl = () => "/models/map-avatar-rigged.glb";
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
            const appearance = loadPlayerCustomization();
            if (variant === "ara3d-male" || variant === "ara3d-female") {
              const generated = await generateAra3DAvatar({ ...appearance, modelId: variant }, "Meu avatar");
              const model = generated.scene;
              if (disposed) { generated.dispose();return null; }
              model.traverse((object) => { object.frustumCulled = false; });model.updateMatrixWorld(true);
              const bounds = new THREE.Box3().setFromObject(model),height = bounds.getSize(new THREE.Vector3()).y || 1.78,scale = 1.78 / height * appearance.scale;
              const avatarRoot = new THREE.Group();avatarRoot.name = `player-avatar-preview-${variant}`;avatarRoot.add(model);
              avatarRoot.scale.set(scale * appearance.body.width, scale * appearance.body.height, scale * appearance.body.depth);
              avatarRoot.position.set(player.x, -bounds.min.y * scale * appearance.body.height, player.z);avatarRoot.rotation.y = player.yaw + Math.PI;
              avatarRoot.visible = false;avatarRoot.userData.groundOffset = -bounds.min.y * scale * appearance.body.height;avatarRoot.userData.araAvatar = generated;
              const idleClip = generated.clip("idle"),walkClip = generated.clip("walk"),runClip = generated.clip("run");
              if (idleClip) { const mixer = new THREE.AnimationMixer(model),idle = mixer.clipAction(idleClip),walk = mixer.clipAction(walkClip || idleClip),run = mixer.clipAction(runClip || walkClip || idleClip);idle.play();avatarRoot.userData.animationMixer=mixer;avatarRoot.userData.idleAction=idle;avatarRoot.userData.walkAction=walk;avatarRoot.userData.runAction=run;avatarRoot.userData.currentAction=idle; }
              scene.add(avatarRoot);previewRoots.set(variant, avatarRoot);return avatarRoot;
            }
            const [{ GLTFLoader }, { MeshoptDecoder }, response] = await Promise.all([
              import("three/examples/jsm/loaders/GLTFLoader.js"),
              import("three/examples/jsm/libs/meshopt_decoder.module.js"),
              fetch(previewUrl(variant)),
            ]);
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(await response.arrayBuffer(), "");
            const model = gltf.scene;
            if (!model) throw new Error("O GLB não contém uma cena.");
            if (disposed) {
              disposeSceneResources(model);
              return null;
            }
            model.traverse((object) => { object.frustumCulled = false; });
            applyCustomization(model, appearance, variant);
            const locomotion = createAvatarLocomotion(model);
            model.updateMatrixWorld(true);
            const bounds = new THREE.Box3().setFromObject(model);
            const height = bounds.getSize(new THREE.Vector3()).y || 1.78;
            const scale = 1.78 / height * appearance.scale;
            const avatarRoot = new THREE.Group();
            avatarRoot.name = `player-avatar-preview-${variant}`;
            avatarRoot.add(model);
            avatarRoot.scale.set(scale * appearance.body.width, scale * appearance.body.height, scale * appearance.body.depth);
            avatarRoot.position.set(player.x, -bounds.min.y * scale * appearance.body.height, player.z);
            avatarRoot.rotation.y = player.yaw + Math.PI;
            avatarRoot.visible = false;
            avatarRoot.userData.groundOffset = -bounds.min.y * scale * appearance.body.height;
            avatarRoot.userData.locomotion = locomotion;
            avatarRoot.userData.animationSpeed = 0;
            if (gltf.animations.length) {
              const mixer = new THREE.AnimationMixer(model);
              const idle = mixer.clipAction(gltf.animations.find(clip => /idle|rest|stand/i.test(clip.name)) || gltf.animations[0]);
              const walk = mixer.clipAction(gltf.animations.find(clip => /walk/i.test(clip.name)) || idle.getClip());
              idle.play();avatarRoot.userData.animationMixer=mixer;avatarRoot.userData.idleAction=idle;avatarRoot.userData.walkAction=walk;avatarRoot.userData.currentAction=idle;
            }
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
      !residentialAssemblies.some((house)=>house.isBlocked(x,z,RADIUS)) &&
      commercialAssemblies.every((building)=>!building.isBlocked(x,z,RADIUS)) &&
      people.every((p) => Math.hypot(x - p.pos.x, z - p.pos.z) > 0.8) &&
      interiorFurnitureColliders.every((item) => item.index !== insideBuilding || Math.hypot(x-item.x,z-item.z) > item.radius+RADIUS);

    const onKeyDown = (e) => {
      const target=e.target;
      if(target?.matches?.("input,textarea,select,[contenteditable='true']")||target?.isContentEditable)return;
      if(visualConversationRef.current)return;
      if (e.code.startsWith("Arrow")) e.preventDefault();
      if (e.code === "KeyM" && !e.repeat) {
        mapOpenRef.current = !mapOpenRef.current;
        setMapOpen(mapOpenRef.current);
        keys.clear();
        e.preventDefault();
        return;
      }
      if (mapOpenRef.current) return;
      if (e.code === "KeyE" && !e.repeat && !topViewRef.current) talk();
      if (e.code === "KeyF" && !e.repeat && !topViewRef.current) {
        const residentialDoor=residentialAssemblies.map((house)=>house.toggleDoorAt(player.x,player.z,2.35)).find(Boolean);
        if(residentialDoor){e.preventDefault();return;}
        if(insideCommercial){
          if(insideCommercial.getDistance(player.x,player.z)<2.15){insideCommercial.toggleDoor(false);insideCommercial=null;setInsideBuildingName("");}
          e.preventDefault();return;
        }
        if(insideBuilding!==null){
          const entry=buildingEntries[insideBuilding],{data:h,doorPosition}=entry;
          if(entry.exterior){entry.exterior.visible=true;entry.shell.visible=false;entry.roof.visible=false;entry.facade.visible=false;}else{entry.shell.visible=true;entry.roof.visible=true;entry.facade.visible=true;}interiorGroups[insideBuilding].visible=false;interiorLights[insideBuilding].visible=false;entry.door.rotation.y=0;entry.door.userData.open=false;
          if(doorPosition.side==="west"){player.x=h.x*CELL-1.35;player.z=doorPosition.z;}
          else if(doorPosition.side==="east"){player.x=(h.x+h.w)*CELL+1.35;player.z=doorPosition.z;}
          else if(doorPosition.side==="north"){player.x=doorPosition.x;player.z=h.z*CELL-1.35;}
          else{player.x=doorPosition.x;player.z=(h.z+h.d)*CELL+1.35;}
          insideBuilding=null;setInsideBuildingName("");try{sessionStorage.removeItem("vn_map_inside_building");}catch{}
        }else{
          const shop=commercialAssemblies.map((building)=>({building,distance:building.getDistance(player.x,player.z)})).filter((item)=>item.distance<2.15).sort((a,b)=>a.distance-b.distance)[0]?.building;
          if(shop){insideCommercial=shop;shop.toggleDoor(true);setInsideBuildingName(shop.data.name);e.preventDefault();return;}
          let nearest=-1,bestDistance=2.15;
          buildingEntries.forEach((entry,index)=>{const d=Math.hypot(player.x-entry.doorPosition.x,player.z-entry.doorPosition.z);if(d<bestDistance){bestDistance=d;nearest=index;}});
          if(nearest>=0){const entry=buildingEntries[nearest],{data:h}=entry;insideBuilding=nearest;const spawn=interiorSpawn(entry);player.x=spawn.x;player.z=spawn.z;entry.shell.visible=false;entry.roof.visible=false;entry.facade.visible=false;if(entry.exterior)entry.exterior.visible=false;entry.door.rotation.y=Math.PI/2;entry.door.userData.open=true;interiorGroups[nearest].visible=true;interiorLights[nearest].visible=true;setInsideBuildingName(h.name);try{sessionStorage.setItem("vn_map_inside_building",h.id);}catch{}}
        }
      }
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
      const s = 16;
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
    let worldTime=15.25,worldTimeElapsed=0,lightingElapsed=1,simulationElapsed=0,saveElapsed=0,narrativeElapsed=0;
    const sunDirection=new THREE.Vector3(),worldCenter=new THREE.Vector3(width/2,0,depth/2);
    const updateTimeOfDay=(dt)=>{
      worldTime=(worldTime+dt*24/900)%24;worldTimeElapsed+=dt;lightingElapsed+=dt;
      if(lightingElapsed<.2)return;lightingElapsed=0;
      const angle=(worldTime-6)/24*Math.PI*2;
      sunDirection.set(Math.cos(angle),Math.sin(angle),.18).normalize();
      const daylight=THREE.MathUtils.clamp(sunDirection.y*1.7,0,1);
      const dawn=Math.exp(-.5*Math.pow((worldTime-6.4)/1.25,2)),dusk=Math.exp(-.5*Math.pow((worldTime-18.4)/1.35,2));
      const horizon=THREE.MathUtils.clamp(Math.max(dawn,dusk),0,1),skyColor=new THREE.Color(nightFog).lerp(dayFog,daylight).lerp(sunsetFog,horizon*.78);
      skyUniforms.sunPosition.value.copy(sunDirection).multiplyScalar(4000);
      sun.position.set(player.x,0,player.z).addScaledVector(sunDirection,90);sun.target.position.set(player.x,0,player.z);sun.intensity=.06+daylight*2.55;sun.color.setHSL(.105-horizon*.055,.38+horizon*.24,.72);
      hemisphere.intensity=.18+daylight*.92;fillLight.intensity=.1+daylight*.18;rimLight.intensity=.08+horizon*.5;
      scene.fog.color.copy(skyColor);renderer.toneMappingExposure=.72+daylight*.38;
      const night=1-daylight;bulbMat.emissiveIntensity=night*1.8;
      for(const light of lampLights)light.intensity=night*2.2;
      for(const {material,weight} of windowMaterials)material.emissiveIntensity=night*(.35+weight*.55);
      for(const light of interiorLights)if(light)light.intensity=night*2.4;
      stars.visible=daylight<.16;moon.visible=daylight<.18;
      const moonDirection=sunDirection.clone().negate();moon.position.copy(worldCenter).addScaledVector(moonDirection,230);moon.position.y=Math.max(8,Math.abs(moonDirection.y)*140);
      if(worldTimeElapsed>=.75){const hour=Math.floor(worldTime),minute=Math.floor((worldTime-hour)*60);setWorldTimeLabel(`${String(hour).padStart(2,"0")}:${String(minute).padStart(2,"0")}`);worldTimeElapsed=0;}
    };
    scene.traverse((object)=>{if(object.isMesh||object.isInstancedMesh){object.castShadow=object.geometry!==tileGeo;object.receiveShadow=true;}});
    let raf;
    const animate = () => {
      raf = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      updateTimeOfDay(dt);
      simulationElapsed+=dt;saveElapsed+=dt;narrativeElapsed+=dt;
      if(saveElapsed>=12){persistPeople();saveElapsed=0;}
      if(narrativeElapsed>=30){commitSocial((stored)=>{let world=expireDueEvents(stored).world;for(const p of people)world=makeAutonomousInitiative(world,p.character.id).world;return world;});narrativeElapsed=0;}
      roofs.forEach((roof,index)=>{roof.visible=!buildingEntries[index]?.exterior&&insideBuilding!==index&&!topViewRef.current;});
      if(insideCommercial){
        const crossedThreshold=insideCommercial.isInside(player.x,player.z);
        insideCommercial.interior.visible=crossedThreshold;
        insideCommercial.roof.visible=!crossedThreshold;
      }
      const playerInsideSchool=player.x>=2&&player.x<=36&&player.z>=2&&player.z<=28;
      schoolCeiling.visible=!topViewRef.current&&!playerInsideSchool;
      for (const p of people) {
        p.vrm?.update(dt);
        p.mixer?.update(dt);p.araAvatar?.update(dt);
        p.playerRelationship=getRelationship(relationshipsRef.current,"player",p.character.id);
        updateNpcNeeds(p,dt*24/900);
        p.emotions=socialCache.characters[p.character.id]?.emotions||{};
        p.nextThink=(p.nextThink||0)-dt;
        const urgent=urgentNeed(p);
        if(urgent&&p.command&&p.command.type!=="wait"&&!p.urgentInterruption){const interrupted=p.command.type;releaseInteraction(p);p.command=null;p.playerConversationActive=false;p.activity="idle";p.path=[];p.wait=0;p.nextThink=0;p.urgentInterruption=true;window.dispatchEvent(new CustomEvent("vn-npc-action-interrupted",{detail:{npcId:p.character.id,action:interrupted,need:(p.needs.hunger??100)<8?"fome":"energia"}}));}
        else if(!urgent)p.urgentInterruption=false;
        if(p.command?.type==="follow"){
          p.followRepathAt=(p.followRepathAt||0)-dt;const d=Math.hypot(p.pos.x-player.x,p.pos.z-player.z);
          if(d>2.9&&p.followRepathAt<=0){const angle=player.yaw,target={x:player.x+Math.sin(angle)*2.1,z:player.z+Math.cos(angle)*2.1},path=findNpcPath(p.pos,target,npcBlockedCells);if(path.length){p.target=target;p.path=path;p.activity="walk";p.stuck=0;}else if(d>12){p.command=null;p.activity="idle";}p.followRepathAt=.8;}
          else if(d<=2.1){p.path=[];p.activity="idle";}
        }
        if(p.playerConversationActive&&!p.command){const d=Math.hypot(p.pos.x-player.x,p.pos.z-player.z);faceToward(p,player.x,player.z);p.conversationNextMove=(p.conversationNextMove||0)-dt;if(d>3.2&&p.conversationNextMove<=0){const angle=player.yaw,target={x:player.x+Math.sin(angle)*2,z:player.z+Math.cos(angle)*2},path=findNpcPath(p.pos,target,npcBlockedCells);if(path.length){p.target=target;p.path=path;p.activity="walk";}p.conversationNextMove=1.2;}else if(d<2.4&&p.activity==="walk"){p.path=[];p.activity="idle";}}
        if(p.command?.type==="sit_together"||p.interaction?.animation==="sit")faceToward(p,player.x,player.z);
        if(p.activity==="social"&&p.interaction){p.interaction.remaining-=dt*24/900*60;const q=people.find((o)=>o.character.id===p.socialPartner);if(q)faceToward(p,q.pos.x,q.pos.z);if(p.interaction.remaining<=0||!q){endSocial(p);if(q&&q.socialPartner===p.character.id)endSocial(q);}}
        else if(p.activity==="interacting"&&p.interaction){
          p.interaction.remaining-=dt*24/900*60;
          if(p.interaction.remaining<=0){
            const command=p.command;freeSeat(p,p.interaction.objectId);const done=completeActivity(p);p.simulation.needs=p.needs;
            const where=placeName(done.place)||placeName(done.objectId);
            if(command&&["go_to","go_home","sit_together"].includes(command.type)){p.command=null;if(command.type!=="go_home")rememberFor(p,command.type==="go_to"?`O jogador e eu fomos até ${where}.`:"O jogador e eu passamos um tempo sentados juntos.",65);}
            if(command?.type==="meetup"){p.command=null;const q=people.find((o)=>o.character.id===command.partner);if(q&&Math.hypot(q.pos.x-p.pos.x,q.pos.z-p.pos.z)<7)rememberFor(p,`Passei um tempo com ${q.character.name} em ${where}, como combinamos.`,58);}
          }
        }
        if((p.activity==="idle"||p.activity==="interacting")&&p.nextThink<=0){
          p.nextThink=4+p.random()*5;
          if(availableForSocial(p)){
            const near=people.filter((o)=>o!==p&&availableForSocial(o)&&Math.hypot(o.pos.x-p.pos.x,o.pos.z-p.pos.z)<2.8&&!blocked(p.pos,o.pos));
            const q=near.length&&p.needs.social<92?pickPartner(p,near,relationshipsRef.current):null;
            if(q){
              let kind;
              commitSocial((world)=>{const result=resolveEncounter(world,p,q,{place:placeName(p.interaction?.place)});kind=result.kind;return result.world;});
              startSocial(p,q,6+p.random()*9,kind);faceToward(p,q.pos.x,q.pos.z);faceToward(q,p.pos.x,p.pos.z);
              if(kind!=="conflict"){p.needs.social=Math.min(100,p.needs.social+12);q.needs.social=Math.min(100,q.needs.social+12);}
              if(kind==="invitation")planMeetup(p,q);
            }
          }
        }
        p.wait-=dt;
        if(p.activity==="pause"&&p.wait<=0)p.activity="walk";
        if(p.activity==="idle"&&p.wait<=0&&!p.command&&!p.playerConversationActive){
          const availableDestinations=destinations.filter((d)=>(d.kind!=="home"||d.buildingId===p.homeId)&&!objectReservations.has(reservationKey(d)));
          const selected=decideNpcActivity(p,availableDestinations,people,worldTime,(from,to)=>findNpcPath(from,to,npcBlockedCells));
          if(selected){const objectId=reservationKey(selected.destination);if(objectId)objectReservations.set(objectId,p.character.id);p.interaction={...p.interaction,objectId,remaining:selected.action.duration,effects:selected.action.needs};p.activity="walk";}
          else {
          const reachable=destinations.map((destination)=>{
            const route=findNpcPath(p.pos,destination,npcBlockedCells);if(!route.length)return null;
            const distance=route.length*CELL,last=p.visits[destination.buildingId||`${Math.round(destination.x)},${Math.round(destination.z)}`]||0;
            const others=people.filter((other)=>other!==p&&other.target).filter((other)=>Math.hypot(other.target.x-destination.x,other.target.z-destination.z)<4).length;
            const nearPreference=Math.max(.2,1-Math.abs(distance-14*p.distanceBias)/55);
            const destinationRegion=(Math.floor(destination.x/(CELL*LAYOUT[0].length/2))%2)+2*(Math.floor(destination.z/(CELL*LAYOUT.length/2))%2);
            const regionPreference=destinationRegion===p.regionBias ? .5 : 0;
            const score=nearPreference*(.5+p.random())+(Math.min(last,6)*-.32)+(destination.kind==="place"?p.placeBias*.35:0)+regionPreference-others*.8+(p.random()*.25);
            return {destination,route,score,key:destination.buildingId||`${Math.round(destination.x)},${Math.round(destination.z)}`};
          }).filter(Boolean).sort((a,b)=>b.score-a.score);
          const pool=reachable.slice(0,Math.min(7,reachable.length));
          const choice=pool[Math.floor(p.random()*pool.length)];
          if(choice){p.target={x:choice.destination.x,z:choice.destination.z};p.path=choice.route;p.destinationKey=choice.key;p.activity="walk";p.pathPause=p.pauseChance;p.stuck=0;}
          else p.wait=2+p.random()*3;
          }
        }
        while(p.activity==="walk"&&p.path.length&&Math.hypot(p.pos.x-p.path[0].x,p.pos.z-p.path[0].z)<.35)p.path.shift();
        if(p.activity==="walk"&&!p.path.length&&p.interaction){p.activity="interacting";p.wait=0;faceToward(p,p.target.x,p.target.z);}
        else if(p.activity==="walk"&&!p.path.length){
          p.activity="idle";p.wait=4+p.random()*17;p.visits[p.destinationKey]=(p.visits[p.destinationKey]||0)+1;saveNpcRoutines();
        }
        if(p.activity==="walk"&&p.path.length&&p.pathPause>0){p.pathPause-=dt;if(p.pathPause<=0&&p.random()<p.pauseChance){p.activity="pause";p.wait=1.5+p.random()*5;}else if(p.pathPause<=0)p.pathPause=6+p.random()*18;}
        const waypoint=p.path[0]||p.target;
        const vx=waypoint.x-p.pos.x,vz=waypoint.z-p.pos.z,distance=Math.hypot(vx,vz);
        const desiredSpeed=p.activity==="walk"&&distance>.12?p.speed:0;
        p.moveSpeed=THREE.MathUtils.damp(p.moveSpeed||0,desiredSpeed,desiredSpeed>0?3.6:9,dt);
        let walking=false;
        if(distance>.12&&p.moveSpeed>.035){
          const step=Math.min(distance,dt*p.moveSpeed),nx=p.pos.x+vx/distance*step,nz=p.pos.z+vz/distance*step;
          // Dois NPCs frente a frente travariam para sempre: depois de um tempo, um passa.
          p.passing=Math.max(0,(p.passing||0)-dt);
          const crowded=!p.passing&&people.some((other)=>{if(other===p||other.indoors)return false;const next=Math.hypot(nx-other.pos.x,nz-other.pos.z);return next<.72&&next<Math.hypot(p.pos.x-other.pos.x,p.pos.z-other.pos.z);});
          if(npcPointClear(nx,nz)&&!crowded){
            walking=p.moveSpeed>.08;p.pos.x=nx;p.pos.z=nz;
            p.stuck=0;
            if(p.body&&walking){
              const targetYaw=Math.atan2(-vx,-vz)+((p.vrm||p.gltfModel)?Math.PI:0),delta=Math.atan2(Math.sin(targetYaw-p.body.rotation.y),Math.cos(targetYaw-p.body.rotation.y));
              p.body.rotation.y+=delta*Math.min(1,dt*5.5);
            }
          } else if(++p.stuck>45){if(crowded)p.passing=3;p.path=findNpcPath(p.pos,p.target,npcBlockedCells);p.stuck=0;if(!p.path.length){p.activity="idle";p.wait=1+p.random()*3;}}
        }
        const stride=Math.min(1,p.moveSpeed/.65);
        if(p.mixer){const next=walking?p.walkAction:p.idleAction;if(next&&next!==p.currentAction){next.reset().play();p.currentAction?.crossFadeTo(next,.2,false);p.currentAction=next;}}
        p.locomotion?.update(p.moveSpeed,dt,false);
        if((p.vrm||p.gltfModel)&&!p.mixer&&!p.locomotion){p.walkCycle+=dt*(1.6+stride*5.4);for(const[name,entry]of Object.entries(p.boneRest||{})){const bone=entry.bone||p.vrm?.humanoid.getNormalizedBoneNode(name),base=entry.rotation||entry;if(bone){const phase=name.toLowerCase().includes("arm")?Math.PI:0,amount=.025+stride*.24;bone.rotation.x=base.x+Math.sin(p.walkCycle+phase)*amount;}}}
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
        if(p.body){p.body.position.x=p.pos.x;p.body.position.z=p.pos.z;if(p.activity==="interacting"&&p.interaction?.animation==="exercise")p.body.position.y=.035*Math.abs(Math.sin(performance.now()*.004));else if(p.activity==="interacting"&&p.interaction?.animation==="relax")p.body.position.y=-.025;else if(p.activity==="interacting"&&p.interaction?.animation==="sit")p.body.position.y=-.14;else if(p.activity==="social")p.body.position.y=.018*Math.sin(performance.now()*.003);else if(!p.moveSpeed)p.body.position.y=0;}
        p.tag.position.set(p.pos.x,2.08,p.pos.z);
        p.indoors=p.activity==="interacting"&&Boolean(p.interaction?.indoor);
        if(p.body){p.body.visible=!p.indoors;p.body.rotation.z=p.activity==="social"?.025*Math.sin(performance.now()*.004+p.walkCycle):0;}
        p.tag.visible=!p.indoors;
      }
      if(simulationElapsed>=1){setDiagnosticData(people.map((p)=>({id:p.character.id,name:p.character.name,needs:{...p.needs},personality:p.personality,emotions:p.emotions,activity:p.activity,target:p.target,interaction:p.interaction,decision:p.decision,relationships:people.filter((other)=>other!==p).map((other)=>({name:other.character.name,...getRelationship(relationshipsRef.current,p.character.id,other.character.id)})),memories:socialCache.characters[p.character.id]?.memories||[],navigation:p.path?.length?`${p.path.length} pontos de rota`:"parado"})));simulationElapsed=0;}
      const turnInput = visualConversationRef.current ? 0 : axis("ArrowLeft", "ArrowLeft", "ArrowRight", "ArrowRight");
      if (thirdPersonRef.current && !topViewRef.current) thirdCamera.yaw += turnInput * TURN * dt;
      else if (!topViewRef.current) player.yaw += turnInput * TURN * dt;
      const forward = visualConversationRef.current ? 0 : axis("KeyW", "ArrowUp", "KeyS", "ArrowDown");
      const side = visualConversationRef.current ? 0 : axis("KeyD", "KeyD", "KeyA", "KeyA");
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
        if(!visualConversationRef.current) spectator.y += (keys.has("KeyE")?speed:0)-(keys.has("KeyQ")?speed:0);
        spectator.yaw += axis("ArrowLeft","ArrowLeft","ArrowRight","ArrowRight")*1.7*dt;
      }
      for (const avatarRoot of previewRoots.values()) {
        avatarRoot.userData.animationSpeed = playerMoveSpeed;
        avatarRoot.userData.animationMixer?.update(dt);
        avatarRoot.userData.araAvatar?.update(dt);
        const nextAction = playerMoveSpeed > SPEED * 0.9 && running ? (avatarRoot.userData.runAction || avatarRoot.userData.walkAction) : playerMoveSpeed > 0.08 ? avatarRoot.userData.walkAction : avatarRoot.userData.idleAction;
        if (nextAction && nextAction !== avatarRoot.userData.currentAction) {
          nextAction.reset().play();avatarRoot.userData.currentAction?.crossFadeTo(nextAction, 0.18, false);avatarRoot.userData.currentAction = nextAction;
        }
        if (!avatarRoot.userData.animationMixer) avatarRoot.userData.locomotion?.update(playerMoveSpeed, dt, running && playerMoveSpeed > SPEED * 0.9);
      }

      for (const [variant, avatarRoot] of previewRoots) {
        avatarRoot.position.set(player.x, avatarRoot.userData.groundOffset, player.z);
        avatarRoot.rotation.y = player.yaw + Math.PI;
        avatarRoot.visible = variant === activePreviewVariant && (topViewRef.current || thirdPersonRef.current);
      }

      const activeResidence=residentialAssemblies.find((house)=>house.isInside(player.x,player.z));
      for(const house of residentialAssemblies)house.setInteriorVisible(house===activeResidence);
      if(insideBuilding===null){
        const nextLabel=activeResidence?`${activeResidence.definition.name} · ${activeResidence.roomAt(player.x,player.z)}`:"";
        if(nextLabel!==residentialLabel){residentialLabel=nextLabel;setInsideBuildingName(nextLabel);}
      }

      if (topViewRef.current) {
        camera.up.set(0,1,0); camera.position.set(spectator.x,spectator.y,spectator.z);
        camera.rotation.order="YXZ"; camera.rotation.set(spectator.pitch,spectator.yaw,0);
      } else if (thirdPersonRef.current) {
        const lookX = player.x, lookY = 0.92, lookZ = player.z;
        const cameraYaw = player.yaw + thirdCamera.yaw;
        let distance = insideBuilding!==null?2.45:4.2;
        for (let i = 1; i <= 14; i++) {
          const t = i / 14;
          const sampleX = player.x + Math.sin(cameraYaw) * distance * t;
          const sampleZ = player.z + Math.cos(cameraYaw) * distance * t;
        if (isWall(sampleX, sampleZ)||residentialAssemblies.some((house)=>house.isBlocked(sampleX,sampleZ,.25))||commercialAssemblies.some((building)=>building.isBlocked(sampleX,sampleZ,.25))) { distance = Math.max(1.35, distance * t - 0.35); break; }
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
        if (!p.indoors && d < bestDist && facing > 0.6 && !blocked(player, p.pos)) {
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
      if(window.__vnMapNpcCommand)delete window.__vnMapNpcCommand;
      if(window.__vnMapNpcConversation)delete window.__vnMapNpcConversation;
      if(window.__vnMapNpcPersist)delete window.__vnMapNpcPersist;
      cancelAnimationFrame(raf);
      try {
        sessionStorage.setItem(SAVE_KEY, JSON.stringify(player));
      } catch { /* armazenamento bloqueado */ }
      window.removeEventListener("resize", resize);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      playerAvatarLoaderRef.current = null;
      cachedAvatarReleases.forEach((release) => release());
      for (const avatarRoot of previewRoots.values()) avatarRoot.userData.araAvatar?.dispose();
                  disposeSceneResources(scene);
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
      nearRef.current = null;
      if(window.__vnMapNpcRoutineSnapshot){saveNpcRoutines();delete window.__vnMapNpcRoutineSnapshot;}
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
          {[['production', 'Produção']].map(([variant, label]) => <button key={variant} type="button" aria-pressed={playerAvatarVariant === variant} onClick={() => setPlayerAvatarVariant(variant)} className={`rounded-lg px-3 py-1.5 text-xs transition ${playerAvatarVariant === variant ? 'bg-white text-slate-900' : 'bg-white/10 text-white/75 hover:bg-white/20'}`}>{label}</button>)}
        </div>
        <div className="mt-1 flex flex-wrap gap-1" role="group" aria-label="Variantes Ara">
          {[['ara3d-male', 'Ara masculino'], ['ara3d-female', 'Ara feminino']].map(([variant, label]) => <button key={variant} type="button" aria-pressed={playerAvatarVariant === variant} onClick={() => setPlayerAvatarVariant(variant)} className={`rounded-lg px-2 py-1.5 text-[10px] transition ${playerAvatarVariant === variant ? 'bg-white text-slate-900' : 'bg-white/10 text-white/75 hover:bg-white/20'}`}>{label}</button>)}
        </div>
        {playerAvatarLoading && <p className="mt-2 text-xs text-white/65">Carregando avatar…</p>}
        {playerAvatarError && <p role="status" className="mt-2 max-w-56 text-xs text-rose-200">{playerAvatarError}</p>}
      </div>}
      <button onClick={() => {setDiagnosticOpen(v=>!v);if(near)setDiagnosticNpc(near.id);}} className="absolute left-5 top-28 rounded-full bg-black/70 px-3 py-2 text-xs">Diagnóstico NPC</button>
      {diagnosticOpen&&<div className="absolute right-5 top-20 max-h-[75vh] w-80 overflow-auto rounded-2xl bg-slate-950/90 p-4 text-xs"><div className="mb-2 flex justify-between"><b>Diagnóstico NPC</b><button onClick={()=>setDiagnosticOpen(false)}>Fechar</button></div><div className="mb-2 flex flex-wrap gap-1">{diagnosticData.map((npc)=><button key={npc.id} onClick={()=>setDiagnosticNpc(npc.id)} className="rounded bg-white/10 px-2 py-1">{npc.name}</button>)}</div>{(()=>{const npc=diagnosticData.find((item)=>item.id===diagnosticNpc);return npc?<><b>{npc.name}</b><p>{npc.activity} · {npc.interaction?.action||"sem interação"} · {npc.navigation}</p><p>Destino: {npc.interaction?.objectId||"—"} ({Math.round(npc.target?.x||0)}, {Math.round(npc.target?.z||0)})</p>{Object.entries(npc.needs).map(([key,value])=><div key={key}>{key}: {Math.round(value)}</div>)}<p className="mt-2">{Object.entries(npc.personality).filter(([,v])=>typeof v==="number").map(([key,value])=>`${key} ${Math.round(value)}`).join(" · ")}</p><p>{npc.decision?.reason||"Sem decisão ainda"}</p>{npc.decision?.options?.map((option)=><p key={`${option.action}-${option.destination}`}>{option.action} / {option.destination}: {option.score.toFixed(2)}</p>)}<p className="mt-2">Relações: {npc.relationships.map((relation)=>`${relation.name} ${Math.round(relation.affinity)} (${Math.round(relation.familiarity)})`).join(" · ")}</p><p>Memórias: {npc.memories.slice(-5).map((memory)=>memory.action||memory.participant||memory.place||memory.type).join(" · ")}</p></>:<p>Selecione um NPC próximo ou pela lista.</p>;})()}</div>}
      {socialOpen && <div className={`absolute left-5 z-10 max-h-[60vh] overflow-y-auto ${topView || thirdPerson ? "top-44" : "top-28"} w-64 rounded-2xl border border-white/10 bg-slate-950/90 p-4 shadow-xl backdrop-blur`}>
        <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold"><Users className="h-4 w-4"/>Laços da escola</h2>
        <div className="mb-3 max-h-48 space-y-1 overflow-auto text-xs text-white/70">
          {diagnosticData.map((npc)=><p key={npc.id}><b>{npc.name}</b>: {npc.activity==="walk"?"a caminho":ACTIVITY_LABELS[npc.interaction?.action]||"por aí"}{npc.relationships.filter((r)=>r.familiarity>0).map((r)=>` · ${relationshipStage(r)} de ${r.name}`).join("")}</p>)}
          {recentHappenings(loadSocialWorld()).map((m)=><p key={m.id} className="text-white/45">{m.name}: {m.summary}</p>)}
        </div>
        <p className="mb-3 text-xs text-white/50">Converse para fortalecer seus vínculos.</p>
        <div className="space-y-3">{(characters||[]).map(c=>{const raw=relationships[relationshipKey("player",c.id)]||relationships[c.id]||0;const score=typeof raw==="number"?raw:(raw.affinity||0);return <div key={c.id} className="flex items-center justify-between gap-2 text-sm"><span className="flex min-w-0 items-center gap-2 truncate"><UserRound className="h-4 w-4 shrink-0 text-fuchsia-300"/>{c.name}</span><span className="shrink-0 text-amber-300">{"★".repeat(Math.max(1,Math.min(5,Math.round(score/20)+1)))}<span className="text-white/20">{"★".repeat(4-Math.max(0,Math.min(4,Math.round(score/20))))}</span></span></div>})}</div>
      </div>}
      <div className="pointer-events-none absolute right-5 top-5 flex flex-col items-end gap-2">
        <span className="rounded-full border border-white/10 bg-black/55 px-3 py-1 text-xs tracking-widest text-amber-100/90">{worldTimeLabel}</span>
        <span className="rounded-full bg-black/50 px-3 py-1 text-xs text-white/70">{room}</span>
      </div>
      <div className={`pointer-events-none absolute inset-0 z-40 flex flex-col items-center justify-center gap-4 bg-black/90 px-4 py-8 backdrop-blur-sm ${mapOpen ? "" : "hidden"}`} role="dialog" aria-modal="true" aria-label="Mapa do mundo" aria-hidden={!mapOpen}>
        <div className="flex w-full max-w-6xl items-center justify-between text-white">
          <div><h2 className="text-lg font-semibold sm:text-2xl">Mapa do mundo</h2><p className="text-xs text-white/60 sm:text-sm">Você está marcado em branco · NPCs em rosa</p></div>
          <span className="rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs text-white/80">M para fechar</span>
        </div>
        <canvas ref={miniRef} width={LAYOUT[0].length * 16} height={LAYOUT.length * 16} className="max-h-[78vh] w-[min(96vw,1100px)] rounded-xl border border-white/20 shadow-2xl" />
        <p className="text-xs text-white/50">Avenidas · áreas residenciais · comércio · parque</p>
      </div>
      {insideBuildingName && <div className="pointer-events-none absolute left-1/2 top-5 -translate-x-1/2 rounded-xl border border-white/10 bg-black/65 px-4 py-2 text-sm text-white/85">{insideBuildingName} <span className="ml-2 text-xs text-white/50">{insideBuildingName.startsWith("Casa Contemporânea") ? "F para abrir portas" : "F para sair"}</span></div>}
      <p className="pointer-events-none absolute bottom-5 left-5 rounded-2xl bg-black/50 px-4 py-2 text-xs text-white/60">
        {topView ? "Modo espectador: WASD move a câmera · Q/E ajusta a altura · arraste para olhar" : thirdPerson ? "W A S D para andar · Shift para correr · arraste ou use ← → para orbitar a câmera · E para conversar · F para entrar/sair" : "W A S D para andar · arraste o mouse ou use ← → para olhar · E para conversar · F para entrar/sair"} · M para abrir/fechar o mapa
      </p>
      {near && !topView && (
        <button onClick={talk} className="absolute bottom-20 left-1/2 -translate-x-1/2 rounded-full bg-white px-6 py-3 text-sm font-medium text-slate-900">
          E · Conversar com {near.name}
        </button>
      )}
      {conversationNpcId && <Novel embedded characterId={conversationNpcId} placeName={conversationPlace} mapScene={conversationScene} minimized={conversationMinimized} onMinimize={()=>setConversationMinimized(true)} onClose={()=>{window.__vnMapNpcConversation?.(conversationNpcId,false);window.__vnMapNpcPersist?.();setConversationNpcId(null);setConversationMinimized(false);setVisualConversation(false);visualConversationRef.current=false;}} onModeChange={(mode)=>{const active=mode==="visual";visualConversationRef.current=active;setVisualConversation(active);}} />}
      {conversationNpcId && conversationMinimized && <button onClick={()=>setConversationMinimized(false)} className="absolute bottom-5 right-5 z-50 rounded-full border border-white/15 bg-slate-950/90 px-4 py-3 text-sm shadow-xl backdrop-blur">Reabrir conversa</button>}
      {(error || characters?.length === 0) && (
        <p className="absolute left-1/2 top-20 -translate-x-1/2 rounded-2xl bg-black/70 px-5 py-3 text-sm">
          {error || <>Nenhum personagem no mapa. <Link to="/editor" className="underline">Criar o primeiro</Link></>}
        </p>
      )}
    </div>
  );
}
