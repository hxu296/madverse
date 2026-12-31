const {chromium}=await import('playwright');
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
try{
  const page=await browser.newPage();
  const url=new URL('/',process.env.URL||'http://127.0.0.1:5174/').href;
  await page.route(url,r=>r.fulfill({contentType:'text/html',body:'<main></main>'}));
  await page.goto(url);
  await page.evaluate(async ids=>{
    const {RoomLink}=await import('/src/room-link.js');
    const ctx=new AudioContext();await ctx.resume();
    const tracks=ids.map(()=>{
      const tone=ctx.createOscillator(),dest=ctx.createMediaStreamDestination();
      tone.connect(dest);tone.start();
      return dest.stream.getAudioTracks()[0]
    });
    const wait=async fn=>{
      const end=performance.now()+10000;
      while(!await fn()){
        if(performance.now()>end)throw Error('Timeout '+fn);
        await new Promise(r=>setTimeout(r,50))
      }
    };
    for(const early of [false,true]){
      const links=ids.map((id,i)=>new RoomLink({remote:ids[1-i],iceServers:[],
        send:([,gen,type,sdp])=>links[1-i].handle([id,gen,type,sdp],i===1)
      }));
      const enable=()=>Promise.all(links.map((l,i)=>l.setAudioTrack(tracks[i],early?100+i:5)));
      const start=links[0].start(1);
      if(early)await enable();
      await start;
      await wait(()=>links.every(l=>l.pc?.remoteDescription&&l.pc.signalingState==='stable'));
      await wait(()=>links.every(l=>l.open));
      if(!early)await enable();
      await wait(()=>links.every((l,i)=>l.audioSender?.track===tracks[i]&&
        l.pc.getTransceivers()[0]?.currentDirection==='sendrecv'&&l.pc.signalingState==='stable'));
      await wait(async()=> (await Promise.all(links.map(async l=>l.audioSender&&
        l.pc.signalingState==='stable'&&[...await l.pc.getStats()].some(([,s])=>
          s.type==='inbound-rtp'&&s.kind==='audio'&&s.packetsReceived>2)))).every(Boolean));
      for(const l of links){
        await l.setAudioTrack(null);
        if(!l.open||l.audioSender.track)throw Error('Mute failed')
      }
      for(const l of links)l.close()
    }
    await ctx.close();
  },['a'.repeat(24),'b'.repeat(24)]);
  console.log('Chromium negotiated bidirectional audio for early and simultaneous activation with RTP in both directions.')
}finally{await browser.close()}
