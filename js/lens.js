import * as T from "three";

// What a camera adds to the bare room: sunlight made visible by the air it
// crosses, dimness where surfaces crowd together, and a soft bloom. The air
// is stepped through at a fraction of the size against the sun's own shadow
// map, so the shafts fall exactly where the arches and leaves let them.
const cover = "varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}";
const depths = `
  uniform sampler2D depth;
  uniform vec2 range;
  float away(vec2 p){float z=textureLod(depth,p,0.).x;return range.x*range.y/(range.y-z*(range.y-range.x));}`;

export function lens(renderer, scene, camera, sun) {
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2)),
    stage = new T.Scene(),
    eye = new T.Camera();
  quad.frustumCulled = false;
  stage.add(quad);
  const half = { type: T.HalfFloatType, depthBuffer: false };
  const picture = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, samples: 4 });
  picture.depthTexture = new T.DepthTexture(1, 1, T.UnsignedIntType);
  const air = new T.WebGLRenderTarget(1, 1, half),
    still = new T.WebGLRenderTarget(1, 1, half),
    glow = [0, 1].map(() => new T.WebGLRenderTarget(1, 1, half));
  const range = { value: new T.Vector2(camera.near, camera.far) },
    depth = { value: picture.depthTexture },
    texel = { value: new T.Vector2() },
    small = { value: new T.Vector2() },
    tan = { value: new T.Vector2() };
  const make = (uniforms, fragmentShader, defines = {}) =>
    new T.ShaderMaterial({ uniforms, defines, vertexShader: cover, fragmentShader, depthTest: false, depthWrite: false });
  const march = make(
    {
      range,
      depth,
      tan,
      shade: { value: null },
      toSun: { value: new T.Matrix4() },
      world: { value: camera.matrixWorld },
      sun: { value: new T.Vector3() },
      time: { value: 0 },
    },
    `#include <packing>
    ${depths}
    uniform sampler2D shade;
    uniform mat4 toSun,world;
    uniform vec3 sun;
    uniform vec2 tan;
    uniform float time;
    varying vec2 st;
    float hash(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
    float dust(vec3 p){
      vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
      return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
        mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1)),f.x),f.y),f.z);
    }
    void main(){
      vec2 cell=mod(gl_FragCoord.xy,4.);
      // A 4 by 4 ordered pattern; the blur after this averages exactly one.
      vec4 r0=vec4(0,8,2,10),r1=vec4(12,4,14,6),r2=vec4(3,11,1,9),r3=vec4(15,7,13,5);
      vec4 row=cell.y<1.?r0:cell.y<2.?r1:cell.y<3.?r2:r3;
      float jitter=((cell.x<1.?row.x:cell.x<2.?row.y:cell.x<3.?row.z:row.w)+.5)/16.;
      float z=away(st);
      vec3 ray=vec3((st*2.-1.)*tan,-1.);
      vec3 from=world[3].xyz,dir=(world*vec4(ray,0.)).xyz;
      // Only the air between the viewer and just past the arcade is lit.
      float end=min(z,(from.z+1.1)/max(.05,-dir.z)),start=.9;
      float ds=(end-start)/float(STEPS),sum=0.;
      if(end>start)for(int i=0;i<STEPS;i++){
        vec3 p=from+dir*(start+ds*(float(i)+jitter));
        vec4 q=toSun*vec4(p,1.);
        float open=q.x<0.||q.x>1.||q.y<0.||q.y>1.?1.:step(q.z-.0008,unpackRGBAToDepth(textureLod(shade,q.xy,0.)));
        float thick=.42+1.25*dust(p*vec3(.9,1.1,.9)+vec3(-.05,.03,.02)*time)*dust(p*2.3+time*.06);
        sum+=open*thick*exp(-.10*max(0.,p.y));
      }
      float len=length(dir),c=dot(dir/len,sun);
      const float g=.62;
      float phase=(1.-g*g)/pow(1.+g*g-2.*g*c,1.5)*.0796+.028;
      float ao=1.;
      #ifdef CROWD
      if(z<range.y*.6){
        vec3 here=vec3(ray.xy*z,z);
        vec2 e=vec2(dFdx(st.x),dFdy(st.y));
        vec3 r=vec3((st+vec2(e.x,0.))*2.-1.,1.),l=vec3((st-vec2(e.x,0.))*2.-1.,1.),u=vec3((st+vec2(0.,e.y))*2.-1.,1.),d=vec3((st-vec2(0.,e.y))*2.-1.,1.);
        float zr=away(st+vec2(e.x,0.)),zl=away(st-vec2(e.x,0.)),zu=away(st+vec2(0.,e.y)),zd=away(st-vec2(0.,e.y));
        vec3 dx=abs(zr-z)<abs(zl-z)?vec3(r.xy*tan,1.)*zr-here:here-vec3(l.xy*tan,1.)*zl;
        vec3 dy=abs(zu-z)<abs(zd-z)?vec3(u.xy*tan,1.)*zu-here:here-vec3(d.xy*tan,1.)*zd;
        vec3 n=normalize(cross(dx,dy));if(n.z>0.)n=-n;
        float shut=0.;
        for(int i=0;i<10;i++){
          float a=2.399963*(float(i)+jitter*10.),rad=.24*pow((float(i)+.5)/10.,.8);
          vec2 q=st+vec2(cos(a),sin(a))*rad/(z*tan*2.);
          vec3 v=vec3((q*2.-1.)*tan,1.)*away(q)-here;
          float far=dot(v,v);
          shut+=max(0.,dot(v,n)-.012)/(far+.004)*max(0.,1.-far/.16)*.085;
        }
        ao=max(.16,1.-1.3*shut);
      }
      #endif
      gl_FragColor=vec4(sum*ds*len*phase*.33,ao,z,1.);
    }`,
    { STEPS: 30, CROWD: "" },
  );
  const settle = make(
    { map: { value: air.texture }, small },
    `uniform sampler2D map;uniform vec2 small;varying vec2 st;
    void main(){
      vec3 here=textureLod(map,st,0.).xyz;vec2 sum=vec2(0.);float w=0.;
      for(int y=-2;y<2;y++)for(int x=-2;x<2;x++){
        vec3 t=textureLod(map,st+(vec2(x,y)+.5-.5)*small,0.).xyz;
        float k=exp(-abs(t.z-here.z)*(6./(.5+here.z*.3)));
        sum+=t.xy*k;w+=k;
      }
      gl_FragColor=vec4(sum/max(w,.001),here.z,1.);
    }`,
  );
  const bright = make(
    { map: { value: picture.texture }, texel },
    `uniform sampler2D map;uniform vec2 texel;varying vec2 st;
    void main(){
      vec3 sum=vec3(0.);
      for(int y=-1;y<=1;y+=2)for(int x=-1;x<=1;x+=2){
        vec3 c=min(textureLod(map,st+vec2(x,y)*texel*2.,0.).rgb,vec3(4.));
        sum+=c*smoothstep(.62,1.5,max(c.r,max(c.g,c.b)));
      }
      gl_FragColor=vec4(sum*.25,1.);
    }`,
  );
  const spread = make(
    { map: { value: null }, by: { value: new T.Vector2() } },
    `uniform sampler2D map;uniform vec2 by;varying vec2 st;
    void main(){
      vec3 sum=vec3(0.);float w=0.;
      for(int i=-9;i<=9;i++){float k=exp(-float(i*i)/26.);sum+=texture2D(map,st+by*float(i)).rgb*k;w+=k;}
      gl_FragColor=vec4(sum/w,1.);
    }`,
  );
  const develop = make(
    { map: { value: picture.texture }, air: { value: still.texture }, glow: { value: glow[0].texture }, depth, range, small },
    `${depths}
    uniform sampler2D map,air,glow;uniform vec2 small;varying vec2 st;
    float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
    void main(){
      vec3 c=texture2D(map,st).rgb;
      float z=away(st),w=.0001;vec2 a=vec2(0.,.0001);
      vec2 q=st/small-.5,i=floor(q),f=q-i;
      for(int y=0;y<2;y++)for(int x=0;x<2;x++){
        vec3 t=textureLod(air,(i+vec2(x,y)+.5)*small,0.).xyz;
        float k=(x==0?1.-f.x:f.x)*(y==0?1.-f.y:f.y)*exp(-abs(t.z-z)*(4./(.5+z*.3)))+.0002;
        a+=t.xy*k;w+=k;
      }
      a/=w;
      // The eye adapts to an even veil and keeps the shafts.
      a.x=max(0.,a.x-.10)*2.1+a.x*.08;a.x/=1.+1.7*a.x;
      c*=mix(vec3(a.y),vec3(1.),vec3(.16,.13,.12)*(1.-a.y));
      // Lit air shows against shade and all but disappears against the sky.
      c+=vec3(1.,.72,.43)*a.x*pow(1.-min(1.,dot(c,vec3(.3,.55,.15))),2.);
      c+=texture2D(glow,st).rgb*.17;
      // Highlights roll off, everything under them keeps its colour.
      float m=max(c.r,max(c.g,c.b)),k=.74;
      if(m>k){float s=k+(1.-k)*(1.-exp(-(m-k)/(1.-k)));c=mix(c*s/m,vec3(s),.32*smoothstep(1.,3.2,m));}
      vec2 v=st-.5;c*=1.-.30*dot(v,v);
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
      gl_FragColor.rgb+=(hash(gl_FragCoord.xy)-.5)*.014;
    }`,
  );
  const run = (material, target) => {
    quad.material = material;
    renderer.setRenderTarget(target);
    renderer.render(stage, eye);
  };
  return {
    picture,
    resize(w, h, pace) {
      picture.setSize(w, h);
      const by = pace ? 3 : 2;
      const a = Math.ceil(w / by),
        b = Math.ceil(h / by);
      air.setSize(a, b);
      still.setSize(a, b);
      glow.forEach((t) => t.setSize(Math.ceil(w / 6), Math.ceil(h / 6)));
      texel.value.set(1 / w, 1 / h);
      small.value.set(1 / a, 1 / b);
      tan.value.y = Math.tan((camera.fov * Math.PI) / 360);
      tan.value.x = tan.value.y * camera.aspect;
      march.defines.STEPS = pace ? 16 : 30;
      if (pace) delete march.defines.CROWD;
      march.needsUpdate = true;
    },
    render(time) {
      renderer.setRenderTarget(picture);
      renderer.render(scene, camera);
      const u = march.uniforms;
      u.time.value = time;
      u.shade.value = sun.shadow.map.texture;
      u.toSun.value = sun.shadow.matrix;
      u.sun.value.subVectors(sun.position, sun.target.position).normalize();
      run(march, air);
      run(settle, still);
      run(bright, glow[1]);
      spread.uniforms.map.value = glow[1].texture;
      spread.uniforms.by.value.set(6 / picture.width, 0);
      run(spread, glow[0]);
      spread.uniforms.map.value = glow[0].texture;
      spread.uniforms.by.value.set(0, 6 / picture.height);
      run(spread, glow[1]);
      develop.uniforms.glow.value = glow[1].texture;
      run(develop, null);
    },
  };
}
