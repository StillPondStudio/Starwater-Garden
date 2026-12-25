/* Shader pieces shared by everything that is lit. */
export const HASH = `
uint pcg(uint v){uint s=v*747796405u+2891336453u;uint w=((s>>((s>>28u)+4u))^s)*277803737u;return (w>>22u)^w;}
float h1(uint n){return float(pcg(n))*(1./4294967295.);}
float h2(ivec2 p){return h1(uint(p.x)*1597u+pcg(uint(p.y)));}
float h3(ivec3 p){return h1(uint(p.x)+pcg(uint(p.y)+pcg(uint(p.z))));}
vec3 h33(ivec3 p){uint a=pcg(uint(p.x)+pcg(uint(p.y)+pcg(uint(p.z))));uint b=pcg(a),c=pcg(b);return vec3(a,b,c)*(1./4294967295.);}
vec2 h22(ivec2 p){uint a=pcg(uint(p.x)+pcg(uint(p.y)));return vec2(a,pcg(a))*(1./4294967295.);}
float n3(vec3 p){vec3 f=floor(p);ivec3 i=ivec3(f);f=p-f;f=f*f*f*(f*(f*6.-15.)+10.);
 return mix(mix(mix(h3(i),h3(i+ivec3(1,0,0)),f.x),mix(h3(i+ivec3(0,1,0)),h3(i+ivec3(1,1,0)),f.x),f.y),mix(mix(h3(i+ivec3(0,0,1)),h3(i+ivec3(1,0,1)),f.x),mix(h3(i+ivec3(0,1,1)),h3(i+ivec3(1,1,1)),f.x),f.y),f.z);}
float n2(vec2 p){vec2 f=floor(p);ivec2 i=ivec2(f);f=p-f;f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+ivec2(1,0)),f.x),mix(h2(i+ivec2(0,1)),h2(i+ivec2(1,1)),f.x),f.y);}
float fbm3(vec3 p,int o){float a=.5,s=0.;for(int i=0;i<o;i++){s+=a*n3(p);p=p*2.03+vec3(17.1,9.2,4.7);a*=.5;}return s;}
`;

/* The same smooth noise read from a small block of ready-made random numbers instead of worked out from scratch each time: one lookup in place of eight hashes. */
const cut = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); return s.slice(0, i) + s.slice(j); };
export const FAST = cut(HASH, 'float n3(', 'float fbm3(').replace('float fbm3(', `uniform highp sampler3D uN3;
float n3(vec3 p){vec3 i=floor(p),f=p-i;f=f*f*f*(f*(f*6.-15.)+10.);return textureLod(uN3,(i+f+.5)*.015625,0.).r;}
float n2(vec2 p){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);return textureLod(uN3,vec3((i+f+.5)*.015625,.0078125),0.).r;}
float fbm3(`);

/* sky-view table: azimuth across, elevation up, finer near the horizon */
export const SKYUV = `
const float PI=3.14159265;
vec2 skyUV(vec3 d){float e=asin(clamp(d.y,-1.,1.))/(PI*.5);return vec2(atan(d.x,-d.z)/(2.*PI)+.5,.5+.5*sign(e)*sqrt(abs(e)));}
`;

