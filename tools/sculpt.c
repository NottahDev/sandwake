// DUNERIDER model sculptor: original creatures, riders and props defined as signed
// distance fields, meshed with surface nets. Writes raw meshes for bake-models.mjs.
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <pthread.h>
typedef struct{float x,y,z;}v3;
#define V(a,b,c) ((v3){(a),(b),(c)})
static inline v3 add(v3 a,v3 b){return V(a.x+b.x,a.y+b.y,a.z+b.z);}
static inline v3 sub(v3 a,v3 b){return V(a.x-b.x,a.y-b.y,a.z-b.z);}
static inline v3 mul(v3 a,float s){return V(a.x*s,a.y*s,a.z*s);}
static inline float dot(v3 a,v3 b){return a.x*b.x+a.y*b.y+a.z*b.z;}
static inline float len(v3 a){return sqrtf(dot(a,a));}
static inline v3 nrm(v3 a){float l=len(a);return l>1e-9f?mul(a,1/l):V(0,1,0);}
static inline float cl(float x,float a,float b){return x<a?a:x>b?b:x;}
static inline float mixf(float a,float b,float t){return a+(b-a)*t;}
static inline float ss(float a,float b,float x){float t=cl((x-a)/(b-a),0,1);return t*t*(3-2*t);}
static inline float smin(float a,float b,float k){float h=cl(.5f+.5f*(b-a)/k,0,1);return mixf(b,a,h)-k*h*(1-h);}
static inline float smax(float a,float b,float k){return -smin(-a,-b,k);}
static inline float fr(float x){return x-floorf(x);}
static inline unsigned h3(int x,int y,int z){unsigned h=(unsigned)x*374761393u+(unsigned)y*668265263u+(unsigned)z*2147483647u*3u+(unsigned)z*1274126177u;h=(h^(h>>13))*1274126177u;return h^(h>>16);}
static inline float hf(int x,int y,int z){return (h3(x,y,z)&0xffffff)/(float)0xffffff;}
static float vn(v3 p){int xi=(int)floorf(p.x),yi=(int)floorf(p.y),zi=(int)floorf(p.z);float x=p.x-xi,y=p.y-yi,z=p.z-zi;x=x*x*(3-2*x);y=y*y*(3-2*y);z=z*z*(3-2*z);
 float a=mixf(mixf(hf(xi,yi,zi),hf(xi+1,yi,zi),x),mixf(hf(xi,yi+1,zi),hf(xi+1,yi+1,zi),x),y);
 float b=mixf(mixf(hf(xi,yi,zi+1),hf(xi+1,yi,zi+1),x),mixf(hf(xi,yi+1,zi+1),hf(xi+1,yi+1,zi+1),x),y);return mixf(a,b,z)*2-1;}
static float fbm(v3 p,int o){float s=0,a=.5f;for(int i=0;i<o;i++){s+=a*vn(p);p=add(mul(p,2.03f),V(17.1f,3.7f,9.2f));a*=.5f;}return s;}
static float sph(v3 p,float r){return len(p)-r;}
static float ell(v3 p,v3 r){v3 q=V(p.x/r.x,p.y/r.y,p.z/r.z);float k0=len(q);v3 g=V(q.x/r.x,q.y/r.y,q.z/r.z);float k1=len(g);return k1>1e-6f?k0*(k0-1)/k1:-fminf(r.x,fminf(r.y,r.z));}
static float box(v3 p,v3 b,float r){v3 q=V(fabsf(p.x)-b.x+r,fabsf(p.y)-b.y+r,fabsf(p.z)-b.z+r);return len(V(fmaxf(q.x,0),fmaxf(q.y,0),fmaxf(q.z,0)))+fminf(fmaxf(q.x,fmaxf(q.y,q.z)),0)-r;}
static float cap(v3 p,v3 a,v3 b,float ra,float rb){v3 pa=sub(p,a),ba=sub(b,a);float h=cl(dot(pa,ba)/dot(ba,ba),0,1);return len(sub(pa,mul(ba,h)))-mixf(ra,rb,h);}
static v3 rotx(v3 p,float a){float c=cosf(a),s=sinf(a);return V(p.x,c*p.y-s*p.z,s*p.y+c*p.z);}
static v3 roty(v3 p,float a){float c=cosf(a),s=sinf(a);return V(c*p.x+s*p.z,p.y,-s*p.x+c*p.z);}
static v3 rotz(v3 p,float a){float c=cosf(a),s=sinf(a);return V(c*p.x-s*p.y,s*p.x+c*p.y,p.z);}
// bezier horn/blade sampled as a chain; flat squashes thickness along f
static float horn(v3 p,v3 a,v3 b,v3 c,float r0,float r1,int n,float *tt){float d=1e9,bt=0;v3 q=a;for(int i=1;i<=n;i++){float t=i/(float)n,u=1-t;v3 w=add(add(mul(a,u*u),mul(b,2*u*t)),mul(c,t*t));float t0=(i-1)/(float)n;v3 pa=sub(p,q),ba=sub(w,q);float h=cl(dot(pa,ba)/dot(ba,ba),0,1);float tm=mixf(t0,t,h);float e=len(sub(pa,mul(ba,h)))-mixf(r0,r1,powf(tm,.8f));if(e<d){d=e;bt=tm;}q=w;}if(tt)*tt=bt;return d;}
// materials: 0 plate, 1 hide, 2 glow, 3 cloth, 4 leather, 5 metal, 6 glass, 7 rock, 8 bone
typedef struct{float d;int m;}R;
static inline R un(R a,float d,int m){return d<a.d?(R){d,m}:a;}

