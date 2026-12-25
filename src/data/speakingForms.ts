import { ExamFormId, SpeakingPhotoOption, SpeakingTaskItem } from '../types';
import { SCENE_IMAGES } from './questionMedia';
import {
  WELLBEING_PHOTO_OPTIONS_SET_A,
  WORKSTYLE_PHOTO_OPTIONS_SET_B,
} from './speakingTasks';

export interface SpeakingFormPack {
  formId: ExamFormId;
  themeLabel: string;
  tasks: SpeakingTaskItem[];
}

const PHOTO_SET_C: SpeakingPhotoOption[] = [
  {
    id: 'hybrid-booth',
    title: 'Using quiet video-call booths',
    caption: 'Private glass booth for remote client calls and focused meetings',
    imageUrl: SCENE_IMAGES.hybrid,
    alt: 'Professional speaking on a video call inside a quiet glass booth',
  },
  {
    id: 'home-desk',
    title: 'Working from a home office',
    caption: 'Quiet sunlit home workspace for deep individual tasks',
    imageUrl: SCENE_IMAGES.homeOffice,
    alt: 'Adult professional working on a laptop at a sunlit home desk',
  },
  {
    id: 'team-table',
    title: 'Collaborating in person around a table',
    caption: 'Small product team discussing plans together in an office',
    imageUrl: SCENE_IMAGES.office,
    alt: 'Colleagues collaborating around a wooden conference table',
  },
  {
    id: 'seminar-workshop',
    title: 'Attending live technical workshops',
    caption: 'Structured in-person group seminar led by a specialist',
    imageUrl: SCENE_IMAGES.seminar,
    alt: 'Presenter speaking to a group of professionals taking notes',
  },
];

const PHOTO_SET_D: SpeakingPhotoOption[] = [
  {
    id: 'warehouse-ops',
    title: 'On-site warehouse coordination',
    caption: 'Two logistics coordinators checking inventory and shipments',
    imageUrl: SCENE_IMAGES.warehouse,
    alt: 'Supply-chain coordinators reviewing boxes and a tablet in a warehouse',
  },
  {
    id: 'office-review',
    title: 'Quarterly review meeting',
    caption: 'Team members reviewing financial and project reports together',
    imageUrl: SCENE_IMAGES.office,
    alt: 'Four colleagues reviewing notebooks and laptops at a conference table',
  },
  {
    id: 'commute-transit',
    title: 'Flexible commute & transit access',
    caption: 'Employees arriving via public transit and bicycles outside rush hour',
    imageUrl: SCENE_IMAGES.commute,
    alt: 'Commuters walking outside a modern glass transit station',
  },
  {
    id: 'outdoor-lunch',
    title: 'Midday outdoor team breaks',
    caption: 'Colleagues taking a refreshing walk in a sunny city park',
    imageUrl: SCENE_IMAGES.parkLunch,
    alt: 'Two colleagues walking and chatting outdoors in a sunny park',
  },
];

const PHOTO_SET_E: SpeakingPhotoOption[] = [
  {
    id: 'live-seminar',
    title: 'In-person training seminars',
    caption: 'Interactive classroom learning with live Q&A and peer discussion',
    imageUrl: SCENE_IMAGES.seminar,
    alt: 'Presenter speaking to adult learners in a seminar room',
  },
  {
    id: 'park-green',
    title: 'Green outdoor community spaces',
    caption: 'Walkable city parks supporting wellbeing and low-carbon lifestyles',
    imageUrl: SCENE_IMAGES.parkLunch,
    alt: 'Colleagues walking in a sunny green city park',
  },
  {
    id: 'cafe-networking',
    title: 'Informal cafe networking',
    caption: 'Relaxed coffee-shop conversations between partners and clients',
    imageUrl: SCENE_IMAGES.cafe,
    alt: 'Coffee shop counter with barista handing a warm latte to a customer',
  },
  {
    id: 'transit-hub',
    title: 'Sustainable public transit hubs',
    caption: 'Modern bike and rail stations reducing urban car congestion',
    imageUrl: SCENE_IMAGES.commute,
    alt: 'Commuters unlocking bicycles outside a modern glass transit station',
  },
];

