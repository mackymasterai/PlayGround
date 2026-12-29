(() => {
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');
  const ui = Object.fromEntries(['arenaFrame','roundLabel','timerText','timerWrap','alivePips','aliveText','roster','playerCount','statusText','centerMessage','countdownOverlay','countdownNumber','resultOverlay','resultKicker','resultTitle','resultText','resultButton','startOverlay','startButton','mobilePass','soundToggle'].map(id => [id, document.getElementById(id)]));
  const W = 1000, H = 640;
  const colors = ['#d6ff4f','#ff6e79','#6bd6ff','#c38aff','#ffb957','#75e0bd'];
  const players = [
    {name:'YOU', tag:'THE CHALLENGER', color:colors[0], skin:'#f3c7a6', hair:'#252633', cap:'none'},
    {name:'Roxy', tag:'FAST HANDS', color:colors[1], skin:'#d59876', hair:'#292332', cap:'hair'},
    {name:'Milo', tag:'SNEAKY ONE', color:colors[2], skin:'#edc9a9', hair:'#49362b', cap:'cap'},
    {name:'Zee', tag:'NO FEAR', color:colors[3], skin:'#b97c5d', hair:'#151922', cap:'hair'},
    {name:'Pip', tag:'WILD CARD', color:colors[4], skin:'#f0c99e', hair:'#c37c3a', cap:'beanie'},
    {name:'Ace', tag:'LAST LAUGH', color:colors[5], skin:'#dcae8c', hair:'#2b2626', cap:'none'}
  ];
  let dpr=1, cw=0, ch=0, scale=1, offsetX=0, offsetY=0;
  let phase='menu', last=0, elapsed=0, round=1, fuse=18, fuseMax=18, holder=1, passCooldown=0, bombGrace=0;
  let countdown=0, winner=-1, muted=false, audio=null, messageTime=0, shake=0, flash=0, gameTime=0;
  let passAnim=null, particles=[], sparks=[], keys=new Set(), touchDirs=new Set();
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  const rand=(a,b)=>a+Math.random()*(b-a);
  const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  function resize(){
    const r=canvas.getBoundingClientRect(); dpr=Math.min(window.devicePixelRatio||1,2);
    cw=Math.max(1,r.width);ch=Math.max(1,r.height);canvas.width=Math.round(cw*dpr);canvas.height=Math.round(ch*dpr);
    scale=Math.min(cw/W,ch/H);offsetX=(cw-W*scale)/2;offsetY=(ch-H*scale)/2;
  }
  window.addEventListener('resize',resize); resize();
  function sound(freq=440,duration=.08,type='sine',volume=.045,slide=0){
    if(muted)return;try{audio=audio||new (window.AudioContext||window.webkitAudioContext)();if(audio.state==='suspended')audio.resume();const o=audio.createOscillator(),g=audio.createGain();o.type=type;o.frequency.setValueAtTime(freq,audio.currentTime);if(slide)o.frequency.exponentialRampToValueAtTime(Math.max(30,freq+slide),audio.currentTime+duration);g.gain.setValueAtTime(volume,audio.currentTime);g.gain.exponentialRampToValueAtTime(.001,audio.currentTime+duration);o.connect(g);g.connect(audio.destination);o.start();o.stop(audio.currentTime+duration);}catch(e){}
  }
  function toast(text){ui.centerMessage.textContent=text;ui.centerMessage.classList.add('show');messageTime=1.35;}
  function resetPlayers(){
    players.forEach((p,i)=>{const a=i/players.length*Math.PI*2-Math.PI/2;p.x=500+Math.cos(a)*255;p.y=326+Math.sin(a)*190;p.vx=0;p.vy=0;p.alive=true;p.heading=a+Math.PI;p.stun=0;p.lastPass=0;});
    holder=Math.floor(Math.random()*players.length);if(holder===0&&Math.random()<.48)holder=1+Math.floor(Math.random()*(players.length-1));
    fuse=fuseMax=rand(17,21);passCooldown=0;bombGrace=1.1;passAnim=null;particles=[];sparks=[];shake=0;flash=0;
  }
  function startGame(){
    ui.startOverlay.classList.add('hidden');ui.arenaFrame.classList.remove('controls-enabled');ui.resultOverlay.hidden=true;round=1;elapsed=0;gameTime=0;resetPlayers();phase='countdown';countdown=3;ui.countdownOverlay.hidden=false;ui.countdownNumber.textContent='3';ui.statusText.textContent='GET READY';
    sound(540,.1,'sine',.04);renderRoster();
  }
  function beginRound(){phase='playing';ui.arenaFrame.classList.add('controls-enabled');ui.countdownOverlay.hidden=true;ui.statusText.textContent='FUSE IS LIVE';sound(760,.18,'triangle',.04);toast(`${players[holder].name} HAS THE BOMB`);}
  function getAlive(){return players.map((p,i)=>p.alive?i:-1).filter(i=>i>=0)}
  function passBomb(from,to,playerAction=false){
    if(phase!=='playing'||holder!==from||!players[to]?.alive||passCooldown>0||bombGrace>0)return false;
    const a=players[from],b=players[to],d=dist(a,b);if(d>190)return false;
    holder=to;passCooldown=.48;bombGrace=.42;passAnim={x1:a.x,y1:a.y-25,x2:b.x,y2:b.y-26,t:0};
    a.lastPass=gameTime;b.lastPass=gameTime;particles.push(...burst((a.x+b.x)/2,(a.y+b.y)/2,b.color,8));
    sound(playerAction?560:430,.11,'triangle',.035,playerAction?320:130);toast(playerAction?'NICE PASS!':`${a.name.toUpperCase()} PASSED IT`);return true;
  }
  function tryPlayerPass(){
    if(phase!=='playing'||!players[0].alive||holder!==0)return;
    const nearby=getAlive().filter(i=>i!==0).map(i=>({i,d:dist(players[0],players[i])})).sort((a,b)=>a.d-b.d);
    if(nearby.length&&nearby[0].d<190){passBomb(0,nearby[0].i,true)}else{toast('GET CLOSER TO PASS');sound(180,.07,'square',.018,-35)}
  }
  function burst(x,y,color,n=12){const out=[];for(let i=0;i<n;i++){const a=rand(0,Math.PI*2),s=rand(30,180);out.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,life:rand(.25,.75),max:.75,size:rand(2,5),color});}return out}
  function explode(){
    const x=players[holder].x,y=players[holder].y;particles.push(...burst(x,y,'#ffb84f',65),...burst(x,y,'#ff5d70',42));flash=1;shake=18;sound(80,.75,'sawtooth',.09,-55);players[holder].alive=false;players[holder].stun=999;
    toast(`${players[holder].name.toUpperCase()} GOT POPPED`);renderRoster();
    const alive=getAlive();if(alive.length<=1){phase='result';winner=alive.length?alive[0]:-1;setTimeout(showResult,850)}else{holder=alive[Math.floor(Math.random()*alive.length)];fuse=rand(15,20);fuseMax=fuse;passCooldown=0;bombGrace=1.25;setTimeout(()=>{if(phase==='playing')toast(`${players[holder].name.toUpperCase()} HAS IT — PASS!`)},550)}
  }
  function showResult(){
    if(phase!=='result')return;ui.arenaFrame.classList.remove('controls-enabled');ui.resultOverlay.hidden=false;
    const won=winner===0;ui.resultKicker.textContent=won?'LAST ONE STANDING':'THAT\'S A WRAP';ui.resultTitle.textContent=won?'You beat the fuse.':winner>=0?`${players[winner].name} takes it.`:'Everybody got popped.';ui.resultText.textContent=won?'Clean hands. Cooler head. Absolute champion.':'The fuse had other plans. Fancy another round?';ui.resultButton.innerHTML='PLAY AGAIN <span>↻</span>';ui.statusText.textContent=won?'VICTORY — NICE WORK':'ROUND COMPLETE';ui.resultButton.focus({preventScroll:true});renderRoster();
  }
  function renderRoster(){
    const alive=getAlive();ui.playerCount.textContent=String(alive.length).padStart(2,'0');ui.aliveText.textContent=`${alive.length} IN`;
    ui.alivePips.innerHTML=players.map(p=>`<i class="${p.alive?'':'out'}"></i>`).join('');
    ui.roster.innerHTML=players.map((p,i)=>`<div class="roster-row ${i===0?'is-you':''} ${!p.alive?'eliminated':''} ${p.alive&&i===holder&&phase==='playing'?'holding':''}"><span class="avatar-chip" style="background:${p.color}24;color:${p.color}">${['✦','◉','⌁','✿','✧','◆'][i]}</span><span class="roster-name">${p.name}${i===0?' (you)':''}<small>${p.alive?p.tag:'ELIMINATED'}</small></span><span class="roster-state">${!p.alive?'OUT':(i===holder&&phase==='playing'?'● HOLDING':i===0?'YOU':'IN')}</span></div>`).join('');
  }
  function inputVector(){let x=0,y=0;if(keys.has('ArrowLeft')||keys.has('a')||keys.has('A')||touchDirs.has('left'))x--;if(keys.has('ArrowRight')||keys.has('d')||keys.has('D')||touchDirs.has('right'))x++;if(keys.has('ArrowUp')||keys.has('w')||keys.has('W')||touchDirs.has('up'))y--;if(keys.has('ArrowDown')||keys.has('s')||keys.has('S')||touchDirs.has('down'))y++;const l=Math.hypot(x,y)||1;return{x:x/l,y:y/l,moving:!!(x||y)}}
  function update(dt){
    gameTime+=dt;if(messageTime>0){messageTime-=dt;if(messageTime<=0)ui.centerMessage.classList.remove('show')}
    if(phase==='countdown'){countdown-=dt;const n=Math.max(1,Math.ceil(countdown));ui.countdownNumber.textContent=countdown<=0?'GO':n;if(countdown<=0){beginRound()}return}
    if(phase!=='playing')return;
    elapsed+=dt;passCooldown=Math.max(0,passCooldown-dt);bombGrace=Math.max(0,bombGrace-dt);if(passAnim){passAnim.t=Math.min(1,passAnim.t+dt/.24);if(passAnim.t>=1)passAnim=null}
    const input=inputVector(),me=players[0];if(me.alive){const speed=270;me.vx+=(input.x*speed-me.vx)*Math.min(1,dt*12);me.vy+=(input.y*speed-me.vy)*Math.min(1,dt*12);me.x+=me.vx*dt;me.y+=me.vy*dt;if(input.moving){me.heading=Math.atan2(input.y,input.x)+Math.PI/2;}}
    const alive=getAlive();
    for(const i of alive){if(i===0)continue;const p=players[i];let tx=500,ty=320;
      if(i===holder){let threat=alive.filter(j=>j!==i).map(j=>players[j]).sort((a,b)=>dist(p,a)-dist(p,b))[0];if(threat){const dx=p.x-threat.x,dy=p.y-threat.y,l=Math.hypot(dx,dy)||1;tx=p.x+dx/l*210;ty=p.y+dy/l*210;}}
      else{const h=players[holder],d=dist(p,h);if(d>120){tx=h.x+(p.x-h.x)*.22;ty=h.y+(p.y-h.y)*.22}else{const other=alive.filter(j=>j!==i&&j!==holder).map(j=>players[j]).sort((a,b)=>dist(p,a)-dist(p,b))[0];if(other){tx=p.x+(p.x-other.x)*.16;ty=p.y+(p.y-other.y)*.16}else{tx=p.x+Math.cos(i*8+gameTime)*80;ty=p.y+Math.sin(i*8+gameTime)*80;}}}
      const dx=tx-p.x,dy=ty-p.y,l=Math.hypot(dx,dy)||1,sp=i===holder?136:rand(86,110);p.vx+=(dx/l*sp-p.vx)*Math.min(1,dt*2.7);p.vy+=(dy/l*sp-p.vy)*Math.min(1,dt*2.7);p.x+=p.vx*dt;p.y+=p.vy*dt;if(Math.hypot(p.vx,p.vy)>12)p.heading=Math.atan2(p.vy,p.vx)+Math.PI/2;
    }
    // Players stay inside the padded ring; soft boundaries turn into a playful bounce.
    for(const i of alive){const p=players[i];const nx=(p.x-500)/385,ny=(p.y-323)/244,q=nx*nx+ny*ny;if(q>1){p.x=500+nx/Math.sqrt(q)*385;p.y=323+ny/Math.sqrt(q)*244;p.vx*= -.46;p.vy*= -.46;}}
    if(holder!==0&&players[holder].alive&&bombGrace<=0&&passCooldown<=0){const target=alive.filter(i=>i!==holder&&i!==0).map(i=>({i,d:dist(players[holder],players[i])})).filter(o=>o.d<54).sort((a,b)=>a.d-b.d)[0];if(target&&Math.random()<dt*2.3)passBomb(holder,target.i,false)}
    // An AI may hand it straight back only after moving away, so the exchange stays readable.
    if(holder!==0&&players[holder].alive&&bombGrace<=0&&passCooldown<=0){const target=alive.filter(i=>i!==holder&&i!==0).map(i=>({i,d:dist(players[holder],players[i])})).filter(o=>o.d<72).sort((a,b)=>a.d-b.d)[0];if(target&&Math.random()<dt*.75)passBomb(holder,target.i,false)}
    fuse-=dt;ui.timerText.textContent=Math.max(0,fuse).toFixed(1);const urgent=fuse<5;ui.timerWrap.classList.toggle('urgent',urgent);if(urgent&&Math.floor(fuse*3)!==Math.floor((fuse+dt)*3))sound(urgent?700:450,.04,'square',.015,-130);
    if(fuse<=0){explode();renderRoster()}
    if(passCooldown===0&&holder===0&&players[0].alive){const close=alive.some(i=>i!==0&&dist(me,players[i])<190);if(close&&Math.floor(gameTime*2)!==Math.floor((gameTime-dt)*2))sound(180,.025,'sine',.004)}
    particles=particles.filter(p=>p.life>0);for(const p of particles){p.x+=p.vx*dt;p.y+=p.vy*dt;p.vx*=Math.pow(.08,dt);p.vy*=Math.pow(.08,dt);p.life-=dt}
    flash=Math.max(0,flash-dt*1.6);shake=Math.max(0,shake-dt*36);
    if(Math.floor(elapsed*3)!==Math.floor((elapsed-dt)*3))renderRoster();
    ui.statusText.textContent=urgent?'FUSE GETTING HOT':holder===0?'YOU HAVE THE BOMB':'KEEP YOUR EYES OPEN';document.querySelector('.status-light').classList.toggle('playing',!urgent);document.querySelector('.status-light').classList.toggle('danger',urgent);
  }
  function roundedRect(x,y,w,h,r){ctx.beginPath();ctx.roundRect(x,y,w,h,r)}
  function drawBackground(t){
    let g=ctx.createLinearGradient(0,0,0,H);g.addColorStop(0,'#1c2433');g.addColorStop(.52,'#202838');g.addColorStop(1,'#141a27');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
    // Arena architecture and the softly lit crowd.
    ctx.save();ctx.fillStyle='#111723';ctx.beginPath();ctx.ellipse(500,325,450,280,0,0,Math.PI*2);ctx.fill();
    for(let row=0;row<4;row++){ctx.beginPath();ctx.ellipse(500,298,410-row*20,210-row*11,0,Math.PI,Math.PI*2);ctx.strokeStyle=['#354052','#2f394a','#293344','#222c3c'][row];ctx.lineWidth=15;ctx.stroke();}
    for(let row=0;row<3;row++){const rx=395-row*24,ry=198-row*13;for(let i=0;i<57;i++){const a=Math.PI+(i+.3*(row%2))/57*Math.PI;const x=500+Math.cos(a)*rx,y=298+Math.sin(a)*ry;ctx.fillStyle=['#778297','#bc6371','#d4b96c','#6eb5bd','#9573bd','#556b87'][(i*7+row*3)%6];ctx.globalAlpha=.43+((i+row)%3)*.1;ctx.beginPath();ctx.arc(x,y,2.4+(i%4)*.35,0,Math.PI*2);ctx.fill();}}ctx.globalAlpha=1;
    ctx.restore();
    // Floor as an illuminated oval ring.
    ctx.save();ctx.shadowColor='#88c7ce';ctx.shadowBlur=28;ctx.fillStyle='#273747';ctx.beginPath();ctx.ellipse(500,326,389,247,0,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;
    let floor=ctx.createRadialGradient(500,270,20,500,326,450);floor.addColorStop(0,'#53636a');floor.addColorStop(.56,'#384a53');floor.addColorStop(1,'#202e3a');ctx.fillStyle=floor;ctx.beginPath();ctx.ellipse(500,326,373,233,0,0,Math.PI*2);ctx.fill();
    ctx.save();ctx.beginPath();ctx.ellipse(500,326,373,233,0,0,Math.PI*2);ctx.clip();
    for(let i=-5;i<7;i++){ctx.beginPath();ctx.moveTo(500+i*100,80);ctx.lineTo(500+i*175,580);ctx.strokeStyle='#d5e0dc';ctx.globalAlpha=.035;ctx.lineWidth=1;ctx.stroke()}ctx.globalAlpha=1;
    ctx.strokeStyle='#d9e3ce';ctx.globalAlpha=.13;ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(500,326,248,152,0,0,Math.PI*2);ctx.stroke();ctx.beginPath();ctx.ellipse(500,326,70,43,0,0,Math.PI*2);ctx.stroke();ctx.globalAlpha=1;
    // Central emblem.
    ctx.save();ctx.translate(500,326);ctx.rotate(-.08);ctx.globalAlpha=.16;ctx.strokeStyle='#d6ff4f';ctx.lineWidth=3;ctx.beginPath();ctx.arc(0,0,41,0,Math.PI*2);ctx.stroke();for(let i=0;i<8;i++){ctx.rotate(Math.PI/4);ctx.beginPath();ctx.moveTo(0,-26);ctx.lineTo(0,-39);ctx.stroke()}ctx.restore();
    // Floor lights and subtle scuff markings.
    for(let i=0;i<24;i++){let a=i/24*Math.PI*2;let x=500+Math.cos(a)*355,y=326+Math.sin(a)*218;ctx.fillStyle=i%3===0?'#d6ff4f':'#e5e9d8';ctx.globalAlpha=.5;ctx.beginPath();ctx.arc(x,y,2,0,Math.PI*2);ctx.fill()}ctx.globalAlpha=1;ctx.restore();
    ctx.strokeStyle='#a5d2d3';ctx.globalAlpha=.34;ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(500,326,376,236,0,0,Math.PI*2);ctx.stroke();ctx.globalAlpha=1;ctx.restore();
    // Overhead beams.
    ctx.save();ctx.globalAlpha=.045;for(let i=0;i<3;i++){ctx.fillStyle='#c9f3e5';ctx.beginPath();ctx.moveTo(170+i*330,0);ctx.lineTo(70+i*350,370);ctx.lineTo(340+i*240,370);ctx.closePath();ctx.fill()}ctx.restore();
    // Small arena edge lettering and LED bands.
    ctx.save();ctx.font='9px "DM Mono", monospace';ctx.fillStyle='#a7b3b4';ctx.globalAlpha=.45;ctx.textAlign='center';ctx.fillText('KEEP IT MOVING  ✳  KEEP IT MOVING  ✳  KEEP IT MOVING',500,592);ctx.restore();
  }
  function drawPlayer(p,i,t){
    const running=Math.hypot(p.vx,p.vy)>24?Math.sin(t*13+i)*2.3:Math.sin(t*3+i)*.7;
    ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.heading||0);
    // floor shadow
    ctx.fillStyle='#09101970';ctx.beginPath();ctx.ellipse(1,15,20,9,0,0,Math.PI*2);ctx.fill();
    // legs
    ctx.strokeStyle='#202633';ctx.lineWidth=7;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(-6,7);ctx.lineTo(-7+running,16);ctx.moveTo(6,7);ctx.lineTo(7-running,16);ctx.stroke();
    // body
    ctx.fillStyle=p.color;ctx.beginPath();ctx.ellipse(0,0,13,16,0,0,Math.PI*2);ctx.fill();ctx.fillStyle='#ffffff33';ctx.beginPath();ctx.ellipse(-4,-5,4,8,-.4,0,Math.PI*2);ctx.fill();
    // arms
    ctx.strokeStyle=p.skin;ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(-10,-2);ctx.lineTo(-15,5+running);ctx.moveTo(10,-2);ctx.lineTo(15,5-running);ctx.stroke();
    // head and face
    ctx.fillStyle=p.skin;ctx.beginPath();ctx.arc(0,-14,9,0,Math.PI*2);ctx.fill();ctx.fillStyle=p.hair;
    if(p.cap==='beanie'){ctx.beginPath();ctx.arc(0,-17,9,Math.PI,Math.PI*2);ctx.lineTo(9,-14);ctx.lineTo(-9,-14);ctx.fill();ctx.fillRect(-8,-18,16,3)}
    else if(p.cap==='cap'){ctx.beginPath();ctx.arc(0,-17,9,Math.PI,Math.PI*2);ctx.lineTo(11,-15);ctx.lineTo(-8,-14);ctx.fill()}
    else if(p.cap==='hair'){ctx.beginPath();ctx.arc(0,-18,9,Math.PI,Math.PI*2);ctx.lineTo(7,-14);ctx.lineTo(2,-16);ctx.lineTo(-2,-12);ctx.lineTo(-7,-15);ctx.fill()}
    ctx.fillStyle='#222630';ctx.beginPath();ctx.arc(-3,-14,1.1,0,Math.PI*2);ctx.arc(3,-14,1.1,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#9f6254';ctx.lineWidth=1;ctx.beginPath();ctx.arc(0,-11,2.3,.15,Math.PI-.15);ctx.stroke();
    if(i===0){ctx.strokeStyle='#ffffff';ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(0,0,19,0,Math.PI*2);ctx.stroke();}
    if(i===holder&&phase==='playing'&&p.alive){
      const bob=Math.sin(t*10)*2;ctx.save();ctx.translate(0,-39+bob);ctx.rotate(Math.sin(t*8)*.1);
      ctx.shadowColor='#ff5d70';ctx.shadowBlur=18;ctx.fillStyle='#21232a';ctx.beginPath();ctx.ellipse(0,0,10,12,0,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;
      ctx.fillStyle='#353844';ctx.beginPath();ctx.ellipse(-3,-4,4,6,-.35,0,Math.PI*2);ctx.fill();ctx.fillStyle='#ff5d70';ctx.beginPath();ctx.arc(0,0,2.5,0,Math.PI*2);ctx.fill();
      ctx.strokeStyle='#c8c0a3';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(1,-10);ctx.quadraticCurveTo(3,-16,8,-12);ctx.stroke();ctx.fillStyle='#ffc45e';ctx.beginPath();ctx.arc(9,-12,2+Math.sin(t*20)*1,0,Math.PI*2);ctx.fill();
      ctx.restore();ctx.strokeStyle='#ff6976';ctx.globalAlpha=.45+Math.sin(t*12)*.15;ctx.setLineDash([3,5]);ctx.lineWidth=1;ctx.beginPath();ctx.arc(0,0,27,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);ctx.globalAlpha=1;
    }
    // player name tag
    ctx.rotate(-(p.heading||0));ctx.textAlign='center';ctx.font=`600 ${i===0?11:10}px Outfit, sans-serif`;ctx.fillStyle=i===holder&&phase==='playing'?'#ff8088':'#f4f1e9';ctx.shadowColor='#111';ctx.shadowBlur=5;ctx.fillText(i===0?'YOU':p.name,0,31);ctx.shadowBlur=0;
    ctx.restore();
  }
  function drawPass(t){if(!passAnim)return;const q=passAnim.t,x=passAnim.x1+(passAnim.x2-passAnim.x1)*q,y=passAnim.y1+(passAnim.y2-passAnim.y1)*q-Math.sin(q*Math.PI)*52;ctx.save();ctx.translate(x,y);ctx.shadowColor='#ff6376';ctx.shadowBlur=19;ctx.fillStyle='#22242d';ctx.beginPath();ctx.arc(0,0,10,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;ctx.fillStyle='#ff6976';ctx.beginPath();ctx.arc(0,0,2.6,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#e3d2a8';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(4,-7);ctx.quadraticCurveTo(10,-14,13,-8);ctx.stroke();ctx.fillStyle='#ffd064';ctx.beginPath();ctx.arc(14,-8,3,0,Math.PI*2);ctx.fill();ctx.restore()}
  function draw(t){
    if(!cw||!ch)return;ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,cw,ch);ctx.save();ctx.translate(offsetX,offsetY);ctx.scale(scale,scale);
    if(shake>0)ctx.translate(rand(-shake,shake),rand(-shake,shake));drawBackground(t);
    // Particles beneath the characters.
    for(const p of particles){ctx.globalAlpha=clamp(p.life/p.max,0,1);ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(p.x,p.y,p.size,0,Math.PI*2);ctx.fill()}ctx.globalAlpha=1;
    const sorted=players.map((p,i)=>({p,i})).filter(o=>o.p.alive).sort((a,b)=>a.p.y-b.p.y);for(const o of sorted)drawPlayer(o.p,o.i,t);drawPass(t);
    if(flash>0){ctx.fillStyle=`rgba(255,235,191,${flash*.48})`;ctx.fillRect(0,0,W,H)}
    // Start screen ambiance has a preview bomb pulse.
    if(phase==='menu'){const p=players[1],bob=Math.sin(t*2)*4;ctx.save();ctx.translate(735,313+bob);ctx.shadowColor='#ff6478';ctx.shadowBlur=34;ctx.fillStyle='#22242d';ctx.beginPath();ctx.arc(0,0,22,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;ctx.strokeStyle='#d9c9a1';ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(4,-19);ctx.quadraticCurveTo(11,-36,23,-25);ctx.stroke();ctx.fillStyle='#ffcb62';ctx.beginPath();ctx.arc(24,-25,4+Math.sin(t*8)*1.5,0,Math.PI*2);ctx.fill();ctx.restore()}
    ctx.restore();
  }
  function frame(now){const dt=Math.min(.04,(now-last)/1000||0);last=now;update(dt);draw(now/1000);requestAnimationFrame(frame)}requestAnimationFrame(frame);
  window.addEventListener('keydown',e=>{if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key))e.preventDefault();keys.add(e.key);if(e.code==='Space'){e.preventDefault();tryPlayerPass()}if(e.key==='Enter'&&phase==='menu')startGame();if(e.key==='Enter'&&phase==='result')startGame()});window.addEventListener('keyup',e=>keys.delete(e.key));window.addEventListener('blur',()=>{keys.clear();touchDirs.clear()});
  ui.startButton.addEventListener('click',startGame);ui.resultButton.addEventListener('click',startGame);ui.mobilePass.addEventListener('pointerdown',e=>{e.preventDefault();tryPlayerPass()});
  document.querySelectorAll('.dpad button').forEach(button=>{const dir=button.dataset.dir;button.addEventListener('pointerdown',e=>{e.preventDefault();button.setPointerCapture(e.pointerId);touchDirs.add(dir)});button.addEventListener('pointerup',()=>touchDirs.delete(dir));button.addEventListener('pointercancel',()=>touchDirs.delete(dir));button.addEventListener('lostpointercapture',()=>touchDirs.delete(dir));});
  ui.soundToggle.addEventListener('click',()=>{muted=!muted;ui.soundToggle.textContent=muted?'♫̸':'♫';ui.soundToggle.style.color=muted?'#777f92':'#d6ff4f';ui.soundToggle.setAttribute('aria-label',muted?'Turn sound on':'Turn sound off');if(!muted)sound(580,.08)});
  resetPlayers();players.forEach(p=>p.alive=true);renderRoster();
})();
