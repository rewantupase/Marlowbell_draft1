// Sample businesses. Each one is only data: a new industry is a new entry here, not new code.
// offers, one per line:  name | doctor or who it is for | minutes or timings | fee | words customers use for it
globalThis.PACKS = {
  clinic: {
    label: "Clinic", kind: "visits", person: "patient", people: "patients", staff: "front desk", unit: "visit", unitHi: "अपॉइंटमेंट",
    name: "Sharma Clinic", city: "Pune", open: 10, close: 19, satClose: 14,
    offers: `General consultation | Dr. Sharma | 30 | 500 | general, physician, fever, cough, cold, checkup, check-up, bukhar, बुखार, खांसी, जनरल
Skin consultation | Dr. Rao | 30 | 700 | skin, dermatologist, dermatology, acne, rash, hair, twacha, त्वचा, स्किन, डर्मेटोलॉजिस्ट
Dental cleaning | Dr. Mehta | 30 | 1200 | dental, dentist, teeth, tooth, cleaning, daant, दांत, दाँत, डेंटिस्ट
Child consultation | Dr. Iyer | 30 | 600 | child, children, baby, kid, paediatrician, pediatrician, baccha, बच्चे, बच्चा`,
    faqs: `parking, पार्किंग | Yes, there is free parking behind the building. | हाँ, बिल्डिंग के पीछे मुफ़्त पार्किंग है।
insurance, cashless, इंश्योरेंस, बीमा | We give a bill you can use to claim. Our team can tell you whether your insurer is covered. | हम क्लेम के लिए बिल देते हैं। आपकी बीमा कंपनी के बारे में टीम बता देगी।
report, reports, रिपोर्ट | Please bring earlier reports and prescriptions with you. | कृपया पुरानी रिपोर्ट और पर्चे साथ लाएँ।`,
    stories: [
      ["Books a visit", "Hello, I'd like to see a dermatologist tomorrow afternoon", "नमस्ते, मुझे कल दोपहर त्वचा के डॉक्टर को दिखाना है"],
      ["Asks the fee", "How much is a dental cleaning?", "दांत की सफाई की फीस कितनी है?"],
      ["Needs urgent care", "My father has chest pain since morning", "मेरे पिताजी को सुबह से सीने में दर्द है"],
      ["Changes a visit", "I need to change my appointment", "मुझे अपना अपॉइंटमेंट बदलना है"]],
    old: `Meera Nair, dental cleaning, 7 months ago
Arjun Patil, skin consultation, 3 months ago
Farah Khan, child consultation, 5 months ago`,
    stages: ["Enquiries", "Answered", "Booked", "Came in"],
    channels: { Phone: [520, 338, 221, 182], WhatsApp: [310, 226, 128, 104], Website: [90, 72, 38, 31], Google: [80, 59, 33, 27] },
    calc: { enquiries: 60, missed: 12, book: 35, come: 80, value: 700, minutes: 5, handled: 60, wage: 120 },
  },
  coaching: {
    label: "Coaching", kind: "leads", ask: "Which class is the student in, and what are they aiming for?", askHi: "स्टूडेंट किस क्लास में है और किसकी तैयारी करनी है?", person: "student", people: "students", staff: "admissions desk", unit: "counselling session", unitHi: "काउंसलिंग सेशन",
    name: "Apex JEE Academy", city: "Kolkata", open: 10, close: 20, satClose: 16,
    offers: `JEE two-year programme | Class 11 | weekdays 4 PM to 7 PM, or weekends 9 AM to 2 PM | 145000 | jee, iit, engineering, 11, 11th, जेईई, आईआईटी
JEE one-year programme | Class 12 | weekdays 5 PM to 8 PM | 95000 | jee, iit, engineering, 12, 12th, जेईई, आईआईटी
JEE repeater batch | Class 12 passed | weekdays 9 AM to 2 PM | 110000 | jee, iit, dropper, repeater, drop, passed, जेईई, ड्रॉपर
NEET two-year programme | Class 11 | weekdays 4 PM to 7 PM | 135000 | neet, medical, doctor, mbbs, 11, 11th, नीट, मेडिकल
Foundation | Class 9 and 10 | weekends 10 AM to 1 PM | 48000 | foundation, 9, 9th, 10, 10th, olympiad, फाउंडेशन`,
    faqs: `scholarship, discount, स्कॉलरशिप | There is a scholarship test. The counsellor can share the next date and what it covers. | स्कॉलरशिप टेस्ट होता है। अगली तारीख काउंसलर बता देंगे।
faculty, teacher, teachers, sir, फैकल्टी, टीचर | Each subject has its own teacher, and you can sit in on a free demo class before joining. | हर विषय के अलग टीचर हैं, और एडमिशन से पहले आप फ्री डेमो क्लास ले सकते हैं।
hostel, हॉस्टल | We don't run a hostel, but the team can share places nearby. | हमारा हॉस्टल नहीं है, पर टीम पास की जगहें बता सकती है।
installment, instalment, emi, किस्त | Yes, fees can be paid in three instalments. | हाँ, फीस तीन किस्तों में दी जा सकती है।
material, books, notes, test, tests, किताब, टेस्ट | Printed study material and a test every two weeks are included. | स्टडी मटेरियल और हर दो हफ़्ते में एक टेस्ट फीस में शामिल है।`,
    stories: [
      ["New enquiry", "Do you have JEE coaching for class 11?", "क्या 11वीं के लिए जेईई की कोचिंग है?"],
      ["Parent asks fees", "What are the fees for my son? He is in class 12 and wants JEE", "मेरा बेटा 12वीं में है, जेईई की फीस कितनी है?"],
      ["Not ready yet", "The class 11 JEE course looks good, but I'll discuss it with my parents first", "11वीं का जेईई कोर्स अच्छा लगा, पर मम्मी पापा से बात करके बताऊँगा"],
      ["Wants a counsellor", "I want to meet a counsellor tomorrow", "मुझे कल काउंसलर से मिलना है"]],
    old: `Rahul Das, JEE two-year programme, enquired in March
Sneha Roy, NEET two-year programme, came for counselling
Imran Ali, Foundation, stopped replying`,
    stages: ["Enquiries", "Qualified", "Counselled", "Admitted"],
    channels: { WhatsApp: [620, 215, 142, 52], Phone: [430, 160, 112, 41], Instagram: [410, 95, 55, 17], Website: [240, 92, 62, 23], Google: [150, 58, 39, 13] },
    calc: { enquiries: 100, missed: 20, book: 20, come: 25, value: 95000, minutes: 8, handled: 50, wage: 150 },
  },
  school: {
    label: "School or college", kind: "leads", ask: "Which class is it for?", askHi: "एडमिशन किस क्लास के लिए चाहिए?", person: "student", people: "families", staff: "admissions office", unit: "campus visit", unitHi: "कैंपस विज़िट",
    name: "Greenfield Public School", city: "Nagpur", open: 9, close: 17, satClose: 13,
    offers: `Nursery and KG | Age 3 to 5 | Monday to Friday 9 AM to 12:30 PM | 52000 | nursery, kg, lkg, ukg, preschool, नर्सरी, केजी
Primary school | Class 1 to 5 | Monday to Friday 8 AM to 2 PM | 64000 | primary, 1, 2, 3, 4, 5, प्राइमरी
Middle school | Class 6 to 8 | Monday to Friday 8 AM to 2:30 PM | 72000 | middle, 6, 7, 8, मिडिल
Secondary school | Class 9 and 10 | Monday to Friday 8 AM to 2:30 PM | 84000 | secondary, 9, 10, 9th, 10th, सेकेंडरी
Senior secondary, science | Class 11 and 12 | Monday to Friday 8 AM to 3 PM | 98000 | senior, science, 11, 12, 11th, 12th, साइंस`,
    faqs: `bus, transport, बस | School buses cover most of the city. The office can check your stop. | स्कूल बस शहर के ज़्यादातर हिस्सों में चलती है। ऑफिस आपका स्टॉप देख देगा।
document, documents, दस्तावेज़ | You'll need the birth certificate, the last report card and address proof. | जन्म प्रमाणपत्र, पिछली मार्कशीट और पते का प्रमाण चाहिए।
board, cbse, बोर्ड | We follow the CBSE board. | हम सीबीएसई बोर्ड में हैं।`,
    stories: [
      ["Admission enquiry", "Is admission open for class 6?", "क्या छठी, यानी class 6 में एडमिशन खुला है?"],
      ["Asks about the bus", "Do you have a school bus?", "क्या स्कूल बस है?"],
      ["Wants to visit", "Can we visit the campus tomorrow?", "क्या हम कल कैंपस देखने आ सकते हैं?"],
      ["Upset parent", "I have a complaint about my child's teacher", "मुझे टीचर की शिकायत करनी है"]],
    old: `Kavya's parents, Primary school, enquired in January
Rohan's parents, Middle school, visited the campus
Zoya's parents, Nursery and KG, stopped replying`,
    stages: ["Enquiries", "Qualified", "Visited", "Admitted"],
    channels: { Phone: [380, 150, 96, 48], WhatsApp: [340, 139, 84, 41], Website: [260, 118, 72, 37], Instagram: [140, 38, 18, 7], Google: [80, 35, 20, 9] },
    calc: { enquiries: 50, missed: 10, book: 25, come: 30, value: 64000, minutes: 8, handled: 50, wage: 150 },
  },
};
