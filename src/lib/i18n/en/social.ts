/**
 * English for the share card studio (src/features/social): the controls only. The card itself is the association's
 * Arabic post and stays Arabic. Key = the exact Arabic string passed to t().
 */
export const social: Record<string, string> = {
  "بطاقة للمشاركة": "Share card",
  "بطاقة جاهزة للنشر على لينكدإن والشبكات الاجتماعية، بتصاميم الجمعية.": "A ready-to-post card for LinkedIn and other networks, in the association's designs.",
  "معاينة البطاقة": "Card preview",
  // Designs (CARD_DESIGN_NAMES)
  "الرسمي": "Official",
  "فاتح": "Light",
  "نيلي": "Indigo",
  "بارز": "Spotlight",
  // Message
  "الرسالة": "Message",
  "إعلان شخصي": "Personal announcement",
  "ترحيب الجمعية": "Association welcome",
  "«يسعدني انضمامي للجمعية…»": "“I’m glad to have joined…”",
  "«يسعدنا انضمامنا للجمعية…»": "“We’re glad to have joined…”",
  "«نرحب بعضو الجمعية…»": "“We welcome our member…”",
  // Honorific (HONORIFICS)
  "اللقب": "Honorific",
  "بدون لقب": "No honorific",
  "الأستاذ": "Mr.",
  "الأستاذة": "Ms.",
  "الدكتور": "Dr. (m)",
  "الدكتورة": "Dr. (f)",
  "المهندس": "Eng. (m)",
  "المهندسة": "Eng. (f)",
  // Photo
  "الصورة": "Photo",
  "أضف صورة": "Add photo",
  "غيّر الصورة": "Change photo",
  "إزالة الصورة": "Remove photo",
  "الصورة تبقى على جهازك ولا تُرفع لأي مكان. بدونها تظهر الأحرف الأولى من الاسم.": "Your photo stays on your device and isn't uploaded anywhere. Without one, the card shows the name's initials.",
  // Post and sharing
  "نص المنشور": "Post text",
  "تنزيل الصورة": "Download image",
  "مشاركة": "Share",
  "نسخ النص": "Copy text",
  "تم النسخ": "Copied",
  "على الجوال يرسل زر «مشاركة» الصورة والنص معاً. على الكمبيوتر: نزّل الصورة، ثم افتح الشبكة وأرفقها مع النص.":
    "On a phone, Share sends the image and the text together. On a computer, download the image, then open the network and attach it to the text.",
  // Staff page «قالب المنتسب» (/app/settings/certificate/member-card)
  "قالب المنتسب": "Member card",
  "بطاقة المنتسب": "Member card",
  "اختر العضو، تظهر صورته على البطاقة مباشرة، ثم اختر القالب وأصدره له.": "Pick a member to see their photo on the card, then choose a design and issue it.",
  "اختيار العضو": "Choose a member",
  "الاسم أو البريد أو رقم العضوية": "Name, email or membership number",
  "ابحث عن عضو": "Search for a member",
  "ما فيه أعضاء بهذا البحث.": "No members match this search.",
  "البطاقة": "Card",
  "اختر عضواً من القائمة لتظهر بطاقته هنا.": "Pick a member from the list to see their card here.",
  "ما فيه صورة لهذا العضو: تظهر الأحرف الأولى من اسمه مكانها. تقدر ترفع صورة أو تصدر البطاقة بدونها.":
    "This member has no photo: the card shows their initials instead. You can upload a photo or issue the card without one.",
  "ارفع صورة العضو": "Upload member photo",
  "غيّر صورة العضو": "Change member photo",
  "جارٍ رفع الصورة…": "Uploading photo…",
  "JPG أو PNG أو WebP، حتى 5 ميجابايت. تُحفظ للعضو وتظهر على بطاقته.": "JPG, PNG or WebP, up to 5 MB. Saved for the member and shown on their card.",
  "البطاقات الصادرة": "Issued cards",
  "لم تُصدر بطاقة لهذا العضو بعد.": "No card has been issued for this member yet.",
  "تصميم «{name}»": "“{name}” design",
  "بطاقة": "Card",
  "إصدار البطاقة": "Issue card",
  "تم إصدار البطاقة وحفظها في السجل.": "Card issued and recorded in the log.",
  // Errors from the page's server actions (shown through t())
  "هذا الإجراء للمسؤولين فقط.": "This action is for admins only.",
  "العضو غير موجود.": "Member not found.",
  "اختر صورة أولاً.": "Choose a photo first.",
  "الصورة لازم تكون JPG أو PNG أو WebP.": "The photo must be JPG, PNG or WebP.",
  "حجم الصورة أكبر من 5 ميجابايت.": "The photo is larger than 5 MB.",
  "تعذّر رفع الصورة، حاول مرة أخرى.": "Couldn't upload the photo, please try again.",
  "تحقق من اختيارك وحاول مرة أخرى.": "Check your choice and try again.",
  "تعذّر الإصدار، حاول مرة أخرى.": "Couldn't issue the card, please try again.",
  // Member history (ACTION_LABEL in /app/members/[id])
  "إصدار بطاقة المنتسب": "Member card issued",
  "رفع صورة العضو": "Member photo uploaded",
};