interface RawTenSpec {
  formCode: string;
  formId: ExamFormId;
  themeLabel: string;
  voice1: 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';
  voice2: 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';
  photoSet: SpeakingPhotoOption[];
  singlePhoto: SpeakingPhotoOption;
  q1Warmup: string;
  q2ReadAloud: string;
  q3Everyday: string;
  q4PicturePrompt: string;
  q5VoicemailSpeaker: string;
  q5VoicemailScript: string;
  q5VoicemailPrompt: string;
  q5VoicemailBullets: string[];
  q6ProblemPrompt: string;
  q7PhotoBrief: string;
  q7PhotoBullets: string[];
  q8FollowUp: string;
  q9CounterArg: string;
  q10Executive: string;
}

function buildTenTaskForm(spec: RawTenSpec): SpeakingFormPack {
  const p = spec.formCode;
  const tasks: SpeakingTaskItem[] = [
    {
      id: `${p}-sp-01`,
      assetId: `SP-${p.toUpperCase()}-01`,
      part: 1,
      partLabel: 'Câu 1 · Warm-up Interview',
      itemNumber: 1,
      diagnosticLevel: 'Pre-A1 → A1',
      assessed: true,
      prompt: spec.q1Warmup,
      audioScript: spec.q1Warmup,
      audioVoice: spec.voice1,
      audioStyle: 'Warm, slow, friendly speaking examiner',
      audioSpeakerLabel: 'Examiner Audio',
      prepSeconds: 5,
      responseSeconds: 25,
      expectedEvidence: 'Clear basic personal or routine information in simple sentences.',
      assessorFocus: 'Basic intelligibility, simple present tense, everyday vocabulary.',
    },
    {
      id: `${p}-sp-02`,
      assetId: `SP-${p.toUpperCase()}-02`,
      part: 1,
      partLabel: 'Câu 2 · Read Aloud (Pronunciation)',
      itemNumber: 2,
      diagnosticLevel: 'A1 → A1+',
      assessed: true,
      prompt: `Read the following short announcement aloud clearly and naturally:\n"${spec.q2ReadAloud}"`,
      instructions: [
        'Đọc to, rõ ràng câu thông báo ở trên với nhịp điệu tự nhiên.',
        'Chú ý âm cuối (ending sounds), trọng âm từ và ngắt nghỉ dấu câu.',
      ],
      prepSeconds: 10,
      responseSeconds: 25,
      expectedEvidence: 'Accurate phoneme articulation, word stress, phrasing, and natural rhythm.',
      assessorFocus: 'Pronunciation clarity, word stress, consonant endings, natural intonation.',
    },
    {
      id: `${p}-sp-03`,
      assetId: `SP-${p.toUpperCase()}-03`,
      part: 1,
      partLabel: 'Câu 3 · Everyday Preference',
      itemNumber: 3,
      diagnosticLevel: 'A1+ → A2',
      assessed: true,
      prompt: spec.q3Everyday,
      audioScript: spec.q3Everyday,
      audioVoice: spec.voice1,
      audioStyle: 'Clear, encouraging international speaking examiner',
      audioSpeakerLabel: 'Examiner Audio',
      prepSeconds: 5,
      responseSeconds: 30,
      expectedEvidence: 'States a clear preference with 1–2 simple reasons using because/so.',
      assessorFocus: 'Everyday lexical range, basic connectors, simple past/present control.',
    },
    {
      id: `${p}-sp-04`,
      assetId: `SP-${p.toUpperCase()}-04`,
      part: 2,
      partLabel: 'Câu 4 · Picture Description',
      itemNumber: 4,
      diagnosticLevel: 'A2 → A2+',
      assessed: true,
      prompt: spec.q4PicturePrompt,
      audioScript: spec.q4PicturePrompt,
      audioVoice: spec.voice1,
      audioStyle: 'Clear, natural Cambridge-style speaking examiner giving a picture task',
      audioSpeakerLabel: 'Examiner Audio',
      instructions: [
        'Mô tả những gì bạn nhìn thấy trong bức ảnh (ai, ở đâu, đang làm gì).',
        'Nêu 1 nhận xét ngắn về không khí hoặc sự tiện lợi của môi trường này.',
      ],
      photoOptions: [spec.singlePhoto],
      prepSeconds: 15,
      responseSeconds: 35,
      expectedEvidence: 'Describes people, actions (present continuous), and setting clearly.',
      assessorFocus: 'Descriptive vocabulary, present continuous, spatial expressions.',
    },
    {
      id: `${p}-sp-05`,
      assetId: `SP-${p.toUpperCase()}-05`,
      part: 2,
      partLabel: 'Câu 5 · Integrated Voice Message',
      itemNumber: 5,
      diagnosticLevel: 'A2+ → B1',
      assessed: true,
      prompt: spec.q5VoicemailPrompt,
      instructions: spec.q5VoicemailBullets,
      audioScript: spec.q5VoicemailScript,
      audioVoice: spec.voice2,
      audioStyle: 'Natural workplace colleague leaving a realistic voice message',
      audioSpeakerLabel: spec.q5VoicemailSpeaker,
      prepSeconds: 15,
      responseSeconds: 40,
      expectedEvidence: 'Leaves a polite, structured voicemail addressing all required points.',
      assessorFocus: 'Task completion, polite workplace register, functional phrasing.',
    },
    {
      id: `${p}-sp-06`,
      assetId: `SP-${p.toUpperCase()}-06`,
      part: 2,
      partLabel: 'Câu 6 · Workplace Problem-Solving',
      itemNumber: 6,
      diagnosticLevel: 'B1 → B1+',
      assessed: true,
      prompt: spec.q6ProblemPrompt,
      audioScript: spec.q6ProblemPrompt,
      audioVoice: spec.voice1,
      audioStyle: 'Clear, natural professional examiner',
      audioSpeakerLabel: 'Examiner Scenario Audio',
      prepSeconds: 15,
      responseSeconds: 45,
      expectedEvidence: 'Explains a logical 2–3 step plan with clear sequencing and reasons.',
      assessorFocus: 'Discourse markers (first, then, however), modals of advice, coherence.',
    },
    {
      id: `${p}-sp-07`,
      assetId: `SP-${p.toUpperCase()}-07`,
      part: 3,
      partLabel: 'Câu 7 · Photo-Based Comparison & Recommendation',
      itemNumber: 7,
      diagnosticLevel: 'B1+ → B2',
      assessed: true,
      prompt: spec.q7PhotoBrief,
      instructions: spec.q7PhotoBullets,
      audioScript: spec.q7PhotoBrief,
      audioVoice: spec.voice1,
      audioStyle: 'Articulate international speaking examiner giving Part 3 brief',
      audioSpeakerLabel: 'Examiner Instructions Audio',
      photoOptions: spec.photoSet,
      requirePhotoSelectionCount: 2,
      prepSeconds: 30,
      responseSeconds: 60,
      expectedEvidence: 'Compares two selected visual options, weighs pros/cons, and recommends one.',
      assessorFocus: 'Extended discourse, comparative structures, lexical variety, fluency.',
    },
    {
      id: `${p}-sp-08`,
      assetId: `SP-${p.toUpperCase()}-08`,
      part: 4,
      partLabel: 'Câu 8 · Adaptive Follow-up Discussion',
      itemNumber: 8,
      diagnosticLevel: 'B2 → B2+',
      assessed: true,
      prompt: spec.q8FollowUp,
      audioScript: spec.q8FollowUp,
      audioVoice: spec.voice1,
      audioStyle: 'Engaged senior speaking examiner asking a follow-up question',
      audioSpeakerLabel: 'Examiner Follow-up Audio',
      prepSeconds: 0,
      responseSeconds: 40,
      expectedEvidence: 'Generalises with concrete examples and explains practical limitations.',
      assessorFocus: 'Spontaneous fluency, qualification, complex clauses, workplace precision.',
      showSelectedPhotosContext: true,
      isDynamicFollowUp: true,
    },
    {
      id: `${p}-sp-09`,
      assetId: `SP-${p.toUpperCase()}-09`,
      part: 4,
      partLabel: 'Câu 9 · Counter-Argument & Mini-Debate',
      itemNumber: 9,
      diagnosticLevel: 'B2+ → C1',
      assessed: true,
      prompt: spec.q9CounterArg,
      audioScript: spec.q9CounterArg,
      audioVoice: spec.voice2,
      audioStyle: 'Thoughtful senior examiner presenting a polite counter-viewpoint',
      audioSpeakerLabel: 'Examiner Debate Audio',
      prepSeconds: 0,
      responseSeconds: 45,
      expectedEvidence: 'Acknowledges opposing perspective, hedges gracefully, and defends a position.',
      assessorFocus: 'Counter-argument handling, hedging, register control, idiomatic lexis.',
      showSelectedPhotosContext: true,
      isDynamicFollowUp: true,
    },
    {
      id: `${p}-sp-10`,
      assetId: `SP-${p.toUpperCase()}-10`,
      part: 4,
      partLabel: 'Câu 10 · Strategic Evaluation (C1 Ceiling)',
      itemNumber: 10,
      diagnosticLevel: 'C1 Confirmation',
      assessed: true,
      prompt: spec.q10Executive,
      audioScript: spec.q10Executive,
      audioVoice: spec.voice2,
      audioStyle: 'Crisp, authoritative executive speaking examiner',
      audioSpeakerLabel: 'Examiner Final Question Audio',
      prepSeconds: 15,
      responseSeconds: 50,
      expectedEvidence: 'Synthesizes competing criteria, evaluates long-term trade-offs with precision.',
      assessorFocus: 'Abstraction, nuanced stance, C1 lexical precision, effortless cohesion.',
    },
  ];

  return {
    formId: spec.formId,
    themeLabel: spec.themeLabel,
    tasks,
  };
}

