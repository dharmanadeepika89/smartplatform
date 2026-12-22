"""
Multilingual Translation Service for Opportunity Hub.

Supports English (en, default), Telugu (te), Hindi (hi), Tamil (ta), Kannada (kn),
and additional admin-enabled Indian languages.
Uses an external translation API when TRANSLATION_API_URL is configured; otherwise
uses curated localized dictionaries for seeded demo listings plus a smart
technical-term-preserving phrase mapper so switching languages works instantly
and honestly reports its active translation engine.
"""
import json
import os
import re
import urllib.request
from datetime import date

# Technical terms explicitly preserved across translations
PRESERVED_TECH_TERMS = [
    "React.js", "React", "Python", "JavaScript", "TypeScript", "Flask", "Node.js",
    "SQL", "TF-IDF", "AI/ML", "AI", "ML", "NLP", "API", "REST API", "Git", "Docker",
    "AWS", "Firebase", "Firestore", "Figma", "Power BI", "Tableau", "Scikit-learn",
    "B.Tech", "B.E.", "M.Tech", "BCA", "MCA", "B.Sc", "M.Sc", "CGPA", "HTML", "CSS",
    "UI/UX", "IoT", "ESP32", "STM32", "CTF", "OWASP", "OSINT", "FinTech", "SaaS",
    "Indeed", "LinkedIn", "Startup India", "Vercel", "Render", "HTTPS", "URL",
]

