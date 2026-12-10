import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  LayoutDashboard, UsersRound, ClipboardCheck, WalletCards, ChartNoAxesCombined,
  Settings, Search, Plus, Bell, ChevronDown, ChevronLeft, ChevronRight,
  MoreHorizontal, ArrowUpRight, CircleCheck, CircleAlert,
  Clock3, CalendarDays, Download, MessageCircle, X, Check, UserRoundPlus,
  CreditCard, Menu, BookOpen, TrendingUp, Sparkles, Filter,
  FileText, LogOut, CheckCheck, GraduationCap, ShieldCheck, ClipboardList, Upload, Printer
} from 'lucide-react';
import './styles.css';
import { supabase, isSupabaseConfigured } from './lib/supabase';
import { AuthPage, CenterSetup, LoadingView, friendlyError } from './Auth';
import OperationsPage from './OperationsPage';
import { createBatch, createCenter, createPayment, createStudent as insertStudent, dateISO, loadAttendanceForDate, loadCenterData, mapPayment, saveAttendance, saveAttendanceRecords, saveCenterName, saveReminderLog, updateReminderConsent, updateStudent } from './lib/repository';

const localISO = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const todayISO = () => localISO();
const bn = (value) => new Intl.NumberFormat('bn-BD').format(value || 0);
const money = (value) => `৳${bn(value)}`;
const dateBn = (iso) => {
  if (!iso) return '—';
  try { return new Intl.DateTimeFormat('bn-BD', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${iso}T00:00:00`)); }
  catch { return iso; }
};
const thisMonth = localISO().slice(0, 7);
function parseCsvRows(source) {
  const text = source.charCodeAt(0) === 0xFEFF ? source.slice(1) : source;
  const rows = []; let row = []; let cell = ''; let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted && char === '"' && text[i + 1] === '"') { cell += '"'; i++; }
    else if (char === '"') quoted = !quoted;
    else if (char === ',' && !quoted) { row.push(cell); cell = ''; }
    else if ((char.charCodeAt(0) === 10 || char.charCodeAt(0) === 13) && !quoted) {
      if (char.charCodeAt(0) === 13 && text.charCodeAt(i + 1) === 10) i++;
      row.push(cell); if (row.some(value => value.trim())) rows.push(row); row = []; cell = '';
    } else cell += char;
  }
  row.push(cell); if (row.some(value => value.trim())) rows.push(row);
  return rows;
}
const seedStudents = [
  { id: 1, name: 'আয়েশা রহমান', batch: 'এইচএসসি পদার্থবিজ্ঞান', guardian: 'মোঃ কামাল উদ্দিন', phone: '01712-345678', fee: 1800, paid: 1800, joined: '2025-09-10', active: true },
  { id: 2, name: 'তানভীর হাসান', batch: 'দশম শ্রেণি — গণিত', guardian: 'সালমা আক্তার', phone: '01819-223344', fee: 1500, paid: 500, joined: '2025-10-02', active: true },
  { id: 3, name: 'নুসরাত জাহান', batch: 'এইচএসসি পদার্থবিজ্ঞান', guardian: 'আব্দুল হাই', phone: '01914-778899', fee: 1800, paid: 0, joined: '2025-11-12', active: true },
  { id: 4, name: 'রাফি আহমেদ', batch: 'নবম শ্রেণি — বিজ্ঞান', guardian: 'শারমিন আক্তার', phone: '01623-456789', fee: 1200, paid: 1200, joined: '2025-10-18', active: true },
  { id: 5, name: 'মেহজাবিন ইসলাম', batch: 'দশম শ্রেণি — গণিত', guardian: 'মোঃ হাবিবুর রহমান', phone: '01745-678901', fee: 1500, paid: 1500, joined: '2025-08-20', active: true },
  { id: 6, name: 'সাফওয়ান কবির', batch: 'নবম শ্রেণি — বিজ্ঞান', guardian: 'নাজমা বেগম', phone: '01833-112233', fee: 1200, paid: 0, joined: '2025-12-01', active: true },
  { id: 7, name: 'ফারিহা নওরিন', batch: 'এইচএসসি পদার্থবিজ্ঞান', guardian: 'আনোয়ার হোসেন', phone: '01922-665544', fee: 1800, paid: 900, joined: '2025-09-15', active: true },
  { id: 8, name: 'ইমরান হোসেন', batch: 'দশম শ্রেণি — গণিত', guardian: 'রোকসানা পারভীন', phone: '01711-990011', fee: 1500, paid: 1500, joined: '2025-08-05', active: true },
];
const batches = ['সব ব্যাচ', 'এইচএসসি পদার্থবিজ্ঞান', 'দশম শ্রেণি — গণিত', 'নবম শ্রেণি — বিজ্ঞান'];
const seedAttendance = () => Object.fromEntries(seedStudents.map((s, i) => [String(s.id), i === 2 ? 'absent' : i === 5 ? 'late' : 'present']));
const initialState = () => {
  try {
    const saved = JSON.parse(localStorage.getItem('pathshala-app-data'));
    if (saved?.students?.length) return { ...saved, attendanceDate: todayISO() };
  } catch {}
  return {
    students: seedStudents.map(student => ({ ...student, reminderConsent: true })),
    attendance: { [todayISO()]: seedAttendance() },
    payments: [
      { id: 201, studentId: 1, amount: 1800, method: 'বিকাশ', date: todayISO() },
      { id: 202, studentId: 4, amount: 1200, method: 'নগদ', date: todayISO() },
      { id: 203, studentId: 5, amount: 1500, method: 'নগদ', date: todayISO() },
    ],
    centerName: 'পাঠশালা কোচিং সেন্টার',
    batchNames: batches.slice(1),
  };
};

function App({ initialData = null, center = null, centers = [], onSwitchCenter = () => {}, user = null, demo = false, onSignOut = () => {} }) {
  const [data, setData] = useState(() => initialData ? { ...initialData, centerName: center?.name || initialData.centerName } : initialState());
  const [batchIds, setBatchIds] = useState(initialData?.batchIds || {});
  const [batchNames, setBatchNames] = useState(() => (initialData?.batchNames || data.batchNames)?.length ? (initialData?.batchNames || data.batchNames) : batches.slice(1));
  const batchOptions = ['সব ব্যাচ', ...batchNames];
  const [page, setPage] = useState('overview');
  const [modal, setModal] = useState(null);
  const [search, setSearch] = useState('');
  const [batchFilter, setBatchFilter] = useState('সব ব্যাচ');
  const [attendanceDate, setAttendanceDate] = useState(todayISO());
  const [attendanceBatch, setAttendanceBatch] = useState('সব ব্যাচ');
  const [toast, setToast] = useState('');
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => { if (demo) localStorage.setItem('pathshala-app-data', JSON.stringify(data)); }, [data, demo]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(''), 2600);
    return () => clearTimeout(timer);
  }, [toast]);
  useEffect(() => {
    if (!center?.id || attendanceDate === dateISO()) return;
    loadAttendanceForDate(center.id, attendanceDate)
      .then(rows => setData(prev => ({ ...prev, attendance: { ...prev.attendance, [attendanceDate]: rows } })))
      .catch(() => setToast('উপস্থিতির তথ্য লোড করা যায়নি'));
  }, [center?.id, attendanceDate]);

  const activeStudents = data.students.filter(s => s.active !== false);
  const dueStudents = activeStudents.filter(s => s.paid < s.fee);
  const collected = activeStudents.reduce((sum, s) => sum + s.paid, 0);
  const dueTotal = activeStudents.reduce((sum, s) => sum + Math.max(0, s.fee - s.paid), 0);

  const filteredStudents = useMemo(() => data.students.filter(s =>
    (batchFilter === 'সব ব্যাচ' || s.batch === batchFilter) &&
    `${s.name} ${s.guardian} ${s.phone}`.toLowerCase().includes(search.toLowerCase())
  ), [data.students, batchFilter, search]);

  async function setAttendance(studentId, status, date = attendanceDate) {
    setData(prev => ({ ...prev, attendance: { ...prev.attendance, [date]: { ...(prev.attendance[date] || {}), [studentId]: status } } }));
    if (center?.id) {
      const student = activeStudents.find(row => row.id === studentId);
      try { if (student) await saveAttendance(center.id, [student], date, status, batchIds); }
      catch { setToast('উপস্থিতি অনলাইনে সংরক্ষণ হয়নি—আবার চেষ্টা করুন'); }
    }
  }
  async function markAll(status) {
    const rows = activeStudents.filter(s => attendanceBatch === 'সব ব্যাচ' || s.batch === attendanceBatch);
    const updated = { ...(data.attendance[attendanceDate] || {}) };
    rows.forEach(s => { updated[s.id] = status; });
    setData(prev => ({ ...prev, attendance: { ...prev.attendance, [attendanceDate]: updated } }));
    if (center?.id) {
      try { await saveAttendance(center.id, rows, attendanceDate, status, batchIds); }
      catch { setToast('উপস্থিতি অনলাইনে সংরক্ষণ হয়নি—আবার চেষ্টা করুন'); return; }
    }
    setToast(status === 'present' ? 'সবাইকে উপস্থিত হিসেবে চিহ্নিত করা হয়েছে' : 'উপস্থিতি সংরক্ষণ হয়েছে');
  }
  async function saveCurrentAttendance() {
    const rows = activeStudents.filter(student => data.attendance[attendanceDate]?.[student.id]).map(student => ({ student, status: data.attendance[attendanceDate][student.id] }));
    if (center?.id) {
      try { await saveAttendanceRecords(center.id, rows, attendanceDate, batchIds); setToast('উপস্থিতি ক্লাউডে সংরক্ষণ হয়েছে'); }
      catch { setToast('উপস্থিতি সংরক্ষণ হয়নি—আবার চেষ্টা করুন'); }
    } else setToast('উপস্থিতি এই ব্রাউজারে সংরক্ষণ হয়েছে');
  }
  async function toggleReminderConsent(student) {
    const nextConsent = !student.reminderConsent;
    try {
      if (center?.id) await updateReminderConsent(center.id, student.id, nextConsent);
      setData(prev => ({ ...prev, students: prev.students.map(row => row.id === student.id ? { ...row, reminderConsent: nextConsent } : row) }));
      setToast(nextConsent ? 'অভিভাবকের রিমাইন্ডার সম্মতি নথিভুক্ত হয়েছে' : 'রিমাইন্ডার সম্মতি বাতিল করা হয়েছে');
    } catch (error) { setToast(error.message || 'সম্মতি আপডেট হয়নি'); }
  }
  async function addBatch(name) {
    const cleanName = name.trim();
    if (!cleanName) { setToast('ব্যাচের নাম লিখুন'); return false; }
    if (batchNames.some(value => value.toLocaleLowerCase() === cleanName.toLocaleLowerCase())) { setToast('এই নামে ব্যাচ আগে থেকেই আছে'); return false; }
    try {
      let id = null;
      if (center?.id) { const row = await createBatch(center.id, cleanName); id = row.id; }
      setBatchNames(prev => [...prev, cleanName].sort((a,b)=>a.localeCompare(b,'bn')));
      if (id) setBatchIds(prev => ({ ...prev, [cleanName]: id }));
      setData(prev => ({ ...prev, batchNames: [...(prev.batchNames || batchNames), cleanName] }));
      setToast('নতুন ব্যাচ যোগ হয়েছে'); return true;
    } catch (error) { setToast(error.message || 'ব্যাচ যোগ করা যায়নি'); return false; }
  }
  async function addStudent(form, existingStudent = null) {
    if (existingStudent) {
      if (center?.id) {
        try {
          const saved = await updateStudent(center.id, existingStudent.id, form, batchIds);
          setData(prev => ({ ...prev, students: prev.students.map(row => row.id === existingStudent.id ? { ...saved, paid: existingStudent.paid, fee: existingStudent.fee, joined: existingStudent.joined, active: existingStudent.active } : row) }));
          if (saved.batchId) setBatchIds(prev => ({ ...prev, [form.batch]: saved.batchId }));
        } catch (error) { setToast(error.message || 'শিক্ষার্থীর তথ্য হালনাগাদ হয়নি'); return; }
      } else {
        setData(prev => ({ ...prev, students: prev.students.map(row => row.id === existingStudent.id ? { ...row, ...form, fee: row.fee, paid: row.paid } : row) }));
      }
      setModal(null); setToast('শিক্ষার্থীর প্রোফাইল হালনাগাদ হয়েছে'); return;
    }
    if (center?.id) {
      try {
        const saved = await insertStudent(center.id, form, user.id, batchIds);
        setData(prev => ({ ...prev, students: [saved.student, ...prev.students], payments: saved.payment ? [saved.payment, ...prev.payments] : prev.payments, feeCharges: { ...prev.feeCharges, [saved.student.id]: saved.feeChargeId } }));
        if (saved.batchId) setBatchIds(prev => ({ ...prev, [form.batch]: saved.batchId }));
        setModal(null); setToast('নতুন শিক্ষার্থী যোগ হয়েছে');
      } catch (error) { setToast(error.message || 'শিক্ষার্থী সংরক্ষণ করা যায়নি'); }
      return;
    }
    const newStudent = { ...form, id: Date.now(), fee: Number(form.fee) || 0, paid: Number(form.paid) || 0, active: true, joined: todayISO() };
    setData(prev => ({ ...prev, students: [newStudent, ...prev.students] }));
    if (newStudent.paid > 0) setData(prev => ({ ...prev, payments: [{ id: Date.now() + 1, studentId: newStudent.id, amount: newStudent.paid, method: form.method || 'নগদ', date: todayISO() }, ...prev.payments] }));
    setModal(null); setToast('নতুন শিক্ষার্থী যোগ হয়েছে');
  }
  async function addPayment(studentId, amount, method) {
    const student = data.students.find(row => row.id === studentId);
    if (!student || Number(amount) > Math.max(0, student.fee - student.paid)) { setToast('পেমেন্টের পরিমাণ বকেয়ার বেশি হতে পারবে না'); return; }
    if (center?.id) {
      try {
        const paymentRow = await createPayment(center.id, studentId, data.feeCharges?.[studentId], amount, method, user.id);
        const payment = mapPayment(paymentRow);
        setData(prev => ({ ...prev, students: prev.students.map(s => s.id === studentId ? { ...s, paid: s.paid + Number(amount) } : s), payments: [payment, ...prev.payments] }));
        setModal(null); setToast('পেমেন্ট সফলভাবে যোগ হয়েছে');
      } catch (error) { setToast(error.message || 'পেমেন্ট সংরক্ষণ করা যায়নি'); }
      return;
    }
    setData(prev => ({ ...prev, students: prev.students.map(s => s.id === studentId ? { ...s, paid: Math.min(s.fee, s.paid + Number(amount)) } : s), payments: [{ id: Date.now(), studentId, amount: Number(amount), method, date: todayISO() }, ...prev.payments] }));
    setModal(null); setToast('পেমেন্ট সফলভাবে যোগ হয়েছে');
  }
  async function sendReminder(student) {
    if (!student.reminderConsent) { setToast('রিমাইন্ডার শেয়ারের আগে অভিভাবকের সম্মতি নথিভুক্ত করুন'); return; }
    const left = Math.max(0, student.fee - student.paid);
    const message = `প্রিয় অভিভাবক, ${student.name}-এর এই মাসের কোচিং ফি ${money(left)} বকেয়া রয়েছে। অনুগ্রহ করে সুবিধামতো পরিশোধ করুন। — ${data.centerName}`;
    try {
      let status = 'prepared';
      if (navigator.share) { await navigator.share({ title: 'ফি রিমাইন্ডার', text: message }); }
      else { const digits = student.phone.replace(/\D/g, ''); const waNumber = digits.startsWith('0') ? `88${digits}` : digits; window.open(`https://wa.me/${waNumber}?text=${encodeURIComponent(message)}`, '_blank', 'noopener,noreferrer'); }
      if (center?.id) await saveReminderLog(center.id, student, message, user.id, status);
      setToast(status === 'sent' ? 'রিমাইন্ডার শেয়ার হয়েছে' : 'WhatsApp বার্তা প্রস্তুত—পাঠানোর আগে যাচাই করুন');
    } catch (error) { if (error.name !== 'AbortError') setToast('রিমাইন্ডার শেয়ার করা যায়নি'); }
  }
  function exportCsv() {
    const rows = [['শিক্ষার্থীর নাম', 'ব্যাচ', 'অভিভাবক', 'মোবাইল', 'মাসিক ফি', 'জমা', 'বকেয়া'], ...data.students.map(s => [s.name, s.batch, s.guardian, s.phone, s.fee, s.paid, Math.max(0, s.fee - s.paid)])];
    const csv = '\ufeff' + rows.map(row => row.map(x => `"${String(x).replaceAll('"', '""')}"`).join(',')).join('\n');
    const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); link.download = 'pathshala-student-report.csv'; link.click(); URL.revokeObjectURL(link.href);
    setToast('রিপোর্ট ডাউনলোড হয়েছে');
  }
  function printReceipt(payment) {
    const student = data.students.find(row => row.id === payment.studentId);
    const popup = window.open('', '_blank', 'width=700,height=700');
    if (!popup) { setToast('রসিদ প্রিন্ট করতে pop-up অনুমতি দিন'); return; }
    const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[char]));
    popup.document.write(`<!doctype html><html lang="bn"><meta charset="utf-8"><title>পেমেন্ট রসিদ</title><style>body{font:16px sans-serif;max-width:680px;margin:35px auto;color:#172033}header{text-align:center;border-bottom:2px solid #6154c7;padding-bottom:18px}h1{margin:0 0 8px}.row{display:flex;justify-content:space-between;gap:20px;padding:12px 0;border-bottom:1px solid #ddd}.amount{font-size:25px;font-weight:bold;color:#5143bf}.foot{margin-top:26px;color:#667085;font-size:13px}@media print{button{display:none}body{margin:15mm auto}}</style><header><h1>${esc(data.centerName)}</h1><div>পেমেন্ট রসিদ</div></header><div class="row"><span>রসিদ নম্বর</span><b>${esc(String(payment.id).slice(0,12))}</b></div><div class="row"><span>শিক্ষার্থী</span><b>${esc(student?.name || 'শিক্ষার্থী')}</b></div><div class="row"><span>ব্যাচ</span><b>${esc(student?.batch || '—')}</b></div><div class="row"><span>তারিখ</span><b>${esc(dateBn(payment.date))}</b></div><div class="row"><span>পেমেন্ট পদ্ধতি</span><b>${esc(payment.method)}</b></div><div class="row"><span>পরিশোধিত</span><b class="amount">${esc(money(payment.amount))}</b></div><p class="foot">এই রসিদটি পাঠশালা কোচিং ম্যানেজমেন্ট থেকে তৈরি।</p><button onclick="window.print()">প্রিন্ট / PDF হিসেবে সংরক্ষণ</button><script>window.onload=()=>window.print()</script></html>`);
    popup.document.close();
  }
  async function importStudents(event) {
    const file = event.target.files?.[0]; event.target.value = '';
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.csv')) { setToast('CSV ফাইল নির্বাচন করুন'); return; }
    try {
      const rows = parseCsvRows(await file.text());
      if (rows.length < 2) { setToast('CSV-তে শিক্ষার্থীর তথ্য পাওয়া যায়নি'); return; }
      if (rows.length > 101) { setToast('একবারে সর্বোচ্চ ১০০ জন শিক্ষার্থী আমদানি করা যাবে'); return; }
      const headers = rows[0].map(value => value.trim().toLowerCase());
      const get = (row, candidates) => { const index = headers.findIndex(header => candidates.includes(header)); return index < 0 ? '' : (row[index] || '').trim(); };
      const imported = []; let skipped = 0; let failed = 0;
      for (const [index, row] of rows.slice(1).entries()) {
        const name = get(row, ['name','শিক্ষার্থীর নাম','শিক্ষার্থীর নাম *']);
        const batch = get(row, ['batch','ব্যাচ']) || batchNames[0];
        const guardian = get(row, ['guardian','অভিভাবক','অভিভাবকের নাম']);
        const phone = get(row, ['phone','মোবাইল','মোবাইল নম্বর','অভিভাবকের মোবাইল']);
        const feeValue = get(row, ['monthly_fee','fee','মাসিক ফি']);
        const fee = Number(feeValue);
        if (!name || !guardian || !phone || !Number.isFinite(fee) || fee < 0 || !batchNames.includes(batch)) { failed++; continue; }
        const normalizedPhone = phone.replace(/\D/g, '');
        if (data.students.some(student => student.phone.replace(/\D/g, '') === normalizedPhone) || imported.some(student => student.phone.replace(/\D/g, '') === normalizedPhone)) { skipped++; continue; }
        const form = { name, batch, guardian, phone, fee, paid: 0, reminderConsent: ['yes','true','হ্যাঁ','1'].includes(get(row, ['reminder_consent','সম্মতি']).toLowerCase()) };
        try {
          if (center?.id) {
            const saved = await insertStudent(center.id, form, user.id, batchIds);
            imported.push(saved.student);
            if (saved.feeChargeId) setData(current => ({ ...current, feeCharges: { ...current.feeCharges, [saved.student.id]: saved.feeChargeId } }));
          } else imported.push({ ...form, id: Date.now() + index, paid: 0, active: true, joined: todayISO() });
        } catch { failed++; }
      }
      if (imported.length) setData(current => ({ ...current, students: [...imported, ...current.students] }));
      setToast(`${bn(imported.length)} জন যোগ · ${bn(skipped)}টি ডুপ্লিকেট বাদ · ${bn(failed)}টি ভুল/ব্যর্থ`);
    } catch { setToast('CSV পড়া যায়নি। UTF-8 CSV দিয়ে আবার চেষ্টা করুন।'); }
  }

  function go(next) { setPage(next); setMobileOpen(false); setSearch(''); }

  const nav = [
    { id: 'overview', label: 'ড্যাশবোর্ড', icon: LayoutDashboard },
    { id: 'students', label: 'শিক্ষার্থী', icon: UsersRound, badge: bn(activeStudents.length) },
    { id: 'attendance', label: 'উপস্থিতি', icon: ClipboardCheck },
    { id: 'fees', label: 'ফি ও বকেয়া', icon: WalletCards, badge: dueStudents.length ? bn(dueStudents.length) : null },
    { id: 'reports', label: 'রিপোর্ট', icon: ChartNoAxesCombined },
    { id: 'operations', label: 'কাজের কেন্দ্র', icon: ClipboardList },
  ];

  return <div className="app-shell">
    <aside className={`sidebar ${mobileOpen ? 'sidebar-open' : ''}`}>
      <div className="brand"><div className="brand-mark"><BookOpen size={22} strokeWidth={2.4}/></div><div><strong>পাঠশালা</strong><span>কোচিং ম্যানেজমেন্ট</span></div><button className="icon-btn close-sidebar" onClick={() => setMobileOpen(false)} aria-label="বন্ধ করুন"><X size={19}/></button></div>
      <div className="center-switch"><div className="center-avatar">পা</div><div className="center-info"><strong>{data.centerName}</strong><span>{user?.user_metadata?.full_name || user?.email || (demo ? 'ডেমো অ্যাকাউন্ট' : 'সেন্টার')}</span></div>{centers.length > 1 && <select className="center-select" aria-label="সেন্টার পরিবর্তন" value={center?.id || ''} onChange={event => onSwitchCenter(event.target.value)}>{centers.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select>}<ChevronDown size={16}/></div>
      <div className="nav-label">মেনু</div>
      <nav>{nav.map(item => <button key={item.id} className={`nav-link ${page === item.id ? 'active' : ''}`} onClick={() => go(item.id)}><item.icon size={19}/><span>{item.label}</span>{item.badge && <small>{item.badge}</small>}</button>)}</nav>
      <div className="sidebar-spacer"/>
      <div className="help-card"><div className="help-icon"><Sparkles size={17}/></div><strong>আপনার হিসাব, এখন হাতের মুঠোয়</strong><p>উপস্থিতি ও ফি ব্যবস্থাপনা সহজ করুন।</p><button onClick={() => setToast('সহায়তা: hello@pathshala.app')}>সহায়তা দেখুন <ArrowUpRight size={14}/></button></div>
      <button className={`nav-link settings-link ${page === 'settings' ? 'active' : ''}`} onClick={() => go('settings')}><Settings size={19}/><span>সেটিংস</span></button>
      <div className="profile-row"><div className="profile-avatar">{(user?.user_metadata?.full_name || user?.email || 'আ').slice(0,1)}</div><div><strong>{user?.user_metadata?.full_name || user?.email || 'ডেমো ব্যবহারকারী'}</strong><span>{demo ? 'ডেমো মোড' : 'সেন্টার মালিক'}</span></div><button className="icon-btn" title="সাইন আউট" onClick={onSignOut}><LogOut size={17}/></button></div>
    </aside>
    {mobileOpen && <div className="mobile-scrim" onClick={() => setMobileOpen(false)}/>}
    <main className="main-area">
      <header className="topbar"><button className="icon-btn menu-toggle" onClick={() => setMobileOpen(true)} aria-label="মেনু"><Menu size={21}/></button><div className="crumb">পাঠশালা <span>/</span> <b>{nav.find(n => n.id === page)?.label || (page === 'settings' ? 'সেটিংস' : 'শিক্ষার্থী')}</b></div><div className="top-actions"><div className="top-date"><CalendarDays size={16}/><span>{new Intl.DateTimeFormat('bn-BD', { weekday: 'short', day: 'numeric', month: 'long' }).format(new Date())}</span></div><button className="icon-btn notification-btn" onClick={() => go('fees')} aria-label="বকেয়া বিজ্ঞপ্তি"><Bell size={19}/>{dueStudents.length > 0 && <i/>}</button><div className="top-avatar">{(user?.user_metadata?.full_name || user?.email || 'আ').slice(0,1)}</div></div></header>
      <div className="page-content">
        {page === 'overview' && <Dashboard data={data} userName={user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'বন্ধু'} demo={demo} activeStudents={activeStudents} dueStudents={dueStudents} dueTotal={dueTotal} collected={collected} onPage={go} onAdd={() => setModal({ type: 'student' })} onPay={s => setModal({ type: 'payment', student: s })} onReminder={sendReminder}/>}
        {page === 'students' && <StudentsPage demo={demo} batches={batchOptions} students={filteredStudents} query={search} setQuery={setSearch} batch={batchFilter} setBatch={setBatchFilter} onAdd={() => setModal({ type: 'student' })} onImport={importStudents} onEdit={student => setModal({ type: 'student', student })} onPay={s => setModal({ type: 'payment', student: s })} onReminder={sendReminder} onConsent={toggleReminderConsent}/>}
        {page === 'attendance' && <AttendancePage demo={demo} batches={batchOptions} students={activeStudents} attendance={data.attendance[attendanceDate] || {}} date={attendanceDate} setDate={setAttendanceDate} batch={attendanceBatch} setBatch={setAttendanceBatch} onSet={setAttendance} onAll={markAll} onSave={saveCurrentAttendance}/>}
        {page === 'fees' && <FeesPage demo={demo} students={activeStudents} payments={data.payments} onPay={s => setModal({ type: 'payment', student: s })} onReminder={sendReminder}/>}
        {page === 'reports' && <ReportsPage demo={demo} batchNames={batchNames} students={activeStudents} payments={data.payments} attendance={data.attendance} collected={collected} dueTotal={dueTotal} onExport={exportCsv} onReceipt={printReceipt}/>}
        {page === 'operations' && <OperationsPage center={center} user={user} batches={batchNames.map(name => ({ name, id: batchIds[name] }))} students={activeStudents} demo={demo} onToast={setToast}/>}
        {page === 'settings' && <SettingsPage demo={demo} centerName={data.centerName} batchNames={batchNames} onAddBatch={addBatch} onSave={async name => { try { if (center?.id) await saveCenterName(center.id, name); setData(prev => ({ ...prev, centerName: name })); setToast('সেন্টারের তথ্য আপডেট হয়েছে'); } catch (error) { setToast(error.message || 'সেন্টারের তথ্য আপডেট হয়নি'); } }}/>}      </div>
    </main>
    {modal?.type === 'student' && <StudentModal student={modal.student} batchNames={batchNames} onClose={() => setModal(null)} onSave={form => addStudent(form, modal.student)}/>}
    {modal?.type === 'payment' && <PaymentModal student={modal.student} onClose={() => setModal(null)} onSave={addPayment}/>}
    {toast && <div className="toast"><CircleCheck size={18}/>{toast}</div>}
  </div>;
}

