# পাঠশালা — কোচিং উপস্থিতি ও ফি ব্যবস্থাপনা

বাংলাদেশের ছোট কোচিং/টিউশন সেন্টারের জন্য বাংলা-প্রথম, responsive browser/PWA অ্যাপ। এই সংস্করণে Supabase Auth, PostgreSQL persistence এবং tenant-scoped Row Level Security চালু আছে।

## লোকালি চালানো

```bash
npm install
cp .env.example .env.local
```

`.env.local`-এ Supabase project-এর **Project URL** ও **publishable/anon key** বসান। `service_role` বা `sb_secret` key কখনো frontend, `.env.local`, Git, বা browser bundle-এ দেবেন না। তারপর:

```bash
npm run dev
```

Production build ও preview:

```bash
npm run build
npm run preview
```

সঠিক Supabase environment variables দিয়ে deploy করলে একই codebase ডেস্কটপ, মোবাইল browser এবং installable PWA-তে চলে।

## প্রথম ব্যবহার

1. ইমেইল ও পাসওয়ার্ড দিয়ে অ্যাকাউন্ট খুলুন বা লগইন করুন।
2. প্রথমবার সেন্টারের নাম ও ঐচ্ছিক ফোন নম্বর দিয়ে সেন্টার তৈরি করুন।
3. তিনটি নমুনা ব্যাচ তৈরি হবে; এরপর শিক্ষার্থী যোগ করে উপস্থিতি ও পেমেন্ট রেকর্ড করুন।
4. “ডেমো ডেটা দিয়ে অ্যাপ দেখুন” নির্বাচন করলে নমুনা ডেটা local browser storage-এ ব্যবহার করা যাবে।

## ফিচার

- Email/password sign-up, sign-in, sign-out; Supabase Auth session
- সেন্টার সেটআপ, মালিকের membership, default ব্যাচ
- Dashboard, শিক্ষার্থী যোগ/সার্চ/ব্যাচ filter
- দিন ও ব্যাচ ধরে উপস্থিতি (উপস্থিত/অনুপস্থিত/দেরি), তাৎক্ষণিক ক্লাউড সিঙ্ক
- মাসিক ফি charge, partial payment, payment method, due হিসাব
- অভিভাবকের WhatsApp/Web Share reminder এবং reminder log
- মাসিক রিপোর্ট, সাম্প্রতিক লেনদেন ও বাংলা CSV export
- সেন্টারের নাম সম্পাদনা, responsive mobile navigation, PWA manifest/service worker
- পৃথক সেন্টারের ডেটা সুরক্ষায় database-enforced RLS; browser-এ কেবল publishable key

## Supabase backend

- Project: `pathshala-manager` (reference: `glubcjrnolmsnyjhtxgu`, Singapore region)
- Schema/migration source: `supabase/migrations/` (ordered SQL migrations)
- Migration chain-টি সংযুক্ত Supabase project-এ প্রয়োগ করা হয়েছে। এতে profiles, centers, memberships, batches, students, monthly fee charges, payments, attendance ও reminder logs রয়েছে; ledger payment-কে charge-এর সঙ্গে বেঁধে দেয়, per-charge overpayment রোধ করে, এবং financial/reminder log-এ কেবল select/insert grants দেয়।
- `public` data tables-এ RLS চালু। Authenticated user কেবল যে সেন্টারের member, সেই সেন্টারের data পড়তে/লিখতে পারেন। নতুন center তৈরি হলে owner membership trigger দিয়ে যোগ হয়।
- Frontend credentials `.env.local`-এ থাকে; এটি `.gitignore`-এ বাদ। `.env.example`-এ শুধু placeholder রয়েছে।

## সীমা ও production release checklist

- এই project-এর email auth-এ preview সহজে চালু করার জন্য email auto-confirm সক্রিয়। Production-এ নিজস্ব SMTP/domain সেট করে email confirmation চালু ও redirect URLs হালনাগাদ করুন।
- Reminder পাঠানো user-initiated share/WhatsApp flow; **স্বয়ংক্রিয় SMS বা WhatsApp Business পাঠানো চালু নয়**। Provider account, approved templates, parent consent, API credentials এবং delivery/webhook policy ছাড়া বাস্তব message পাঠানো যাবে না। Reminder audit log সংরক্ষণ হয়।
- Online bKash/Nagad/Rocket payment verification/gateway নেই; সেগুলো manual payment method হিসেবে রেকর্ড হয়।
- বর্তমানে একটি user account-এর প্রথম accessible center ব্যবহার হয়। Staff invite/role-management UI, বহু-center switcher, সম্পাদনা/নিষ্ক্রিয়করণ, এবং server-side automated monthly invoicing ভবিষ্যৎ কাজ।
- CSV export-কে অতিরিক্ত backup হিসেবে রাখুন; production-এ Supabase backup/restore ও retention policy যাচাই করুন।

## যাচাই

```bash
npm run build
```
