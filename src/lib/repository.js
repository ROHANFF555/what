import { supabase } from './supabase';

export const monthStart = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-01`;
export const dateISO = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

const PAYMENT_TO_DB = { 'নগদ': 'cash', 'বিকাশ': 'bkash', 'নগদ (মোবাইল)': 'nagad', 'রকেট': 'rocket', 'ব্যাংক': 'bank', 'অন্যান্য': 'other' };
const PAYMENT_FROM_DB = Object.fromEntries(Object.entries(PAYMENT_TO_DB).map(([label, value]) => [value, label]));
const check = (result) => { if (result.error) throw result.error; return result.data; };
const db = () => { if (!supabase) throw new Error('Supabase configuration is missing.'); return supabase; };

export function mapStudent(row, payments = []) {
  const paid = payments.filter(p => p.student_id === row.id).reduce((sum, p) => sum + Number(p.amount), 0);
  return {
    id: row.id,
    name: row.name,
    batch: row.batch?.name || row.batch_name || 'ব্যাচ নির্ধারিত নয়',
    batchId: row.batch_id,
    guardian: row.guardian_name || '',
    phone: row.guardian_phone || '',
    fee: Number(row.monthly_fee) || 0,
    paid,
    joined: row.joined_on,
    active: row.active,
    school: row.school_name || '',
    className: row.class_name || '',
    rollNumber: row.roll_number || '',
    birthDate: row.birth_date || '',
    address: row.address || '',
    studentPhone: row.student_phone || '',
    alternatePhone: row.alternate_guardian_phone || '',
    note: row.internal_note || '',
    reminderConsent: row.reminder_consent === true,
  };
}
export function mapPayment(row) {
  return { id: row.id, studentId: row.student_id, amount: Number(row.amount), method: PAYMENT_FROM_DB[row.payment_method] || 'অন্যান্য', date: row.paid_at.slice(0, 10) };
}

export async function loadCenterData(centerId) {
  const client = db();
  const month = monthStart();
  const { data: students, error: studentError } = await client.from('students').select('*, batch:batches(name)').eq('center_id', centerId).eq('active', true).order('name');
  if (studentError) throw studentError;
  if (students.length) {
    const charges = students.map(s => ({ center_id: centerId, student_id: s.id, billing_month: month, amount: s.monthly_fee, due_date: `${month.slice(0, 8)}10` }));
    const { error: chargeError } = await client.from('fee_charges').upsert(charges, { onConflict: 'student_id,billing_month', ignoreDuplicates: true });
    if (chargeError) throw chargeError;
  }
  const [batchResult, chargeResult, paymentResult, attendanceResult] = await Promise.all([
    client.from('batches').select('id,name,subject,schedule,teacher_name').eq('center_id', centerId).order('name'),
    client.from('fee_charges').select('id,student_id,amount,discount,billing_month,due_date').eq('center_id', centerId).eq('billing_month', month),
    client.from('payments').select('id,student_id,fee_charge_id,billing_month,amount,payment_method,paid_at,reference').eq('center_id', centerId).order('paid_at', { ascending: false }).limit(500),
    client.from('attendance').select('id,student_id,batch_id,attendance_date,status').eq('center_id', centerId).eq('attendance_date', dateISO()),
  ]);
  const batchRows = check(batchResult); const charges = check(chargeResult); const payments = check(paymentResult); const attendanceRows = check(attendanceResult);
  const currentPayments = payments.filter(p => p.billing_month === month);
  const studentsWithBatches = students.map(s => ({ ...s, batch: batchRows.find(b => b.id === s.batch_id) || null }));
  const mappedStudents = studentsWithBatches.map(s => mapStudent(s, currentPayments));
  return {
    students: mappedStudents,
    payments: payments.map(mapPayment),
    attendance: { [dateISO()]: Object.fromEntries(attendanceRows.map(row => [row.student_id, row.status])) },
    centerName: '',
    batchIds: Object.fromEntries(batchRows.map(row => [row.name, row.id])),
    batchNames: batchRows.map(row => row.name),
    feeCharges: Object.fromEntries(charges.map(row => [row.student_id, row.id])),
  };
}

export async function ensureBatch(centerId, name, knownIds = {}) {
  if (!name || knownIds[name]) return knownIds[name] || null;
  const client = db();
  const inserted = await client.from('batches').insert({ center_id: centerId, name }).select('id').single();
  if (!inserted.error) return inserted.data.id;
  if (inserted.error.code !== '23505') throw inserted.error;
  const found = await client.from('batches').select('id').eq('center_id', centerId).eq('name', name).single();
  return check(found).id;
}

export async function createBatch(centerId, name) {
  const result = await db().from('batches').insert({ center_id: centerId, name: name.trim() }).select('id,name').single();
  if (result.error?.code === '23505') throw new Error('এই নামে ব্যাচ আগে থেকেই আছে।');
  return check(result);
}

export async function createStudent(centerId, form, userId, knownBatchIds) {
  const client = db(); const batchId = await ensureBatch(centerId, form.batch, knownBatchIds);
  const result = await client.from('students').insert({
    center_id: centerId, batch_id: batchId, name: form.name.trim(), guardian_name: form.guardian.trim(),
    guardian_phone: form.phone.trim(), monthly_fee: Number(form.fee) || 0, reminder_consent: form.reminderConsent === true,
    school_name: form.school?.trim() || '', class_name: form.className?.trim() || '', roll_number: form.rollNumber?.trim() || '',
    birth_date: form.birthDate || null, address: form.address?.trim() || '', student_phone: form.studentPhone?.trim() || '',
    alternate_guardian_phone: form.alternatePhone?.trim() || '', internal_note: form.note?.trim() || '',
  }).select('*, batch:batches(name)').single();
  const student = check(result); const month = monthStart();
  const feeResult = await client.from('fee_charges').insert({ center_id: centerId, student_id: student.id, billing_month: month, amount: Number(form.fee) || 0, due_date: `${month.slice(0, 8)}10` }).select('id').single();
  const feeCharge = check(feeResult);
  let payment = null;
  if (Number(form.paid) > 0) payment = await createPayment(centerId, student.id, feeCharge.id, form.paid, form.method, userId);
  return { student: mapStudent(student, payment ? [payment] : []), payment: payment ? mapPayment(payment) : null, batchId, feeChargeId: feeCharge.id };
}

export async function updateStudent(centerId, studentId, form, knownBatchIds = {}) {
  const client = db(); const batchId = await ensureBatch(centerId, form.batch, knownBatchIds);
  const result = await client.from('students').update({
    batch_id: batchId, name: form.name.trim(), guardian_name: form.guardian.trim(), guardian_phone: form.phone.trim(),
    school_name: form.school?.trim() || '', class_name: form.className?.trim() || '', roll_number: form.rollNumber?.trim() || '',
    birth_date: form.birthDate || null, address: form.address?.trim() || '', student_phone: form.studentPhone?.trim() || '',
    alternate_guardian_phone: form.alternatePhone?.trim() || '', internal_note: form.note?.trim() || '', reminder_consent: form.reminderConsent === true,
  }).eq('center_id', centerId).eq('id', studentId).select('*, batch:batches(name)').single();
  return { ...mapStudent(check(result)), batchId };
}

export async function createPayment(centerId, studentId, feeChargeId, amount, method, userId) {
  const result = await db().from('payments').insert({
    center_id: centerId, student_id: studentId, fee_charge_id: feeChargeId || null, billing_month: monthStart(),
    amount: Number(amount), payment_method: PAYMENT_TO_DB[method] || 'other', recorded_by: userId,
  }).select('*').single();
  return check(result);
}

export async function loadAttendanceForDate(centerId, date) {
  const { data, error } = await db().from('attendance').select('student_id,status').eq('center_id', centerId).eq('attendance_date', date);
  if (error) throw error;
  return Object.fromEntries(data.map(row => [row.student_id, row.status]));
}

export async function saveAttendanceRecords(centerId, records, date, batchIds = {}) {
  if (!records.length) return;
  const rows = records.map(({ student, status }) => ({
    center_id: centerId, student_id: student.id, batch_id: student.batchId || batchIds[student.batch] || null,
    attendance_date: date, status,
  }));
  const { error } = await db().from('attendance').upsert(rows, { onConflict: 'student_id,attendance_date' });
  if (error) throw error;
}

export async function saveAttendance(centerId, students, date, status, batchIds = {}) {
  return saveAttendanceRecords(centerId, students.map(student => ({ student, status })), date, batchIds);
}

export async function updateReminderConsent(centerId, studentId, consent) {
  const { error } = await db().from('students').update({ reminder_consent: consent }).eq('center_id', centerId).eq('id', studentId);
  if (error) throw error;
}

export async function saveCenterName(centerId, name) {
  const { error } = await db().from('centers').update({ name: name.trim() }).eq('id', centerId);
  if (error) throw error;
}

export async function saveReminderLog(centerId, student, message, userId, status = 'prepared') {
  const feeMonth = monthStart();
  const { data: fee } = await db().from('fee_charges').select('id').eq('center_id', centerId).eq('student_id', student.id).eq('billing_month', feeMonth).maybeSingle();
  const row = check(await db().from('reminder_logs').insert({
    center_id: centerId, student_id: student.id, fee_charge_id: fee?.id || null, channel: 'share',
    destination: student.phone, message, status, created_by: userId, sent_at: status === 'sent' ? new Date().toISOString() : null,
  }).select('id').single());
  return row;
}

export async function createCenter(user, name, phone = '') {
  const client = db();
  const result = await client.from('centers').insert({ owner_id: user.id, name: name.trim(), phone: phone.trim() || null }).select('*').single();
  const center = check(result);
  const defaultBatches = [
    { name: 'এইচএসসি পদার্থবিজ্ঞান', subject: 'পদার্থবিজ্ঞান' },
    { name: 'দশম শ্রেণি — গণিত', subject: 'গণিত' },
    { name: 'নবম শ্রেণি — বিজ্ঞান', subject: 'বিজ্ঞান' },
  ];
  const batchResult = await client.from('batches').insert(defaultBatches.map(batch => ({ ...batch, center_id: center.id })));
  if (batchResult.error) {
    await client.from('centers').delete().eq('id', center.id);
    throw batchResult.error;
  }
  return center;
}