function Dashboard({ data, userName, demo, activeStudents, dueStudents, dueTotal, collected, onPage, onAdd, onPay, onReminder }) {
  const paidCount = activeStudents.filter(s => s.paid >= s.fee).length;
  const paidRate = activeStudents.length ? Math.round(paidCount / activeStudents.length * 100) : 0;
  const attendance = data.attendance[todayISO()] || {};
  const present = activeStudents.filter(s => attendance[s.id] === 'present').length;
  const absent = activeStudents.filter(s => attendance[s.id] === 'absent').length;
  return <>
    <div className="welcome-row"><div><div className="eyebrow"><span className="eyebrow-dot"/> আজকের সারাংশ</div><h1>আসসালামু আলাইকুম, {userName} <span className="wave">👋</span></h1><p>আপনার সেন্টারের আজকের কার্যক্রম এক নজরে দেখে নিন।</p></div><button className="button button-primary" onClick={onAdd}><Plus size={18}/> নতুন শিক্ষার্থী</button></div>
    <div className="stat-grid">
      <StatCard label="মোট শিক্ষার্থী" value={bn(activeStudents.length)} detail="সক্রিয় শিক্ষার্থী" icon={UsersRound} tone="purple" trend="এই মাসে" trendValue="+১২%"/>
      <StatCard label="আজ উপস্থিত" value={`${bn(present)}/${bn(activeStudents.length)}`} detail={`${bn(absent)} জন অনুপস্থিত`} icon={ClipboardCheck} tone="green" trend="উপস্থিতি" trendValue={activeStudents.length ? `${bn(Math.round(present / activeStudents.length * 100))}%` : '০%'}/>
      <StatCard label="এই মাসে আদায়" value={money(collected)} detail={`মোট লক্ষ্যমাত্রা ${money(activeStudents.reduce((a,s)=>a+s.fee,0))}`} icon={WalletCards} tone="blue" trend="আদায়ের হার" trendValue={`${bn(paidRate)}%`}/>
      <StatCard label="মোট বকেয়া" value={money(dueTotal)} detail={`${bn(dueStudents.length)} জন শিক্ষার্থীর বাকি`} icon={CircleAlert} tone="orange" trend="এই মাসে" trendValue={dueStudents.length ? 'অ্যাকশন দরকার' : 'কোনো বকেয়া নেই'} alert={!!dueStudents.length}/>
    </div>
    <div className="content-grid">
      <section className="panel attendance-panel"><div className="panel-heading"><div><h2>আজকের উপস্থিতি</h2><p>{new Intl.DateTimeFormat('bn-BD', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date())}</p></div><button className="text-link" onClick={() => onPage('attendance')}>সব দেখুন <ArrowUpRight size={15}/></button></div><div className="attendance-overview"><div className="ring" style={{ '--progress': activeStudents.length ? present / activeStudents.length * 100 : 0 }}><div><strong>{bn(activeStudents.length ? Math.round(present / activeStudents.length * 100) : 0)}%</strong><span>উপস্থিত</span></div></div><div className="att-legend"><div><i className="dot dot-green"/><span>উপস্থিত</span><b>{bn(present)} জন</b></div><div><i className="dot dot-red"/><span>অনুপস্থিত</span><b>{bn(absent)} জন</b></div><div><i className="dot dot-gray"/><span>বাকি</span><b>{bn(Math.max(0, activeStudents.length - present - absent))} জন</b></div></div></div><div className="att-footer"><div className="tiny-avatars">{activeStudents.slice(0,4).map((s,i)=><span key={s.id} className={`tiny-avatar tint-${i+1}`}>{s.name[0]}</span>)}<span className="tiny-more">+{bn(Math.max(0,activeStudents.length-4))}</span></div><button className="button button-soft" onClick={() => onPage('attendance')}>উপস্থিতি নিন <ArrowUpRight size={15}/></button></div></section>
      <section className="panel collection-panel"><div className="panel-heading"><div><h2>ফি সংগ্রহ</h2><p>চলতি মাসের সারাংশ</p></div><button className="icon-btn subtle" onClick={() => onPage('reports')} aria-label="রিপোর্ট"><MoreHorizontal size={20}/></button></div><div className="collection-amount">{money(collected)}<span> / {money(activeStudents.reduce((a,s)=>a+s.fee,0))}</span></div><div className="progress-track"><div style={{ width: `${activeStudents.reduce((a,s)=>a+s.fee,0) ? Math.min(100, collected/activeStudents.reduce((a,s)=>a+s.fee,0)*100) : 0}%` }}/></div><div className="collection-caption"><span><i className="dot dot-purple"/> আদায় হয়েছে</span><b>{bn(activeStudents.length ? Math.round(collected/activeStudents.reduce((a,s)=>a+s.fee,0)*100) : 0)}%</b></div><div className="collection-summary"><div><span>জমা দিয়েছে</span><strong>{bn(activeStudents.filter(s=>s.paid>=s.fee).length)} জন</strong></div><div><span>বাকি রয়েছে</span><strong className="text-orange">{bn(dueStudents.length)} জন</strong></div></div><button className="full-link" onClick={() => onPage('fees')}>ফি বিস্তারিত দেখুন <ArrowUpRight size={15}/></button></section>
    </div>
    <section className="panel due-panel"><div className="panel-heading"><div><h2>বকেয়া ফি</h2><p>যেসব শিক্ষার্থীর ফি এখনো সম্পূর্ণ জমা হয়নি</p></div><button className="text-link" onClick={() => onPage('fees')}>সব শিক্ষার্থী <ArrowUpRight size={15}/></button></div><div className="table-wrap"><table><thead><tr><th>শিক্ষার্থী</th><th>ব্যাচ</th><th>অভিভাবকের নম্বর</th><th>মাসিক ফি</th><th>বকেয়া</th><th>অ্যাকশন</th></tr></thead><tbody>{dueStudents.slice(0,4).map(s=><tr key={s.id}><td><StudentIdentity student={s}/></td><td><span className="batch-pill">{s.batch}</span></td><td className="muted-cell">{s.phone}</td><td>{money(s.fee)}</td><td><span className="due-badge">{money(Math.max(0,s.fee-s.paid))}</span></td><td><div className="row-actions"><button className="small-action" disabled={!s.reminderConsent} title={s.reminderConsent?'রিমাইন্ডার শেয়ার করুন':'সম্মতি নথিভুক্ত নয়'} onClick={()=>onReminder(s)}><MessageCircle size={14}/> রিমাইন্ডার</button><button className="icon-btn mini" onClick={()=>onPay(s)} title="পেমেন্ট যোগ করুন"><Plus size={16}/></button></div></td></tr>)}</tbody></table>{dueStudents.length === 0 && <EmptyState title="চমৎকার! কোনো বকেয়া নেই" text="সব শিক্ষার্থীর ফি পরিশোধ সম্পন্ন হয়েছে।"/>}</div></section>
    <div className="bottom-grid"><section className="panel quick-panel"><div className="panel-heading"><div><h2>দ্রুত কাজ</h2><p>প্রতিদিনের কাজ এক ট্যাপে</p></div></div><div className="quick-actions"><button onClick={onAdd}><span className="quick-icon violet"><UserRoundPlus size={19}/></span><b>শিক্ষার্থী যোগ</b><small>নতুন ভর্তি</small></button><button onClick={()=>onPage('attendance')}><span className="quick-icon mint"><ClipboardCheck size={19}/></span><b>উপস্থিতি নিন</b><small>আজকের ক্লাস</small></button><button onClick={()=>onPage('fees')}><span className="quick-icon peach"><CreditCard size={19}/></span><b>ফি জমা নিন</b><small>পেমেন্ট রেকর্ড</small></button><button onClick={()=>onPage('reports')}><span className="quick-icon sky"><FileText size={19}/></span><b>রিপোর্ট দেখুন</b><small>মাসিক হিসাব</small></button></div></section><section className="panel activity-panel"><div className="panel-heading"><div><h2>সাম্প্রতিক পেমেন্ট</h2><p>সর্বশেষ জমার হিসাব</p></div><button className="text-link" onClick={()=>onPage('fees')}>সব দেখুন <ArrowUpRight size={15}/></button></div><div className="activity-list">{data.payments.slice(0,3).map(p=>{const student=data.students.find(s=>s.id===p.studentId); return <div className="activity-item" key={p.id}><div className="activity-icon"><WalletCards size={17}/></div><div className="activity-copy"><b>{student?.name || 'শিক্ষার্থী'}</b><span>{p.method} · {dateBn(p.date)}</span></div><strong>{money(p.amount)}</strong></div>})}{data.payments.length===0&&<EmptyState title="এখনো কোনো পেমেন্ট নেই" text="পেমেন্ট যোগ করলে এখানে দেখা যাবে।"/>}</div></section></div>
    <div className="demo-note"><CircleAlert size={15}/>{demo ? 'ডেমো তথ্য শুধু এই ব্রাউজারে সংরক্ষিত হয়।' : 'তথ্য নিরাপদভাবে আপনার Supabase সেন্টার ডেটাবেসে সংরক্ষিত।'}</div>
  </>;
}
function StatCard({label,value,detail,icon:Icon,tone,trend,trendValue,alert}) { return <div className="stat-card"><div className="stat-top"><span>{label}</span><div className={`stat-icon ${tone}`}><Icon size={18}/></div></div><div className="stat-value">{value}</div><div className="stat-detail">{detail}</div><div className="stat-trend"><span className={alert?'trend-alert':'trend-good'}>{alert?<CircleAlert size={13}/>:<TrendingUp size={13}/>} {trendValue}</span><small>{trend}</small></div></div>; }
function StudentIdentity({student}) { return <div className="student-identity"><span className={`student-avatar avatar-${student.id%5}`}>{student.name[0]}</span><span><b>{student.name}</b><small>{student.guardian}</small></span></div>; }
function EmptyState({title,text}) { return <div className="empty-state"><div><CheckCheck size={22}/></div><b>{title}</b><span>{text}</span></div>; }