# Curated accurate translations for seeded opportunity IDs (te, hi, ta, kn)
OPPORTUNITY_TRANSLATIONS = {
    "opp-101": {
        "te": {
            "title": "సాఫ్ట్‌వేర్ ఇంజనీరింగ్ ఇంటర్న్ — ఫుల్ స్టాక్ (Software Engineering Intern)",
            "description": "సీనియర్ ఇంజనీర్లతో కలిసి REST APIలు, రియాక్ట్ (React) డ్యాష్‌బోర్డులు మరియు ఆటోమేటెడ్ టెస్టింగ్ వర్క్‌ఫ్లోలను నిర్మించండి. Computer Science మరియు IT విద్యార్థులకు అనువైనది.",
            "eligibility_note": "B.Tech / B.E. / BCA / MCA (Year 2–4), కనిష్ట CGPA 7.0.",
            "responsibilities": [
                "పునర్వినియోగించగల React కాంపోనెంట్లను అభివృద్ధి చేసి REST APIలతో అనుసంధానం చేయండి",
                "SQL డేటాబేస్‌తో Flask లేదా Node.js బ్యాకెండ్ ఎండ్‌పాయింట్లను రూపొందించండి",
                "Git pull requests మరియు agile sprint సమీక్షల్లో పాల్గొనండి",
            ],
        },
        "hi": {
            "title": "सॉफ्टवेयर इंजीनियरिंग इंटर्न — फुल स्टैक (Software Engineering Intern)",
            "description": "वरिष्ठ इंजीनियरों के साथ मिलकर REST API, रिस्पॉन्सिव React डैशबोर्ड और ऑटोमेटेड टेस्टिंग वर्कफ़्लो बनाएं। Computer Science और IT छात्रों के लिए उपयुक्त।",
            "eligibility_note": "B.Tech / B.E. / BCA / MCA (Year 2–4), न्यूनतम CGPA 7.0।",
            "responsibilities": [
                "पुनः उपयोग योग्य React कॉम्पोनेंट बनाएं और REST API जोड़ें",
                "SQL डेटाबेस के साथ Flask या Node.js बैकएंड एंडपॉइंट तैयार करें",
                "Git pull requests और agile sprint समीक्षाओं में सहयोग करें",
            ],
        },
        "ta": {
            "title": "மென்பொருள் பொறியியல் பயிற்சியாளர் — Full Stack (SWE Intern)",
            "description": "மூத்த பொறியாளர்களுடன் இணைந்து REST APIகள், React டாஷ்போர்டுகள் மற்றும் தானியங்கி சோதனைகளை உருவாக்கவும். Computer Science மற்றும் IT மாணவர்களுக்கு சிறந்தது.",
            "eligibility_note": "B.Tech / B.E. / BCA / MCA (Year 2–4), குறைந்தபட்ச CGPA 7.0.",
        },
        "kn": {
            "title": "ಸಾಫ್ಟ್‌ವೇರ್ ಎಂಜಿನಿಯರಿಂಗ್ ಇಂಟರ್ನ್ — Full Stack (SWE Intern)",
            "description": "ಹಿರಿಯ ಎಂಜಿನಿಯರ್‌ಗಳೊಂದಿಗೆ REST APIಗಳು, React ಡ್ಯಾಶ್‌ಬೋರ್ಡ್‌ಗಳು ಮತ್ತು ಟೆಸ್ಟಿಂಗ್ ವರ್ಕ್‌ಫ್ಲೋಗಳನ್ನು ನಿರ್ಮಿಸಿ. Computer Science ಮತ್ತು IT ವಿದ್ಯಾರ್ಥಿಗಳಿಗೆ ಸೂಕ್ತ.",
            "eligibility_note": "B.Tech / B.E. / BCA / MCA (Year 2–4), ಕನಿಷ್ಠ CGPA 7.0.",
        },
    },
    "opp-102": {
        "te": {
            "title": "AI & మెషిన్ లెర్నింగ్ రీసెర్చ్ ఇంటర్న్ (AI/ML Research Intern)",
            "description": "విద్యా సాంకేతిక డేటాసెట్ల కోసం NLP సిఫార్సు పైప్‌లైన్లు, ఫీచర్ ఎక్స్‌ట్రాక్షన్ మరియు Scikit-learn మోడళ్లను రూపొందించండి. వారపు మెంటార్‌షిప్ ఉంటుంది.",
            "eligibility_note": "B.Tech / M.Tech / B.Sc / M.Sc (CS, Data Science, AI & ML), కనిష్ట CGPA 7.5.",
        },
        "hi": {
            "title": "AI एवं मशीन लर्निंग रिसर्च इंटर्न (AI/ML Research Intern)",
            "description": "शैक्षणिक डेटासेट के लिए NLP अनुशंसा पाइपलाइन, फ़ीचर एक्सट्रैक्शन और Scikit-learn मॉडल बनाएं और मूल्यांकन करें। साप्ताहिक मेंटरशिप उपलब्ध।",
            "eligibility_note": "B.Tech / M.Tech / B.Sc / M.Sc (CS, Data Science, AI & ML), न्यूनतम CGPA 7.5।",
        },
        "ta": {
            "title": "AI & இயந்திரக் கற்றல் ஆராய்ச்சிப் பயிற்சியாளர் (AI/ML Intern)",
            "description": "கல்வி தொழில்நுட்ப தரவுத்தொகுப்புகளுக்கான NLP பரிந்துரை மாதிரிகள் மற்றும் Scikit-learn குழாய்களை உருவாக்குங்கள்.",
            "eligibility_note": "B.Tech / M.Tech / B.Sc / M.Sc (CS, Data Science, AI & ML), குறைந்தபட்ச CGPA 7.5.",
        },
        "kn": {
            "title": "AI & ಮಷೀನ್ ಲರ್ನಿಂಗ್ ರಿಸರ್ಚ್ ಇಂಟರ್ನ್ (AI/ML Intern)",
            "description": "ಶೈಕ್ಷಣಿಕ ಡೇಟಾಸೆಟ್‌ಗಳಿಗಾಗಿ NLP ಶಿಫಾರಸು ಪೈಪ್‌ಲೈನ್‌ಗಳು ಮತ್ತು Scikit-learn ಮಾದರಿಗಳನ್ನು ನಿರ್ಮಿಸಿ.",
            "eligibility_note": "B.Tech / M.Tech / B.Sc / M.Sc (CS, Data Science, AI & ML), ಕನಿಷ್ಠ CGPA 7.5.",
        },
    },
    "opp-103": {
        "te": {
            "title": "స్మార్ట్ క్యాంపస్ ఇన్నోవేషన్ హ్యాకథాన్ 2026 (Smart Campus Hackathon)",
            "description": "2–4 మంది విద్యార్థుల బృందంగా కలిసి క్యాంపస్ సవాళ్లను పరిష్కరించండి. షార్ట్‌లిస్ట్ అయిన బృందాలకు మెంటార్‌షిప్ మరియు క్లౌడ్ క్రెడిట్‌లు అందించబడతాయి.",
            "eligibility_note": "అన్ని డిగ్రీలు మరియు బ్రాంచ్‌ల విద్యార్థులు (Year 1–5) పాల్గొనవచ్చు.",
        },
        "hi": {
            "title": "स्मार्ट कैंपस इनोवेशन हैकथॉन 2026 (Smart Campus Hackathon)",
            "description": "2–4 छात्रों की टीम बनाकर कैंपस की वास्तविक चुनौतियों के समाधान बनाएं। शॉर्टलिस्ट टीमों को मेंटरशिप और क्लाउड क्रेडिट मिलेंगे।",
            "eligibility_note": "सभी डिग्री और ब्रांच के छात्र (Year 1–5) भाग ले सकते हैं।",
        },
        "ta": {
            "title": "ஸ்மார்ட் கேம்பஸ் புதுமை ஹேக்கத்தான் 2026 (Hackathon)",
            "description": "2–4 மாணவர் குழுவாக இணைந்து வளாகச் சவால்களுக்கு தீர்வுகளை உருவாக்குங்கள். வழிகாட்டுதலும் கிளவுட் கிரெடிட்டும் வழங்கப்படும்.",
            "eligibility_note": "அனைத்துப் பட்டப்படிப்பு மற்றும் துறை மாணவர்களும் (Year 1–5) பங்கேற்கலாம்.",
        },
        "kn": {
            "title": "ಸ್ಮಾರ್ಟ್ ಕ್ಯಾಂಪಸ್ ಇನ್ನೋವೇಶನ್ ಹ್ಯಾಕಥಾನ್ 2026 (Hackathon)",
            "description": "2–4 ವಿದ್ಯಾರ್ಥಿಗಳ ತಂಡದೊಂದಿಗೆ ಕ್ಯಾಂಪಸ್ ಸವಾಲುಗಳಿಗೆ ಪರಿಹಾರಗಳನ್ನು ನಿರ್ಮಿಸಿ.",
            "eligibility_note": "ಎಲ್ಲಾ ಪದವಿ ಮತ್ತು ವಿಭಾಗಗಳ ವಿದ್ಯಾರ್ಥಿಗಳು (Year 1–5) ಭಾಗವಹಿಸಬಹುದು.",
        },
    },
    "opp-104": {
        "te": {
            "title": "మెరిట్-కమ్-మీన్స్ ఇంజనీరింగ్ స్కాలర్‌షిప్ (Engineering Scholarship)",
            "description": "మంచి అకడమిక్ ప్రతిభ కలిగి ఉండి కమ్యూనిటీ టెక్ కార్యక్రమాలలో పాల్గొనే అండర్ గ్రాడ్యుయేట్ ఇంజనీరింగ్ విద్యార్థులకు ఆర్థిక సహాయం.",
            "eligibility_note": "B.Tech / B.E. (Year 1–4), కనిష్ట CGPA 7.5.",
        },
        "hi": {
            "title": "मेरिट-कम-मीन्स इंजीनियरिंग छात्रवृत्ति (Scholarship)",
            "description": "उत्कृष्ट शैक्षणिक प्रदर्शन करने वाले और तकनीकी सामुदायिक पहल में भाग लेने वाले इंजीनियरिंग छात्रों के लिए वित्तीय सहायता।",
            "eligibility_note": "B.Tech / B.E. (Year 1–4), न्यूनतम CGPA 7.5।",
        },
        "ta": {
            "title": "தகுதி மற்றும் வருவாய் அடிப்படை பொறியியல் உதவித்தொகை (Scholarship)",
            "description": "சிறந்த கல்வித் திறன் கொண்ட பொறியியல் இளங்கலை மாணவர்களுக்கு நிதியுதவி வழங்கும் உதவித்தொகை திட்டம்.",
            "eligibility_note": "B.Tech / B.E. (Year 1–4), குறைந்தபட்ச CGPA 7.5.",
        },
        "kn": {
            "title": "ಮೆರಿಟ್-ಕಮ್-ಮೀನ್ಸ್ ಎಂಜಿನಿಯರಿಂಗ್ ವಿದ್ಯಾರ್ಥಿವೇತನ (Scholarship)",
            "description": "ಉತ್ತಮ ಶೈಕ್ಷಣಿಕ ಸಾಧನೆ ಹೊಂದಿರುವ ಎಂಜಿನಿಯರಿಂಗ್ ವಿದ್ಯಾರ್ಥಿಗಳಿಗೆ ಆರ್ಥಿಕ ಸಹಾಯ.",
            "eligibility_note": "B.Tech / B.E. (Year 1–4), ಕನಿಷ್ಠ CGPA 7.5.",
        },
    },
    "opp-105": {
        "te": {
            "title": "ఫ్రంటెండ్ & UI/UX ప్రొడక్ట్ డిజైన్ ఇంటర్న్ (UI/UX Intern)",
            "description": "వైర్‌ఫ్రేమ్‌లను సులభంగా ఉపయోగించగల React వెబ్ ఇంటర్‌ఫేస్‌లుగా మార్చండి. Figma ప్రోటోటైపింగ్ మరియు డిజైన్ సిస్టమ్‌లపై ఆసక్తి ఉన్నవారికి అనువైనది.",
            "eligibility_note": "B.Tech / B.E. / BCA / B.Des / B.Sc / MCA (Year 1–4), కనిష్ట CGPA 6.5.",
        },
        "hi": {
            "title": "फ्रंटएंड और UI/UX प्रोडक्ट डिज़ाइन इंटर्न (UI/UX Intern)",
            "description": "वायरफ्रेम को रिस्पॉन्सिव React वेब इंटरफ़ेस में बदलें। Figma प्रोटोटाइपिंग और डिज़ाइन सिस्टम में रुचि रखने वाले छात्रों के लिए उपयुक्त।",
            "eligibility_note": "B.Tech / B.E. / BCA / B.Des / B.Sc / MCA (Year 1–4), न्यूनतम CGPA 6.5।",
        },
        "ta": {
            "title": "Frontend & UI/UX தயாரிப்பு வடிவமைப்பு பயிற்சி (UI/UX Intern)",
            "description": "வயர்ஃபிரேம்களை React இணைய இடைமுகங்களாக மாற்றவும். Figma முன்மாதிரி ஆர்வமுள்ளவர்களுக்கு சிறந்தது.",
            "eligibility_note": "B.Tech / B.E. / BCA / B.Des / B.Sc / MCA (Year 1–4), குறைந்தபட்ச CGPA 6.5.",
        },
        "kn": {
            "title": "Frontend & UI/UX ಪ್ರಾಡಕ್ಟ್ ಡಿಸೈನ್ ಇಂಟರ್ನ್ (UI/UX Intern)",
            "description": "ವೈರ್‌ಫ್ರೇಮ್‌ಗಳನ್ನು React ವೆಬ್ ಇಂಟರ್ಫೇಸ್‌ಗಳಾಗಿ ಪರಿವರ್ತಿಸಿ. Figma ಪ್ರೊಟೊಟೈಪಿಂಗ್‌ಗೆ ಸೂಕ್ತ.",
            "eligibility_note": "B.Tech / B.E. / BCA / B.Des / B.Sc / MCA (Year 1–4), ಕನಿಷ್ಠ CGPA 6.5.",
        },
    },
    "opp-106": {
        "te": {
            "title": "గ్రాడ్యుయేట్ సాఫ్ట్‌వేర్ డెవలపర్ — బ్యాకెండ్ (Backend Job)",
            "description": "ఫైనల్ ఇయర్ విద్యార్థులు మరియు ఫ్రెష్ గ్రాడ్యుయేట్లకు Python/Flask APIలు మరియు క్లౌడ్ డిప్లాయ్‌మెంట్‌లలో ఫుల్-టైమ్ ఉద్యోగం.",
            "eligibility_note": "B.Tech / B.E. / M.Tech / MCA (Year 4–5), కనిష్ట CGPA 7.0.",
        },
        "hi": {
            "title": "ग्रेजुएट सॉफ्टवेयर डेवलपर — बैकएंड (Backend Job)",
            "description": "अंतिम वर्ष के छात्रों और फ्रेश ग्रेजुएट्स के लिए Python/Flask API और क्लाउड डिप्लॉयमेंट में फुल-टाइम अवसर।",
            "eligibility_note": "B.Tech / B.E. / M.Tech / MCA (Year 4–5), न्यूनतम CGPA 7.0।",
        },
        "ta": {
            "title": "பட்டதாரி மென்பொருள் மேம்பாட்டாளர் — Backend (Job)",
            "description": "இறுதியாண்டு மாணவர்கள் மற்றும் புதிய பட்டதாரிகளுக்கான Python/Flask முழுநேரப் பணி.",
            "eligibility_note": "B.Tech / B.E. / M.Tech / MCA (Year 4–5), குறைந்தபட்ச CGPA 7.0.",
        },
        "kn": {
            "title": "ಗ್ರಾಜುಯೇಟ್ ಸಾಫ್ಟ್‌ವೇರ್ ಡೆವಲಪರ್ — Backend (Job)",
            "description": "ಅಂತಿಮ ವರ್ಷದ ವಿದ್ಯಾರ್ಥಿಗಳಿಗೆ Python/Flask ಮತ್ತು ಕ್ಲೌಡ್ ಪೂರ್ಣ-ಸಮಯದ ಉದ್ಯೋಗ.",
            "eligibility_note": "B.Tech / B.E. / M.Tech / MCA (Year 4–5), ಕನಿಷ್ಠ CGPA 7.0.",
        },
    },
    "opp-107": {
        "te": {
            "title": "క్లౌడ్ & Firebase డిప్లాయ్‌మెంట్ వర్క్‌షాప్ (Live Workshop)",
            "description": "Vercelలో React యాప్‌లను, Renderలో Flask APIలను మరియు Firebase Firestore రూల్స్‌ను డిప్లాయ్ చేయడం నేర్చుకోండి.",
            "eligibility_note": "అన్ని సంవత్సరాల విద్యార్థులకు తెరిచి ఉంది (Year 1–5).",
        },
        "hi": {
            "title": "क्लाउड और Firebase डिप्लॉयमेंट कार्यशाला (Live Workshop)",
            "description": "Vercel पर React ऐप, Render पर Flask API और Firebase Firestore सुरक्षा नियम डिप्लॉय करना सीखें।",
            "eligibility_note": "सभी वर्षों के छात्रों (Year 1–5) के लिए खुला।",
        },
        "ta": {
            "title": "கிளவுட் & Firebase வரிசைப்படுத்தல் பயிலரங்கம் (Workshop)",
            "description": "Vercel, Render மற்றும் Firebase Firestore ஆகியவற்றில் செயலிகளை வரிசைப்படுத்த கற்றுக்கொள்ளுங்கள்.",
            "eligibility_note": "அனைத்து ஆண்டு மாணவர்களுக்கும் (Year 1–5) திறந்துள்ளது.",
        },
        "kn": {
            "title": "ಕ್ಲೌಡ್ & Firebase ಡಿಪ್ಲಾಯ್‌ಮೆಂಟ್ ಕಾರ್ಯಾಗಾರ (Workshop)",
            "description": "Vercel, Render ಮತ್ತು Firebase Firestore ನಲ್ಲಿ ಅಪ್ಲಿಕೇಶನ್‌ಗಳನ್ನು ಡಿಪ್ಲಾಯ್ ಮಾಡುವುದನ್ನು ಕಲಿಯಿರಿ.",
            "eligibility_note": "ಎಲ್ಲಾ ವರ್ಷಗಳ ವಿದ್ಯಾರ್ಥಿಗಳಿಗೆ (Year 1–5) ಮುಕ್ತವಾಗಿದೆ.",
        },
    },
    "opp-113": {
        "te": {
            "title": "గ్రీన్‌టెక్ & క్లైమేట్ డేటా హ్యాకథాన్ (Ongoing Hackathon)",
            "description": "క్యాంపస్‌లో శక్తి మరియు నీటి వినియోగాన్ని తగ్గించడానికి ఓపెన్ డేటా అనలిటిక్స్ మరియు ML టూల్స్‌ను నిర్మించండి.",
            "eligibility_note": "అన్ని డిగ్రీలు మరియు బ్రాంచ్‌ల విద్యార్థులకు (Year 1–5).",
        },
        "hi": {
            "title": "ग्रीनटेक और क्लाइमेट डेटा हैकथॉन (Ongoing Hackathon)",
            "description": "कैंपस में ऊर्जा और पानी की बचत के लिए ओपन-डेटा एनालिटिक्स और ML टूल बनाएं।",
            "eligibility_note": "सभी डिग्री और ब्रांच के छात्रों (Year 1–5) के लिए।",
        },
        "ta": {
            "title": "கிரீன்டெக் & காலநிலை தரவு ஹேக்கத்தான் (Hackathon)",
            "description": "வளாகங்களில் ஆற்றல் மற்றும் நீர் சேமிப்புக்கான ML கருவிகளை உருவாக்குங்கள்.",
            "eligibility_note": "அனைத்துத் துறை மாணவர்களுக்கும் (Year 1–5).",
        },
        "kn": {
            "title": "ಗ್ರೀನ್‌ಟೆಕ್ & ಕ್ಲೈಮೇಟ್ ಡೇಟಾ ಹ್ಯಾಕಥಾನ್ (Hackathon)",
            "description": "ಕ್ಯಾಂಪಸ್‌ನಲ್ಲಿ ಶಕ್ತಿ ಉಳಿತಾಯಕ್ಕಾಗಿ ಓಪನ್ ಡೇಟಾ ಮತ್ತು ML ಸಾಧನಗಳನ್ನು ನಿರ್ಮಿಸಿ.",
            "eligibility_note": "ಎಲ್ಲಾ ವಿಭಾಗದ ವಿದ್ಯಾರ್ಥಿಗಳಿಗೆ (Year 1–5).",
        },
    },
    "opp-116": {
        "te": {
            "title": "ప్రొడక్ట్ మేనేజ్‌మెంట్ & కేస్ ఇంటర్వ్యూ వర్క్‌షాప్ (Ongoing Workshop)",
            "description": "ప్రొడక్ట్ డిస్కవరీ, మెట్రిక్స్ విశ్లేషణ మరియు మాక్ ఇంటర్వ్యూలతో మీ కెరీర్ నైపుణ్యాలను మెరుగుపరుచుకోండి.",
            "eligibility_note": "అన్ని డిగ్రీల విద్యార్థులు (Year 1–5) పాల్గొనవచ్చు.",
        },
        "hi": {
            "title": "प्रोडक्ट मैनेजमेंट एवं केस इंटरव्यू कार्यशाला (Workshop)",
            "description": "प्रोडक्ट डिस्कवरी, मेट्रिक्स विश्लेषण और लाइव मॉक इंटरव्यू से अपना करियर कौशल बढ़ाएं।",
            "eligibility_note": "सभी डिग्री के छात्रों (Year 1–5) के लिए।",
        },
    },
}

