// Air: GPU particles, ray-marched dust and storm, sky, and the post chain.
import * as THREE from 'three';
import { U, material, Pass, rgb } from './shared.js';
import { SKY } from './glsl.js';

const quad = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };
const LINZ = `uniform sampler2D tDepth;uniform vec2 uRes;uniform vec2 uNF;float linz(float d){float z=d*2.-1.;return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x));}`;
export class Particles {
  constructor(max, kind, depthU) {
    this.max = max; this.i = 0; this.lo = 0; this.hi = 0; this.kind = kind; const g = this.g = quad(); const at = n => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; }; this.P = at('iP'); this.V = at('iV'); this.M = at('iM'); for (let i = 0; i < max; i++) { this.P.array[i * 4 + 3] = -99; this.V.array[i * 4 + 3] = .01; } g.instanceCount = max; this.dirty = [];
    const puff = kind === 'puff';
    const vs = `in vec4 iP;in vec4 iV;in vec4 iM;out vec2 q;out float vA;out vec3 vC;out float vZ;flat out float vS;out vec2 vL;
    void main(){float t=uTime-iP.w,k=t/iV.w;q=position.xy;vS=iM.w;if(k<0.||k>1.){gl_Position=vec4(2.,2.,2.,1.);return;}
     float dr=${puff ? '1.5' : '.55'},e=(1.-exp(-dr*t))/dr;vec3 w=vec3(WIND.x,0.,WIND.y)*${puff ? '7.' : '5.'};vec3 p=iP.xyz+iV.xyz*e+w*(t-e);p.y+=${puff ? '.5*t' : '-7.5*t*t'};vec3 vel=iV.xyz*exp(-dr*t)+w*(1.-exp(-dr*t));${puff ? '' : 'vel.y-=15.*t;'}
     float r=mix(iM.x,iM.y,${puff ? 'pow(k,.55)' : 'k'});vec3 f=normalize(p-uCam);vec3 rt=normalize(cross(f,vec3(0.,1.,0.))),up=cross(rt,f);
     ${puff ? 'float a=iM.w*6.28+t*(iM.w-.5)*.8;vec2 o=mat2(cos(a),-sin(a),sin(a),cos(a))*q;vec3 wp=p+(rt*o.x+up*o.y)*r;vec2 sd=vec2(dot(SUN,rt),dot(SUN,up));vL=mat2(cos(a),sin(a),-sin(a),cos(a))*sd;' : 'vec3 vd=vel*.022;vec3 dir=normalize(vd+up*1e-3);vec3 sd=normalize(cross(dir,f));float px=length(p-uCam)*.0010;vec3 wp=p+sd*q.x*max(r,px)+(dir*max(r,px)+vd)*q.y;vL=vec2(0.);'}
     vec2 h=HS(p.xz);${puff ? '' : 'if(p.y<h.x-.15){gl_Position=vec4(2.,2.,2.,1.);return;}'}float vis=smoothstep(-1.,2.5,p.y-h.y);float c=dot(f,SUN);
     vC=vec3(.80,.56,.36)*(SUNC*(min(hg(c,.55)*1.5,.6)*.42+.062)*vis+vec3(.44,.43,.45)*.62);
     vA=iM.z*${puff ? 'smoothstep(0.,.07,k)*pow(1.-k,1.35)*smoothstep(.6,3.2,length(p-uCam)-r*.25)' : '(1.-k*k)'};vec4 cp=viewMatrix*vec4(wp,1.);vZ=-cp.z;gl_Position=projectionMatrix*cp;}`;
    const fs = LINZ + `in vec2 q;in float vA;in vec3 vC;in float vZ;flat in float vS;in vec2 vL;out vec4 o;void main(){float z=linz(texture(tDepth,gl_FragCoord.xy/uRes).r);
     ${puff ? `float d2=dot(q,q);if(d2>1.)discard;vec2 u=q*.19+vS*7.;vec4 n=texture(tNoise,u+uTime*.012),m=texture(tNoise,u*2.3-uTime*.02);float den=n.r*.62+m.a*.5;float e=1.-d2;float a=smoothstep(.30,.95,den*e+e*.38-.12);float sh=texture(tNoise,u+uTime*.012+vL*.035).r-n.r;float li=clamp(1.-sh*2.2+dot(q,vL)*.38,.42,1.65);a*=vA*smoothstep(0.,1.6,z-vZ);o=vec4(vC*li*a,a);`
      : `if(vZ>z)discard;float a=vA*smoothstep(1.,.2,abs(q.x))*smoothstep(1.,.5,abs(q.y));o=vec4(vC*1.5*a,a);`}}`;
    this.mat = material({ vs, fs, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: puff ? THREE.ZeroFactor : THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, uniforms: { ...depthU, uRes: { value: new THREE.Vector2() } } }); this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(this.mesh);
  }
  add(x, y, z, vx, vy, vz, life, s0, s1, a) { const i = this.i, o = i * 4; this.i = (i + 1) % this.max; const P = this.P.array, V = this.V.array, M = this.M.array; P[o] = x; P[o + 1] = y; P[o + 2] = z; P[o + 3] = U.uTime.value; V[o] = vx; V[o + 1] = vy; V[o + 2] = vz; V[o + 3] = life; M[o] = s0; M[o + 1] = s1; M[o + 2] = a; M[o + 3] = Math.random(); this.dirty.push(i); }
  sync() { if (!this.dirty.length) return; const D = this.dirty; const wrap = D[D.length - 1] < D[0] || D.length >= this.max; for (const a of [this.P, this.V, this.M]) { a.clearUpdateRanges(); if (wrap) { a.addUpdateRange(0, this.max * 4); } else a.addUpdateRange(D[0] * 4, D.length * 4); a.needsUpdate = true; } D.length = 0; }
}