function StudentsPage({demo,batches,students,query,setQuery,batch,setBatch,onAdd,onImport,onEdit,onPay,onReminder,onConsent}) {
  return <><div className="page-title-row"><div><div className="eyebrow"><span className="eyebrow-dot"/> শিক্ষার্থী ব্যবস্থাপনা</div><h1>শিক্ষার্থীরা</h1><p>আপনার সেন্টারের সব শিক্ষার্থীর তথ্য এক জায়গায়।</p></div><div className="student-page-actions"><label className="button button-outline csv-import"><Upload size={16}/> CSV আমদানি<input type="file" accept=".csv,text/csv" onChange={onImport}/></label><button className="button button-primary" onClick={onAdd}><Plus size={18}/> শিক্ষার্থী যোগ করুন</button></div></div><section className="panel list-panel"><div className="list-toolbar"><div className="search-box"><Search size={17}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="নাম বা মোবাইল দিয়ে খুঁজুন..."/></div><div className="filter-control"><Filter size={16}/><select value={batch} onChange={e=>setBatch(e.target.value)}>{batches.map(b=><option key={b}>{b}</option>)}</select><ChevronDown size={14}/></div><span className="result-count">{bn(students.length)} জন শিক্ষার্থী</span></div><div className="table-wrap"><table><thead><tr><th>শিক্ষার্থী</th><th>ব্যাচ</th><th>অভিভাবক</th><th>মাসিক ফি</th><th>জমা</th><th>অবস্থা</th><th>অ্যাকশন</th></tr></thead><tbody>{students.map(s=><tr key={s.id}><td><StudentIdentity student={s}/></td><td><span className="batch-pill">{s.batch}</span></td><td><span className="guardian-cell">{s.guardian}<small>{s.phone}</small></span></td><td>{money(s.fee)}</td><td><b>{money(s.paid)}</b><small className="sub-cell">বকেয়া {money(Math.max(0,s.fee-s.paid))}</small></td><td><span className={`status-pill ${s.paid>=s.fee?'status-paid':'status-due'}`}><i/>{s.paid>=s.fee?'পরিশোধিত':'বকেয়া'}</span></td><td><div className="row-actions"><button className="icon-btn mini" title="শিক্ষার্থীর প্রোফাইল সম্পাদনা" onClick={()=>onEdit(s)}><MoreHorizontal size={16}/></button><button className={`icon-btn mini consent-action ${s.reminderConsent?'consent-on':''}`} title={s.reminderConsent?'সম্মতি বাতিল করুন':'সম্মতি নথিভুক্ত করুন'} onClick={()=>onConsent(s)}><ShieldCheck size={15}/></button><button className="icon-btn mini" title="পেমেন্ট যোগ করুন" onClick={()=>onPay(s)}><Plus size={16}/></button>{s.paid<s.fee&&<button className="icon-btn mini" title={s.reminderConsent?'রিমাইন্ডার শেয়ার করুন':'সম্মতি নথিভুক্ত নয়'} disabled={!s.reminderConsent} onClick={()=>onReminder(s)}><MessageCircle size={16}/></button>}</div></td></tr>)}</tbody></table>{students.length===0&&<EmptyState title="কোনো শিক্ষার্থী পাওয়া যায়নি" text="সার্চ বা ব্যাচ ফিল্টার পরিবর্তন করে দেখুন।"/>}</div></section><div className="demo-note"><CircleAlert size={15}/> {demo ? 'শিক্ষার্থীর তথ্য এই ব্রাউজারে থাকে।' : 'শিক্ষার্থীর তথ্য আপনার ক্লাউড ডেটাবেসে সংরক্ষিত।'}</div></>;
}

