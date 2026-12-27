// Tileable surface sets. Output per layer: R,G = normal xy, B = height/cavity
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#define N 1024
static float H[N*N],T2[N*N];
static inline unsigned hs(int x,int y,int s){unsigned h=x*374761393u+y*668265263u+s*1274126177u;h=(h^(h>>13))*1274126177u;return h^(h>>16);}
static inline float hf(int x,int y,int s){return (hs(x,y,s)&0xffffff)/16777215.f;}
static inline int wr(int a,int p){a%=p;return a<0?a+p:a;}
static float vn(float x,float y,int px,int py,int s){int i=floorf(x),j=floorf(y);float u=x-i,v=y-j;u=u*u*u*(u*(u*6-15)+10);v=v*v*v*(v*(v*6-15)+10);float a=hf(wr(i,px),wr(j,py),s),b=hf(wr(i+1,px),wr(j,py),s),c=hf(wr(i,px),wr(j+1,py),s),d=hf(wr(i+1,px),wr(j+1,py),s);return (a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v)*2-1;}
static float fbm(float u,float v,int fx,int fy,int o,int s){float r=0,a=.5;for(int i=0;i<o;i++){r+=a*vn(u*fx,v*fy,fx,fy,s+i);fx*=2;fy*=2;a*=.5;}return r;}
static void wor(float u,float v,int f,int s,float*f1,float*f2,float*id){float x=u*f,y=v*f;int i=floorf(x),j=floorf(y);*f1=*f2=9;for(int b=-1;b<=1;b++)for(int a=-1;a<=1;a++){int ci=wr(i+a,f),cj=wr(j+b,f);float dx=i+a+.1f+.8f*hf(ci,cj,s)-x,dy=j+b+.1f+.8f*hf(ci,cj,s+1)-y,d=sqrtf(dx*dx+dy*dy);if(d<*f1){*f2=*f1;*f1=d;*id=hf(ci,cj,s+2);}else if(d<*f2)*f2=d;}}
static float ss(float a,float b,float x){float t=(x-a)/(b-a);t=t<0?0:t>1?1:t;return t*t*(3-2*t);}
static float plate(float u,float v){float w=.02f*fbm(u,v,4,4,4,1);float s=fbm(u*1+w*3,v+w,6,40,4,11)*.35f+fbm(u,v,5,5,5,21)*.5f;float a,b,id;wor(u+w,v+w*1.5f,9,31,&a,&b,&id);float cr=ss(.035f,.0f,(b-a)+.03f*fbm(u,v,24,24,3,41))*ss(.35f,.6f,id);float h=s-.55f*cr;wor(u,v,46,51,&a,&b,&id);if(id>.72f)h-=.34f*ss(.34f,.12f,a);wor(u,v,20,55,&a,&b,&id);if(id>.86f)h+=.30f*ss(.42f,.1f,a);h+=.10f*fbm(u,v,90,90,3,61);return h;}
static float hide(float u,float v){float w=.03f*fbm(u,v,3,3,4,71);float a,b,id;wor(u+w,v+w,13,81,&a,&b,&id);float h=.75f*ss(0,.34f,b-a);wor(u-w,v+w*.6f,37,91,&a,&b,&id);h+=.34f*ss(0,.36f,b-a);wor(u,v,90,95,&a,&b,&id);h+=.12f*ss(0,.4f,b-a);h+=.5f*fbm(u,v+w*2,4,26,4,101);return h*.8f;}
static float bone(float u,float v){float w=.03f*fbm(u,v,4,4,4,111);float h=.7f*fbm(u+w,v+w,5,30,5,121)+.5f*fbm(u,v,7,7,6,131);float a,b,id;wor(u,v,30,141,&a,&b,&id);if(id>.6f)h-=.4f*ss(.36f,.05f,a);h-=.7f*ss(.05f,0,fabsf(fbm(u,v,5,5,4,151)))*ss(-.1f,.25f,fbm(u,v,3,3,2,155));return h;}
static float cloth(float u,float v){float w=.0016f*fbm(u,v,40,40,2,161);int f=112;float x=(u+w)*f,y=(v+w)*f;int cx=floorf(x),cy=floorf(y);int over=(cx+cy)&1;float fx=x-cx-.5f,fy=y-cy-.5f;float t=over?cosf(fx*3.1416f)*(.7f+.3f*cosf(fy*3.1416f)):cosf(fy*3.1416f)*(.7f+.3f*cosf(fx*3.1416f));float var=hf(wr(over?cx:cy,f),over,171)*.4f;return .45f*t+.25f*var+.55f*fbm(u,v,5,5,5,181)+.10f*fbm(u,v,200,200,2,191);}
static float grain(float u,float v){float h=.42f*fbm(u,v,9,9,5,201);float a,b,id;wor(u,v,120,211,&a,&b,&id);h+=.22f*(1-a)*(.4f+id);wor(u,v,60,221,&a,&b,&id);if(id>.8f)h+=.28f*ss(.45f,.1f,a);h+=.12f*vn(u*380,v*380,380,380,231);return h;}
int main(int c,char**v){float(*f[5])(float,float)={plate,hide,bone,cloth,grain};float k[5]={9,8,9,5,5};const char*n[5]={"plate","hide","bone","cloth","grain"};for(int l=0;l<5;l++){
#pragma omp parallel for
 for(int j=0;j<N;j++)for(int i=0;i<N;i++)H[j*N+i]=f[l]((i+.5f)/N,(j+.5f)/N);double m=0,s=0;for(int i=0;i<N*N;i++)m+=H[i];m/=N*N;for(int i=0;i<N*N;i++)s+=(H[i]-m)*(H[i]-m);s=sqrt(s/(N*N));char fn[256];snprintf(fn,256,"%s/%s.ppm",v[1],n[l]);FILE*o=fopen(fn,"wb");fprintf(o,"P6\n%d %d\n255\n",N,N);for(int j=0;j<N;j++)for(int i=0;i<N;i++){float dx=(H[j*N+wr(i+1,N)]-H[j*N+wr(i-1,N)])*k[l],dy=(H[wr(j+1,N)*N+i]-H[wr(j-1,N)*N+i])*k[l];float q=1/sqrtf(1+dx*dx+dy*dy);float h=.5f+.2f*(H[j*N+i]-m)/s;h=h<0?0:h>1?1:h;unsigned char p[3]={(unsigned char)(127.5f-127*dx*q+.5f),(unsigned char)(127.5f-127*dy*q+.5f),(unsigned char)(h*255)};fwrite(p,1,3,o);}fclose(o);}return 0;}
