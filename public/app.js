'use strict';
/* Medhro front end. Plain JavaScript, no build step. Supports English ('en') and Hindi ('hi') only. */
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const inr = (n) => { const v = Math.round(Number(n) || 0); const neg = v < 0; let s = String(Math.abs(v)); if (s.length > 3) { s = s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + s.slice(-3); } return (neg ? '-' : '') + '₹' + s; };
  const MON_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const MON_HI = ['जन', 'फ़र', 'मार्च', 'अप्रै', 'मई', 'जून', 'जुला', 'अग', 'सित', 'अक्टू', 'नवं', 'दिसं'];

  let lang = 'en';
  try {
    const saved = localStorage.getItem('lang');
    lang = saved === 'hi' || saved === '1' ? 'hi' : 'en';
  } catch (e) { /* storage blocked */ }

  const hi = () => lang === 'hi';
  const fmtDate = (iso) => {
    const [, m, d] = iso.split('-').map(Number);
    return `${d} ${(hi() ? MON_HI : MON_EN)[m - 1]}`;
  };

  // ---------- bilingual strings (English & Hindi only) ----------
  const T = {
    en: {
      home: 'Home', customers: 'Customers', suppliers: 'Suppliers', stock: 'Stock', overview: 'Overview',
      mic: 'Speak', micAria: 'Speak to record', listening: 'Listening…',
      attention: 'Needs Attention', today: "Today's sales", week: 'This week',
      collect: 'Pending collections', pay: 'Due next 7 days',
      langSwitch: 'हिन्दी', genericErr: 'Something went wrong',
      later: 'Later', copyTag: 'copy',
      greeting: (n) => `Hello, ${n}`,
      trySaying: 'Try saying:',
      samplePrompt: '“Sunita Devi took 2 Aashirvaad atta on credit”',
      allGoodTitle: 'All caught up.',
      allGoodSub: 'Nothing urgent right now.',
      showMore: (n) => `Show ${n} more`,
      gapOk: 'Projected cash is sufficient for payments over the next 10 days.',
      atAGlance: 'At a glance',
      expenseNote: (v) => `expenses ${v}`,
      soFar: 'so far',
      lastWeek: (v) => `last week ${v}`,
      peopleCount: (n) => `${n} customer${n === 1 ? '' : 's'}`,
      supplierCount: (n) => `${n} supplier${n === 1 ? '' : 's'}`,
      billsCount: (n) => `${n} bill${n === 1 ? '' : 's'}`,
      custSub: (v) => `Total due ${v}. Tap a name for details.`,
      daysOld: (d) => `${d} days overdue`,
      dueTag: 'due', clearTag: 'clear',
      lastPay: (d) => `Last payment ${d} days ago`,
      noPayYet: 'No payments yet',
      payReceivedBtn: 'Payment received', remindBtn: 'Remind',
      creditLabel: 'Credit', paymentLabel: 'Payment', balLabel: 'bal',
      supSub: (v) => `Total payable ${v}.`,
      allSettled: 'all settled',
      daysLate: (d) => `${d}d overdue`,
      dueToday: 'due today', dueTomorrow: 'due tomorrow',
      dueOn: (dt) => `due ${dt}`,
      billDate: (dt) => `Bill ${dt}`,
      paidOn: (dt) => `paid ${dt}`,
      dueLabel: (dt) => `due ${dt}`,
      paidTag: 'paid', leftTag: 'left',
      markPaidBtn: 'Mark paid',
      stockSub: (low, exp) => `${low} low, ${exp} expiring soon.`,
      expiredAgo: 'expired', expToday: 'expires today', expTomorrow: 'expires tomorrow',
      expInDays: (d) => `expires in ${d}d`,
      coverDays: (d) => `~${d}d left`,
      lowTag: 'low',
      salesChartAria: 'Sales over the past 14 days',
      cashChartAria: '10-day cash projection',
      legendCash: 'Cash', legendUpi: 'UPI', legendCredit: 'Credit',
      gapGood: (min) => `<b class="exp-ok">Cash remains positive after all payments over the next 10 days.</b> Lowest projected balance: ${min}.`,
      gapBad: (dt, gap) => `<b class="exp-bad">Possible ${gap} shortfall by ${dt}.</b>`,
      gapFixCover: (names) => `Collecting from ${names} will cover the shortfall.`,
      gapFixShort: (names, tot) => `Collecting from ${names} brings in ${tot}.`,
      vsLastWeek: (p) => `${p}% vs last week`,
      weekExpenses: 'Expenses this week', cashEstimate: 'Cash in drawer (est.)',
      cashProjectionTitle: '10-day cash projection',
      projNote: (pct) => `Estimate = drawer cash + ${pct}% of daily sales (cash/UPI) − daily expenses − upcoming supplier bills. Based only on your recorded entries.`,
      sales14Title: 'Sales (last 14 days)',
      creditShareNote: (pct) => `Credit sales make up ${pct}% of this week's total.`,
      topSellingTitle: 'Top selling this week',
      recentExpTitle: 'Recent expenses',
      voicePlaceholder: 'Speak or type here…',
      voiceAria: 'What you said',
      sendBtn: 'Send',
      micFallbackNote: 'Mic not working? Tap any sample below:',
      noBrowserVoice: 'Voice input is not supported in this browser. Type below or tap a sample.',
      understanding: 'Understanding…',
      nothingHeard: 'Could not hear anything. Tap the mic and try again.',
      cloudFallback: 'Cloud voice unavailable, trying browser voice…',
      voiceFailed: 'Voice failed. Please type instead.',
      speakNowEnd: 'Speak now… (tap mic again when finished)',
      speakNow: 'Speak now…',
      micDenied: 'Microphone permission denied. Allow it in browser settings, or type below.',
      voiceStartErr: 'Could not start voice input. Please type instead.',
      listenBtn: '🔊 Listen',
      askAnother: 'Ask something else',
      okBtn: 'Done',
      didNotUnderstand: 'Could not understand that.',
      ttsErr: 'Text-to-speech is not supported in this browser.',
      confirmMany: (n) => `Understood ${n} entries. Look right?`,
      confirmOne: 'Does this look right?',
      cancelBtn: 'Cancel',
      confirmAllBtn: 'Confirm all',
      confirmOneBtn: 'Confirm',
      missingAmtHint: 'Amount is required. Tap Edit, or say: “no, it was 600”.',
      closeEdit: 'Close', editBtn: 'Edit', removeBtn: 'Remove',
      customerLbl: 'Customer', newTag: '(new)', supplierLbl: 'Supplier',
      qtyLbl: 'qty', amountLbl: 'Amount (₹)',
      ratePlaceholder: 'blank = use item rate',
      methodLbl: 'Method', dueLbl: 'Payment due date',
      saveEditBtn: 'Apply',
      savedTitle: '✓ Recorded.',
      newAttention: 'New attention item:',
      resolvedCount: (n) => `${n} item${n === 1 ? '' : 's'} cleared from Needs Attention.`,
      undoBtn: 'Undo', undoneToast: 'Undone.',
      closeBtn: 'Close', copyBtn: 'Copy', copiedToast: 'Copied.',
      selectCopyToast: 'Selected — press copy.',
      remindTitle: 'Payment reminder',
      remindNote: 'This only copies the text or opens WhatsApp. Medhro never sends messages automatically.',
      orderTitle: 'Supplier order draft',
      orderMsg: (sup, shop, prod, qty) => `Hello ${sup || ''}, this is ${shop}. We need ${qty} of ${prod}. When can you deliver? Thank you.`,
      orderNote: 'This only copies the text or opens WhatsApp. Medhro never places orders automatically.',
      collectTitle: 'Collection list',
      collectSub: 'Collecting from these customers can cover the shortfall.',
      oldCreditDays: (d) => `Credit open for ${d} days`,
      menuTitle: 'Menu',
      mBrief: 'Read today’s briefing',
      mAbout: 'What is real vs simulated?',
      mReset: 'Reset demo data',
      cloudVoiceOn: 'Cloud voice: enabled',
      cloudVoiceOff: 'Cloud voice: key not set (browser voice and typing still work)',
      resetToast: 'Demo data restored.',
      aboutTitle: 'Real vs Simulated',
      aboutHtml: `<b>Real:</b><ul><li>Understanding your voice/text, confirmation cards, and saving records</li><li>Balances, stock counts, supplier bills, and expenses update automatically</li><li>Needs Attention rules and 10-day cash projection recalculate after every entry</li><li>10-second Undo</li></ul><b>Simulated (demo):</b><ul><li>Remind / Order only copy the message or open WhatsApp; nothing is sent automatically</li><li>UPI payments are only recorded; no real money moves</li><li>This is a demo shop with no GST, billing, or bank connection</li></ul><div class="note">Your data is isolated to this browser session.</div>`,
      connErr: '<b>Could not connect to the server.</b><p>Please reload the page.</p>',
      cmdReceive: (name, amt) => `${name} paid ${amt}`,
      cmdPay: (name, amt) => `Paid ${amt} to ${name}`,
      cmdBrief: 'What should I pay attention to today?',
      lpSub: 'Bansal General Store · Demo',
      lpPlace: 'Nehru Market · Kirana Counter Story',
      lpTitle: 'Mukesh writes credit in a register, and keeps supplier dates in his head.',
      lpStory1: 'Every evening at Bansal General Store, three things happen together. Regular customers put groceries on credit, milk packets near expiry, and two distributors expect payment on Friday.',
      lpStory2: 'A paper register only records what happened yesterday. It never tells Mukesh that Thursday’s cash drawer will fall ₹4,384 short unless he collects from Irfan and Ramesh first.',
      lpCta: 'Get Started',
      lpMeta: 'No login. Opens Mukesh’s live demo shop.',
      lpLedgerTitle: 'From Mukesh’s counter',
      lpTapHint: 'Tap line to switch example',
      lpSaidLabel: 'Spoken at the counter',
      lpExamples: [
        {
          said: '“Sunita Devi took 2 Aashirvaad atta and 1 Tata salt on credit”',
          tag: 'Confirmed entry',
          title: 'Sunita Devi · ₹350 → ₹908',
          sub: '2 Aashirvaad Atta + 1 Tata Salt · Stock updated',
        },
        {
          said: '“Irfan bhai paid 800 rupees by UPI”',
          tag: 'Confirmed entry',
          title: 'Mohd. Irfan · ₹2,100 → ₹1,300',
          sub: 'Payment via UPI · Drawer estimate unchanged',
        },
        {
          said: '“Received 3 cartons of oil from Gupta Oil, 9000 bill, payment day after tomorrow”',
          tag: 'Confirmed entry',
          title: 'Gupta Oil · +36 bottles · ₹9,000 due',
          sub: 'Triggers cash-gap warning below',
        },
      ],
      lpAlertTag: 'Needs attention',
      lpAlertTitle: 'Possible ₹4,384 cash shortfall',
      lpAlertSub: 'Collect from Mohd. Irfan (₹2,100) and Ramesh Verma (₹1,240) to cover supplier bills.',
      lpNotes: [
        ['Speak', 'Hindi or English, at counter speed', 'Credit, UPI payments, cash sales, expenses, or carton deliveries. Nothing changes until you confirm the card, with 10-second Undo.'],
        ['Cash-Gap', 'Links supplier bills with customer credit', 'Instead of separate ledgers, Medhro shows which overdue customer covers the next distributor payment.'],
        ['Practical', 'Works offline-ready on any phone', 'Runs with no API keys required. WhatsApp reminders and supplier orders open pre-filled so nothing is sent by mistake.'],
      ],
      lpFootText: 'Bansal General Store demo data · Resets anytime from the menu.',
      mStory: 'Back to story',
    },
    hi: {
      home: 'होम', customers: 'ग्राहक', suppliers: 'सप्लायर', stock: 'स्टॉक', overview: 'हिसाब',
      mic: 'बोलें', micAria: 'बोलकर लिखें', listening: 'सुन रहा हूँ…',
      attention: 'ध्यान देने योग्य बातें', today: 'आज की बिक्री', week: 'इस हफ़्ते',
      collect: 'वसूली बाकी', pay: 'अगले 7 दिन देय',
      langSwitch: 'English', genericErr: 'कुछ गड़बड़ हो गई',
      later: 'बाद में', copyTag: 'कॉपी',
      greeting: (n) => `नमस्ते, ${n} जी`,
      trySaying: 'बोलकर देखें:',
      samplePrompt: '“सुनीता देवी को 2 आशीर्वाद आटा उधार दिया”',
      allGoodTitle: 'सब ठीक है।',
      allGoodSub: 'अभी कुछ ज़रूरी नहीं है।',
      showMore: (n) => `बाकी ${n} और देखें`,
      gapOk: 'अगले 10 दिनों के भुगतान के लिए गल्ले का अनुमान पर्याप्त है।',
      atAGlance: 'एक नज़र में',
      expenseNote: (v) => `खर्च ${v}`,
      soFar: 'अब तक',
      lastWeek: (v) => `पिछले हफ़्ते ${v}`,
      peopleCount: (n) => `${n} ग्राहक`,
      supplierCount: (n) => `${n} सप्लायर`,
      billsCount: (n) => `${n} बिल`,
      custSub: (v) => `कुल बाकी ${v}। विवरण के लिए नाम पर टैप करें।`,
      daysOld: (d) => `${d} दिन से`,
      dueTag: 'बाकी', clearTag: 'साफ़',
      lastPay: (d) => `आख़िरी भुगतान ${d} दिन पहले`,
      noPayYet: 'अभी तक कोई भुगतान नहीं',
      payReceivedBtn: 'भुगतान मिला', remindBtn: 'याद दिलाएं',
      creditLabel: 'उधार', paymentLabel: 'भुगतान', balLabel: 'बाकी',
      supSub: (v) => `कुल देय ${v}।`,
      allSettled: 'सब चुकता',
      daysLate: (d) => `${d} दिन लेट`,
      dueToday: 'आज देय', dueTomorrow: 'कल देय',
      dueOn: (dt) => `${dt} को देय`,
      billDate: (dt) => `बिल ${dt}`,
      paidOn: (dt) => `चुकाया ${dt}`,
      dueLabel: (dt) => `देय ${dt}`,
      paidTag: 'चुकाया', leftTag: 'बाकी',
      markPaidBtn: 'भुगतान हो गया',
      stockSub: (low, exp) => `${low} कम, ${exp} जल्द एक्सपायर।`,
      expiredAgo: 'एक्सपायर हो चुका', expToday: 'आज एक्सपायर', expTomorrow: 'कल एक्सपायर',
      expInDays: (d) => `${d} दिन में एक्सपायर`,
      coverDays: (d) => `लगभग ${d} दिन का`,
      lowTag: 'कम',
      salesChartAria: 'पिछले 14 दिनों की बिक्री',
      cashChartAria: 'अगले 10 दिनों का नकद अनुमान',
      legendCash: 'नकद', legendUpi: 'UPI', legendCredit: 'उधार',
      gapGood: (min) => `<b class="exp-ok">अगले 10 दिनों के भुगतान के बाद भी गल्ले में नकद बचा रहेगा।</b> न्यूनतम अनुमान: ${min}।`,
      gapBad: (dt, gap) => `<b class="exp-bad">${dt} तक ${gap} की कमी हो सकती है।</b>`,
      gapFixCover: (names) => `${names} से वसूली हो जाए तो काम चल जाएगा।`,
      gapFixShort: (names, tot) => `${names} से वसूली करने पर ${tot} मिल जाएंगे।`,
      vsLastWeek: (p) => `पिछले हफ़्ते से ${p}%`,
      weekExpenses: 'इस हफ़्ते का खर्च', cashEstimate: 'गल्ले में नकद (अनुमान)',
      cashProjectionTitle: 'अगले 10 दिनों का नकद अनुमान',
      projNote: (pct) => `अनुमान = गल्ले का नकद + रोज़ की बिक्री का ${pct}% (नकद/UPI) − रोज़ का खर्च − सप्लायर के देय बिल। यह केवल आपकी दर्ज प्रविष्टियों पर आधारित है।`,
      sales14Title: 'पिछले 14 दिनों की बिक्री',
      creditShareNote: (pct) => `इस हफ़्ते की कुल बिक्री में उधार का हिस्सा ${pct}% है।`,
      topSellingTitle: 'इस हफ़्ते सबसे ज़्यादा बिका',
      recentExpTitle: 'हाल का खर्च',
      voicePlaceholder: 'यहाँ बोलें या टाइप करें…',
      voiceAria: 'आपने क्या कहा',
      sendBtn: 'भेजें',
      micFallbackNote: 'माइक काम नहीं कर रहा? नीचे से कोई भी उदाहरण चुनें:',
      noBrowserVoice: 'इस ब्राउज़र में वॉइस इनपुट उपलब्ध नहीं है। टाइप करें या नीचे से कोई उदाहरण चुनें।',
      understanding: 'समझ रहा हूँ…',
      nothingHeard: 'कुछ सुनाई नहीं दिया। दोबारा बोलें।',
      cloudFallback: 'क्लाउड वॉइस उपलब्ध नहीं है, ब्राउज़र वॉइस आज़मा रहा हूँ…',
      voiceFailed: 'वॉइस काम नहीं कर सकी। कृपया टाइप करें।',
      speakNowEnd: 'बोलिए… (समाप्त होने पर माइक दोबारा दबाएं)',
      speakNow: 'बोलिए…',
      micDenied: 'माइक की अनुमति नहीं मिली। ब्राउज़र सेटिंग्स में अनुमति दें, या टाइप करें।',
      voiceStartErr: 'वॉइस शुरू नहीं हो सकी। कृपया टाइप करें।',
      listenBtn: '🔊 सुनें',
      askAnother: 'कुछ और पूछें',
      okBtn: 'ठीक है',
      didNotUnderstand: 'समझ नहीं आया।',
      ttsErr: 'इस ब्राउज़र में बोलकर सुनाना उपलब्ध नहीं है।',
      confirmMany: (n) => `${n} प्रविष्टियाँ समझी गईं। क्या यह सही है?`,
      confirmOne: 'क्या यह सही है?',
      cancelBtn: 'रद्द करें',
      confirmAllBtn: 'सब सही है',
      confirmOneBtn: 'सही है',
      missingAmtHint: 'राशि लिखना बाकी है। “बदलें” दबाएं, या बोलें: “नहीं, 600 था”।',
      closeEdit: 'बंद करें', editBtn: 'बदलें', removeBtn: 'हटाएं',
      customerLbl: 'ग्राहक', newTag: '(नया)', supplierLbl: 'सप्लायर',
      qtyLbl: 'मात्रा', amountLbl: 'राशि (₹)',
      ratePlaceholder: 'खाली = सामान की दर से',
      methodLbl: 'माध्यम', dueLbl: 'भुगतान तिथि',
      saveEditBtn: 'लागू करें',
      savedTitle: '✓ लिख दिया गया।',
      newAttention: 'नई ध्यान देने योग्य बात:',
      resolvedCount: (n) => `${n} काम अब सूची से हट गए।`,
      undoBtn: 'पूर्ववत', undoneToast: 'पूर्ववत हो गया।',
      closeBtn: 'बंद करें', copyBtn: 'कॉपी करें', copiedToast: 'कॉपी हो गया।',
      selectCopyToast: 'चयनित हो गया, कॉपी कर लें।',
      remindTitle: 'याद दिलाने का संदेश',
      remindNote: 'यह केवल संदेश कॉपी करता है या WhatsApp खोलता है। Medhro कोई संदेश अपने आप नहीं भेजता।',
      orderTitle: 'ऑर्डर का संदेश',
      orderMsg: (sup, shop, prod, qty) => `नमस्ते ${sup || ''} जी, ${shop} के लिए ${prod} की ${qty} मात्रा चाहिए। कब तक भेज सकते हैं? धन्यवाद।`,
      orderNote: 'यह केवल संदेश कॉपी करता है या WhatsApp खोलता है। Medhro ऑर्डर अपने आप नहीं भेजता।',
      collectTitle: 'वसूली सूची',
      collectSub: 'इन ग्राहकों से पैसा आ जाए तो कमी पूरी हो सकती है।',
      oldCreditDays: (d) => `${d} दिन पुराना उधार`,
      menuTitle: 'मेनू',
      mBrief: 'आज की जानकारी सुनें',
      mAbout: 'क्या असली है, क्या डेमो?',
      mReset: 'डेमो डेटा रीसेट करें',
      cloudVoiceOn: 'क्लाउड वॉइस: चालू',
      cloudVoiceOff: 'क्लाउड वॉइस: कुंजी सेट नहीं (ब्राउज़र वॉइस या टाइपिंग चलेगी)',
      resetToast: 'डेमो डेटा वापस शुरू हो गया।',
      aboutTitle: 'असली और डेमो',
      aboutHtml: `<b>असली:</b><ul><li>आपकी बात समझना, पुष्टि करवाना और रिकॉर्ड अपडेट करना</li><li>उधार, भुगतान, माल आना, बिक्री, खर्च: सभी का हिसाब और स्टॉक अपने आप बदलता है</li><li>ध्यान देने योग्य सूची और नकद अनुमान हर एंट्री के बाद अपडेट होते हैं</li><li>10 सेकंड में पूर्ववत (Undo)</li></ul><b>डेमो (सिम्युलेटेड):</b><ul><li>याद दिलाएं / ऑर्डर केवल संदेश कॉपी करता है या WhatsApp खोलता है, कुछ अपने आप नहीं भेजता</li><li>UPI केवल दर्ज किया जाता है, असली पैसे नहीं जाते</li><li>यह एक डेमो दुकान है; बिलिंग, GST या बैंक से कोई जुड़ाव नहीं</li></ul><div class="note">यह डेटा केवल आपके वर्तमान ब्राउज़र सत्र के लिए है।</div>`,
      connErr: '<b>सर्वर से कनेक्ट नहीं हो पाया।</b><p>कृपया पेज दोबारा खोलें।</p>',
      cmdReceive: (name, amt) => `${name} ने ${amt} रुपये दिए`,
      cmdPay: (name, amt) => `${name} को ${amt} रुपये दिए`,
      cmdBrief: 'आज मुझे किस बात का ध्यान रखना है?',
      lpSub: 'बंसल जनरल स्टोर · डेमो',
      lpPlace: 'नेहरू मार्केट · किराना काउंटर की कहानी',
      lpTitle: 'मुकेश ग्राहकों का उधार कॉपी में लिखते हैं, और सप्लायर की तारीख़ें दिमाग़ में रखते हैं।',
      lpStory1: 'बंसल जनरल स्टोर पर हर शाम तीन काम एक साथ आते हैं। नियमित ग्राहक सामान उधार ले जाते हैं, दूध के पैकेट एक्सपायरी के करीब होते हैं, और शुक्रवार को दो सप्लायरों का भुगतान होता है।',
      lpStory2: 'कागज़ की कॉपी सिर्फ़ कल का हिसाब लिखती है। वह यह नहीं बताती कि गुरुवार के भुगतान के लिए गल्ले में ₹4,384 कम पड़ेंगे, और पहले इरफ़ान व रमेश से वसूली करनी होगी।',
      lpCta: 'शुरू करें',
      lpMeta: 'कोई लॉगिन नहीं। सीधे मुकेश की डेमो दुकान खुलती है।',
      lpLedgerTitle: 'मुकेश के काउंटर से',
      lpTapHint: 'उदाहरण बदलने के लिए दबाएं',
      lpSaidLabel: 'काउंटर पर बोला गया',
      lpExamples: [
        {
          said: '“सुनीता देवी को 2 आशीर्वाद आटा और 1 टाटा नमक उधार दिया”',
          tag: 'पुष्ट प्रविष्टि',
          title: 'सुनीता देवी · ₹350 → ₹908',
          sub: '2 आशीर्वाद आटा + 1 टाटा नमक · स्टॉक अपडेट',
        },
        {
          said: '“इरफ़ान भाई ने 800 रुपये यूपीआई से दिए”',
          tag: 'पुष्ट प्रविष्टि',
          title: 'मो. इरफ़ान · ₹2,100 → ₹1,300',
          sub: 'UPI से भुगतान · बाकी हिसाब अपडेट',
        },
        {
          said: '“गुप्ता ऑयल से तेल के 3 कार्टन आए, 9000 का बिल, पेमेंट परसों को”',
          tag: 'पुष्ट प्रविष्टि',
          title: 'गुप्ता ऑयल · +36 बोतल · ₹9,000 देय',
          sub: 'नीचे नकद कमी की चेतावनी चालू होती है',
        },
      ],
      lpAlertTag: 'ध्यान देने योग्य बात',
      lpAlertTitle: '₹4,384 की कमी हो सकती है',
      lpAlertSub: 'सप्लायर बिल पूरे करने के लिए मो. इरफ़ान (₹2,100) और रमेश वर्मा (₹1,240) से वसूली करें।',
      lpNotes: [
        ['बोलें', 'हिंदी या अंग्रेज़ी में, काउंटर की रफ़्तार से', 'उधार, UPI भुगतान, नकद बिक्री, खर्च या माल का बिल। आपकी पुष्टि के बिना कुछ सेव नहीं होता, और 10 सेकंड में Undo भी है।'],
        ['नकद अनुमान', 'सप्लायर के बिल और ग्राहकों की वसूली को जोड़ता है', 'अलग-अलग पन्ने पलटने के बजाय Medhro बताता है कि किस ग्राहक से वसूली करने पर अगला बिल पूरा होगा।'],
        ['भरोसेमंद', 'बिना किसी API कुंजी के फ़ोन पर चलता है', 'WhatsApp रिमाइंडर और ऑर्डर पहले से तैयार संदेश बनाते हैं, कोई संदेश अपने आप नहीं जाता।'],
      ],
      lpFootText: 'बंसल जनरल स्टोर डेमो डेटा · मेनू से कभी भी रीसेट करें।',
      mStory: 'कहानी पेज पर जाएं',
    },
  };
  const t = (k) => T[lang][k];

  const ICONS = {
    cash: '<path fill="currentColor" d="M3 6h18a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1Zm9 2.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z"/>',
    person: '<path fill="currentColor" d="M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9Zm0 2c-4 0-8 2-8 5v1h16v-1c0-3-4-5-8-5Z"/>',
    truck: '<path fill="currentColor" d="M3 5h11v9H3V5Zm11 3h4l3 3v3h-7V8ZM6.5 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm11 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z"/>',
    box: '<path fill="currentColor" d="m12 2 9 4.5v11L12 22l-9-4.5v-11L12 2Zm0 2.2L6 7.2l6 3 6-3-6-3ZM5 8.9v7.4l6 3v-7.4l-6-3Zm14 0-6 3v7.4l6-3V8.9Z"/>',
    clock: '<path fill="currentColor" d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm1 5v5.4l3.6 2.1-1 1.7L11 13V7h2Z"/>',
    trend: '<path fill="currentColor" d="m3 17 6-6 4 4 7-8v4h2V4h-7v2h4l-6 7-4-4-8 8 2 .0Z"/>',
    home: '<path fill="currentColor" d="M12 3 2 12h3v8h5v-5h4v5h5v-8h3L12 3Z"/>',
    users: '<path fill="currentColor" d="M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm7 1a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM9 13c-4 0-7 2-7 5v2h14v-2c0-3-3-5-7-5Zm7 1c-.5 0-1 0-1.5.1 1.6 1.1 2.5 2.7 2.5 4.9v1h5v-1.5c0-2.6-3-4.5-6-4.5Z"/>',
    grid: '<path fill="currentColor" d="M3 3h8v8H3V3Zm10 0h8v8h-8V3ZM3 13h8v8H3v-8Zm10 0h8v8h-8v-8Z"/>',
    chart: '<path fill="currentColor" d="M4 20V10h4v10H4Zm6 0V4h4v16h-4Zm6 0v-7h4v7h-4Z"/>',
  };
  const svgI = (n, size = 22) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">${ICONS[n] || ICONS.box}</svg>`;

  // ---------- state ----------
  let V = null, CFG = { cloudVoice: false, examples: [], examplesByLang: null };
  let tab = 'home', open = {};
  let pending = null;
  let freshIds = new Set();
  let route = location.pathname === '/app' ? 'app' : 'landing';
  let lpTimer = null, lpIdx = 0, transitioning = false;

  async function api(path, body) {
    const sep = path.includes('?') ? '&' : '?';
    const url = '/api' + path + (body === undefined ? `${sep}lang=${lang}` : '');
    const opts = body === undefined
      ? { cache: 'no-store', headers: { 'X-Lang': lang } }
      : { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Lang': lang }, body: JSON.stringify({ ...body, lang }) };
    const r = await fetch(url, opts);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(j.error || t('genericErr')), { status: r.status, data: j });
    return j;
  }
  function toast(msg, ms = 2600) {
    const el = document.createElement('div'); el.className = 'toast'; el.textContent = msg; $('#toastRoot').appendChild(el); setTimeout(() => el.remove(), ms);
  }

  // ---------- rendering ----------
  function setView(v, keepFresh) {
    const prev = new Set((V ? V.attention : []).map((a) => a.id));
    V = v;
    if (!keepFresh) freshIds = new Set(v.attention.filter((a) => !prev.has(a.id) && prev.size).map((a) => a.id));
    render();
  }
  function render() {
    document.documentElement.lang = lang;
    if (route === 'landing') { renderLanding(); return; }
    const lb = $('#langBtn'); if (lb) lb.textContent = t('langSwitch');
    const micBtn = $('#mic'); if (micBtn) micBtn.setAttribute('aria-label', t('micAria'));
    $('#micLabel').textContent = t('mic');
    if (!V) return;
    $('#shopName').textContent = V.shop.name;
    $('#shopSub').textContent = V.shop.owner;
    const tabs = [['home', 'home'], ['customers', 'users'], ['suppliers', 'truck'], ['stock', 'grid'], ['overview', 'chart']];
    $('#tabs').innerHTML = tabs.map(([k, ic]) => `<button data-tab="${k}" class="${tab === k ? 'on' : ''}">${svgI(ic, 24)}<span>${t(k)}</span></button>`).join('');
    const scr = $('#screen');
    scr.classList.remove('dash-fade');
    void scr.offsetWidth;
    scr.innerHTML = ({ home: viewHome, customers: viewCustomers, suppliers: viewSuppliers, stock: viewStock, overview: viewOverview }[tab])();
    scr.classList.add('dash-fade');
    freshIds = new Set();
  }

  function renderLanding() {
    const root = $('#landing');
    if (!root) return;
    const examples = t('lpExamples');
    const cur = examples[lpIdx % examples.length];
    root.innerHTML = `
      <header class="lp-top">
        <div class="brand" style="cursor:default"><span class="logo" aria-hidden="true">म</span><div><b>Medhro</b><small>${esc(t('lpSub'))}</small></div></div>
        <button id="landingLangBtn" class="chip" aria-label="Language">${t('langSwitch')}</button>
      </header>
      <div class="lp-hero">
        <div class="lp-place">${esc(t('lpPlace'))}</div>
        <h1 class="lp-title">${esc(t('lpTitle'))}</h1>
        <p class="lp-story-p">${esc(t('lpStory1'))}</p>
        <p class="lp-story-p">${esc(t('lpStory2'))}</p>
        <div class="lp-cta-row">
          <button class="lp-cta" id="getStartedBtn">${esc(t('lpCta'))} <span class="arr" aria-hidden="true">→</span></button>
          <span class="lp-meta">${esc(t('lpMeta'))}</span>
        </div>
        <div class="lp-ledger">
          <div class="lp-ledger-head"><b>${esc(t('lpLedgerTitle'))}</b><span>${esc(t('lpTapHint'))}</span></div>
          <div class="lp-heard" id="lpCycle" role="button" tabindex="0"><small>${esc(t('lpSaidLabel'))}</small><span id="lpVoiceTxt">${esc(cur.said)}</span></div>
          <div class="lp-ledger-cards">
            <div class="lp-slip"><small id="lpSlipTag">${esc(cur.tag)}</small><b id="lpSlipTitle">${esc(cur.title)}</b><span id="lpSlipSub">${esc(cur.sub)}</span></div>
            <div class="lp-slip warn-slip"><small>${esc(t('lpAlertTag'))}</small><b>${esc(t('lpAlertTitle'))}</b><span>${esc(t('lpAlertSub'))}</span></div>
          </div>
        </div>
      </div>
      <div class="lp-notes">${t('lpNotes').map((n) => `<div class="lp-note-row"><span class="tag">${esc(n[0])}</span><div><b>${esc(n[1])}</b><p>${esc(n[2])}</p></div></div>`).join('')}</div>
      <div class="lp-foot">
        <p>${esc(t('lpFootText'))}</p>
        <button class="lp-cta" id="getStartedBtn2">${esc(t('lpCta'))} <span class="arr" aria-hidden="true">→</span></button>
      </div>`;

    const swapExample = () => {
      lpIdx = (lpIdx + 1) % examples.length;
      const nx = examples[lpIdx];
      const txt = $('#lpVoiceTxt'), tg = $('#lpSlipTag'), ti = $('#lpSlipTitle'), sb = $('#lpSlipSub');
      if (txt) txt.textContent = nx.said;
      if (tg) tg.textContent = nx.tag;
      if (ti) ti.textContent = nx.title;
      if (sb) sb.textContent = nx.sub;
    };

    $('#landingLangBtn').onclick = () => switchLang();
    $('#getStartedBtn').onclick = () => navigateTo('app');
    $('#getStartedBtn2').onclick = () => navigateTo('app');
    $('#lpCycle').onclick = () => { clearInterval(lpTimer); swapExample(); };
    $('#lpCycle').onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); clearInterval(lpTimer); swapExample(); } };

    const reveals = root.querySelectorAll('.lp-notes, .lp-foot');
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver((entries) => {
        entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } });
      }, { threshold: 0.1 });
      reveals.forEach((el) => io.observe(el));
    } else reveals.forEach((el) => el.classList.add('in'));

    clearInterval(lpTimer);
    lpTimer = setInterval(() => { if (route === 'landing') swapExample(); }, 4200);
  }

  function attentionCard(a) {
    const acts = (a.actions || []).map((x, i) => `<button class="btn ${i ? 'alt' : ''} sm" data-act="${esc(x.kind)}" data-id="${esc(a.id)}" data-i="${i}">${esc(x.label)}${x.kind === 'remind' || x.kind === 'order' ? `<span class="sim">${t('copyTag')}</span>` : ''}</button>`).join('');
    return `<article class="att s${a.sev} ${freshIds.has(a.id) ? 'fresh' : ''}" data-aid="${esc(a.id)}"><div class="ic">${svgI(a.icon)}</div><div class="body"><h3>${esc(a.title)}</h3><p>${esc(a.reason)}</p>${a.extra ? `<div class="fix">${esc(a.extra)}</div>` : ''}<div class="acts">${acts}${a.kind === 'expiry' ? '' : `<button class="btn ghost sm" data-act="dismiss" data-id="${esc(a.id)}">${t('later')}</button>`}</div></article>`;
  }

  function viewHome() {
    const o = V.overview; const list = V.attention;
    const top = list.slice(0, 6);
    const gapNote = V.projection.firstGap ? '' : `<div class="note">${t('gapOk')}</div>`;
    return `
      <h1>${esc(t('greeting')(V.shop.owner.split(' ')[0]))}</h1>
      <p class="sub">${t('trySaying')} <i>${t('samplePrompt')}</i></p>
      <h2 style="margin-top:8px">${t('attention')} <span class="pill ${list.some((a) => a.sev >= 3) ? 'bad' : 'warn'}">${list.length}</span></h2>
      ${top.length ? top.map(attentionCard).join('') : `<div class="empty"><b>${t('allGoodTitle')}</b><br>${t('allGoodSub')}</div>`}
      ${list.length > 6 ? `<button class="btn ghost" id="moreAtt" style="width:100%">${t('showMore')(list.length - 6)}</button>` : ''}
      ${gapNote}
      <h2>${t('atAGlance')}</h2>
      <div class="tiles">
        <div class="tile"><small>${t('today')}</small><b>${inr(o.todaySales)}</b><em>${o.todayExpenses ? t('expenseNote')(inr(o.todayExpenses)) : t('soFar')}</em></div>
        <div class="tile"><small>${t('week')}</small><b>${inr(o.weekSales)}</b><em>${t('lastWeek')(inr(o.prevWeekSales))}</em></div>
        <div class="tile ${o.pendingCollections > 4000 ? 'bad' : ''}"><small>${t('collect')}</small><b>${inr(o.pendingCollections)}</b><em>${t('peopleCount')(o.debtorCount)}</em></div>
        <div class="tile"><small>${t('pay')}</small><b>${inr(o.upcomingPayments)}</b><em>${t('supplierCount')(o.upcomingCount)}</em></div>
      </div>`;
  }

  function viewCustomers() {
    const total = V.customers.reduce((s, c) => s + Math.max(0, c.balance), 0);
    return `<h1>${t('customers')}</h1><p class="sub">${t('custSub')(inr(total))}</p>
      <div class="list">${V.customers.map((c) => {
        const st = c.status === 'overdue' ? `<span class="pill bad">${t('daysOld')(c.oldestOpenDays)}</span>` : c.balance > 0 ? `<span class="pill warn">${t('dueTag')}</span>` : `<span class="pill ok">${t('clearTag')}</span>`;
        const lp = c.lastPayment ? t('lastPay')(c.daysSincePayment) : t('noPayYet');
        const det = open['c' + c.id] ? `<div class="detail">
            <div class="acts" style="margin:8px 0 4px">${c.balance > 0 ? `<button class="btn sm" data-act="receive" data-cid="${esc(c.id)}">${t('payReceivedBtn')}</button><button class="btn alt sm" data-act="remind" data-cid="${esc(c.id)}">${t('remindBtn')}<span class="sim">${t('copyTag')}</span></button>` : ''}</div>
            ${c.timeline.slice(0, 10).map((e) => `<div class="tl"><div>${e.type === 'udhaar' ? t('creditLabel') : t('paymentLabel')} · ${esc(e.note || '')}<div class="d">${fmtDate(e.date)}${e.mode ? ' · ' + e.mode.toUpperCase() : ''}</div></div><div style="text-align:right"><b class="${e.type === 'udhaar' ? '' : 'exp-ok'}">${e.type === 'udhaar' ? '+' : '−'}${inr(e.amount)}</b><div class="d">${t('balLabel')} ${inr(e.running)}</div></div></div>`).join('')}
          </div>` : '';
        return `<div class="row" data-toggle="c${esc(c.id)}"><div><div class="nm">${esc(c.name)} ${st}</div><div class="meta">${lp}</div></div><div class="amt ${c.balance > 0 ? (c.status === 'overdue' ? 'bad' : '') : 'ok'}">${inr(c.balance)}</div></div>${det}`;
      }).join('')}</div>`;
  }

  function viewSuppliers() {
    const total = V.suppliers.reduce((s, x) => s + x.pending, 0);
    return `<h1>${t('suppliers')}</h1><p class="sub">${t('supSub')(inr(total))}</p>
      <div class="list">${V.suppliers.map((s) => {
        const nd = s.nextDue;
        const st = !nd ? `<span class="pill ok">${t('allSettled')}</span>` : nd.late ? `<span class="pill bad">${t('daysLate')(-nd.days)}</span>` : nd.days <= 1 ? `<span class="pill bad">${nd.days === 0 ? t('dueToday') : t('dueTomorrow')}</span>` : nd.days <= 3 ? `<span class="pill warn">${t('dueOn')(fmtDate(nd.date))}</span>` : `<span class="pill">${t('dueOn')(fmtDate(nd.date))}</span>`;
        const det = open['s' + s.id] ? `<div class="detail"><div class="meta" style="margin:8px 0">${esc(s.category)} · ${esc(s.terms)}</div>
          ${s.bills.slice(0, 6).map((b) => `<div class="tl"><div>${esc(b.items || 'Bill')}<div class="d">${t('billDate')(fmtDate(b.date))} · ${b.paid ? t('paidOn')(b.paidDate ? fmtDate(b.paidDate) : '') : (b.days < 0 ? t('daysLate')(-b.days) : t('dueLabel')(fmtDate(b.due)))}</div></div><div style="text-align:right"><b>${inr(b.amount)}</b><div class="d">${b.paid ? t('paidTag') : t('leftTag') + ' ' + inr(b.left)}</div></div></div>`).join('')}
          ${s.pending > 0 ? `<div class="acts"><button class="btn sm" data-act="paysup" data-sid="${esc(s.id)}">${t('markPaidBtn')}</button></div>` : ''}</div>` : '';
        return `<div class="row" data-toggle="s${esc(s.id)}"><div><div class="nm">${esc(s.name)}</div><div class="meta">${st}</div></div><div class="amt ${s.pending > 0 ? '' : 'ok'}">${inr(s.pending)}</div></div>${det}`;
      }).join('')}</div>`;
  }

  function viewStock() {
    const low = V.products.filter((p) => p.low).length;
    const exp = V.products.filter((p) => p.nearestExpiry && p.nearestExpiry.days <= 4).length;
    return `<h1>${t('stock')}</h1><p class="sub">${t('stockSub')(low, exp)}</p>
      <div class="list">${V.products.map((p) => {
        const ne = p.nearestExpiry;
        const exText = ne ? (ne.days < 0 ? t('expiredAgo') : ne.days === 0 ? t('expToday') : ne.days === 1 ? t('expTomorrow') : t('expInDays')(ne.days)) : '';
        const ex = ne ? `<span class="${ne.days <= 1 ? 'exp-bad' : ne.days <= 4 ? 'pill warn' : 'exp-ok'}"> · ${ne.qty} ${exText}</span>` : '';
        const cover = p.daysLeft !== null ? ` · ${t('coverDays')(p.daysLeft)}` : '';
        return `<div class="row" style="cursor:default"><div><div class="nm">${esc(p.name)}</div><div class="meta">${inr(p.price)} · ${p.supplier ? esc(p.supplier) : ''}${cover}${ex}</div></div><div style="text-align:right"><div class="amt ${p.low ? 'bad' : ''}">${p.stock}</div>${p.low ? `<span class="pill bad">${t('lowTag')}</span>` : ''}</div></div>`;
      }).join('')}</div>`;
  }

  function barChart(rows) {
    const W = 600, H = 190, pad = 26, bw = (W - pad * 2) / rows.length;
    const max = Math.max(1, ...rows.map((r) => r.cash + r.upi + r.udhaar));
    let g = ''; const colors = { cash: '#D9601A', upi: '#2F6B3F', udhaar: '#C9B37A' };
    rows.forEach((r, i) => {
      let y = H - 22; const x = pad + i * bw + 3;
      for (const k of ['cash', 'upi', 'udhaar']) { const h = (r[k] / max) * (H - 50); y -= h; g += `<rect x="${x}" y="${y.toFixed(1)}" width="${(bw - 6).toFixed(1)}" height="${Math.max(h, 0).toFixed(1)}" rx="3" fill="${colors[k]}"/>`; }
      g += `<text x="${x + (bw - 6) / 2}" y="${H - 6}" text-anchor="middle" font-size="11" fill="#7A6B5A">${esc(r.wd)}</text>`;
    });
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(t('salesChartAria'))}">${g}</svg>
      <div class="legend"><span><i style="background:#D9601A"></i>${t('legendCash')}</span><span><i style="background:#2F6B3F"></i>${t('legendUpi')}</span><span><i style="background:#C9B37A"></i>${t('legendCredit')}</span></div>`;
  }
  function cashChart(p) {
    const W = 600, H = 190, pl = 12, pr = 12, pt = 14, pb = 26;
    const vals = p.points.map((x) => x.projected);
    const lo = Math.min(0, ...vals), hi = Math.max(1, ...vals); const span = hi - lo || 1;
    const X = (i) => pl + (i / (p.points.length - 1)) * (W - pl - pr);
    const Y = (v) => pt + (1 - (v - lo) / span) * (H - pt - pb);
    const path = p.points.map((x, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(x.projected).toFixed(1)}`).join(' ');
    const dots = p.points.map((x, i) => `<circle cx="${X(i).toFixed(1)}" cy="${Y(x.projected).toFixed(1)}" r="4" fill="${x.projected < 0 ? '#B3261E' : '#D9601A'}"/>`).join('');
    const labels = p.points.map((x, i) => (i % 2 === 0 ? `<text x="${X(i)}" y="${H - 6}" text-anchor="middle" font-size="11" fill="#7A6B5A">${fmtDate(x.date).split(' ')[0]}</text>` : '')).join('');
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(t('cashChartAria'))}"><line x1="${pl}" x2="${W - pr}" y1="${Y(0)}" y2="${Y(0)}" stroke="#B3261E" stroke-dasharray="5 4"/><path d="${path}" fill="none" stroke="#D9601A" stroke-width="3" stroke-linejoin="round"/>${dots}${labels}</svg>`;
  }
  function gapSummary(p) {
    if (!p.firstGap) return `<p>${t('gapGood')(inr(Math.min(...p.points.map((x) => x.projected))))}</p>`;
    const g = p.firstGap; const s = p.suggest;
    const names = s && s.picks.length ? s.picks.map((x) => `${x.name} (${inr(x.amount)})`).join(' + ') : '';
    return `<p>${t('gapBad')(fmtDate(g.date), inr(g.gap))}</p>${s && s.picks.length ? `<div class="fix" style="background:var(--ok-soft);padding:10px;border-radius:12px">${esc(s.covers ? t('gapFixCover')(names) : t('gapFixShort')(names, inr(s.total)))}</div>` : ''}`;
  }

  function viewOverview() {
    const o = V.overview; const p = V.projection;
    const delta = o.prevWeekSales ? Math.round(((o.weekSales - o.prevWeekSales) / o.prevWeekSales) * 100) : 0;
    return `<h1>${t('overview')}</h1>
      <div class="tiles">
        <div class="tile"><small>${t('today')}</small><b>${inr(o.todaySales)}</b></div>
        <div class="tile"><small>${t('week')}</small><b>${inr(o.weekSales)}</b><em>${delta >= 0 ? '▲' : '▼'} ${t('vsLastWeek')(Math.abs(delta))}</em></div>
        <div class="tile"><small>${t('weekExpenses')}</small><b>${inr(o.weekExpenses)}</b></div>
        <div class="tile"><small>${t('cashEstimate')}</small><b>${inr(o.cash)}</b></div>
        <div class="tile ${o.pendingCollections > 4000 ? 'bad' : ''}"><small>${t('collect')}</small><b>${inr(o.pendingCollections)}</b><em>${t('peopleCount')(o.debtorCount)}</em></div>
        <div class="tile"><small>${t('pay')}</small><b>${inr(o.upcomingPayments)}</b><em>${t('billsCount')(o.upcomingCount)}</em></div>
      </div>
      <h2>${t('cashProjectionTitle')}</h2>
      <div class="card gap-card">${gapSummary(p)}${cashChart(p)}
        <div class="note">${t('projNote')(Math.round(p.confidence * 100))}</div></div>
      <h2>${t('sales14Title')}</h2>
      <div class="card">${barChart(o.chart)}<div class="note">${t('creditShareNote')(o.udhaarShare)}</div></div>
      <h2>${t('topSellingTitle')}</h2>
      <div class="list">${o.top.map((x) => `<div class="row" style="cursor:default"><span>${esc(x.name)}</span><b>${x.qty}</b></div>`).join('')}</div>
      <h2>${t('recentExpTitle')}</h2>
      <div class="list">${V.expenses.slice(0, 6).map((e) => `<div class="row" style="cursor:default"><span>${esc(e.note)}<div class="meta">${fmtDate(e.date)}</div></span><b>${inr(e.amount)}</b></div>`).join('')}</div>`;
  }

  // ---------- sheets ----------
  function sheet(html, onClose) {
    closeSheet();
    const root = $('#sheetRoot');
    root.innerHTML = `<div class="scrim" id="scrim"><div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>${html}</div></div>`;
    $('#scrim').addEventListener('click', (e) => { if (e.target.id === 'scrim') closeSheet(); });
    root._onClose = onClose;
    document.body.style.overflow = 'hidden';
  }
  function closeSheet() {
    const root = $('#sheetRoot'); if (root._onClose) { try { root._onClose(); } catch (e) { /* ignore */ } root._onClose = null; }
    root.innerHTML = ''; document.body.style.overflow = ''; stopVoice(true); pending = null; clearInterval(undoTimer);
  }

  // ---------- voice ----------
  let rec = null, recStream = null, chunks = [], recTimer = null, sr = null, voiceMode = null;
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;

  function activeExamples() {
    if (CFG.examplesByLang && CFG.examplesByLang[lang]) return CFG.examplesByLang[lang];
    return CFG.examples || [];
  }

  function voiceSheet(prefill, autoSend) {
    const ex = activeExamples();
    sheet(`<div id="vBody">
      <div class="heard"><input id="vText" type="text" inputmode="text" autocomplete="off" placeholder="${esc(t('voicePlaceholder'))}" value="${esc(prefill || '')}" aria-label="${esc(t('voiceAria'))}"><button class="btn" id="vGo">${t('sendBtn')}</button></div>
      <div class="live" id="vLive"></div>
      <div id="vOut"></div>
      <div id="vSay"><div class="note" style="margin-top:12px">${t('micFallbackNote')}</div><div class="say">${ex.map((e) => `<button data-say="${esc(e)}">${esc(e)}</button>`).join('')}</div></div>
    </div>`);
    $('#vGo').onclick = () => send($('#vText').value);
    $('#vText').addEventListener('keydown', (e) => { if (e.key === 'Enter') send($('#vText').value); });
    document.querySelectorAll('[data-say]').forEach((b) => (b.onclick = () => { $('#vText').value = b.dataset.say; send(b.dataset.say); }));
    if (autoSend && prefill) send(prefill);
  }

  function setLive(msg) { const el = $('#vLive'); if (el) el.textContent = msg || ''; }
  function micState(on) { $('#mic').classList.toggle('rec', on); $('#micLabel').textContent = on ? t('listening') : t('mic'); }

  async function startVoice() {
    if (!$('#vText')) voiceSheet('');
    stopVoice(true);
    if (CFG.cloudVoice && navigator.mediaDevices && window.MediaRecorder) { if (await startCloud()) return; }
    if (SR) { startBrowser(); return; }
    setLive(t('noBrowserVoice'));
    const i = $('#vText'); if (i) i.focus();
  }
  async function startCloud() {
    try {
      recStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      chunks = []; const mt = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find((m) => MediaRecorder.isTypeSupported(m));
      rec = new MediaRecorder(recStream, mt ? { mimeType: mt } : undefined);
      rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      rec.onstop = async () => {
        micState(false); const type = rec.mimeType || 'audio/webm'; recStream.getTracks().forEach((x) => x.stop());
        const blob = new Blob(chunks, { type }); chunks = [];
        if (!blob.size || voiceMode === 'cancelled') return;
        setLive(t('understanding'));
        try {
          const r = await fetch(`/api/transcribe?lang=${lang}`, { method: 'POST', headers: { 'Content-Type': type, 'X-Lang': lang }, body: blob });
          const j = await r.json();
          if (!r.ok) throw Object.assign(new Error(j.error), { data: j });
          if (!j.transcript) { setLive(t('nothingHeard')); return; }
          $('#vText').value = j.transcript; send(j.transcript);
        } catch (e) {
          if (SR) { setLive(t('cloudFallback')); startBrowser(); } else setLive(e.message || t('voiceFailed'));
        }
      };
      voiceMode = 'cloud'; rec.start(); micState(true); setLive(t('speakNowEnd'));
      recTimer = setTimeout(() => { if (rec && rec.state === 'recording') rec.stop(); }, 14000);
      return true;
    } catch (e) {
      setLive(e && e.name === 'NotAllowedError' ? t('micDenied') : '');
      return false;
    }
  }
  function startBrowser() {
    try {
      sr = new SR(); sr.lang = hi() ? 'hi-IN' : 'en-IN'; sr.interimResults = true; sr.continuous = false; sr.maxAlternatives = 1;
      let finalText = '';
      sr.onstart = () => { voiceMode = 'browser'; micState(true); setLive(t('speakNow')); };
      sr.onresult = (e) => { let interim = ''; for (let i = e.resultIndex; i < e.results.length; i++) { const r = e.results[i]; if (r.isFinal) finalText += r[0].transcript; else interim += r[0].transcript; } const txt = (finalText + interim).trim(); const inp = $('#vText'); if (inp) inp.value = txt; setLive(txt ? '“' + txt + '”' : t('speakNow')); };
      sr.onerror = (e) => { micState(false); setLive(e.error === 'not-allowed' ? t('micDenied') : e.error === 'no-speech' ? t('nothingHeard') : t('voiceFailed')); };
      sr.onend = () => { micState(false); const txt = finalText.trim() || ($('#vText') ? $('#vText').value.trim() : ''); sr = null; if (txt && voiceMode === 'browser') send(txt); };
      sr.start();
    } catch (e) { micState(false); setLive(t('voiceStartErr')); }
  }
  function stopVoice(cancel) {
    clearTimeout(recTimer);
    if (cancel) voiceMode = 'cancelled';
    try { if (rec && rec.state === 'recording') rec.stop(); } catch (e) { /* ignore */ }
    try { if (sr) { sr.onend = null; sr.abort(); } } catch (e) { /* ignore */ }
    sr = null; if (recStream) recStream.getTracks().forEach((x) => x.stop()); micState(false);
  }
  function micTap() {
    if ($('#mic').classList.contains('rec')) {
      if (voiceMode === 'cloud' && rec && rec.state === 'recording') { voiceMode = 'cloud'; rec.stop(); return; }
      if (voiceMode === 'browser' && sr) { sr.stop(); return; }
      stopVoice(true); return;
    }
    voiceMode = null; startVoice();
  }

  // ---------- understanding what was said ----------
  async function send(text, extra) {
    text = String(text || '').trim(); if (!text) return;
    stopVoice(false); voiceMode = null;
    const out = $('#vOut'); const say = $('#vSay'); if (say) say.style.display = 'none';
    setLive(t('understanding'));
    const payload = { text, ...(extra || {}) };
    if (!payload.pending && pending && pending.actions && pending.actions.length) {
      payload.pending = pending.actions;
    }
    try {
      const r = await api('/command', payload);
      setLive(''); showResult(r, text, extra);
    } catch (e) { setLive(''); if (out) out.innerHTML = `<div class="warn">${esc(e.message)}</div>`; }
  }

  function showResult(r, text, extra) {
    const out = $('#vOut'); if (!out) return;
    if (r.kind === 'actions') {
      pending = { actions: r.cards.map((c) => c.action), cards: r.cards, heard: r.heard || text, editing: null };
      renderCards(r.notes);
    } else if (r.kind === 'answer') {
      const a = r.answer; const canSpeak = 'speechSynthesis' in window;
      out.innerHTML = `<div class="answer"><h3 style="margin:0 0 4px">${esc(a.title)}</h3><ul>${a.lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>${canSpeak ? `<button class="btn alt sm" id="speak">${t('listenBtn')}</button>` : ''}</div>
        <div class="bar"><button class="btn ghost" id="again">${t('askAnother')}</button><button class="btn" id="closeX">${t('okBtn')}</button></div>`;
      if (canSpeak) $('#speak').onclick = () => speak(a.speak);
      $('#again').onclick = () => { out.innerHTML = ''; $('#vText').value = ''; $('#vText').focus(); const s = $('#vSay'); if (s) s.style.display = ''; startVoice(); };
      $('#closeX').onclick = closeSheet;
    } else if (r.kind === 'ask') {
      const a = r.ask;
      out.innerHTML = `<div class="answer"><h3 style="margin:0 0 8px">${esc(a.question)}</h3>${a.options.length ? a.options.map((o, i) => `<button class="btn alt" style="width:100%;margin:5px 0;text-align:left" data-opt="${i}">${esc(o.label)}</button>`).join('') : `<ul>${(a.examples || []).map((e) => `<li>${esc(e)}</li>`).join('')}</ul>`}</div>`;
      a.options.forEach((o, i) => { out.querySelector(`[data-opt="${i}"]`).onclick = () => { if (o.say) { $('#vText').value = o.say; $('#vOut').innerHTML = ''; send(o.say); return; } const resolve = { ...(extra && extra.resolve || {}), [o.resolve.key]: o.resolve.id }; $('#vOut').innerHTML = ''; send(text, { resolve }); }; });
    } else {
      out.innerHTML = `<div class="answer"><b>${esc(r.message || t('didNotUnderstand'))}</b><ul>${(r.examples || []).map((e) => `<li><a href="#" data-say="${esc(e)}">${esc(e)}</a></li>`).join('')}</ul></div>`;
      out.querySelectorAll('[data-say]').forEach((a) => (a.onclick = (ev) => { ev.preventDefault(); $('#vText').value = a.dataset.say; send(a.dataset.say); }));
    }
  }

  function speak(txt) {
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(txt);
      const targetLang = hi() ? 'hi-IN' : 'en-IN';
      u.lang = targetLang;
      const rx = hi() ? /hi[-_]IN/i : /en[-_](IN|US|GB)/i;
      const v = speechSynthesis.getVoices().find((x) => rx.test(x.lang));
      if (v) u.voice = v;
      u.rate = 0.95;
      speechSynthesis.speak(u);
    } catch (e) { toast(t('ttsErr')); }
  }

  // ---------- confirmation cards ----------
  function renderCards(notes) {
    const out = $('#vOut'); const { cards, editing } = pending;
    const bad = cards.some((c) => c.card.missing.length);
    out.innerHTML = `<h2 style="margin:12px 0 0">${cards.length > 1 ? t('confirmMany')(cards.length) : t('confirmOne')}</h2>
      ${(notes || []).map((n) => `<div class="note">${esc(n)}</div>`).join('')}
      ${cards.map((c, i) => cardHtml(c, i, editing === i)).join('')}
      <div class="bar"><button class="btn ghost" id="cancel">${t('cancelBtn')}</button><button class="btn ok" id="confirm" ${bad ? 'disabled' : ''}>${cards.length > 1 ? t('confirmAllBtn') : t('confirmOneBtn')}</button></div>
      ${bad ? `<div class="note" style="text-align:center">${t('missingAmtHint')}</div>` : ''}`;
    $('#cancel').onclick = closeSheet; $('#confirm').onclick = confirmAll;
    out.querySelectorAll('[data-edit]').forEach((b) => (b.onclick = () => { pending.editing = pending.editing === Number(b.dataset.edit) ? null : Number(b.dataset.edit); renderCards(); }));
    out.querySelectorAll('[data-drop]').forEach((b) => (b.onclick = () => { const i = Number(b.dataset.drop); pending.cards.splice(i, 1); pending.actions.splice(i, 1); pending.editing = null; if (!pending.cards.length) closeSheet(); else renderCards(); }));
    out.querySelectorAll('[data-apply]').forEach((b) => (b.onclick = () => applyEdit(Number(b.dataset.apply))));
  }
  function cardHtml(c, i, editing) {
    const k = c.card;
    return `<div class="acard"><h3>${esc(k.title)}</h3><div class="big">${esc(k.text)}</div>
      <div class="kv">${k.rows.map((r) => `<span>${esc(r[0])}</span><span>${esc(r[1])}</span>`).join('')}</div>
      ${k.warnings.map((w) => `<div class="warn">${esc(w)}</div>`).join('')}
      ${editing ? editForm(c, i) : ''}
      <div class="acts"><button class="btn alt sm" data-edit="${i}">${editing ? t('closeEdit') : t('editBtn')}</button>${pending.cards.length > 1 ? `<button class="btn ghost sm" data-drop="${i}">${t('removeBtn')}</button>` : ''}</div></div>`;
  }
  function editForm(c, i) {
    const a = c.action; const dict = V.dictionary; const f = [];
    if (['udhaar', 'payment'].includes(a.type)) f.push(`<label>${t('customerLbl')}<select data-f="customerId">${a.newCustomerName && !a.customerId ? `<option value="" selected>${esc(a.newCustomerName)} ${t('newTag')}</option>` : ''}${dict.customers.map((x) => `<option value="${x.id}" ${x.id === a.customerId ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>`);
    if (['purchase', 'supplier_payment'].includes(a.type)) f.push(`<label>${t('supplierLbl')}<select data-f="supplierId">${dict.suppliers.map((x) => `<option value="${x.id}" ${x.id === a.supplierId ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>`);
    (a.items || []).forEach((it, j) => f.push(`<label>${esc(it.name)} (${t('qtyLbl')})<input type="number" inputmode="decimal" min="0" step="any" data-f="qty${j}" value="${it.qty}"></label>`));
    f.push(`<label>${t('amountLbl')}<input type="number" inputmode="numeric" min="0" data-f="amount" value="${a.amount || ''}" placeholder="${a.items && a.items.length ? t('ratePlaceholder') : ''}"></label>`);
    if (a.type === 'payment') f.push(`<label>${t('methodLbl')}<select data-f="mode"><option value="cash" ${a.mode !== 'upi' ? 'selected' : ''}>${t('legendCash')}</option><option value="upi" ${a.mode === 'upi' ? 'selected' : ''}>UPI</option></select></label>`);
    if (a.type === 'sale') f.push(`<label>${t('methodLbl')}<select data-f="mode">${[['cash', t('legendCash')], ['upi', 'UPI'], ['udhaar', t('legendCredit')]].map(([m, lbl]) => `<option value="${m}" ${a.mode === m ? 'selected' : ''}>${lbl}</option>`).join('')}</select></label>`);
    if (a.type === 'purchase') f.push(`<label>${t('dueLbl')}<input type="date" data-f="due" value="${a.due || ''}"></label>`);
    return `<div class="editgrid" data-form="${i}">${f.join('')}<button class="btn sm" data-apply="${i}">${t('saveEditBtn')}</button></div>`;
  }
  async function applyEdit(i) {
    const form = document.querySelector(`[data-form="${i}"]`); const a = { ...pending.actions[i], items: (pending.actions[i].items || []).map((x) => ({ ...x })) };
    form.querySelectorAll('[data-f]').forEach((el) => {
      const k = el.dataset.f; const v = el.value;
      if (k.startsWith('qty')) { a.items[Number(k.slice(3))].qty = Number(v) || 0; a.items[Number(k.slice(3))].assumed = false; a.items[Number(k.slice(3))].cartons = null; }
      else if (k === 'amount') a.amount = v ? Number(v) : null;
      else if (k === 'customerId') { if (v) { a.customerId = v; delete a.newCustomerName; } }
      else if (k === 'due') { if (v) { a.due = v; a.dueAssumed = false; } }
      else a[k] = v;
    });
    if (!form.querySelector('[data-f="amount"]').value && a.items.length) a.amount = null;
    try { const d = await api('/describe', { action: a }); pending.cards[i] = d; pending.actions[i] = d.action; pending.editing = null; renderCards(); } catch (e) { toast(e.message); }
  }

  let undoTimer = null;
  async function confirmAll() {
    const btn = $('#confirm'); btn.disabled = true;
    try {
      const r = await api('/confirm', { actions: pending.actions, heard: pending.heard });
      pending = null; const prevIds = new Set(V.attention.map((a) => a.id));
      V = r.view; freshIds = new Set(V.attention.filter((a) => !prevIds.has(a.id)).map((a) => a.id)); render();
      const goneN = r.goneCount;
      const out = $('#vOut');
      out.innerHTML = `<div class="done undo"><b>${t('savedTitle')}</b><ul>${r.lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>
        ${r.warn.map((w) => `<div class="warn">${esc(w)}</div>`).join('')}
        ${r.fresh.length ? `<div class="note" style="color:#7a3a00">${t('newAttention')} ${esc(r.fresh.map((f) => f.title).join(' · '))}</div>` : ''}
        ${goneN ? `<div class="note">${t('resolvedCount')(goneN)}</div>` : ''}
        <div class="acts"><button class="btn ghost sm" id="undoBtn">${t('undoBtn')} (<span id="uSec">10</span>)</button><button class="btn sm" id="doneBtn">${t('okBtn')}</button></div></div>`;
      $('#doneBtn').onclick = closeSheet;
      let sec = 10; clearInterval(undoTimer);
      undoTimer = setInterval(() => { sec--; const el = $('#uSec'); if (!el || sec <= 0) { clearInterval(undoTimer); const u = $('#undoBtn'); if (u) u.remove(); return; } el.textContent = sec; }, 1000);
      $('#undoBtn').onclick = async () => { clearInterval(undoTimer); try { const u = await api('/undo', { logId: r.logId }); V = u.view; render(); closeSheet(); toast(t('undoneToast')); } catch (e) { toast(e.message); } };
      const bt = $('#vText'); if (bt) bt.value = '';
    } catch (e) { btn.disabled = false; toast(e.message, 3500); }
  }

  // ---------- attention actions ----------
  function showMessage(title, msg, note, phone) {
    const waPhone = phone ? String(phone).replace(/\D/g, '') : '';
    const waUrl = `https://wa.me/${waPhone ? '91' + waPhone : ''}?text=${encodeURIComponent(msg)}`;
    const waBtn = `<a class="btn alt" style="display:inline-flex;align-items:center;justify-content:center;text-decoration:none;padding:12px 14px;white-space:nowrap" href="${waUrl}" target="_blank" rel="noopener">WhatsApp</a>`;
    sheet(`<h2 style="margin-top:4px">${esc(title)}</h2><div class="msg" id="msgBox">${esc(msg)}</div><div class="note">${esc(note)}</div>
      <div class="bar"><button class="btn ghost" id="mClose">${t('closeBtn')}</button>${waBtn}<button class="btn" id="mCopy">${t('copyBtn')}</button></div>`);
    $('#mClose').onclick = closeSheet;
    $('#mCopy').onclick = async () => { try { await navigator.clipboard.writeText(msg); toast(t('copiedToast')); } catch (e) { const r = document.createRange(); r.selectNodeContents($('#msgBox')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); toast(t('selectCopyToast')); } };
  }
  async function remind(customerId) {
    try { const r = await api('/remind', { customerId }); showMessage(t('remindTitle'), r.message, t('remindNote'), r.phone); } catch (e) { toast(e.message); }
  }
  function orderMsg(productId) {
    const p = V.products.find((x) => x.id === productId); if (!p) return;
    const qty = Math.max(p.reorder * 2 - p.stock, 6);
    const sup = V.suppliers.find((s) => s.name === p.supplier || s.id === p.supplier);
    const phone = sup ? sup.phone : '';
    showMessage(t('orderTitle'), t('orderMsg')(p.supplier || '', V.shop.name, p.name, qty), t('orderNote'), phone);
  }

  async function attAction(btn) {
    const act = btn.dataset.act; const id = btn.dataset.id; const item = V.attention.find((a) => a.id === id);
    const payload = item && item.actions[Number(btn.dataset.i)] ? item.actions[Number(btn.dataset.i)].payload : {};
    if (act === 'dismiss') { const el = btn.closest('.att'); if (el) el.classList.add('out'); const r = await api('/dismiss', { id }); setTimeout(() => { V = r.view; render(); }, 280); return; }
    if (act === 'remind') return remind(payload.customerId || btn.dataset.cid);
    if (act === 'order') return orderMsg(payload.productId);
    if (act === 'receive') { const c = V.customers.find((x) => x.id === (payload.customerId || btn.dataset.cid)); if (!c) return; voiceSheet(t('cmdReceive')(c.name, c.balance), true); return; }
    if (act === 'pay') { const s = V.suppliers.find((x) => x.id === payload.supplierId); voiceSheet(t('cmdPay')(s.name, payload.amount), true); return; }
    if (act === 'paysup') { const s = V.suppliers.find((x) => x.id === btn.dataset.sid); voiceSheet(t('cmdPay')(s.name, s.nextDue ? s.nextDue.amount : s.pending), true); return; }
    if (act === 'collect') {
      const picks = (payload || []).map((cid) => V.customers.find((c) => c.id === cid)).filter(Boolean);
      sheet(`<h2 style="margin-top:4px">${t('collectTitle')}</h2><p class="sub">${t('collectSub')}</p>${picks.map((c) => `<div class="card"><div class="nm"><b>${esc(c.name)}</b> <span class="amt">${inr(c.balance)}</span></div><div class="meta">${t('oldCreditDays')(c.oldestOpenDays)}</div><div class="acts"><button class="btn alt sm" data-rm="${esc(c.id)}">${t('remindBtn')}<span class="sim">${t('copyTag')}</span></button><button class="btn sm" data-rc="${esc(c.id)}">${t('payReceivedBtn')}</button></div></div>`).join('')}<div class="bar"><button class="btn ghost" id="mClose">${t('closeBtn')}</button></div>`);
      $('#mClose').onclick = closeSheet;
      document.querySelectorAll('[data-rm]').forEach((b) => (b.onclick = () => remind(b.dataset.rm)));
      document.querySelectorAll('[data-rc]').forEach((b) => (b.onclick = () => { const c = V.customers.find((x) => x.id === b.dataset.rc); voiceSheet(t('cmdReceive')(c.name, c.balance), true); }));
    }
  }

  function menu() {
    sheet(`<h2 style="margin-top:4px">${t('menuTitle')}</h2><div class="list menu">
      <button class="item" id="mBrief">${t('mBrief')}</button>
      <button class="item" id="mAbout">${t('mAbout')}</button>
      <button class="item" id="mReset">${t('mReset')}</button>
      <button class="item" id="mStory">${t('mStory')}</button></div>
      <div class="note">${CFG.cloudVoice ? t('cloudVoiceOn') : t('cloudVoiceOff')}</div>`);
    $('#mBrief').onclick = () => { voiceSheet(t('cmdBrief'), true); };
    $('#mReset').onclick = async () => { try { const r = await api('/reset', {}); V = r.view; render(); closeSheet(); toast(t('resetToast')); } catch (e) { toast(e.message); } };
    $('#mAbout').onclick = () => sheet(`<h2 style="margin-top:4px">${t('aboutTitle')}</h2><div class="answer">${t('aboutHtml')}</div><div class="bar"><button class="btn" id="mClose">${t('okBtn')}</button></div>`) || ($('#mClose').onclick = closeSheet);
    $('#mStory').onclick = (e) => { closeSheet(); navigateTo('landing', e.currentTarget); };
  }

  async function ensureData() {
    const [cfgRes, stRes] = await Promise.allSettled([api('/config'), api('/state')]);
    if (cfgRes.status === 'fulfilled') CFG = cfgRes.value;
    if (stRes.status === 'fulfilled') setView(stRes.value, true);
    else if (!V) $('#screen').innerHTML = `<div class="card">${t('connErr')}</div>`;
  }

  async function switchLang() {
    lang = lang === 'hi' ? 'en' : 'hi';
    try { localStorage.setItem('lang', lang); } catch (e) { /* ignore */ }
    render();
    if (route === 'app') {
      try {
        const [cfg, st] = await Promise.all([api('/config'), api('/state')]);
        CFG = cfg;
        setView(st, true);
      } catch (e) { /* offline or transient */ }
    }
  }

  function applyRoute(next) {
    route = next;
    const isApp = route === 'app';
    document.body.classList.toggle('mode-landing', !isApp);
    document.body.classList.toggle('mode-app', isApp);
    $('#landing').hidden = isApp;
    $('#app').hidden = !isApp;
    if (isApp) clearInterval(lpTimer);
    render();
    window.scrollTo(0, 0);
  }

  async function navigateTo(next, _sourceEl, skipPush) {
    if (route === next || transitioning) return;
    transitioning = true;
    const fromEl = route === 'landing' ? $('#landing') : $('#app');
    const toEl = next === 'landing' ? $('#landing') : $('#app');
    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (!skipPush) {
      const targetUrl = next === 'app' ? '/app' : '/';
      if (location.pathname !== targetUrl) history.pushState({ route: next }, '', targetUrl);
    }

    if (reduced) {
      applyRoute(next);
      if (next === 'app') await ensureData();
      transitioning = false;
      return;
    }

    fromEl.classList.add('view-leave');
    const dataPromise = next === 'app' ? ensureData() : Promise.resolve();
    await new Promise((r) => setTimeout(r, 200));
    await dataPromise;
    fromEl.classList.remove('view-leave');
    applyRoute(next);
    toEl.classList.add('view-enter');

    setTimeout(() => {
      toEl.classList.remove('view-enter');
      transitioning = false;
    }, 380);
  }

  // ---------- events ----------
  document.addEventListener('click', (e) => {
    const tb = e.target.closest('[data-tab]'); if (tb) { tab = tb.dataset.tab; render(); window.scrollTo(0, 0); return; }
    const tg = e.target.closest('[data-toggle]'); if (tg && !e.target.closest('button')) { const k = tg.dataset.toggle; open[k] = !open[k]; render(); return; }
    const ab = e.target.closest('[data-act]'); if (ab && !ab.closest('#sheetRoot .acard')) { attAction(ab).catch((er) => toast(er.message)); return; }
    if (e.target.id === 'moreAtt') { sheet(`<h2 style="margin-top:4px">${t('attention')}</h2>${V.attention.map(attentionCard).join('')}<div class="bar"><button class="btn" id="mClose">${t('closeBtn')}</button></div>`); $('#mClose').onclick = closeSheet; return; }
  });
  $('#mic').addEventListener('click', micTap);
  $('#langBtn').addEventListener('click', switchLang);
  $('#menuBtn').addEventListener('click', menu);
  $('#brandHome').addEventListener('click', (e) => navigateTo('landing', e.currentTarget));
  $('#brandHome').addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); navigateTo('landing', e.currentTarget); } });
  window.addEventListener('popstate', () => {
    const target = location.pathname === '/app' ? 'app' : 'landing';
    navigateTo(target, null, true);
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheet(); });

  async function boot() {
    applyRoute(route);
    if (route === 'app') await ensureData();
    else api('/config').then((c) => { CFG = c; }).catch(() => {});
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => { /* optional */ });
    if ('speechSynthesis' in window) speechSynthesis.getVoices();
  }
  boot();
})();