function AttendancePage({demo,batches,students,attendance,date,setDate,batch,setBatch,onSet,onAll,onSave}) {
  const visible = students.filter(s=>batch==='সব ব্যাচ'||s.batch===batch);
  const marked = visible.filter(s=>attendance[s.id]).length;
  const present=visible.filter(s=>attendance[s.id]==='present').length;
  const goDate=step=>{const d=new Date(`${date}T12:00:00`);d.setDate(d.getDate()+step);setDate(localISO(d));};
  return <><div className="page-title-row"><div><div className="eyebrow"><span className="eyebrow-dot"/> ক্লাস ট্র্যাকিং</div><h1>উপস্থিতি</h1><p>ব্যাচ অনুযায়ী শিক্ষার্থীদের উপস্থিতি নিন।</p></div><div className="date-navigator"><button className="icon-btn" onClick={()=>goDate(-1)} aria-label="আগের দিন"><ChevronLeft size={18}/></button><label><CalendarDays size={16}/><input type="date" value={date} onChange={e=>setDate(e.target.value)}/></label><button className="icon-btn" onClick={()=>goDate(1)} aria-label="পরের দিন"><ChevronRight size={18}/></button></div></div><div className="attendance-summary-row"><div className="summary-chip"><span className="summary-icon green"><CircleCheck size={18}/></span><span><small>উপস্থিত</small><b>{bn(present)} জন</b></span></div><div className="summary-chip"><span className="summary-icon red"><CircleAlert size={18}/></span><span><small>অনুপস্থিত</small><b>{bn(visible.filter(s=>attendance[s.id]==='absent').length)} জন</b></span></div><div className="summary-chip"><span className="summary-icon gray"><Clock3 size={18}/></span><span><small>চিহ্নিত হয়েছে</small><b>{bn(marked)} / {bn(visible.length)}</b></span></div></div><section className="panel attendance-list-panel"><div className="list-toolbar"><div className="filter-control"><Filter size={16}/><select value={batch} onChange={e=>setBatch(e.target.value)}>{batches.map(b=><option key={b}>{b}</option>)}</select><ChevronDown size={14}/></div><div className="toolbar-spacer"/><button className="button button-outline" onClick={()=>onAll('present')}><Check size={16}/> সবাই উপস্থিত</button><button className="button button-primary" onClick={onSave}><CheckCheck size={16}/> সংরক্ষণ</button></div><div className="attendance-rows">{visible.map(s=>{const status=attendance[s.id]||'unmarked'; return <div className="attendance-row" key={s.id}><StudentIdentity student={s}/><span className="batch-pill attendance-batch">{s.batch}</span><div className="attendance-options"><button className={status==='present'?'selected present':''} onClick={()=>onSet(s.id,'present')}><CircleCheck size={16}/> উপস্থিত</button><button className={status==='absent'?'selected absent':''} onClick={()=>onSet(s.id,'absent')}><X size={16}/> অনুপস্থিত</button><button className={status==='late'?'selected late':''} onClick={()=>onSet(s.id,'late')}><Clock3 size={16}/> দেরি</button></div></div>})}{visible.length===0&&<EmptyState title="এই ব্যাচে শিক্ষার্থী নেই" text="অন্য ব্যাচ বেছে নিন বা শিক্ষার্থী যোগ করুন।"/>}</div><div className="attendance-footer"><span>তারিখ: <b>{dateBn(date)}</b></span><span>মোট শিক্ষার্থী: <b>{bn(visible.length)} জন</b></span></div></section><div className="demo-note"><CircleAlert size={15}/> {demo ? 'উপস্থিতির তথ্য এই ব্রাউজারে সংরক্ষিত হয়।' : 'উপস্থিতির তথ্য Supabase-এ সিঙ্ক হয়।'}</div></>;
}