export function skyMesh() {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const m = new THREE.Mesh(g, material({ depthWrite: false, depthFunc: THREE.LessEqualDepth, vs: `uniform mat4 uInv;out vec3 vD;void main(){vec4 a=uInv*vec4(position.xy,1.,1.);vD=a.xyz/a.w-uCam;gl_Position=vec4(position.xy,1.,1.);}`, uniforms: { uInv: { value: new THREE.Matrix4() }, uRing: U.uRing },
    fs: `in vec3 vD;uniform float uRing;out vec4 o;
    // a banded giant with a tilted ring, half drowned in haze
    vec4 planet(vec3 d){vec3 c=normalize(vec3(.72,.34,.62));float R=.235;float b=dot(d,c);vec3 q=d-c*b;float r2=dot(q,q);vec3 lit_=normalize(vec3(SUN.x,SUN.y+.25,SUN.z)-c*.1);vec4 a=vec4(0.);vec3 ax=normalize(vec3(.30,.90,-.22));
     if(b>0.){float dn=dot(d,ax),t=dot(c,ax)/dn;vec3 h=d*t-c;float rr=length(h)/R;float ring=smoothstep(1.36,1.42,rr)*(1.-smoothstep(2.18,2.24,rr))*(t>0.?1.:0.);float bands=.45+.55*texture(tNoise,vec2(rr*.9,.31)).r;bands*=1.-.85*smoothstep(.03,.0,abs(rr-1.80)-.012);vec3 rc=vec3(.95,.80,.62)*(.35+.55*bands);
      if(uRing>0.){vec3 e1=normalize(cross(ax,vec3(0.,0.,1.))),e2=cross(ax,e1);float an=atan(dot(h,e1),dot(h,e2));float br=texture(tNoise,vec2(an*.31,rr*.22+.1)).r*.62+texture(tNoise,vec2(an*1.7,rr*.9)).a*.42;float gap=smoothstep(.62,.30,abs(an-1.05)*(1.1-.2*uRing));ring*=mix(1.,smoothstep(.46,.60,br+.04)*(1.-gap)*.75,smoothstep(.45,1.,uRing))*(1.-.45*smoothstep(.0,.5,uRing)*smoothstep(1.62,1.44,rr));}
      float inside=smoothstep(R*R,R*R*.985,r2);float z=sqrt(max(R*R-r2,0.));vec3 n=normalize(q-c*z);float lat=dot(n,ax);float w=texture(tNoise,vec2(atan(n.x,n.z)*.22,lat*.9)).r-.5;float bd=texture(tNoise,vec2(.17,lat*1.05+w*.06)).a;vec3 pc=mix(vec3(.62,.40,.30),vec3(.93,.78,.60),bd);pc*=.12+1.05*smoothstep(-.15,.75,dot(n,lit_));
      vec3 sp=n*R;float rs=length(sp-ax*dot(sp,ax)+lit_*0.)/R;pc*=1.-.0*rs;a=vec4(pc,inside);bool front=t<1.;if(!(inside>.5&&!front)){float ra=ring*bands*.72;a.rgb=mix(a.rgb,rc,ra);a.a=max(a.a,ra);}}return a;}
    void main(){vec3 d=normalize(vD);vec3 c=skyBase(d);vec4 p=planet(d);c=mix(c,c*.55+p.rgb*vec3(.62,.60,.62),p.a*.62*smoothstep(-.02,.30,d.y));
     float y=max(d.y,.015);vec2 u=d.xz/y;float n=texture(tNoise,u*.035*vec2(.35,1.)*mat2(.88,.475,-.475,.88)+uTime*.0012).r,n2=texture(tNoise,u*.11*vec2(.3,1.)+uTime*.002).a;float ci=smoothstep(.50,.95,n*.75+n2*.38)*smoothstep(.03,.28,d.y)*.55;float s=max(dot(d,SUN),0.);c=mix(c,vec3(1.15,.86,.62)*(.75+1.3*pow(s,5.)),ci);
     c+=vec3(30.,20.,11.)*smoothstep(.99972,.99992,s)+vec3(3.,1.9,1.)*pow(s,900.);
     o=vec4(c,1.);}` })); m.frustumCulled = false; m.renderOrder = 50; return m;
}

