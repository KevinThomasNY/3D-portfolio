import * as T from "three";
import { THEME, type Theme } from "../../theme";
import { isMesh, isSkinnedMesh } from "../../utils/sceneGraph";
import {
  ASSET_VERSION,
  BAKED_SIZE,
  EYE_REACH,
  FACTORY_ASSET_DIR,
  MODEL_NODE,
} from "./constants";
import { jobs } from "./jobs";

// Uniforms shared by every studio material. Each material gets a copy of this
// object, so all of them point at the same uniform values.
interface StudioUniforms {
  relief: T.IUniform<T.Texture | null>;
  monogram: T.IUniform<T.DataTexture | null>;
  caps: T.IUniform<T.Texture | null>;
  // Assigned from the model's own atlas while the materials are replaced.
  art: T.IUniform<T.Texture | null>;
  glyph: T.IUniform<T.CanvasTexture>;
  daylight: T.IUniform<number>;
  cartonZ: T.IUniform<number>;
  turn: T.IUniform<number>;
  wheelOver: T.IUniform<number>;
  keyOver: T.IUniform<number>;
  paused: T.IUniform<number>;
  scan: T.IUniform<number>;
  headX: T.IUniform<number>;
  headY: T.IUniform<number>;
  phase: T.IUniform<number>;
  stands: T.IUniform<T.Vector3>;
  heights: T.IUniform<T.Vector3>;
  drone: T.IUniform<T.Vector2>;
  // Added once the skinned mechanism is found. Only materials created after
  // that point receive them.
  applicatorJoint?: T.IUniform<number>;
  feed?: T.IUniform<number>;
  discJoints?: T.IUniform<T.Vector3>;
}

interface StudioOptions {
  path?: string;
  baking?: boolean;
}

// Shader variants. Each one is a #define that selects a branch of the
// studio shaders below.
const SHADER_TAG = {
  Badge: "BADGE",
  Belt: "BELT",
  Box: "BOX",
  Detail: "DETAIL",
  Drum: "DRUM",
  Key: "KEY",
  Label: "LABEL",
  Machine: "MACHINE",
  Packing: "PACKING",
  Wheel: "WHEEL",
  Wrap: "WRAP",
} as const;

type ShaderTag = (typeof SHADER_TAG)[keyof typeof SHADER_TAG];

// Shader variant for each named mesh. Unlisted meshes use DETAIL.
const MESH_TAGS: Partial<Record<string, ShaderTag>> = {
  BeltSurface: SHADER_TAG.Belt,
  GEO_Thumbwheel_Surface: SHADER_TAG.Wheel,
  GEO_Pause_Button_Surface: SHADER_TAG.Key,
  CartonAssembly: SHADER_TAG.Box,
  Mechanism: SHADER_TAG.Machine,
  Rollers: SHADER_TAG.Drum,
};

// Name fragments that mark the carton's label and wrap meshes.
const CARTON_LABEL_SUFFIX = "_Carton";
const CARTON_WRAP_MARKER = "_Wrap_";

// Housing triangles in front of this depth form the original embossed legend.
const HOUSING_LEGEND_Z = 0.0907;

// The carton label's QR print, enlarged about its own centre. It shares the
// label mesh with the stamp and is the only ink below 22 mm on the wall.
const QR_PRINT = {
  maxY: 0.022,
  centerX: 0.0345,
  centerY: 0.0115,
  scale: 1.3,
} as const;

// userData.printRows encodes the packing monogram as rows of text.
const PRINT_ROW_SEPARATOR = "/";
const PRINT_INK = "#";

// The print head sweeps a badge during part of each job, in frames since the
// job started. The Maze Game job sweeps its single badge only once.
const SCAN = {
  start: 50,
  end: 154,
  period: 40,
  on: 14,
  off: 32,
  fade: 3,
} as const;
const SINGLE_SCAN_JOB = 1;
const SINGLE_SCAN = { start: 95, end: 109 } as const;

// A turn of the dial pulls the drone's eyes toward it.
const DIAL_GLANCE = { start: 0.04, full: 0.42 } as const;