// ---- worm body segment. +z is toward the head, unit radius ----
#define SEG 0.92f
static R seg(v3 p){
  float rho=sqrtf(p.x*p.x+p.y*p.y),th=atan2f(p.x,p.y),ath=fabsf(th),sg=p.x<0?-1:1;
  float z=p.z/SEG;
  // leathery core with annular folds
  float fold=.022f*cosf(z*6.2831f*3)+.014f*cosf(z*6.2831f*7+ath*2);
  float belly=ss(1.7f,2.9f,ath);
  float rc=.865f+fold*(1-.4f*belly)-.05f*belly+.02f*fbm(mul(p,5),3);
  R r={fmaxf(rho-rc,fabsf(p.z-SEG*.5f)-SEG*.62f)*.9f,1};
  // overlapping plates: tucked at the front, flared at the rear
  float ew=.018f*vn(V(th*7,0,3))+.03f*sinf(ath*9);
  float t=cl((p.z+.16f)/(SEG*1.12f+.16f),0,1);
  float rp=mixf(1.045f,.885f,powf(t,.75f));
  float lip=.028f*expf(-powf((p.z+.10f)/.055f,2));
  float zc=SEG*.45f,zh=SEG*.53f+.07f;
  float c[4]={0,.80f,1.50f,2.45f},w[4]={.325f,.325f,.235f,.55f};
  for(int i=0;i<4;i++){
    float dth=i==0?th:(ath-c[i]);
    if(i==3)dth=ath-2.45f;
    float arc=dth*rho;
    float rr=rp+lip,thick=.045f;
    if(i==0){rr+=.085f*expf(-powf(th/.10f,2))*(1.15f-t)+.03f*(1-fabsf(dth)/.36f);}
    if(i==1){rr+=.02f*cosf(dth/.36f*1.57f)+.045f*expf(-(powf((dth-.02f)/.085f,2)+powf((p.z-.10f)/.10f,2)));}
    if(i==2){rr+=.012f*cosf(dth/.27f*1.57f);}
    if(i==3){rr=mixf(.94f,.86f,t)+lip*.4f;thick=.03f;}
    rr+=.010f*fbm(V(p.x*9,p.y*9,p.z*4),3);
    float zoff=ew+(i==0?-.10f*(1-fabsf(dth)/.36f):0)+(i==1?.02f:0);
    float qx=fabsf(arc)-w[i]*rr+.05f+.012f*vn(V(p.z*11,i*7,1)),qy=fabsf(rho-rr)-thick+.03f,qz=fabsf(p.z-zc-zoff)-zh+.05f;
    float d=sqrtf(powf(fmaxf(qx,0),2)+powf(fmaxf(qy,0),2)+powf(fmaxf(qz,0),2))+fminf(fmaxf(qx,fmaxf(qy,qz)),0)-.03f;
    // growth ridges and chips
    d+=.0055f*sinf(p.z*46+3*vn(V(th*3,p.z*2,i)))*ss(.0f,.2f,t);
    d+=fmaxf(0,fbm(V(p.x*7+i*5,p.y*7,p.z*7),3)-.22f)*.09f;
    r=un(r,d*.8f,0);
  }
  // keel spine, swept back
  {float tt;float d=horn(p,V(0,1.0f,.30f),V(0,1.16f,.10f),V(0,1.24f,-.20f),.075f,.012f,6,&tt);v3 q=p;q.x*=1.9f;float d2=horn(q,V(0,1.0f,.34f),V(0,1.2f,.12f),V(0,1.27f,-.24f),.13f,.014f,6,&tt)*.55f;d=fminf(d,d2);r=(d<r.d+.05f)?(R){smin(r.d,d,.05f),0}:r;}
  // glow pits in the flank plates
  {v3 q=V(fabsf(p.x),p.y,p.z);float a=1.50f;v3 o=V(sinf(a)*1.0f,cosf(a)*1.0f,.34f);v3 e=sub(q,o);float rim=sqrtf(powf(len(V(e.y,0,e.z))-.085f,2)+powf(e.x-.015f,2))-.024f;
   r=(rim<r.d+.03f)?(R){smin(r.d,rim,.03f),0}:r;
   float hole=len(V(e.x*.9f,e.y,e.z))-.075f; if(-hole>r.d-.0f){r.d=smax(r.d,-hole,.02f);}
   float g=ell(sub(e,V(-.045f,0,0)),V(.045f,.066f,.066f)); r=un(r,g,2);}
  // sculling paddle, jointed blade that rows through the sand
  {v3 q=V(fabsf(p.x),p.y,p.z);v3 a=V(.80f,-.36f,.42f),b=V(1.12f,-.40f,.34f),c2=V(1.40f,-.62f,.02f);
   float tt;float arm=horn(q,a,b,c2,.105f,.03f,7,&tt);
   v3 k=sub(q,V(1.22f,-.50f,.14f));k=rotz(k,.45f);k=roty(k,.55f);float bl=ell(k,V(.30f,.032f,.17f))+.008f*sinf(k.x*40);
   float d=smin(arm,bl*.8f,.05f);
   r=(d<r.d+.05f)?(R){smin(r.d,d,.05f),d<r.d?(bl<arm?0:1):r.m}:r;}
  return r;
}
// ---- mandible, pivot at origin, reaches along +z, curls toward -y (axis of the mouth) ----
static R mand(v3 p){
  float tt;v3 q=p;q.x*=1.45f;
  float d=horn(q,V(0,0,-.10f),V(0,.34f,.55f),V(0,-.40f,1.22f),.20f,.016f,12,&tt)*.72f;
  // inner cutting ridge with serration
  float e=horn(V(p.x*3.4f,p.y+.085f,p.z),V(0,0,.12f),V(0,.28f,.55f),V(0,-.36f,1.14f),.12f,.02f,10,0)*.32f;
  e+=.018f*fabsf(sinf(p.z*17))*ss(.2f,.4f,p.z)+.20f*ss(.80f,1.05f,p.z);
  d=smin(d,e,.04f);
  d+=.006f*sinf(p.z*38+2*vn(mul(p,4)))+.012f*fbm(mul(p,7),3)*ss(1.15f,.7f,p.z);
  R r={d*.85f,8};
  float kn=sph(V(p.x*.9f,p.y,p.z+.04f),.225f)+.012f*fbm(mul(p,9),3);
  if(kn<r.d+.04f)r=(R){smin(r.d,kn,.05f),kn<r.d?1:8};
  float cuff=ell(sub(p,V(0,.10f,.12f)),V(.20f,.13f,.24f))+.01f*fbm(mul(p,8),3);
  if(cuff<r.d+.03f)r=(R){smin(r.d,cuff,.03f),cuff<r.d?0:r.m};
  return r;
}
// ---- skull shield. base at z=0, tip near z=2.1, unit radius ----
static R skull(v3 p){
  v3 a=V(fabsf(p.x),p.y,p.z);
  float n1=fbm(mul(p,4.5f),4),n2=fbm(mul(p,11),3);
  // neck + cranium hide
  float neck=cap(p,V(0,-.02f,-.35f),V(0,-.02f,.5f),.84f,.80f)+.02f*cosf(p.z*22)*(1-ss(.2f,.8f,p.z));
  float cran=ell(sub(p,V(0,-.04f,.85f)),V(.84f,.70f,1.0f));
  R r={smin(neck,cran,.15f)+.018f*n1,1};
  // top shield: broad arrowhead plate, vaulted
  {float w=mixf(1.10f,.40f,ss(.15f,2.0f,p.z))*mixf(.86f,1,ss(-.35f,.35f,p.z));
   float vault=.80f-.30f*(a.x*a.x)-.10f*powf(cl(p.z-.7f,0,3),1.6f)+.05f*ss(.1f,-.4f,p.z);
   float qx=a.x-w,qy=fabsf(p.y-vault)-.055f,qz=fabsf(p.z-.82f)-1.13f;
   float d=len(V(fmaxf(qx+.05f,0),fmaxf(qy+.03f,0),fmaxf(qz+.05f,0)))+fminf(fmaxf(qx+.05f,fmaxf(qy+.03f,qz+.05f)),0)-.045f;
   d-=.10f*expf(-powf(p.x/.10f,2))*ss(2.0f,1.2f,p.z)*(.65f+.35f*sinf(p.z*11));
   d-=.055f*expf(-powf((a.x-.50f+.12f*p.z)/.07f,2))*ss(1.9f,1.0f,p.z);
   d+=.007f*sinf(p.z*30+a.x*14+4*n1)+.014f*n2+fmaxf(0,n1-.18f)*.10f;
   r=un(r,d*.72f,0);}
  // cheek plates
  for(int i=0;i<3;i++){float z0=.25f+i*.46f;v3 q=sub(a,V(.80f-.09f*i,.10f-.05f*i,z0));q=roty(q,-.18f-.12f*i);q=rotz(q,.12f);
   float d=box(q,V(.055f,.34f-.05f*i,.30f),.05f)+.006f*sinf(q.z*44)+.012f*n2;d=d-.03f*expf(-powf((q.z+.24f)/.05f,2));r=un(r,d*.8f,0);}
  // heat pits
  for(int i=0;i<4;i++){v3 o=V(.905f-.095f*i,.07f-.03f*i+.02f*(i&1),.30f+i*.35f);v3 e=sub(a,o);float s=.066f-.006f*i;
   float rim=sqrtf(powf(sqrtf(e.y*e.y+e.z*e.z)-s,2)+e.x*e.x)-.022f;if(rim<r.d+.03f)r=(R){smin(r.d,rim,.03f),0};
   r.d=smax(r.d,-(len(e)-s*.9f),.015f);r=un(r,ell(sub(e,V(-.03f,0,0)),V(.035f,s*.75f,s*.75f)),2);}
  // lower jaw keel
  {float d=ell(sub(p,V(0,-.52f,1.0f)),V(.46f,.26f,.95f))+.02f*n1;d+=.01f*sinf(p.z*26);if(d<r.d+.06f)r=(R){smin(r.d,d,.06f),d<r.d?0:r.m};}
  r.d=fmaxf(r.d,-p.z-.42f);
  // crown horns swept back, where the reins tie on
  {float tt;float d=horn(a,V(.72f,.52f,.55f),V(1.22f,.86f,.25f),V(1.34f,1.10f,-.62f),.17f,.022f,12,&tt);d+=.012f*sinf(tt*52)*(1-tt)+.01f*n2;if(d<r.d+.08f)r=(R){smin(r.d,d*.9f,.08f),d<r.d?8:r.m};
   float d2=horn(a,V(.36f,.66f,1.15f),V(.56f,.98f,1.0f),V(.60f,1.10f,.55f),.10f,.016f,8,&tt);d2+=.008f*sinf(tt*40);if(d2<r.d+.05f)r=(R){smin(r.d,d2*.9f,.05f),d2<r.d?8:r.m};
   float d3=horn(a,V(.78f,-.25f,.55f),V(1.10f,-.36f,.42f),V(1.16f,-.40f,-.10f),.12f,.018f,8,&tt);if(d3<r.d+.05f)r=(R){smin(r.d,d3*.9f,.05f),d3<r.d?8:r.m};}
  // gullet: tall slot mouth with pleated gill curtains
  {v3 q=V(p.x,p.y+.10f,p.z);float cut=cap(V(q.x*1.25f,q.y,q.z),V(0,0,.9f),V(0,-.02f,2.6f),.26f,.50f)*.8f;float pl=.035f*sinf(atan2f(q.x,q.y)*14+q.z*3);
   if(-cut>r.d-.0f)r=(R){smax(r.d,-(cut+pl*.6f),.03f),1};else r.d=smax(r.d,-cut,.03f);
   // heavy folded lips
   {float an=atan2f(q.x,q.y);float rr=.44f+.03f*cosf(an*2);float zl=1.66f-.10f*fabsf(cosf(an));float th=.115f+.030f*sinf(an*9+1.f)+.02f*n1;
    float lp=sqrtf(powf(sqrtf(q.x*q.x*1.25f+q.y*q.y)-rr,2)+powf((p.z-zl)*.85f,2))-th;if(lp<r.d+.09f){int hid=lp<r.d;r.d=smin(r.d,lp,.09f);if(hid)r.m=1;}
    float lp2=sqrtf(powf(sqrtf(q.x*q.x*1.25f+q.y*q.y)-rr-.15f,2)+powf((p.z-zl+.17f)*.8f,2))-th*.8f;if(lp2<r.d+.06f){int hid=lp2<r.d;r.d=smin(r.d,lp2,.06f);if(hid&&r.m!=0)r.m=1;}}
   if(cut<.045f&&p.z>.7f&&r.m!=0&&cut>-.3f)r.m=9;}
  return r;
}
static R tail(v3 p){ // extends from z=0.3 to z=-1.7
  float z=-p.z;float w=mixf(.92f,.10f,powf(cl(z/1.6f,0,1),.8f));v3 q=V(p.x/1.0f,p.y*1.15f,p.z);
  float rho=sqrtf(q.x*q.x+q.y*q.y);float saw=.10f*(1-fr(z*3.4f))*(1-z*.4f);
  float d=fmaxf(rho-w-saw*w,fmaxf(-z-.35f,z-1.6f))*.62f+.012f*fbm(mul(p,8),3);
  R r={d,0};float tt;v3 a=V(fabsf(p.x),p.y,p.z);
  float h=horn(a,V(.10f,0,-1.2f),V(.34f,.10f,-1.7f),V(.20f,.34f,-2.3f),.10f,.012f,9,&tt);if(h<r.d+.05f)r=(R){smin(r.d,h,.05f),h<r.d?8:0};
  h=horn(p,V(0,.35f,-.7f),V(0,.75f,-1.1f),V(0,.86f,-1.7f),.10f,.012f,9,&tt);if(h<r.d+.05f)r=(R){smin(r.d,h,.05f),h<r.d?8:0};
  return r;}
