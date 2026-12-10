import React, { useState } from 'react';
import { BookOpen, LoaderCircle, ShieldCheck, Eye, EyeOff, ArrowRight, CircleAlert, GraduationCap, LockKeyhole } from 'lucide-react';
import './auth.css';

export function LoadingView({ message = 'আপনার তথ্য নিরাপদভাবে লোড হচ্ছে…' }) {
  return <div className="auth-screen"><div className="auth-card loading-card"><div className="brand-mark auth-mark"><BookOpen size={24}/></div><LoaderCircle className="spinner" size={22}/><p>{message}</p></div></div>;
}

export function AuthPage({ supabase, onDemo, configured = true }) {
  const [mode, setMode] = useState('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function submit(event) {
    event.preventDefault(); setError(''); setNotice(''); setBusy(true);
    try {
      if (mode === 'signup') {
        if (password.length < 8) throw new Error('পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।');
        const { data, error: authError } = await supabase.auth.signUp({ email: email.trim(), password, options: { data: { full_name: name.trim() } } });
        if (authError) throw authError;
        if (!data.session) setNotice('অ্যাকাউন্ট তৈরি হয়েছে। ইমেইল কনফার্ম করে লগইন করুন।');
      } else {
        const { error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (authError) throw authError;
      }
    } catch (err) { setError(friendlyError(err)); }
    finally { setBusy(false); }
  }
  async function resetPassword() {
    if (!email.trim()) { setError('পাসওয়ার্ড রিসেট লিংকের জন্য আগে ইমেইল লিখুন।'); return; }
    setBusy(true); setError(''); setNotice('');
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: window.location.origin });
    if (resetError) setError(friendlyError(resetError)); else setNotice('পাসওয়ার্ড রিসেট নির্দেশনা ইমেইলে পাঠানো হয়েছে।');
    setBusy(false);
  }

  return <div className="auth-screen"><div className="auth-layout"><div className="auth-intro"><div className="auth-brand"><div className="brand-mark"><BookOpen size={23}/></div><div><strong>পাঠশালা</strong><span>কোচিং ম্যানেজমেন্ট</span></div></div><div className="auth-hero"><span className="auth-badge"><GraduationCap size={15}/> ছোট কোচিং সেন্টারের জন্য</span><h1>হিসাব রাখুন<br/><em>সহজে, নিশ্চিন্তে।</em></h1><p>উপস্থিতি, মাসিক ফি আর বকেয়া—সব এক জায়গায়, আপনার ফোন ও কম্পিউটার থেকে।</p><div className="auth-benefits"><span><ShieldCheck size={17}/> আপনার সেন্টারের জন্য আলাদা সুরক্ষিত ডেটা</span><span><LockKeyhole size={17}/> লগইন-নিয়ন্ত্রিত অ্যাক্সেস</span></div></div><div className="auth-footer">বাংলা-প্রথম কোচিং সেন্টার ম্যানেজমেন্ট</div></div><div className="auth-form-side"><div className="auth-card"><div className="auth-card-heading"><div className="auth-mobile-brand"><div className="brand-mark"><BookOpen size={20}/></div><strong>পাঠশালা</strong></div><span className="auth-eyebrow">{mode === 'signup' ? 'শুরু করুন' : mode === 'signin' ? 'স্বাগতম' : 'নিরাপদ প্রবেশ'}</span><h2>{mode === 'signup' ? 'আপনার অ্যাকাউন্ট তৈরি করুন' : mode === 'signin' ? 'আপনার অ্যাকাউন্টে প্রবেশ করুন' : 'পাসওয়ার্ড রিসেট'}</h2><p>{mode === 'signup' ? 'এক মিনিটেই আপনার সেন্টার সেটআপ করুন।' : 'আপনার সেন্টারের তথ্য দেখতে লগইন করুন।'}</p></div>
    {configured ? <form className="auth-form" onSubmit={mode === 'reset' ? (e => { e.preventDefault(); resetPassword(); }) : submit}>
      {mode === 'signup' && <label className="field-label">আপনার নাম<input autoComplete="name" value={name} onChange={e=>setName(e.target.value)} placeholder="পূর্ণ নাম" required/></label>}
      <label className="field-label">ইমেইল<input type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="name@example.com" required/></label>
      {mode !== 'reset' && <label className="field-label">পাসওয়ার্ড<span className="password-field"><input type={showPassword?'text':'password'} autoComplete={mode==='signup'?'new-password':'current-password'} value={password} onChange={e=>setPassword(e.target.value)} placeholder="কমপক্ষে ৮ অক্ষর" required minLength={8}/><button type="button" onClick={()=>setShowPassword(!showPassword)} aria-label="পাসওয়ার্ড দেখুন">{showPassword?<EyeOff size={17}/>:<Eye size={17}/>}</button></span></label>}
      {mode === 'signin' && <button className="auth-forgot" type="button" onClick={()=>{setMode('reset');setError('');}}>পাসওয়ার্ড ভুলে গেছেন?</button>}
      {error && <div className="auth-message error"><CircleAlert size={15}/>{error}</div>}{notice && <div className="auth-message success"><ShieldCheck size={15}/>{notice}</div>}
      <button className="auth-submit" disabled={busy}>{busy?<LoaderCircle size={17} className="spinner"/>:null}{mode==='signup'?'অ্যাকাউন্ট তৈরি করুন':mode==='reset'?'রিসেট লিংক পাঠান':'লগইন করুন'}{!busy&&<ArrowRight size={17}/>}</button>
    </form> : <div className="auth-message error"><CircleAlert size={15}/>Supabase সংযোগ কনফিগার করা হয়নি। ডেমো মোড চালু করে দেখতে পারেন।</div>}
    <div className="auth-switch">{mode==='signin'?<>নতুন এখানে? <button onClick={()=>{setMode('signup');setError('');setNotice('');}}>অ্যাকাউন্ট খুলুন</button></>:mode==='signup'?<>আগে থেকেই অ্যাকাউন্ট আছে? <button onClick={()=>{setMode('signin');setError('');setNotice('');}}>লগইন</button></>:<button onClick={()=>{setMode('signin');setError('');setNotice('');}}>লগইনে ফিরে যান</button>}</div>
    <div className="auth-separator"><span>অথবা</span></div><button className="demo-login" onClick={onDemo}><BookOpen size={16}/> ডেমো ডেটা দিয়ে অ্যাপ দেখুন</button><div className="auth-security"><ShieldCheck size={15}/> আপনার ডেটা সেন্টারভিত্তিক সুরক্ষায় সংরক্ষিত</div></div></div></div></div>;
}

