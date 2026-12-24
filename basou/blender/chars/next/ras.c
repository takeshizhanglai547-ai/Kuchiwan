// 小さなソフトウェアラスタライザ。UV空間ベイクと確認用プレビューに使う。gcc -O3 -shared -fPIC -o ras.so ras.c -lm
#include <math.h>
#include <stdlib.h>
#include <string.h>
#define MIN(a,b) ((a)<(b)?(a):(b))
#define MAX(a,b) ((a)>(b)?(a):(b))
typedef float F;
// UVラスタ: 各テクセルに三角形番号(tid)と重心座標。uv: ntri*6 (0..1, v下向き)
void uvras(int W,int H,int n,const F*uv,int*tid,F*bc){
  for(int i=0;i<W*H;i++) tid[i]=-1;
  for(int pass=0;pass<2;pass++) for(int t=0;t<n;t++){ const F*u=uv+t*6; double x0=u[0]*W,y0=u[1]*H,x1=u[2]*W,y1=u[3]*H,x2=u[4]*W,y2=u[5]*H;
    double A=(x1-x0)*(y2-y0)-(x2-x0)*(y1-y0); if(fabs(A)<1e-9) continue; double e=pass?.75:1e-6;
    int a=MAX(0,(int)floor(MIN(x0,MIN(x1,x2))-1)),b=MIN(W-1,(int)ceil(MAX(x0,MAX(x1,x2))+1)),c=MAX(0,(int)floor(MIN(y0,MIN(y1,y2))-1)),d=MIN(H-1,(int)ceil(MAX(y0,MAX(y1,y2))+1));
    double l0=hypot(x2-x1,y2-y1)/fabs(A),l1=hypot(x0-x2,y0-y2)/fabs(A),l2=hypot(x1-x0,y1-y0)/fabs(A);
    for(int y=c;y<=d;y++)for(int x=a;x<=b;x++){ int k=y*W+x; if(tid[k]>=0) continue; double px=x+.5,py=y+.5;
      double w0=((x1-px)*(y2-py)-(x2-px)*(y1-py))/A,w1=((x2-px)*(y0-py)-(x0-px)*(y2-py))/A,w2=1-w0-w1;
      if(w0<-e*l0||w1<-e*l1||w2<-e*l2) continue; tid[k]=t; bc[k*3]=w0;bc[k*3+1]=w1;bc[k*3+2]=w2; } } }
static inline void mulp(const F*M,const F*v,F*o){ for(int i=0;i<4;i++) o[i]=M[i*4]*v[0]+M[i*4+1]*v[1]+M[i*4+2]*v[2]+M[i*4+3]; }
static void tex(const unsigned char*T,int w,int h,F u,F v,F*o){ u-=floorf(u);v-=floorf(v);F x=u*w-.5f,y=v*h-.5f;int x0=(int)floorf(x),y0=(int)floorf(y);F fx=x-x0,fy=y-y0;
  for(int c=0;c<4;c++)o[c]=0; for(int j=0;j<2;j++)for(int i=0;i<2;i++){int X=((x0+i)%w+w)%w,Y=((y0+j)%h+h)%h;F k=(i?fx:1-fx)*(j?fy:1-fy);const unsigned char*p=T+(Y*w+X)*4;for(int c=0;c<4;c++)o[c]+=k*p[c]/255.f;} }