// ---- rider parts (metres). limbs hang along -y from the joint ----
static float wraps(v3 p,float f,float a){return a*fabsf(sinf(p.y*f+atan2f(p.x,p.z)*1.0f+1.3f*vn(mul(p,9))));}
static R torso(v3 p){v3 a=V(fabsf(p.x),p.y,p.z);
  float ch=ell(sub(p,V(0,.40f,.0f)),V(.225f,.24f,.155f)),wa=ell(sub(p,V(0,.10f,0)),V(.165f,.22f,.13f)),hi=ell(sub(p,V(0,-.04f,0)),V(.19f,.14f,.15f));
  float d=smin(smin(ch,wa,.10f),hi,.08f);d+=.010f*fbm(mul(p,14),3)-wraps(p,46,.006f);R r={d,3};
  float neck=cap(p,V(0,.52f,0),V(0,.68f,.01f),.095f,.082f)-.012f*fabsf(sinf(p.y*60));if(neck<r.d+.04f)r=(R){smin(r.d,neck,.04f),3};
  // layered collar
  float co=sqrtf(powf(sqrtf(p.x*p.x*.8f+p.z*p.z)-.13f,2)+powf(p.y-.585f+.25f*p.z,2))-.045f+.008f*sinf(atan2f(p.x,p.z)*17);r=un(r,co,3);
  // chest harness and belt
  {v3 q=p;float s=fabsf(q.x*.80f+(q.y-.33f)*.6f)-.032f;float st=fmaxf(fabsf(d)-.018f,s);r=un(r,st,4);s=fabsf(-q.x*.80f+(q.y-.33f)*.6f)-.026f;st=fmaxf(fabsf(d)-.014f,s);r=un(r,st,4);
   float b=fmaxf(fabsf(d)-.024f,fabsf(p.y-.02f)-.042f);r=un(r,b,4);r=un(r,box(sub(p,V(0,.02f,.175f)),V(.05f,.045f,.018f),.01f),5);
   r=un(r,sph(sub(p,V(0,.335f,.165f)),.036f),5);
   r=un(r,box(sub(a,V(.165f,-.05f,.09f)),V(.055f,.075f,.045f),.02f),4);}
  // shell pauldrons
  for(int i=0;i<2;i++){float e=ell(sub(a,V(.245f+.02f*i,.525f-.05f*i,0)),V(.115f,.075f-.01f*i,.135f));e=fabsf(e)-.011f;e=fmaxf(e,-(p.y-.475f+.05f*i));r=un(r,e,i?4:0);}
  // canteen pack
  {float k=cap(p,V(-.09f,.30f,-.185f),V(.09f,.30f,-.185f),.075f,.075f);k=fminf(k,cap(p,V(-.09f,.16f,-.17f),V(.09f,.16f,-.17f),.06f,.06f));r=un(r,k,4);}
  // skirt panels
  {float w=.20f+.10f*ss(-.02f,-.34f,p.y);float rr=sqrtf(p.x*p.x*.85f+p.z*p.z*1.25f);float sk=fmaxf(fabsf(rr-w-.012f*sinf(atan2f(p.x,p.z)*11))-.011f,fmaxf(p.y-.0f,-p.y-.30f));sk=fmaxf(sk,.055f-fabsf(p.x)*(p.z>0?1:9));r=un(r,sk*.8f,3);}
  return r;}