// Fixed orthographic camera. The studio render supplies the static radiance,
// while the original housing still occludes moving geometry in the depth buffer.
const vertex = `
#include <common>
#include <skinning_pars_vertex>
centroid varying vec3 viewN, part, world;
centroid varying vec2 st;
uniform float turn;
#ifdef MACHINE
  uniform vec3 discJoints;
  uniform float applicatorJoint, feed;
  varying float ribbonOffset;
  varying float disc;
#endif
void main(){
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  part=position;
  st=uv;
  #ifdef MACHINE
    ribbonOffset=skinIndex.x==applicatorJoint ? feed : 0.;
    disc=any(equal(vec3(skinIndex.x),discJoints)) ? 1. : 0.;
  #endif
  #ifdef WHEEL
    // The rear chord stays inside the recess while the grip travels along the arc.
    float a=turn*max(0.,position.z/.036);
    mat2 spin=mat2(cos(a),-sin(a),sin(a),cos(a));
    transformed.xz=spin*position.xz;
    objectNormal.xz=spin*objectNormal.xz;
  #endif
  viewN=normalMatrix*objectNormal;
  world=(modelMatrix*vec4(transformed,1.)).xyz;
  #ifdef DRUM
    // Stagger the inspection stripe on each roller so the whole lane never flashes in unison.
    float offset=skinIndex.x*2.4;
    vec2 radial=vec2(world.x>.58?part.z:part.x,part.y);
    st=mat2(cos(offset),sin(offset),-sin(offset),cos(offset))*radial;
  #endif
  gl_Position=projectionMatrix*modelViewMatrix*vec4(transformed,1.);
}`;
const fragment = `
centroid varying vec3 viewN, part, world;
centroid varying vec2 st;
uniform sampler2D caps, art, glyph, relief, monogram;
#ifdef MACHINE
  varying float disc, ribbonOffset;
#endif
uniform float cartonZ, daylight, cut, phase, wheelOver, keyOver, paused, scan, headX, headY;
uniform vec3 stands, heights;
uniform vec2 drone;
float sq(float x){return x*x;}
float noise(vec2 p){return fract(52.982*fract(dot(floor(p),vec2(.06711,.005837))));}
void main(){
  #ifdef BADGE
  if(part.y > cut) discard;
  #endif
  vec3 n=normalize(viewN);
  if(!gl_FrontFacing)n=-n;
  #ifndef DRUM
  vec2 pix=vec2(st.x,1.-st.y)*512.;
  vec2 tile=floor((pix-vec2(0.,160.))/48.);
  float id=tile.x+tile.y*10.;
  vec2 coord=(tile+.5+n.xy*.455)/vec2(10.,7.);
  vec3 c=texture2D(caps,coord).rgb;
  // Limit filtering to the padding of the two decal tiles. The small
  // strokes otherwise sparkle as the badge moves across phone pixels.
  float footprint=max(length(dFdx(pix)),length(dFdy(pix)));
  float lod=clamp(log2(max(footprint,1.))-.28,0.,2.65);
  if(pix.y<160.) c=textureLod(art,st,lod).rgb;
  #else
    // The same steel finish runs across the two transverse cassettes
    // and the longitudinal carton lane. Markings live on the spinning shaft.
    bool shipping=world.x>.58;
    float axis=shipping?part.x:part.z;
    float end=(shipping?.0545:.0332)-abs(axis);
    float across=shipping?n.y:n.x;
    float bright=exp(-sq((across+.19)*3.9))+.43*exp(-sq((across-.57)*8.));
    float polish=exp(-sq((across+.18)*12.));
    float brush=noise(vec2(axis*1800.,0.))-.5;
    vec3 metal=vec3(.065,.080,.092)+vec3(.32,.335,.35)*bright+.10*polish;
    metal*=1.+.13*brush;
    metal*=.65+.35*smoothstep(0.,.009,end);
    if(end<.0001)metal*=.33;
    float groove=1.-smoothstep(.0002,.00076,abs(end-.003));
    metal*=1.-.57*groove;
    vec2 radial=normalize(st);
    float stripe=smoothstep(.83,.97,radial.y);
    float index=smoothstep(.003,.004,end)*(1.-smoothstep(.008,.009,end));
    metal*=1.-stripe*(.28+.56*index);
    metal+=vec3(.23,.25,.27)*index*smoothstep(.81,.98,-radial.y);
    float line=1.-smoothstep(.0003,.00094,abs(end-.0014));
    metal+=vec3(.07,.08,.09)*line;
    if(shipping){
      vec2 d=max(abs(world.xz-vec2(.65,cartonZ))-vec2(.046,.042),0.);
      metal*=.17+.83*smoothstep(0.,.014,length(d));
      metal*=.19+.81*smoothstep(-.097,-.042,world.z);
    }else{
      vec3 dx=world.x-stands;
      vec3 dy=world.y-heights;
      vec3 dist=dx*dx+world.z*world.z+dy*dy;
      metal*=.17+.83*smoothstep(.00053,.00128,min(dist.x,min(dist.y,dist.z)));
      metal*=.09+.91*smoothstep(-.022,-.003,world.y);
    }
    vec3 c=metal;
  #endif
  #ifdef BELT
    float seam=abs(fract((part.x-phase)*100.+.50)-.5);
    float gap=1.-smoothstep(.007,.065+min(.065,fwidth(part.x)*32.),seam);
    float glint=exp(-sq((seam-.085)*35.));
    float dist=length(vec2((part.x-.37)*1.6,part.z));
    c=vec3(.065,.066,.072)*(.54+.88*exp(-dist*3.3)+.10*n.y);
    c=c*(1.-gap*.78)+.023*glint;
    vec3 dx=part.x-stands;
    vec3 d=dx*dx+part.z*part.z+heights*heights;
    float d2=min(d.x,min(d.y,d.z));
    c*=.19+.81*smoothstep(.00044,.0016,d2);
    c+=vec3(0.,.017,.008)*smoothstep(.027,.041,part.z);
    // Every fifth slat has a small registration mark at its front edge.
    float tick=abs(fract((part.x-phase)*20.)-.10);
    c+=vec3(.12,.14,.14)*(1.-smoothstep(.039,.069,tick))
       *(1.-smoothstep(.0015,.003,abs(part.z-.033)));
  #endif
  #ifdef KEY
    vec2 p=vec2(part.x/.076+.5,.5-part.z/.023);
    float ink=texture2D(glyph,vec2(p.x,(p.y+1.-paused)*.5)).a;
    c*=.76+.37*p.y;
    c=mix(c,vec3(.30,.70,.61),paused*.64)+vec3(.045,.23,.12)*keyOver;
    c=mix(c,vec3(.005,.023,.018),ink);
  #endif
  #ifdef WHEEL
    c*=.68+.31*smoothstep(-.009,.009,part.y);
    c+=vec3(.06,.21,.12)*wheelOver*(.24+.7*clamp(n.y,0.,1.));
  #endif
  #ifdef BADGE
    float band=exp(-sq((cut-part.y)*370.))*scan;
    c+=band*vec3(.24,.78,.47);
    c*=.79+.21*smoothstep(.004,.023,part.y);
    // The fixed studio has a long softbox above camera left. Use local
    // millimetres for the bevels and view normals for reflected light.
    vec2 mm=part.xy*1000.;
    float h=clamp((mm.y-3.)/56.,0.,1.);
    float front=smoothstep(.57,.95,n.z);
    float softbox=exp(-sq((n.y-.49)*7.));
    float rim=pow(1.-max(0.,n.z),2.);
    float lightSweep=exp(-sq((mm.y+.31*mm.x-43.+18.*n.x)/9.));
    bool cloud=id==0.||id==3.||id==19.;
    bool language=id==26.||id==59.;
    bool decal=id==27.||id==34.||pix.y<160.;
    if(cloud||language||decal){
      vec2 bounds=cloud?vec2(28.5):vec2(28.);
      if(id==34.||(pix.y<160.&&pix.x>160.))bounds=vec2(32.,26.);
      vec2 p=mm-vec2(0.,bounds.y+3.);
      float radius=cloud?2.5:4.;
      vec2 q=abs(p)-bounds+radius;
      float edge=radius-length(max(q,0.))-min(max(q.x,q.y),0.);
      float bevel=exp(-sq((edge-1.1)/.63))*front;
      if(cloud||language){
        if(id==19.)c=mix(c,vec3(.0003,.152,.86),.90*front);
        if(id==3.)c=mix(c,vec3(.129,.28,.008),.62*front);
        if(id==0.)c=mix(c,vec3(.87,.158,.002),.65*front);
        if(id==26.)c=mix(c,vec3(.98,.735,.019),.83*front);
        if(id==59.)c=mix(c,vec3(.019,.158,.635),.54*front);
        c*=.59+.54*h;
        c+=vec3(.072,.077,.085)*(lightSweep*.55+smoothstep(43.,48.,mm.y+.29*mm.x)*.40)*front;
      }else{
        // Match the printed background to its ceramic edge. Sample a
        // neighbour to illuminate the raised ink along its upper edge.
        if(pix.y<160.){
          vec3 below=textureLod(art,st-vec2(0.,.004),lod).rgb;
          c+=.22*max(vec3(0.),c-below);
          c*=.84+.25*h+.09*lod;
        }else if(part.z>.0059)c=id==27.?vec3(.0025,.004,.011):vec3(.0015,.019,.044);
        c+=vec3(.045,.075,.095)*(.17*lightSweep+.38*smoothstep(.73,1.,h));
      }
      c*=.76+.24*smoothstep(.05,1.5,edge);
      c+=vec3(.22,.24,.29)*bevel*(.14+.65*h)+.14*softbox+.056*rim;
    }
    if(id==1.||id==4.||id==18.||id==61.)c=mix(c,vec3(.99,.99,1.),front*.84);
    if(id==24.)c*=.38;
    if(id==42.||id==44.){
      vec2 local=(mm-vec2(0.,20.86))/vec2(33.3,17.55);
      float ring=length(local);
      if(id==44.){
        c=mix(vec3(.088,.092,.29),vec3(.31,.35,.71),clamp(.52+local.y*.52-local.x*.16,0.,1.));
        c+=.105*exp(-sq((local.y+.24*local.x-.71)*4.));
        c*=1.-.41*smoothstep(.82,.97,ring);
      }else{
        c=vec3(.37,.39,.62)*(.41+.63*abs(local.y))+.38*softbox;
      }
      c+=vec3(.41,.42,.44)*exp(-sq((ring-.956)*42.));
    }
    if(id==43.)c=vec3(.004,.004,.017)+.034*softbox;
    if(id==46.)c=vec3(.97,.97,1.);
    if(id==37.||id==38.){
      c=mix(c,mix(vec3(.127,.37,.027),vec3(.56,.88,.113),h),front*.69);
      c+=.21*softbox+.054*rim;
    }
    if(id==39.)c=vec3(.006,.015,.011)+vec3(.024,.035,.028)*h;
    if(id==50.||id==51.){
      c=mix(c,vec3(.006,.38,.75),.21)*(.68+.38*n.z);
      c+=vec3(.34,.55,.65)*softbox+.11*rim;
    }
    // Seven masks projected from front-facing triangles in badge_shadows.cjs.
    // The offset is local to the badge, so shadows travel with the lettering.
    float slot=(id==59.||id==61.)?0.:(id==26.||id==24.)?1.:
               (id==39.||id==38.)?2.:(id==44.||id==43.)?3.:
               (id==19.||id==18.)?4.:(id==0.||id==1.)?5.:
               (id==3.||id==4.)?6.:-1.;
    if(slot>=0. && part.z>.002){
      vec2 sheet=vec2(4.,2.);
      vec2 p=(vec2(mod(slot,4.),1.-floor(slot/4.))+(mm+vec2(36.,4.))/72.)/sheet;
      vec2 off=vec2(-.55,1.05)/(72.*sheet);
      float occlusion=texture2D(relief,p+off).r;
      if(cloud||language||id==39.||id==44.){
        c*=1.-.54*occlusion*front;
      }else{
        float glint=texture2D(relief,p-off*.62).r;
        c=c*(.8+.20*glint)+vec3(.13,.14,.16)*max(0.,glint-occlusion)*front;
      }
    }
    // Darken the point at which a carried piece enters the carton.
    if(world.x>.565)c*=.50+.50*smoothstep(.035,.089,world.y);
  #endif
  #ifdef MACHINE
    // Printed tape stock. Recover the local UV from its padded atlas tile.
    if(id==57.){
      vec2 uv=(pix-vec2(341.,405.))/38.;
      uv.x-=ribbonOffset;
      float ink=texture2D(monogram,uv).r;
      c=mix(vec3(.006,.051,.044),vec3(.56,.99,.78),ink);
      c*=.74+.20*max(n.y,0.)+.10*max(n.z,0.);
      c+=.055*pow(max(0.,dot(n,vec3(-.36,.91,.20))),14.);
    }
    // Match the moving porcelain and smoked glass to the two baked softboxes.
    if(id==48.){
      float cool=1.-smoothstep(.24,.63,world.x);
      vec3 fill=mix(vec3(1.,.84,.70),vec3(.68,.88,1.),cool);
      float bevel=exp(-sq((n.y-.37)*7.));
      c*=.76+.17*n.y-.11*n.x+.11*max(n.z,0.);
      c+=fill*(.19*bevel+.11*max(0.,-n.x));
      // The light backdrop needs a cooler, darker return on the front face.
      c=mix(c,c*vec3(.54,.62,.69)+vec3(.30,.31,.32)*smoothstep(.2,.76,n.y),daylight);
      if(world.x<.17){
        float edge=exp(-sq((world.y-headY-.005)*235.));
        c+=vec3(.03,.27,.15)*edge*(.23+scan);
      }
    }
    if(id==41.){
      vec2 p=(world.xy-drone)*1000.-vec2(0.,18.);
      float strip=1.-smoothstep(1.,4.,abs(p.x-.54*p.y+10.));
      float sky=smoothstep(-7.,9.,p.y);
      c=c*.43+vec3(.019,.043,.064)*sky;
      c+=vec3(.10,.17,.20)*(strip*.32*sky+.5*(1.-max(0.,n.z)));
    }
    // The disc and lift cross the same space. Keep the silver rim on the
    // moving disc until the front of the housing actually occludes it.
    if(disc>.5){
      float pocket=1.-smoothstep(.001,.024,length(part.xz));
      c*=1.-.38*pocket*(1.-smoothstep(.44,.49,world.x-part.x));
      if(part.y>.0007)c*=vec3(.40,.45,.54)+.2*max(0.,n.y);
      float depth=max(0.,part.y-world.y);
      c*=1.-.93*smoothstep(.002,.029,depth);
    }
    if(world.x>.57 && world.z<-.07) c*=.19+.52*smoothstep(.015,.09,world.y);
    if(world.x<.16 && world.y<headY+.002){
      float beam=exp(-sq((world.x-headX)*26.)-sq((world.y-headY)*78.));
      c+=vec3(.025,.24,.12)*beam*(.27+scan);
    }
    // The bearing blocks and lift tray recede inside the shaft.
    if(disc<.5 && (abs(world.x-.12)<.030||abs(world.x-.52)<.030)&&world.y<=.0003&&abs(world.z)<.04){
      c=vec3(.015,.016,.019)+max(0.,n.y)*.012;
      if(id==21.)c*=.46;
      c*=.32+.68*smoothstep(-.021,0.,world.y);
    }
    if(id>=53. && id<=55.){
      c*=.67+.30*max(n.z,0.);
      c+=vec3(.12)*exp(-sq((n.x+.46)*9.));
    }
    if(world.x<.18 && id==58.){
      float sheen=exp(-sq((world.y-.121)*620.))+.4*exp(-sq((world.x-headX+.004)*460.));
      c=c*vec3(.73,.71,.68)+vec3(.20,.19,.18)*sheen;
    }
  #endif
  #ifdef LABEL
    // The small ink mark shares a draw with the original project stamp.
    if(part.y<.022 && part.x>.017)c=vec3(.009,.006,.004);
    c*=.28+.72*smoothstep(-.092,-.023,cartonZ);
  #endif
  #ifdef PACKING
    // Project onto the lid in carton space. Only the revealed length grows.
    vec2 uv=vec2((world.x-.65)/.023,.5+(world.z-cartonZ)/.016);
    float ink=texture2D(monogram,uv).r;
    c=mix(vec3(.006,.051,.044),vec3(.56,.99,.78),ink);
    c*=.8+.2*n.y;
  #endif
  #ifdef WRAP
    c=vec3(.006,.041,.035);
  #endif
  #ifdef BOX
    if(id==30.||id==31.||id==57.){
      // Keep the kraft fibres on the moving sheet and filter out subpixel grain.
      vec2 paper=(part.xy+part.z*vec2(.69,.54))*vec2(1250.,2100.);
      float grain=(noise(paper)-.5)*(1.-smoothstep(.7,1.9,length(fwidth(paper))));
      c*=.96+.10*grain+.045*n.y;
      c*=1.-.37*smoothstep(.086,.125,world.y)*smoothstep(.01,.085,-world.z);

      c*=.74+.26*smoothstep(.002,.018,world.y);
      if(world.y<.074 && world.z-cartonZ<.040)c*=.67+.27*smoothstep(.01,.074,world.y);
      // Creases stay anchored to the box, including during dispatch.
      float side=abs(world.x-.65), fore=abs(world.z-cartonZ);
      float crease=min(length(vec2(fore-.041,world.y-.07655)),
                       length(vec2(side-.045,world.y-.07495)));
      c*=.72+.28*smoothstep(.0008,.0038,crease);
      if(world.y>.074){
        float edge=max(abs(n.x),abs(n.y));
        c*=.88+.14*edge+.08*smoothstep(.076,.109,world.y);
        c*=1.-.19*(1.-smoothstep(.0002,.0013,fore))*step(.077,world.y)*(1.-smoothstep(.0775,.078,world.y));
      }
      if(world.z<.042)c*=1.-.15*exp(-sq((world.x-drone.x)*19.)-sq((drone.y-world.y)*10.));
    }
  #endif
  gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
}`;

