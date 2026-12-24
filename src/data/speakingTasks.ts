import { CEFRBand, CEFR_BAND_ORDER, SpeakingPhotoOption, SpeakingTaskItem, TestMode } from '../types';
import { SCENE_IMAGES } from './questionBank';

export const WELLBEING_PHOTO_OPTIONS_SET_A: SpeakingPhotoOption[] = [
  {
    id: 'flexible-times',
    title: 'Offering flexible starting times',
    caption: 'Commuters choosing varied arrival windows outside peak rush hour',
    imageUrl: SCENE_IMAGES.commute,
    alt: 'Adult commuters walking and unlocking bicycles outside a modern glass transit station in morning light',
  },
  {
    id: 'skills-training',
    title: 'Providing skills training',
    caption: 'Small-group collaborative workplace workshop and coaching',
    imageUrl: SCENE_IMAGES.office,
    alt: 'Four diverse adult colleagues collaborating around a wooden conference table with laptops and notebooks',
  },
  {
    id: 'quiet-focus',
    title: 'Creating quiet focus areas',
    caption: 'Acoustic glass work pods alongside open collaboration lounges',
    imageUrl: SCENE_IMAGES.hybrid,
    alt: 'A professional speaking on a video call inside a quiet glass booth while colleagues relax in a lounge outside',
  },
  {
    id: 'team-social',
    title: 'Organising team social activities',
    caption: 'Informal coffee meetups and social breaks to strengthen team rapport',
    imageUrl: SCENE_IMAGES.cafe,
    alt: 'A friendly coffee shop counter with barista handing a warm latte to a smiling adult customer with pastries',
  },
];

export const WORKSTYLE_PHOTO_OPTIONS_SET_B: SpeakingPhotoOption[] = [
  {
    id: 'remote-home',
    title: 'Working remotely from home',
    caption: 'Quiet sunlit home workstation for uninterrupted individual tasks',
    imageUrl: SCENE_IMAGES.homeOffice,
    alt: 'An adult professional working calmly on a laptop at a tidy home desk beside a sunlit window',
  },
  {
    id: 'in-person-seminar',
    title: 'Attending in-person seminars',
    caption: 'Structured group training led by an expert presenter',
    imageUrl: SCENE_IMAGES.seminar,
    alt: 'A presenter speaking warmly to a small group of professionals taking notes in a seminar room',
  },
  {
    id: 'outdoor-breaks',
    title: 'Taking outdoor walking breaks',
    caption: 'Colleagues recharging in a city park during midday lunch',
    imageUrl: SCENE_IMAGES.parkLunch,
    alt: 'Two adult colleagues walking and chatting outdoors in a sunny park with takeaway coffee and lunch bags',
  },
  {
    id: 'hands-on-ops',
    title: 'Collaborating on-site in operations',
    caption: 'Team members coordinating physical inventory and live logistics together',
    imageUrl: SCENE_IMAGES.warehouse,
    alt: 'Two supply-chain coordinators reviewing shipping boxes and a tablet together in a bright warehouse',
  },
];

export const PART4_CEFR_FOLLOWUP_BANK: Record<
  'A1_A2' | 'B1_B2' | 'B2' | 'B2_PLUS' | 'C1',
  {
    diagnosticLevel: string;
    prompt: string;
    expectedEvidence: string;
    assessorFocus: string;
  }
> = {
  A1_A2: {
    diagnosticLevel: 'A1 → A2',
    prompt: 'Do you think it is better to work in a quiet place or with other people? Why?',
    expectedEvidence: 'Gives a clear personal preference with one or two simple reasons using because/so.',
    assessorFocus: 'Simple preference; basic workplace vocabulary; reason linking (because, so).',
  },
  B1_B2: {
    diagnosticLevel: 'B1 → B2',
    prompt: 'Can one wellbeing policy work equally well for every type of job? Why or why not?',
    expectedEvidence: 'Can compare job contexts, explain limitations and give relevant examples.',
    assessorFocus: 'Generalisation and exception; comparison; examples; qualification.',
  },
  B2: {
    diagnosticLevel: 'B2',
    prompt: 'What problems might occur if a company focuses too much on wellbeing and not enough on performance?',
    expectedEvidence: 'Can speculate about consequences and develop a balanced professional argument.',
    assessorFocus: 'Speculation; consequences; balance; complex clauses and precise vocabulary.',
  },
  B2_PLUS: {
    diagnosticLevel: 'B2+',
    prompt: 'Should companies support employees’ wellbeing outside working hours, or is that mainly a private responsibility?',
    expectedEvidence: 'Can discuss boundaries, acknowledge competing values and express a qualified position.',
    assessorFocus: 'Ethical and practical trade-offs; hedging; counterargument; register.',
  },
  C1: {
    diagnosticLevel: 'C1 confirmation',
    prompt: 'How should a company decide whether a wellbeing initiative creates genuine long-term value rather than only improving its public image?',
    expectedEvidence: 'Can propose evaluation criteria, distinguish evidence from appearance, and communicate a nuanced conclusion.',
    assessorFocus: 'Evidence and measurement; abstraction; methodological caution; precision and synthesis.',
  },
};