export const SPEAKING_FORM_PACKS: Record<ExamFormId, SpeakingFormPack> = {
  'Form A': buildTenTaskForm({
    formCode: 'fa',
    formId: 'Form A',
    themeLabel: 'Corporate Operations, Workplace & Commuting',
    voice1: 'Kore',
    voice2: 'Charon',
    photoSet: WELLBEING_PHOTO_OPTIONS_SET_A,
    singlePhoto: WELLBEING_PHOTO_OPTIONS_SET_A[0],
    q1Warmup: 'Hello! To start, please tell me your name, what you do, and what time you usually start your day.',
    q2ReadAloud: 'Good morning everyone. Please remember that today’s project briefing has moved to Conference Room 4B at ten thirty.',
    q3Everyday: 'How do you usually travel to work or school, and do you like that way of travelling? Why?',
    q4PicturePrompt: 'Look at this photo of morning commuters outside a transit station. Describe what you see and say whether you prefer travelling early or later in the day.',
    q5VoicemailSpeaker: 'Incoming Voicemail — Minh (Operations Coordinator)',
    q5VoicemailScript: 'Hi there, this is Minh from Operations. Our guest speaker’s flight is delayed by one hour, so we need to push the afternoon workshop from 2:00 to 3:00 PM. Could you leave me a quick voice message confirming if Room A is still free at 3:00 and whether we should move the coffee break earlier?',
    q5VoicemailPrompt: 'Listen to Minh’s voicemail and leave a clear reply confirming the room and suggesting what to do about the coffee break.',
    q5VoicemailBullets: [
      'Xác nhận đã nhận thông tin đổi giờ sang 3:00 PM.',
      'Đề xuất phương án hợp lý cho giờ nghỉ giải lao (coffee break).',
      'Hỏi hoặc nhắc 1 bước tiếp theo để thông báo cho người tham dự.',
    ],
    q6ProblemPrompt: 'Imagine you promised to send an important report to a client by 5:00 PM today, but a colleague has not sent you the final sales numbers yet. What would you do step by step?',
    q7PhotoBrief: 'A company wants to improve daily employee satisfaction. Choose TWO of the four photos below. Compare how each option helps staff, discuss one limitation, and recommend the better choice.',
    q7PhotoBullets: [
      'Chọn 2 trong 4 ảnh bên dưới (30 giây chuẩn bị · 60 giây nói).',
      'So sánh lợi ích và hạn chế của từng phương án rồi chốt đề xuất.',
    ],
    q8FollowUp: 'Can a single workplace wellbeing policy work equally well for both office teams and front-line operations staff? Why or why not?',
    q9CounterArg: 'Some managers argue that offering too many flexible perks reduces urgency around strict business deadlines. How would you respond to that concern?',
    q10Executive: 'How should an organization measure whether a workplace culture initiative produces genuine long-term productivity rather than short-term morale boosts?',
  }),

  'Form B': buildTenTaskForm({
    formCode: 'fb',
    formId: 'Form B',
    themeLabel: 'Hospitality, Healthcare & Customer Experience',
    voice1: 'Zephyr',
    voice2: 'Puck',
    photoSet: WORKSTYLE_PHOTO_OPTIONS_SET_B,
    singlePhoto: WELLBEING_PHOTO_OPTIONS_SET_A[3],
    q1Warmup: 'Welcome! Could you briefly introduce yourself and tell me about a place in your city where you enjoy relaxing after work?',
    q2ReadAloud: 'Thank you for visiting Riverside Hotel. Breakfast is served on the second floor from six thirty until ten o’clock every morning.',
    q3Everyday: 'Do you prefer eating at home or going to a restaurant with colleagues or friends? Why?',
    q4PicturePrompt: 'Look at this photo of a busy coffee shop counter. Describe the people and the setting, and explain what makes customer service feel welcoming to you.',
    q5VoicemailSpeaker: 'Incoming Voicemail — Sarah (Client Relations)',
    q5VoicemailScript: 'Hello, this is Sarah calling about the VIP client dinner on Thursday evening. Two guests just informed us they are vegetarian, and one guest will arrive twenty minutes late. Please leave me a message letting me know how we should update the menu and seating plan.',
    q5VoicemailPrompt: 'Listen to Sarah’s voicemail and leave a polite voice reply explaining how to handle the dietary request and the late arrival.',
    q5VoicemailBullets: [
      'Cảm ơn Sarah đã báo sớm về thay đổi của khách VIP.',
      'Đề xuất cách cập nhật thực đơn chay với nhà hàng.',
      'Nêu cách đón tiếp khách đến trễ 20 phút cho chu đáo.',
    ],
    q6ProblemPrompt: 'A loyal customer calls your team feeling upset because their order arrived damaged right before an important event. How would you handle the conversation and rebuild their trust?',
    q7PhotoBrief: 'A growing service company wants to redesign how its staff work and recharge. Choose TWO of the four photos below, compare their strengths and drawbacks, and recommend one.',
    q7PhotoBullets: [
      'Chọn 2 trong 4 ảnh (30 giây chuẩn bị · 60 giây nói).',
      'So sánh tác động đến hiệu suất và trải nghiệm nhân viên, sau đó đưa ra khuyến nghị.',
    ],
    q8FollowUp: 'When service businesses expand rapidly, why is it often harder to maintain consistent customer quality across new branches?',
    q9CounterArg: 'Some executives say automated chatbots should replace most human support agents to cut waiting times. Do you agree, or what gets lost?',
    q10Executive: 'In competitive service industries, how can leaders balance strict cost efficiency with the personalized human touch that creates long-term customer loyalty?',
  }),

  'Form C': buildTenTaskForm({
    formCode: 'fc',
    formId: 'Form C',
    themeLabel: 'Technology, Software Product & Remote Collaboration',
    voice1: 'Puck',
    voice2: 'Kore',
    photoSet: PHOTO_SET_C,
    singlePhoto: PHOTO_SET_C[1],
    q1Warmup: 'Hi! Please tell me your name and what apps or digital tools you use most often during a typical day.',
    q2ReadAloud: 'Attention all staff: our system update will begin tonight at nine o’clock. Please save your files and sign out before leaving.',
    q3Everyday: 'Do you prefer communicating with teammates by short chat messages or by phone calls? Give one or two reasons.',
    q4PicturePrompt: 'Look at this photo of someone working from a home desk. Describe the workspace and say what you think is good or difficult about working from home.',
    q5VoicemailSpeaker: 'Incoming Voicemail — Daniel (Product Lead)',
    q5VoicemailScript: 'Hey, it’s Daniel. We just spotted a small bug on the mobile login screen right before tomorrow’s demo for the client. Should we delay the demo by one day to fix it cleanly, or show the desktop version first? Leave me a message with your recommendation.',
    q5VoicemailPrompt: 'Listen to Daniel’s message and leave a clear voice reply advising whether to delay the demo or present the desktop version.',
    q5VoicemailBullets: [
      'Đưa ra lựa chọn rõ ràng (dời lịch 1 ngày hay demo bản desktop trước).',
      'Giải thích ngắn gọn lý do về mặt rủi ro và ấn tượng với khách hàng.',
      'Đề xuất 1 hành động cần báo cho khách hàng ngay hôm nay.',
    ],
    q6ProblemPrompt: 'Your team works across two different time zones, and lately people have been missing updates or joining meetings unprepared. What practical changes would you introduce?',
    q7PhotoBrief: 'A technology firm is deciding how teams should collaborate this year. Select TWO of the four photos below. Compare how each setup affects focus and teamwork, and recommend the best approach.',
    q7PhotoBullets: [
      'Chọn 2 trong 4 ảnh (30 giây chuẩn bị · 60 giây nói).',
      'Phân tích tác động đến sự tập trung và phối hợp nhóm, rồi chọn phương án tối ưu.',
    ],
    q8FollowUp: 'How can companies help newly hired junior employees learn effectively if most senior teammates work remotely several days a week?',
    q9CounterArg: 'Critics warn that constant digital messaging makes teams look busy while actually destroying deep, creative thinking. How far do you agree?',
    q10Executive: 'As AI tools become standard in daily workflows, what human capabilities should organizations prioritize when hiring and evaluating talent over the next five years?',
  }),

  'Form D': buildTenTaskForm({
    formCode: 'fd',
    formId: 'Form D',
    themeLabel: 'Finance, Supply Chain, Operations & HR',
    voice1: 'Charon',
    voice2: 'Fenrir',
    photoSet: PHOTO_SET_D,
    singlePhoto: PHOTO_SET_D[0],
    q1Warmup: 'Hello! Tell me a little about your current role or field of study, and one task you do every week.',
    q2ReadAloud: 'Please submit all monthly travel receipts to the finance portal before five o’clock on Friday to ensure on-time reimbursement.',
    q3Everyday: 'When you have a lot of tasks in one week, how do you usually organize your time?',
    q4PicturePrompt: 'Look at this photo of two logistics coordinators checking boxes in a warehouse. Describe what they are doing and explain why clear communication matters in this kind of job.',
    q5VoicemailSpeaker: 'Incoming Voicemail — Linh (Supply Chain Manager)',
    q5VoicemailScript: 'Hi, this is Linh. Our main packaging supplier just informed us that next week’s shipment will arrive three days late. We can either pay 15% extra for express air freight or notify our retail clients about a short delay. Please leave me a voice message with your view.',
    q5VoicemailPrompt: 'Listen to Linh’s voicemail and leave a structured voice reply recommending which option to take and why.',
    q5VoicemailBullets: [
      'Nêu rõ phương án bạn chọn (trả thêm 15% vận chuyển nhanh hay báo dời lịch cho đối tác).',
      'Cân nhắc ngắn gọn giữa chi phí trước mắt và uy tín dài hạn.',
      'Đề xuất 1 biện pháp phòng ngừa cho các đợt hàng sau.',
    ],
    q6ProblemPrompt: 'Imagine your department’s annual budget is cut by 15%, yet leadership expects the same level of output. How would you prioritize spending and communicate the plan to your team?',
    q7PhotoBrief: 'An operations company wants to improve both team efficiency and staff retention. Choose TWO of the four photos below, compare their impact, and recommend the stronger priority.',
    q7PhotoBullets: [
      'Chọn 2 trong 4 ảnh (30 giây chuẩn bị · 60 giây nói).',
      'So sánh giá trị thực tế cho vận hành và nhân sự, sau đó chốt đề xuất.',
    ],
    q8FollowUp: 'Why do cost-cutting decisions that look attractive on a quarterly spreadsheet sometimes create much higher hidden costs later in the year?',
    q9CounterArg: 'Some leaders believe tying employee bonuses strictly to individual numerical targets is the fairest approach, while others say it damages teamwork. Where do you stand?',
    q10Executive: 'When managing global supply chains in an uncertain economy, how should executives balance lean inventory efficiency against building resilient backup capacity?',
  }),

  'Form E': buildTenTaskForm({
    formCode: 'fe',
    formId: 'Form E',
    themeLabel: 'Education, Sustainability, Events & Global Business',
    voice1: 'Fenrir',
    voice2: 'Zephyr',
    photoSet: PHOTO_SET_E,
    singlePhoto: PHOTO_SET_E[0],
    q1Warmup: 'Good to meet you! Please share your name and tell me about a new skill or hobby you would like to learn this year.',
    q2ReadAloud: 'Welcome to the International Training Forum. Afternoon workshops start at two fifteen in Hall C, and digital handouts are available online.',
    q3Everyday: 'Do you learn better by studying alone with videos and books, or by joining a live class with a teacher? Why?',
    q4PicturePrompt: 'Look at this photo of professionals attending an in-person seminar. Describe the room and the participants, and say what makes a training session engaging.',
    q5VoicemailSpeaker: 'Incoming Voicemail — Mark (Event Coordinator)',
    q5VoicemailScript: 'Hi, this is Mark from the Events team. We have eighty people registered for Saturday’s outdoor networking breakfast, but the weather forecast now shows heavy rain. Should we move the event to the indoor auditorium or reschedule it to next Sunday? Please leave me your advice.',
    q5VoicemailPrompt: 'Listen to Mark’s message and leave a clear voice reply recommending whether to move indoors or reschedule.',
    q5VoicemailBullets: [
      'Đưa ra quyết định rõ ràng (chuyển vào hội trường hay dời sang Chủ nhật tuần sau).',
      'Giải thích lý do dựa trên sự thuận tiện của 80 khách đã đăng ký.',
      'Nhắc 1 việc cần thông báo sớm cho khách tham dự.',
    ],
    q6ProblemPrompt: 'Many employees sign up for company English or leadership courses with high motivation, but half of them stop attending after one month. What practical steps would you take to keep learners engaged?',
    q7PhotoBrief: 'A city and local employers are investing in better community learning and sustainable work environments. Choose TWO of the four photos below, compare their long-term benefits, and recommend one.',
    q7PhotoBullets: [
      'Chọn 2 trong 4 ảnh (30 giây chuẩn bị · 60 giây nói).',
      'So sánh lợi ích ngắn hạn & dài hạn của 2 lựa chọn và đưa ra khuyến nghị.',
    ],
    q8FollowUp: 'How can companies ensure that employee training translates into real improvements at work rather than just certificates on paper?',
    q9CounterArg: 'Some critics argue that corporate sustainability campaigns are mostly marketing stunts unless governments enforce strict regulations. How would you respond?',
    q10Executive: 'In an era of rapid global change, how should educational institutions and employers share responsibility for continuously reskilling adult professionals?',
  }),
};

export const ALL_SPEAKING_TASKS_BY_FORM: Record<ExamFormId, SpeakingTaskItem[]> = {
  'Form A': SPEAKING_FORM_PACKS['Form A'].tasks,
  'Form B': SPEAKING_FORM_PACKS['Form B'].tasks,
  'Form C': SPEAKING_FORM_PACKS['Form C'].tasks,
  'Form D': SPEAKING_FORM_PACKS['Form D'].tasks,
  'Form E': SPEAKING_FORM_PACKS['Form E'].tasks,
};

export const ALL_50_SPEAKING_TASKS: Array<SpeakingTaskItem & { formId: ExamFormId }> = (
  ['Form A', 'Form B', 'Form C', 'Form D', 'Form E'] as ExamFormId[]
).flatMap((formId) =>
  SPEAKING_FORM_PACKS[formId].tasks.map((task) => ({ ...task, formId }))
);