function FeesPage({demo,students,payments,onPay,onReminder}) {
  const due = students.filter(s=>s.paid<s.fee); const paid=students.filter(s=>s.paid>=s.fee);
  const [tab,setTab]=useState('সব'); const filtered=tab==='বকেয়া'?due:tab==='পরিশোধিত'?paid:students;
  const monthPayments=payments.filter(p=>p.date.startsWith(thisMonth));
  return <><div className="page-title-row"><div><div className="eyebrow"><span className="eyebrow-dot"/> পেমেন্ট ট্র্যাকিং</div><h1>ফি ও বকেয়া</h1><p>মাসিক ফি, জমা এবং বকেয়ার হিসাব রাখুন।</p></div><button className="button button-primary" onClick={()=>due[0]?onPay(due[0]):null} disabled={!due.length}><Plus size={18}/> পেমেন্ট যোগ করুন</button></div><div className="fee-stat-grid"><div className="fee-stat panel"><span className="fee-stat-icon mint"><WalletCards size={19}/></span><div><small>এই মাসে জমা</small><strong>{money(monthPayments.reduce((sum,p)=>sum+p.amount,0))}</strong><span>{bn(monthPayments.length)}টি পেমেন্ট</span></div></div><div className="fee-stat panel"><span className="fee-stat-icon orange"><CircleAlert size={19}/></span><div><small>বকেয়া মোট</small><strong>{money(due.reduce((sum,s)=>sum+s.fee-s.paid,0))}</strong><span>{bn(due.length)} জন শিক্ষার্থী</span></div></div><div className="fee-stat panel"><span className="fee-stat-icon blue"><CircleCheck size={19}/></span><div><small>সম্পূর্ণ পরিশোধ</small><strong>{bn(paid.length)} জন</strong><span>এই মাসে</span></div></div></div><section className="panel list-panel"><div className="list-toolbar"><div className="tab-switcher">{['সব','বকেয়া','পরিশোধিত'].map(t=><button key={t} className={tab===t?'active':''} onClick={()=>setTab(t)}>{t}{t==='বকেয়া'&&<span>{bn(due.length)}</span>}</button>)}</div><span className="result-count">{bn(filtered.length)} জন শিক্ষার্থী</span></div><div className="table-wrap"><table><thead><tr><th>শিক্ষার্থী</th><th>ব্যাচ</th><th>মাসিক ফি</th><th>জমা</th><th>বকেয়া</th><th>স্ট্যাটাস</th><th>অ্যাকশন</th></tr></thead><tbody>{filtered.map(s=><tr key={s.id}><td><StudentIdentity student={s}/></td><td><span className="batch-pill">{s.batch}</span></td><td>{money(s.fee)}</td><td className="text-green">{money(s.paid)}</td><td><b className={s.paid<s.fee?'text-orange':'muted-cell'}>{money(Math.max(0,s.fee-s.paid))}</b></td><td><span className={`status-pill ${s.paid>=s.fee?'status-paid':'status-due'}`}><i/>{s.paid>=s.fee?'পরিশোধিত':'বকেয়া'}</span></td><td><div className="row-actions">{s.paid<s.fee&&<button className="small-action" disabled={!s.reminderConsent} title={s.reminderConsent?'রিমাইন্ডার শেয়ার করুন':'সম্মতি নথিভুক্ত নয়'} onClick={()=>onReminder(s)}><MessageCircle size={14}/> রিমাইন্ডার</button>}<button className="icon-btn mini" onClick={()=>onPay(s)} title="পেমেন্ট যোগ করুন"><Plus size={16}/></button></div></td></tr>)}</tbody></table>{filtered.length===0&&<EmptyState title="এই তালিকায় কেউ নেই" text="অন্য ক্যাটাগরি বেছে দেখুন।"/>}</div></section><div className="demo-note"><CircleAlert size={15}/> {demo ? 'আর্থিক রেকর্ড এই ব্রাউজারে থাকে—CSV ব্যাকআপ নিন।' : 'আর্থিক রেকর্ড Supabase-এ সংরক্ষিত—CSV রিপোর্ট ডাউনলোড করতে পারবেন।'}</div></>;
}