function bandIndex(band: CEFRBand): number {
  return CEFR_BAND_ORDER.indexOf(band);
}

/**
 * Builds the 4-Part Oxford/Cambridge-inspired Integrated Speaking Sequence
 * dynamically anchored to the learner's Part 1 CEFR placement band.
 * Supports explicit photoSet ('A' | 'B') or randomized set rotation.
 */
export function buildIntegratedSpeakingPlan(
  anchorBand: CEFRBand,
  photoSetChoice?: 'A' | 'B',
  testMode: TestMode = 'standard'
): SpeakingTaskItem[] {
  const idx = bandIndex(anchorBand);
  const isBeginner = idx === 0; // Pre-A1 / Beginner
  const isLowerBand = idx <= 2; // Pre-A1, A1, A1+
  const isMidBand = idx >= 3 && idx <= 5; // A2, A2+, B1
  const isUpperBand = idx >= 6; // B1+, B2, B2+, C1

  const useSetB =
    photoSetChoice === 'B' || (photoSetChoice === undefined && Math.random() >= 0.5);
  const basePhotoSet = useSetB ? WORKSTYLE_PHOTO_OPTIONS_SET_B : WELLBEING_PHOTO_OPTIONS_SET_A;
  const chosenPhotoSet = [...basePhotoSet].sort(() => Math.random() - 0.5);

  const tasks: SpeakingTaskItem[] = [];

  // ==================== PART 1: INTERVIEW ====================
  if (isLowerBand) {
    tasks.push(
      {
        id: 'sp-p1-1',
        assetId: 'U-CEFR-PreA1-2016',
        part: 1,
        partLabel: 'Part 1 — Interview',
        itemNumber: 1,
        diagnosticLevel: 'Beginner / Pre-A1 (Baseline)',
        assessed: false,
        prompt: 'What is your name, and where do you live? Who do you live with?',
        audioScript:
          'Hello and welcome to the speaking test. First, what is your name, where do you live, and who do you live with?',
        audioVoice: 'Kore',
        audioStyle: 'Warm, slow, encouraging English speaking examiner for beginner learners',
        audioSpeakerLabel: 'Examiner Audio',
        prepSeconds: 10,
        responseSeconds: isBeginner ? 18 : 20,
        expectedEvidence:
          'Can provide a name, place, and family/living detail using isolated words, short phrases, or simple sentences.',
        assessorFocus: 'Basic intelligibility; concrete personal details; response relevance.',
      },
      {
        id: 'sp-p1-2',
        assetId: 'S-CEFR-A1-2017',
        part: 1,
        partLabel: 'Part 1 — Interview',
        itemNumber: 2,
        diagnosticLevel: isBeginner ? 'Pre-A1 → A1' : 'A1 → A1+',
        assessed: true,
        prompt: isBeginner
          ? 'Do you work or study? What do you like doing in your free time?'
          : 'Do you work or study? What do you usually do there, and what do you like doing in your free time?',
        audioScript: isBeginner
          ? 'Do you work or study? And what do you like doing in your free time?'
          : 'Do you work or study? What do you usually do there? And what do you like doing in your free time?',
        audioVoice: 'Kore',
        audioStyle: 'Friendly, clear English speaking examiner at measured pace',
        audioSpeakerLabel: 'Examiner Audio',
        prepSeconds: 10,
        responseSeconds: isBeginner ? 20 : 25,
        expectedEvidence:
          'Can produce two or three short, simple statements about familiar daily routines using present simple.',
        assessorFocus: 'Present simple; routine vocabulary; linking two pieces of information.',
      }
    );
  } else {
    tasks.push(
      {
        id: 'sp-p1-1',
        assetId: 'S-CEFR-A1-2017',
        part: 1,
        partLabel: 'Part 1 — Interview',
        itemNumber: 1,
        diagnosticLevel: 'A1 → A2 (Warm-up)',
        assessed: true,
        prompt: 'Do you work or study? What do you usually do on a typical weekday?',
        audioScript:
          'Welcome to Part 1 of the speaking assessment. Do you work or study? What do you usually do on a typical weekday?',
        audioVoice: 'Kore',
        audioStyle: 'Warm, natural professional English examiner',
        audioSpeakerLabel: 'Examiner Audio',
        prepSeconds: 10,
        responseSeconds: 25,
        expectedEvidence:
          'Connects several routine details clearly using present simple and time expressions.',
        assessorFocus: 'Present simple; routine vocabulary; connected sentences; natural fluency.',
      },
      {
        id: 'sp-p1-2',
        assetId: 'S-CEFR-A2+-2021',
        part: 1,
        partLabel: 'Part 1 — Interview',
        itemNumber: 2,
        diagnosticLevel: 'A2+ → B1',
        assessed: true,
        prompt: 'What useful skill have you learned recently, and how has it helped you in your work or daily life?',
        audioScript:
          'What useful skill have you learned recently, and how has it helped you in your work or daily life?',
        audioVoice: 'Kore',
        audioStyle: 'Natural, attentive English examiner at steady conversational pace',
        audioSpeakerLabel: 'Examiner Audio',
        prepSeconds: 5,
        responseSeconds: 45,
        expectedEvidence:
          'Can give a connected explanation with reasons or an example using present perfect or past reference.',
        assessorFocus:
          'Connected discourse; present perfect / past simple control; reason, result, and example.',
      }
    );
  }

  // ==================== PART 2: VOICE MESSAGE (AUDIO-INTEGRATED) ====================
  if (isBeginner) {
    tasks.push({
      id: 'sp-p2-voicemail',
      assetId: 'S-CEFR-PreA1-A1-2019',
      part: 2,
      partLabel: 'Part 2 — Voice Message',
      itemNumber: 3,
      diagnosticLevel: 'Pre-A1 → A1',
      assessed: true,
      prompt: 'Listen and leave a short voice message for your friend Minh.',
      instructions: [
        'Say hello and give your name.',
        'Say you will arrive at ten o’clock.',
        'Ask Minh to wait at the coffee shop.',
      ],
      audioScript:
        'You are meeting your friend Minh this morning, and you are ten minutes late. Leave a short voice message for Minh. Say hello, say you will arrive at ten o’clock, and ask Minh to wait at the coffee shop.',
      audioVoice: 'Charon',
      audioStyle: 'Slow, warm, crystal-clear male narrator for beginner English learners',
      audioSpeakerLabel: 'Task Instructions Audio',
      prepSeconds: 15,
      responseSeconds: 25,
      expectedEvidence:
        'Pre-A1: communicates greeting, time, or place in short phrases. A1: connects all three simple points intelligibly.',
      assessorFocus:
        'Basic functional communication; greeting; clock time; simple request; intelligibility.',
    });
  } else if (isUpperBand) {
    tasks.push({
      id: 'sp-p2-voicemail',
      assetId: 'AUD-02',
      part: 2,
      partLabel: 'Part 2 — Voice Message',
      itemNumber: 3,
      diagnosticLevel: 'B1 → B2+ / C1',
      assessed: true,
      prompt: 'Listen to Priya’s voice message and leave a reply with your recommendation.',
      instructions: [
        'Recommend starting the hybrid-work trial next month OR delaying it.',
        'Refer to at least two specific points from Priya’s message.',
        'Address one concern and propose one practical safeguard.',
      ],
      audioScript:
        'Hi, it’s Priya from Operations. I wanted your quick input before tomorrow’s leadership review on the hybrid-work trial. On the positive side, over eighty percent of staff say working from home two days a week would cut commute stress and improve focus on deep tasks. However, our customer-support leads are worried about slower handover response times on Mondays, and IT still hasn’t finished upgrading the VPN for twenty junior staff. Should we go ahead and launch the trial next month, or postpone it by a quarter? Leave me a message with your recommendation.',
      audioVoice: 'Zephyr',
      audioStyle: 'Natural, brisk, articulate operations colleague leaving a realistic work voicemail',
      audioSpeakerLabel: 'Voicemail from Priya (Operations)',
      prepSeconds: 20,
      responseSeconds: 45,
      expectedEvidence:
        'B1: identifies issue & gives clear recommendation. B2: integrates competing points & proposes developed solution. C1: qualifies recommendation and balances operational & employee considerations precisely.',
      assessorFocus:
        'Listening-to-speaking integration; recommendation; evidence use; acknowledgement of concerns; persuasion.',
    });
  } else {
    tasks.push({
      id: 'sp-p2-voicemail',
      assetId: 'S-CEFR-B1-2022',
      part: 2,
      partLabel: 'Part 2 — Voice Message',
      itemNumber: 3,
      diagnosticLevel: isLowerBand ? 'A1+ → A2' : 'A2+ → B1',
      assessed: true,
      prompt: 'Leave a voice message for the training coordinator.',
      instructions: [
        'Say who you are and mention the 3:00 PM workplace safety training session today.',
        'Apologize and explain that your medical appointment is taking longer than expected.',
        'Ask to join another session or receive the training materials.',
      ],
      audioScript:
        'You have a workplace safety training session at three o’clock today, but your medical appointment is taking longer than expected. Leave a polite voice message for the training coordinator explaining the situation and asking about your next steps.',
      audioVoice: 'Charon',
      audioStyle: 'Clear, calm male exam narrator giving concise instructions',
      audioSpeakerLabel: 'Task Instructions Audio',
      prepSeconds: 20,
      responseSeconds: isLowerBand ? 35 : 40,
      expectedEvidence:
        'A1/A2: communicates required points in clear sentences. B1: covers all three points in a connected, socially appropriate message.',
      assessorFocus:
        'Functional message organisation; apology; explanation; polite request; sociolinguistic appropriacy.',
    });
  }

  // ==================== PART 3: PHOTO-BASED EXTENDED TALK (AUDIO + 4 PHOTOS) ====================
  const part3TopicPrompt = useSetB
    ? isLowerBand
      ? 'Choose two photographs below. Describe what the people are doing in each photo, and say which way of working you like more and why.'
      : 'You are going to give a short talk about different ways adults work and recharge during a busy week. Choose two photographs below. Describe both options, compare their possible benefits and drawbacks, and say which option contributes most to long-term productivity.'
    : isLowerBand
    ? 'Choose two photographs below. Describe what you see in each photograph, and say which workplace activity you like more and why.'
    : 'You are going to give a short talk about different ways a company can support employee wellbeing and performance. Choose two photographs below. Describe both options, compare their possible benefits and drawbacks, and say which option would help employees most.';

  tasks.push({
    id: 'sp-p3-talk',
    assetId: useSetB ? 'IMG-02' : 'IMG-01',
    part: 3,
    partLabel: 'Part 3 — Extended Talk',
    itemNumber: 4,
    diagnosticLevel: isBeginner ? 'Pre-A1 → A1+' : isLowerBand ? 'A1 → A2' : 'A2 → B2+ / C1',
    assessed: true,
    prompt: part3TopicPrompt,
    instructions: isLowerBand
      ? [
          'Click to select 2 photographs from the 4 options below.',
          'Describe the people and places you see.',
          'Say which option you prefer and give a simple reason.',
        ]
      : [
          'Click to select 2 photographs from the 4 options below.',
          'Describe both options clearly.',
          'Compare their benefits and possible drawbacks.',
          'Recommend which option would help employees most.',
        ],
    audioScript: `Now for Part 3. ${part3TopicPrompt}`,
    audioVoice: 'Charon',
    audioStyle: isBeginner
      ? 'Slow, friendly, clear exam narrator for beginner learners'
      : 'Clear, composed international English exam narrator',
    audioSpeakerLabel: 'Examiner Instructions Audio',
    prepSeconds: isBeginner ? 20 : isLowerBand ? 25 : 30,
    responseSeconds: isBeginner ? 40 : isLowerBand ? 50 : 60,
    expectedEvidence:
      'Pre-A1/A1: names people, objects, or simple actions in photos. A2: describes visible activities and states simple preference. B1: compares two options with connected reasons. B2: develops advantages, drawbacks and a recommendation. C1: evaluates conditions, trade-offs and likely consequences with precision.',
    assessorFocus:
      'Extended discourse; visual description; comparison; evaluation; recommendation; organisation and fluency.',
    photoOptions: chosenPhotoSet,
    requirePhotoSelectionCount: 2,
  });

  // ==================== PART 4: FOLLOW-UP & MINI-DEBATE (AI ADAPTIVE) ====================
  const initialPart4Key =
    idx <= 2 ? 'A1_A2' : idx <= 5 ? 'B1_B2' : idx <= 7 ? 'B2' : idx === 8 ? 'B2_PLUS' : 'C1';
  const part4Seed = PART4_CEFR_FOLLOWUP_BANK[initialPart4Key];

  tasks.push(
    {
      id: 'sp-p4-1',
      assetId: 'S-CEFR-P4-01',
      part: 4,
      partLabel: 'Part 4 — Follow-up Discussion',
      itemNumber: 5,
      diagnosticLevel: isBeginner ? 'Pre-A1 → A1+' : part4Seed.diagnosticLevel,
      assessed: true,
      prompt: part4Seed.prompt,
      audioScript: part4Seed.prompt,
      audioVoice: 'Kore',
      audioStyle: isBeginner
        ? 'Warm, slow, encouraging speaking examiner asking a simple follow-up'
        : 'Engaged, articulate speaking examiner asking a natural follow-up question',
      audioSpeakerLabel: 'Examiner Follow-up Audio',
      prepSeconds: 0,
      responseSeconds: isBeginner ? 25 : isLowerBand ? 30 : isUpperBand ? 40 : 35,
      expectedEvidence: part4Seed.expectedEvidence,
      assessorFocus: part4Seed.assessorFocus,
      showSelectedPhotosContext: true,
      isDynamicFollowUp: true,
    },
    {
      id: 'sp-p4-2',
      assetId: 'S-CEFR-P4-02',
      part: 4,
      partLabel: 'Part 4 — Follow-up Discussion',
      itemNumber: 6,
      diagnosticLevel: isBeginner
        ? 'A1 → A2'
        : isMidBand
        ? 'B1+ → B2'
        : isUpperBand
        ? 'B2+ → C1'
        : 'A2',
      assessed: true,
      prompt: isLowerBand
        ? 'Some people say working from home is always better than going to an office. Do you agree or disagree?'
        : 'Some executives argue that wellbeing initiatives are mostly good for public image rather than real productivity. How would you respond to that view?',
      audioScript: isLowerBand
        ? 'Some people say working from home is always better than going to an office. Do you agree or disagree?'
        : 'Some executives argue that wellbeing initiatives are mostly good for public image rather than real productivity. How would you respond to that view?',
      audioVoice: 'Kore',
      audioStyle: isBeginner
        ? 'Warm, gentle speaking examiner asking a simple opinion question'
        : 'Thoughtful, polite speaking examiner presenting a balanced counter-viewpoint',
      audioSpeakerLabel: 'Examiner Follow-up Audio',
      prepSeconds: 0,
      responseSeconds: isBeginner ? 25 : isLowerBand ? 30 : isUpperBand ? 40 : 35,
      expectedEvidence:
        'Responds directly to a counter-viewpoint, qualifies claims, and defends a reasoned position.',
      assessorFocus:
        'Counter-argument handling; hedging and nuance; spontaneous lexical range; register control.',
      showSelectedPhotosContext: true,
      isDynamicFollowUp: true,
    }
  );

  if (testMode === 'comprehensive') {
    const boundaryPrompt = isBeginner
      ? 'Tell me about one thing you want to learn or improve in your English this year. Why is it useful for you?'
      : isLowerBand
      ? 'When you have a busy week at work, how do you decide which task to finish first? Give a short example.'
      : isMidBand
      ? 'If your manager asked you to lead a small project with a tight deadline, what two challenges would you expect and how would you handle them?'
      : 'When an organization introduces a major new technology or policy, resistance from experienced staff is common. How should leaders balance rapid modernization with team buy-in?';

    tasks.push({
      id: 'sp-p4-3',
      assetId: 'S-CEFR-P4-03',
      part: 4,
      partLabel: 'Part 4 — Boundary Confirmation & Extended Response',
      itemNumber: 7,
      diagnosticLevel: isBeginner
        ? 'Pre-A1 → A1'
        : isLowerBand
        ? 'A2 → A2+'
        : isMidBand
        ? 'B1+ → B2'
        : 'B2+ → C1',
      assessed: true,
      prompt: boundaryPrompt,
      audioScript: boundaryPrompt,
      audioVoice: 'Charon',
      audioStyle: isBeginner
        ? 'Warm, encouraging speaking examiner at slow, clear pace'
        : 'Senior international speaking examiner conducting a final CEFR boundary check',
      audioSpeakerLabel: 'Examiner Final Boundary Check',
      prepSeconds: 10,
      responseSeconds: isBeginner ? 30 : isLowerBand ? 35 : 45,
      expectedEvidence:
        'Sustained spontaneous reasoning under mild cognitive load; confirms ceiling fluency, lexical precision, and grammatical control.',
      assessorFocus:
        'Final CEFR boundary confirmation across Pronunciation, Fluency, Lexical Resource, and Spoken Grammar.',
    });
  }

  return tasks;
}
