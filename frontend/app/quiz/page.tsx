import { QuizForm } from '../../components/QuizForm';
import { api } from '../../lib/api';
import type { Question } from '../../lib/m5-types';

// ISR: built as static HTML, then regenerated in the background at most every 60 seconds.
// Why: the questions are the same for everyone and change only when an admin edits them,
// so the page loads like a static file but picks up edits within a minute, without a redeploy.
export const revalidate = 60;

async function getQuestions(): Promise<Question[]> {
  try {
    return await api<Question[]>('/quiz/questions', { next: { revalidate: 60 } });
  } catch {
    return [];
  }
}

export default async function QuizPage() {
  const questions = await getQuestions();
  const generatedAt = new Date().toLocaleTimeString('en-GB', { timeZone: 'Africa/Cairo' });

  return (
    <>
      <div className="eyebrow">HEALTH-QUIZ-SERVICE <span className="render-tag">ISR · 60s</span></div>
      <h1>Not sure which service <span className="accent">you need?</span></h1>
      <p className="intro">Answer {questions.length} quick questions and we&apos;ll suggest services and doctors. This is not a diagnosis. Last regenerated at {generatedAt}.</p>
      {questions.length ? <QuizForm questions={questions} /> : <p className="error">No questions found.</p>}
    </>
  );
}