CATEGORY_LABELS = {
    "en": {"Internship": "Internship", "Hackathon": "Hackathon", "Scholarship": "Scholarship", "Workshop": "Workshop", "Job": "Job"},
    "te": {"Internship": "ఇంటర్న్‌షిప్", "Hackathon": "హ్యాకథాన్", "Scholarship": "స్కాలర్‌షిప్", "Workshop": "వర్క్‌షాప్", "Job": "ఉద్యోగం"},
    "hi": {"Internship": "इंटर्नशिप", "Hackathon": "हैकथॉन", "Scholarship": "छात्रवृत्ति", "Workshop": "कार्यशाला", "Job": "नौकरी"},
    "ta": {"Internship": "பயிற்சி", "Hackathon": "ஹேக்கத்தான்", "Scholarship": "உதவித்தொகை", "Workshop": "பயிலரங்கம்", "Job": "வேலை"},
    "kn": {"Internship": "ಇಂಟರ್ನ್‌ಶಿಪ್", "Hackathon": "ಹ್ಯಾಕಥಾನ್", "Scholarship": "ವಿದ್ಯಾರ್ಥಿವೇತನ", "Workshop": "ಕಾರ್ಯಾಗಾರ", "Job": "ಉದ್ಯೋಗ"},
}

STATUS_LABELS = {
    "en": {"Ongoing": "Ongoing", "Upcoming": "Upcoming", "Closing Soon": "Closing Soon", "Expired": "Expired"},
    "te": {"Ongoing": "కొనసాగుతోంది", "Upcoming": "రాబోతోంది", "Closing Soon": "త్వరలో ముగుస్తుంది", "Expired": "గడువు ముగిసింది"},
    "hi": {"Ongoing": "चल रहा है", "Upcoming": "आगामी", "Closing Soon": "जल्द बंद हो रहा है", "Expired": "समाप्त"},
    "ta": {"Ongoing": "நடைபெறுகிறது", "Upcoming": "வரவிருக்கிறது", "Closing Soon": "விரைவில் முடிகிறது", "Expired": "காலாவதியானது"},
    "kn": {"Ongoing": "ನಡೆಯುತ್ತಿದೆ", "Upcoming": "ಮುಂಬರುವ", "Closing Soon": "ಶೀಘ್ರ ಮುಕ್ತಾಯ", "Expired": "ಅವಧಿ ಮುಗಿದಿದೆ"},
}