static R rhead(v3 p){ // neck at origin
  v3 c=sub(p,V(0,.155f,.015f));float d=ell(c,V(.105f,.135f,.125f));d=d-.012f+.007f*sinf(p.y*70+p.x*18+2*vn(mul(p,10)));R r={d,3};
  // hood
  float h=ell(sub(p,V(0,.175f,-.022f)),V(.155f,.178f,.172f));float sh=fabsf(h)-.012f;float op=ell(sub(p,V(0,.145f,.165f)),V(.105f,.135f,.12f));sh=smax(sh,-op,.015f);sh+=.006f*sinf(atan2f(p.x,p.y-.17f)*13);sh=fmaxf(sh,-(p.y+.015f+p.z*.2f));r=un(r,sh,3);
  float tt;float pk=horn(p,V(0,.30f,-.08f),V(0,.33f,-.20f),V(0,.22f,-.30f),.07f,.018f,7,&tt);if(pk<r.d+.05f)r=(R){smin(r.d,pk,.05f),3};
  // goggles: one wide split visor
  {v3 q=V(fabsf(p.x)-.044f,p.y-.182f,p.z-.128f);q=roty(q,-.35f);float g=ell(q,V(.046f,.034f,.028f));float fr_=fabsf(ell(q,V(.052f,.040f,.034f)))-.006f;fr_=fmaxf(fr_,-q.z-.012f);r=un(r,g,6);r=un(r,fr_,5);
   float st=fmaxf(fabsf(ell(c,V(.121f,.151f,.141f)))-.007f,fabsf(p.y-.182f)-.014f);r=un(r,st,4);}
  // breather
  {v3 q=sub(p,V(0,.085f,.135f));r=un(r,ell(q,V(.048f,.034f,.036f)),5);v3 a=V(fabsf(q.x)-.052f,q.y+.004f,q.z+.012f);r=un(r,cap(a,V(0,0,-.012f),V(.012f,0,.02f),.022f,.019f),5);}
  return r;}