export class Air { // everything between the opaque render and the screen
  constructor(q, noise3) {
    this.q = q; this.depthU = { tDepth: { value: null }, uNF: { value: new THREE.Vector2(.3, 6000) } }; this.puffs = new Particles(q.puffs, 'puff', this.depthU); this.grains = new Particles(q.grains, 'grain', this.depthU); this.inv = { value: new THREE.Matrix4() }; const res = () => ({ value: new THREE.Vector2() });
    this.vol = new Pass(LINZ + `uniform sampler3D tVol;uniform sampler2D tDust;uniform mat4 uInv;uniform float uStorm;uniform vec4 uWall;out vec4 o;
     #define STEPS ${q.steps}
     void main(){float d=texture(tDepth,vUv).r;vec4 h=uInv*vec4(vUv*2.-1.,d,1.);vec3 P=h.xyz/h.w;vec3 rd=P-uCam;float L=length(rd);rd/=L;float far=min(L,${q.volFar}.);
      float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));float T=1.;vec3 S=vec3(0.);float c=dot(rd,SUN);float ph=hg(c,.68)*.72+hg(c,-.15)*.28;ph=ph/(1.+ph*3.6);vec3 sun=SUNC*ph*2.3,amb=mix(vec3(.50,.40,.33),vec3(.42,.46,.52),.45)*.36;vec3 alb=vec3(.93,.70,.48);float t0=0.;
      vec3 w=vec3(WIND.x,0.,WIND.y);
      for(int i=0;i<STEPS;i++){float a=(float(i)+1.)/float(STEPS);float t1=far*a*sqrt(a);float ds=t1-t0;float t=t0+ds*j;t0=t1;vec3 p=uCam+rd*t;vec4 tn=textureLod(tNormal,(p.xz+SIZE*.5)/SIZE,0.);float g=p.y-tn.b;float R=length(p.xz-uWall.xy);if(g>70.&&uStorm<.01&&R<uWall.z-150.)continue;g=max(g,0.);
       vec4 du=textureLod(tDust,dUV(p.xz),0.);float D=du.r;float H=1.5+4.2*min(D,1.6);
       vec3 np=p*.052-w*uTime*.36;float n=textureLod(tVol,np,0.).r;float n2=textureLod(tVol,p*.017-w*uTime*.10,0.).r;
       float body=max(0.,D*exp(-g/H)*1.25-.42*(1.-n)*min(1.,D*2.5))*.27;                         // worm wakes
       float crest=smoothstep(.02,-.12,dot(tn.rg,WIND))*smoothstep(3.5,0.,g);                       // spindrift off windward faces
       float low=(.0010*exp(-g*.10)+.034*pow(n,3.)*exp(-g*.75)*(.2+n2)+.020*crest*n2*n)*(.3+1.1*n2);
       float haze=.00042*exp(-g*.035);float st=smoothstep(uWall.z-35.*(1.-.6*uWall.w),uWall.z+mix(130.,46.,uWall.w),R+34.*(n2-.5))*exp(-g*mix(.010,.006,uWall.w))*(.018+.085*n2*n2)*(1.+.9*uWall.w)+uStorm*(.012+.05*n*n2);
       float dn=body+low+haze+st;if(dn<1e-4)continue;
       float vis=smoothstep(-2.,3.,p.y-tn.a);float D2=textureLod(tDust,dUV(p.xz+SUN.xz*5.),0.).r*exp(-(g+1.6)/H);vis*=exp(-D2*1.5-st*22.);
       float a2=1.-exp(-dn*ds);S+=T*a2*(alb*(sun*vis+amb*(1.-.4*min(1.,body*6.)))+textureLod(tGlow,dUV(p.xz),0.).rgb*exp(-g*.22)*.55);T*=1.-a2;if(T<.02)break;}
      o=vec4(S,T);}`, { ...this.depthU, uRes: res(), tVol: { value: noise3 }, tDust: U.tDust, uInv: this.inv, uStorm: { value: 0 }, uWall: U.uWall });
    this.blur = new Pass(LINZ + `uniform sampler2D tSrc;out vec4 o;void main(){vec2 px=1./vec2(textureSize(tSrc,0));float z=linz(texture(tDepth,vUv).r);vec4 s=vec4(0.);float w=0.;for(int y=-2;y<=1;y++)for(int x=-2;x<=1;x++){vec2 u=vUv+(vec2(x,y)+.5)*px;float k=1./(1.+abs(linz(texture(tDepth,u).r)-z)*(6./(z+4.)));s+=texture(tSrc,u)*k;w+=k;}o=s/w;}`, { ...this.depthU, uRes: res(), tSrc: { value: null } });
    this.comp = new Pass(LINZ + `uniform sampler2D tScene;uniform sampler2D tAir;uniform mat4 uInv;uniform float uAnalytic;uniform vec4 uWall;out vec4 o;void main(){vec3 c=texture(tScene,vUv).rgb;if(!(c.r+c.g+c.b<1e4))c=vec3(1.);float d=texture(tDepth,vUv).r;vec4 h=uInv*vec4(vUv*2.-1.,d,1.);vec3 rd=h.xyz/h.w-uCam;float L=length(rd);rd/=L;
      if(d<1.){float hy=max(0.,h.y/h.w);float T=exp(-L*mix(.00058,.00022,smoothstep(0.,90.,hy))*(1.+uAnalytic*1.2));float R=length(h.xz/h.w-uWall.xy);T*=exp(-smoothstep(uWall.z+10.*(1.-uWall.w),uWall.z+mix(420.,120.,uWall.w),R)*mix(1.7,3.4,uWall.w));c=mix(mix(fogCol(rd),vec3(.60,.36,.20)*.85,uWall.w*.55*smoothstep(uWall.z,uWall.z+80.,R)),c,T);}
      float z=linz(d);vec2 hs=vec2(textureSize(tAir,0));vec2 u=vUv*hs-.5;vec2 b=floor(u),f=u-b;vec4 s=vec4(0.);float w=0.;for(int i=0;i<4;i++){vec2 q=vec2(i&1,i>>1);vec2 uv=(b+q+.5)/hs;float k=mix(1.-f.x,f.x,q.x)*mix(1.-f.y,f.y,q.y)+1e-3;k/=1.+abs(linz(texture(tDepth,uv).r)-z)*(5./(z+3.));s+=texture(tAir,uv)*k;w+=k;}s/=w;
      o=vec4(c*s.a+s.rgb,1.);}`, { ...this.depthU, uRes: res(), tScene: { value: null }, tAir: { value: null }, uInv: this.inv, uAnalytic: { value: 0 }, uWall: U.uWall });
    this.down = new Pass(`uniform sampler2D tSrc;uniform float uFirst;out vec4 o;vec3 S(vec2 d){vec3 c=texture(tSrc,vUv+d/vec2(textureSize(tSrc,0))).rgb;if(!(c.r+c.g+c.b<1e4))c=vec3(0.);if(uFirst>.5)c=min(c,vec3(40.))/(1.+max(c.r,max(c.g,c.b))*.05);return c;}void main(){vec3 c=S(vec2(0.))*.25+(S(vec2(-1.,-1.))+S(vec2(1.,-1.))+S(vec2(-1.,1.))+S(vec2(1.,1.)))*.125+(S(vec2(-2.,0.))+S(vec2(2.,0.))+S(vec2(0.,-2.))+S(vec2(0.,2.)))*.0625;if(uFirst>.5){float l=max(c.r,max(c.g,c.b));c*=smoothstep(.75,2.4,l)*.9+.05;}o=vec4(c,1.);}`, { tSrc: { value: null }, uFirst: { value: 0 } });
    this.up = new Pass(`uniform sampler2D tSrc;uniform float uK;out vec4 o;void main(){vec2 p=1./vec2(textureSize(tSrc,0));vec3 c=texture(tSrc,vUv).rgb*4.;c+=(texture(tSrc,vUv+vec2(p.x,0.)).rgb+texture(tSrc,vUv-vec2(p.x,0.)).rgb+texture(tSrc,vUv+vec2(0.,p.y)).rgb+texture(tSrc,vUv-vec2(0.,p.y)).rgb)*2.;c+=texture(tSrc,vUv+p).rgb+texture(tSrc,vUv-p).rgb+texture(tSrc,vUv+vec2(p.x,-p.y)).rgb+texture(tSrc,vUv+vec2(-p.x,p.y)).rgb;o=vec4(c/16.*uK,1.);}`, { tSrc: { value: null }, uK: { value: 1 } }, { transparent: true, blending: THREE.AdditiveBlending });
    this.final = new Pass(`uniform sampler2D tSrc;uniform sampler2D tBloom;uniform vec4 uFx; // rush, damage, fade, grit
      uniform float uAsp;out vec4 o;
      vec3 tone(vec3 x){x*=.92;const mat3 A=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777),B=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);x=A*x;x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.4329510)+.238081);return clamp(B*x,0.,1.);}
      void main(){vec2 q=vUv-.5;float r=length(q*vec2(uAsp,1.))/length(vec2(uAsp,1.)*.5);vec2 u=vUv;vec2 hz=(texture(tNoise,vUv*vec2(2.,3.)+vec2(0.,uTime*.25)).gb-.5)*.0016*smoothstep(.62,.45,abs(vUv.y-.56)+.4);u+=hz;
       vec3 c=texture(tSrc,u).rgb;if(!(c.r+c.g+c.b<1e4))c=vec3(.6,.4,.25);float k=uFx.x*smoothstep(.25,1.,r)*.05;if(k>.0005){float j=hash1(gl_FragCoord.xy+fract(uTime)*61.);for(int i=1;i<=6;i++)c+=texture(tSrc,u-q*k*((float(i)+j-.5)/6.)*2.).rgb;c/=7.;}
       if(k<=.0005){float ca=.0009;c.r=mix(c.r,texture(tSrc,u-q*ca*r).r,.8);c.b=mix(c.b,texture(tSrc,u+q*ca*r).b,.8);}
       c+=texture(tBloom,vUv).rgb*.60;float g=uFx.w;if(g>0.){float n=texture(tNoise,vUv*vec2(uAsp,1.)*1.7+uTime*.4).r*.6+texture(tNoise,vUv*vec2(uAsp,1.)*6.).a*.5;c=mix(c,vec3(.62,.40,.24)*(.4+n),clamp(g*smoothstep(1.-g,1.4-g,n+r*.35),0.,1.));}
       c=tone(c*1.12);c=pow(c,vec3(1./2.2));float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l),c,1.10);c=mix(c,c*c*(3.-2.*c),.28);c+=mix(vec3(-.012,.004,.022),vec3(.014,.002,-.018),smoothstep(.15,.8,l))*.9;
       c*=1.-.42*pow(r,2.6)*(1.+uFx.y);c=mix(c,vec3(.50,.10,.05)*l*1.6,uFx.y*.55*r);c+=(hash1(gl_FragCoord.xy+fract(uTime*7.)*311.)-.5)*.022;o=vec4(c*uFx.z,1.);}`, { tSrc: { value: null }, tBloom: { value: null }, uFx: { value: new THREE.Vector4(0, 0, 1, 0) }, uAsp: { value: 1.7 } });
    this.glowScene = new THREE.Scene(); // additive sprites added after compositing
  }
  resize(w, h) {
    for (const t of this.rts || []) t.dispose(); const R = (w, h, o = {}) => new THREE.WebGLRenderTarget(Math.max(2, w | 0), Math.max(2, h | 0), { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...o }); this.w = w; this.h = h;
    this.main = R(w, h, { depthBuffer: true, samples: this.q.msaa }); this.main.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); this.main.depthTexture.minFilter = this.main.depthTexture.magFilter = THREE.NearestFilter; const k = this.q.airScale; this.a = R(w / k, h / k); this.b = R(w / k, h / k); this.c = R(w, h); this.mips = []; let x = w / 2, y = h / 2; for (let i = 0; i < 6; i++) { this.mips.push(R(x, y)); x /= 2; y /= 2; } this.rts = [this.main, this.a, this.b, this.c, ...this.mips]; this.final.u.uAsp.value = w / h; this.depthU.tDepth.value = this.main.depthTexture; this.puffs.mat.uniforms.uRes.value.set(this.a.width, this.a.height); this.grains.mat.uniforms.uRes.value.set(w, h);
  }
  render(r, cam, out) {
    const ac = r.autoClear; this.inv.value.copy(cam.projectionMatrix).multiply(cam.matrixWorldInverse).invert(); this.depthU.uNF.value.set(cam.near, cam.far); this.puffs.sync(); this.grains.sync(); r.autoClear = false;
    if (this.q.steps) this.vol.render(r, this.a); else { r.setRenderTarget(this.a); r.setClearColor(0, 1); r.clear(); } let air = this.a; if (this.q.steps && this.q.blur) { this.blur.u.tSrc.value = this.a.texture; this.blur.render(r, this.b); air = this.b; } r.setRenderTarget(air); r.render(this.puffs.scene, cam);
    this.comp.u.tScene.value = this.main.texture; this.comp.u.tAir.value = air.texture; this.comp.u.uAnalytic.value = this.q.steps ? 0 : 1; this.comp.render(r, this.c); r.setRenderTarget(this.c); r.render(this.grains.scene, cam); r.render(this.glowScene, cam);
    let s = this.c; this.down.u.uFirst.value = 1; for (const m of this.mips) { this.down.u.tSrc.value = s.texture; this.down.render(r, m); s = m; this.down.u.uFirst.value = 0; } for (let i = this.mips.length - 1; i > 0; i--) { this.up.u.tSrc.value = this.mips[i].texture; this.up.u.uK.value = .85; this.up.render(r, this.mips[i - 1]); }
    this.final.u.tSrc.value = this.c.texture; this.final.u.tBloom.value = this.mips[0].texture; this.final.render(r, out || null); r.autoClear = ac;
  }
}
export { quad, LINZ };
