import {useEffect, useState} from 'react';
import {launch, report, slots, trialCode, writeNotes, type Observation} from './observations';
import {useGameStore} from '../store/useGameStore';

type Result = ReturnType<typeof report>;
const stamp = (time: number) => new Date(time).toLocaleString('zh-CN', {hour12:false});
function download(data: Result[], csv: boolean) {
  const table = [
    ['编号','第一轮秒数','灯下用餐','首次卡点或求助','第二轮秒数','戴帽用餐','主动回店及原因','首购时间','首购店','商品号',
      '当日使用','七日回店','期初金币','七日末金币','净结余','获得金币','活跃日','日均收入组','三分钟达标','首轮打开说明次数'],
    ...data.map(r => {
      const w = r.week;
      return [r.n, r.dinner, r.host.a, r.host.stuck, r.picnic, r.host.b, r.host.why, w && stamp(w.first),
        w?.shop, w?.item, w?.used, w?.returned, w?.initial, w?.balance, w?.net, w?.income, w?.days, w?.group,
        r.complete ? r.passed ? '是' : '否' : '待观察', r.a.filter(e => e.kind === 'guide' && e.session === r.a[0]?.session).length];
    })
  ];
  function field(value: unknown) {
    const str = String(value ?? '');
    const escape = typeof value === 'string' && /^\s*[=+\-@]/.test(str);
    return '"' + (escape ? "'" : '') + str.replaceAll('"', '""') + '"';
  }
  const text = csv ? '\ufeff' + table.map(row => row.map(field).join(',')).join('\r\n')
    : JSON.stringify({build:document.querySelector('meta[name="duck-build"]')?.getAttribute('content'), exportedAt:Date.now(), players:data}, null, 2);
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], {type: csv ? 'text/csv;charset=utf-8' : 'application/json'}));
  link.download = csv ? '鸭鸭小镇-试玩汇总.csv' : '鸭鸭小镇-试玩明细.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
function fraction(values: (string | undefined)[]) {
  const mature = values.filter(v => v === '是' || v === '否');
  return mature.length ? mature.filter(v => v === '是').length + ' / ' + mature.length : '待观察';
}
function load() {
  try { return slots.map(n => report(n)); }
  catch { return null; }
}
export function StudyDesk({close}: {close: () => void}) {
  const [data, refresh] = useState(load);
  const [which, select] = useState(Number(trialCode[0]) || 1);
  const busy = useGameStore(s => !s.initialized || s.marketBusy || s.dealing);
  const [storageError, setError] = useState(false);
  useEffect(() => {
    const timer = setInterval(() => refresh(load()), 30000);
    return () => clearInterval(timer);
  }, []);
  if (!data) return <div className="study"><button onClick={close}>返回</button> 本机试玩记录无法读取，请使用人工记录。</div>;
  const row = data[which - 1];
  const week = row.week;
  const count = data.filter(r => r.complete).length;
  const passed = data.filter(r => r.passed).length;
  function change(key: keyof Observation, value: string) {
    try {
      writeNotes(which, {...row.host, [key]:value});
      setError(false);
      refresh(load());
    } catch { setError(true); }
  }
  const groups = [...new Set(data.map(r => r.week?.group).filter(Boolean))];
  return <div className="study">
    <div className="study-flex">
      <button onClick={close}>‹ 返回说明</button>
      <h2>本机试玩</h2>
      {trialCode && <button disabled={busy} onClick={() => launch('')} data-testid="study-exit">回普通进度</button>}
    </div>
    <p>主持人按编号选档，每人两份独立的 100 金币初始进度。小镇可操作后自动计时。请让玩家独立游玩，结束后再标记有无求助。</p>
    <div className="study-flex">{slots.map(n =>
      <button key={n} aria-pressed={which === n} onClick={() => select(n)}>玩家 {n}</button>
    )}</div>
    {(['A','B'] as const).map(round => {
      const code = which + round;
      const a = round === 'A';
      const events = a ? row.a : row.b;
      const time = a ? row.dinner : row.picnic;
      const field = a ? 'a' : 'b';
      const note = a ? 'stuck' : 'why';
      return <section key={code}>
        <div className="study-flex">
          <b>{a ? '第一轮 · 灯下晚餐' : '第二轮 · 戴帽用餐'}</b>
          <button data-testid={'study-'+code} disabled={busy || trialCode === code} onClick={() => launch(code)}>
            {trialCode === code ? '当前进度' : events.length ? a ? '继续或回访' : '继续游玩' : '开始本轮'}
          </button>
        </div>
        <p>{a ? '让鸭鸭在自己的小家里开一盏刚买的灯，吃一份刚买的面包。' : '让鸭鸭戴上刚买的帽子出门，在柜台买面包并当场喂给它。'}</p>
        <label className="study-flex">
          {time !== null ? '首场用时 ' + time + ' 秒' : events.length ? '首场未记录到完整动作' : '待开始'}
          <select disabled={!events.length} value={row.host[field]} onChange={e => change(field,e.target.value)}>
            <option value="">待判定</option>
            <option disabled={!time}>独立完成</option><option disabled={!time}>求助后完成</option><option>未完成</option>
          </select>
        </label>
        <input aria-label={a?'首次卡点':'回店原因'} maxLength={140} placeholder={a ? '首次卡点、求助或提示' : '自由逛店后，主动回哪家店及原因'}
          value={row.host[note]} onChange={e => change(note,e.target.value)} />
      </section>;
    })}
    <section>
      <b>第一轮汇总　{passed} / 5 人在 3 分钟内独立完成</b>
      <p>{count < 5 ? '已核对 ' + count + ' 人' : passed >= 4 ? '达到目标' : '未达到目标，请对照卡点调整'}</p>
      <p>首购当天使用　{fraction(data.map(r => r.week?.used))}　　七日回同店　{fraction(data.map(r => r.week?.returned))}</p>
      {week && <p>玩家 {which} · {week.shop}　{week.net === null ? stamp(week.deadline) + ' 满七天' : '净结余 ' + week.net + ' 金币'}</p>}
      {groups.map(group => {
        const rows = data.filter(r => r.week?.group === group);
        const net = rows.reduce((sum, r) => sum + r.week!.net!, 0);
        return <p key={group}>日均获得 {group} 金币 · {rows.length} 人 · 人均净结余 {(net / rows.length).toFixed(1)}</p>;
      })}
    </section>
    {storageError && <p role="alert">保存失败，请手动记录。</p>}
    <p>回访时选同一编号的第一轮。交易、试用、进店时间及主持人记录只存本机。导出文件含全部五个编号，请用编号代替姓名。</p>
    <div className="study-flex">
      <button onClick={() => download(data,true)}>导出汇总 CSV</button>
      <button onClick={() => download(data,false)}>导出明细 JSON</button>
    </div>
  </div>;
}
