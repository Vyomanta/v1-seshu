import * as THREE from 'three';

export const FlareShader = {
  name: "FlareShader",
  uniforms: {
    tDiffuse: { value: null },
    uTexel: { value: new THREE.Vector2(1, 1) },
    uFlare: { value: 0.03 },
    uThreshold: { value: 1.5 },
    uLength: { value: 0.8 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main(){
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    precision highp float;
    uniform sampler2D tDiffuse;
    uniform vec2 uTexel;
    uniform float uFlare, uThreshold, uLength;
    varying vec2 vUv;

    vec3 bright(vec2 uv){
      vec3 c = texture2D(tDiffuse, uv).rgb;
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      return c * max(l - uThreshold, 0.0) / max(l, 1e-4);
    }

    vec3 streak(vec2 dir){
      vec3 acc = vec3(0.0);
      float wsum = 0.0;
      vec2 stepVec = dir * uTexel * (uLength * 1.75);
      for(int i = 1; i <= 10; i++){
        float t = float(i) / 10.0;
        float omt = 1.0 - t;
        float w = omt * omt * omt;
        vec2 o = stepVec * float(i);
        acc += w * bright(vUv + o) * vec3(1.0, 0.96, 0.93);
        acc += w * bright(vUv - o) * vec3(0.93, 0.96, 1.0);
        wsum += 2.0 * w;
      }
      return acc / wsum;
    }

    void main(){
      vec4 base = texture2D(tDiffuse, vUv);
      if(uFlare <= 0.0){ gl_FragColor = base; return; }
      vec3 star = max(streak(vec2(1.0, 0.0)) + streak(vec2(0.0, 1.0)), vec3(0.0));
      gl_FragColor = vec4(base.rgb + star * uFlare * 2.0, 1.0);
    }
  `
};

export const stoneVertex = `
varying vec3 vLocal;
varying vec3 vNormal;
void main(){
  vLocal = position;
  vNormal = normal;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const stoneFragment = `
precision highp float;
uniform vec3 uLocalCam;
uniform float uHighlight;
uniform float uOpacity;
uniform vec3 uColorTint;
varying vec3 vLocal;
varying vec3 vNormal;

uniform float uIor, uDispersion, uExposure, uContrast;
uniform float uExactEntry;
uniform int uMaxBounces;
uniform int uPlaneCount;
uniform vec4 uPlanes[96]; // xyz = outward unit normal, w = offset (dot(n,x) <= w inside)
uniform mat3 uEnvRot;

uniform sampler2D uEnvironment;
vec3 environment(vec3 d){
  d = normalize(d);
  vec2 uv = vec2(atan(d.z, d.x) * 0.15915494309 + 0.5, asin(clamp(d.y, -1.0, 1.0)) * 0.31830988618 + 0.5);
  return texture2D(uEnvironment, uv).rgb;
}

float grayEnvLuma(vec3 d){
  vec3 c = environment(uEnvRot * d);
  return dot(c, vec3(0.299, 0.587, 0.114));
}

bool intersectHull(vec3 ro, vec3 rd, out float tN, out vec3 nN, out float tF, out vec3 nF){
  tN = -1e9; tF = 1e9; nN = vec3(0.0); nF = vec3(0.0);
  for(int i = 0; i < 96; i++){
    if(i >= uPlaneCount) break;
    vec4 pl = uPlanes[i]; vec3 n = pl.xyz; float w = pl.w;
    float denom = dot(n, rd);
    float side = dot(n, ro) - w;
    if(abs(denom) < 1e-6){
      if(side > 0.0) return false;
    } else {
      float t = -side / denom;
      if(denom < 0.0){
        if(t > tN){ tN = t; nN = n; }
      } else {
        if(t < tF){ tF = t; nF = n; }
      }
    }
  }
  return tF >= tN && tF > 0.0;
}

// Fast exit-only convex hull intersection for rays originating inside the crystal
bool intersectHullExit(vec3 ro, vec3 rd, out float tF, out vec3 nF){
  tF = 1e9; nF = vec3(0.0);
  for(int i = 0; i < 96; i++){
    if(i >= uPlaneCount) break;
    vec4 pl = uPlanes[i];
    float denom = dot(pl.xyz, rd);
    if(denom > 1e-6){
      float t = (pl.w - dot(pl.xyz, ro)) / denom;
      if(t < tF){
        tF = t;
        nF = pl.xyz;
      }
    }
  }
  return tF < 1e8 && tF > 0.0;
}

float schlick(vec3 ray, vec3 n, float ior){
  float r0 = (1.0 - ior) / (1.0 + ior);
  r0 *= r0;
  float x = 1.0 - max(dot(-ray, n), 0.0);
  float x2 = x * x;
  return clamp(r0 + (1.0 - r0) * (x2 * x2 * x), 0.0, 0.94);
}

float traceChannel(vec3 hitPos, vec3 rd, vec3 nN, float ior, float reflectedLuma){
  vec3 ray = refract(rd, nN, 1.0 / ior);
  if(dot(ray, ray) < 1e-6) ray = reflect(rd, nN);
  vec3 pos = hitPos;
  float transmitted = 0.0;
  int maxB = uMaxBounces > 0 ? uMaxBounces : 5;
  for(int b = 0; b < 5; b++){
    float eF; vec3 outN;
    vec3 o = pos + ray * 0.0015;
    if(!intersectHullExit(o, ray, eF, outN)){
      transmitted = grayEnvLuma(ray) * 0.85;
      break;
    }
    vec3 exitPos = o + ray * eF;
    vec3 exitRay = refract(ray, -outN, ior);
    if(dot(exitRay, exitRay) > 1e-6){
      transmitted = grayEnvLuma(exitRay) * 0.85;
      break;
    }
    ray = reflect(ray, outN);
    pos = exitPos;
    if(b >= maxB - 1){
      transmitted = grayEnvLuma(ray) * 0.85;
      break;
    }
  }
  float f = schlick(rd, nN, ior) * 0.65; // Softened Fresnel reflectance
  return mix(transmitted, reflectedLuma, f);
}

vec3 traceDiamondHDR(vec3 ro, vec3 rd){
  vec3 hitPos = vLocal;
  vec3 nN = normalize(vNormal);
  if(uExactEntry > 0.5){
    float tN, tF; vec3 hN, hF;
    bool hit = intersectHull(ro, rd, tN, hN, tF, hF);
    if(hit && dot(hN, hN) > 0.25 && tN >= 0.0){
      nN = hN;
      hitPos = ro + rd * tN;
    }
  }
  if(dot(rd, nN) > 0.0) nN = -nN;
  float reflectedLuma = grayEnvLuma(reflect(rd, nN)) * 0.55; // Shared single surface reflection

  float spread = 0.032 * uDispersion;
  vec3 col;
  col.r = traceChannel(hitPos, rd, nN, uIor + spread * 0.25, reflectedLuma);
  col.g = traceChannel(hitPos, rd, nN, uIor + spread * 0.75, reflectedLuma);
  col.b = traceChannel(hitPos, rd, nN, uIor + spread, reflectedLuma);
  col = (col - 0.5) * uContrast + 0.5;
  return max(col * uExposure, vec3(0.0)) * uColorTint;
}

void main(){
  vec3 rd = normalize(vLocal - uLocalCam);
  vec3 col = traceDiamondHDR(uLocalCam, rd);
  vec3 base = col / (1.0 + col);
  float l = dot(col, vec3(0.299, 0.587, 0.114));
  vec3 glint = col * smoothstep(1.0, 4.0, l) * uHighlight;
  gl_FragColor = vec4(base + glint, uOpacity);
}
`;

