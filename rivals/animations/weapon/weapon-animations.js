// RIVALS first-person weapon animation controller.
// Presentation only: shooting, raycasting, ammo and networking remain in game.js.
const damp = (a,b,s,dt) => a + (b-a) * (1-Math.exp(-s*Math.min(dt,.05)));

export function startWeaponReload(group,duration=1.15) {
  if(!group) return;
  group.userData.reloadT=duration;
  group.userData.reloadDuration=duration;
}
export function finishWeaponReload(group) {
  if(!group) return;
  group.userData.reloadT=0;
}

export function updateWeaponAnimation(group,dt,state={}) {
  if(!group) return;
  const p=group.userData.parts||{}, t=state.time||0;
  const kick=group.userData.kick||0;
  const duration=group.userData.reloadDuration||1.15;
  const reloadT=Math.max(0,group.userData.reloadT||0);
  if (reloadT > 0) group.userData.reloadT = Math.max(0, reloadT - dt);
  group.userData.kick=Math.max(0,kick-dt*2.8);

  const moving=state.moving?1:0, sprint=state.sprinting?1:0, airborne=state.airborne?1:0;
  const dash=state.dash||0;
  const breath=Math.sin(t*1.55), micro=Math.sin(t*2.7+.8);
  let x=.22+Math.sin(t*.72)*.0025+Math.sin(t*8.5)*.014*moving+Math.sin(t*12.5)*.024*sprint;
  let y=-.2+breath*.003+micro*.0015+Math.abs(Math.cos(t*8.5))*.018*moving+Math.abs(Math.cos(t*12.5))*.03*sprint;
  let z=-.45+Math.sin(t*.8)*.003;
  let rx=breath*.008+moving*Math.sin(t*8.5)*.018;
  let ry=-.05+Math.sin(t*.65)*.008;
  let rz=-.02+Math.sin(t*4.25)*.006*moving;

  // Damped firing impulse and shoulder recovery.
  y+=kick*.11; z+=kick*.19; rx-=kick*.72;
  y-=airborne*.025; rx+=airborne*.045;
  y+=(state.landingDip||0)*.55;
  x-=dash*.10; y-=dash*.18; z+=dash*.10; rx+=dash*.38; rz-=dash*.62;

  if(state.aiming){x+=.012;y-=.035;z+=.025;rx-=.055;}

  if(reloadT>0){
    const progress=1-reloadT/duration;
    const dip=Math.sin(Math.min(1,progress*1.35)*Math.PI);
    x-=.035*dip;y-=.10*dip;z+=.055*dip;rx+=.34*dip;rz+=.12*dip;
    if(p.magazinePivot){
      p.magazinePivot.position.y=damp(p.magazinePivot.position.y,-.13-.22*dip,13,dt);
      p.magazinePivot.rotation.x=damp(p.magazinePivot.rotation.x,.38*dip,13,dt);
    }
    if(p.leftArmPivot){
      p.leftArmPivot.rotation.x=damp(p.leftArmPivot.rotation.x,-.22*dip,10,dt);
      p.leftArmPivot.rotation.z=damp(p.leftArmPivot.rotation.z,.18*dip,10,dt);
    }
  }else{
    if(p.magazinePivot){
      p.magazinePivot.position.y=damp(p.magazinePivot.position.y,-.13,12,dt);
      p.magazinePivot.rotation.x=damp(p.magazinePivot.rotation.x,0,12,dt);
    }
    if(p.leftArmPivot){
      p.leftArmPivot.rotation.x=damp(p.leftArmPivot.rotation.x,0,10,dt);
      p.leftArmPivot.rotation.z=damp(p.leftArmPivot.rotation.z,0,10,dt);
    }
  }

  group.position.x=damp(group.position.x,x,15,dt);
  group.position.y=damp(group.position.y,y,15,dt);
  group.position.z=damp(group.position.z,z,15,dt);
  group.rotation.x=damp(group.rotation.x,rx,17,dt);
  group.rotation.y=damp(group.rotation.y,ry,12,dt);
  group.rotation.z=damp(group.rotation.z,rz,15,dt);

  if(p.rightArmPivot){
    p.rightArmPivot.rotation.x=damp(p.rightArmPivot.rotation.x,-kick*.12+sprint*.045,12,dt);
    p.rightArmPivot.rotation.z=damp(p.rightArmPivot.rotation.z,sprint*.035,12,dt);
  }
  if(p.leftArmPivot&&reloadT<=0)
    p.leftArmPivot.rotation.x=damp(p.leftArmPivot.rotation.x,moving*Math.sin(t*8.5)*.018,10,dt);

  const glow=p.optic?.getObjectByName('optic-top-glow');
  if(glow?.material) glow.material.emissiveIntensity=1.1+(Math.sin(t*2.4)+1)*.16;
}
