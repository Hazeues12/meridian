// Bakes the four cloud puffs in src/data/local/puffs.webp: billowy noise volumes, marched once. gcc -O3 -march=native -ffast-math tools/bake-cloud.c -o /tmp/cl/bake -lm && /tmp/cl/bake > /tmp/cl/puffs.raw
// Out: 512x512 RGBA (2x2 puffs): R,G surface direction (right, up), B light reaching the point from above, A how solid it is.
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#define S 256
static float h(int x,int y,int z){unsigned n=x*374761393u+y*668265263u+z*2147483647u;n=(n^(n>>13))*1274126177u;n^=n>>16;return (n&0xffffff)/16777215.f;}
static void cell(int x,int y,int z,float*o){o[0]=h(x,y,z);o[1]=h(x+57,y+13,z+91);o[2]=h(x+131,y+71,z+7);}
static float worley(float x,float y,float z){int X=floorf(x),Y=floorf(y),Z=floorf(z);float d=9;for(int k=-1;k<2;k++)for(int j=-1;j<2;j++)for(int i=-1;i<2;i++){float o[3];cell(X+i,Y+j,Z+k,o);float a=X+i+o[0]-x,b=Y+j+o[1]-y,c=Z+k+o[2]-z,q=a*a+b*b+c*c;if(q<d)d=q;}return sqrtf(d);}
static float sm(float t){return t*t*(3-2*t);}
static float noise(float x,float y,float z){int X=floorf(x),Y=floorf(y),Z=floorf(z);float u=sm(x-X),v=sm(y-Y),w=sm(z-Z);
#define L(a,b,t) ((a)+((b)-(a))*(t))
 return L(L(L(h(X,Y,Z),h(X+1,Y,Z),u),L(h(X,Y+1,Z),h(X+1,Y+1,Z),u),v),L(L(h(X,Y,Z+1),h(X+1,Y,Z+1),u),L(h(X,Y+1,Z+1),h(X+1,Y+1,Z+1),u),v),w);}
static float O;
// density: a lumpy heap; every billow carries smaller billows
static float dens(float x,float y,float z){float r=sqrtf(x*x+y*y*1.25f+z*z);if(r>1.02f)return 0;float a=x+O,b=y+O*.7f,c=z-O;
 float w=(1-worley(a*1.75f,b*1.75f,c*1.75f))*.74f+(1-worley(a*4.6f,b*4.6f,c*4.6f))*.2f+(1-worley(a*9.7f,b*9.7f,c*9.7f))*.06f;
 float wisp=noise(a*17,b*17,c*17)*.5f+noise(a*34,b*34,c*34)*.25f;
 float d=(.80f-r)*1.45f+(w-.5f)*1.25f-(wisp-.37f)*.34f; return d<=0?0:d*5>1?1:d*5;}
int main(){static unsigned char im[4*4*S*S];
 for(int q=0;q<4;q++){O=11.3f*(q+1);for(int j=0;j<S;j++)for(int i=0;i<S;i++){float x=(i+.5f)/S*2-1,y=1-(j+.5f)/S*2;x*=1.02f;y*=1.02f;float T=1,nx=0,ny=0,li=0,wt=0;
  for(int k=0;k<72&&T>.01f;k++){float z=1-(k+.5f)/36.f,d=dens(x,y,z);if(d<=0)continue;float a=1-expf(-d*.085f),e=.035f,g=T*a;
   float gx=dens(x-e,y,z)-dens(x+e,y,z),gy=dens(x,y-e,z)-dens(x,y+e,z),gz=dens(x,y,z-e)-dens(x,y,z+e),E=.13f; gx+=1.6f*(dens(x-E,y,z)-dens(x+E,y,z));gy+=1.6f*(dens(x,y-E,z)-dens(x,y+E,z));gz+=1.6f*(dens(x,y,z-E)-dens(x,y,z+E));
   float l=sqrtf(gx*gx+gy*gy+gz*gz)+1e-4f;float od=0;for(int s=1;s<9;s++)od+=dens(x+.012f*s,y+.05f*s,z+.026f*s);
   nx+=g*gx/l;ny+=g*gy/l;li+=g*expf(-od*.3f);wt+=g;T*=1-a;}
  float al=1-T; unsigned char*p=im+4*(((q/2)*S+j)*2*S+(q%2)*S+i); if(wt>1e-4f){nx/=wt;ny/=wt;li/=wt;}else{nx=ny=0;li=.6f;}
  p[0]=(nx*.5f+.5f)*255;p[1]=(ny*.5f+.5f)*255;p[2]=li*255;p[3]=al*255;}}
 fwrite(im,1,sizeof im,stdout);return 0;}