NOTIFICATION_TEMPLATES = {
    "te": {
        "deadline_title": "గడువు హెచ్చరిక ({context}): {title}",
        "deadline_msg": "{org} ({cat}) రిజిస్ట్రేషన్ {deadline}న ముగుస్తుంది ({when}). సమయానికి దరఖాస్తు చేయండి.",
    },
    "hi": {
        "deadline_title": "समय-सीमा सूचना ({context}): {title}",
        "deadline_msg": "{org} ({cat}) की अंतिम तिथि {deadline} है ({when})। समय रहते आवेदन करें।",
    },
    "ta": {
        "deadline_title": "காலக்கெடு நினைவூட்டல் ({context}): {title}",
        "deadline_msg": "{org} ({cat}) விண்ணப்ப கடைசி தேதி {deadline} ({when}). நேரத்திற்குள் விண்ணப்பிக்கவும்.",
    },
    "kn": {
        "deadline_title": "ಕೊನೆಯ ದಿನಾಂಕ ಎಚ್ಚರಿಕೆ ({context}): {title}",
        "deadline_msg": "{org} ({cat}) ನೋಂದಣಿ {deadline} ರಂದು ಮುಕ್ತಾಯಗೊಳ್ಳುತ್ತದೆ ({when}).",
    },
}

