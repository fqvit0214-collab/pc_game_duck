import { randomUUID } from 'node:crypto';
import type { OnlinePlayerState } from './roomManager.js';

export type Activity = 'follow' | 'photo' | 'music';
export type Partner = Pick<OnlinePlayerState, 'userId' | 'nickname' | 'x' | 'y'>;
export interface PairState {
  id:string;
  kind:Activity;
  phase:'invite'|'active'|'finished'|'closed';
  room:string;
  members:[Partner,Partner];
  notes:number[];
  ready:string[];
  reason:string;
}
interface Session {
  clients:[string,string];
  view:PairState;
  timer?:ReturnType<typeof setTimeout>;
}

export class Pairs {
  private enabled = new Set<string>();
  private live = new Map<string,Session>();
  constructor(
    private readonly send:(client:string,event:string,value:unknown)=>void,
    private readonly peer:(id:string)=>OnlinePlayerState|undefined,
  ) {}

  private notify(session:Session) {
    for(const client of session.clients)this.send(client,'pair:state',session.view);
  }
  private close(session:Session,reason:string,finished=false){
    clearTimeout(session.timer);
    session.view.phase=finished?'finished':'closed';
    session.view.reason=reason;
    for(const client of session.clients)this.live.delete(client);
    this.notify(session);
  }
  private resetTimer(session:Session,ms:number){
    clearTimeout(session.timer);
    session.timer=setTimeout(()=>this.close(session,'等待超时，已恢复单人旅行'),ms);
    session.timer.unref();
  }
  leave(client:string,disable=true) {
    if(disable)this.enabled.delete(client);
    const session=this.live.get(client);
    if(session)this.close(session,'同行结束，可以继续自己的旅程');
  }
  handle(player:OnlinePlayerState,p:Record<string,unknown>) {
    const client=player.clientId;
    const fail=(error:string)=>({ok:false,error});
    if(p.action==='enable'){
      if(p.value===true)this.enabled.add(client);
      else this.leave(client);
      return {ok:true};
    }
    if(!this.enabled.has(client))return fail('请先开启双人同行');
    if(p.action==='start' || p.action==='home'){
      const friend=this.peer(String(p.target));
      if(!friend || friend.userId===player.userId || friend.roomId!==player.roomId)return fail('请先在同一张地图会合');
      if(!this.enabled.has(friend.clientId))return fail('对方还没有开启双人同行');
      if(p.action==='home'){
        this.leave(client,false);
        this.send(friend.clientId,'pair:home',{name:player.nickname});
        return {ok:true};
      }
      if(this.live.has(client)||this.live.has(friend.clientId))return fail('有一份邀请正在进行中');
      const kind=p.kind;
      if(kind!=='follow' && kind!=='photo' && kind!=='music')return fail('请选择同行方式');
      if(kind==='photo' && Math.hypot(player.x-friend.x,player.y-friend.y)>220){
        return fail('先和伙伴靠近一些，再邀请合影');
      }
      const profile=({userId,nickname,x,y}:OnlinePlayerState)=>({userId,nickname,x,y});
      const entry:Session={clients:[client,friend.clientId],view:{
        id:randomUUID(),kind,room:player.roomId,phase:'invite',
        members:[profile(player),profile(friend)],notes:[],ready:[],reason:''
      }};
      for(const id of entry.clients)this.live.set(id,entry);
      this.resetTimer(entry,20000);
      this.notify(entry);
      return {ok:true};
    }
    const s=this.live.get(client);
    if(!s || p.id!==s.view.id)return fail('这次邀请已结束');
    const v=s.view;
    const who=s.clients.indexOf(client);
    if(p.action==='end'){
      this.close(s,v.phase==='invite' && who===1?'对方谢绝了邀请':'同行结束，可以继续自己的旅程');
      return {ok:true};
    }
    if(v.phase==='invite'){
      if(p.action!=='accept' || who!==1)return fail('请等待对方同意');
      v.phase='active';
      for(const member of v.members){
        const current=this.peer(member.userId);
        if(!current || current.roomId!==v.room){
          this.close(s,'伙伴已离开');
          return {ok:false};
        }
        member.x=current.x;
        member.y=current.y;
      }
    } else if(v.kind==='music' && p.action==='note'){
      const pitch=p.pitch;
      if(who!==v.notes.length%2 || p.index!==v.notes.length || typeof pitch!=='number' ||
        !Number.isInteger(pitch)||pitch<0||pitch>7)return fail('请按顺序轮流演奏');
      v.notes.push(pitch);
      if(v.notes.length===8){
        this.close(s,'合奏已收入回忆录',true);
        return {ok:true};
      }
    } else if(v.kind==='photo' && p.action==='ready'){
      if(!v.ready.includes(player.userId))v.ready.push(player.userId);
      if(v.ready.length===2){
        this.close(s,'正在保存合影',true);
        return {ok:true};
      }
    } else return fail('当前活动已变化');
    this.resetTimer(s,90000);
    this.notify(s);
    return {ok:true};
  }
}