export function CenterSetup({ user, onCreated, onSignOut }) {
  const [name,setName]=useState(''); const [phone,setPhone]=useState(''); const [busy,setBusy]=useState(false); const [error,setError]=useState('');
  async function submit(event) { event.preventDefault(); setBusy(true); setError(''); try { await onCreated(name,phone); } catch(err) { setError(friendlyError(err)); } finally { setBusy(false); } }
  return <div className="auth-screen"><div className="center-setup-card"><div className="brand-mark auth-mark"><BookOpen size={22}/></div><span className="auth-eyebrow">প্রথম ধাপ</span><h1>আপনার সেন্টার সেটআপ করুন</h1><p>সেন্টারের নাম ও ফোন নম্বর দিন। পরে সেটিংস থেকে এগুলো পরিবর্তন করা যাবে।</p><form className="auth-form" onSubmit={submit}><label className="field-label">সেন্টারের নাম<input value={name} onChange={e=>setName(e.target.value)} placeholder="যেমন: পাঠশালা কোচিং সেন্টার" minLength={2} required/></label><label className="field-label">সেন্টার ফোন নম্বর <small>(ঐচ্ছিক)</small><input type="tel" value={phone} onChange={e=>setPhone(e.target.value)} placeholder="01XXXXXXXXX"/></label>{error&&<div className="auth-message error"><CircleAlert size={15}/>{error}</div>}<button className="auth-submit" disabled={busy}>{busy?<LoaderCircle className="spinner" size={17}/>:null}সেন্টার তৈরি করুন<ArrowRight size={17}/></button></form><div className="setup-account">লগইন করেছেন: {user.email}<button onClick={onSignOut}>সাইন আউট</button></div></div></div>;
}

export function friendlyError(error) {
  const message = String(error?.message || error || '');
  if (/invalid login credentials/i.test(message)) return 'ইমেইল বা পাসওয়ার্ড সঠিক নয়।';
  if (/user already registered/i.test(message)) return 'এই ইমেইলে আগে থেকেই অ্যাকাউন্ট আছে—লগইন করুন।';
  if (/password should be at least/i.test(message)) return 'পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।';
  if (/email not confirmed/i.test(message)) return 'ইমেইল কনফার্ম করে আবার চেষ্টা করুন।';
  if (/rate limit/i.test(message)) return 'অনেকবার চেষ্টা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।';
  return message || 'অনুরোধটি সম্পন্ন করা যায়নি। আবার চেষ্টা করুন।';
}