static R uarm(v3 p){float d=cap(p,V(0,0,0),V(0,-.30f,0),.082f,.058f)-wraps(p,52,.007f)+.006f*fbm(mul(p,18),2);R r={d,3};r=un(r,fmaxf(fabsf(d)-.012f,fabsf(p.y+.17f)-.018f),4);return r;}
static R farm(v3 p){float d=cap(p,V(0,0,0),V(0,-.25f,0),.060f,.042f)-wraps(p,64,.005f);R r={d,3};
  float b=fmaxf(fabsf(cap(p,V(0,-.06f,0),V(0,-.23f,0),.066f,.052f))-.010f,fmaxf(p.y+.06f,-p.y-.225f));b=fmaxf(b,-p.z-.035f);r=un(r,b,0);
  float h=ell(sub(p,V(0,-.305f,.008f)),V(.042f,.055f,.048f));h=smin(h,cap(p,V(.03f,-.29f,.02f),V(.01f,-.325f,.055f),.017f,.015f),.02f);for(int i=0;i<4;i++)h=smin(h,cap(p,V(-.026f+.017f*i,-.335f,-.012f),V(-.026f+.017f*i,-.33f,.045f),.013f,.012f),.006f);r=un(r,h,4);return r;}
static R thigh(v3 p){float d=cap(p,V(0,0,0),V(0,-.42f,0),.115f,.078f)+.012f*fbm(mul(p,10),3)+.007f*sinf(p.y*38+p.x*20);R r={d,3};r=un(r,fmaxf(fabsf(d)-.012f,fabsf(p.y+.16f)-.02f),4);
  r=un(r,fmaxf(fabsf(ell(sub(p,V(0,-.41f,.035f)),V(.082f,.09f,.075f)))-.01f,-p.z-.01f),0);return r;}
static R shin(v3 p){float d=cap(p,V(0,0,0),V(0,-.40f,0),.078f,.055f)-wraps(p,48,.007f);R r={d,3};
  float b=cap(p,V(0,-.20f,0),V(0,-.42f,0),.076f,.062f);b=smin(b,cap(p,V(0,-.445f,-.03f),V(0,-.455f,.135f),.052f,.045f),.03f);r=un(r,b,4);r=un(r,box(sub(p,V(0,-.492f,.05f)),V(.055f,.018f,.135f),.014f),4);
  r=un(r,fmaxf(fabsf(b)-.010f,fabsf(p.y+.27f)-.014f),5);r=un(r,fmaxf(fabsf(cap(p,V(0,-.05f,.012f),V(0,-.24f,.012f),.088f,.074f))-.009f,fmaxf(.03f-p.z,fabsf(p.y+.14f)-.11f)),0);return r;}
// ---- saddle platform; y=0 is the worm's back, metres ----
static R saddle(v3 p){v3 a=V(fabsf(p.x),p.y,p.z);
  float y0=-.10f-.20f*a.x*a.x;R r={fmaxf(box(sub(p,V(0,y0,-.1f)),V(1.05f,.07f,1.15f),.06f)+.012f*sinf(p.x*24)*sinf(p.z*20),-1e9f)*.8f,3};
  r=un(r,box(sub(p,V(0,.02f,-.05f)),V(.62f,.05f,.85f),.03f)+.004f*sinf(p.z*60),4);
  for(int i=0;i<3;i++)r=un(r,cap(p,V(-.95f,-.16f,-.75f+i*.68f),V(.95f,-.16f,-.75f+i*.68f),.04f,.04f)-0,5);
  r=un(r,cap(a,V(.60f,.07f,-.85f),V(.60f,.07f,.80f),.045f,.045f),8);
  // foot braces
  r=un(r,box(sub(a,V(.30f,.085f,.18f)),V(.14f,.03f,.22f),.02f),5);{v3 q=sub(a,V(.30f,.15f,.34f));float t=sqrtf(powf(sqrtf(q.x*q.x+q.y*q.y)-.13f,2)+q.z*q.z)-.02f;r=un(r,fmaxf(t,-q.y-.07f),5);}
  // prow horn and rail
  float tt;r=un(r,horn(p,V(0,.02f,.72f),V(0,.42f,.86f),V(0,.62f,.72f),.075f,.04f,8,&tt),8);
  r=un(r,cap(p,V(-.30f,.60f,.73f),V(.30f,.60f,.73f),.032f,.032f),5);
  r=un(r,cap(a,V(.55f,.05f,.72f),V(.28f,.60f,.73f),.028f,.028f),5);
  // panniers and bedroll
  {v3 q=sub(a,V(1.02f,-.24f,-.35f));q=rotz(q,-.35f);float b=box(q,V(.17f,.24f,.40f),.09f)+.012f*fbm(mul(p,8),3);r=un(r,b,4);r=un(r,fmaxf(fabsf(b)-.014f,fabsf(fabsf(q.z)-.2f)-.022f),5);
   float br=cap(p,V(-.5f,.17f,-.98f),V(.5f,.17f,-.98f),.17f,.17f)+.012f*sinf(p.x*40);r=un(r,br,3);r=un(r,fmaxf(fabsf(br)-.014f,fabsf(fabsf(p.x)-.28f)-.022f),4);}
  // pennant staff
  r=un(r,cap(p,V(.52f,.0f,-.86f),V(.60f,2.65f,-1.25f),.030f,.016f),8);
  return r;}