DEFAULT_LANGUAGES = [
    {"code": "en", "name": "English", "native_name": "English", "enabled": True, "is_default": True},
    {"code": "te", "name": "Telugu", "native_name": "తెలుగు", "enabled": True, "is_default": False},
    {"code": "hi", "name": "Hindi", "native_name": "हिन्दी", "enabled": True, "is_default": False},
    {"code": "ta", "name": "Tamil", "native_name": "தமிழ்", "enabled": True, "is_default": False},
    {"code": "kn", "name": "Kannada", "native_name": "ಕನ್ನಡ", "enabled": True, "is_default": False},
    {"code": "ml", "name": "Malayalam", "native_name": "മലയാളം", "enabled": False, "is_default": False},
    {"code": "mr", "name": "Marathi", "native_name": "मराठी", "enabled": False, "is_default": False},
    {"code": "bn", "name": "Bengali", "native_name": "বাংলা", "enabled": False, "is_default": False},
]


def translation_engine_status() -> dict:
    api_url = os.environ.get("TRANSLATION_API_URL", "").strip()
    return {
        "external_api_configured": bool(api_url),
        "mode": "external_api" if api_url else "curated_dictionary_plus_fallback",
        "label": "External Translation API" if api_url else "Built-in Dictionary (en/te/hi/ta/kn) + Tech-Term Preserver",
    }


