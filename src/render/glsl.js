// Shared shader code: terrain lookups, shadows, sky and one lighting model for everything.
import { SIZE, GRID, WORLD_R, WIND, SUN } from '../sim/config.js';
const f = (x) => { const s = String(+x.toFixed(6)); return /[.e]/.test(s) ? s : s + '.0'; };
export const CONSTS = `
#define SIZE ${f(SIZE)}
#define GRID ${f(GRID)}
#define WORLD_R ${f(WORLD_R)}
const vec2 WIND=vec2(${f(WIND.x)},${f(WIND.z)});
const vec3 SUN=vec3(${f(SUN.x)},${f(SUN.y)},${f(SUN.z)});
const vec3 SUNC=vec3(6.2,4.05,2.25);
`;
export const COMMON = `
precision highp float;precision highp int;precision highp sampler2D;precision highp sampler3D;precision highp sampler2DArray;precision highp sampler2DShadow;
${CONSTS}
uniform float uTime;uniform vec3 uCam;
uniform sampler2D tHeight;   // R height, G sun shadow plane (full float, fetched)
uniform sampler2D tNormal;   // RG terrain slope (half float, filtered)
uniform sampler2D tDeform;   // R trough, G berm, B churn, A body contact
uniform sampler2D tGlow;     // RGB coloured light near the ground
uniform sampler2D tNoise;    // R value noise, GB gradient, A second noise
vec2 HS(vec2 xz){vec2 p=clamp((xz+SIZE*.5)/SIZE*GRID-.5,vec2(0.),vec2(GRID-1.001));ivec2 i=ivec2(p);vec2 q=p-vec2(i);
 vec2 a=texelFetch(tHeight,i,0).rg,b=texelFetch(tHeight,i+ivec2(1,0),0).rg,c=texelFetch(tHeight,i+ivec2(0,1),0).rg,d=texelFetch(tHeight,i+ivec2(1,1),0).rg;return mix(mix(a,b,q.x),mix(c,d,q.x),q.y);}
vec2 dUV(vec2 xz){return xz/2048.+.5;}
float dentY(vec4 d){return d.g*(1.-smoothstep(.0,.9,d.r/(d.g+.35)))-d.r;}
uniform vec4 uWave[4]; // x,z,radius,height
uniform vec4 uMound[3];  // the same for something long moving underneath: its back breaks the surface in three places. Unused unless a mode sets it
float waveY(vec2 p){float h=0.;for(int i=0;i<4;i++){vec4 w=uWave[i];if(w.w==0.)continue;float d=(distance(p,w.xy)-w.z)/5.5;h+=w.w*exp(-d*d)*(1.+.3*sin(d*3.));}if(uMound[0].w>.01){float m=0.;for(int i=0;i<3;i++){vec4 w=uMound[i];vec2 q=p-w.xy;m=max(m,w.w*exp(-dot(q,q)/(w.z*w.z)));}h+=m*(1.+.16*sin(p.x*.9+uTime*7.)*sin(p.y*.8-uTime*6.));}return h;}
float hash1(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec3 hash3(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yxz+33.33);return fract((q.xxy+q.yzz)*q.zyx);}
float hg(float c,float g){float k=1.+g*g-2.*g*c;return (1.-g*g)/(12.566*k*sqrt(k));}
`;
export const SKY = `
vec3 skyBase(vec3 d){float y=max(d.y,0.);float s=max(dot(d,SUN),0.);
 vec3 zen=vec3(.050,.205,.40),mid=vec3(.265,.47,.56),hor=vec3(1.08,.72,.46);
 vec3 c=mix(hor,mid,smoothstep(.0,.17,y));c=mix(c,zen,smoothstep(.08,.62,y));
 float az=dot(normalize(d.xz+1e-5),normalize(SUN.xz))*.5+.5;c*=mix(vec3(.62,.68,.86),vec3(1.12,1.02,.92),az);
 c+=vec3(1.5,.78,.32)*pow(s,7.)*.32+vec3(2.6,1.6,.8)*pow(s,60.)*.45;return c;}
vec3 fogCol(vec3 d){d.y=max(d.y,.0)*.6+.015;return skyBase(normalize(d))*vec3(.93,.90,.86);}
`;
export const LIGHT = `
uniform sampler2DShadow tSh0;uniform sampler2DShadow tSh1;uniform mat4 uSh0;uniform mat4 uSh1;uniform float uShOn;
float pcf(sampler2DShadow t,vec3 c,float r,float rot){float s=0.;float a=rot*6.283;mat2 m=mat2(cos(a),-sin(a),sin(a),cos(a));
 const vec2 P[8]=vec2[8](vec2(-.33,-.94),vec2(.94,-.31),vec2(-.89,.20),vec2(.27,.38),vec2(-.31,.93),vec2(-.42,-.27),vec2(.35,-.77),vec2(.78,.55));
 for(int i=0;i<8;i++)s+=textureLod(t,vec3(c.xy+m*P[i]*r,c.z),0.);return s*.125;}
float sunVis(vec3 p,vec3 n,float plane){float v=smoothstep(-.35,.55,p.y-plane);if(uShOn<.5||v<=0.)return v;
 float rot=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
 vec3 q=(uSh0*vec4(p+n*.06,1.)).xyz;vec3 e=abs(q-.5);
 if(max(e.x,max(e.y,e.z))<.485)return min(v,pcf(tSh0,vec3(q.xy,q.z-.0006),1.7/2048.,rot));
 q=(uSh1*vec4(p+n*.25,1.)).xyz;e=abs(q-.5);float k=max(e.x,max(e.y,e.z));
 if(k<.5)v=min(v,mix(pcf(tSh1,vec3(q.xy,q.z-.0008),1.4/2048.,rot),1.,smoothstep(.44,.5,k)));return v;}
vec3 ambient(vec3 n){float u=n.y*.5+.5;vec3 sky=vec3(.40,.50,.62)*1.02,gnd=vec3(.62,.36,.20)*.62;float side=dot(normalize(n.xz+1e-4),normalize(SUN.xz))*length(n.xz);return mix(gnd,sky,u)+vec3(.55,.33,.18)*max(side,0.)*.55;}
float ggx(float nh,float r){float a=r*r,d=nh*nh*(a*a-1.)+1.;return a*a/(3.1416*d*d);}
// one surface model: diffuse with wrap/translucency, GGX highlight, sky reflection
vec3 lit(vec3 alb,float rough,vec3 f0,float ao,vec3 sss,vec3 p,vec3 n,vec3 gn,vec3 v,float vis){
 float nl=dot(n,SUN),nv=max(dot(n,v),.02);vec3 h=normalize(SUN+v);float nh=max(dot(n,h),0.),vh=max(dot(v,h),0.);
 vec3 dif=alb*(max(nl,0.)*.3183)+sss*alb*.3183*(smoothstep(-.6,.9,nl)*.55+pow(max(dot(-v,SUN),0.),3.)*.7);
 float k=(rough+1.)*(rough+1.)*.125;float g=1./((nv*(1.-k)+k)*(max(nl,0.)*(1.-k)+k)+1e-3);vec3 F=f0+(1.-f0)*pow(max(1.-vh,0.),5.);
 vec3 spec=F*ggx(nh,max(rough,.08))*g*.25*max(nl,0.);
 vec3 r=reflect(-v,n);vec3 env=mix(skyBase(normalize(vec3(r.x,abs(r.y)+.02,r.z))),ambient(n),clamp(rough*1.25,0.,1.));env=mix(vec3(.42,.25,.14),env,smoothstep(-.35,.15,r.y));
 vec3 Fr=f0+(max(vec3(1.-rough),f0)-f0)*pow(max(1.-nv,0.),5.);
 return (dif+spec)*SUNC*vis+alb*ambient(n)*ao*.62+Fr*env*ao*mix(.55,1.,vis)*.7;}
`;
// Bends geometry along a worm's spine texture. Row pairs: [pos, radius] and [up, glow].
export const SPINE_GLSL = `
uniform sampler2D tSpine;uniform float uStep;
struct Fr{vec3 p,r,u,t;float rad,glow;};
Fr spine(float s,int row){float x=clamp(s/uStep,-1.5,318.);float fi=clamp(floor(x),0.,316.);int i=int(fi);float t=x-fi;
 vec4 a=texelFetch(tSpine,ivec2(max(i-1,0),row*2),0),b=texelFetch(tSpine,ivec2(i,row*2),0),c=texelFetch(tSpine,ivec2(i+1,row*2),0),d=texelFetch(tSpine,ivec2(i+2,row*2),0);
 if(i==0)a.xyz=2.*b.xyz-c.xyz;
 float tt=clamp(t,0.,1.),t2=tt*tt,t3=t2*tt;Fr f;
 f.p=.5*(2.*b.xyz+(c.xyz-a.xyz)*tt+(2.*a.xyz-5.*b.xyz+4.*c.xyz-d.xyz)*t2+(3.*b.xyz-a.xyz-3.*c.xyz+d.xyz)*t3);
 vec3 dv=.5*((c.xyz-a.xyz)+2.*(2.*a.xyz-5.*b.xyz+4.*c.xyz-d.xyz)*tt+3.*(3.*b.xyz-a.xyz-3.*c.xyz+d.xyz)*t2);
 f.p+=dv*(t-tt);f.t=-normalize(dv+vec3(0.,1e-6,0.));
 vec4 ua=texelFetch(tSpine,ivec2(i,row*2+1),0),ub=texelFetch(tSpine,ivec2(i+1,row*2+1),0);vec3 u=mix(ua.xyz,ub.xyz,tt);
 f.u=normalize(u-f.t*dot(u,f.t));f.r=cross(f.u,f.t);f.rad=mix(b.w,c.w,tt);f.glow=mix(ua.w,ub.w,tt);return f;}
`;