// ---- scenery ----
static float strata(v3 p,float f,float a){float y=p.y*f+.6f*fbm(mul(p,1.3f),2);float s=fr(y);return a*(ss(.0f,.18f,s)-ss(.78f,1,s));}
static R spire(v3 p,int k){float d;v3 q=add(p,mul(V(fbm(mul(p,1.7f),3),0,fbm(add(mul(p,1.7f),V(9,2,k*7)),3)),.28f));
  if(k==0){float r=mixf(.42f,.13f,ss(-.2f,1.75f,p.y))+.12f*ss(1.2f,1.6f,p.y)*ss(2.0f,1.7f,p.y);d=fmaxf(sqrtf(q.x*q.x+q.z*q.z*1.5f)-r,p.y-1.85f);d=smin(d,fmaxf(sqrtf(powf(q.x-.5f,2)+powf(q.z+.2f,2))-.24f+.09f*p.y,p.y-.9f),.12f);}
  else if(k==1){d=fmaxf(sqrtf(q.x*q.x*.55f+q.z*q.z*1.2f)-.62f+.16f*p.y,p.y-.85f-.12f*sinf(q.x*3));d=smin(d,fmaxf(sqrtf(powf(q.x+.72f,2)+q.z*q.z)-.30f+.1f*p.y,p.y-1.3f),.1f);}
  else {/* arch */ float R_=.85f;v3 u=V(q.x,p.y-.15f,q.z);d=sqrtf(powf(sqrtf(u.x*u.x+u.y*u.y*.8f)-R_,2)+u.z*u.z)-(.23f+.12f*ss(.4f,-.3f,p.y)+.05f*sinf(u.x*3));}
  d-=strata(p,k==2?9:8,.045f);d+=.05f*fbm(mul(p,6),4)+fabsf(vn(V(p.x*5,p.y*1.2f,p.z*5)))*.035f;d=fmaxf(d,-p.y-.45f);return (R){d*.6f,7};}
static R rib(v3 p){ // vertebra with one pair of ribs, spacing ~0.55 along z, ribs reach down to y=-1.9
  v3 a=V(fabsf(p.x),p.y,p.z);float d=ell(sub(p,V(0,0,0)),V(.20f,.17f,.21f));float tt;d=smin(d,horn(p,V(0,.1f,0),V(0,.40f,-.05f),V(0,.62f,-.22f),.09f,.03f,6,&tt),.06f);
  float r=horn(a,V(.12f,.02f,0),V(1.35f,.18f,-.05f),V(1.02f,-1.85f,-.28f),.085f,.030f,18,&tt);v3 q=a;q.z*=.62f;float r2=horn(q,V(.12f,.02f,0),V(1.35f,.18f,-.03f),V(1.02f,-1.85f,-.17f),.092f,.022f,18,&tt)*.7f;d=smin(d,fminf(r,r2),.06f);d+=.014f*fbm(mul(p,7),4);return (R){d*.85f,8};}
static R pylon(v3 p){ // race gate obelisk, 1 unit ~ 1m*scale, y from -.3..3
  float tw=.10f*p.y;v3 q=roty(p,tw);float w=mixf(.34f,.16f,ss(-.3f,2.9f,p.y));float d=box(sub(q,V(0,1.25f,0)),V(w,1.75f,w*.62f),.03f);
  float cap_=box(sub(q,V(0,2.78f,0)),V(.30f,.07f,.20f),.03f);d=smin(d,cap_,.05f);
  R r={d,7};float g=fr(q.y*1.35f);float slot=fmaxf(box(V(q.x,g-.5f,fabsf(q.z)-w*.62f),V(w*.45f*(.5f+.5f*fabsf(sinf(floorf(q.y*1.35f)*2.3f))),.06f,.05f),.01f),fabsf(q.y-1.25f)-1.05f);
  if(-slot>d-.0f){r.d=fmaxf(d,-slot);r.m=2;}float gl=fmaxf(slot,fmaxf(d+.028f,0)*1.0f-.0f);(void)gl;
  r.d+=.02f*fbm(mul(p,5),4)+fmaxf(0,fbm(mul(p,3.1f),3)-.2f)*.16f;r.d-=strata(p,3,.012f);
  for(int i=0;i<2;i++){float b=sqrtf(powf(len(V(q.x*.9f,0,q.z*1.5f))-w*1.12f,2)+powf(q.y-.55f-i*1.55f,2))-.03f;r=un(r,b*.8f,5);}
  r.d*=.75f;return r;}

