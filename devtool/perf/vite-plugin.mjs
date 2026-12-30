import {execFileSync} from 'node:child_process';
import {mkdirSync,writeFileSync,renameSync,readdirSync,readFileSync,existsSync} from 'node:fs';
import {join,resolve} from 'node:path';

const SAFE_FILE=/^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}-[0-9]{2}-[0-9]{2}Z-[0-9a-z]{4,12}-[0-9a-f]{6}\.json$/;
const MAX_BYTES=2*1024*1024;

function readGitMeta(cwd){
  const git=(...args)=>{
    try{return execFileSync('git',args,{cwd,encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim()}
    catch{return ''}
  };
  const commit=git('rev-parse','HEAD')||'unknown';
  const commitShort=commit!=='unknown'?commit.slice(0,7):'nogit';
  const dirty=Boolean(git('status','--porcelain'));
  return {commit,commitShort,dirty};
}

function aggregateLogsForHeatmap(logsDir){
  const points=[];
  let sessions=0;
  const files=[];
  if(!existsSync(logsDir))return {sessions:0,files:[],points:[]};
  for(const name of readdirSync(logsDir).filter(f=>f.endsWith('.json')).sort()){
    let data;
    try{data=JSON.parse(readFileSync(join(logsDir,name),'utf8'))}catch{continue}
    if(!Array.isArray(data?.spikes))continue;
    sessions++;
    files.push(name);
    const commit=data.game?.commitShort||'unknown';
    const gpu=data.device?.gpu||'GPU';
    for(const sp of data.spikes){
      const loc=sp?.location;
      if(!loc||!Number.isFinite(loc.x)||!Number.isFinite(loc.z)||loc.interior)continue;
      points.push({
        file:name,x:loc.x,z:loc.z,
        dtMs:sp.dtMs||0,tag:sp.tag||'gpu',title:sp.title||sp.tag||'Stutter',
        area:loc.area||'Campus',count:sp.count||1,commit,gpu,
      });
    }
  }
  return {sessions,files,points};
}

function attachPerfMiddleware(middlewares,logsDir){
  middlewares.use('/__madverse_perf/logs',(req,res,next)=>{
    if(req.method!=='GET')return next();
    try{
      const summary=aggregateLogsForHeatmap(logsDir);
      res.statusCode=200;
      res.setHeader('Content-Type','application/json');
      res.setHeader('Cache-Control','no-store');
      res.end(JSON.stringify(summary));
    }catch{
      res.statusCode=500;res.end('{}');
    }
  });
  middlewares.use('/__madverse_perf/log',(req,res,next)=>{
    if(req.method!=='POST')return next();
    const chunks=[];
    let size=0;
    req.on('data',chunk=>{
      size+=chunk.length;
      if(size>MAX_BYTES){req.destroy();res.statusCode=413;res.end();return}
      chunks.push(chunk);
    });
    req.on('end',()=>{
      if(size>MAX_BYTES)return;
      try{
        const raw=Buffer.concat(chunks).toString('utf8');
        const payload=JSON.parse(raw);
        const file=payload?.file;
        const data=payload?.data;
        if(typeof file!=='string'||!SAFE_FILE.test(file)||!data||typeof data!=='object'){
          res.statusCode=400;res.end('invalid perf log payload');return;
        }
        mkdirSync(logsDir,{recursive:true});
        const target=join(logsDir,file);
        const tmp=target+'.tmp';
        writeFileSync(tmp,JSON.stringify(data,null,2)+'\n','utf8');
        renameSync(tmp,target);
        res.statusCode=204;res.end();
      }catch{
        res.statusCode=400;res.end('bad json');
      }
    });
  });
}

export function perfDevtoolPlugin(){
  let logsDir=resolve(process.cwd(),'devtool/perf/logs');
  let meta=readGitMeta(process.cwd());
  return {
    name:'madverse-perf-devtool',
    config(cfg){
      const root=cfg.root?resolve(cfg.root):process.cwd();
      logsDir=join(root,'devtool/perf/logs');
      meta=readGitMeta(root);
      return {
        define:{
          __MADVERSE_PERF_META__:JSON.stringify(meta),
        }
      };
    },
    configureServer(server){
      attachPerfMiddleware(server.middlewares,logsDir);
    },
    configurePreviewServer(server){
      attachPerfMiddleware(server.middlewares,logsDir);
    },
  };
}
