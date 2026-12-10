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
- Dashboard, শিক্ষার্থী যোগ/সার্চ/ব্যাচ filter; প্রোফাইল সম্পাদনা, অতিরিক্ত অভিভাবক/শিক্ষার্থী ফোন, স্কুল-শ্রেণি-রোল, জন্মতারিখ, ঠিকানা ও নোট
- CSV থেকে সর্বোচ্চ ১০০ শিক্ষার্থী আমদানি; ভুল ব্যাচ/তথ্য ও ডুপ্লিকেট ফোন বাদ
- সাপ্তাহিক ক্লাস সূচি, শিক্ষক/কক্ষ নোট, সেন্টার নোটিশ, খরচের append-only খাতা এবং পরীক্ষা/শিক্ষার্থীভিত্তিক নম্বর
- একাধিক সেন্টারে প্রবেশাধিকার থাকলে সেন্টার switcher
- মাসিক ফি charge, partial payment, payment method, due হিসাব
- অভিভাবকের WhatsApp/Web Share reminder এবং reminder log
- মাসিক রিপোর্ট, সাম্প্রতিক লেনদেন ও বাংলা CSV export
- সেন্টারের নাম সম্পাদনা, responsive mobile navigation, PWA manifest/service worker
- পৃথক সেন্টারের ডেটা সুরক্ষায় database-enforced RLS; browser-এ কেবল publishable key

## Supabase backend

- Project: `pathshala-manager` (reference: `glubcjrnolmsnyjhtxgu`, Singapore region)
- Schema/migration source: `supabase/migrations/` (ordered SQL migrations)
- Core schema-তে profiles, centers, memberships, batches, students, monthly fee charges, payments, attendance ও reminder logs রয়েছে; ledger payment-কে charge-এর সঙ্গে বেঁধে দেয় এবং overpayment রোধ করে।
- `20261210016000_academy_operations.sql` শিক্ষার্থীর অতিরিক্ত প্রোফাইল ফিল্ড, ক্লাস সূচি, নোটিশ, append-only খরচের খাতা, পরীক্ষা ও ফলের টেবিল যোগ করে; এগুলো center-member RLS-এ সীমাবদ্ধ এবং নম্বর পূর্ণমান অতিক্রম করতে পারে না। এই নতুন migration সংযুক্ত Supabase project-এ প্রয়োগ করা হয়েছে।
- `public` data tables-এ RLS চালু। Authenticated user কেবল যে সেন্টারের member, সেই সেন্টারের data পড়তে/লিখতে পারেন। নতুন center তৈরি হলে owner membership trigger দিয়ে যোগ হয়।
- Frontend credentials `.env.local`-এ থাকে; এটি `.gitignore`-এ বাদ। `.env.example`-এ শুধু placeholder রয়েছে।

## সীমা ও production release checklist

- এই project-এর email auth-এ preview সহজে চালু করার জন্য email auto-confirm সক্রিয়। Production-এ নিজস্ব SMTP/domain সেট করে email confirmation চালু ও redirect URLs হালনাগাদ করুন।
- Reminder পাঠানো user-initiated share/WhatsApp flow; **WhatsApp OTP login ও স্বয়ংক্রিয় WhatsApp Business/SMS delivery এখনো চালু নয়**। অনুমোদিত provider, OTP template, সম্মতি, নিরাপদ server-side secret এবং delivery policy কনফিগার না হওয়া পর্যন্ত OTP বা automated message পাঠানো হবে না। Reminder audit log সংরক্ষণ হয়।
- Online bKash/Nagad/Rocket payment verification/gateway নেই; সেগুলো manual payment method হিসেবে রেকর্ড হয়।
- Staff invite/role-management UI, শিক্ষার্থী নিষ্ক্রিয়/পুনরায় সক্রিয়করণ, একাধিক শাখায় একসঙ্গে রিপোর্ট, এবং server-side automated monthly invoicing এখনো বাকি। একাধিক accessible center-এর মধ্যে switch করা যায়।
- CSV export-কে অতিরিক্ত backup হিসেবে রাখুন; production-এ Supabase backup/restore ও retention policy যাচাই করুন।

## যাচাই

```bash
npm run build
```