// rubble: a lump cut by a handful of planes
static R chunk(v3 p,int k){float d=ell(p,V(1.f,.82f,.9f));for(int i=0;i<9;i++){v3 n=nrm(V(hf(i,k,1)*2-1,hf(i,k,2)*2-1,hf(i,k,3)*2-1));d=smax(d,dot(p,n)-(.44f+.34f*hf(i,k,4)),.04f);}d+=.07f*fbm(add(mul(p,3.2f),V(k*9,2,5)),4)+.022f*fbm(mul(p,11),3);d-=strata(add(p,V(0,k,0)),4,.03f);return (R){d*.7f,7};}
static R ch0(v3 p){return chunk(p,1);}static R ch1(v3 p){return chunk(p,2);}static R ch2(v3 p){return chunk(p,3);}
// sandpike: a low armoured hunter that swims just under the surface, blade-finned
static R pike(v3 p){v3 a=V(fabsf(p.x),p.y,p.z);float z=p.z,w=.34f*powf(cl(1-z*z/3.3f,0,1),.6f)*mixf(1,.62f,ss(.4f,1.7f,z));float rho=sqrtf(p.x*p.x*.75f+p.y*p.y*1.5f);float saw=fr(-z*2.6f)*.055f;float d=(fmaxf(rho-w-saw*(w>.05f),fabsf(z)-1.8f))*.6f;d+=.02f*fbm(mul(p,7),3);R r={d,0};
 v3 q=p;q.x*=3.2f;float tt;float f=horn(q,V(0,.1f,.55f),V(0,.75f,.15f),V(0,1.10f,-.75f),.34f,.03f,10,&tt)*.33f;f=fminf(f,horn(q,V(0,.1f,-.35f),V(0,.45f,-.7f),V(0,.62f,-1.25f),.22f,.02f,8,&tt)*.33f);if(f<r.d+.03f)r=(R){smin(r.d,f,.03f),f<r.d?2:0};
 v3 s=a;s.y*=2.6f;float g=horn(s,V(.2f,0,.5f),V(.75f,-.1f,.25f),V(.95f,-.2f,-.45f),.20f,.02f,8,&tt)*.4f;if(g<r.d+.03f)r=(R){smin(r.d,g,.03f),g<r.d?8:r.m};
 v3 j=V(a.x,p.y,p.z);float t1=horn(j,V(.10f,.0f,1.35f),V(.26f,.02f,1.75f),V(.05f,.0f,2.15f),.07f,.010f,8,&tt);if(t1<r.d+.03f)r=(R){smin(r.d,t1,.03f),t1<r.d?8:r.m};
 float e=sph(sub(a,V(.16f,.12f,1.15f)),.055f);r=un(r,e,2);return r;}

typedef struct{const char*n;R(*f)(v3);v3 lo,hi;float vx;}M;
static R sp0(v3 p){return spire(p,0);}static R sp1(v3 p){return spire(p,1);}static R sp2(v3 p){return spire(p,2);}
static M ms[]={
 {"segment",seg,{-1.62f,-1.05f,-.40f},{1.62f,1.42f,1.20f},.0185f},
 {"skull",skull,{-1.5f,-1.0f,-.70f},{1.5f,1.30f,2.15f},.0185f},
 {"mandible",mand,{-.34f,-.62f,-.34f},{.34f,.45f,1.32f},.0105f},
 {"tail",tail,{-1.15f,-1.0f,-2.45f},{1.15f,1.1f,.45f},.024f},
 {"torso",torso,{-.42f,-.36f,-.34f},{.42f,.74f,.34f},.0075f},
 {"rhead",rhead,{-.2f,-.09f,-.36f},{.2f,.40f,.22f},.0045f},
 {"uarm",uarm,{-.13f,-.40f,-.13f},{.13f,.12f,.13f},.005f},
 {"farm",farm,{-.11f,-.40f,-.11f},{.11f,.10f,.11f},.0042f},
 {"thigh",thigh,{-.17f,-.54f,-.17f},{.17f,.15f,.17f},.006f},
 {"shin",shin,{-.14f,-.54f,-.14f},{.14f,.12f,.24f},.005f},
 {"saddle",saddle,{-1.45f,-.75f,-1.45f},{1.45f,2.75f,1.15f},.019f},
 {"spire0",sp0,{-1.1f,-.5f,-1.1f},{1.3f,2.0f,1.1f},.020f},
 {"spire1",sp1,{-1.5f,-.5f,-1.1f},{1.3f,1.5f,1.1f},.022f},
 {"spire2",sp2,{-1.5f,-.5f,-.7f},{1.5f,1.5f,.7f},.022f},
 {"rib",rib,{-1.25f,-1.98f,-.50f},{1.25f,.72f,.32f},.020f},
 {"pylon",pylon,{-.55f,-.5f,-.5f},{.55f,3.05f,.5f},.0165f},
 {"chunk0",ch0,{-1.1f,-1.f,-1.f},{1.1f,1.f,1.f},.03f},{"chunk1",ch1,{-1.1f,-1.f,-1.f},{1.1f,1.f,1.f},.03f},{"chunk2",ch2,{-1.1f,-1.f,-1.f},{1.1f,1.f,1.f},.03f},
 {"pike",pike,{-1.1f,-.5f,-1.95f},{1.1f,1.3f,2.3f},.021f},
};
static M*cur;static float*G;static int nx,ny,nz;
static inline v3 gp(float i,float j,float k){return V(cur->lo.x+i*cur->vx,cur->lo.y+j*cur->vx,cur->lo.z+k*cur->vx);}
#define NT 4
static void*fillT(void*a){long t=(long)a;for(int k=t;k<nz;k+=NT)for(int j=0;j<ny;j++)for(int i=0;i<nx;i++)G[(size_t)k*ny*nx+j*nx+i]=cur->f(gp(i,j,k)).d;return 0;}
static v3*P,*N;static float*AO;static int*MT;static int nv;
static v3 grad(v3 p,float e){return nrm(V(cur->f(V(p.x+e,p.y,p.z)).d-cur->f(V(p.x-e,p.y,p.z)).d,cur->f(V(p.x,p.y+e,p.z)).d-cur->f(V(p.x,p.y-e,p.z)).d,cur->f(V(p.x,p.y,p.z+e)).d-cur->f(V(p.x,p.y,p.z-e)).d));}
static void*shadeT(void*a){long t=(long)a;float vx=cur->vx;for(int i=t;i<nv;i+=NT){v3 p=P[i];for(int s=0;s<2;s++){float d=cur->f(p).d;v3 g=grad(p,vx*.5f);d=cl(d,-vx*.5f,vx*.5f);p=sub(p,mul(g,d));}
  P[i]=p;v3 n=grad(p,vx*.7f);N[i]=n;MT[i]=cur->f(sub(p,mul(n,vx*.15f))).m;
  // hemispherical occlusion, short sphere traces
  float occ=0,wt=0;float ext=fmaxf(cur->hi.y-cur->lo.y,cur->hi.x-cur->lo.x);float md=ext*.22f;for(int s=0;s<20;s++){float u=hf(s,1,7)*2-1,ph=hf(s,2,9)*6.2831f,q=sqrtf(1-u*u);v3 d=V(q*cosf(ph),q*sinf(ph),u);float c=dot(d,n);if(c<0){d=mul(d,-1);c=-c;}if(c<.08f)continue;float tt=vx*1.8f;float hit=1;for(int m=0;m<11&&tt<md;m++){float e=cur->f(add(p,mul(d,tt))).d;if(e<vx*.25f){hit=tt/md;break;}tt+=fmaxf(e,vx*.9f);}occ+=c*hit;wt+=c;}
  AO[i]=cl(occ/wt,0,1);}return 0;}
