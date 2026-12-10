# পাঠশালা — কোচিং উপস্থিতি ও ফি ব্যবস্থাপনা

বাংলাদেশের ছোট কোচিং/টিউশন সেন্টারের জন্য বাংলা-প্রথম, মোবাইল-ফ্রেন্ডলি attendance ও fee-management PWA prototype। একই অ্যাপ responsive browser-এ চলে এবং উপযুক্ত browser থেকে ডিভাইসে install করা যায়।

## চালানো

```bash
npm install
npm run dev
```

টার্মিনালে দেখানো URL browser-এ খুলুন। Production build যাচাই করতে:

```bash
npm run build
npm run preview
```

## এই সংস্করণে আছে

- ড্যাশবোর্ডে শিক্ষার্থী, উপস্থিতি, আদায় ও বকেয়ার সারাংশ
- শিক্ষার্থী যোগ করা, নাম/ফোনে সার্চ এবং ব্যাচ ফিল্টার
- তারিখ ও ব্যাচ ধরে উপস্থিতি নেওয়া; উপস্থিত/অনুপস্থিত/দেরি
- মাসিক ফি ও আংশিক পেমেন্ট, পেমেন্ট পদ্ধতি ও বকেয়ার হিসাব
- অভিভাবককে রিমাইন্ডার শেয়ার (Web Share; সমর্থন না থাকলে WhatsApp Web)
- উপস্থিতি/ফি রিপোর্ট এবং শিক্ষার্থী তালিকার CSV ডাউনলোড
- সেন্টারের নাম পরিবর্তন, localStorage persistence, PWA manifest ও production service worker
- ছোট স্ক্রিনে sidebar navigation ও responsive layout

## ডেমো ডেটা ও সীমাবদ্ধতা

প্রথমবার খোলার সময় নমুনা শিক্ষার্থী ও পেমেন্ট দেখা যায়। ডেটা এই browser profile-এর `localStorage`-এ থাকে; এটি ক্লাউড ব্যাকআপ নয়। Browser storage মুছে ফেললে ডেটা হারাতে পারে। এই prototype-এ multi-user login, server/database sync, payment gateway, automatic SMS/WhatsApp provider integration, বা production-grade backup নেই। বাস্তব প্রতিষ্ঠানে ব্যবহারের আগে authentication, authorization, server-side data isolation, encrypted transport/storage, audit log, backup/restore, consent handling এবং SMS/WhatsApp provider-এর শর্ত যুক্ত ও পরীক্ষা করতে হবে।

## প্রযুক্তি

React + Vite; Lucide icons; PWA web manifest/service worker। কোনো backend প্রয়োজন হয় না।
