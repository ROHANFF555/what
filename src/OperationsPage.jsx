import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Bell, CalendarDays, Check, CircleAlert, ClipboardList, LoaderCircle, Plus, Receipt, Trash2 } from 'lucide-react';
import { supabase } from './lib/supabase';
import './operations.css';

const bn = value => new Intl.NumberFormat('bn-BD').format(value || 0);
const money = value => `৳${bn(value)}`;
const weekdays = ['রবিবার', 'সোমবার', 'মঙ্গলবার', 'বুধবার', 'বৃহস্পতিবার', 'শুক্রবার', 'শনিবার'];
const today = () => new Date().toISOString().slice(0, 10);
const blank = { sessions: [], announcements: [], expenses: [], exams: [], results: [] };

export default function OperationsPage({ center, user, batches = [], students = [], demo = false, onToast = () => {} }) {
  const [tab, setTab] = useState('schedule');
  const [items, setItems] = useState(blank);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sessionForm, setSessionForm] = useState({ batch: batches[0] || '', weekday: '0', starts_at: '16:00', ends_at: '17:00', room: '', teacher_name: '' });
  const [expenseForm, setExpenseForm] = useState({ category: 'ভাড়া', amount: '', spent_on: today(), note: '' });
  const [noticeForm, setNoticeForm] = useState({ title: '', body: '', audience: 'all', priority: 'normal' });
  const [examForm, setExamForm] = useState({ batch: batches[0] || '', title: '', subject: '', exam_date: today(), total_marks: '100' });
  const [scoreForm, setScoreForm] = useState({ exam_id: '', student_id: '', marks: '', comment: '' });
  const demoKey = `pathshala-operations-${center?.id || 'demo'}`;

  useEffect(() => {
    if (demo) {
      try { setItems({ ...blank, ...JSON.parse(localStorage.getItem(demoKey) || '{}') }); } catch { setItems(blank); }
      return;
    }
    if (!center?.id || !supabase) return;
    let active = true;
    setBusy(true); setError('');
    Promise.all([
      supabase.from('class_sessions').select('*, batches(name)').eq('center_id', center.id).order('weekday').order('starts_at'),
      supabase.from('center_announcements').select('*').eq('center_id', center.id).order('publish_at', { ascending: false }).limit(50),
      supabase.from('center_expenses').select('*').eq('center_id', center.id).order('spent_on', { ascending: false }).limit(100),
      supabase.from('exams').select('*, batches(name)').eq('center_id', center.id).order('exam_date', { ascending: false }),
      supabase.from('exam_results').select('*').eq('center_id', center.id),
    ]).then(results => {
      const failed = results.find(result => result.error);
      if (failed) throw failed.error;
      if (active) setItems({ sessions: results[0].data || [], announcements: results[1].data || [], expenses: results[2].data || [], exams: results[3].data || [], results: results[4].data || [] });
    }).catch(err => { if (active) setError(err.message || 'তথ্য লোড করা যায়নি। নতুন migration প্রয়োগ হয়েছে কি না যাচাই করুন।'); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [center?.id, demo]);

  const selectedExam = useMemo(() => items.exams.find(exam => exam.id === scoreForm.exam_id), [items.exams, scoreForm.exam_id]);
  const candidates = useMemo(() => students.filter(student => !selectedExam?.batch_id || student.batchId === selectedExam.batch_id), [students, selectedExam]);
  const expenseTotal = items.expenses.reduce((total, row) => total + Number(row.amount || 0), 0);

  async function add(table, stateKey, values, message) {
    setBusy(true); setError('');
    try {
      const row = demo ? { ...values, id: `local-${Date.now()}`, created_at: new Date().toISOString() } : await insertRemote(table, { ...values, center_id: center.id, created_by: user?.id, recorded_by: user?.id });
      setItems(current => {
        const next = { ...current, [stateKey]: [row, ...current[stateKey]] };
        if (demo) localStorage.setItem(demoKey, JSON.stringify(next));
        return next;
      });
      onToast(message);
      return row;
    } catch (err) { setError(err.message || 'তথ্য সংরক্ষণ করা যায়নি।'); return null; }
    finally { setBusy(false); }
  }

  async function addSession(event) {
    event.preventDefault();
    if (sessionForm.ends_at <= sessionForm.starts_at) { setError('ক্লাস শেষের সময় শুরুর সময়ের পরে হতে হবে।'); return; }
    const batch = batches.find(row => row.name === sessionForm.batch);
    const ok = await add('class_sessions', 'sessions', { batch_id: batch?.id || null, weekday: Number(sessionForm.weekday), starts_at: sessionForm.starts_at, ends_at: sessionForm.ends_at, room: sessionForm.room.trim(), teacher_name: sessionForm.teacher_name.trim() }, 'ক্লাসের সময়সূচি যোগ হয়েছে');
    if (ok) setSessionForm(current => ({ ...current, room: '', teacher_name: '' }));
  }
  async function addExpense(event) {
    event.preventDefault();
    if (Number(expenseForm.amount) <= 0) { setError('খরচের পরিমাণ শূন্যের বেশি হতে হবে।'); return; }
    const ok = await add('center_expenses', 'expenses', { ...expenseForm, amount: Number(expenseForm.amount), note: expenseForm.note.trim() }, 'খরচের রেকর্ড সংরক্ষণ হয়েছে');
    if (ok) setExpenseForm(current => ({ ...current, amount: '', note: '' }));
  }
  async function addAnnouncement(event) {
    event.preventDefault();
    const ok = await add('center_announcements', 'announcements', { ...noticeForm, title: noticeForm.title.trim(), body: noticeForm.body.trim(), publish_at: new Date().toISOString() }, 'নোটিশ সংরক্ষণ হয়েছে');
    if (ok) setNoticeForm({ title: '', body: '', audience: 'all', priority: 'normal' });
  }
  async function addExam(event) {
    event.preventDefault();
    if (Number(examForm.total_marks) <= 0) { setError('পূর্ণমান শূন্যের বেশি হতে হবে।'); return; }
    const batch = batches.find(row => row.name === examForm.batch);
    const row = await add('exams', 'exams', { batch_id: batch?.id || null, title: examForm.title.trim(), subject: examForm.subject.trim(), exam_date: examForm.exam_date, total_marks: Number(examForm.total_marks) }, 'পরীক্ষা যোগ হয়েছে');
    if (row) { setExamForm(current => ({ ...current, title: '', subject: '' })); setScoreForm(current => ({ ...current, exam_id: row.id })); }
  }
  async function addResult(event) {
    event.preventDefault();
    if (!selectedExam || !scoreForm.student_id) { setError('পরীক্ষা ও শিক্ষার্থী নির্বাচন করুন।'); return; }
    const marks = Number(scoreForm.marks);
    if (marks < 0 || marks > Number(selectedExam.total_marks)) { setError(`নম্বর ০ থেকে ${bn(selectedExam.total_marks)}-এর মধ্যে হতে হবে।`); return; }
    const values = { exam_id: selectedExam.id, student_id: scoreForm.student_id, marks, comment: scoreForm.comment.trim(), entered_by: user?.id };
    setBusy(true); setError('');
    try {
      const row = demo ? { ...values, id: `local-${Date.now()}` } : await upsertResult({ ...values, center_id: center.id });
      setItems(current => {
        const next = { ...current, results: [row, ...current.results.filter(result => !(result.exam_id === row.exam_id && result.student_id === row.student_id))] };
        if (demo) localStorage.setItem(demoKey, JSON.stringify(next));
        return next;
      });
      setScoreForm(current => ({ ...current, marks: '', comment: '' })); onToast('পরীক্ষার নম্বর সংরক্ষণ হয়েছে');
    } catch (err) { setError(err.message || 'নম্বর সংরক্ষণ করা যায়নি।'); }
    finally { setBusy(false); }
  }

  const tabs = [
    ['schedule', CalendarDays, 'ক্লাস সূচি'], ['expenses', Receipt, 'খরচ'], ['notices', Bell, 'নোটিশ'], ['exams', ClipboardList, 'পরীক্ষা ও ফল'],
  ];
  return <>
    <div className="page-title-row ops-title"><div><div className="eyebrow"><span className="eyebrow-dot"/> সেন্টার পরিচালনা</div><h1>কাজের কেন্দ্র</h1><p>ক্লাস, খরচ, নোটিশ ও পরীক্ষার রেকর্ড এক জায়গায়।</p></div><div className="ops-summary">মোট নথিভুক্ত খরচ <b>{money(expenseTotal)}</b></div></div>
    <div className="ops-tabs" role="tablist">{tabs.map(([id, Icon, label]) => <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'selected' : ''} onClick={() => { setTab(id); setError(''); }}><Icon size={17}/>{label}<span>{bn(items[{ schedule: 'sessions', expenses: 'expenses', notices: 'announcements', exams: 'exams' }[id]].length)}</span></button>)}</div>
    {error && <div className="ops-error"><CircleAlert size={16}/>{error}</div>}
    {busy && <div className="ops-loading"><LoaderCircle className="spinner" size={17}/> সংরক্ষণ/লোড হচ্ছে…</div>}
    {tab === 'schedule' && <div className="ops-grid"><section className="panel ops-form-panel"><PanelHead icon={CalendarDays} title="ক্লাসের সময়সূচি" text="ব্যাচ, দিন, সময় ও শিক্ষক সংরক্ষণ করুন।"/><form onSubmit={addSession} className="ops-form"><Select label="ব্যাচ" value={sessionForm.batch} onChange={value => setSessionForm({ ...sessionForm, batch: value })} options={batches.map(b => [b.name, b.name])}/><Select label="বার" value={sessionForm.weekday} onChange={value => setSessionForm({ ...sessionForm, weekday: value })} options={weekdays.map((name, index) => [String(index), name])}/><Field label="শুরু"><input type="time" required value={sessionForm.starts_at} onChange={e => setSessionForm({ ...sessionForm, starts_at: e.target.value })}/></Field><Field label="শেষ"><input type="time" required value={sessionForm.ends_at} onChange={e => setSessionForm({ ...sessionForm, ends_at: e.target.value })}/></Field><Field label="কক্ষ"><input value={sessionForm.room} maxLength={60} onChange={e => setSessionForm({ ...sessionForm, room: e.target.value })} placeholder="যেমন: ২য় তলা"/></Field><Field label="শিক্ষক"><input value={sessionForm.teacher_name} maxLength={120} onChange={e => setSessionForm({ ...sessionForm, teacher_name: e.target.value })} placeholder="শিক্ষকের নাম"/></Field><Submit>সময়সূচি যোগ করুন</Submit></form></section><section className="panel ops-list-panel"><PanelHead icon={CalendarDays} title="সাপ্তাহিক সূচি" text="সময় অনুযায়ী সাজানো"/><div className="ops-list">{items.sessions.map(row => <div className="ops-row" key={row.id}><span className="ops-icon"><CalendarDays size={17}/></span><div><b>{row.batches?.name || batches.find(b => b.id === row.batch_id)?.name || 'সাধারণ ক্লাস'}</b><small>{weekdays[row.weekday]} · {String(row.starts_at).slice(0,5)}–{String(row.ends_at).slice(0,5)}{row.room ? ` · ${row.room}` : ''}{row.teacher_name ? ` · ${row.teacher_name}` : ''}</small></div></div>)}{!items.sessions.length && <Empty text="এখনো কোনো সময়সূচি যোগ করা হয়নি।"/>}</div></section></div>}
    {tab === 'expenses' && <div className="ops-grid"><section className="panel ops-form-panel"><PanelHead icon={Receipt} title="খরচ যোগ করুন" text="ভাড়া, বেতন, উপকরণসহ খরচ আলাদা করে রাখুন।"/><form onSubmit={addExpense} className="ops-form"><Select label="খরচের খাত" value={expenseForm.category} onChange={value => setExpenseForm({ ...expenseForm, category: value })} options={['ভাড়া','শিক্ষক সম্মানী','বিদ্যুৎ/ইন্টারনেট','শিক্ষাসামগ্রী','রক্ষণাবেক্ষণ','অন্যান্য'].map(value => [value,value])}/><Field label="পরিমাণ (৳)"><input type="number" required min="1" step="0.01" value={expenseForm.amount} onChange={e => setExpenseForm({ ...expenseForm, amount: e.target.value })}/></Field><Field label="তারিখ"><input type="date" required value={expenseForm.spent_on} onChange={e => setExpenseForm({ ...expenseForm, spent_on: e.target.value })}/></Field><Field label="বিবরণ"><input maxLength={500} value={expenseForm.note} onChange={e => setExpenseForm({ ...expenseForm, note: e.target.value })} placeholder="ঐচ্ছিক নোট"/></Field><Submit>খরচ সংরক্ষণ</Submit><p className="ops-hint"><AlertTriangle size={14}/> আর্থিক নির্ভুলতার জন্য সংরক্ষিত খরচ সম্পাদনা/মুছতে দেওয়া হয় না। ভুল হলে নতুন সমন্বয় নথিভুক্ত করুন।</p></form></section><section className="panel ops-list-panel"><PanelHead icon={Receipt} title="খরচের খাতা" text={`মোট ${money(expenseTotal)}`}/><div className="ops-list">{items.expenses.map(row => <div className="ops-row" key={row.id}><span className="ops-icon expense"><Receipt size={17}/></span><div><b>{row.category} · {money(row.amount)}</b><small>{row.spent_on}{row.note ? ` · ${row.note}` : ''}</small></div></div>)}{!items.expenses.length && <Empty text="এখনো কোনো খরচের রেকর্ড নেই।"/>}</div></section></div>}
    {tab === 'notices' && <div className="ops-grid"><section className="panel ops-form-panel"><PanelHead icon={Bell} title="নতুন নোটিশ" text="এটি সংরক্ষিত নোটিশ; WhatsApp-এ স্বয়ংক্রিয় পাঠানো নয়।"/><form onSubmit={addAnnouncement} className="ops-form"><Field label="শিরোনাম"><input required maxLength={160} value={noticeForm.title} onChange={e => setNoticeForm({ ...noticeForm, title: e.target.value })}/></Field><Field label="বার্তা"><textarea required maxLength={5000} rows={4} value={noticeForm.body} onChange={e => setNoticeForm({ ...noticeForm, body: e.target.value })}/></Field><Select label="কার জন্য" value={noticeForm.audience} onChange={value => setNoticeForm({ ...noticeForm, audience: value })} options={[["all","সবাই"],["parents","অভিভাবক"],["staff","কর্মী"]]}/><Select label="গুরুত্ব" value={noticeForm.priority} onChange={value => setNoticeForm({ ...noticeForm, priority: value })} options={[["normal","সাধারণ"],["important","গুরুত্বপূর্ণ"],["urgent","জরুরি"]]}/><Submit>নোটিশ প্রকাশ করুন</Submit></form></section><section className="panel ops-list-panel"><PanelHead icon={Bell} title="প্রকাশিত নোটিশ" text="সাম্প্রতিক ৫০টি"/><div className="ops-list">{items.announcements.map(row => <article className="ops-notice" key={row.id}><div><span className={`notice-tag ${row.priority}`}>{row.priority === 'urgent' ? 'জরুরি' : row.priority === 'important' ? 'গুরুত্বপূর্ণ' : 'সাধারণ'}</span><small>{new Date(row.publish_at || row.created_at).toLocaleDateString('bn-BD')} · {row.audience === 'all' ? 'সবাই' : row.audience === 'parents' ? 'অভিভাবক' : 'কর্মী'}</small></div><h3>{row.title}</h3><p>{row.body}</p></article>)}{!items.announcements.length && <Empty text="এখনো কোনো নোটিশ প্রকাশিত হয়নি।"/>}</div></section></div>}
    {tab === 'exams' && <div className="ops-grid"><section className="panel ops-form-panel"><PanelHead icon={ClipboardList} title="পরীক্ষা তৈরি" text="পরীক্ষা, বিষয়, ব্যাচ ও পূর্ণমান নির্ধারণ করুন।"/><form onSubmit={addExam} className="ops-form"><Field label="পরীক্ষার নাম"><input required maxLength={160} value={examForm.title} onChange={e => setExamForm({ ...examForm, title: e.target.value })} placeholder="যেমন: মাসিক মূল্যায়ন"/></Field><Field label="বিষয়"><input required maxLength={100} value={examForm.subject} onChange={e => setExamForm({ ...examForm, subject: e.target.value })}/></Field><Select label="ব্যাচ" value={examForm.batch} onChange={value => setExamForm({ ...examForm, batch: value })} options={batches.map(b => [b.name,b.name])}/><Field label="পরীক্ষার তারিখ"><input type="date" required value={examForm.exam_date} onChange={e => setExamForm({ ...examForm, exam_date: e.target.value })}/></Field><Field label="পূর্ণমান"><input type="number" required min="1" step="0.5" value={examForm.total_marks} onChange={e => setExamForm({ ...examForm, total_marks: e.target.value })}/></Field><Submit>পরীক্ষা তৈরি</Submit></form></section><section className="panel ops-list-panel"><PanelHead icon={ClipboardList} title="পরীক্ষার ফল এন্ট্রি" text="শিক্ষার্থীভিত্তিক নম্বর দিন"/><form onSubmit={addResult} className="ops-form score-form"><Select label="পরীক্ষা" value={scoreForm.exam_id} onChange={value => { setScoreForm({ ...scoreForm, exam_id: value, student_id: '' }); }} options={items.exams.map(exam => [exam.id, `${exam.title} · ${exam.subject}`])}/><Select label="শিক্ষার্থী" value={scoreForm.student_id} onChange={value => setScoreForm({ ...scoreForm, student_id: value })} options={candidates.map(student => [student.id, student.name])}/><Field label={`নম্বর${selectedExam ? ` (পূর্ণমান ${bn(selectedExam.total_marks)})` : ''}`}><input type="number" required min="0" max={selectedExam?.total_marks || undefined} step="0.5" value={scoreForm.marks} onChange={e => setScoreForm({ ...scoreForm, marks: e.target.value })}/></Field><Field label="শিক্ষকের মন্তব্য"><input maxLength={500} value={scoreForm.comment} onChange={e => setScoreForm({ ...scoreForm, comment: e.target.value })}/></Field><Submit>নম্বর সংরক্ষণ</Submit></form><div className="ops-list score-list">{items.results.filter(row => !scoreForm.exam_id || row.exam_id === scoreForm.exam_id).map(row => { const student = students.find(s => s.id === row.student_id); return <div className="ops-row" key={row.id}><span className="ops-icon"><ClipboardList size={17}/></span><div><b>{student?.name || 'শিক্ষার্থী'} · {bn(row.marks)} নম্বর</b><small>{row.comment || 'মন্তব্য নেই'}</small></div></div>; })}</div></section><section className="panel ops-exam-list"><PanelHead icon={ClipboardList} title="পরীক্ষার তালিকা" text={`${bn(items.exams.length)}টি পরীক্ষা`}/>{items.exams.map(row => <div className="ops-exam-row" key={row.id}><b>{row.title}</b><span>{row.subject} · {row.batches?.name || batches.find(b => b.id === row.batch_id)?.name || 'সব ব্যাচ'}</span><small>{row.exam_date} · পূর্ণমান {bn(row.total_marks)}</small></div>)}{!items.exams.length && <Empty text="এখনো পরীক্ষা তৈরি করা হয়নি।"/>}</section></div>}
    {!demo && !center?.id && <p className="ops-hint">সেন্টার নির্বাচন করুন, তারপর আবার চেষ্টা করুন।</p>}
  </>;
}

async function insertRemote(table, row) { const { data, error } = await supabase.from(table).insert(row).select('*').single(); if (error) throw error; return data; }
async function upsertResult(row) { const { data, error } = await supabase.from('exam_results').upsert(row, { onConflict: 'exam_id,student_id' }).select('*').single(); if (error) throw error; return data; }
function PanelHead({ icon: Icon, title, text }) { return <div className="ops-panel-head"><span><Icon size={17}/></span><div><h2>{title}</h2><p>{text}</p></div></div>; }
function Field({ label, children }) { return <label className="field-label">{label}{children}</label>; }
function Select({ label, value, onChange, options }) { return <Field label={label}><select required value={value} onChange={event => onChange(event.target.value)}>{options.map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select></Field>; }
function Submit({ children }) { return <button className="button button-primary ops-submit" type="submit"><Plus size={16}/>{children}</button>; }
function Empty({ text }) { return <div className="ops-empty"><Check size={16}/>{text}</div>; }
