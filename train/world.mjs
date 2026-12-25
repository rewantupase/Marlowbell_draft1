// Made-up businesses and customers for practice and testing. No real person's data is used.
export const random = (seed) => { let a = seed >>> 0; const r = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; r.pick = (l) => l[r() * l.length | 0]; r.some = (l, n) => { const c = [...l], o = []; while (o.length < n && c.length) o.push(c.splice(r() * c.length | 0, 1)[0]); return o; }; r.chance = (p) => r() < p; return r; };

// name | minutes | lowest fee | highest fee | words | how a customer says it | the same in Hindi
const SERVICES = `General consultation|30|300|800|general, physician, fever, cough, cold, checkup, bukhar, बुखार, खांसी, जनरल|a general check-up|जनरल चेकअप
Skin consultation|30|500|1200|skin, dermatologist, acne, rash, त्वचा, स्किन|a skin doctor|त्वचा के डॉक्टर
Dental cleaning|30|800|2000|dental, dentist, teeth, tooth, cleaning, दांत, डेंटिस्ट|a dental cleaning|दांत की सफाई
Child consultation|30|400|900|child, children, baby, paediatrician, बच्चे, बच्चा|the children's doctor|बच्चे के डॉक्टर
Eye check|30|400|900|eye, eyes, vision, glasses, आंख, आँख, चश्मा|an eye check|आँख की जाँच
ENT consultation|30|500|1000|ent, ear, nose, throat, कान, नाक, गला|the ENT doctor|कान के डॉक्टर
Diet consultation|60|600|1500|diet, dietician, nutrition, weight, डाइट, वजन|the dietician|डाइट सलाह
Orthopaedic consultation|30|600|1300|orthopaedic, ortho, bone, knee, हड्डी, घुटने|the bone doctor|हड्डी के डॉक्टर`;
const UNSEEN_SERVICES = `Physiotherapy session|60|500|1100|physiotherapy, physio, physiotherapist, फिजियोथेरेपी|a physiotherapy session|फिजियोथेरेपी
Heart check-up|60|900|2500|heart, cardiologist, cardio, ecg, दिल, हृदय|the heart specialist|दिल के डॉक्टर`;
const COURSES = `JEE two-year programme|Class 11|weekdays 4 PM to 7 PM|90000|180000|jee, iit, 11, 11th, जेईई|JEE for class 11|11वीं के लिए जेईई
JEE one-year programme|Class 12|weekdays 5 PM to 8 PM|70000|130000|jee, iit, 12, 12th, जेईई|JEE for class 12|12वीं के लिए जेईई
NEET two-year programme|Class 11|weekdays 4 PM to 7 PM|90000|170000|neet, medical, 11, 11th, नीट|NEET for class 11|11वीं के लिए नीट
NEET one-year programme|Class 12|weekdays 9 AM to 1 PM|70000|125000|neet, medical, 12, 12th, नीट|NEET for class 12|12वीं के लिए नीट
Foundation|Class 9 and 10|weekends 10 AM to 1 PM|30000|60000|foundation, 9, 9th, 10, 10th, फाउंडेशन|foundation for class 9|9वीं के लिए फाउंडेशन`;
const UNSEEN_COURSES = `CUET preparation|Class 12|weekends 9 AM to 12 PM|25000|50000|cuet, university, 12, 12th, सीयूईटी|CUET for class 12|12वीं के लिए सीयूईटी`;
const FAQS = [["parking, पार्किंग", ["Yes, there is parking behind the building.", "There is no parking here, but there is a paid one across the road."], ["हाँ, बिल्डिंग के पीछे पार्किंग है।", "यहाँ पार्किंग नहीं है, पर सड़क के पार पैसे वाली पार्किंग है।"], "Is there parking?", "क्या पार्किंग है?"],
  ["card, upi, payment, भुगतान, यूपीआई", ["You can pay by UPI, card or cash.", "We take UPI and cash, not cards."], ["आप यूपीआई, कार्ड या नकद दे सकते हैं।", "हम यूपीआई और नकद लेते हैं, कार्ड नहीं।"], "Can I pay by UPI?", "क्या यूपीआई से भुगतान कर सकते हैं?"],
  ["wheelchair, lift, लिफ्ट", ["Yes, there is a lift and a ramp.", "We are on the ground floor, so there are no stairs."], ["हाँ, लिफ्ट और रैंप दोनों हैं।", "हम ग्राउंड फ्लोर पर हैं, सीढ़ियाँ नहीं हैं।"], "Do you have a lift?", "क्या लिफ्ट है?"]];