function ReportsPage({demo,batchNames,students,payments,attendance,collected,dueTotal,onExport,onReceipt}) {
  const paid=students.filter(s=>s.paid>=s.fee).length;
  const days=Object.keys(attendance).sort().slice(-7);
  const chartDays=days.length?days:[todayISO()];
  const bars=chartDays.map(day=>({day, count:students.filter(s=>attendance[day]?.[s.id]==='present').length}));
  const max=Math.max(1,...bars.map(b=>b.count));
  const paymentRows=payments.slice(0,6);
  return <><div className="page-title-row"><div><div className="eyebrow"><span className="eyebrow-dot"/> সেন্টারের অগ্রগতি</div><h1>রিপোর্ট</h1><p>উপস্থিতি, আদায় ও বকেয়ার সারসংক্ষেপ।</p></div><button className="button button-outline" onClick={onExport}><Download size={17}/> CSV ডাউনলোড</button></div><div className="report-kpis"><div className="panel report-kpi"><span>এই মাসে মোট আদায়</span><strong>{money(collected)}</strong><small><TrendingUp size={14}/> শিক্ষার্থীদের জমা</small></div><div className="panel report-kpi"><span>মোট বকেয়া</span><strong className="text-orange">{money(dueTotal)}</strong><small><CircleAlert size={14}/> সংগ্রহের অপেক্ষায়</small></div><div className="panel report-kpi"><span>পরিশোধ সম্পন্ন</span><strong>{bn(paid)} <em>/ {bn(students.length)}</em></strong><small><CircleCheck size={14}/> শিক্ষার্থী</small></div><div className="panel report-kpi"><span>মোট শিক্ষার্থী</span><strong>{bn(students.length)}</strong><small><UsersRound size={14}/> সক্রিয়</small></div></div><div className="reports-grid"><section className="panel chart-panel"><div className="panel-heading"><div><h2>উপস্থিতির প্রবণতা</h2><p>সর্বশেষ সংরক্ষিত দিনগুলো</p></div><span className="chart-legend"><i/> উপস্থিত</span></div><div className="chart-area"><div className="y-labels"><span>{bn(max)}</span><span>{bn(Math.ceil(max/2))}</span><span>০</span></div><div className="bar-chart">{bars.map((b,i)=><div className="bar-group" key={b.day}><div className="bar-space"><div className={`bar ${i===bars.length-1?'bar-current':''}`} style={{height:`${Math.max(7,b.count/max*100)}%`}} title={`${bn(b.count)} জন উপস্থিত`}/></div><span>{new Intl.DateTimeFormat('bn-BD',{day:'numeric',month:'short'}).format(new Date(`${b.day}T00:00:00`))}</span></div>)}</div></div></section><section className="panel chart-panel"><div className="panel-heading"><div><h2>ব্যাচভিত্তিক শিক্ষার্থী</h2><p>সক্রিয় শিক্ষার্থীর বণ্টন</p></div></div><div className="batch-report-list">{batchNames.map((b,i)=>{const count=students.filter(s=>s.batch===b).length;const colors=['purple','blue','orange'];return <div className="batch-report" key={b}><div className={`batch-report-icon ${colors[i]}`}><GraduationCap size={17}/></div><div className="batch-report-main"><div><b>{b}</b><span>{bn(count)} জন</span></div><div className="progress-track thin"><div className={colors[i]} style={{width:`${students.length?count/students.length*100:0}%`}}/></div></div></div>})}</div></section></div><section className="panel list-panel report-payments"><div className="panel-heading"><div><h2>সাম্প্রতিক লেনদেন</h2><p>সর্বশেষ পেমেন্ট রেকর্ড</p></div></div><div className="table-wrap"><table><thead><tr><th>শিক্ষার্থী</th><th>পেমেন্ট তারিখ</th><th>পদ্ধতি</th><th>পরিমাণ</th><th>রসিদ</th></tr></thead><tbody>{paymentRows.map(p=><tr key={p.id}><td><StudentIdentity student={students.find(s=>s.id===p.studentId)||{name:'শিক্ষার্থী',guardian:'',id:p.studentId}}/></td><td>{dateBn(p.date)}</td><td><span className="batch-pill">{p.method}</span></td><td><b>{money(p.amount)}</b></td><td><button className="icon-btn mini" title="রসিদ প্রিন্ট বা PDF" onClick={()=>onReceipt(p)}><Printer size={15}/></button></td></tr>)}</tbody></table>{!paymentRows.length&&<EmptyState title="কোনো লেনদেন নেই" text="পেমেন্ট যোগ করলে রিপোর্টে দেখা যাবে।"/>}</div></section><div className="demo-note"><CircleAlert size={15}/> {demo ? 'রিপোর্টগুলো ডেমো ডেটা থেকে তৈরি।' : 'রিপোর্টগুলো সেন্টারের ক্লাউড ডেটা থেকে তৈরি।'}</div></>;
}

