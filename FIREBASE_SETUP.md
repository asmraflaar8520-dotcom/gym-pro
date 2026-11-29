# دليل التشغيل والنشر المجاني بالكامل — «جيم برو»

## 1. التشغيل المحلي الفوري (وضع التجربة Demo Mode)
المشروع يعمل فوراً بدون أي مفاتيح سحابية لاختبار كل الشاشات:
```bash
npm install
npm run dev
```

## 2. ربط Firebase المجاني (Spark Plan — $0/شهر)
1. أنشئ مشروعاً جديداً على [Firebase Console](https://console.firebase.google.com).
2. فعّل **Authentication** -> اختر **Email/Password**.
3. أنشئ **Cloud Firestore** في وضع الإنتاج (Production Mode).
4. انسخ `.env.example` إلى `.env` وضع مفاتيح Web App الخاصة بمشروعك.
5. انشر قواعد الأمان والفهارس:
```bash
npx firebase login
npx firebase deploy --only firestore:rules,firestore:indexes
```

## 3. النشر المجاني على الإنترنت (Hosting)
- **الخيار أ (Firebase Hosting):**
  ```bash
  npm run build
  npx firebase deploy --only hosting
  ```
- **الخيار ب (Cloudflare Pages — Bandwidth غير محدود مجاناً):**
  - اربط المستودع على Cloudflare Pages بأمر البناء `npm run build` ومجلد المخرجات `dist`.
  - أضف متغيرات البيئة `VITE_FIREBASE_*` في إعدادات المشروع.