/* Everything a lit surface needs: one sun or moon with soft shadows, sky light from the sky table, stone lanterns by inverse square. */
export const LIGHT = `
uniform vec3 uCam,uLd,uLc,uStarAmb;uniform float uT;uniform sampler2D uSky;uniform sampler2DShadow uShadow;uniform mat4 uSM;uniform vec4 uLamp[14];uniform vec3 uLampC;uniform float uClip;uniform vec4 uWind;
vec3 amb(vec3 n){vec2 u=skyUV(normalize(n+vec3(0,.0001,0)));vec3 s=textureLod(uSky,u,4.6).rgb;s=mix(vec3(dot(s,vec3(.25,.6,.15))),s,.60);return s*PI*1.12+uStarAmb*(.35+.65*(n.y*.5+.5));}
float shadowAt(vec3 P,vec3 N){vec4 q=uSM*vec4(P+N*.035+uLd*.02,1.);vec3 s=q.xyz*.5+.5;if(s.x<.002||s.x>.998||s.y<.002||s.y>.998||s.z>1.)return 1.;
 vec2 tx=1./vec2(textureSize(uShadow,0));float a=fract(sin(dot(P.xz+P.y,vec2(12.9898,78.233)))*43758.5453)*6.283;mat2 r=mat2(cos(a),sin(a),-sin(a),cos(a))*mat2(tx.x,0,0,tx.y);
 float v=0.;v+=textureLod(uShadow,vec3(s.xy+r*vec2(.4,.2),s.z),0.);v+=textureLod(uShadow,vec3(s.xy+r*vec2(-1.1,.6),s.z),0.);v+=textureLod(uShadow,vec3(s.xy+r*vec2(.5,-1.5),s.z),0.);v+=textureLod(uShadow,vec3(s.xy+r*vec2(-.7,-1.),s.z),0.);v+=textureLod(uShadow,vec3(s.xy+r*vec2(1.6,.9),s.z),0.);v+=textureLod(uShadow,vec3(s.xy+r*vec2(-.1,1.9),s.z),0.);
 float e=smoothstep(.40,.49,max(abs(s.x-.5),abs(s.y-.5)));return mix(v/6.,1.,e);}
float shadow1(vec3 P){vec4 q=uSM*vec4(P,1.);vec3 s=q.xyz*.5+.5;if(s.x<.002||s.x>.998||s.y<.002||s.y>.998||s.z>1.)return 1.;return textureLod(uShadow,s,0.);}
float ggx(float nh,float a){float d=nh*nh*(a*a-1.)+1.;return a*a/(PI*d*d);}
vec3 lampsD(vec3 P,vec3 N,float wrap,out vec3 Ld){vec3 c=vec3(0);Ld=vec3(0);for(int i=0;i<14;i++){vec4 l=uLamp[i];if(l.w<=0.)continue;vec3 d=l.xyz-P;float r2=dot(d,d);if(r2>260.)continue;d*=inversesqrt(r2);float k=l.w/(r2+.05)*smoothstep(260.,120.,r2)*max((dot(N,d)+wrap)/(1.+wrap),0.);c+=uLampC*k;Ld+=d*k;}return c;}
/* diffuse + GGX highlight + light through thin things (trans) */
vec3 lit(vec3 P,vec3 N,vec3 alb,float rough,float ao,vec3 trans,float sh){
 vec3 V=normalize(uCam-P);float nl=dot(N,uLd);vec3 H=normalize(uLd+V);float a=rough*rough;
 vec3 c=alb/PI*(uLc*sh*max(nl,0.)+amb(N)*ao);
 c+=trans/PI*uLc*sh*max(-nl,0.)*(.35+.65*pow(max(dot(-V,uLd),0.),3.))*1.6;
 float nv=max(dot(N,V),.05);float F=.04+.96*pow(1.-max(dot(H,V),0.),5.);
 if(nl>0.)c+=uLc*sh*min(ggx(max(dot(N,H),0.),a)*F/(4.*mix(nv*nl,1.,.5*a+.1)),8.)*nl;
 vec3 Ld;vec3 lp=lampsD(P,N,.15,Ld);c+=alb/PI*lp*mix(1.,ao,.5);
 float ll=length(Ld);if(ll>1e-5){vec3 L=Ld/ll;vec3 h=normalize(L+V);c+=uLampC*ll*min(ggx(max(dot(N,h),0.),a)*(.04+.96*pow(1.-max(dot(h,V),0.),5.))*.25,4.);if(dot(trans,vec3(1))>0.)c+=trans/PI*uLampC*ll*max(-dot(N,L),0.)*.8;}
 vec3 R=reflect(-V,N);float Fe=.04+(max(1.-rough,.04)-.04)*pow(1.-nv,5.);c+=(textureLod(uSky,skyUV(R),1.+rough*4.).rgb+uStarAmb*.15)*Fe*ao*(1.-rough*.7);
 return c;}
/* one wind for the whole garden: a slow lean plus gusts that travel across the ground. uWind = direction xz, strength, gust phase */
vec2 windAt(vec2 p,float t){float g=.5+.5*sin(dot(p,uWind.xy)*.22-t*.9+1.7*sin(dot(p,vec2(-uWind.y,uWind.x))*.13+t*.17));float g2=.5+.5*sin(dot(p,uWind.xy)*.61-t*2.1+sin(p.x*.31+p.y*.27));/* lulls and fresher spells roll through, so it never settles into a beat */float q=dot(p,vec2(-uWind.y,uWind.x)),l=.62+.38*sin(dot(p,uWind.xy)*.05-t*.29+2.2*sin(t*.071+q*.035));vec2 v=uWind.xy+vec2(-uWind.y,uWind.x)*.28*sin(t*.43+q*.11+dot(p,uWind.xy)*.07);return v*uWind.z*1.45*l*(.25+.75*g*g+.35*g2);}
`;

/* bump from a scalar height using screen derivatives (Mikkelsen) */
export const BUMP = `
vec3 bump(vec3 P,vec3 N,float h,float k){vec3 dx=dFdx(P),dy=dFdy(P);float hx=dFdx(h),hy=dFdy(h);vec3 r1=cross(dy,N),r2=cross(N,dx);float det=dot(dx,r1);vec3 g=sign(det)*(hx*r1+hy*r2);return normalize(abs(det)*N-g*k);}
`;
