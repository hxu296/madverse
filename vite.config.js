import {execFileSync} from 'node:child_process';
import {lightingLab} from './devtool/lab/vite-plugin.mjs';
import {defineConfig} from 'vite';
import {visitorAssets} from './scripts/visitor-packs.mjs';
import {perfDevtoolPlugin} from './devtool/perf/vite-plugin.mjs';

function buildMeta(){
  let sha='unknown';
  try{
    sha=execFileSync('git',['rev-parse','--short','HEAD'],{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim()||'unknown';
  }catch{}
  return {
    __BUILD_SHA__:JSON.stringify(sha),
    __BUILD_DATE__:JSON.stringify(new Date().toISOString().slice(0,10))
  }
}

// Strip full-line comments and leading indentation inside WGSL/GLSL template
// literals during production builds so the single-chunk entry stays comfortably
// below Chromium's 6.25 MiB in-memory HTTP cache entry limit.
function compactShaders(){
  const tpl=/`(?:[^`\\]|\\.)*`/gs;
  const shader=/\b(?:vec3f|vec3|gl_FragColor|@fragment|@vertex)\b/;
  const compact=text=>text.replace(/^[ \t]*\/\/[^\n]*\n?/gm,l=>l.includes('${')?l:'')
    .replace(/^[ \t]+/gm,'').replace(/\n{2,}/g,'\n');
  return {
    name:'compact-shaders',
    apply:'build',
    renderChunk(code){
      return code.replace(tpl,m=>m.length>200&&shader.test(m)&&!/https?:\/\//.test(m)?compact(m):m)
    }
  }
}

export default defineConfig(({mode})=>({
  base:'./',
  define:buildMeta(),
  plugins:[visitorAssets(),perfDevtoolPlugin(),compactShaders(),mode==='lab'&&lightingLab()],
  build:{
    outDir:mode==='lab'?'dist-lab':mode==='pages'?'dist-pages':'dist',
    // Only Pages carries previous hashed chunks across releases.
    manifest:mode==='pages',
    rolldownOptions:{output:{codeSplitting:mode==='pages'}},
    modulePreload:false,
    assetsInlineLimit:190000,
    cssCodeSplit:false,
    chunkSizeWarningLimit:1150,
    target:'es2022',
  }
}));