function legend(): T.CanvasTexture {
  // Both states are rasterized once. Playback only selects between them.
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 320;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.font = "600 89px system-ui";
  ctx.textBaseline = "middle";
  ctx.fillText("Pause", 163, 82, 292);
  ctx.fillText("Play", 185, 242, 251);
  ctx.fillRect(73, 43, 20, 73);
  ctx.fillRect(107, 43, 20, 73);
  ctx.beginPath();
  ctx.moveTo(102, 200);
  ctx.lineTo(102, 280);
  ctx.lineTo(164, 240);
  ctx.fill();
  return new T.CanvasTexture(c);
}

// The baked studio render, drawn first as a full-screen quad. Light mode gets a
// small grade: the cool grey wall warms toward ivory and the dark teal slabs
// behind the belt and lift lift toward a softer warm graphite. Ungraded pixels
// pass through unchanged, and dark mode is untouched.
const backdropVertex = `
varying vec2 vUv;
void main(){
  vUv=uv;
  gl_Position=vec4(position.xy,1.,1.);
}`;
const backdropFragment = `
uniform sampler2D map;
uniform float daylight;
varying vec2 vUv;
void main(){
  vec3 c=texture2D(map,vUv).rgb;
  if(daylight>0.){
    // Grade in display space so the thresholds match the sampled colours.
    vec3 g=pow(c,vec3(1./2.2));
    float l=dot(g,vec3(.2126,.7152,.0722));
    float cool=g.b-g.r;
    // Wall and floor: bright, faintly blue grey. Excludes the warm chassis,
    // mint diffusers and the blue-tinted glass.
    float wall=smoothstep(.50,.76,l)*smoothstep(0.,.022,cool)*(1.-smoothstep(.06,.11,cool));
    g+=vec3(.026,.009,-.022)*wall;
    // Slabs: dark teal slate above the front panel. The lift interior and
    // display are neutral, so they keep their depth.
    float slab=smoothstep(.018,.045,g.g-g.r)*(1.-smoothstep(.36,.48,l))*smoothstep(.28,.32,vUv.y);
    vec3 graphite=vec3(l*1.12+.02)*vec3(1.02,1.,.97);
    g=mix(g,graphite,slab*.82);
    c=pow(max(g,0.),vec3(2.2));
  }
  gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
}`;