const PLACES = { seen: { city: ["Pune", "Nagpur", "Jaipur", "Indore", "Lucknow", "Surat"], a: ["Sunrise", "Lotus", "Aarogya", "City", "Shree", "Green Park"], doc: ["Dr. Joshi", "Dr. Khan", "Dr. Patel", "Dr. Nair", "Dr. Bose", "Dr. Singh", "Dr. Kulkarni"], who: [["Asha", "आशा"], ["Rahul", "राहुल"], ["Priya Shah", "प्रिया शाह"], ["Imran", "इमरान"], ["Kavita", "कविता"], ["Suresh Rao", "सुरेश राव"]] },
  unseen: { city: ["Kochi", "Bhopal"], a: ["Riverside", "Navjeevan"], doc: ["Dr. Menon", "Dr. Fernandes", "Dr. Gill", "Dr. Das"], who: [["Neha", "नेहा"], ["Vikram", "विक्रम"], ["Farah Ali", "फ़राह अली"]] } };

export function business(r, unseen = false, kind = r.chance(0.6) ? "visits" : "leads") {
  const P = PLACES[unseen ? "unseen" : "seen"], visits = kind === "visits", rows = (t) => t.split("\n").map((l) => l.split("|"));
  const chosen = visits ? [...(unseen ? rows(UNSEEN_SERVICES) : []), ...r.some(rows(SERVICES), unseen ? 2 : 2 + r.pick([0, 1, 2]))] : [...(unseen ? rows(UNSEEN_COURSES) : []), ...r.some(rows(COURSES), unseen ? 2 : 2 + r.pick([0, 1, 2]))];
  const docs = r.some(P.doc, 4), faqs = r.some(FAQS, 1 + r.pick([0, 1])).map(([w, en, hi, q, qh]) => { const i = r.pick([0, 1]); return { row: `${w} | ${en[i]} | ${hi[i]}`, q, qh }; });
  const step = visits ? 50 : 1000, offers = chosen.map((c, i) => { const lo = +c[visits ? 2 : 3], hi = +c[visits ? 3 : 4], fee = Math.round((lo + r() * (hi - lo)) / step) * step; return visits ? { row: [c[0], docs[i % docs.length], c[1], fee, c[4]].join(" | "), name: c[0], fee, say: c[5], sayHi: c[6] } : { row: [c[0], c[1], c[2], fee, c[5]].join(" | "), name: c[0], fee, say: c[6], sayHi: c[7] }; });
  const open = r.pick([8, 9, 10]), close = r.pick([18, 19, 20, 21]), satClose = r.pick([13, 14, 16]);
  return { offers, faqs, who: P.who, pack: { kind, name: `${r.pick(P.a)} ${visits ? "Clinic" : "Academy"}`, city: r.pick(P.city), open, close, satClose, ...(visits ? { person: "patient", people: "patients", staff: "front desk", unit: "visit", unitHi: "अपॉइंटमेंट" } : { person: "student", people: "students", staff: "admissions desk", unit: "counselling session", unitHi: "काउंसलिंग सेशन", ask: "Which class is the student in, and what are they aiming for?", askHi: "स्टूडेंट किस क्लास में है और किसकी तैयारी करनी है?" }),
    offers: offers.map((o) => o.row).join("\n"), faqs: faqs.map((f) => f.row).join("\n"), holidays: [], breaks: r.chance(0.5) ? [{ from: "13:00", to: "14:00" }] : [] } };
}
export const DAYS_EN = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"], DAYS_HI = ["सोमवार", "मंगलवार", "बुधवार", "गुरुवार", "शुक्रवार"];