static int clipz(F*c){return c[3]<.01f;}
static F lin(F c){return c<=.04045f?c/12.92f:powf((c+.055f)/1.055f,2.4f);}
static F enc(F c){c=MAX(0,MIN(1,c));return c<=.0031308f?c*12.92f:1.055f*powf(c,1/2.4f)-.055f;}
static void norm3(F*a){F l=sqrtf(a[0]*a[0]+a[1]*a[1]+a[2]*a[2])+1e-12f;a[0]/=l;a[1]/=l;a[2]/=l;}
static F dot3(const F*a,const F*b){return a[0]*b[0]+a[1]*b[1]+a[2]*b[2];}
// 影つきプレビュー。V:pos N:normal T:tangent(4) U:uv  tri毎に材質 mt、材質毎に色テクスチャ等
typedef struct{const unsigned char*col;const unsigned char*nrm;const unsigned char*orm;int w,h,nw,nh,ow,oh;F base[4];F rough;}Mat;
void render(int W,int H,const F*VP,const F*eye,int nv,const F*V,const F*N,const F*T,const F*U,int nt,const int*I,const int*mt,const Mat*M,const F*sun,F sunI,F amb,int SM,const F*SVP,unsigned char*out,F*zb,const F*bg){
  F*sz=malloc(sizeof(F)*SM*SM);for(int i=0;i<SM*SM;i++)sz[i]=1e9;
  F*C=malloc(sizeof(F)*nv*4),*S=malloc(sizeof(F)*nv*4);for(int i=0;i<nv;i++){mulp(VP,V+i*3,C+i*4);mulp(SVP,V+i*3,S+i*4);}
  for(int t=0;t<nt;t++){const F*a=S+I[t*3]*4,*b=S+I[t*3+1]*4,*c=S+I[t*3+2]*4;F x0=(a[0]*.5f+.5f)*SM,y0=(a[1]*.5f+.5f)*SM,x1=(b[0]*.5f+.5f)*SM,y1=(b[1]*.5f+.5f)*SM,x2=(c[0]*.5f+.5f)*SM,y2=(c[1]*.5f+.5f)*SM;F A=(x1-x0)*(y2-y0)-(x2-x0)*(y1-y0);if(fabsf(A)<1e-6f)continue;
    const Mat*m=M+mt[t];
    for(int y=MAX(0,(int)MIN(y0,MIN(y1,y2)));y<=MIN(SM-1,(int)MAX(y0,MAX(y1,y2)));y++)for(int x=MAX(0,(int)MIN(x0,MIN(x1,x2)));x<=MIN(SM-1,(int)MAX(x0,MAX(x1,x2)));x++){F px=x+.5f,py=y+.5f;F w0=((x1-px)*(y2-py)-(x2-px)*(y1-py))/A,w1=((x2-px)*(y0-py)-(x0-px)*(y2-py))/A,w2=1-w0-w1;if(w0<0||w1<0||w2<0)continue;F z=w0*a[2]+w1*b[2]+w2*c[2];if(z<sz[y*SM+x]){if(m->col){F tc[4];const F*ua=U+I[t*3]*2,*ub=U+I[t*3+1]*2,*uc=U+I[t*3+2]*2;tex(m->col,m->w,m->h,w0*ua[0]+w1*ub[0]+w2*uc[0],w0*ua[1]+w1*ub[1]+w2*uc[1],tc);if(tc[3]<.5f)continue;}sz[y*SM+x]=z;}}}
  for(int i=0;i<W*H;i++){zb[i]=1e9;int y=i/W;F k=(F)y/H;for(int c=0;c<3;c++)out[i*3+c]=(unsigned char)(255*enc(bg[c]*(1-k)+bg[3+c]*k));}
  for(int t=0;t<nt;t++){int ia=I[t*3],ib=I[t*3+1],ic=I[t*3+2];F*a=C+ia*4,*b=C+ib*4,*c=C+ic*4;if(clipz(a)||clipz(b)||clipz(c))continue;
    F x0=(a[0]/a[3]*.5f+.5f)*W,y0=(.5f-a[1]/a[3]*.5f)*H,x1=(b[0]/b[3]*.5f+.5f)*W,y1=(.5f-b[1]/b[3]*.5f)*H,x2=(c[0]/c[3]*.5f+.5f)*W,y2=(.5f-c[1]/c[3]*.5f)*H;F A=(x1-x0)*(y2-y0)-(x2-x0)*(y1-y0);if(fabsf(A)<1e-7f)continue;const Mat*m=M+mt[t];
    for(int y=MAX(0,(int)MIN(y0,MIN(y1,y2)));y<=MIN(H-1,(int)MAX(y0,MAX(y1,y2)));y++)for(int x=MAX(0,(int)MIN(x0,MIN(x1,x2)));x<=MIN(W-1,(int)MAX(x0,MAX(x1,x2)));x++){F px=x+.5f,py=y+.5f;F w0=((x1-px)*(y2-py)-(x2-px)*(y1-py))/A,w1=((x2-px)*(y0-py)-(x0-px)*(y2-py))/A,w2=1-w0-w1;if(w0<0||w1<0||w2<0)continue;
      F q0=w0/a[3],q1=w1/b[3],q2=w2/c[3],q=q0+q1+q2,z=1/q;int k=y*W+x;if(z>=zb[k])continue;q0/=q;q1/=q;q2/=q;
      F u=q0*U[ia*2]+q1*U[ib*2]+q2*U[ic*2],v=q0*U[ia*2+1]+q1*U[ib*2+1]+q2*U[ic*2+1];F tc[4];if(m->col){tex(m->col,m->w,m->h,u,v,tc);for(int i=0;i<3;i++)tc[i]=lin(tc[i])*m->base[i];}else for(int i=0;i<4;i++)tc[i]=m->base[i];
      if(tc[3]<.5f)continue;zb[k]=z;F n[3],P[3],tg[3];for(int i=0;i<3;i++){n[i]=q0*N[ia*3+i]+q1*N[ib*3+i]+q2*N[ic*3+i];P[i]=q0*V[ia*3+i]+q1*V[ib*3+i]+q2*V[ic*3+i];tg[i]=q0*T[ia*4+i]+q1*T[ib*4+i]+q2*T[ic*4+i];}
      norm3(n);F vw[3]={eye[0]-P[0],eye[1]-P[1],eye[2]-P[2]};norm3(vw);if(A>0){n[0]=-n[0];n[1]=-n[1];n[2]=-n[2];}
      if(m->nrm){F nt_[4];tex(m->nrm,m->nw,m->nh,u,v,nt_);F tx=nt_[0]*2-1,ty=nt_[1]*2-1,tz=nt_[2]*2-1;F d=dot3(tg,n);for(int i=0;i<3;i++)tg[i]-=d*n[i];norm3(tg);F s=T[ia*4+3];F bt[3]={(n[1]*tg[2]-n[2]*tg[1])*s,(n[2]*tg[0]-n[0]*tg[2])*s,(n[0]*tg[1]-n[1]*tg[0])*s};for(int i=0;i<3;i++)n[i]=n[i]*tz+tg[i]*tx+bt[i]*ty;norm3(n);}
      F r=m->rough,sk=0,me=0;if(m->orm){F o[4];tex(m->orm,m->ow,m->oh,u,v,o);sk=o[0];r=o[1];me=o[2];}
      F sp[4];mulp(SVP,P,sp);F sh=0;{F sx=(sp[0]*.5f+.5f)*SM-.5f,sy=(sp[1]*.5f+.5f)*SM-.5f;int X=(int)floorf(sx),Y=(int)floorf(sy);for(int j=-1;j<=2;j++)for(int i=-1;i<=2;i++){int xx=X+i,yy=Y+j;if(xx<0||yy<0||xx>=SM||yy>=SM){sh+=1;continue;}sh+=sp[2]-.004f-.006f*(1-fabsf(dot3(n,sun)))<sz[yy*SM+xx];}sh/=16;}
      F nl=dot3(n,sun),w=.28f*sk;F dl[3];for(int i=0;i<3;i++){F ww=i==0?w:w*.35f;dl[i]=MAX(0,(nl+ww)/(1+ww));}
      F h[3]={sun[0]+vw[0],sun[1]+vw[1],sun[2]+vw[2]};norm3(h);F nh=MAX(0,dot3(n,h)),nv_=MAX(.05f,dot3(n,vw)),vh=MAX(0,dot3(vw,h));F al=r*r,a2=al*al,D=a2/(3.14159f*powf(nh*nh*(a2-1)+1,2));F kk=(r+1)*(r+1)/8;F NL=MAX(0,nl);F G=1/((nv_*(1-kk)+kk)*(NL*(1-kk)+kk)*4);F f0=.04f;F Fr=powf(1-vh,5);
      F up=n[1]*.5f+.5f;F ambc[3]={.30f+.42f*up,.27f+.55f*up,.22f+.74f*up};
      for(int i=0;i<3;i++){F f=(me*tc[i]+(1-me)*f0);f=f+(1-f)*Fr;F c_=tc[i]*(1-me)*(sunI*dl[i]*(i==0&&sk>0?MAX(sh,sh*.9f+.1f*sk):sh)/3.14159f+amb*ambc[i])+sunI*(i==2?.9f:1)*sh*NL*D*G*f+amb*ambc[i]*f*(1-r*.7f)*(me>.5f?1.2f:1);
        c_*=1.0f;F o=(c_*(2.51f*c_+.03f))/(c_*(2.43f*c_+.59f)+.14f);out[k*3+i]=(unsigned char)(255*enc(o));}
    }}
  free(sz);free(C);free(S);}
