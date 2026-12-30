import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {gunzipSync,gzipSync} from 'node:zlib';
import {sheets} from '../src/atlas-pixels.js';
import {packedHeight,packHeight} from '../src/height-pack.js';

const read=path=>readFileSync(new URL('../public/'+path,import.meta.url));
export function heightAsset(){
  const {bounds:[x,z,X,Z]}=JSON.parse(gunzipSync(read('world/campus.gz')));
  const raw=gunzipSync(read('world/height.gz')),cols=(X-x)/2+1;
  if(raw.length!==cols*((Z-z)/2+1)*2)throw Error('Height grid and survey extents differ');
  const words=new Int16Array(raw.buffer,raw.byteOffset,raw.length/2);
  return gzipSync(packHeight(words,cols))
}

// Only the hosted build needs a second encoding of the survey. Keep
// world/height.gz available to older tabs and the offline package.
export function startupAssets(){
  return {
    name:'campus-startup',
    apply:'build',
    generateBundle(){
      this.emitFile({type:'asset',fileName:packedHeight,source:heightAsset()})
    },
    transformIndexHtml(html,{bundle}){
      // Version each startup file independently. The title and entry
      // module share the keys without another network round trip.
      const versions={};
      function stamp(path){
        const data=bundle[path]?.source??read(path);
        versions[path]=createHash('sha256').update(data).digest('hex').slice(0,16)
      }
      for(const name of ['campus','height','backdrop','light','afternoon','visitors'])
        stamp('world/'+name+'.gz');
      stamp(packedHeight);
      stamp('art/woodland.gz');
      for(const folder of ['art/','art/compact/']){
        stamp(folder+'visitors.bin');
        for(const name of [...sheets,'daylight','afternoon','treeline','treeline-late','woods','woodland'])
          stamp(folder+name+'.webp')
      }
      return [{tag:'script',injectTo:'head',children:'globalThis.MENDOTA_ASSETS='+JSON.stringify(versions)}]
    }
  }
}
