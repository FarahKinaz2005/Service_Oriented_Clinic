// Categories match medical-services-service (M1) so a result can be turned into service recommendations.
export const QUIZ_CATEGORIES = ['Dental', 'Cardiology', 'Dermatology', 'General'] as const;
export type QuizCategory = (typeof QUIZ_CATEGORIES)[number];

// medical-services "category" -> doctors "specialty" (M1 names them differently for Dental).
export const SPECIALTY_FOR: Record<string, string> = { Dental: 'Dentistry', Cardiology: 'Cardiology', Dermatology: 'Dermatology' };

export type QuizOption = { label: string; category: QuizCategory; points: number };

// Shape of one document in the "questions" collection (quiz_db).
export type Question = {
  id: number;
  text: string;
  order: number;
  options: QuizOption[];
  active: boolean;
  createdAt: string;
};

export type RecommendedService = { id: number; name: string; category: string; price: number; durationMinutes: number };
export type RecommendedDoctor = { id: number; name: string; specialty: string; status: string };

// Shape of one document in the "results" collection (quiz_db).
export type QuizResult = {
  id: string;                                   // random UUID, so results cannot be guessed
  answers: { questionId: number; question: string; answer: string }[];
  scores: Record<string, number>;               // e.g. { Dental: 5, Cardiology: 1 }
  topCategory: QuizCategory;
  recommendedServices: RecommendedService[];    // snapshot from M1 at submit time
  recommendedDoctors: RecommendedDoctor[];
  catalogReachable: boolean;                    // false if M1 did not answer
  createdAt: string;
};