// 多方向の深度マップによるAO（遮蔽率）。dirs: 半球でなく全球の方向
void aomap(int nv,const F*V,const F*N,int nt,const int*I,int nd,const F*dirs,int SM,F bias,F*out){
  F lo[3]={1e9,1e9,1e9},hi[3]={-1e9,-1e9,-1e9};for(int i=0;i<nv;i++)for(int c=0;c<3;c++){lo[c]=MIN(lo[c],V[i*3+c]);hi[c]=MAX(hi[c],V[i*3+c]);}
  F ce[3],r=0;for(int c=0;c<3;c++){ce[c]=(lo[c]+hi[c])/2;r+=(hi[c]-lo[c])*(hi[c]-lo[c]);}r=sqrtf(r)/2*1.01f;
  F*z=malloc(sizeof(F)*SM*SM),*S=malloc(sizeof(F)*nv*3),*ws=calloc(nv,sizeof(F));for(int i=0;i<nv;i++)out[i]=0;
  for(int d=0;d<nd;d++){const F*D=dirs+d*3;F a[3]={D[1],-D[0],0};if(fabsf(D[2])>.9f){a[0]=0;a[1]=D[2];a[2]=-D[1];}norm3(a);F b[3]={D[1]*a[2]-D[2]*a[1],D[2]*a[0]-D[0]*a[2],D[0]*a[1]-D[1]*a[0]};
    for(int i=0;i<SM*SM;i++)z[i]=-1e9;for(int i=0;i<nv;i++){F p[3]={V[i*3]-ce[0],V[i*3+1]-ce[1],V[i*3+2]-ce[2]};S[i*3]=(dot3(p,a)/r*.5f+.5f)*SM;S[i*3+1]=(dot3(p,b)/r*.5f+.5f)*SM;S[i*3+2]=dot3(p,D);}
    for(int t=0;t<nt;t++){const F*A_=S+I[t*3]*3,*B=S+I[t*3+1]*3,*C=S+I[t*3+2]*3;F A=(B[0]-A_[0])*(C[1]-A_[1])-(C[0]-A_[0])*(B[1]-A_[1]);if(fabsf(A)<1e-7f)continue;
      for(int y=MAX(0,(int)MIN(A_[1],MIN(B[1],C[1])));y<=MIN(SM-1,(int)MAX(A_[1],MAX(B[1],C[1])));y++)for(int x=MAX(0,(int)MIN(A_[0],MIN(B[0],C[0])));x<=MIN(SM-1,(int)MAX(A_[0],MAX(B[0],C[0])));x++){F px=x+.5f,py=y+.5f;F w0=((B[0]-px)*(C[1]-py)-(C[0]-px)*(B[1]-py))/A,w1=((C[0]-px)*(A_[1]-py)-(A_[0]-px)*(C[1]-py))/A,w2=1-w0-w1;if(w0<0||w1<0||w2<0)continue;F q=w0*A_[2]+w1*B[2]+w2*C[2];if(q>z[y*SM+x])z[y*SM+x]=q;}}
    for(int i=0;i<nv;i++){F nd_=dot3(N+i*3,D);if(nd_<=.02f)continue;ws[i]+=nd_;F sx=S[i*3]-.5f,sy=S[i*3+1]-.5f;int X=(int)floorf(sx),Y=(int)floorf(sy);F q=0;for(int j=0;j<2;j++)for(int k=0;k<2;k++){int xx=MAX(0,MIN(SM-1,X+k)),yy=MAX(0,MIN(SM-1,Y+j));q+=S[i*3+2]+bias*(1+2*(1-nd_))>=z[yy*SM+xx];}out[i]+=nd_*q/4;}}
  for(int i=0;i<nv;i++)out[i]=ws[i]>0?out[i]/ws[i]:1;free(z);free(S);free(ws);}