export function createStudio(
  scene: T.Scene,
  root: T.Object3D,
  canvas: HTMLCanvasElement,
  { path = `${FACTORY_ASSET_DIR}/studio`, baking = false }: StudioOptions = {}
) {
  const texture = new T.TextureLoader();
  const cache = new Map<string, Promise<T.Texture>>();
  let hd = canvas.width > BAKED_SIZE.width;
  function load(name: string): Promise<T.Texture> {
    if (!cache.has(name)) {
      const image = texture
        .loadAsync(`${path}/${name}.webp?v=${ASSET_VERSION.studio}`)
        .then((value) => {
          value.colorSpace = T.SRGBColorSpace;
          value.generateMipmaps = false;
          value.minFilter = T.LinearFilter;
          return value;
        });
      cache.set(name, image);
    }
    return cache.get(name)!;
  }
  const u: StudioUniforms = {
    relief: { value: null },
    monogram: { value: null },
    caps: { value: null },
    art: { value: null },
    glyph: { value: legend() },
    daylight: { value: 0 },
    cartonZ: { value: 0 },
    turn: { value: 0 },
    wheelOver: { value: 0 },
    keyOver: { value: 0 },
    paused: { value: 0 },
    scan: { value: 0 },
    headX: { value: 0 },
    headY: { value: 0 },
    phase: { value: 0 },
    stands: { value: new T.Vector3() },
    heights: { value: new T.Vector3() },
    drone: { value: new T.Vector2() },
  };
  const backdrop = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms: { map: { value: null }, daylight: u.daylight },
      vertexShader: backdropVertex,
      fragmentShader: backdropFragment,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    })
  );
  backdrop.frustumCulled = false;
  backdrop.renderOrder = -100;
  scene.add(backdrop);
  // The factory model always contains these nodes.
  const belt = root.getObjectByName(MODEL_NODE.Belt)!,
    head = root.getObjectByName(MODEL_NODE.PrintHead)!,
    carton = root.getObjectByName(MODEL_NODE.Carton)!,
    spool = root.getObjectByName(MODEL_NODE.Spool)!,
    bot = root.getObjectByName(MODEL_NODE.Drone)!,
    eyes = root.getObjectByName(MODEL_NODE.Eyes)!;
  const stands = MODEL_NODE.Stands.map((n) => root.getObjectByName(n)!);
  const cuts: { node: T.Object3D; cut: T.IUniform<number> }[] = [],
    animated: T.Mesh[] = [];
  root.traverse((m) => {
    if (!isMesh(m)) return;
    m.frustumCulled = false;
    if (m.userData.frames) animated.push(m);
    if (m.name === MODEL_NODE.Housing) {
      // Remove just the original embossed legend from depth, keeping the bezel.
      const geo = m.geometry,
        idx = geo.index!.array,
        pos = geo.attributes.position;
      const keep: number[] = [];
      for (let i = 0; i < idx.length; i += 3) {
        if (pos.getZ(idx[i]) > HOUSING_LEGEND_Z) continue;
        keep.push(idx[i], idx[i + 1], idx[i + 2]);
      }
      geo.setIndex(keep);
      m.renderOrder = -10;
      m.material = new T.MeshBasicMaterial({
        colorWrite: false,
        side: T.DoubleSide,
      });
      return;
    }
    const reveal = m.userData.reveal;
    let tag: ShaderTag = reveal
      ? SHADER_TAG.Badge
      : MESH_TAGS[m.name] || SHADER_TAG.Detail;
    if (m.name.endsWith(CARTON_LABEL_SUFFIX)) {
      tag = SHADER_TAG.Label;
      // Enlarge the QR print slightly about its own centre.
      const pos = m.geometry.attributes.position;
      const qr = new T.Box3();
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i);
        if (y >= QR_PRINT.maxY) continue;
        pos.setXY(
          i,
          QR_PRINT.centerX + (pos.getX(i) - QR_PRINT.centerX) * QR_PRINT.scale,
          QR_PRINT.centerY + (y - QR_PRINT.centerY) * QR_PRINT.scale
        );
        qr.expandByPoint(new T.Vector3().fromBufferAttribute(pos, i));
      }
      pos.needsUpdate = true;
      // The player projects this box to find the QR on screen.
      m.userData.qr = qr;
    }
    if (m.name.includes(CARTON_WRAP_MARKER)) tag = SHADER_TAG.Wrap;
    if (m.userData.printRows) {
      tag = SHADER_TAG.Packing;
      const rows: string[] = m.userData.printRows.split(PRINT_ROW_SEPARATOR);
      const pixels = Uint8Array.from(rows.join(""), (ch) =>
        ch === PRINT_INK ? 255 : 0
      );
      const repeat = new T.DataTexture(
        pixels,
        rows[0].length,
        rows.length,
        T.RedFormat
      );
      repeat.wrapS = T.RepeatWrapping;
      repeat.magFilter = repeat.minFilter = T.LinearFilter;
      repeat.needsUpdate = true;
      u.monogram.value = repeat;
    }
    if (tag === SHADER_TAG.Machine && isSkinnedMesh(m)) {
      const { bones } = m.skeleton;
      u.applicatorJoint = { value: bones.indexOf(spool.parent as T.Bone) };
      u.feed = { value: 0 };
      u.discJoints = {
        value: new T.Vector3(
          ...(stands.map((node) => bones.indexOf(node as T.Bone)) as [
            number,
            number,
            number
          ])
        ),
      };
    }
    const cut = { value: 1 };
    if (reveal) cuts.push({ node: root.getObjectByName(reveal)!, cut });
    u.art.value = (m.material as T.MeshStandardMaterial).map;
    m.material = new T.ShaderMaterial({
      defines: { [tag]: 1 },
      uniforms: { ...u, cut },
      vertexShader: vertex,
      fragmentShader: fragment,
      side: T.DoubleSide,
    });
  });
  u.art.value!.generateMipmaps = true;
  u.art.value!.minFilter = T.LinearMipmapLinearFilter;
  const mask = baking
    ? null
    : texture.loadAsync(`${path}/relief.webp?v=${ASSET_VERSION.relief}`);
  let request = 0;
  async function theme(name: Theme): Promise<boolean> {
    const id = ++request;
    const standard = "base-" + name;
    const [base, caps, shadow] = await Promise.all([
      hd ? load("base-hd-" + name).catch(() => load(standard)) : load(standard),
      load("caps-" + name),
      mask,
    ]);
    if (id !== request) return false;
    // Keep decoded images for switching back, only retain one theme on the GPU.
    const map = backdrop.material.uniforms.map;
    if (map.value !== base) map.value?.dispose();
    if (u.caps.value !== caps) u.caps.value?.dispose();
    map.value = base;
    u.daylight.value = +(name === THEME.Light);
    u.caps.value = caps;
    u.relief.value = shadow;
    return true;
  }
  function update(
    f: number,
    local: number,
    paused: boolean,
    key: number,
    wheel: number,
    turn: number
  ) {
    for (const mesh of animated) {
      const v: number[] = mesh.userData.frames;
      let show = false;
      for (let i = 0; i < v.length; i += 2)
        if (f >= v[i] && f < v[i + 1]) {
          show = true;
          break;
        }
      mesh.visible = show;
    }
    for (const pair of cuts) pair.cut.value = pair.node.position.y;
    u.phase.value = belt.position.x;
    u.cartonZ.value = carton.position.z;
    // Two repeats per revolution. Derive travel from the animated roll so
    // the ribbon stays in sync through pauses, seeks and project changes.
    const q = spool.quaternion;
    u.feed!.value = (2 * Math.atan2(q.z, q.w)) / Math.PI;
    for (let i = 0; i < 3; i++) {
      u.stands.value.setComponent(i, stands[i].position.x);
      u.heights.value.setComponent(i, stands[i].position.y);
    }
    u.drone.value.set(bot.position.x, bot.position.y);
    u.paused.value = +paused;
    u.keyOver.value = key;
    u.wheelOver.value = wheel;
    u.turn.value = turn;
    // The player restores the mixer pose after drawing. A turn briefly
    // catches the drone's attention before cursor tracking takes over.
    if (turn && !paused) {
      const glance = T.MathUtils.smoothstep(
        Math.abs(turn),
        DIAL_GLANCE.start,
        DIAL_GLANCE.full
      );
      eyes.position.x = T.MathUtils.lerp(
        eyes.position.x,
        Math.sign(turn) * EYE_REACH.x,
        glance
      );
    }
    u.headX.value = head.parent!.position.x;
    u.headY.value = head.position.y + head.parent!.position.y;
    const pass = local % SCAN.period;
    const inSingleScanJob =
      f >= jobs[SINGLE_SCAN_JOB].start && f < jobs[SINGLE_SCAN_JOB + 1].start;
    u.scan.value =
      local > SCAN.start &&
      local < SCAN.end &&
      pass > SCAN.on &&
      pass < SCAN.off &&
      (!inSingleScanJob ||
        (local >= SINGLE_SCAN.start && local <= SINGLE_SCAN.end))
        ? Math.min(
            1,
            (pass - SCAN.on) / SCAN.fade,
            (SCAN.off - pass) / SCAN.fade
          )
        : 0;
  }
  function dispose() {
    request++;
    scene.remove(backdrop);
    backdrop.material.uniforms.map.value?.dispose();
    backdrop.material.dispose();
    backdrop.geometry.dispose();
    u.caps.value?.dispose();
    u.glyph.value.dispose();
    u.monogram.value?.dispose();
    u.art.value!.dispose();
    u.art.value!.source.data.close?.();
    u.relief.value?.dispose();
  }
  // Upgrade once if the tab moves to a denser display. Never download an
  // additional lower-resolution texture just because the viewport shrank.
  function upgrade(name: Theme, redraw: () => void) {
    if (hd || canvas.width <= BAKED_SIZE.width) return;
    hd = true;
    theme(name)
      .then((changed) => {
        if (changed) redraw();
      })
      .catch(() => {});
  }
  return {
    theme,
    update,
    upgrade,
    dispose,
  };
}

export type Studio = ReturnType<typeof createStudio>;