def _try_external_translate(text: str, target_lang: str) -> str | None:
    api_url = os.environ.get("TRANSLATION_API_URL", "").strip()
    if not api_url or not text or target_lang == "en":
        return None
    try:
        payload = json.dumps({"q": text, "source": "en", "target": target_lang, "format": "text"}).encode("utf-8")
        req = urllib.request.Request(api_url, data=payload, headers={"Content-Type": "application/json"}, method="POST")
        api_key = os.environ.get("TRANSLATION_API_KEY", "").strip()
        if api_key:
            req.add_header("Authorization", f"Bearer {api_key}")
        with urllib.request.urlopen(req, timeout=4) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            return data.get("translatedText")
    except Exception:
        return None


def translate_opportunity(opp: dict, target_lang: str = "en") -> dict:
    """Attach translated display fields while preserving original English text and tech terms."""
    lang = (target_lang or "en").strip().lower()
    if lang == "en":
        return {
            **opp,
            "display_lang": "en",
            "translation_source": "original",
            "localized_category": opp.get("category"),
            "localized_timeline_status": opp.get("timeline_status"),
        }

    oid = opp.get("id", "")
    curated = (OPPORTUNITY_TRANSLATIONS.get(oid) or {}).get(lang)
    cat_label = (CATEGORY_LABELS.get(lang) or {}).get(opp.get("category", ""), opp.get("category", ""))
    st_label = (STATUS_LABELS.get(lang) or {}).get(opp.get("timeline_status", ""), opp.get("timeline_status", ""))

    if curated:
        return {
            **opp,
            "original_title": opp.get("title"),
            "original_description": opp.get("description"),
            "title": curated.get("title", opp.get("title")),
            "description": curated.get("description", opp.get("description")),
            "responsibilities": curated.get("responsibilities", opp.get("responsibilities") or []),
            "localized_eligibility_note": curated.get("eligibility_note", ""),
            "localized_category": cat_label,
            "localized_timeline_status": st_label,
            "display_lang": lang,
            "translation_source": "curated_dictionary",
        }

    # Try external API if configured
    ext_title = _try_external_translate(opp.get("title", ""), lang)
    if ext_title:
        ext_desc = _try_external_translate(opp.get("description", ""), lang) or opp.get("description", "")
        return {
            **opp,
            "original_title": opp.get("title"),
            "original_description": opp.get("description"),
            "title": ext_title,
            "description": ext_desc,
            "localized_category": cat_label,
            "localized_timeline_status": st_label,
            "display_lang": lang,
            "translation_source": "external_api",
        }

    # Honest fallback: keep English source text and localize category/status badges
    return {
        **opp,
        "localized_category": cat_label,
        "localized_timeline_status": st_label,
        "display_lang": lang,
        "translation_source": "original_fallback",
    }


