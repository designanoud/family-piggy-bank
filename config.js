// ===============================================
//  إعدادات حصالة العائلة — عدّلي هنا بس
// ===============================================
window.CONFIG = {
  // ---- ربط Google Sheet و Form ----
  // خليه فاضي "" عشان يشتغل الموقع بالوضع التجريبي
  SHEET_ID: "1PU99YcrwVOn-HHZze87dc298ZJMK0ov1QS-MQ56TXFw",
  SHEET_NAME: "",                    // اسم التبويب تحت في الشيت. فاضي = أول تبويب
  FORM_URL: "https://docs.google.com/forms/d/e/1FAIpQLSfQprVVBwVecq3pDlufHk8q1LdjsUBtElBmv1rLPRt5hzLxng/viewform",                      // رابط الفورم اللي ترسلينه للعائلة

  // أرقام أسئلة الفورم (من "ملء النموذج مسبقًا") عشان التسجيل يصير من داخل الموقع
  FORM_ENTRIES: {
    name: "entry.506343200",
    amount: "entry.1471437946",
    item: "entry.1160018331"
  },

  // تصفير العداد: أي قطة مسجلة قبل هالوقت ما تنحسب (الصيغة: yyyy-mm-dd hh:mm)
  // خليه فاضي "" لو تبين كل الشيت ينحسب
  RESET_AT: "2026-12-16 02:00",

  // ---- التواريخ (الصيغة: yyyy-mm-dd) ----
  START_DATE: "2026-12-13",          // من متى نبدأ نحسب القطات
  RENT_NEXT_DUE: "2027-01-01",       // موعد دفعة الإيجار الجاية، وبعدها كل 3 شهور تلقائيًا

  // ---- جولة الأسبوع ----
  WEEKLY_GOAL: 420,

  // ---- الالتزامات ----
  RENT_AMOUNT: 3750,                 // الإيجار الأساسي
  RENT_EVERY_MONTHS: 3,

  INTERNET_AMOUNT: 230,              // النت شهريًا
  INTERNET_DUE_DAY: 26,              // يوم الاستحقاق (ميلادي)

  ELECTRIC_BUDGET: 300,              // ميزانية الكهرباء الشهرية
  ELECTRIC_DUE_DAY: 28,              // يوم الاستحقاق (ميلادي)
  // المبلغ الفعلي لكل شهر (الشهر الميلادي اللي تستحق فيه الفاتورة)
  // مثال: { "2026-12": 180, "2027-01": 210 }
  // الفرق عن الميزانية يرجع للقطة ويكمل للي بعده
  ELECTRIC_ACTUAL: {},

  // ---- الأهداف الكبيرة ----
  ARREARS_TOTAL: 4000,               // الإيجار المتراكم
  CAR_GOAL: 15000,                   // السيارة

  // ---- العائلة ----
  // kind: "mom" (تاج) أو "girl" (فيونكة) أو "boy"
  // aliases: أسماء ثانية ممكن تنكتب في الشيت لنفس الشخص
  MEMBERS: [
    { id: "mom",    name: "الأم",   kind: "mom",  color: "#b9a3d6", aliases: ["ماما", "امي", "أمي", "الام"] },
    { id: "abood",  name: "عبود",   kind: "boy",  color: "#4a4652", aliases: ["عبدالله", "عبد الله"] },
    { id: "anooda", name: "عنودة",  kind: "girl", color: "#f2b3c8", aliases: ["عنود", "العنود", "عنوده"] },
    { id: "shamola",name: "شمولة",  kind: "girl", color: "#ec9e98", aliases: ["شمول", "شمولة", "شموله"] },
    { id: "shayoma",name: "شيومة",  kind: "girl", color: "#f1d07c", aliases: ["شيماء", "شيما", "شيومه"] },
    { id: "ahooda", name: "عهودة",  kind: "girl", color: "#9fd2e8", aliases: ["عهود", "عهوده"], reserve: true } // احتياط
  ]
};
