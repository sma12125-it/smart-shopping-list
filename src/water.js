const FS = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 uRes;uniform float uQ,uT,uS,uL,uK,uA,uAmp,uG,uN;uniform vec2 uC,uI;uniform vec3 uD[8];uniform vec3 uW1,uW2,uI1,uI2;
vec2 g2(vec2 p){vec3 a=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));a+=dot(a,a.yzx+33.33);return fract((a.xx+a.yz)*a.zy)*2.-1.;}
float gn(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*f*(f*(f*6.-15.)+10.);
 return mix(mix(dot(g2(i),f),dot(g2(i+vec2(1,0)),f-vec2(1,0)),u.x),mix(dot(g2(i+vec2(0,1)),f-vec2(0,1)),dot(g2(i+vec2(1,1)),f-vec2(1,1)),u.x),u.y);}
const mat2 M=mat2(1.6,1.2,-1.2,1.6);
float fb2(vec2 p){float s=.6*gn(p);p=M*p;return s+.25*gn(p);}
void main(){
 vec2 px=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y)/uQ; float t=uT;
 float f=0.,fd=0.;
 for(int i=0;i<7;i++){ float fi=float(i);
   float sp=(.13+.05*fi)*(1.+uK*2.4)*(mod(fi,2.)<.5?1.:-1.);
   float a=fi*.898+t*sp;
   float rad=uS*(.42+.38*fract(fi*.618))*(1.-uK*.45)*(1.+.12*sin(t*.23+fi*2.7));
   float tilt=fi*.7+.3*sin(t*.1);
   vec2 o=vec2(cos(a)*1.25,sin(a)*.62)*rad; o=vec2(o.x*cos(tilt)-o.y*sin(tilt)*.4,o.y+o.x*sin(tilt)*.25);
   o.y+=uL*uS*(.16+.12*sin(fi*1.3+t*1.6));
   float r=uS*(.30+.12*fract(fi*.371+.2)+.05*sin(t*.5+fi*1.9))*(1.+uG*.08);
   vec2 d=px-(uC+o); f+=r*r/(dot(d,d)+1.);
 }
 for(int i=0;i<8;i++){ vec3 D=uD[i]; if(D.z>.1){ vec2 d=px-D.xy; float c=D.z*D.z/(dot(d,d)+1.); f+=c; fd+=c; } }
 float di=length(px-uI); f+=sin(di*.065-t*7.)*exp(-di*.0045)*uAmp*.12*smoothstep(.2,1.,f);
 // حوضِ نورِ گرم و سایهٔ نرم زیرِ دَم، تا از زمینهٔ کرم جدا شود
 vec2 pq=(px-uC-vec2(0.,uS*1.12))/(uS*vec2(1.2,.36));
 float pl=exp(-dot(pq,pq)); vec2 sq=(px-uC-vec2(0.,uS*1.02))/(uS*vec2(.9,.22)); float sd=exp(-dot(sq,sq));
 vec4 under=vec4(uI1*pl*0.220,pl*0.220)*(1.-.5*uK)+vec4(vec3(.36,.22,.1)*sd*0.130,sd*0.130)*(1.-uK);
 if(f<.16){gl_FragColor=under;return;}
 vec2 q=(px-uC)/uS;
 float ang=uK*(1.9/(1.+dot(q,q))+t*1.8);
 float cs=cos(ang),sn=sin(ang); vec2 qs=mat2(cs,-sn,sn,cs)*q;
 float tt=t*(.32+uK*.5);
 // جریان: دو بار پیچش دامنه، آرام
 vec2 w=vec2(fb2(qs*.7+vec2(0.,tt*.22)),fb2(qs*.7+vec2(5.2,1.3)-vec2(tt*.18,0.)));
 // رشته‌های مارپیچ: زعفرانی که در آب هم زده شده؛ تابعِ جریان پیوسته، بی‌گره
 float rr=length(qs), th=atan(qs.y,qs.x);
 float tw=2.1+1.6*uK;
 float psi=th+tw*log(rr+.22)+1.15*fb2(qs*1.05+w*.9)-tt*.55;
 float psi2=th+(tw+.7)*log(rr+.22)+1.4*fb2(qs*1.3-w*.7+4.1)-tt*.7+1.9;
 float m1=smoothstep(-.18,.38,fb2(qs*.8+w*.6+7.3+tt*.05));   // شدت در طول رشته: جایی پر، جایی محو
 float c1=.5+.5*cos(psi*2.), c2=.5+.5*cos(psi2*3.);
 float r1=(pow(c1,6.)*.85+pow(c1,36.)*.6)*m1;                   // نوار ابریشمی: بدنهٔ پهن و مغزِ روشن
 float r2=pow(c2,22.)*(.32+.45*(1.-m1));
 float fadeC=smoothstep(.04,.42,rr);                           // مرکز صاف و روشن می‌ماند
 r1*=fadeC; r2*=fadeC;
 float veil=pow(c1,2.)*.16*m1*fadeC;
 float body=smoothstep(.22,1.9,f); body*=body*(3.-2.*body)*.5+.5*body;
 float depth=smoothstep(.6,3.,f);
 float core=exp(-dot(q,q)*.85), heart=exp(-dot(q,q)*2.4);
 float g1=1.-uK;
 // لایهٔ پشتی (پارالاکس): کندتر، پهن‌تر، کم‌رنگ‌تر؛ در «فکر» خاموش تا مارپیچ دست‌نخورده بماند
 vec2 qb=qs*.86+vec2(.05,-.035)*sin(t*.21);
 float rb=length(qb), psib=atan(qb.y,qb.x)+(tw-.6)*log(rb+.3)+1.3*w.y-tt*.38+2.6;
 float rB=pow(.5+.5*cos(psib*2.),4.)*smoothstep(.05,.5,rb)*g1;
 // سایه‌زنیِ درونی: همان رشته کمی جابه‌جا، برای برجستگی
 vec2 qo=qs+vec2(-.045,.045);
 float pso=atan(qo.y,qo.x)+tw*log(length(qo)+.22)+(psi-th-tw*log(rr+.22));
 float co=.5+.5*cos(pso*2.);
 float r1o=(pow(co,6.)*.85+pow(co,36.)*.6)*m1*fadeC;
 float sh=clamp((r1o-r1)*2.,-1.,1.)*g1;
 float ink=clamp(r1+r2*.6+veil,0.,1.)*(.85+.2*uK+.15*uG);
 ink*=smoothstep(.05,.55,body);                                   // رشته بیرونِ بدنه محو می‌شود، نه لکهٔ قهوه‌ای
 ink=max(ink,smoothstep(.25,.9,fd/f));
 vec3 water=mix(uW2,uW1,(.25+depth*.55)*.35);   // بی‌ته‌رنگِ سبزآبی تا با نارنجی خاکستری نشود
 vec3 heartC=mix(uI1,vec3(1.,.9,.7),0.300+.06*uG);
 vec3 col=mix(water,uI1,body*(0.380+.12*uN));                         // آبِ زعفرانی
 col=mix(col,heartC,core*0.850);                                       // قلبِ نارنجیِ گرم
 col=mix(col,vec3(1.,.965,.88),heart*0.450);                            // درخششِ مرکز
 col=mix(col,uI2,body*(1.-core)*(1.-ink)*0.450);                        // لبه‌های کهربایی
 col=mix(col,mix(uI1,uI2,.35),rB*0.550);
 vec3 inkC=mix(uI1,uI2,smoothstep(.4,1.1,r1)*.85);
 col=mix(col,inkC,min(1.,ink*1.150));
 col=mix(col,uI2*.92,0.350*max(sh,0.)); col=mix(col,vec3(1.,.93,.78),0.350*.7*max(-sh,0.));
 float a=body*(0.840+.12*core)+ink*body*.1+rB*body*.05;
 float halo=smoothstep(.16,.75,f)*(1.-body)*(.12+.12*uL+.10*uK+.14*uN+.22*uG);
 vec3 hc=mix(uW2,uI1,.7);
 float dz=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.;
 a=clamp(a,0.,.97);
 vec4 o=vec4(col*a+hc*halo+dz,a+halo);
 gl_FragColor=o+under*(1.-o.a);
}`;

const UNIFORMS = 'uRes uQ uT uS uL uK uA uAmp uG uN uC uI uD uW1 uW2 uI1 uI2'.split(' ');
const hex = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16) / 255);

// The saffron water as a WebGL program, or null when WebGL or the shader is unavailable (then the CSS blob shows).
export function water(canvas, pal, onLost) {
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const shader = (type, src) => {
    const o = gl.createShader(type);
    gl.shaderSource(o, src);
    gl.compileShader(o);
    return gl.getShaderParameter(o, gl.COMPILE_STATUS) ? o : null;
  };
  const vs = shader(gl.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}');
  const fs = shader(gl.FRAGMENT_SHADER, FS);
  if (!vs || !fs) return null;
  const pr = gl.createProgram();
  gl.attachShader(pr, vs);
  gl.attachShader(pr, fs);
  gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
  gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(pr, 'p');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = Object.fromEntries(UNIFORMS.map(k => [k, gl.getUniformLocation(pr, k)]));
  gl.uniform3fv(U.uW1, hex(pal.w1));
  gl.uniform3fv(U.uW2, hex(pal.w2));
  gl.uniform3fv(U.uI1, hex(pal.i1));
  gl.uniform3fv(U.uI2, hex(pal.i2));
  gl.uniform1f(U.uN, pal.N);
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); onLost(); });
  const drops = new Float32Array(24);
  return {
    size(w, h, q) {
      canvas.width = Math.max(1, Math.round(w * q));
      canvas.height = Math.max(1, Math.round(h * q));
      gl.viewport(0, 0, canvas.width, canvas.height);
    },
    draw({ t, cssWidth, cx, cy, S, L, K, A, amp, glow, ix, iy, list }) {
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(U.uRes, canvas.width, canvas.height);
      gl.uniform1f(U.uQ, canvas.width / cssWidth);
      gl.uniform1f(U.uT, t);
      gl.uniform2f(U.uC, cx, cy);
      gl.uniform1f(U.uS, S);
      gl.uniform1f(U.uL, L);
      gl.uniform1f(U.uK, K);
      gl.uniform1f(U.uA, A);
      gl.uniform1f(U.uAmp, amp);
      gl.uniform1f(U.uG, glow);
      gl.uniform2f(U.uI, ix, iy);
      drops.fill(0);
      list.slice(0, 8).forEach((d, i) => drops.set([d.x.p, d.y.p, d.r.p], i * 3));
      gl.uniform3fv(U.uD, drops);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}
