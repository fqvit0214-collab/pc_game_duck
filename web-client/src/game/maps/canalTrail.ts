import type { Actor3D } from '../three3d/choreography3d';
import { DUCK_LINE_SPACING } from '../three3d/choreography3d';
import { world2DTo3D, type Point3D } from '../three3d/coords3d';
import { FARM_DECK } from './mapConfigs';

export interface DuckPose extends Point3D {
  yaw: number;
  height?: number;
  nod?: number;
}

const center = world2DTo3D(FARM_DECK.x+FARM_DECK.w/2,FARM_DECK.y+FARM_DECK.h/2);
const laneZ = center.z + FARM_DECK.h / 40 + 1.14;

function smooth(value: number) {
  const t = Math.min(1, Math.max(0, value));
  return t * t * (3 - 2 * t);
}

// Keep a short history in distance units. Reversing direction retraces the
// actual approach instead of spinning a long train around the avatar.
export class CanalTrail {
  private points: Point3D[] = [];
  private remaining = 0;
  private blend = 0;

  clear() {
    this.points.length=0;
    this.remaining=0;
    this.blend=0;
  }

  sample(a:Actor3D, dt:number):DuckPose[] | undefined {
    const first=this.points[0];
    if(first && Math.hypot(first.x-a.x,first.z-a.z)>2) this.clear();
    const near=Math.abs(a.x-center.x)<8 && Math.abs(a.z-center.z)<4.8;
    const count=a.escortDucks.length+1;
    if(near) this.remaining=count*DUCK_LINE_SPACING+2;
    const last=this.points[0];
    const delta=last ? Math.hypot(a.x-last.x,a.z-last.z) : 0;
    if (!last) {
      // Seed the real formation so the first step after a teleport cannot
      // sweep the last duck across the entire bridge.
      this.points.push({x:a.x,z:a.z});
      const followers = [{x:a.duckX,z:a.duckZ}, ...a.escortDucks];
      for (const duck of followers) {
        const p = this.points[this.points.length-1];
        if (Math.hypot(p.x-duck.x,p.z-duck.z)>.025) this.points.push({x:duck.x,z:duck.z});
      }
    } else if (delta>.025) {
      this.points.unshift({x:a.x,z:a.z});
      if(!near) this.remaining=Math.max(0,this.remaining-delta);
    }
    const capacity = Math.max(480, count*36);
    if(this.points.length>capacity) this.points.length=capacity;
    if (!this.remaining) {
      this.blend=0;
      return undefined;
    }
    this.blend=Math.min(1,this.blend+dt*2.5);

    const out:DuckPose[]=[];
    let step=1,walked=0;
    for(let i=0;i<count;i++) {
      const dist=(i+1)*DUCK_LINE_SPACING;
      let x=a.x-dist*Math.sin(a.yaw), z=a.z-dist*Math.cos(a.yaw);
      let yaw=a.yaw;
      while(step<this.points.length) {
        const p=this.points[step-1],q=this.points[step];
        const segment=Math.hypot(q.x-p.x,q.z-p.z);
        if(walked+segment>=dist) {
          yaw=Math.atan2(p.x-q.x,p.z-q.z);
          const t=(dist-walked)/segment;
          x=p.x+(q.x-p.x)*t;
          z=p.z+(q.z-p.z)*t;
          break;
        }
        walked+=segment;
        step++;
      }
      if(step>=this.points.length && this.points.length>1) {
        const p=this.points[step-1],q=this.points[step-2];
        const k=(dist-walked)/Math.hypot(p.x-q.x,p.z-q.z);
        x=p.x+(p.x-q.x)*k;
        z=p.z+(p.z-q.z)*k;
      }
      // Split at the bank. Ducklings swim just south of the deck and
      // rejoin the owner's track when each one has passed the rail.
      const mix=smooth((7.4-Math.abs(x-center.x))/3.3)*smooth((5.8-Math.abs(z-center.z))/2.1);
      // Give the returning ducks room to pass their tail on a U-turn.
      const lane=laneZ-.38*Math.sin(yaw);
      z+=(lane-z)*mix;
      if (this.blend<1) {
        const oldX=i===0?a.duckX:a.escortDucks[i-1].x;
        const oldZ=i===0?a.duckZ:a.escortDucks[i-1].z;
        const gain=dt/(.4*(1-this.blend)+dt);
        x=oldX+(x-oldX)*gain;
        z=oldZ+(z-oldZ)*gain;
      }
      out.push({x,z,yaw});
    }
    return out;
  }
}