function SettingsPage({demo,centerName,batchNames,onAddBatch,onSave}) {
  const [name,setName]=useState(centerName);
  const [newBatch,setNewBatch]=useState('');
  async function submitBatch(event) { event.preventDefault(); if (await onAddBatch(newBatch)) setNewBatch(''); }
  return <><div className="page-title-row"><div><div className="eyebrow"><span className="eyebrow-dot"/> আপনার অ্যাকাউন্ট</div><h1>সেটিংস</h1><p>সেন্টারের তথ্য, ব্যাচ ও ডেটা ব্যবস্থাপনা।</p></div></div><section className="panel settings-panel"><div className="settings-section"><span className="settings-symbol"><BookOpen size={19}/></span><div><h2>সেন্টারের তথ্য</h2><p>অভিভাবকের রিমাইন্ডার ও রসিদে এই নাম ব্যবহার হবে।</p></div></div><label className="field-label">সেন্টারের নাম<input value={name} onChange={e=>setName(e.target.value)} placeholder="যেমন: পাঠশালা কোচিং সেন্টার"/></label><button className="button button-primary" onClick={()=>onSave(name.trim()||'আমার কোচিং সেন্টার')}>পরিবর্তন সংরক্ষণ</button><div className="settings-divider"/><div className="settings-section"><span className="settings-symbol"><GraduationCap size={19}/></span><div><h2>ব্যাচ ব্যবস্থাপনা</h2><p>নিজের সেন্টারের ক্লাস ও ব্যাচ যোগ করুন।</p></div></div><form className="batch-add-form" onSubmit={submitBatch}><label className="field-label">নতুন ব্যাচের নাম<input value={newBatch} onChange={e=>setNewBatch(e.target.value)} placeholder="যেমন: একাদশ শ্রেণি — রসায়ন" maxLength={100}/></label><button className="button button-primary" type="submit"><Plus size={16}/> ব্যাচ যোগ করুন</button></form><div className="batch-chips">{batchNames.map(batch=><span className="batch-pill" key={batch}>{batch}</span>)}</div><div className="settings-divider"/><div className="settings-section"><span className="settings-symbol orange"><Download size={19}/></span><div><h2>আপনার তথ্যের ব্যাকআপ</h2><p>শিক্ষার্থীর তালিকা CSV ফাইল হিসেবে ডাউনলোড করুন।</p></div></div><p className="settings-warning"><CircleAlert size={16}/>{demo ? 'তথ্য শুধু এই ব্রাউজারে থাকে। ব্রাউজারের ডেটা মুছে ফেললে রেকর্ড হারিয়ে যেতে পারে।' : 'তথ্য Supabase-এ আপনার অ্যাকাউন্টের সঙ্গে সুরক্ষিতভাবে রাখা হয়; কেবল আপনার সেন্টারের অনুমোদিত সদস্যরা দেখতে পারেন। CSV ডাউনলোড করে নিজস্ব ব্যাকআপও রাখুন।'}</p></section><div className="demo-note"><CircleAlert size={15}/>{demo ? 'ডেমো মোডে অ্যাকাউন্ট লগইন বা ক্লাউড সিঙ্ক নেই।' : 'স্বয়ংক্রিয় SMS/WhatsApp পাঠাতে আলাদা অনুমোদিত মেসেজিং provider-এর API key/configuration লাগবে।'}</div></>;
}

