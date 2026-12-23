import { useCallback, useEffect, useState, FormEvent } from 'react';
import { db, Task } from './db';

const today = () => new Date().toLocaleDateString('en-CA');
const hh = (h: number) => String(h).padStart(2, '0') + ':00';
const locked = (t: Task) => t.kind === 'compulsory' && !t.done && new Date(`${t.date}T${t.start_time}`) <= new Date();

export default function Planner() {
  const [day, setDay] = useState(today());
  const [tasks, setTasks] = useState<Task[]>([]);
  const [msg, setMsg] = useState('');
  const load = useCallback(async () => {
    const { data, error } = await db.from('tasks').select('*')
      .or(`date.eq.${day},and(done.eq.false,date.lt.${today()},kind.neq.routine)`).order('start_time');
    if (error) setMsg(error.message); else { setTasks(data); setMsg(''); }
  }, [day]);
  useEffect(() => { load(); }, [load]);

  async function run(q: PromiseLike<{ error: { message: string } | null }>) {
    const { error } = await q;
    if (error) setMsg(error.message); else await load();
  }
  async function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = Object.fromEntries(new FormData(form)) as Record<string, string>;
    const { error } = await db.from('tasks').insert({ ...f, date: day });
    if (error) return setMsg(error.message);
    form.reset(); load();
  }
  async function addSub(p: Task) {
    const title = prompt('Subtask title')?.trim();
    if (!title) return;
    const { data, error } = await db.from('tasks').insert({ title, parent_id: p.id, date: p.date, start_time: p.start_time, end_time: p.end_time, kind: p.kind }).select().single();
    if (error) return setMsg(error.message);
    run(db.rpc('set_done', { task: data.id, value: false }));
  }
  const move = (t: Task, changes: Partial<Task>) => run(db.from('tasks').update(changes).or(`id.eq.${t.id},parent_id.eq.${t.id}`));
  function drop(id: string, hour: number) {
    const t = tasks.find(x => x.id === id);
    if (!t || locked(t)) return;
    const mins = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
    const end = Math.min(hour * 60 + mins(t.end_time) - mins(t.start_time), 1439);
    move(t, { date: day, start_time: hh(hour), end_time: `${hh(Math.floor(end / 60)).slice(0, 2)}:${String(end % 60).padStart(2, '0')}` });
  }

  const mains = tasks.filter(t => !t.parent_id && t.date === day);
  const overdue = tasks.filter(t => !t.parent_id && !t.done && t.date < today() && t.date !== day);
  const card = (t: Task) => (
    <article key={t.id} className={t.kind} draggable={!locked(t)} onDragStart={e => e.dataTransfer.setData('id', t.id)}>
      {[t, ...tasks.filter(s => s.parent_id === t.id)].map(x => (
        <div className={x.parent_id ? 'row sub' : 'row'} key={x.id}>
          <label><input type="checkbox" checked={x.done} onChange={e => run(db.rpc('set_done', { task: x.id, value: e.target.checked }))} /> {x.title}</label>
          <small>{x.parent_id ? '' : `${x.date} ${x.start_time.slice(0, 5)}–${x.end_time.slice(0, 5)}, ${x.kind}`}</small>
          {!x.parent_id && <button className="quiet" onClick={() => addSub(x)}>Add subtask</button>}
          <button className="quiet" onClick={() => confirm(`Delete “${x.title}”?`) && run(db.from('tasks').delete().eq('id', x.id))}>Delete</button>
        </div>
      ))}
    </article>
  );
  return (
    <section className="panel">
      <div className="row"><h2>Daily planner</h2>
        <input type="date" aria-label="Day" value={day} onChange={e => e.target.value && setDay(e.target.value)} />
        <strong>{mains.filter(t => t.done).length} of {mains.length} done</strong>
      </div>
      <form className="row" onSubmit={add}>
        <input name="title" placeholder="Task title" required />
        <input name="start_time" type="time" aria-label="Start" required />
        <input name="end_time" type="time" aria-label="End" required />
        <select name="kind" aria-label="Type"><option>optional</option><option>compulsory</option><option>routine</option></select>
        <button>Add task</button>
      </form>
      <p role="alert">{msg}</p>
      {overdue.length > 0 && <><h3>Overdue</h3>{overdue.map(t => <div key={t.id}>{card(t)}<button onClick={() => move(t, { date: day })}>Move to selected day</button></div>)}</>}
      {Array.from({ length: 24 }, (_, h) => {
        const busy = mains.some(t => t.start_time < (h === 23 ? '24:00' : hh(h + 1)) && t.end_time > hh(h));
        return (
          <div key={h} className={busy ? 'hour' : 'hour free'} onDragOver={e => e.preventDefault()} onDrop={e => drop(e.dataTransfer.getData('id'), h)}>
            <time>{hh(h)}</time>
            <div>{mains.filter(t => Number(t.start_time.slice(0, 2)) === h).map(card)}</div>
          </div>
        );
      })}
    </section>
  );
}