// PBD布。x:位置 p:前位置 w:逆質量 ed/rl/ks:距離拘束 cp/cn:衝突面(最近点と法線) th:厚み tg:目標形状 kt:目標への引き
void pbd(int n,F*x,F*p,const F*w,int ne,const int*ed,const F*rl,const F*ks,const F*cp,const F*cn,const F*th,const F*tg,const F*kt,int steps,int iters,F g,F damp){
  const F dt=1/60.f;for(int s=0;s<steps;s++){for(int i=0;i<n;i++){for(int c=0;c<3;c++){F v=(x[i*3+c]-p[i*3+c])*damp;p[i*3+c]=x[i*3+c];if(w[i]>0)x[i*3+c]+=v+(c==1?-g*dt*dt:0)+(tg[i*3+c]-x[i*3+c])*kt[i];}}
    for(int k=0;k<iters;k++){for(int e=0;e<ne;e++){int a=ed[e*2],b=ed[e*2+1];F d[3]={x[b*3]-x[a*3],x[b*3+1]-x[a*3+1],x[b*3+2]-x[a*3+2]};F l=sqrtf(dot3(d,d))+1e-9f,ws=w[a]+w[b];if(ws<=0)continue;F q=(l-rl[e])/l*ks[e]/ws;for(int c=0;c<3;c++){x[a*3+c]+=d[c]*q*w[a];x[b*3+c]-=d[c]*q*w[b];}}
      for(int i=0;i<n;i++){if(w[i]<=0)continue;F d[3]={x[i*3]-cp[i*3],x[i*3+1]-cp[i*3+1],x[i*3+2]-cp[i*3+2]};F h=dot3(d,cn+i*3);if(h<th[i]){F q=th[i]-h;for(int c=0;c<3;c++){x[i*3+c]+=cn[i*3+c]*q;}if(k==iters-1)for(int c=0;c<3;c++)p[i*3+c]+=(x[i*3+c]-p[i*3+c])*.5f;}}}}}