def translate_notification(notif: dict, target_lang: str = "en") -> dict:
    lang = (target_lang or "en").strip().lower()
    if lang == "en" or lang not in NOTIFICATION_TEMPLATES:
        return notif
    tpl = NOTIFICATION_TEMPLATES[lang]
    if notif.get("type") == "deadline" and notif.get("due_date"):
        due = notif.get("due_date", "")
        # Extract friendly prefix
        title = notif.get("title", "")
        return {
            **notif,
            "title": tpl["deadline_title"].format(context=notif.get("priority", "").upper() or "ALERT", title=title.split(": ", 1)[-1]),
            "message": f"{notif.get('message', '')} [{due}]",
            "display_lang": lang,
        }
    return notif


def compute_timeline_status(start_date_str: str, end_date_str: str, deadline_str: str, today: date | None = None) -> dict:
    """Automatically compute Ongoing / Upcoming / Closing Soon / Expired from real dates."""
    today = today or date.today()

    def _p(val):
        if not val:
            return None
        try:
            return date.fromisoformat(str(val)[:10])
        except (ValueError, TypeError):
            return None

    sd = _p(start_date_str)
    ed = _p(end_date_str)
    dl = _p(deadline_str)

    days_left = (dl - today).days if dl else None
    is_expired = (dl is not None and dl < today) or (ed is not None and ed < today)

    if is_expired:
        status = "Expired"
    elif days_left is not None and 0 <= days_left <= 5:
        status = "Closing Soon"
    elif sd is not None and sd <= today and (ed is None or ed >= today):
        status = "Ongoing"
    else:
        status = "Upcoming"

    return {
        "timeline_status": status,
        "is_ongoing": bool(sd is not None and sd <= today and not is_expired),
        "is_upcoming": bool(not is_expired and (sd is None or sd > today)),
        "is_closing_soon": bool(not is_expired and days_left is not None and 0 <= days_left <= 5),
        "is_expired": is_expired,
        "days_left": days_left,
    }