function StudentModal({student,batchNames,onClose,onSave}) {
  const [form,setForm]=useState(()=>student?{name:student.name,batch:student.batch,guardian:student.guardian,phone:student.phone,fee:String(student.fee),paid:'0',method:'নগদ',reminderConsent:student.reminderConsent,school:student.school||'',className:student.className||'',rollNumber:student.rollNumber||'',birthDate:student.birthDate||'',address:student.address||'',studentPhone:student.studentPhone||'',alternatePhone:student.alternatePhone||'',note:student.note||''}:{name:'',batch:batchNames[0]||'',guardian:'',phone:'',fee:'',paid:'0',method:'নগদ',reminderConsent:false,school:'',className:'',rollNumber:'',birthDate:'',address:'',studentPhone:'',alternatePhone:'',note:''});
  const [error,setError]=useState('');
  function submit(e){e.preventDefault(); if(!form.name.trim()||!form.guardian.trim()||!form.phone.trim()){setError('নাম, অভিভাবক ও মোবাইল নম্বর পূরণ করুন।');return;}if(!student&&Number(form.paid)>Number(form.fee)){setError('জমার পরিমাণ মাসিক ফির বেশি হতে পারবে না।');return;}onSave(form);}
  return <Modal title={student?'শিক্ষার্থীর প্রোফাইল':'নতুন শিক্ষার্থী যোগ করুন'} subtitle={student?'শিক্ষার্থীর তথ্য হালনাগাদ করুন। ফি পরিবর্তন আলাদা billing action।':'শিক্ষার্থীর তথ্য পূরণ করে তালিকায় যোগ করুন।'} onClose={onClose}><form onSubmit={submit}><div className="form-grid"><Field label="শিক্ষার্থীর নাম *"><input autoFocus value={form.name} onChange={e=>setForm({...form,name:e.target.value})} placeholder="পূর্ণ নাম" required/></Field><Field label="ব্যাচ *"><select value={form.batch} onChange={e=>setForm({...form,batch:e.target.value})}>{batchNames.map(b=><option key={b}>{b}</option>)}</select></Field><Field label="অভিভাবকের নাম *"><input value={form.guardian} onChange={e=>setForm({...form,guardian:e.target.value})} placeholder="অভিভাবকের নাম" required/></Field><Field label="অভিভাবকের মোবাইল *"><input type="tel" value={form.phone} onChange={e=>setForm({...form,phone:e.target.value})} placeholder="01XXXXXXXXX" required/></Field><Field label="শিক্ষার্থীর ফোন"><input type="tel" value={form.studentPhone} onChange={e=>setForm({...form,studentPhone:e.target.value})}/></Field><Field label="বিকল্প অভিভাবক ফোন"><input type="tel" value={form.alternatePhone} onChange={e=>setForm({...form,alternatePhone:e.target.value})}/></Field><Field label="স্কুল"><input value={form.school} maxLength={160} onChange={e=>setForm({...form,school:e.target.value})}/></Field><Field label="শ্রেণি"><input value={form.className} maxLength={80} onChange={e=>setForm({...form,className:e.target.value})}/></Field><Field label="রোল নম্বর"><input value={form.rollNumber} maxLength={40} onChange={e=>setForm({...form,rollNumber:e.target.value})}/></Field><Field label="জন্মতারিখ"><input type="date" value={form.birthDate} onChange={e=>setForm({...form,birthDate:e.target.value})}/></Field><Field label="ঠিকানা"><input value={form.address} maxLength={500} onChange={e=>setForm({...form,address:e.target.value})}/></Field>{student?<Field label="বর্তমান মাসিক ফি (৳)"><input value={money(student.fee)} readOnly/></Field>:<><Field label="মাসিক ফি (৳) *"><input type="number" min="0" value={form.fee} onChange={e=>setForm({...form,fee:e.target.value})} placeholder="1500" required/></Field><Field label="প্রাথমিক জমা (৳)"><input type="number" min="0" value={form.paid} onChange={e=>setForm({...form,paid:e.target.value})} placeholder="0"/></Field>{Number(form.paid)>0&&<Field label="পেমেন্ট পদ্ধতি"><select value={form.method} onChange={e=>setForm({...form,method:e.target.value})}>{['নগদ','বিকাশ','নগদ (মোবাইল)','রকেট','ব্যাংক','অন্যান্য'].map(m=><option key={m}>{m}</option>)}</select></Field>}</>}<Field label="অভ্যন্তরীণ নোট"><textarea rows="2" maxLength={1000} value={form.note} onChange={e=>setForm({...form,note:e.target.value})}/></Field><label className="consent-check"><input type="checkbox" checked={form.reminderConsent} onChange={e=>setForm({...form,reminderConsent:e.target.checked})}/><span>অভিভাবক ফি রিমাইন্ডার পেতে সম্মতি দিয়েছেন</span></label></div>{error&&<div className="form-error"><CircleAlert size={15}/>{error}</div>}<div className="modal-actions"><button type="button" className="button button-outline" onClick={onClose}>বাতিল</button><button type="submit" className="button button-primary"><Plus size={16}/>{student?'তথ্য সংরক্ষণ':'শিক্ষার্থী যোগ করুন'}</button></div></form></Modal>;
}
function PaymentModal({student,onClose,onSave}) {
  const remaining=Math.max(0,student.fee-student.paid);
  const [amount,setAmount]=useState(String(remaining)); const [method,setMethod]=useState('নগদ'); const [error,setError]=useState('');
  function submit(e){e.preventDefault();if(Number(amount)<=0){setError('সঠিক পেমেন্ট পরিমাণ লিখুন।');return;}if(Number(amount)>remaining){setError(`বকেয়া ${money(remaining)}-এর বেশি যোগ করা যাবে না।`);return;}onSave(student.id,amount,method);}
  return <Modal title="পেমেন্ট যোগ করুন" subtitle={`${student.name} · ${student.batch}`} onClose={onClose}>{remaining === 0 ? <><div className="payment-balance"><span>এই মাসের ফি সম্পূর্ণ পরিশোধিত</span><strong>{money(0)}</strong></div><div className="modal-actions"><button className="button button-primary" onClick={onClose}>বন্ধ করুন</button></div></> : <><div className="payment-balance"><span>বর্তমান বকেয়া</span><strong>{money(remaining)}</strong></div><form onSubmit={submit}><div className="form-grid"><Field label="জমার পরিমাণ (৳) *"><input type="number" min="1" max={remaining} value={amount} onChange={e=>setAmount(e.target.value)}/></Field><Field label="পেমেন্ট পদ্ধতি"><select value={method} onChange={e=>setMethod(e.target.value)}>{['নগদ','বিকাশ','নগদ (মোবাইল)','রকেট','ব্যাংক','অন্যান্য'].map(m=><option key={m}>{m}</option>)}</select></Field></div>{error&&<div className="form-error"><CircleAlert size={15}/>{error}</div>}<div className="modal-actions"><button type="button" className="button button-outline" onClick={onClose}>বাতিল</button><button type="submit" className="button button-primary"><Check size={16}/> পেমেন্ট সংরক্ষণ</button></div></form></>}</Modal>;
}
function Field({label,children}) { return <label className="field-label">{label}{children}</label>; }
function Modal({title,subtitle,onClose,children}) { useEffect(()=>{const handler=e=>{if(e.key==='Escape')onClose();};window.addEventListener('keydown',handler);return()=>window.removeEventListener('keydown',handler);},[onClose]);return <div className="modal-backdrop" onMouseDown={e=>e.target===e.currentTarget&&onClose()}><section className="modal"><div className="modal-header"><div><h2>{title}</h2><p>{subtitle}</p></div><button className="icon-btn" onClick={onClose} aria-label="বন্ধ করুন"><X size={19}/></button></div>{children}</section></div>; }

function Bootstrap() {
  const [session, setSession] = useState(undefined);
  const [demo, setDemo] = useState(false);
  const [centers, setCenters] = useState(null);
  const [center, setCenter] = useState(null);
  const [initialData, setInitialData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!supabase) { setSession(null); setLoading(false); return; }
    let alive = true;
    supabase.auth.getSession().then(({ data, error: authError }) => {
      if (!alive) return;
      if (authError) setError(friendlyError(authError));
      setSession(data?.session || null); setLoading(false);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession || null); setError(''); setDemo(false);
    });
    return () => { alive = false; subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    if (!session?.user || demo) { setCenters(null); setCenter(null); setInitialData(null); return; }
    let alive = true; setLoading(true); setError('');
    supabase.from('centers').select('id,name,owner_id,phone,fee_due_day').order('created_at', { ascending: true })
      .then(({ data, error: queryError }) => {
        if (!alive) return;
        if (queryError) { setError(friendlyError(queryError)); setCenters([]); }
        else { setCenters(data || []); setCenter(data?.[0] || null); }
        setLoading(false);
      });
    return () => { alive = false; };
  }, [session?.user?.id, demo, retry]);

  useEffect(() => {
    if (!center?.id || demo) { setInitialData(null); return; }
    let alive = true; setLoading(true); setError('');
    loadCenterData(center.id).then(data => {
      if (!alive) return;
      setInitialData({ ...data, centerName: center.name }); setLoading(false);
    }).catch(err => { if (alive) { setError(friendlyError(err)); setLoading(false); } });
    return () => { alive = false; };
  }, [center?.id, demo, retry]);

  async function logout() {
    if (demo) { setDemo(false); setCenters(null); setCenter(null); setInitialData(null); return; }
    await supabase?.auth.signOut(); setCenter(null); setInitialData(null); setCenters(null);
  }

  if (loading) return <LoadingView message={session?.user ? 'আপনার সেন্টারের তথ্য লোড হচ্ছে…' : 'নিরাপদ সংযোগ তৈরি হচ্ছে…'}/>;
  if (demo) return <App key="demo" demo onSignOut={logout}/>;
  if (!session?.user) return <><AuthPage supabase={supabase} configured={isSupabaseConfigured} onDemo={() => { setError(''); setDemo(true); }}/> {error&&<div className="global-auth-error">{error}</div>}</>;
  if (error) return <div className="auth-screen"><div className="center-setup-card"><div className="auth-message error"><CircleAlert size={16}/>{error}</div><button className="auth-submit retry-button" onClick={()=>{setError('');setCenters(null);setCenter(null);setInitialData(null);setLoading(true);setRetry(value=>value+1);}}>আবার চেষ্টা করুন <ArrowRight size={16}/></button><button className="auth-switch" onClick={logout}>সাইন আউট</button></div></div>;
  if (!center) return <CenterSetup user={session.user} onSignOut={logout} onCreated={async (name,phone) => { const created = await createCenter(session.user,name,phone); setCenters([created]); setCenter(created); }}/>;
  if (!initialData) return <LoadingView message="শিক্ষার্থী ও ফি-র হিসাব প্রস্তুত হচ্ছে…"/>;
  return <App key={center.id} initialData={initialData} center={center} centers={centers || []} onSwitchCenter={id => setCenter((centers || []).find(item => item.id === id) || center)} user={session.user} onSignOut={logout}/>;
}

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}

createRoot(document.getElementById('root')).render(<React.StrictMode><Bootstrap/></React.StrictMode>);