static void par(void*(*f)(void*)){pthread_t th[NT];for(long i=0;i<NT;i++)pthread_create(&th[i],0,f,(void*)i);for(int i=0;i<NT;i++)pthread_join(th[i],0);}
int main(int ac,char**av){const char*out=ac>1?av[1]:"/tmp/raw";for(unsigned mi=0;mi<sizeof ms/sizeof*ms;mi++){cur=&ms[mi];if(ac>2&&strcmp(av[2],cur->n))continue;
  nx=(int)((cur->hi.x-cur->lo.x)/cur->vx)+2;ny=(int)((cur->hi.y-cur->lo.y)/cur->vx)+2;nz=(int)((cur->hi.z-cur->lo.z)/cur->vx)+2;G=malloc(sizeof(float)*(size_t)nx*ny*nz);par(fillT);
  int*id=malloc(sizeof(int)*(size_t)nx*ny*nz);memset(id,-1,sizeof(int)*(size_t)nx*ny*nz);int cp=1<<16;P=malloc(sizeof(v3)*cp);nv=0;
#define GI(i,j,k) ((size_t)(k)*ny*nx+(j)*nx+(i))
  for(int k=0;k<nz-1;k++)for(int j=0;j<ny-1;j++)for(int i=0;i<nx-1;i++){float c[8];int mk=0;for(int q=0;q<8;q++){c[q]=G[GI(i+(q&1),j+((q>>1)&1),k+(q>>2))];if(c[q]<0)mk|=1<<q;}if(mk==0||mk==255)continue;v3 s=V(0,0,0);int n=0;static const int E[12][2]={{0,1},{2,3},{4,5},{6,7},{0,2},{1,3},{4,6},{5,7},{0,4},{1,5},{2,6},{3,7}};for(int e=0;e<12;e++){int a=E[e][0],b=E[e][1];if((c[a]<0)==(c[b]<0))continue;float t=c[a]/(c[a]-c[b]);v3 pa=V(a&1,(a>>1)&1,a>>2),pb=V(b&1,(b>>1)&1,b>>2);s=add(s,add(pa,mul(sub(pb,pa),t)));n++;}s=mul(s,1.f/n);if(nv>=cp){cp*=2;P=realloc(P,sizeof(v3)*cp);}id[GI(i,j,k)]=nv;P[nv++]=gp(i+s.x,j+s.y,k+s.z);}
  unsigned*T=malloc(4*(size_t)nv*18);size_t nt=0;
  for(int k=1;k<nz-1;k++)for(int j=1;j<ny-1;j++)for(int i=1;i<nx-1;i++){float a=G[GI(i,j,k)];for(int ax=0;ax<3;ax++){float b=G[GI(i+(ax==0),j+(ax==1),k+(ax==2))];if((a<0)==(b<0))continue;int q0,q1,q2,q3;if(ax==0){q0=id[GI(i,j-1,k-1)];q1=id[GI(i,j,k-1)];q2=id[GI(i,j,k)];q3=id[GI(i,j-1,k)];}else if(ax==1){q0=id[GI(i-1,j,k-1)];q1=id[GI(i-1,j,k)];q2=id[GI(i,j,k)];q3=id[GI(i,j,k-1)];}else{q0=id[GI(i-1,j-1,k)];q1=id[GI(i,j-1,k)];q2=id[GI(i,j,k)];q3=id[GI(i-1,j,k)];}if(q0<0||q1<0||q2<0||q3<0)continue;if(a<0){unsigned z[6]={q0,q1,q2,q0,q2,q3};memcpy(T+nt*3,z,24);}else{unsigned z[6]={q0,q2,q1,q0,q3,q2};memcpy(T+nt*3,z,24);}nt+=2;}}
  // orientation of ax==1 quads follows from the winding above; verified in the baker against normals
  N=malloc(sizeof(v3)*nv);AO=malloc(4*(size_t)nv);MT=malloc(4*(size_t)nv);par(shadeT);
  char fn[512];snprintf(fn,512,"%s/%s.raw",out,cur->n);FILE*f=fopen(fn,"wb");int hd[2]={nv,(int)nt};fwrite(hd,4,2,f);fwrite(P,12,nv,f);fwrite(N,12,nv,f);fwrite(AO,4,nv,f);fwrite(MT,4,nv,f);fwrite(T,12,nt,f);fclose(f);
  printf("%-9s grid %dx%dx%d verts %d tris %zu\n",cur->n,nx,ny,nz,nv,nt);fflush(stdout);free(G);free(id);free(P);free(N);free(AO);free(MT);free(T);}
 return 0;}
